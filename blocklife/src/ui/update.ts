// Installed-app support. Registers the service worker (the game starts offline and keeps its files
// on the device), and when a newer version has been published shows a small banner to restart
// into it. The game never reloads by itself, so nobody loses a session to an update.

/** Human-readable version, from the build id (UTC date and time of the build). */
export function versionLabel(): string {
  const id = __BUILD_ID__;
  return /^\d{12}/.test(id) ? `${id.slice(0, 4)}.${id.slice(4, 6)}.${id.slice(6, 8)}-${id.slice(8, 12)}` : id;
}

export function initUpdates(): void {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  // only when served over https (or localhost), and not inside someone else's page (artifact
  // previews run in a frame)
  if (!/^https?:$/.test(location.protocol) || !window.isSecureContext || window.top !== window.self) return;
  let reg: ServiceWorkerRegistration | null = null;
  navigator.serviceWorker
    .register('./sw.js')
    .then((r) => (reg = r))
    .catch(() => {});
  let shown = false;
  let last = 0;
  const check = async () => {
    if (shown || document.hidden || Date.now() - last < 60_000) return;
    last = Date.now();
    try {
      const res = await fetch('./version.json', { cache: 'no-store' });
      if (!res.ok) return;
      const { version } = (await res.json()) as { version?: string };
      if (!version || version === __BUILD_ID__) return;
      shown = true;
      await reg?.update().catch(() => {});
      showBanner();
    } catch {
      // offline: try again later
    }
  };
  setTimeout(check, 10_000);
  setInterval(check, 15 * 60_000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void check();
  });
}

function showBanner(): void {
  const el = document.createElement('div');
  el.className = 'update-banner';
  el.innerHTML = `<span>✨ New version ready</span><button class="go">Restart &amp; update</button><button class="later" aria-label="Later">✕</button>`;
  el.querySelector('.go')!.addEventListener('click', () => location.reload());
  el.querySelector('.later')!.addEventListener('click', () => el.remove());
  for (const ev of ['pointerdown', 'touchstart', 'mousedown']) el.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(el);
}
