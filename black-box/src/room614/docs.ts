import * as THREE from 'three';
import { Rng } from '../core/rng';
import { timeText, type CaseData, type SymbolId } from '../core/types';
import { canvas, texture } from './textures';

export type G = CanvasRenderingContext2D;
export const HAND = '"Segoe Script","Bradley Hand","Comic Neue","Comic Sans MS",cursive', TYPE = '"Courier New",Courier,monospace', SERIF = 'Georgia,"Times New Roman",serif';

export function sheet(w: number, h: number, color = '#efe7d3', seed = 'p'): [HTMLCanvasElement, G] {
  const [c, g] = canvas(w, h), r = new Rng(seed);
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r.next() < 0.5 ? '90,70,40' : '255,255,250'},${r.next() * 0.05})`; g.fillRect(r.range(0, w), r.range(0, h), r.range(1, 5), r.range(1, 3)); }
  for (let i = 0; i < 4; i++) { const x = r.range(0, w), y = r.range(0, h), R = r.range(60, 200), q = g.createRadialGradient(x, y, R * 0.2, x, y, R); q.addColorStop(0, 'rgba(120,90,50,0.07)'); q.addColorStop(1, 'rgba(120,90,50,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  const e = g.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(80,60,30,0.1)'); e.addColorStop(0.08, 'rgba(0,0,0,0)'); e.addColorStop(0.92, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(80,60,30,0.12)'); g.fillStyle = e; g.fillRect(0, 0, w, h);
  return [c, g];
}
/** Handwriting: each letter wanders a little. */
export function write(g: G, text: string, x: number, y: number, size: number, color: string, lh = 1.35, seed = 'h', center = false) {
  const r = new Rng(seed); g.fillStyle = color; g.font = `${size}px ${HAND}`; g.textAlign = 'left';
  text.split('\n').forEach((line, i) => {
    let cx = center ? x - g.measureText(line).width / 2 : x;
    for (const ch of line) { g.save(); g.translate(cx, y + i * size * lh + r.range(-1, 1) * size * 0.035); g.rotate(r.range(-0.035, 0.035)); g.fillText(ch, 0, 0); g.restore(); cx += g.measureText(ch).width; }
  });
}
export function crest(g: G, x: number, y: number, s: number, color: string) {
  g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = color; g.lineWidth = s * 0.045; g.beginPath(); g.arc(0, 0, s, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, s * 0.86, 0, 7); g.stroke();
  g.font = `bold ${s * 0.95}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('V', 0, s * 0.06); g.restore(); g.textBaseline = 'alphabetic';
}

