// Icons: isometric block icons drawn on a 2D canvas (cached), plus small inline SVG UI icons.
import { BLOCKS } from '../world/blocks';

const cache = new Map<string, string>();

function shade(c: number, k: number): string {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((c >> 8) & 255) * k));
  const b = Math.min(255, Math.round((c & 255) * k));
  return `rgb(${r},${g},${b})`;
}

/** Isometric cube icon for a block id, as a data URL. */
export function blockIcon(id: number, size = 64): string {
  const key = `b${id}:${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const def = BLOCKS[id];
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const s = size;
  const cx = s / 2;
  const top = s * 0.12;
  const w = s * 0.4;
  const h = s * 0.22;
  const d = s * 0.44;
  const alpha = def.transparent ? 0.7 : 1;
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  // top
  g.beginPath();
  g.moveTo(cx, top);
  g.lineTo(cx + w, top + h);
  g.lineTo(cx, top + 2 * h);
  g.lineTo(cx - w, top + h);
  g.closePath();
  g.fillStyle = shade(def.colors[0], 1.05);
  g.fill();
  // left
  g.beginPath();
  g.moveTo(cx - w, top + h);
  g.lineTo(cx, top + 2 * h);
  g.lineTo(cx, top + 2 * h + d);
  g.lineTo(cx - w, top + h + d);
  g.closePath();
  g.fillStyle = shade(def.colors[1], 0.86);
  g.fill();
  // right
  g.beginPath();
  g.moveTo(cx + w, top + h);
  g.lineTo(cx, top + 2 * h);
  g.lineTo(cx, top + 2 * h + d);
  g.lineTo(cx + w, top + h + d);
  g.closePath();
  g.fillStyle = shade(def.colors[1], 0.7);
  g.fill();
  g.globalAlpha = 1;
  // pattern hints
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = Math.max(1, s / 40);
  if (def.key === 'brick') {
    g.strokeStyle = 'rgba(255,240,230,0.6)';
    for (let i = 1; i < 4; i++) {
      const y = top + h + (d * i) / 4;
      g.beginPath();
      g.moveTo(cx - w, y);
      g.lineTo(cx, y + h);
      g.lineTo(cx + w, y);
      g.stroke();
    }
  } else if (def.key === 'glass') {
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = s / 16;
    g.beginPath();
    g.moveTo(cx - w, top + h);
    g.lineTo(cx, top + 2 * h);
    g.lineTo(cx + w, top + h);
    g.lineTo(cx, top);
    g.closePath();
    g.moveTo(cx, top + 2 * h);
    g.lineTo(cx, top + 2 * h + d);
    g.stroke();
  } else if (def.key === 'planks' || def.key === 'roof') {
    g.strokeStyle = 'rgba(0,0,0,0.15)';
    for (let i = 1; i < 4; i++) {
      const y = top + h + (d * i) / 4;
      g.beginPath();
      g.moveTo(cx - w, y);
      g.lineTo(cx, y + h);
      g.lineTo(cx + w, y);
      g.stroke();
    }
  } else if (def.emissive) {
    const grad = g.createRadialGradient(cx, top + h * 1.6, 2, cx, top + h * 1.6, s * 0.5);
    grad.addColorStop(0, 'rgba(255,255,220,0.8)');
    grad.addColorStop(1, 'rgba(255,255,200,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  }
  // outline
  g.strokeStyle = 'rgba(20,30,50,0.25)';
  g.lineWidth = Math.max(1, s / 48);
  g.beginPath();
  g.moveTo(cx, top);
  g.lineTo(cx + w, top + h);
  g.lineTo(cx + w, top + h + d);
  g.lineTo(cx, top + 2 * h + d);
  g.lineTo(cx - w, top + h + d);
  g.lineTo(cx - w, top + h);
  g.closePath();
  g.stroke();
  const url = cv.toDataURL();
  cache.set(key, url);
  return url;
}

export function cacheIcon(key: string, url: string): void {
  cache.set(key, url);
}
export function cachedIcon(key: string): string | undefined {
  return cache.get(key);
}

const P = (d: string, fill = 'currentColor') => `<path d="${d}" fill="${fill}"/>`;
const svg = (inner: string, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true">${inner}</svg>`;

export const ICONS = {
  money: svg(`<circle cx="12" cy="12" r="10" fill="#ffc83d"/><circle cx="12" cy="12" r="7.2" fill="#ffd96e"/>${P('M12.9 6.5v1.1c1.3.2 2.2 1 2.4 2.2h-1.8c-.1-.5-.6-.8-1.4-.8-.8 0-1.3.3-1.3.8 0 .4.4.7 1.6.9 2 .4 3 1 3 2.5 0 1.2-.9 2.1-2.5 2.3v1.1h-1.4v-1.1c-1.5-.2-2.5-1.1-2.6-2.4h1.8c.1.6.7.9 1.6.9.9 0 1.4-.3 1.4-.8 0-.4-.4-.7-1.6-.9-1.9-.3-2.9-1-2.9-2.4 0-1.1.8-2 2.3-2.2V6.5z', '#a66f00')}`),
  clock: svg(`<circle cx="12" cy="12" r="10" fill="#3fa7ff"/><circle cx="12" cy="12" r="7.5" fill="#fff"/>${P('M11 7h2v5.2l3.2 1.9-1 1.7L11 13.3z', '#23304a')}`),
  sun: svg(`<circle cx="12" cy="12" r="5" fill="#ffc83d"/>${P('M11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8-1.4 1.4zM15.6 17l1.4-1.4 2.8 2.8-1.4 1.4zM4.2 18.4l2.8-2.8 1.4 1.4-2.8 2.8zM15.6 7l2.8-2.8 1.4 1.4L17 8.4z', '#ffb020')}`),
  moon: svg(P('M15 2a10 10 0 1 0 7 17A8 8 0 0 1 15 2z', '#9bb0ff')),
  power: svg(`<circle cx="12" cy="12" r="10" fill="#6fdcbf"/>${P('M13.5 3 6 13.5h5l-1.5 7.5L17 10.5h-5z', '#1f6b55')}`),
  pause: svg(P('M7 5h4v14H7zM13 5h4v14h-4z')),
  grid: svg(P('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z')),
  star: svg(P('M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z')),
  lock: svg(`<rect x="4" y="10" width="16" height="12" rx="3" fill="#23304a"/>${P('M8 10V7a4 4 0 0 1 8 0v3h-2.2V7a1.8 1.8 0 0 0-3.6 0v3z', '#23304a')}<circle cx="12" cy="16" r="1.8" fill="#ffc83d"/>`),
  undo: svg(P('M9 5 3 10.5 9 16v-3.6c4.6 0 7.6 1.3 10 4.6-.9-4.7-3.8-8.6-10-9.4z')),
  redo: svg(P('M15 5l6 5.5-6 5.5v-3.6c-4.6 0-7.6 1.3-10 4.6.9-4.7 3.8-8.6 10-9.4z')),
  energy: svg(`<circle cx="12" cy="12" r="10" fill="#9b8cff"/>${P('M14.5 6.5a6 6 0 1 0 3 10.6 5 5 0 0 1-3-10.6z', '#fff')}`),
  hunger: svg(`<circle cx="12" cy="12" r="10" fill="#ff9f5a"/>${P('M8 6h1.4v4.4h.9V6h1.4v4.4h.9V6H14v5.2a2.3 2.3 0 0 1-1.6 2.2V18h-2.2v-4.6A2.3 2.3 0 0 1 8 11.2zM15.5 6c1.5 0 2 2 2 4s-.6 3-1.2 3.2V18h-1.8V6z', '#fff')}`),
  fun: svg(`<circle cx="12" cy="12" r="10" fill="#ffc83d"/><circle cx="9" cy="10" r="1.4" fill="#23304a"/><circle cx="15" cy="10" r="1.4" fill="#23304a"/>${P('M7.5 13.5h9a4.5 4.5 0 0 1-9 0z', '#23304a')}`),
  hygiene: svg(`<circle cx="12" cy="12" r="10" fill="#3fa7ff"/>${P('M12 5.5s4.5 4.8 4.5 7.8a4.5 4.5 0 0 1-9 0c0-3 4.5-7.8 4.5-7.8z', '#fff')}`),
  up: svg(P('M12 4l8 8h-5v8H9v-8H4z')),
  down: svg(P('M7 9.5h10L12 15z')),
  home: svg(P('M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z')),
  people: svg(`<circle cx="8" cy="8" r="3.2" fill="#3fa7ff"/><circle cx="16.5" cy="9" r="2.7" fill="#9b8cff"/>${P('M2.5 19c0-3.4 2.5-6 5.5-6s5.5 2.6 5.5 6z', '#3fa7ff')}${P('M12.5 19c.3-3 2-5 4-5s3.8 2 4 5z', '#9b8cff')}`),
  rotate: svg(P('M12 4a8 8 0 1 0 7.4 5h-2.3A6 6 0 1 1 12 6v3l4.5-4L12 1z')),
  close: svg(P('M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z')),
};
