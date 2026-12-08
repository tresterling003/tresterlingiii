/*
 * Full screen in a normal browser (computer, smart TV browser): the TV page can't hide the
 * address bar by itself; the browser only allows it after a click or key press. So:
 *   - a click, OK/Enter or F goes full screen (double-click or F again leaves it),
 *   - a short hint says so, with the F11 tip (stays full screen through the nightly refresh)
 *     and an "Install as an app" button where the browser offers it (opens with no address bar).
 * Never shown in the Fire TV app or the admin preview, or when already full screen.
 */
import { h } from './dom';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}

const HINT_MS = 20_000;
const AGAIN_MS = 7_000;

function isFullscreen(): boolean {
  const doc = document as Document & { webkitFullscreenElement?: Element };
  if (doc.fullscreenElement || doc.webkitFullscreenElement) return true;
  // Browser full screen (F11) doesn't set fullscreenElement; the window then covers the whole screen.
  return window.innerHeight >= screen.height - 2 && window.innerWidth >= screen.width - 2;
}

function enterFullscreen(): void {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  if (el.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
  else el.webkitRequestFullscreen?.();
}

function exitFullscreen(): void {
  const doc = document as Document & { webkitExitFullscreen?: () => void; webkitFullscreenElement?: Element };
  if (doc.fullscreenElement && document.exitFullscreen) void document.exitFullscreen().catch(() => undefined);
  else if (doc.webkitFullscreenElement) doc.webkitExitFullscreen?.();
}

export function setUpFullscreen(stage: HTMLElement): void {
  const inFireTvApp = /LobbyTV\//.test(navigator.userAgent);
  let installPrompt: InstallPrompt | null = null;

  const install = h('button', { type: 'button', class: 'fs-install hidden', text: 'Install as an app' });
  const hint = h(
    'div',
    { class: 'fs-hint hidden', role: 'status' },
    h('strong', { text: 'Click anywhere (or press OK) for full screen' }),
    h('span', { text: 'Press F11 on a computer to keep it full screen, even after the nightly refresh.' }),
    install,
  );
  stage.appendChild(hint);

  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  const show = (ms: number) => {
    if (inFireTvApp || isFullscreen()) return hide();
    hint.classList.remove('hidden');
    document.body.classList.add('fs-cursor');
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, ms);
  };
  const hide = () => {
    hint.classList.add('hidden');
    document.body.classList.remove('fs-cursor');
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // show our own button instead of the browser's banner
    installPrompt = event as InstallPrompt;
    install.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    install.classList.add('hidden');
  });
  install.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!installPrompt) return;
    void installPrompt.prompt().catch(() => undefined);
    installPrompt = null;
    install.classList.add('hidden');
  });

  if (inFireTvApp) return; // the app is always full screen

  // A double-click starts with a click, which goes full screen; only a later double-click leaves it.
  let enteredAt = 0;
  const enter = () => {
    enteredAt = Date.now();
    enterFullscreen();
  };
  window.addEventListener('click', () => {
    if (!isFullscreen()) enter();
    hide();
  });
  window.addEventListener('dblclick', () => {
    if (isFullscreen() && Date.now() - enteredAt > 800) exitFullscreen();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'f' || event.key === 'F') {
      if (isFullscreen()) exitFullscreen();
      else enter();
    } else if ((event.key === 'Enter' || event.key === ' ') && !isFullscreen()) {
      enter();
    } else return;
    hide();
  });

  let lastMove = 0;
  window.addEventListener('mousemove', () => {
    const now = Date.now();
    if (now - lastMove < 1500) return;
    lastMove = now;
    if (hint.classList.contains('hidden')) show(AGAIN_MS);
  });
  window.addEventListener('resize', () => {
    if (isFullscreen()) hide();
  });

  setTimeout(() => show(HINT_MS), 1500);
}