export function note(d: CaseData) {
  const [c, g] = sheet(640, 820, '#eadfc4', 'note'); crest(g, 320, 86, 42, '#7a6a45');
  g.fillStyle = '#7a6a45'; g.textAlign = 'center'; g.font = `22px ${SERIF}`; g.fillText('THE VALE HOTEL', 320, 160);
  write(g, d.text.note, 320, 330, 50, '#1c2233', 1.55, 'n', true); return texture(c);
}
export function message(d: CaseData) {
  const [c, g] = sheet(820, 520, '#e9e2cc', 'msg'); g.strokeStyle = 'rgba(70,100,140,0.25)'; for (let y = 90; y < 520; y += 46) { g.beginPath(); g.moveTo(0, y); g.lineTo(820, y); g.stroke(); }
  write(g, d.text.message, 410, 235, 50, '#23303f', 1.6, 'm', true); return texture(c);
}
export function reservation(d: CaseData) {
  const [c, g] = sheet(900, 620, '#f0ead9', 'res'); g.fillStyle = '#1d3b38'; g.fillRect(0, 0, 900, 104); crest(g, 66, 52, 34, '#d9b978');
  g.fillStyle = '#d9b978'; g.font = `40px ${SERIF}`; g.textAlign = 'left'; g.fillText('THE VALE HOTEL', 120, 64); g.font = `20px ${SERIF}`; g.textAlign = 'right'; g.fillText('RESERVATION', 868, 60);
  const row = (k: string, v: string, y: number, big = false) => { g.textAlign = 'left'; g.fillStyle = '#6a624e'; g.font = `20px ${SERIF}`; g.fillText(k, 56, y); g.fillStyle = '#1a1a1a'; g.font = `bold ${big ? 60 : 32}px ${TYPE}`; g.fillText(v, 290, y + (big ? 12 : 4)); g.strokeStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.moveTo(56, y + 24); g.lineTo(844, y + 24); g.stroke(); };
  row('GUEST', d.text.guest, 170); row('ROOM', '614', 240); row('NIGHTS', '1', 310); row('CHECK-IN', timeText(d.time), 400, true); row('CHECK-OUT', '--:--', 480);
  g.strokeStyle = '#a3231c'; g.lineWidth = 5; g.beginPath(); g.ellipse(430, 392, 185, 46, -0.03, 0.3, 6.7); g.stroke();
  write(g, 'the clock stopped\nwhen you arrived', 560, 545, 27, '#a3231c', 1.25, 'r'); return texture(c);
}
export function booklet() {
  const [c, g] = sheet(600, 840, '#1d3b38', 'book'); crest(g, 300, 250, 92, '#d9b978'); g.fillStyle = '#d9b978'; g.textAlign = 'center'; g.font = `48px ${SERIF}`; g.fillText('THE VALE', 300, 430); g.font = `24px ${SERIF}`; g.fillText('Guest Services', 300, 480);
  g.font = `italic 22px ${SERIF}`; ['Front desk: lift the handset', 'Wardrobe safe: four digits', 'Lights: switch by the entrance', '', 'Check-out is at your discretion.'].forEach((t, i) => g.fillText(t, 300, 600 + i * 34)); return texture(c);
}
export function receipt(kind: number) {
  const [c, g] = sheet(360, 760, '#f3f0e6', 'rc' + kind); g.fillStyle = '#222'; g.textAlign = 'center'; g.font = `bold 30px ${TYPE}`; g.fillText('VALE BAR', 180, 60); g.font = `20px ${TYPE}`; g.fillText('ROOM 614', 180, 92); g.textAlign = 'left';
  const rows = kind ? ['1 COFFEE      4.00', '1 COFFEE      4.00', '1 COFFEE      4.00', '1 COFFEE      4.00', '', 'GUESTS          1', 'CUPS            4'] : ['1 TORCH, UV  18.00', '1 CASSETTE    6.00', '1 PHOTOGRAPH  0.00', '', 'CHARGED TO: SELF', '', 'SIGNED: YOU'];
  g.font = `24px ${TYPE}`; rows.forEach((t, i) => g.fillText(t, 36, 170 + i * 42)); g.textAlign = 'center'; g.font = `20px ${TYPE}`; g.fillText('SEE YOU TONIGHT', 180, 640); for (let i = 0; i < 50; i++) g.fillRect(50 + i * 5.2, 670, (i * 7919) % 4 + 1, 54); return texture(c);
}
export function evacuation() {
  const [c, g] = sheet(600, 760, '#f4f1e6', 'ev'); g.fillStyle = '#a3231c'; g.fillRect(0, 0, 600, 90); g.fillStyle = '#fff'; g.font = `bold 34px ${SERIF}`; g.textAlign = 'center'; g.fillText('IN CASE OF FIRE', 300, 58); g.strokeStyle = '#333'; g.lineWidth = 4;
  g.strokeRect(50, 150, 500, 420); for (let i = 0; i < 6; i++) { g.strokeRect(50 + i * 83.3, 150, 83.3, 165); g.strokeRect(50 + i * 83.3, 405, 83.3, 165); g.fillStyle = '#333'; g.font = `bold 24px ${SERIF}`; g.fillText('614', 92 + i * 83.3, 240); g.fillText('614', 92 + i * 83.3, 500); }
  g.fillStyle = '#a3231c'; g.beginPath(); g.arc(258, 200, 11, 0, 7); g.fill(); g.font = `22px ${SERIF}`; g.fillText('YOU ARE HERE', 300, 630); g.fillStyle = '#333'; g.fillText('Proceed calmly to the nearest exit.', 300, 680); return texture(c);
}
export function reader(state: 'off' | 'ready' | 'ok') {
  const [c, g] = canvas(256, 384); g.fillStyle = '#121416'; g.fillRect(0, 0, 256, 384); g.strokeStyle = state === 'off' ? '#2a2d30' : '#8d959c'; g.lineWidth = 7; g.strokeRect(66, 150, 124, 84); g.fillStyle = g.strokeStyle; g.fillRect(66, 170, 124, 14);
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(128, 285, 16 + i * 14, -2.4, -0.7); g.stroke(); }
  g.fillStyle = state === 'off' ? '#1d1f21' : state === 'ready' ? '#ffb02e' : '#39e07a'; g.beginPath(); g.arc(128, 70, 24, 0, 7); g.fill(); g.font = 'bold 26px Arial'; g.textAlign = 'center'; if (state !== 'off') g.fillText(state === 'ready' ? 'PRESENT CARD' : 'OPEN', 128, 350); return texture(c);
}
export function keycard() {
  const [c, g] = canvas(640, 400); const q = g.createLinearGradient(0, 0, 640, 400); q.addColorStop(0, '#24524b'); q.addColorStop(1, '#122825'); g.fillStyle = q; g.fillRect(0, 0, 640, 400); g.fillStyle = '#0c0d0e'; g.fillRect(0, 300, 640, 62); crest(g, 110, 110, 58, '#d9b978'); g.fillStyle = '#d9b978'; g.font = `44px ${SERIF}`; g.fillText('THE VALE', 200, 106); g.font = `bold 60px ${SERIF}`; g.fillText('614', 200, 180); return texture(c);
}
export function cassette() {
  const [c, g] = canvas(640, 400); g.fillStyle = '#1a1b1d'; g.fillRect(0, 0, 640, 400); g.fillStyle = '#e8dfc6'; g.fillRect(40, 34, 560, 236); g.fillStyle = '#b5432f'; g.fillRect(40, 214, 560, 24); g.fillStyle = '#d58a34'; g.fillRect(40, 238, 560, 16);
  write(g, 'for me, next time', 90, 100, 44, '#1c2233', 1.3, 'cs'); g.fillStyle = '#111'; g.fillRect(170, 130, 300, 74); for (const x of [225, 415]) { g.fillStyle = '#eee'; g.beginPath(); g.arc(x, 167, 27, 0, 7); g.fill(); g.fillStyle = '#111'; for (let i = 0; i < 6; i++) { g.save(); g.translate(x, 167); g.rotate(i * 1.047); g.fillRect(-3, 12, 6, 12); g.restore(); } } return texture(c);
}

