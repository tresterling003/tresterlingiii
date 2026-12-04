import type { Session } from '@supabase/supabase-js';
import {
  CalendarDays,
  ClipboardList,
  Ellipsis,
  House,
  Images,
  LogOut,
  Megaphone,
  Palette,
  Tv,
  UserRound,
  Library,
} from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { IS_CONFIGURED } from '../shared/env';
import type { Playlist, Screen, Settings } from '../shared/types';
import { getSettings, isAdmin, listPlaylists, listScreens, sb } from './api';
import { Uploader } from './components/Uploader';
import { AccountPage } from './pages/Account';
import { CalendarPage } from './pages/Calendar';
import { HomePage } from './pages/Home';
import { LoginPage } from './pages/Login';
import { LookPage } from './pages/Look';
import { MediaPage } from './pages/Media';
import { MessagesPage } from './pages/Messages';
import { SlidesPage } from './pages/Slides';
import { TodayPage } from './pages/Today';
import { TvsPage } from './pages/Tvs';
import { Button, ErrorNote, FeedbackProvider, Loading } from './ui';

/* ------------------------------------------------------------------ routing */

export type Route = '' | 'slides' | 'today' | 'calendar' | 'messages' | 'media' | 'tvs' | 'look' | 'account';

const NAV: { route: Route; label: string; short?: string; icon: ReactNode }[] = [
  { route: '', label: 'Home', icon: <House size={22} /> },
  { route: 'slides', label: 'Slideshow', icon: <Images size={22} /> },
  { route: 'today', label: "Today's Schedule", short: 'Today', icon: <ClipboardList size={22} /> },
  { route: 'calendar', label: 'Calendar', icon: <CalendarDays size={22} /> },
  { route: 'messages', label: 'Messages & Alerts', short: 'Messages', icon: <Megaphone size={22} /> },
  { route: 'media', label: 'Photos & Videos', icon: <Library size={22} /> },
  { route: 'tvs', label: 'TVs', icon: <Tv size={22} /> },
  { route: 'look', label: 'Look & Logo', icon: <Palette size={22} /> },
  { route: 'account', label: 'My Account', icon: <UserRound size={22} /> },
];
const TABS: Route[] = ['', 'slides', 'today', 'calendar'];

