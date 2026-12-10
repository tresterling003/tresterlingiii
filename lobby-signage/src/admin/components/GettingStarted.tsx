import { CheckCircle2, Circle, ChevronRight, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Screen, ScreenStatus } from '../../shared/types';
import { countSlides, listPeople } from '../api';
import { go, useApp, type Route } from '../App';
import { Button, Card, IconButton, Modal, useLoad } from '../ui';
import { ScreenGuide } from './ScreenGuide';

const HIDDEN_KEY = 'lobbytv.checklist.hidden';
const PHONE_KEY = 'lobbytv.checklist.phone';

function stored(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}
function store(key: string): void {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // private browsing
  }
}

const installedApp = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

interface Step {
  id: string;
  title: string;
  detail: string;
  done: boolean;
  action: string;
  onClick: () => void;
}

/** First-time checklist on Home. Hides itself once everything is done (or when dismissed). */
export function GettingStarted({ statuses }: { statuses: Record<string, ScreenStatus> }) {
  const { settings, screens } = useApp();
  const [hidden, setHidden] = useState(() => stored(HIDDEN_KEY));
  const [phoneDone, setPhoneDone] = useState(() => stored(PHONE_KEY) || installedApp());
  const [guide, setGuide] = useState<Screen | null>(null);
  const [phoneHelp, setPhoneHelp] = useState(false);
  const counts = useLoad(async () => {
    const [slides, people] = await Promise.all([countSlides(), listPeople()]);
    return { slides, people: people.length };
  });

  if (hidden || !counts.data) return null;
  const nav = (route: Route) => () => go(route);
  const connected = screens.some((s) => statuses[s.id]);
  const steps: Step[] = [
    {
      id: 'tv',
      title: 'Add your TV',
      detail: 'Each TV gets a 6-digit code.',
      done: screens.length > 0,
      action: 'Add a TV',
      onClick: nav('tvs'),
    },
    {
      id: 'screen',
      title: 'Put it on the screen',
      detail: 'Fire TV or Google TV stick, computer or smart TV: step by step.',
      done: connected,
      action: 'Show me how',
      onClick: () => (screens[0] ? setGuide(screens[0]) : go('tvs')),
    },
    {
      id: 'look',
      title: 'Add your logo and team colors',
      detail: 'Your name, logo and colors on every TV.',
      done: Boolean(settings.logo_path),
      action: 'Look & Logo',
      onClick: nav('look'),
    },
    {
      id: 'slides',
      title: 'Add photos or videos',
      detail: 'They play as a slideshow.',
      done: counts.data.slides > 0,
      action: 'Slideshow',
      onClick: nav('slides'),
    },
    {
      id: 'people',
      title: 'Invite your team',
      detail: 'Send a link; they choose a password.',
      done: counts.data.people > 1,
      action: 'Invite',
      onClick: nav('people'),
    },
    {
      id: 'phone',
      title: 'Put Lobby TV on your phone',
      detail: 'Add it to your home screen so it opens like an app.',
      done: phoneDone,
      action: 'How?',
      onClick: () => setPhoneHelp(true),
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  const hide = () => {
    store(HIDDEN_KEY);
    setHidden(true);
  };

  return (
    <Card
      className="getting-started"
      title={
        <>
          Getting started <span className="badge">{`${doneCount} of ${steps.length} done`}</span>
        </>
      }
      actions={
        <IconButton label="Hide this list" onClick={hide}>
          <X size={20} />
        </IconButton>
      }
    >
      <div className="progress" aria-hidden>
        <span style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <ol className="checklist">
        {steps.map((s) => (
          <li key={s.id} className={s.done ? 'done' : ''}>
            {s.done ? <CheckCircle2 size={24} className="check-icon" aria-label="Done" /> : <Circle size={24} className="check-icon" aria-label="To do" />}
            <div className="checklist-text">
              <strong>{s.title}</strong>
              <span className="muted small">{s.detail}</span>
            </div>
            {!s.done && (
              <Button variant="ghost" onClick={s.onClick}>
                {s.action} <ChevronRight size={16} />
              </Button>
            )}
          </li>
        ))}
      </ol>

      {guide && <ScreenGuide screen={guide} onClose={() => setGuide(null)} />}
      {phoneHelp && (
        <PhoneHelp
          onClose={() => setPhoneHelp(false)}
          onDone={() => {
            store(PHONE_KEY);
            setPhoneDone(true);
            setPhoneHelp(false);
          }}
        />
      )}
    </Card>
  );
}

export function PhoneSteps(): ReactNode {
  return (
    <div className="phone-steps">
      <div>
        <strong>iPhone or iPad (Safari)</strong>
        <ol className="steps">
          <li>Open this website in Safari.</li>
          <li>
            Tap the <strong>Share</strong> button (square with an arrow), then <strong>Add to Home Screen</strong>.
          </li>
        </ol>
      </div>
      <div>
        <strong>Android (Chrome)</strong>
        <ol className="steps">
          <li>Open this website in Chrome.</li>
          <li>
            Tap the menu <strong>⋮</strong>, then <strong>Add to Home screen</strong> (or <strong>Install app</strong>).
          </li>
        </ol>
      </div>
      <p className="muted small">Lobby TV then opens from its own icon, full screen, and stays signed in.</p>
    </div>
  );
}

function PhoneHelp({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  return (
    <Modal
      title="Put Lobby TV on your phone"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Later</Button>
          <Button variant="primary" onClick={onDone}>
            I've done it
          </Button>
        </>
      }
    >
      <PhoneSteps />
    </Modal>
  );
}
