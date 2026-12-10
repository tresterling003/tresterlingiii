import { Copy, Laptop, MonitorSmartphone, Send, Tv, Usb } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { displayUrl } from '../../shared/env';
import type { Screen } from '../../shared/types';
import { canShare, copyText, shareText } from '../share';
import { Button, Modal, useFeedback } from '../ui';

type Device = 'firetv' | 'computer' | 'smarttv' | 'other';

const DEVICES: { id: Device; label: string; icon: ReactNode }[] = [
  { id: 'firetv', label: 'Fire TV / Google TV', icon: <Usb size={20} /> },
  { id: 'computer', label: 'Computer', icon: <Laptop size={20} /> },
  { id: 'smarttv', label: 'Smart TV browser', icon: <Tv size={20} /> },
  { id: 'other', label: 'Roku, Apple TV…', icon: <MonitorSmartphone size={20} /> },
];

/** Streaming sticks that can install the Lobby TV app (newer Amazon sticks with Vega OS can't). */
export const GOOD_DEVICES = 'Fire TV Stick 4K Max, Fire TV Stick 4K Plus, Fire TV Cube, or a Google TV device (onn 4K, Google TV Streamer)';
export const BAD_DEVICES = 'Fire TV Stick 4K Select and the 2026 Fire TV Stick HD run Vega OS and cannot install the app';

export function kioskCommand(url: string): string {
  return `"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --kiosk --noerrdialogs ${url}`;
}

/** The same steps as plain text, to send to whoever sets up the TV. */
export function guideText(device: Device, screen: Screen, host: string): string {
  const url = displayUrl(screen.code);
  const code = screen.code;
  const head = `Lobby TV setup for "${screen.name}" (TV code ${code})`;
  switch (device) {
    case 'firetv':
      return [
        head,
        '',
        '1. Open the Lobby TV app on the Fire TV or Google TV device.',
        `2. Type the code ${code} with the remote and press OK. It remembers it, and starts by itself after a power cut.`,
        '',
        `App not on it yet? Install "Downloader" from the app store, open it, type ${host}/lobbytv.apk and install.`,
        `(The same link updates the app later; it keeps the code.)`,
        '',
        'TV turns on and off by itself: turn on HDMI-CEC in the TV\'s settings (Samsung: Anynet+, LG: SimpLink,',
        'Sony: BRAVIA Sync, Vizio/TCL/Hisense: CEC). On a Fire TV: Settings > Display & Sounds > HDMI CEC Device Control: On.',
        '',
        `Buying one? ${GOOD_DEVICES}. Not these: ${BAD_DEVICES}.`,
      ].join('\n');
    case 'computer':
      return [
        head,
        '',
        `1. Open this link in Chrome or Edge: ${url}`,
        '2. Click anywhere on the page: it fills the screen.',
        '',
        'To keep the address bar away for good, install it as an app:',
        '- Chrome: menu (three dots, top right) > Cast, save, and share > Install page as app > Install.',
        '- Edge: menu (three dots) > Apps > Install this site as an app.',
        '- Then open "Lobby TV" from the Start menu or Dock. Press F11 (Mac: Control+Command+F) for full screen.',
        '',
        'Or just press F11 (Mac: Control+Command+F). On a school or work computer, installing may be turned off; use F11.',
        '',
        'Computer used only for the TV (Windows): make a desktop shortcut with this target, then move it into the',
        'Startup folder (Windows key + R, type shell:startup, press Enter). It then opens full screen by itself:',
        kioskCommand(url),
        '',
        'Keep the computer awake:',
        '- Windows: Settings > System > Power > Screen and sleep: "Never" when plugged in.',
        '  Laptop lid closed: Control Panel > Power Options > Choose what closing the lid does > Do nothing (plugged in).',
        '- Mac: System Settings > Lock Screen: turn display off "Never" on power adapter, and',
        '  Battery (or Displays > Advanced) > Prevent automatic sleeping when the display is off: On.',
        '',
        'Simplest of all: a streaming stick on each TV instead of a computer (see "Fire TV / Google TV").',
      ].join('\n');
    case 'smarttv':
      return [
        head,
        '',
        "1. Open the TV's web browser app (Samsung: Internet, LG: Web Browser).",
        `2. Go to ${url}`,
        "3. Choose full screen in the browser's menu (or press OK on the remote and pick full screen).",
        '',
        'Some TV browsers stop after a while or show a screensaver. A Fire TV or Google TV stick is the most reliable.',
      ].join('\n');
    default:
      return [
        head,
        '',
        'Roku, Apple TV and Chromecast have no proper web browser, so they cannot show Lobby TV by themselves.',
        `- Easiest: plug in a streaming stick that can install the Lobby TV app: ${GOOD_DEVICES}.`,
        `- Or connect a computer or laptop with an HDMI cable and open ${url}`,
      ].join('\n');
  }
}