/** One screen-printed emblem per symbol. White on transparent, so any colour or light can be applied. */
export function glyph(g: G, s: SymbolId, x: number, y: number, r: number, color: string) {
  g.save(); g.translate(x, y); g.scale(r / 100, r / 100); g.fillStyle = g.strokeStyle = color; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round';
  const line = (...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  if (s === 'tree') { line(0, 95, 0, 10); line(0, 55, -28, 22); line(0, 40, 30, 8); g.beginPath(); for (const [a, b, q] of [[0, -45, 48], [-42, -12, 34], [42, -14, 34], [-26, -52, 32], [28, -54, 32]]) { g.moveTo(a + q, b); g.arc(a, b, q, 0, 7); } g.stroke(); }
  if (s === 'moon') { g.beginPath(); g.arc(-6, 0, 82, 0.72, 5.56); g.arc(38, 0, 62, 4.98, 1.3, true); g.closePath(); g.fill(); }
  if (s === 'bird') { g.beginPath(); g.moveTo(-95, -30); g.quadraticCurveTo(-40, -74, -4, -8); g.quadraticCurveTo(36, -76, 95, -40); g.quadraticCurveTo(48, -30, 22, 22); g.quadraticCurveTo(4, 50, -22, 62); g.quadraticCurveTo(-14, 34, -24, 14); g.quadraticCurveTo(-48, -28, -95, -30); g.fill(); }
  if (s === 'eye') { g.beginPath(); g.moveTo(-95, 0); g.quadraticCurveTo(0, -92, 95, 0); g.quadraticCurveTo(0, 92, -95, 0); g.stroke(); g.beginPath(); g.arc(0, 0, 31, 0, 7); g.fill(); for (let i = -2; i <= 2; i++) line(i * 30, -60 + Math.abs(i) * 7, i * 38, -86 + Math.abs(i) * 11); }
  if (s === 'ship') { g.beginPath(); g.moveTo(-85, 38); g.lineTo(85, 38); g.lineTo(56, 82); g.lineTo(-58, 82); g.closePath(); g.fill(); line(0, 30, 0, -92); g.beginPath(); g.moveTo(10, -86); g.lineTo(72, 20); g.lineTo(10, 20); g.fill(); g.beginPath(); g.moveTo(-10, -62); g.lineTo(-58, 20); g.lineTo(-10, 20); g.fill(); }
  if (s === 'key') { g.beginPath(); g.arc(0, -52, 34, 0, 7); g.stroke(); line(0, -18, 0, 90); line(0, 88, 32, 88); line(0, 58, 24, 58); }
  g.restore();
}

/** Four moody oil paintings' worth of variety from one painter. */
export function painting(s: SymbolId) {
  const W = 640, H = 800, [c, g] = canvas(W, H), r = new Rng('oil' + s);
  const pal: Record<SymbolId, string[]> = { tree: ['#2c3a34', '#6c6a43', '#12100d', '#b58b3c'], moon: ['#101a30', '#2f4566', '#0a0d16', '#e9dfba'], bird: ['#5a4238', '#b98a5c', '#241713', '#1a1310'], eye: ['#3a1719', '#6f2c28', '#160809', '#e4d3b4'], ship: ['#1d343c', '#6a8483', '#0c171b', '#d9c79c'], key: ['#2d2a20', '#70613a', '#14120c', '#d2a34c'] };
  const p = pal[s], q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, p[0]); q.addColorStop(0.62, p[1]); q.addColorStop(1, p[2]); g.fillStyle = q; g.fillRect(0, 0, W, H);
  const strokes = (n: number, cols: string[], y0: number, y1: number, len: number, a: number, rot = 0) => { for (let i = 0; i < n; i++) { g.save(); g.globalAlpha = r.range(0.2, 1) * a; g.translate(r.range(0, W), r.range(y0, y1)); g.rotate(rot + r.range(-0.3, 0.3)); g.fillStyle = r.pick(cols); g.beginPath(); g.ellipse(0, 0, len * r.range(0.4, 1.2), len * r.range(0.06, 0.16), 0, 0, 7); g.fill(); g.restore(); } g.globalAlpha = 1; };
  strokes(520, [p[0], p[1]], 0, H * 0.7, 60, 0.35); strokes(320, [p[2], p[1]], H * 0.62, H, 70, 0.4);
  g.shadowColor = p[3]; g.shadowBlur = s === 'moon' ? 90 : 26; glyph(g, s, W / 2, H * 0.42, s === 'eye' ? 230 : 205, p[3]); g.shadowBlur = 0;
  strokes(240, [p[3], p[1], p[2]], H * 0.15, H * 0.72, 26, 0.13, 0.5); strokes(150, [p[2]], H * 0.8, H, 60, 0.6);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r.next() < 0.5 ? '255,240,210' : '0,0,0'},0.05)`; g.fillRect(r.range(0, W), r.range(0, H), 3, 1); }
  const v = g.createRadialGradient(W / 2, H * 0.45, 200, W / 2, H * 0.45, 560); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,6,2,0.65)'); g.fillStyle = v; g.fillRect(0, 0, W, H); return texture(c);
}
/** What is pencilled on the wall behind a painting. */
export function behind(s: SymbolId, n: number) { const [c, g] = sheet(512, 640, '#b9ab8c', 'bh' + s); write(g, String(n), 256, 420, 300, '#5c1714', 1, 'b' + s, true); glyph(g, s, 256, 540, 46, 'rgba(60,40,30,0.8)'); return texture(c); }

export function uvMark(s: SymbolId, i: number) { const [c, g] = canvas(256, 320); glyph(g, s, 128, 130, 92, '#fff'); for (let k = 0; k <= i; k++) { g.beginPath(); g.arc(128 + (k - i / 2) * 30, 285, 9, 0, 7); g.fillStyle = '#fff'; g.fill(); } return texture(c, false); }
export function uvScrawl(text: string, tally = 0) { const [c, g] = canvas(1024, 512); if (text) write(g, text, 512, 220, 92, '#fff', 1.3, text, true); g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; const r = new Rng('tally'); for (let i = 0; i < tally; i++) { const k = Math.floor(i / 5), x = 60 + (k % 9) * 108 + (i % 5) * 18, y = 60 + Math.floor(k / 9) * 118; g.beginPath(); if (i % 5 === 4) { g.moveTo(x - 82, y + 70); g.lineTo(x + 2, y + 12); } else { g.moveTo(x + r.range(-4, 4), y); g.lineTo(x + r.range(-4, 4), y + 82); } g.stroke(); } return texture(c, false); }

/** Turns a rendered view into an old photograph. */
export function photograph(src: HTMLCanvasElement, crop: number, figure = false, torn = false) {
  const W = 640, H = 480, [c, g] = canvas(W, H); g.fillStyle = '#e8e0cd'; g.fillRect(0, 0, W, H); const h = src.height * crop, w = h * (584 / 424); g.save(); g.beginPath(); g.rect(28, 28, 584, 424); g.clip(); g.filter = 'grayscale(1) sepia(0.55) contrast(1.15) brightness(1.7)'; g.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 28, 28, 584, 424); g.filter = 'none';
  if (figure) { g.filter = 'blur(3px)'; g.fillStyle = 'rgba(16,11,8,0.93)'; g.beginPath(); g.ellipse(322, 196, 26, 34, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(262, 452); g.bezierCurveTo(262, 280, 268, 244, 322, 236); g.bezierCurveTo(378, 244, 384, 280, 384, 452); g.fill(); g.filter = 'none'; g.strokeStyle = '#e8e0cd'; g.lineWidth = 3; const r = new Rng('scratch'); for (let i = 0; i < 26; i++) { g.beginPath(); g.moveTo(322 + r.range(-32, 32), 196 + r.range(-36, 36)); g.lineTo(322 + r.range(-32, 32), 196 + r.range(-36, 36)); g.stroke(); } }
  const r = new Rng('grain'); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r.next() < 0.5 ? '0,0,0' : '255,245,220'},0.09)`; g.fillRect(r.range(28, 612), r.range(28, 452), 2, 2); } g.restore();
  if (torn) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(W, 0); for (let y = 0; y <= H; y += 14) g.lineTo(W - 8 - r.range(0, 12), y); g.lineTo(W, H); g.fill(); g.globalCompositeOperation = 'source-over'; } return c;
}
export function sevenSeg(w = 256, h = 96) {
  const [c, g] = canvas(w, h), t = texture(c); let last = '';
  const seg: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcfgd', '-': 'g', ' ': '', E: 'afged', r: 'eg', o: 'cdeg', P: 'abfge', n: 'ceg', L: 'fed', d: 'bcdeg' };
  return { tex: t as THREE.Texture, draw(text: string, color: string, pm = false) {
    const k = text + color + pm; if (k === last) return; last = k; g.fillStyle = '#070808'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 8; g.lineWidth = h * 0.085; g.lineCap = 'round';
    const dh = h * 0.6, dw = dh * 0.52, gap = dh * 0.3, n = text.length, colon = text.includes(':'), tot = (n - (colon ? 1 : 0)) * (dw + gap) + (colon ? gap * 1.2 : 0) - gap; let x = (w - tot) / 2 + (colon ? 6 : 0); const y = h * 0.2;
    for (const ch of text) { if (ch === ':') { g.beginPath(); g.arc(x + gap * 0.1, y + dh * 0.3, 5, 0, 7); g.arc(x + gap * 0.1, y + dh * 0.7, 5, 0, 7); g.fill(); x += gap * 1.2; continue; }
      const L = { a: [0, 0, 1, 0], b: [1, 0, 1, 0.5], c: [1, 0.5, 1, 1], d: [0, 1, 1, 1], e: [0, 0.5, 0, 1], f: [0, 0, 0, 0.5], g: [0, 0.5, 1, 0.5] } as Record<string, number[]>; for (const s of seg[ch] ?? '') { const q = L[s], i = 0.09; g.beginPath(); g.moveTo(x + dw * (q[0] + (q[2] - q[0]) * i), y + dh * (q[1] + (q[3] - q[1]) * i)); g.lineTo(x + dw * (q[2] - (q[2] - q[0]) * i), y + dh * (q[3] - (q[3] - q[1]) * i)); g.stroke(); } x += dw + gap; }
    if (pm) { g.beginPath(); g.arc(16, h * 0.3, 6, 0, 7); g.fill(); g.shadowBlur = 0; g.font = 'bold 15px Arial'; g.textAlign = 'left'; g.fillText('PM', 6, h * 0.62); } g.shadowBlur = 0; t.needsUpdate = true;
  } };
}