function readRoute(): { route: Route; param: string } {
  const [route = '', param = ''] = window.location.hash.replace(/^#\/?/, '').split('/');
  return { route: (NAV.some((n) => n.route === route) ? route : '') as Route, param: decodeURIComponent(param) };
}

export function go(route: Route, param?: string) {
  window.location.hash = `/${route}${param ? `/${encodeURIComponent(param)}` : ''}`;
}

function useRoute() {
  const [state, setState] = useState(readRoute);
  useEffect(() => {
    const on = () => {
      setState(readRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return state;
}

/* --------------------------------------------------------------- app data */

interface AppData {
  email: string;
  settings: Settings;
  setSettings: (s: Settings) => void;
  screens: Screen[];
  playlists: Playlist[];
  reloadScreens: () => Promise<void>;
  reloadPlaylists: () => Promise<void>;
  openUploader: (opts?: { playlistId?: string | null; onDone?: () => void }) => void;
}

const AppDataContext = createContext<AppData | null>(null);

export function useApp(): AppData {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useApp outside provider');
  return ctx;
}

/* -------------------------------------------------------------------- shell */

export function App() {
  if (!IS_CONFIGURED) return <NotConfigured />;
  return (
    <FeedbackProvider>
      <AuthGate />
    </FeedbackProvider>
  );
}

function NotConfigured() {
  return (
    <div className="center-screen">
      <div className="card narrow">
        <h1>Lobby TV is almost set up</h1>
        <p>
          This website isn't connected to its Supabase database yet. Add <code>VITE_SUPABASE_URL</code> and{' '}
          <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in Vercel → Settings → Environment Variables, then redeploy. See SETUP.md,
          step 4.
        </p>
      </div>
    </div>
  );
}

function AuthGate() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((event, next) => {
      setSession(next);
      // Came from a "set a new password" email: open My Account, where the form is.
      if (event === 'PASSWORD_RECOVERY') window.location.hash = '/account';
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) {
      setAdmin(null);
      return;
    }
    setError(null);
    isAdmin()
      .then(setAdmin)
      .catch((e) => setError(e));
  }, [userId]);

  if (session === undefined) return <Loading />;
  if (!session) return <LoginPage />;
  if (error)
    return (
      <div className="center-screen">
        <div className="card narrow">
          <ErrorNote error={error} onRetry={() => window.location.reload()} />
          <Button onClick={() => sb.auth.signOut()}>Sign out</Button>
        </div>
      </div>
    );
  if (admin === null) return <Loading label="Signing in…" />;
  if (!admin)
    return (
      <div className="center-screen">
        <div className="card narrow">
          <h1>Almost there</h1>
          <p>
            You're signed in as <strong>{session.user.email}</strong>, but this account isn't on the list of people who can change
            the TVs yet. Ask the person who set up Lobby TV to add your email (SETUP.md, step 3).
          </p>
          <Button icon={<LogOut size={20} />} onClick={() => sb.auth.signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    );
  return <Shell email={session.user.email ?? ''} />;
}

function Shell({ email }: { email: string }) {
  const { route, param } = useRoute();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [screens, setScreens] = useState<Screen[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [uploader, setUploader] = useState<{ playlistId?: string | null; onDone?: () => void } | null>(null);

  const reloadScreens = useCallback(async () => setScreens(await listScreens()), []);
  const reloadPlaylists = useCallback(async () => setPlaylists(await listPlaylists()), []);

  const loadAll = useCallback(async () => {
    try {
      setLoadError(null);
      const [s, sc, pl] = await Promise.all([getSettings(), listScreens(), listPlaylists()]);
      setSettings(s);
      setScreens(sc);
      setPlaylists(pl);
    } catch (e) {
      setLoadError(e);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => setMoreOpen(false), [route]);

  if (loadError)
    return (
      <div className="center-screen">
        <div className="card narrow">
          <ErrorNote error={loadError} onRetry={loadAll} />
        </div>
      </div>
    );
  if (!settings) return <Loading />;

  const data: AppData = {
    email,
    settings,
    setSettings,
    screens,
    playlists,
    reloadScreens,
    reloadPlaylists,
    openUploader: (opts) => setUploader(opts ?? {}),
  };

  const page = (() => {
    switch (route) {
      case 'slides':
        return <SlidesPage playlistId={param || null} />;
      case 'today':
        return <TodayPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'messages':
        return <MessagesPage />;
      case 'media':
        return <MediaPage />;
      case 'tvs':
        return <TvsPage />;
      case 'look':
        return <LookPage />;
      case 'account':
        return <AccountPage />;
      default:
        return <HomePage />;
    }
  })();

  return (
    <AppDataContext.Provider value={data}>
      <div className="shell">
        <aside className="side-nav">
          <a className="brand" href="#/">
            <span className="brand-mark" aria-hidden>
              <Tv size={22} />
            </span>
            <span>
              <strong>Lobby TV</strong>
              <small>{settings.facility_name}</small>
            </span>
          </a>
          <nav>
            {NAV.map((n) => (
              <a key={n.route} href={`#/${n.route}`} className={route === n.route ? 'active' : ''}>
                {n.icon}
                <span>{n.label}</span>
              </a>
            ))}
          </nav>
          <div className="side-foot">
            <span title={email}>{email}</span>
          </div>
        </aside>

        <header className="top-bar">
          <span className="brand-mark" aria-hidden>
            <Tv size={20} />
          </span>
          <strong>{NAV.find((n) => n.route === route)?.label ?? 'Lobby TV'}</strong>
        </header>

        <main className="main">{page}</main>

        <nav className="tab-bar" aria-label="Main">
          {TABS.map((r) => {
            const n = NAV.find((x) => x.route === r)!;
            return (
              <a key={r} href={`#/${r}`} className={route === r ? 'active' : ''}>
                {n.icon}
                <span>{n.short ?? n.label}</span>
              </a>
            );
          })}
          <button type="button" className={moreOpen || !TABS.includes(route) ? 'active' : ''} onClick={() => setMoreOpen((v) => !v)}>
            <Ellipsis size={22} />
            <span>More</span>
          </button>
        </nav>

        {moreOpen && (
          <div className="more-sheet-backdrop" onClick={() => setMoreOpen(false)}>
            <div className="more-sheet" onClick={(e) => e.stopPropagation()}>
              {NAV.filter((n) => !TABS.includes(n.route)).map((n) => (
                <a key={n.route} href={`#/${n.route}`} className={route === n.route ? 'active' : ''}>
                  {n.icon}
                  <span>{n.label}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {uploader && (
          <Uploader
            initialPlaylistId={uploader.playlistId}
            onClose={() => {
              const done = uploader.onDone;
              setUploader(null);
              done?.();
            }}
          />
        )}
      </div>
    </AppDataContext.Provider>
  );
}