export function ScreenGuide({ screen, onClose, intro }: { screen: Screen; onClose: () => void; intro?: ReactNode }) {
  const { toast, fail } = useFeedback();
  const [device, setDevice] = useState<Device>('firetv');
  const url = displayUrl(screen.code);
  const host = window.location.host;
  const copy = async (text: string, done: string) => {
    if (await copyText(text)) toast(done);
    else fail(new Error('Could not copy. Select the text and copy it by hand.'));
  };
  const message = guideText(device, screen, host);

  return (
    <Modal
      title={`Put “${screen.name}” on a screen`}
      onClose={onClose}
      wide
      footer={
        <>
          {canShare && (
            <Button icon={<Send size={18} />} onClick={() => void shareText(`Lobby TV: ${screen.name}`, message)}>
              Send these steps
            </Button>
          )}
          <Button icon={<Copy size={18} />} onClick={() => void copy(message, 'Steps copied. Paste them into a text or email.')}>
            Copy these steps
          </Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      {intro}
      <div className="guide-code">
        <span className="muted small">TV code</span>
        <div className="big-code" aria-label={`Code ${screen.code.split('').join(' ')}`}>
          {screen.code.slice(0, 3)} {screen.code.slice(3)}
        </div>
      </div>

      <p className="guide-question">What is plugged into this TV?</p>
      <div className="device-picker" role="tablist" aria-label="Device">
        {DEVICES.map((d) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={device === d.id}
            className={device === d.id ? 'active' : ''}
            onClick={() => setDevice(d.id)}
          >
            {d.icon}
            <span>{d.label}</span>
          </button>
        ))}
      </div>

      <div className="guide-body" role="tabpanel">
        {device === 'firetv' && (
          <>
            <p className="guide-best">
              Best choice: no computer needed. Always full screen, works on Wi-Fi, keeps showing with no internet, starts by itself after a
              power cut, and can turn the TV on and off by itself.
            </p>
            <ol className="steps">
              <li>
                Turn on the TV and open the <strong>Lobby TV</strong> app on the Fire TV or Google TV device.
              </li>
              <li>
                Type the code <strong>{screen.code}</strong> with the remote, then press <strong>OK</strong>.
              </li>
              <li>That's it. The TV remembers the code.</li>
            </ol>
            <p className="muted small">
              App not on it yet? Install the free <strong>Downloader</strong> app from the app store, open it and type{' '}
              <strong>{host}/lobbytv.apk</strong>, then install. The same link updates the app later (it keeps the code).
            </p>
            <h3 className="guide-h">Turn the TV on and off by itself</h3>
            <ul className="steps">
              <li>
                On the TV, turn on <strong>HDMI-CEC</strong> (Samsung: <em>Anynet+</em>, LG: <em>SimpLink</em>, Sony: <em>BRAVIA Sync</em>,
                Vizio, TCL, Hisense: <em>CEC</em>).
              </li>
              <li>
                On a Fire TV: <em>Settings → Display &amp; Sounds → HDMI CEC Device Control</em> → On.
              </li>
              <li>
                Then set the times on the <strong>TVs</strong> page, under <em>Turn the TVs on and off</em>.
              </li>
            </ul>
            <p className="muted small">
              Buying one? Get a {GOOD_DEVICES}. Not the {BAD_DEVICES.replace(' run', ': they run')}. To check a Fire TV:{' '}
              <em>Settings → My Fire TV → About</em> should say Fire OS.
            </p>
          </>
        )}

        {device === 'computer' && (
          <>
            <ol className="steps">
              <li>
                Open this link in <strong>Chrome</strong> or <strong>Edge</strong>:{' '}
                <a href={url} target="_blank" rel="noreferrer">
                  {url}
                </a>{' '}
                <button type="button" className="link-btn" onClick={() => void copy(url, 'Link copied.')}>
                  <Copy size={14} /> Copy link
                </button>
              </li>
              <li>
                <strong>Click anywhere</strong> on the TV page: it fills the screen. (Double-click or press F to leave full screen.)
              </li>
            </ol>

            <h3 className="guide-h">Get rid of the address bar for good</h3>
            <div className="guide-options">
              <div className="guide-option">
                <strong>Install it as an app (best)</strong>
                <ul>
                  <li>
                    <strong>Chrome:</strong> menu <kbd>⋮</kbd> (top right) → <em>Cast, save, and share</em> → <em>Install page as app</em>{' '}
                    → Install. Or click <em>Install as an app</em> on the TV page itself.
                  </li>
                  <li>
                    <strong>Edge:</strong> menu <kbd>⋯</kbd> → <em>Apps</em> → <em>Install this site as an app</em>.
                  </li>
                  <li>
                    Open <strong>Lobby TV</strong> from the Start menu, desktop or Dock: no address bar. Press <kbd>F11</kbd> (Mac:{' '}
                    <kbd>Control</kbd>+<kbd>Command</kbd>+<kbd>F</kbd>) for full screen.
                  </li>
                </ul>
              </div>
              <div className="guide-option">
                <strong>Quick: full screen key</strong>
                <ul>
                  <li>
                    Windows: <kbd>F11</kbd>. Mac: <kbd>Control</kbd>+<kbd>Command</kbd>+<kbd>F</kbd>. Chromebook: the full-screen key
                    (top row).
                  </li>
                  <li>School or work computers can block installing apps: use this instead.</li>
                </ul>
              </div>
              <div className="guide-option">
                <strong>A computer just for the TV (Windows)</strong>
                <ul>
                  <li>
                    Right-click the desktop → <em>New</em> → <em>Shortcut</em>, paste this, and name it Lobby TV:
                    <code className="guide-command">{kioskCommand(url)}</code>
                    <button type="button" className="link-btn" onClick={() => void copy(kioskCommand(url), 'Shortcut copied.')}>
                      <Copy size={14} /> Copy
                    </button>
                  </li>
                  <li>
                    Press <kbd>Windows</kbd>+<kbd>R</kbd>, type <code>shell:startup</code>, press Enter, and move the shortcut into that
                    folder. It now opens full screen every time the computer starts. (<kbd>Alt</kbd>+<kbd>F4</kbd> closes it.)
                  </li>
                </ul>
              </div>
            </div>
            <h3 className="guide-h">Keep the computer awake</h3>
            <ul className="steps">
              <li>
                <strong>Windows:</strong> <em>Settings → System → Power → Screen and sleep</em>: <em>Never</em> when plugged in. Laptop with
                the lid closed: <em>Control Panel → Power Options → Choose what closing the lid does</em> → <em>Do nothing</em> (plugged in).
              </li>
              <li>
                <strong>Mac:</strong> <em>System Settings → Lock Screen</em>: turn display off <em>Never</em> on power adapter, and{' '}
                <em>Battery</em> (or <em>Displays → Advanced</em>) → <em>Prevent automatic sleeping when the display is off</em>.
              </li>
            </ul>
            <p className="muted small">
              Simplest of all: a streaming stick on each TV instead of a computer (see <strong>Fire TV / Google TV</strong>). No laptop to
              keep awake.
            </p>
          </>
        )}

        {device === 'smarttv' && (
          <>
            <ol className="steps">
              <li>
                Open the TV's web browser app (Samsung: <strong>Internet</strong>, LG: <strong>Web Browser</strong>).
              </li>
              <li>
                Go to <strong>{url}</strong>
              </li>
              <li>Choose full screen in the browser's menu, or press OK on the remote and pick full screen.</li>
            </ol>
            <p className="muted small">Some TV browsers stop after a while or show a screensaver. A Fire TV or Google TV stick is the most reliable.</p>
          </>
        )}

        {device === 'other' && (
          <>
            <p>Roku, Apple TV and Chromecast have no proper web browser, so they can't show Lobby TV by themselves.</p>
            <ul className="steps">
              <li>
                <strong>Easiest:</strong> plug in a streaming stick that can install the Lobby TV app: {GOOD_DEVICES}.
              </li>
              <li>
                Or connect a computer or laptop with an HDMI cable and follow the <strong>Computer</strong> steps.
              </li>
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}