export function matchbook() { const [c, g] = canvas(256, 170); g.fillStyle = '#1c2f57'; g.fillRect(0, 0, 256, 170); g.strokeStyle = '#c9a45c'; g.lineWidth = 5; g.strokeRect(10, 10, 236, 150); g.fillStyle = '#e9dcb8'; g.textAlign = 'center'; g.font = `italic 42px ${SERIF}`; g.fillText('The Blue', 128, 76); g.fillText('Room', 128, 122); g.font = `16px ${SERIF}`; g.fillText('13th FLOOR', 128, 148); return texture(c); }
export function fob(n: string) { const [c, g] = canvas(256, 120); g.fillStyle = '#7d2b26'; g.fillRect(0, 0, 256, 120); g.fillStyle = '#e3c37a'; g.textAlign = 'center'; g.font = `bold 78px ${SERIF}`; g.fillText(n, 128, 86); return texture(c); }
export function polaroid() {
  const [c, g] = canvas(420, 512); g.fillStyle = '#efeadd'; g.fillRect(0, 0, 420, 512); const q = g.createRadialGradient(210, 180, 20, 210, 200, 230); q.addColorStop(0, '#6d5a43'); q.addColorStop(1, '#0d0c10'); g.fillStyle = q; g.fillRect(28, 30, 364, 366);
  g.fillStyle = '#b9b09c'; g.beginPath(); g.ellipse(210, 330, 170, 74, 0, 0, 7); g.fill(); g.fillStyle = '#d9d2c2'; g.beginPath(); g.ellipse(150, 212, 92, 44, -0.15, 0, 7); g.fill(); g.fillStyle = '#5b4030'; g.beginPath(); g.ellipse(168, 208, 40, 33, 0.3, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(320, 60, 40, 336); g.beginPath(); g.arc(340, 80, 26, 0, 7); g.fill();
  write(g, 'you, 3:14 AM', 210, 458, 40, '#22324a', 1, 'pol', true); return texture(c);
}
