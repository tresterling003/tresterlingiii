import type { Session } from '@supabase/supabase-js';
import { CalendarDays, Ellipsis, House, Images, LogOut, Megaphone, Palette, Trophy, Tv, UserRound, Library, Users } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { IS_CONFIGURED } from '../shared/env';
import type { Playlist, Screen, Settings } from '../shared/types';
import { getSettings, isAdmin, listPlaylists, listScreens, sb } from './api';
import { Uploader } from './components/Uploader';
import { AccountPage } from './pages/Account';
import { CalendarPage } from './pages/Calendar';
import { HomePage } from './pages/Home';
import { JoinPage } from './pages/Join';
import { LoginPage } from './pages/Login';
import { LookPage } from './pages/Look';
import { MediaPage } from './pages/Media';
import { MessagesPage } from './pages/Messages';
import { PeoplePage } from './pages/People';
import { ScorePage } from './pages/Score';
import { SlidesPage } from './pages/Slides';
import { TodayPage } from './pages/Today';
import { TvsPage } from './pages/Tvs';
import { Button, ErrorNote, FeedbackProvider, Loading } from './ui';

/* ------------------------------------------------------------------ routing */

export type Route = '' | 'slides' | 'today' | 'calendar' | 'messages' | 'score' | 'media' | 'tvs' | 'look' | 'people' | 'account';

interface NavItem {
  route: Route;
  label: string;
  short?: string;
  icon: ReactNode;
  /** Other pages that belong to this menu item (Schedule = Today + Calendar). */
  also?: Route[];
}

const NAV_GROUPS: { title?: string; items: NavItem[] }[] = [
  { items: [{ route: '', label: 'Home', icon: <House size={22} /> }] },
  {
    title: "What's on the TVs",
    items: [
      { route: 'slides', label: 'Slideshow', icon: <Images size={22} /> },
      { route: 'today', label: 'Schedule', icon: <CalendarDays size={22} />, also: ['calendar'] },
      { route: 'messages', label: 'Messages & Alerts', short: 'Messages', icon: <Megaphone size={22} /> },
      { route: 'score', label: 'Live Score', icon: <Trophy size={22} /> },
      { route: 'media', label: 'Photos & Videos', icon: <Library size={22} /> },
    ],
  },
  {
    title: 'Setup',
    items: [
      { route: 'tvs', label: 'TVs', icon: <Tv size={22} /> },
      { route: 'look', label: 'Look & Logo', icon: <Palette size={22} /> },
      { route: 'people', label: 'People', icon: <Users size={22} /> },
      { route: 'account', label: 'My Account', icon: <UserRound size={22} /> },
    ],
  },
];
const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
/** Bottom tabs on a phone; everything else is under More. */
const TABS: Route[] = ['', 'slides', 'today', 'messages'];

const navFor = (route: Route) => NAV.find((n) => n.route === route || n.also?.includes(route));
const ROUTES: string[] = NAV.flatMap((n) => [n.route, ...(n.also ?? [])]);

function readRoute(): { route: Route; param: string } {
  const [route = '', param = ''] = window.location.hash.replace(/^#\/?/, '').split('/');
  return { route: (ROUTES.includes(route) ? route : '') as Route, param: decodeURIComponent(param) };
}

/** An invite or password reset link: /#/join/<code>. */
function joinCode(): string | null {
  const m = /^#\/?join\/([^/?]+)/.exec(window.location.hash);
  return m ? decodeURIComponent(m[1]) : null;
}

function useJoinCode() {
  const [code, setCode] = useState(joinCode);
  useEffect(() => {
    const on = () => setCode(joinCode());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return code;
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
      <Entry />
    </FeedbackProvider>
  );
}

function Entry() {
  const code = useJoinCode();
  return code ? <JoinPage code={code} /> : <AuthGate />;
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
            the TVs yet. Ask someone who already uses Lobby TV to invite you: <strong>People → Make invite link</strong>.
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

  const current = navFor(route);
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
      case 'score':
        return <ScorePage />;
      case 'media':
        return <MediaPage />;
      case 'tvs':
        return <TvsPage />;
      case 'look':
        return <LookPage />;
      case 'people':
        return <PeoplePage />;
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
          <nav aria-label="Main">
            {NAV_GROUPS.map((group, i) => (
              <div className="nav-group" key={group.title ?? i}>
                {group.title && <span className="nav-group-title">{group.title}</span>}
                {group.items.map((n) => (
                  <a key={n.route} href={`#/${n.route}`} className={current?.route === n.route ? 'active' : ''}>
                    {n.icon}
                    <span>{n.label}</span>
                  </a>
                ))}
              </div>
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
          <strong>{current?.label ?? 'Lobby TV'}</strong>
        </header>

        <main className="main">{page}</main>

        <nav className="tab-bar" aria-label="Tabs">
          {TABS.map((r) => {
            const n = navFor(r)!;
            return (
              <a key={r} href={`#/${r}`} className={!moreOpen && current?.route === n.route ? 'active' : ''}>
                {n.icon}
                <span>{n.short ?? n.label}</span>
              </a>
            );
          })}
          <button
            type="button"
            className={moreOpen || (current && !TABS.includes(current.route)) ? 'active' : ''}
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
          >
            <Ellipsis size={22} />
            <span>More</span>
          </button>
        </nav>

        {moreOpen && (
          <div className="more-sheet-backdrop" onClick={() => setMoreOpen(false)}>
            <div className="more-sheet" onClick={(e) => e.stopPropagation()}>
              {NAV_GROUPS.map((group, i) => {
                const items = group.items.filter((n) => !TABS.includes(n.route));
                if (!items.length) return null;
                return (
                  <div className="more-group" key={group.title ?? i}>
                    {group.title && <span className="more-group-title">{group.title}</span>}
                    {items.map((n) => (
                      <a key={n.route} href={`#/${n.route}`} className={current?.route === n.route ? 'active' : ''}>
                        {n.icon}
                        <span>{n.label}</span>
                      </a>
                    ))}
                  </div>
                );
              })}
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
