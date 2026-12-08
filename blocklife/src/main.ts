import '@fontsource/fredoka/latin-400.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import './ui/styles.css';
import { Game } from './game';
import { initUpdates } from './ui/update';

// Block pinch-zoom and double-tap zoom on iOS (viewport meta alone is ignored there).
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener(
  'touchmove',
  (e) => {
    const t = e.target as HTMLElement;
    if (!t.closest('.card, .sheet-body, .scroll, .mats')) e.preventDefault();
  },
  { passive: false },
);

const app = document.getElementById('app')!;
function hasWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

if (!hasWebGL2()) {
  app.innerHTML = '<div class="overlay"><div class="card"><h2>WebGL 2 needed</h2><p>BlockLife needs a browser with WebGL 2 (any recent Chrome, Safari, Edge or Firefox).</p></div></div>';
} else {
  const game = new Game(app);
  (window as unknown as { __bl: Game }).__bl = game;
  const params = new URLSearchParams(location.search);
  void game.start({
    id: 'dev',
    name: 'My Plot',
    mode: (params.get('mode') as 'plot' | 'city') || 'city',
    seed: params.get('seed') || 'maple-12345',
    creative: params.get('creative') === '1',
  });
}

initUpdates();
