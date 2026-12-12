import './ui/style.css';
import { Game } from './game/game';

declare global {
  interface Window {
    __ready?: boolean;
    __game?: Game;
  }
}

function fail(msg: string) {
  const ui = document.getElementById('ui')!;
  ui.style.pointerEvents = 'auto';
  ui.innerHTML = `<div style="position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;font-family:sans-serif;color:#fff;background:#0b0a12"><div><h1 style="color:#ffd23f">ZANSHIN</h1><p>${msg}</p></div></div>`;
}

function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

if (!webglOk()) {
  fail('Your browser or device does not support WebGL, which this game needs. Try a recent Chrome, Edge, Firefox or Safari.');
} else {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const ui = document.getElementById('ui') as HTMLElement;
  const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  document.body.classList.toggle('is-touch', touch);
  try {
    const game = new Game(canvas, ui);
    window.__game = game;
    game.boot();
    // keep the body class in sync with the last-used input device (for layout tweaks)
    setInterval(() => document.body.classList.toggle('is-touch', game.input.device === 'touch'), 500);
    window.__ready = true;
  } catch (e) {
    console.error(e);
    fail(`Something went wrong while starting the game: ${(e as Error).message}`);
  }
  // stop iOS double-tap zoom and context menus during play
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    // no service worker shipped; keep the hook for future offline support
  }
}
