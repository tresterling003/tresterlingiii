import * as THREE from 'three';
import { BRANDS, WESTERN, WORD, MORSE } from '../core/cases/western';
import type { Action } from '../core/types';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mmss } from '../core/rooms';
import type { Beat } from '../show';
import type { GameSave } from '../core/save';
import { box, cyl, lathe, sphere, tube, xf, type Geo } from '../engine/geo';
import type { Hand, Item } from '../engine/interact';
import type { Stage } from '../engine/stage';
import { type G, HAND, SERIF, TYPE, write } from '../room614/docs';
import { moving, type Bit } from '../room614/kit';
import { AX, flat } from './builder';
import type { Models } from './models';
import { bar, Burst, center, draw, drawPaper, Face, fix, keyBits, openBox, person, room, sky, stand, woodBarrel } from './parts';
import type { Place } from './place';
import { Room, type RoomContext, type RoomSpec } from './room';

const PI = Math.PI, DARK = '#8a6a4e', IRON = '#8a8784';
const DOOR = { x0: 0.75, x1: 1.65, h: 2.1 }, WIN = { x0: -2.15, x1: -0.35, y0: 0.95, y1: 2.25 }, CELL = { x0: 0.9, z0: 0.55, d0: 1.15, d1: 1.95 };
const BELL = new THREE.Vector3(-2.1, 4.25, -16);

/** Burned marks: one, two or three notches under a picture. */
function brand(g: G, kind: string, x: number, y: number, s: number, color: string) {
  g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = color; g.lineWidth = s * 0.12; g.lineJoin = g.lineCap = 'round'; g.beginPath();
  if (kind === 'star') { for (let i = 0; i <= 10; i++) { const a = i * PI / 5 - PI / 2, r = i % 2 ? s * 0.4 : s; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); }
  if (kind === 'skull') { g.arc(0, -s * 0.2, s * 0.72, 0.75 * PI, 2.25 * PI); g.lineTo(s * 0.34, s * 0.8); g.lineTo(-s * 0.34, s * 0.8); g.closePath(); g.stroke(); for (const k of [-1, 1]) { g.beginPath(); g.arc(k * s * 0.28, -s * 0.15, s * 0.16, 0, 7); g.fill(); } g.beginPath(); g.moveTo(0, s * 0.12); g.lineTo(-s * 0.09, s * 0.3); g.lineTo(s * 0.09, s * 0.3); g.fill(); }
  if (kind === 'cactus') { g.lineWidth = s * 0.26; g.moveTo(0, s * 0.95); g.lineTo(0, -s * 0.9); g.moveTo(0, s * 0.35); g.lineTo(-s * 0.6, s * 0.2); g.lineTo(-s * 0.6, -s * 0.3); g.moveTo(0, s * 0.05); g.lineTo(s * 0.6, -s * 0.1); g.lineTo(s * 0.6, -s * 0.55); g.stroke(); }
  if (kind === 'moon') { g.arc(0, 0, s * 0.85, 0.4, 5.9); g.arc(s * 0.35, 0, s * 0.62, 5.5, 0.8, true); g.closePath(); g.stroke(); }
  if (kind === 'horseshoe') { g.lineWidth = s * 0.26; g.arc(0, -s * 0.1, s * 0.62, 0.8 * PI, 2.2 * PI); g.lineTo(s * 0.35, s * 0.8); g.moveTo(-s * 0.5, s * 0.26); g.lineTo(-s * 0.35, s * 0.8); g.stroke(); }
  g.restore();
}
const mark = (g: G, kind: string, n: number) => { g.shadowColor = 'rgba(40,15,0,0.9)'; g.shadowBlur = 14; brand(g, kind, 128, 125, 84, '#1c0d06'); g.lineWidth = 15; g.lineCap = 'round'; g.strokeStyle = '#1c0d06'; for (let i = 0; i < n; i++) { const x = 128 + (i - (n - 1) / 2) * 42; g.beginPath(); g.moveTo(x, 246); g.lineTo(x, 300); g.stroke(); } };
const burned = (kind: string, n: number) => draw(256, 320, g => mark(g, kind, n));

const poster = (name: string, crime: string, sum: string, face: (g: G) => void, seed: string) => drawPaper(420, 580, g => {
  center(g, 'WANTED', 210, 84, 84, SERIF, '#2a1a10', 370, 'bold'); g.strokeStyle = '#3a281a'; g.lineWidth = 4; g.strokeRect(80, 108, 260, 270); g.fillStyle = 'rgba(80,55,30,0.18)'; g.fillRect(80, 108, 260, 270); g.save(); g.beginPath(); g.rect(80, 108, 260, 270); g.clip(); g.translate(210, 260); face(g); g.restore();
  center(g, name, 210, 428, 40, SERIF, '#2a1a10', 370, 'bold'); center(g, crime, 210, 464, 23, SERIF, '#4a3420', 370, 'italic'); center(g, sum, 210, 536, 54, SERIF, '#2a1a10', 370, 'bold');
}, '#d8bf8e', seed);
const mug = (o: { hat?: number; beard?: boolean; moustache?: boolean; hood?: boolean; q?: boolean }) => (g: G) => {
  g.fillStyle = g.strokeStyle = '#3a281a'; g.lineWidth = 6; if (o.q) { center(g, '?', 0, 70, 210, SERIF, '#3a281a'); return; }
  g.beginPath(); g.ellipse(0, 150, 120, 90, 0, PI, 0); g.fill(); g.fillStyle = '#c7a878'; g.beginPath(); g.ellipse(0, 10, 58, 76, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#3a281a'; for (const k of [-1, 1]) { g.beginPath(); g.arc(k * 22, -4, 6, 0, 7); g.fill(); g.beginPath(); g.moveTo(k * 10, -20); g.lineTo(k * 36, -26); g.stroke(); }
  if (o.beard) { g.beginPath(); g.ellipse(0, 58, 50, 44, 0, 0, PI); g.fill(); g.fillRect(-50, 36, 100, 24); } if (o.moustache) { g.beginPath(); g.ellipse(-20, 36, 26, 10, -0.3, 0, 7); g.ellipse(20, 36, 26, 10, 0.3, 0, 7); g.fill(); } if (o.hood) { g.beginPath(); g.moveTo(-62, 12); g.lineTo(62, 12); g.lineTo(0, 120); g.fill(); }
  if (o.hat) { g.beginPath(); g.ellipse(0, -50, 112, 20, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-56, -50); g.quadraticCurveTo(-50, -50 - o.hat, 0, -42 - o.hat); g.quadraticCurveTo(50, -50 - o.hat, 56, -50); g.fill(); }
};
const chart = () => drawPaper(720, 900, g => {
  center(g, 'WESTERN & PERDITION TELEGRAPH CO.', 360, 66, 32, SERIF, '#2a1a10', 660, 'bold'); g.fillStyle = '#4a3420'; g.fillRect(60, 86, 600, 3);
  Object.entries(MORSE).forEach(([k, m], i) => { const x = 70 + (i >= 13 ? 320 : 0), y = 140 + (i % 13) * 45; g.fillStyle = '#2a1a10'; g.textAlign = 'left'; g.font = `bold 38px ${SERIF}`; g.fillText(k, x, y); let px = x + 66; for (const c of m) { if (c === '.') { g.beginPath(); g.arc(px + 7, y - 12, 7, 0, 7); g.fill(); px += 28; } else { g.fillRect(px, y - 17, 38, 10); px += 52; } } });
  g.fillRect(60, 740, 600, 3); center(g, 'IN NEED OF THE U.S. MARSHAL', 360, 784, 30, SERIF, '#7a2018', 640, 'bold'); center(g, 'tap  S O S', 360, 822, 30, SERIF, '#7a2018', 640, 'italic'); center(g, 'three short, three long, three short', 360, 860, 28, SERIF, '#7a2018', 640);
}, '#e2cfa2', 'chart');
const strip = () => draw(900, 90, g => { g.fillStyle = '#e9dcba'; g.fillRect(0, 0, 900, 90); g.fillStyle = '#1a1a22'; let x = 50; for (const l of WORD) { for (const c of MORSE[l]) { if (c === '.') { g.beginPath(); g.arc(x + 9, 45, 9, 0, 7); g.fill(); x += 32; } else { g.fillRect(x, 37, 46, 16); x += 60; } } x += 62; } });
const ledger = () => drawPaper(520, 700, g => { center(g, 'My Plan', 260, 70, 44, HAND, '#23304a', 480); write(g, '1. Rob bank.\n2. Blame the\n    stranger.\n3. Hang stranger.\n4. Be hero.\n5. Hide money in\n    clock. Stop clock\n    so nobody hears\n    it clinkin.', 60, 140, 42, '#23304a', 1.34, 'plan'); g.strokeStyle = '#8a2a20'; g.lineWidth = 5; g.strokeRect(300, 600, 180, 70); center(g, 'SHERIFF', 390, 645, 32, TYPE, '#8a2a20', 160, 'bold'); }, '#e6d9b8', 'ledger');
const WHEELS = ['BCDHMPST', 'AEHILORU', 'AEIOULRN', 'DEKNPSTW'], KINDS = ['moon', 'cactus', 'horseshoe', 'skull', 'star'];

function build(p: Place, m: Models) {
  const s: Stage = p.stage;
  room(s, { x0: -3, x1: 3, z0: -2.6, z1: 2.6, h: 2.9, floor: ['planks', '#b58c66'], ceiling: ['planks', '#8d7058'], wall: ['planks', '#c7a07a'], walls: { s: ['stone', '#c9b8a0'], e: ['stone', '#c9b8a0'] },
    gaps: { n: [{ from: DOOR.x0, to: DOOR.x1, y0: 0, y1: DOOR.h }, { from: WIN.x0, to: WIN.x1, y0: WIN.y0, y1: WIN.y1 }], s: [{ from: 1.75, to: 2.35, y0: 2.0, y1: 2.5 }] } });
  s.solid(-3.1, 2.9, -2.7, 3.1, 3.1, 2.7);
  // beams, skirting, window and door frames
  for (const z of [-1.5, 0.2, 1.9]) s.add('main', 'planks', xf(box(6, 0.16, 0.14, { bevel: 0.01, grain: 'x', seg: 0.2 }), [0, 2.82, z]), '#7a5c44');
  const F = (w: number, h: number, x: number, y: number, z = -2.6, d = 0.2) => s.add('main', 'planks', xf(box(w, h, d, { bevel: 0.008, grain: h > w ? 'y' : 'x', seg: 0.2 }), [x, y, z]), '#8d6a4c');
  const wx = (WIN.x0 + WIN.x1) / 2, ww = WIN.x1 - WIN.x0, wh = WIN.y1 - WIN.y0; F(0.09, wh + 0.2, WIN.x0 - 0.03, WIN.y0 + wh / 2); F(0.09, wh + 0.2, WIN.x1 + 0.03, WIN.y0 + wh / 2); F(ww + 0.2, 0.09, wx, WIN.y1 + 0.03); F(ww + 0.26, 0.07, wx, WIN.y0 - 0.02, -2.56, 0.3); F(0.04, wh, wx, WIN.y0 + wh / 2, -2.62, 0.05); F(ww, 0.04, wx, WIN.y0 + wh * 0.62, -2.62, 0.05);
  F(0.1, DOOR.h + 0.1, DOOR.x0 - 0.05, DOOR.h / 2 + 0.05); F(0.1, DOOR.h + 0.1, DOOR.x1 + 0.05, DOOR.h / 2 + 0.05); F(1.1, 0.12, (DOOR.x0 + DOOR.x1) / 2, DOOR.h + 0.06);
  for (const [x, z, w, d] of [[-2.985, 0, 0.03, 5.2], [-0.95, -2.585, 3.2, 0.03]]) s.add('main', 'planks', xf(box(w, 0.14, d, { bevel: 0.006, seg: 0.2 }), [x, 0.07, z]), '#6f523c');
  // the street
  s.shell('out', 'sand', [-13, -0.15, -30], [0, 0, 27.4], [26, 0, 0], '#e0b887'); s.add('main', 'planks', xf(box(7, 0.12, 1.5, { bevel: 0.01, seg: 0.25 }), [0, -0.08, -3.36]), '#a98563');
  for (const x of [-3, -0.05, 2.9]) s.add('main', 'planks', xf(box(0.13, 2.7, 0.13, { bevel: 0.01, grain: 'y', seg: 0.3 }), [x, 1.3, -4.0]), '#8d6a4c'); s.add('main', 'planks', xf(box(7, 0.08, 1.7, { bevel: 0.01, seg: 0.3 }), [0, 2.75, -3.45], [0.08, 0, 0]), '#8d6a4c');
  const house = (x: number, z: number, w: number, h: number, d: number, col: string, ry = 0) => { const at = (g: THREE.BufferGeometry, q: number[], c: string, look: 'planks' | 'matte' = 'planks') => s.add('main', look, xf(xf(g, q), [x, 0, z], [0, ry, 0]), c); at(box(w, h, d, { seg: 0.8, grain: 'y' }), [0, h / 2 - 0.15, 0], col); at(box(w + 0.2, 0.9, 0.12, { seg: 0.8 }), [0, h + 0.2, d / 2], col); at(box(w + 0.4, 0.1, 1.2, { seg: 0.8 }), [0, 2.5, d / 2 + 0.6], '#8d6a4c'); for (const k of [-1, 1]) { at(box(0.12, 2.6, 0.12, { seg: 0.8 }), [k * (w / 2), 1.2, d / 2 + 1.1], '#8d6a4c'); at(box(0.8, 1.1, 0.04), [k * w * 0.27, 1.35, d / 2 + 0.01], '#1c1a18', 'matte'); } at(box(0.9, 2, 0.05), [0, 0.9, d / 2 + 0.01], '#4a3424', 'matte'); };
  house(-8.2, -11, 4.6, 3.4, 4, '#c98a62', 0.35); house(3.6, -13.5, 5.4, 3.8, 4, '#a9b0a0'); house(9.6, -10.5, 4.5, 3.2, 4, '#c7a56a', -0.4);
  // church
  const cx = BELL.x, cz = BELL.z, W = '#efe6d4'; s.add('main', 'planks', xf(box(5, 3.4, 5, { seg: 0.9, grain: 'y' }), [cx, 1.55, cz - 2.4]), W); s.add('main', 'planks', xf(box(1.7, 3.6, 1.7, { seg: 0.7, grain: 'y' }), [cx, 1.65, cz]), W);
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) s.add('main', 'planks', xf(box(0.2, 1.9, 0.2, { seg: 0.5, grain: 'y' }), [cx + a * 0.75, 4.35, cz + b * 0.75]), W); s.add('main', 'planks', xf(box(1.95, 0.12, 1.95), [cx, 3.45, cz]), '#8d6a4c'); s.add('main', 'planks', xf(cyl(1.6, 0.02, 1.9, 4), [cx, 6.2, cz], [0, PI / 4, 0]), '#7d4a34'); s.add('main', 'planks', xf(box(0.08, 1, 0.08), [cx, 7.5, cz]), W); s.add('main', 'planks', xf(box(0.5, 0.08, 0.08), [cx, 7.65, cz]), W); s.add('main', 'matte', xf(box(0.9, 1.9, 0.06), [cx, 0.8, cz + 0.86]), '#5a3a26');
  s.add('main', 'planks', xf(cyl(3.6, 2.2, 1.1, 4), [cx, 3.8, cz - 2.6], [0, PI / 4, 0]), '#7d5a44');
  for (const [x, z, k] of [[-6, -20, 1.6], [6.5, -22, 2.1], [1.2, -26, 1.4]]) for (const [a, b, h] of [[0, 0, 1], [0.32, 0.45, 0.5], [-0.32, 0.3, 0.55]]) { s.add('main', 'matte', xf(cyl(0.13 * k, 0.15 * k, h * 1.7 * k, 10), [x + a * k * 1.3, (b + h * 0.85) * k - 0.2, z]), '#5f7d4a'); if (a) s.add('main', 'matte', xf(cyl(0.11 * k, 0.11 * k, Math.abs(a) * 1.3 * k, 8), [x + a * k * 0.65, b * k, z], [0, 0, PI / 2]), '#5f7d4a'); }
  for (const [x, z, r, h] of [[-22, -36, 9, 6], [-4, -39, 11, 8], [16, -37, 12, 7], [30, -30, 8, 5]]) s.add('main', 'matte', xf(cyl(r, r * 0.68, h, 9), [x, h / 2 - 0.4, z]), '#b8704a');
  // cell bars
  const bars: Bit[] = [], along = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.125); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; bars.push(bar([x, 0, z], [x, 2.9, z], 0.013, IRON)); s.solid(x - 0.013, 0, z - 0.013, x + 0.013, 2.9, z + 0.013); } for (const y of [0.12, 1.15, 2.2]) bars.push(['metal', xf(box(Math.abs(x1 - x0) + 0.05, 0.045, Math.abs(z1 - z0) + 0.05, { bevel: 0.004 }), [(x0 + x1) / 2, y, (z0 + z1) / 2]), IRON]); };
  along(CELL.x0, CELL.z0, CELL.x0, 2.6); along(CELL.x0, CELL.z0, CELL.d0, CELL.z0); along(CELL.d1, CELL.z0, 3, CELL.z0); bars.push(['metal', xf(box(CELL.d1 - CELL.d0, 0.06, 0.05), [(CELL.d0 + CELL.d1) / 2, 2.2, CELL.z0]), IRON]); for (let x = CELL.d0 + 0.13; x < CELL.d1; x += 0.13) bars.push(bar([x, 2.2, CELL.z0], [x, 2.9, CELL.z0], 0.013, IRON));
  for (let x = 1.85; x < 2.35; x += 0.12) bars.push(bar([x, 2, 2.6], [x, 2.5, 2.6], 0.012, IRON)); fix(s, bars, [0, 0, 0]);
  s.block(-4, -6, 4, -4.05, true); s.block(-5, -6, -3.4, -2.5, true); s.block(3.4, -6, 5, -2.5, true); s.block(3.05, -2.65, 5, 3, true); s.block(-5, -2.65, -3.05, 3, true); s.block(-5, 2.65, 5, 4, true); // no further than the porch
  s.block(CELL.x0 - 0.02, CELL.z0, CELL.x0 + 0.02, 2.6, true); s.block(CELL.x0, CELL.z0 - 0.02, CELL.d0, CELL.z0 + 0.02, true); s.block(CELL.d1, CELL.z0 - 0.02, 3, CELL.z0 + 0.02, true);
  // bunk. Its front slat is separate, because it comes off.
  const bunk: Bit[] = [['planks', xf(box(1.5, 0.05, 0.6, { bevel: 0.006, seg: 0.15 }), [0, 0.42, 0.03]), DARK], ['weave', xf(box(1.4, 0.05, 0.52, { bevel: 0.02, seg: 0.1 }), [0, 0.465, 0.05]), '#7d6a52'], ['linen', xf(box(0.34, 0.09, 0.42, { bevel: 0.04, seg: 0.08 }), [0.52, 0.52, 0.06]), '#cfc3a6']]; for (const k of [-1, 1]) for (const j of [-1, 1]) bunk.push(['planks', xf(box(0.06, 0.42, 0.06, { grain: 'y' }), [k * 0.69, 0.21, j * 0.26 + 0.03]), DARK]); fix(s, bunk, [2.2, 0, 2.24], 0, true);
  stand(s, m.raw('wooden_bucket_01'), [2.78, 0, 0.95], 0.4, 0.8, { color: '#b0a498' });
  // post with the hook for the keys
  s.add('main', 'planks', xf(box(0.12, 2.9, 0.12, { bevel: 0.01, grain: 'y', seg: 0.15 }), [0.42, 1.45, 1.25]), DARK, true); s.block(0.34, 1.17, 0.5, 1.33); fix(s, [['metal', tube([[0, 0, 0], [0.05, 0, 0], [0.075, 0.01, 0], [0.08, 0.035, 0]], 0.005, 12, 8), IRON]], [0.48, 1.4, 1.25]);
  // sheriff's desk
  const d = '#b98a5e', desk: Bit[] = [['planks', xf(box(1.5, 0.05, 0.75, { bevel: 0.01, seg: 0.12 }), [0, 0.76, 0]), d], ['leather', xf(box(0.8, 0.006, 0.46), [0, 0.787, 0.1]), '#5a3a2a']]; for (const k of [-1, 1]) desk.push(['planks', xf(box(0.42, 0.7, 0.68, { bevel: 0.008, seg: 0.12, grain: 'y' }), [k * 0.5, 0.37, 0]), d], ['planks', xf(box(0.36, 0.26, 0.02, { bevel: 0.006 }), [k * 0.5, 0.53, 0.345]), DARK], ['planks', xf(box(0.36, 0.26, 0.02, { bevel: 0.006 }), [k * 0.5, 0.21, 0.345]), DARK]); desk.push(['planks', xf(box(0.6, 0.5, 0.02), [0, 0.5, -0.3]), DARK]);
  fix(s, desk, [-1.35, 0, -0.35], 0, true); stand(s, m.raw('Rockingchair_01'), [-1.45, -0.1, 0.62], 2.7); stand(s, m.raw('wooden_lantern_01'), [-0.78, 0.785, -0.5], 0.3, 0.55, { walk: false }); stand(s, m.raw('fishermans_hat'), [-1.95, 0.815, -0.5], 0.8, 0.95, { walk: false, color: '#a5896a' });
  // telegraph table, west wall
  const tb: Bit[] = [['planks', xf(box(0.55, 0.045, 1.15, { bevel: 0.008, seg: 0.12, grain: 'z' }), [0, 0.8, 0]), d]]; for (const k of [-1, 1]) for (const j of [-1, 1]) tb.push(['planks', xf(box(0.06, 0.78, 0.06, { grain: 'y' }), [k * 0.22, 0.39, j * 0.5]), DARK]); fix(s, tb, [-2.7, 0, 1.45], 0, true);
  fix(s, [['planks', xf(box(0.3, 0.03, 0.5, { bevel: 0.005 }), [0, 0.015, 0]), DARK], ['brass', xf(cyl(0.035, 0.035, 0.08, 18), [-0.04, 0.075, -0.14]), '#c79a55'], ['brass', xf(cyl(0.035, 0.035, 0.08, 18), [-0.04, 0.075, -0.05]), '#c79a55'], ['brass', xf(box(0.05, 0.01, 0.18, { bevel: 0.002 }), [-0.04, 0.125, -0.095]), '#c79a55'], ['brass', xf(cyl(0.07, 0.07, 0.022, 26), [0.02, 0.1, 0.17], [PI / 2, 0, 0]), '#c79a55'], ['paper', xf(cyl(0.062, 0.062, 0.02, 26), [0.02, 0.1, 0.17], [PI / 2, 0, 0]), '#e9dcba'], ['metal', xf(box(0.02, 0.08, 0.02), [0.02, 0.06, 0.17]), IRON]], [-2.78, 0.822, 1.7]);
  // stove corner
  stand(s, m.raw('barrel_stove'), [-0.55, 0.12, 2.1], 0.6, 0.92); fix(s, [['stone', xf(box(0.95, 0.12, 0.85, { bevel: 0.01, seg: 0.12 }), [0, 0.06, 0]), '#b5a48e'], ['rust', xf(cyl(0.08, 0.08, 2.1, 18), [0, 1.85, 0.06]), '#5a534c'], ['rust', xf(cyl(0.1, 0.1, 0.05, 18), [0, 0.93, 0.06]), '#4a443e']], [-0.55, 0, 2.1]);
  stand(s, m.raw('wooden_bucket_01'), [-1.25, 0, 2.2], 1.2, 0.95, { solid: false, walk: false }); openBox(s, -1.25, 2.2, 0.32, 0.33, 0.32); s.add('main', 'gloss', xf(cyl(0.135, 0.135, 0.004, 24), [-1.25, 0.1, 2.2]), '#33302a');
  // barrel and crate that carry brands
  fix(s, woodBarrel(0.3, 0.86), [-2.58, 0, -2.15], 0, true); stand(s, m.raw('wooden_crate_02'), [2.62, 0, -2.0], PI, 0.95);
  // things on the walls
  stand(s, m.raw('bull_head'), [-1.25, 2.32, -2.44], 0, 0.9, { solid: false, walk: false }); stand(s, m.raw('dartboard'), [-2.97, 1.65, 0.35], PI / 2, 1, { solid: false, walk: false });
  s.add('main', 'planks', xf(box(1.3, 0.035, 0.2, { bevel: 0.006, seg: 0.12 }), [-2.0, 1.72, 2.48]), DARK, true); for (const k of [-0.5, 0.5]) s.add('main', 'metal', xf(box(0.03, 0.16, 0.14), [-2.0 + k, 1.63, 2.51]), IRON);
  // light: 0 lantern and stove, 1 sun, 2 cell window
  s.lights.push({ group: 0, region: 'room', kind: 'bulb', pos: [-0.78, 1.12, -0.5], power: 0.8 }, { group: 0, region: 'room', kind: 'bulb', pos: [0.1, 2.3, 0.2], power: 2.6 }, { group: 0, region: 'room', kind: 'bulb', pos: [-0.55, 0.62, 1.6], power: 0.35 },
    { group: 1, region: 'room', kind: 'bulb', pos: [-9, 15, -20], power: 1500 }, { group: 1, region: 'room', kind: 'area', pos: [-13, 14, -30], u: [26, 0, 0], v: [0, 0, 26], power: 0.7 }, { group: 1, region: 'room', kind: 'area', pos: [WIN.x0, WIN.y0, -2.66], u: [ww, 0, 0], v: [0, wh, 0], power: 4.5 },
    { group: 2, region: 'room', kind: 'area', pos: [2.35, 2.0, 2.64], u: [-0.6, 0, 0], v: [0, 0.5, 0], power: 9 });
  // lantern glass and hanging lamp
  p.glow(0, box(0.05, 0.09, 0.05), [-0.78, 0.96, -0.5], '#ffb45c', 3, 0.7); fix(s, [['metal', xf(cyl(0.006, 0.006, 0.42, 8), [0, 0.3, 0]), IRON], ['metal', xf(lathe([[0.2, 0], [0.05, 0.1], [0.02, 0.12]], 26), [0, 0, 0]), '#3c4238'], ['brass', xf(cyl(0.035, 0.045, 0.06, 16), [0, -0.05, 0]), '#c79a55']], [0.1, 2.42, 0.2]); p.glow(0, sphere(0.035, 14, 10), [0.1, 2.33, 0.2], '#ffc070', 3, 0.9); p.glow(0, xf(box(0.16, 0.1, 0.01), [0, 0, 0]), [-0.55, 0.5, 1.82], '#ff7a2a', 2.2, 0.6);
  sky(p, [[0, '#4f8fc4'], [0.36, '#8fc0dc'], [0.47, '#f0dcb4'], [0.5, '#e8c08a'], [0.52, '#d0a068'], [1, '#c09060']]);
}

/** Minutes until noon. */
const NOON = { easy: 20, medium: 15, hard: 11 };
class Western extends Room {
  private used = 0; private excuses = 0; private called = new Set<string>(); private shots = 0; private weed: THREE.Mesh | null = null; private weedT = -1;
  private knocked = false;
  private folk: THREE.Group; private marshal: THREE.Group; private bellObj: THREE.Group; private swing = 0; private deputyGo = 0; private burst: Burst; private bottles: THREE.Object3D[] = []; private flash: THREE.Mesh; private flashT = 0;
  private wheels: { at: number; face: Face }[] = []; private brands: { at: number; face: Face }[] = [0, 1, 2].map(i => ({ at: [4, 0, 3][i], face: new Face(128, 128) }));
  private keyDown = 0; private tapped = ''; private tapIdle = 0; private hands: THREE.Group; private minute = 9 * 60 + 12; private spin = 0; private pend: THREE.Group; private quiet = 0; private horse = 0; private slit!: THREE.Object3D;
  constructor(c: RoomContext) {
    super(c); const b = this.b, e = this.engine, au = this.audio, R = this.root;
    this.burst = new Burst(R);
    // --- the cell ---
    const slat = b.put([['planks', box(1.05, 0.09, 0.022, { bevel: 0.004, grain: 'x' }), '#d3ae84']], [2.12, 0.36, 1.955]);
    b.item('slat', slat, { name: 'Loose slat', half: [0.525, 0.045, 0.012], density: 500, view: { pos: [0.2, -0.2, -0.75], rot: [0, 1.35, 0.1] }, grip: { pos: [0, 0, -0.42], rot: [0, PI / 2, 0] } });
    const ring = this.keyRing(); ring.position.set(0.56, 1.33, 1.25); ring.rotation.set(0, PI / 2, PI / 2); R.add(ring);
    const keys = b.item('cellkeys', ring, { name: 'Cell keys', half: [0.05, 0.02, 0.07], density: 2500, text: 'Three keys and a rabbit foot. Not lucky for the rabbit.', grip: { pos: [0, 0, -0.05], rot: [0, 0, 0] } });
    const reach = b.socket('hook', R, [0.2, 0.3, 0.2], [0.57, 1.33, 1.25], 'knock the keys down', i => i.id === 'slat', () => e.perform('keys.drop')); reach.enabled = () => !e.has('keys:down');
    keys.enabled = () => keys.state !== 'home' || e.has('keys:down');
    b.touch('hookLook', [0.57, 1.33, 1.25], [0.16, 0.26, 0.16], 'Cell keys', () => this.say('Just out of reach. Something long would do it.')).enabled = () => !e.has('keys:down');
    const dw = CELL.d1 - CELL.d0, dg = new THREE.Group(); dg.position.set(CELL.d1, 0, CELL.z0); R.add(dg);
    const dbits: Bit[] = [bar([-0.02, 0.03, 0], [-0.02, 2.14, 0], 0.016, IRON), bar([-dw + 0.02, 0.03, 0], [-dw + 0.02, 2.14, 0], 0.016, IRON)]; for (const y of [0.08, 1.15, 2.1]) dbits.push(['metal', xf(box(dw - 0.03, 0.045, 0.03, { bevel: 0.004 }), [-dw / 2, y, 0]), IRON]); for (let i = 1; i < 6; i++) dbits.push(bar([-dw * i / 6, 0.05, 0], [-dw * i / 6, 2.12, 0], 0.012, IRON)); dbits.push(['metal', xf(box(0.14, 0.2, 0.06, { bevel: 0.008 }), [-dw + 0.1, 1.08, 0]), '#77736f'], ['matte', xf(box(0.012, 0.035, 0.065), [-dw + 0.1, 1.06, 0]), '#0a0a0a']);
    dg.add(moving(this.mats, dbits)); const cd = b.mover('cellDoor', dg, 'hinge', AX.y, 1.75, 'Cell door', [[[dw, 2.1, 0.05], [-dw / 2, 1.07, 0]]], [{ c: [-dw / 2, 1.07, 0], h: [dw / 2, 1.05, 0.012] }]); cd.locked = () => !e.has('open:cell'); cd.onLocked = () => { au.play('rattle', this.at('cellDoor'), { gain: 0.8 }); this.say('Locked. The keys are right there.'); };
    b.socket('cellLock', dg, [0.24, 0.32, 0.26], [-dw + 0.1, 1.08, 0], 'the cell lock', i => i.id === 'cellkeys', () => { if (e.perform('cell.unlock')) cd.goal = 1.55; }).enabled = () => !e.has('open:cell');
    this.nav.extra.push(() => (Math.abs(cd.value) < 1 ? { x0: CELL.d0, x1: CELL.d1, z0: CELL.z0 - 0.02, z1: CELL.z0 + 0.02, wall: true } : null));
    b.hang(draw(512, 256, g => { g.strokeStyle = 'rgba(240,230,210,0.75)'; g.lineWidth = 6; g.lineCap = 'round'; for (let i = 0; i < 17; i++) { const x = 40 + (i % 5) * 16 + Math.floor(i / 5) * 110, k = i % 5 === 4; g.beginPath(); g.moveTo(k ? x - 74 : x, 60); g.lineTo(k ? x + 4 : x + 3, k ? 120 : 128); g.stroke(); } write(g, 'food is bad\nso is the singing', 40, 190, 34, 'rgba(240,230,210,0.75)', 1.2, 'cell'); }), 0.9, 0.45, [2.985, 1.4, 1.6], -PI / 2).material = this.clear(R);
    // --- telegraph ---
    const st = b.group([-2.6, 0.832, 1.78], PI / 2); { const im = b.picture(strip(), 0.34, 0.034, 0.9); im.rotation.set(flat, 0, 0); st.add(im); const bk = im.clone(); (bk.material as THREE.Material) = (im.material as THREE.MeshStandardMaterial); bk.rotation.x = PI / 2; bk.position.y = -0.001; st.add(bk); }
    b.papers.add('strip'); b.item('strip', st, { name: 'Telegraph tape', half: [0.17, 0.004, 0.02], density: 200, text: 'Dots and dashes. The chart on the wall will turn them into letters.', view: { pos: [0.0, -0.05, -0.27], rot: [1.35, 0, 0] }, grip: { pos: [0, 0.03, -0.05], rot: [0.9, 0, 0] } });
    const kg = b.group([-2.66, 0.83, 1.28], PI / 2); kg.add(moving(this.mats, [['planks', xf(box(0.14, 0.02, 0.22, { bevel: 0.004 }), [0, 0.01, 0]), DARK], ['brass', xf(box(0.05, 0.03, 0.03, { bevel: 0.003 }), [0, 0.035, -0.03]), '#c79a55']]));
    const arm = b.group([0, 0.055, 0], 0, kg); arm.add(moving(this.mats, [['brass', xf(box(0.018, 0.008, 0.18, { bevel: 0.002 }), [0, 0, 0]), '#c79a55'], ['plastic', xf(lathe([[0, 0.022], [0.026, 0.02], [0.028, 0.012], [0.01, 0.006], [0.01, 0]], 20), [0, 0.002, 0.075]), '#17181a']]));
    b.button('telegraphKey', arm, new THREE.Vector3(0, -0.012, 0), [0.1, 0.05, 0.2], () => {}, 'Tap, or hold for a dash', [0, 0, 0.02]);
    b.hang(chart(), 0.72, 0.9, [-2.985, 1.62, 1.45], PI / 2);
    // --- strongbox on the desk ---
    const bx = b.put([['metal', xf(box(0.46, 0.012, 0.32), [0, 0.006, 0]), '#5a6660'], ...[-1, 1].map((k): Bit => ['metal', xf(box(0.012, 0.2, 0.32), [k * 0.224, 0.11, 0]), '#5a6660']), ...[-1, 1].map((k): Bit => ['metal', xf(box(0.46, 0.2, 0.012), [0, 0.11, k * 0.154]), '#5a6660']), ['weave', xf(box(0.43, 0.01, 0.29), [0, 0.02, 0]), '#5d2226'], ...[-1, 1].map((k): Bit => ['brass', xf(box(0.03, 0.205, 0.004), [k * 0.2, 0.11, 0.162]), '#b98d4e'])], [-1.4, 0.787, -0.28]);
    for (const [c2, h] of [[[-0.224, 0.11, 0], [0.008, 0.1, 0.16]], [[0.224, 0.11, 0], [0.008, 0.1, 0.16]], [[0, 0.11, 0.154], [0.224, 0.1, 0.008]], [[0, 0.11, -0.154], [0.224, 0.1, 0.008]]]) this.ix.physics.addSolid({ min: [-1.4 + c2[0] - h[0], 0.787 + c2[1] - h[1], -0.28 + c2[2] - h[2]], max: [-1.4 + c2[0] + h[0], 0.787 + c2[1] + h[1], -0.28 + c2[2] + h[2]] });
    const lid = b.put([['metal', xf(box(0.47, 0.03, 0.33, { bevel: 0.006 }), [0, 0.015, 0.165]), '#66736c'], ...[-1, 1].map((k): Bit => ['brass', xf(box(0.03, 0.034, 0.335), [k * 0.2, 0.016, 0.166]), '#b98d4e'])], [0, 0.211, -0.165], 0, bx), lm = b.mover('box', lid, 'hinge', AX.x, -1.75, 'Strongbox', [[[0.47, 0.05, 0.33], [0, 0.015, 0.165]]], [{ c: [0, 0.015, 0.165], h: [0.23, 0.012, 0.16] }]); lm.locked = () => !e.has('open:box'); lm.onLocked = () => { au.play('rattle', this.at('box'), { gain: 0.5 }); this.say('Four letter wheels. It wants a word.'); };
    WHEELS.forEach((set, i) => {
      const f = new Face(128, 128), w = b.group([(i - 1.5) * 0.075, 0.11, 0.166], 0, bx); w.add(moving(this.mats, [['brass', xf(cyl(0.034, 0.034, 0.02, 22), [0, 0, 0], [PI / 2, 0, 0]), '#c79a55']])); const q = b.picture(f.tex, 0.05, 0.05, 0.5); q.position.z = 0.0105; w.add(q); this.wheels.push({ at: [3, 6, 0, 4][i], face: f });
      b.button('wheel' + i, w, new THREE.Vector3(0, 0, -0.004), [0.07, 0.08, 0.03], () => { const k = this.wheels[i]; k.at = (k.at + 1) % 8; this.paintWheel(i); au.play('tick', this.at('wheel' + i), { gain: 0.6 }); if (this.wheels.map((x, j) => WHEELS[j][x.at]).join('') === WORD) e.perform('box.open'); }, 'Letter wheel').enabled = () => !e.has('open:box'); this.paintWheel(i);
    });
    const cr = b.put([['brass', xf(cyl(0.008, 0.008, 0.12, 12), [0, 0, 0], [PI / 2, 0, 0]), '#c79a55'], ['brass', xf(cyl(0.007, 0.007, 0.09, 12), [0.04, 0, 0.06], [0, 0, PI / 2]), '#c79a55'], ['planks', xf(cyl(0.013, 0.011, 0.06, 12), [0.085, 0, 0.088], [PI / 2, 0, 0]), DARK], ['brass', xf(cyl(0.012, 0.012, 0.02, 6), [0, 0, -0.06], [PI / 2, 0, 0]), '#c79a55']], [-0.08, 0.042, -0.02], 0.4, bx);
    b.item('crank', cr, { name: 'Brass crank', half: [0.06, 0.015, 0.075], density: 3000, text: 'Something in here wants winding.', view: { pos: [0.16, -0.12, -0.4], rot: [0.2, 0.5, 0] } }, lm);
    b.paper('page', ledger(), 0.18, 0.242, bx, [0.11, 0.032, 0], [flat, 0, 0.1], 'Page from the ledger', 'The sheriff wrote down his whole plan. A marshal would love this.', 0.002, 0.9, lm);
    // --- grandfather clock ---
    const ck = b.group([-2.8, 0, -1.25], PI / 2), cw = 0.52, CK = '#a87850'; ck.add(moving(this.mats, [['planks', xf(box(0.6, 0.12, 0.36, { bevel: 0.01 }), [0, 0.06, 0]), CK], ...[-1, 1].map((k): Bit => ['planks', xf(box(0.03, 1.35, 0.3, { grain: 'y' }), [k * (cw / 2 - 0.015), 0.78, 0]), CK]), ['planks', xf(box(cw, 1.35, 0.02, { grain: 'y' }), [0, 0.78, -0.14]), '#5f4431'], ['planks', xf(box(0.6, 0.05, 0.36, { bevel: 0.01 }), [0, 1.47, 0]), CK], ['planks', xf(box(0.54, 0.52, 0.32, { bevel: 0.008, grain: 'y' }), [0, 1.75, 0]), CK], ['planks', xf(box(0.62, 0.06, 0.38, { bevel: 0.015 }), [0, 2.03, 0]), CK], ['brass', xf(sphere(0.035, 14, 10), [0, 2.1, 0]), '#c79a55'], ['brass', xf(new THREE.TorusGeometry(0.205, 0.012, 10, 48), [0, 1.75, 0.162]), '#c79a55']]));
    for (const [cx, w] of [[-0.245, 0.03], [0.245, 0.03]]) this.ix.physics.addSolid({ min: [-2.95, 0.1, -1.25 + cx - w / 2], max: [-2.65, 1.45, -1.25 + cx + w / 2] }); this.ix.physics.addSolid({ min: [-2.96, 1.45, -1.55], max: [-2.63, 2.06, -0.95] }); this.ix.physics.addSolid({ min: [-2.98, 0, -1.55], max: [-2.62, 0.12, -0.95] }); this.nav.extra.push(() => ({ x0: -3, x1: -2.6, z0: -1.55, z1: -0.95 }));
    const dial = b.picture(draw(512, 512, g => { g.fillStyle = '#e8dcbc'; g.beginPath(); g.arc(256, 256, 256, 0, 7); g.fill(); const N = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']; N.forEach((n, i) => { const a = i * PI / 6; g.save(); g.translate(256 + Math.sin(a) * 200, 256 - Math.cos(a) * 200); g.rotate(a); center(g, n, 0, 16, 46, SERIF, '#1c1713'); g.restore(); }); g.fillStyle = '#1c1713'; g.beginPath(); g.arc(256, 340, 15, 0, 7); g.fill(); }), 0.4, 0.4, 0.6); dial.position.set(0, 1.75, 0.163); ck.add(dial);
    this.hands = b.group([0, 1.75, 0.168], 0, ck); for (const [l, w] of [[0.1, 0.014], [0.155, 0.009]]) { const h = b.group([0, 0, 0], 0, this.hands); h.add(moving(this.mats, [['matte', xf(box(w, l, 0.003), [0, l / 2, 0]), '#14110e']])); }
    this.pend = b.group([0, 1.38, -0.06], 0, ck); this.pend.add(moving(this.mats, [['brass', xf(cyl(0.004, 0.004, 0.75, 8), [0, -0.38, 0]), '#c79a55'], ['brass', xf(cyl(0.07, 0.07, 0.012, 26), [0, -0.78, 0], [PI / 2, 0, 0]), '#d9b060']]));
    b.socket('clockHole', ck, [0.2, 0.2, 0.2], [0, 1.68, 0.2], 'the winding hole', i => i.id === 'crank', () => e.perform('clock.wind')).enabled = () => !e.has('open:clock');
    b.touch('clockLook', [-2.62, 1.75, -1.25], [0.1, 0.42, 0.42], 'Stopped clock', () => this.say(e.has('open:clock') ? 'Not long until noon.' : 'It stopped at twelve minutes past nine. There is a winding hole, but no crank.'));
    const cdg = b.group([-cw / 2 + 0.02, 0.12, 0.15], 0, ck); cdg.add(moving(this.mats, [['planks', xf(box(cw - 0.04, 1.32, 0.025, { bevel: 0.005, grain: 'y' }), [cw / 2 - 0.02, 0.66, 0]), CK], ['planks', xf(box(cw - 0.18, 1.1, 0.012, { bevel: 0.005, grain: 'y' }), [cw / 2 - 0.02, 0.66, 0.014]), DARK], ['brass', xf(sphere(0.015, 12, 8), [cw - 0.08, 0.7, 0.026]), '#c79a55']]));
    const km = b.mover('clock', cdg, 'hinge', AX.y, -1.9, 'Clock case', [[[cw - 0.04, 1.32, 0.05], [cw / 2 - 0.02, 0.66, 0]]], [{ c: [cw / 2 - 0.02, 0.66, 0], h: [cw / 2 - 0.02, 0.66, 0.012] }]); km.locked = () => !e.has('open:clock'); km.onLocked = () => { au.play('rattle', this.at('clock'), { gain: 0.5 }); this.say('Jammed shut. Something inside clinks.'); };
    const dk = b.put(keyBits('#6b6764', 1.5, 'metal'), [0.1, 0.92, -0.02], 0, ck); dk.rotation.z = -PI / 2; b.item('doorkey', dk, { name: 'Iron door key', half: [0.085, 0.012, 0.035], density: 4000, text: 'Big enough for a church. Or a front door.', view: { pos: [0.14, -0.1, -0.36], rot: [0.6, 0.3, 0] } }, km);
    const bag = b.put([['weave', xf(lathe([[0, 0], [0.09, 0.01], [0.105, 0.06], [0.09, 0.13], [0.035, 0.17], [0.05, 0.2], [0.045, 0.205], [0, 0.18]], 24), [0, -0.1, 0], [0, 0, 0], [1, 1, 0.85]), '#cdbb93'], ['leather', xf(new THREE.TorusGeometry(0.037, 0.006, 8, 20), [0, 0.072, 0], [PI / 2, 0, 0]), '#6b4a30']], [-0.03, 0.23, 0.0], 0, ck); { const q = b.picture(draw(128, 128, g => center(g, '$', 64, 100, 110, SERIF, '#2c3a26', 128, 'bold')), 0.09, 0.09); q.position.set(0, -0.03, 0.09); (q.material as THREE.MeshStandardMaterial).transparent = true; bag.add(q); }
    b.item('bag', bag, { name: 'Bank money bag', half: [0.1, 0.1, 0.09], density: 900, text: 'PERDITION BANK is stitched on the bottom. So this is where it went.', view: { pos: [0.18, -0.16, -0.5], rot: [0.1, -0.2, 0] } }, km);
    // --- gun rack ---
    const gr = b.group([2.87, 0.95, -0.75], -PI / 2), gw = 0.86, gh = 1.1; gr.add(moving(this.mats, [['planks', xf(box(gw, gh, 0.02, { grain: 'y' }), [0, gh / 2, -0.11]), '#6b4c36'], ...[-1, 1].map((k): Bit => ['planks', xf(box(0.03, gh, 0.22, { grain: 'y' }), [k * (gw / 2 - 0.015), gh / 2, 0]), CK]), ...[0, 1].map((k): Bit => ['planks', xf(box(gw + 0.04, 0.035, 0.24, { bevel: 0.006 }), [0, k * gh, 0]), CK]), ['planks', xf(box(gw, 0.16, 0.2, { bevel: 0.006 }), [0, -0.1, 0]), CK], ...[-0.27, -0.14].flatMap((x): Bit[] => [['metal', xf(cyl(0.009, 0.009, 0.55, 10), [x, 0.75, -0.02]), '#55585c'], ['planks', xf(box(0.035, 0.42, 0.03, { bevel: 0.01, grain: 'y' }), [x, 0.3, -0.02], [0.03, 0, 0]), '#8a5a38']])]));
    this.ix.physics.addSolid({ min: [2.76, 0.78, -1.19], max: [3, 0.965, -0.31] }); this.ix.physics.addSolid({ min: [2.76, 2.03, -1.19], max: [3, 2.07, -0.31] });
    const gd = b.group([-gw / 2 + 0.01, 0.02, 0.115], 0, gr), gb: Bit[] = [...[0, 1].map((k): Bit => ['planks', xf(box(gw - 0.02, 0.06, 0.022, { bevel: 0.004 }), [gw / 2 - 0.01, 0.03 + k * (gh - 0.1), 0]), CK]), ...[0, 1].map((k): Bit => ['planks', xf(box(0.06, gh - 0.04, 0.022, { bevel: 0.004, grain: 'y' }), [0.03 + k * (gw - 0.08), (gh - 0.04) / 2, 0]), CK])]; for (let i = 1; i < 6; i++) gb.push(bar([gw * i / 6 - 0.01, 0.05, 0], [gw * i / 6 - 0.01, gh - 0.08, 0], 0.007, IRON)); gd.add(moving(this.mats, gb));
    const gm = b.mover('rack', gd, 'hinge', AX.y, -1.9, 'Gun rack', [[[gw - 0.02, gh - 0.04, 0.04], [gw / 2 - 0.01, (gh - 0.04) / 2, 0]]], [{ c: [gw / 2 - 0.01, (gh - 0.04) / 2, 0], h: [gw / 2 - 0.01, (gh - 0.04) / 2, 0.01] }]); gm.locked = () => !e.has('open:rack'); gm.onLocked = () => { au.play('rattle', this.at('rack'), { gain: 0.6 }); this.say('Locked. Three brands on the lock, one notch, two notches, three. I have seen brands like that burned into things in here.'); };
    this.brands.forEach((k, i) => { const w = b.group([(i - 1) * 0.16, -0.1, 0.105], 0, gr); const nt = b.picture(draw(128, 48, g => { g.fillStyle = '#e8c890'; g.fillRect(0, 0, 128, 48); g.strokeStyle = '#1c0d06'; g.lineWidth = 9; g.lineCap = 'round'; for (let n = 0; n <= i; n++) { const x = 64 + (n - i / 2) * 26; g.beginPath(); g.moveTo(x, 11); g.lineTo(x, 37); g.stroke(); } }), 0.09, 0.034); nt.position.set((i - 1) * 0.16, 0.0, 0.122); gr.add(nt); w.add(moving(this.mats, [['brass', xf(cyl(0.058, 0.058, 0.02, 26), [0, 0, 0], [PI / 2, 0, 0]), '#b98d4e']])); const q = b.picture(k.face.tex, 0.09, 0.09, 0.6); q.position.z = 0.0105; w.add(q); this.paintBrand(i); b.button('brand' + i, w, new THREE.Vector3(0, 0, -0.004), [0.12, 0.13, 0.03], () => { k.at = (k.at + 1) % 5; this.paintBrand(i); au.play('tick', this.at('brand' + i), { gain: 0.6, rate: 0.8 }); if (this.brands.every((x, j) => KINDS[x.at] === BRANDS[j])) e.perform('rack.open'); }, 'Brand lock').enabled = () => !e.has('open:rack'); });
    b.lift(b.hang(drawPaper(420, 130, g => { center(g, 'COUNT THE NOTCHES', 210, 60, 38, SERIF, '#2a1a10', 390, 'bold'); center(g, 'one  ·  two  ·  three', 210, 104, 32, SERIF, '#2a1a10', 390, 'italic'); }, '#d8bf8e', 'notch'), 0.6, 0.186, [2.984, 2.29, -0.75], -PI / 2), 0.22);
    const rv = this.revolver(); rv.position.set(0.17, 0.5, 0.0); rv.rotation.set(0, PI / 2, 0); gr.add(rv); gr.add(moving(this.mats, [['brass', xf(cyl(0.006, 0.006, 0.09, 8), [0.12, 0.485, -0.06], [PI / 2, 0, 0]), '#c79a55'], ['brass', xf(cyl(0.006, 0.006, 0.09, 8), [0.23, 0.47, -0.06], [PI / 2, 0, 0]), '#c79a55']]));
    const gun = b.item('revolver', rv, { name: 'Revolver', half: [0.02, 0.07, 0.14], density: 3000, view: { pos: [0.15, -0.14, -0.38], rot: [0, 0, 0] }, grip: { pos: [0, 0.03, -0.09], rot: [0, 0, 0] } }, gm); gun.onUse = h => this.shoot(h, gun);
    // --- brands around the room ---
    const br = (k: string, n: number, w: number, pos: number[], ry: number, par: THREE.Object3D = R) => { const q = b.hang(burned(k, n), w, w * 1.25, pos, ry, par); (q.material as THREE.MeshStandardMaterial).transparent = true; return q; };
    br('skull', 2, 0.22, [-2.38, 0.47, -1.92], PI / 4 - 0.02); b.lift(b.hang(drawPaper(256, 320, g => { g.strokeStyle = 'rgba(90,55,25,0.35)'; g.lineWidth = 3; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(0, i * 54); g.bezierCurveTo(80, i * 54 - 14, 170, i * 54 + 12, 256, i * 54); g.stroke(); } mark(g, 'cactus', 3); }, '#e8c890', 'plank'), 0.24, 0.3, [2.345, 0.27, -1.98], -PI / 2), 0.22);
    // --- front door ---
    const fw = DOOR.x1 - DOOR.x0 - 0.02, fd = b.group([DOOR.x0 + 0.01, 0.01, -2.6]), hy = 1.5, hx = fw / 2, hw = 0.3, hh = 0.2, P = '#a87850', T = 0.05; const slab = (w: number, h: number, x: number, y: number): Bit => ['planks', xf(box(w, h, T, { bevel: 0.004, grain: 'y', seg: 0.2 }), [x, y, 0]), P];
    fd.add(moving(this.mats, [slab(fw, hy - hh / 2, fw / 2, (hy - hh / 2) / 2), slab(fw, DOOR.h - 0.03 - hy - hh / 2, fw / 2, (hy + hh / 2 + DOOR.h - 0.03) / 2), slab(hx - hw / 2, hh, (hx - hw / 2) / 2, hy), slab(hx - hw / 2, hh, fw - (hx - hw / 2) / 2, hy), ...[0.3, 1.86].map((y): Bit => ['metal', xf(box(fw - 0.08, 0.06, T + 0.012, { bevel: 0.003 }), [fw / 2, y, 0]), '#5e5a56']), ['metal', xf(box(0.13, 0.22, T + 0.03, { bevel: 0.006 }), [fw - 0.1, 1.0, 0]), '#6a6662'], ['matte', xf(box(0.014, 0.04, T + 0.034), [fw - 0.1, 0.96, 0]), '#080808'], ['brass', xf(sphere(0.026, 14, 10), [fw - 0.1, 1.06, 0.055]), '#c79a55'], ...[-0.1, 0, 0.1].map(x => bar([hx + x, hy - hh / 2, 0], [hx + x, hy + hh / 2, 0], 0.008, IRON))]));
    br('star', 1, 0.24, [fw / 2, 0.72, T / 2 + 0.003], 0, fd);
    const fm = b.mover('front', fd, 'hinge', AX.y, 1.7, 'Front door', [[[fw, DOOR.h, 0.07], [fw / 2, DOOR.h / 2, 0]]], [{ c: [fw / 2, (hy - hh / 2) / 2, 0], h: [fw / 2, (hy - hh / 2) / 2, 0.02] }, { c: [fw / 2, 1.85, 0], h: [fw / 2, 0.22, 0.02] }]);
    const free = () => e.has('open:front') || (e.has('proof:page') && e.has('proof:bag')); fm.locked = () => !free(); fm.onLocked = () => { au.play('rattle', this.at('front'), { gain: 0.8 }); if (e.has('marshal:here')) this.say('Proof first, friend. Through the hatch.', 'Marshal'); else if (e.has('deputy:gone')) this.say('Locked, and nobody is watching it. It wants a big iron key.'); else if (this.knocked) this.speak('w.rule', [1.2, 1.6, -3.2]); else { this.knocked = true; this.script(['w.door', 'w.rule'], new THREE.Vector3(1.2, 1.6, -3.2), 0); } };
    b.socket('frontLock', fd, [0.24, 0.32, 0.22], [fw - 0.1, 1.0, 0], 'the front door lock', i => i.id === 'doorkey', () => { if (!e.perform('door.unlock')) { if (e.has('marshal:here')) this.say('The marshal has a boot against the door. Proof first.'); else this.speak('w.door', [1.2, 1.6, -3.2]); } }).enabled = () => !free();
    b.socket('hatch', fd, [0.4, 0.34, 0.2], [hx, hy, 0.05], 'hand it through the hatch', i => i.id === 'page' || i.id === 'bag', i => { const did = e.perform('proof.' + i.id); if (did) this.ix.consume(i); }).enabled = () => e.has('marshal:here');
    this.nav.extra.push(() => (Math.abs(fm.value) < 0.9 ? { x0: DOOR.x0, x1: DOOR.x1, z0: -2.7, z1: -2.58, wall: true } : null));
    // --- people outside ---
    this.folk = b.put(person({ coat: '#8a6b4a', hat: 'cowboy', arms: 'folded', badge: true }), [1.35, -0.02, -3.35], 0.25); this.marshal = b.put(person({ coat: '#2f3438', hat: 'cowboy', hatColor: '#22201e', badge: true, skin: '#7d5238' }), [1.2, -0.02, -3.2], 0); this.marshal.visible = false;
    this.bellObj = b.put([['brass', xf(lathe([[0, 0.5], [0.12, 0.48], [0.2, 0.38], [0.24, 0.1], [0.36, -0.12], [0.34, -0.12], [0.2, 0.1]], 28), [0, -0.5, 0], [0, 0, 0], 1.35), '#d0a050']], [BELL.x, BELL.y + 0.55, BELL.z]); this.marks.set('bell', new THREE.Vector3(-1.25, 1.85, -2.6));
    // --- posters, bottles, small print ---
    b.hang(poster('YOU', 'for robbing the Perdition Bank', '$500', mug({ q: true }), 'p1'), 0.42, 0.58, [0.2, 1.88, -2.585], 0, R);
    b.lift(b.hang(drawPaper(560, 480, g => { center(g, 'DEPUTIES!', 280, 92, 76, SERIF, '#8a2a1a', 500, 'bold'); center(g, 'When the CHURCH BELL', 280, 178, 48, SERIF, '#2a1a10', 510, 'bold'); center(g, 'rings, drop everything', 280, 240, 46, SERIF, '#2a1a10', 510); center(g, 'and RUN TO IT.', 280, 306, 54, SERIF, '#2a1a10', 510, 'bold'); center(g, 'Yes, even your prisoner.', 280, 378, 38, SERIF, '#4a3524', 510, 'italic'); center(g, 'the Sheriff', 280, 436, 36, SERIF, '#4a3524', 510, 'italic'); }, '#f0dfb4', 'bellrule'), 0.5, 0.43, [0.2, 1.34, -2.585], 0, R), 0.22); b.hang(poster('SLIM PICKENS', 'stole a horse, then a smaller horse', '$40', mug({ hat: 70, moustache: true }), 'p2'), 0.36, 0.5, [2.1, 1.65, -2.585], 0, R);
    b.hang(poster('NO-FACE NELL', 'cheating at cards. Winning at cards.', '$200', mug({ hat: 50, hood: true }), 'p3'), 0.36, 0.5, [-2.985, 1.62, -0.35], PI / 2, R);
    const pg = b.group([2.62, 1.65 + 0.25, -2.583]), pq = b.picture(poster('OLD MAN DUSK', 'being too quiet', '$1000', mug({ beard: true, hat: 90 }), 'p4'), 0.36, 0.5); pq.position.set(0, -0.25, 0.004); pg.add(pq); b.papers.add('poster'); const pm = b.mover('poster', pg, 'hinge', AX.x, -1.5, 'Loose poster', [[[0.36, 0.5, 0.03], [0, -0.25, 0.01]]]);
    const cards = this.cards(); cards.position.set(0, 1.62, 0.006); cards.position.x = 2.62; cards.position.z = -2.578; R.add(cards); this.egg('cards', cards, 'Dead man\'s hand', [0.09, 0.06, 0.004], pm, { view: { pos: [0.04, -0.03, -0.26], rot: [0, 0, 0] } });
    const tooth = b.put([['brass', xf(sphere(0.013, 12, 10), [0, 0.004, 0], [0, 0, 0], [1, 0.8, 1]), '#ffd45a'], ...[-1, 1].map((k): Bit => ['brass', xf(cyl(0.006, 0.002, 0.018, 8), [k * 0.006, -0.01, 0]), '#ffd45a'])], [-1.22, 0.115, 2.17], 0.4); this.egg('tooth', tooth, 'Gold tooth', [0.016, 0.016, 0.016], undefined, { view: { pos: [0.05, -0.04, -0.2], rot: [0, 0, 0] } });
    [-2.4, -2.05, -1.7].forEach((x, i) => { const g = b.put([['gloss', lathe([[0, 0], [0.035, 0], [0.037, 0.13], [0.014, 0.18], [0.014, 0.24], [0.017, 0.245], [0.012, 0.245]], 18), ['#3f6b3a', '#7a4a22', '#4a6a72'][i]]], [x, 1.74, 2.48]); this.bottles.push(g); });
    const sb = b.put([['chrome', xf(cyl(0.0085, 0.0085, 0.03, 16), [0, -0.005, 0]), '#ffffff'], ['chrome', xf(lathe([[0.0085, 0], [0.006, 0.012], [0, 0.017]], 16), [0, 0.01, 0]), '#ffffff']], [-1.7, 1.9, 2.4]); this.hideItem(this.egg('silver', sb, 'Silver bullet', [0.01, 0.02, 0.01], undefined, { density: 6000, view: { pos: [0.05, -0.03, -0.2], rot: [0.3, 0, 0.3] } }));
    b.hang(draw(512, 128, g => { g.fillStyle = '#3a2a1c'; g.fillRect(0, 0, 512, 128); center(g, 'SHERIFF', 256, 92, 88, SERIF, '#e8c77a', 480, 'bold'); }), 0.5, 0.125, [-1.35, 0.68, 0.036], 0, R);
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ map: draw(128, 128, g => { const q = g.createRadialGradient(64, 64, 4, 64, 64, 62); q.addColorStop(0, '#fff'); q.addColorStop(0.3, 'rgba(255,200,90,0.9)'); q.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.flash.visible = false; R.add(this.flash);
    this.wireDefaults();
  }
  private clear(_: THREE.Object3D) { const m = new THREE.MeshStandardMaterial({ transparent: true, map: (_.children.at(-1) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material.map, roughness: 1 }); return this.mats.wire(m, 'probe'); }
  private keyRing() { const g = new THREE.Group(); g.add(moving(this.mats, [['metal', xf(new THREE.TorusGeometry(0.035, 0.003, 8, 30), [0, 0, -0.03], [PI / 2, 0, 0]), IRON], ...[-0.35, 0, 0.35].flatMap(a => keyBits('#8d8781', 0.75, 'metal').map(([l, q, c]): Bit => [l, xf(xf(q, [0.045, 0, 0]), [0, a * 0.01, 0], [0, -PI / 2 + a, 0]), c]))])); return g; }
  private cards() { const g = new THREE.Group(); [['A', '♠'], ['A', '♣'], ['8', '♠'], ['8', '♣'], ['?', '']].forEach(([n, s], i) => { const q = this.b.picture(draw(128, 180, c => { c.fillStyle = '#f0e8d4'; c.fillRect(0, 0, 128, 180); c.strokeStyle = '#9a8a6a'; c.lineWidth = 4; c.strokeRect(2, 2, 124, 176); center(c, n, 30, 50, 46, SERIF, '#1a1612', 60, 'bold'); center(c, s || '★', 64, 130, 90, SERIF, '#1a1612'); }), 0.05, 0.07); const a = (2 - i) * 0.2; q.position.set(-Math.sin(a) * 0.1, Math.cos(a) * 0.1 - 0.1, i * 0.0006); q.rotation.z = a; g.add(q); }); return g; }
  private revolver() { const g = new THREE.Group(), S = '#6d7276'; g.add(moving(this.mats, [['metal', xf(cyl(0.0085, 0.0085, 0.16, 14), [0, 0.035, -0.07], [PI / 2, 0, 0]), S], ['metal', xf(cyl(0.021, 0.021, 0.045, 18), [0, 0.028, 0.03], [PI / 2, 0, 0]), S], ['metal', xf(box(0.014, 0.045, 0.1, { bevel: 0.004 }), [0, 0.02, 0.035]), S], ['metal', xf(box(0.004, 0.01, 0.006), [0, 0.048, -0.145]), S], ['metal', xf(box(0.008, 0.026, 0.016, { bevel: 0.003 }), [0, 0.058, 0.082], [-0.5, 0, 0]), S], ['metal', xf(new THREE.TorusGeometry(0.018, 0.0028, 8, 20), [0, -0.008, 0.045], [0, PI / 2, 0]), S], ['planks', xf(box(0.026, 0.1, 0.038, { bevel: 0.011, grain: 'y' }), [0, -0.03, 0.095], [0.4, 0, 0]), '#8a5230']])); return g; }
  private paintWheel(i: number) { const w = this.wheels[i]; w.face.draw((g, W, H) => { g.fillStyle = '#e3cf9a'; g.fillRect(0, 0, W, H); center(g, WHEELS[i][w.at], W / 2, 98, 100, SERIF, '#20140c', W, 'bold'); }); }
  private paintBrand(i: number) { const w = this.brands[i]; w.face.draw((g, W, H) => { g.fillStyle = '#d9b878'; g.fillRect(0, 0, W, H); brand(g, KINDS[w.at], W / 2, H / 2, 44, '#2a160a'); }); }

  // ---------- the gun ----------
  private shoot(h: Hand, gun: Item) {
    if (this.flashT > -0.28) return; this.flashT = 0.07; this.shots++; this.show.shake(0.9, 0.18); const o = h.origin.clone(), d = h.dir.clone(), mz = new THREE.Vector3(0, 0.035, -0.17); gun.obj.updateWorldMatrix(true, false); mz.applyMatrix4(gun.obj.matrixWorld);
    if (!h.desktop) { o.copy(mz); d.set(0, 0, -1).transformDirection(gun.obj.matrixWorld); }
    this.audio.play('shot', mz, { gain: 1 }); h.pulse(1, 120); this.flash.position.copy(mz); this.flash.quaternion.copy(this.cam.getWorldQuaternion(new THREE.Quaternion())); this.flash.rotateZ(Math.random() * 6); gun.obj.position.addScaledVector(d, -0.05); gun.obj.rotateX(0.35);
    const ray = new THREE.Ray(o, d), wall = this.ix.physics.sight(o, d, 30), near = (p: THREE.Vector3, r: number) => { const t = p.clone().sub(o).dot(d); return t > 0 && t < wall + 0.4 && ray.distanceToPoint(p) < r; };
    if (near(BELL, 1.15)) { this.swing = 1; this.audio.play('bell', BELL, { gain: 3 }); this.engine.perform('bell.shoot'); return; }
    for (const q of this.bottles) if (q.visible && near(q.position.clone().setY(1.86), h.desktop ? 0.13 : 0.18)) { q.visible = false; this.audio.play('glass', q.position, { gain: 1 }); this.burst.at(q.position.clone().setY(1.86), ['#cfe6d0', '#7a4a22', '#3f6b3a'], 26, 2.4); if (this.bottles.every(x => !x.visible)) { const s = this.ix.items.get('egg.silver')!; s.obj.visible = true; this.ix.toWorld(s, new THREE.Vector3(0.1, 0.6, -0.9)); this.after(0.8, () => this.say('Something small and silver rolls across the floor.')); } return; }
    if (this.folk.visible && near(this.folk.position.clone().setY(1.6), 0.5)) { this.speak('w.shot', this.folk.position); return; }
    if (wall < 29) { const p = o.clone().addScaledVector(d, wall - 0.01); this.burst.at(p, ['#d8b98a', '#8a6a4e', '#e8d8b0'], 10, 1.3, 0.008, 0.8); this.audio.play('thud', p, { gain: 0.8, rate: 1.8 }); }
  }

  // ---------- story ----------
  private door = [1.2, 1.6, -3.2];
  private get total() { return NOON[this.difficulty] * 60; }
  /** Seconds until they hang you. */
  private get left() { return Math.max(0, this.total - this.used); }
  /** Nobody hangs while the marshal is at the door, and there is no hurry in free play. */
  private get hunted() { return !this.free && this.phase !== 'over' && this.phase !== 'done' && !this.engine.has('marshal:here') && !this.engine.has('open:front'); }
  override stress() { return Math.max(super.stress(), this.hunted ? 1.05 - this.left / 300 : 0); }
  protected override statExtra() { return this.hunted ? `Noon in <b style="color:${this.left < 60 ? '#ff6050' : '#ffc060'}">${mmss(this.left)}</b><br>` : ''; }
  override beats(): Beat[] {
    const au = this.audio, here = () => this.folk.visible && !this.deputyGo && !this.engine.has('marshal:here');
    return [
      { id: 'gallows', when: here, run: () => { for (let i = 0; i < 7; i++) au.play('hammer', [-5, 1.5, -7], { gain: 2.2, delay: i * 0.52 + (i > 3 ? 0.5 : 0), rate: 0.95 + (i % 3) * 0.04 }); this.speak('w.gallows', this.door, { delay: 4.4 }); } },
      { id: 'sing', when: here, run: () => this.speak('w.sing', this.door) },
      { id: 'quiet', when: here, run: () => { for (let i = 0; i < 4; i++) au.play('step', [0 + i * 0.35, 0, -3.2], { gain: 0.7, rate: 0.75, delay: i * 0.55 }); au.play('rattle', this.door, { gain: 0.7, delay: 2.5 }); this.show.shake(0.5, 0.3); this.speak('w.quiet', this.door, { delay: 3 }); } },
      { id: 'bet', when: here, run: () => this.speak('w.bet', this.door) },
      { id: 'weed', run: () => { this.weedT = 0; au.play('wind', [-2, 1, -5], { gain: 0.9 })?.fade(9); } },
      { id: 'bang', scare: true, run: () => { au.play('slam', [-1.2, 1.6, -3], { gain: 1.4 }); this.show.shake(1, 0.5); this.say('The wind slams a shutter somewhere. Only the wind.'); } },
    ];
  }
  protected override award() { return this.excuses ? 'The Late Guest. You missed your own hanging, and they had put out chairs.' : this.shots > 14 ? `The Loose Cannon. ${this.shots} shots fired. One of them was useful.` : this.hunted && this.left < 90 ? 'The Close Shave. The rope was already out of the box.' : ''; }
  private countdown(dt: number) {
    if (!this.hunted) return; const was = this.left; this.used += dt; const at = (t: number) => was > t && this.left <= t, say = (id: 'w.half' | 'w.five' | 'w.one') => { if (this.folk.visible && !this.called.has(id)) { this.called.add(id); this.speak(id, this.door); } };
    if (at(this.total / 2)) say('w.half'); if (at(300)) say('w.five'); if (at(60)) { say('w.one'); this.show.shake(0.4, 0.4); } if (this.left < 30 && Math.ceil(was) !== Math.ceil(this.left)) this.audio.play('tick', null, { gain: 0.35, rate: 0.6 });
    if (this.left > 0) return;
    if (this.difficulty === 'hard') { this.phase = 'over'; this.audio.play('slam', this.door, { gain: 1.4 }); this.snapDark(); this.fadeTo = 1; this.after(2.5, () => this.lose('NOON', 'They did remember the rope.', ['You sit up on the bunk. Your neck is fine. It is nine in the morning, and the deputy is asking if you slept well.', 'You know a little more than you did.'], 'Try again')); return; }
    this.used -= this.difficulty === 'easy' ? 360 : 240; this.called.delete('w.one'); this.audio.play('slam', this.door, { gain: 1.2 }); this.show.shake(1, 0.6); if (this.folk.visible) this.speak(this.excuses++ % 2 ? 'w.noon2' : 'w.noon', this.door, { delay: 0.8 }); else { this.excuses++; this.say('Noon strikes. Nobody comes. They are all still at the church, arguing about the bell.'); }
  }
  protected opened(from: GameSave | null) {
    this.score = 'twang';
    this.audio.play('wind', [-1, 2, -5], { loop: true, gain: 0.35 });
    if (!from) { this.script(['w.intro', 'w.intro2'], this.door, 1.6); this.after(26, () => { if (!this.engine.has('open:cell')) this.speak('w.idle', this.door); }); }
  }
  protected react(a: Action, silent: boolean) {
    const au = this.audio, say = (t: string, d = 0.4) => this.after(d, () => this.say(t));
    switch (a.id) {
      case 'keys.drop': { const k = this.ix.items.get('cellkeys')!; k.setHome(this.root, [1.22, 0.014, 1.3], [0, 0.8, 0]); if (!silent) { au.play('metal', [1.1, 0, 1.3], { gain: 1 }); this.speak('w.keys', this.door, { delay: 0.7 }); } break; }
      case 'cell.unlock': if (silent) this.mover('cellDoor').set(1.55, true); else { au.play('bolt', this.at('cellLock')); this.speak('w.free', this.door, { delay: 2.4 }); } break;
      case 'box.open': WHEELS.forEach((w, i) => { this.wheels[i].at = w.indexOf(WORD[i]); this.paintWheel(i); }); this.slide('box', -1.7, silent); if (!silent) { au.play('bolt', this.at('box')); say('CROW. The sheriff\'s first horse, says the lid.'); } break;
      case 'clock.wind': this.minute = 11 * 60 + 46; if (this.hunted) this.minute = 720 - Math.max(1, Math.ceil(this.left / 60)); this.slide('clock', -1.8, silent); if (!silent) { this.spin = 2.2; au.play('crank', this.at('clockHole'), { gain: 0.8 }); au.play('chime', this.at('clockHole'), { gain: 1, delay: 2 }); this.after(2.2, () => this.say(`It ticks, and the case swings open. ${720 - this.minute === 1 ? 'One minute' : `${720 - this.minute} minutes`} to noon.`)); } break;
      case 'rack.open': BRANDS.forEach((k, i) => { this.brands[i].at = KINDS.indexOf(k); this.paintBrand(i); }); this.slide('rack', -1.8, silent); if (!silent) au.play('bolt', this.at('rack')); break;
      case 'take.revolver': if (!silent) say(this.inXR ? 'It is loaded. Hold with grip, fire with the trigger.' : 'It is loaded. Click to fire. The bullets never seem to run out.', 0.1); break;
      case 'bell.shoot': if (silent) this.folk.visible = false; else { this.speak('w.bell', this.folk.position, { delay: 1.1 }); this.after(3.2, () => { this.deputyGo = 0.01; }); } break;
      case 'door.unlock': if (!silent) { au.play('bolt', this.at('frontLock')); say('Unlocked.'); this.slide('front', 1.6, false); } else this.mover('front').set(1.6, true); break;
      case 'wire.sos': this.marshal.visible = silent; if (silent) this.folk.visible = false; else { say('Sent. Somewhere a long way off, a telegraph starts to chatter.', 0.3); this.horse = 0.01; } break;
      case 'proof.page': case 'proof.bag': if (!silent) { const n = this.engine.has('proof:page') && this.engine.has('proof:bag'), t = this.speak(a.id === 'proof.page' ? 'w.page' : 'w.bag', this.door, { delay: 0.5 }); if (n) { this.speak('w.honest', this.door, { delay: t + 0.5 }); this.after(t + 1, () => { this.slide('front', 1.6, false); this.marshal.position.x = 2.2; }); } else this.speak('w.proof1', this.door, { delay: t + 0.4 }); } else if (this.engine.has('proof:page') && this.engine.has('proof:bag')) { this.mover('front').set(1.6, true); this.marshal.position.x = 2.2; } break;
      case 'leave.outlaw': if (!silent) this.finish('outlaw', 1.6); break;
      case 'leave.honest': if (!silent) this.finish('honest', 1.6); break;
    }
  }
  protected override epilogue(r: string) { return [r === 'outlaw' ? 'You rode out before noon on the sheriff\'s own horse. The song they wrote about it is mostly about the horse.' : 'The town said sorry. They named the new jail after you. You asked them not to.']; }
  protected override saveExtra() { return { used: Math.round(this.used), excuses: this.excuses, wheels: this.wheels.map(w => w.at), brands: this.brands.map(w => w.at), bottles: this.bottles.map(b => b.visible) }; }
  protected override loadExtra(x: Record<string, unknown>) { this.used = THREE.MathUtils.clamp(Number(x.used) || 0, 0, this.total - 60); this.excuses = Number(x.excuses) || 0; for (const [id, t] of [['w.half', this.total / 2], ['w.five', 300]] as const) if (this.left <= t) this.called.add(id); const L = (k: string) => (Array.isArray(x[k]) ? x[k] as number[] : null); L('wheels')?.forEach((v, i) => { if (this.wheels[i]) { this.wheels[i].at = (v | 0) & 7; this.paintWheel(i); } }); L('brands')?.forEach((v, i) => { if (this.brands[i]) { this.brands[i].at = Math.abs(v | 0) % 5; this.paintBrand(i); } }); L('bottles')?.forEach((v, i) => { if (this.bottles[i]) this.bottles[i].visible = !!v; }); }
  protected tick(dt: number, eye: THREE.Vector3) {
    const e = this.engine, key = this.ix.buttons.get('telegraphKey')!, on = [this.desktop.hand, ...this.xr.hands].some(h => h.pushing === key);
    // telegraph: a tap is a dot, holding is a dash
    if (on) { if (!this.keyDown) { this.slit = this.slit ?? key.obj; this.audio.play('tick', this.at('telegraphKey'), { gain: 0.8 }); } this.keyDown += dt; if (this.keyDown > 0.28 && this.keyDown - dt <= 0.28) this.audio.play('morse', this.at('telegraphKey'), { gain: 0.7 }); }
    else if (this.keyDown) { this.tapped += this.keyDown > 0.28 ? '-' : '.'; if (this.keyDown <= 0.28) this.audio.play('morse', this.at('telegraphKey'), { gain: 0.7, rate: 2.2 }); this.keyDown = 0; this.tapIdle = 0; this.say(this.tapped.slice(-12).replace(/\./g, '• ').replace(/-/g, '— '), 'Telegraph', 2.2); if (this.tapped.endsWith('...---...') && !e.has('marshal:here')) { this.tapped = ''; if (!e.perform('wire.sos')) this.say('The line is dead from in here.'); } }
    else if (this.tapped) { this.tapIdle += dt; if (this.tapIdle > 2.2) { if (this.tapped.length > 2 && !e.has('marshal:here')) this.say('The line clicks back: SAY AGAIN.', 'Telegraph'); this.tapped = ''; } }
    if (this.horse > 0) { const was = this.horse; this.horse += dt; for (let t = 1.5; t < 5.5; t += 0.24) if (was < t && this.horse >= t) this.audio.play('step', [6 - t, 0, -5], { gain: 0.2 + t * 0.12, rate: 0.7 }); if (was < 5.8 && this.horse >= 5.8) { this.folk.visible = false; this.marshal.visible = true; this.audio.play('knock', this.door, { gain: 1 }); this.speak('w.marshal', this.door, { delay: 1 }); this.horse = 0; } }
    if (this.deputyGo > 0) { this.deputyGo += dt; const g = this.folk; g.position.x += dt * 2.6; g.position.y = Math.abs(Math.sin(this.deputyGo * 11)) * 0.07; g.rotation.y = 1.5; if (Math.floor(this.deputyGo * 5) !== Math.floor((this.deputyGo - dt) * 5)) this.audio.play('step', g.position, { gain: 0.6 }); if (this.deputyGo > 3) { this.deputyGo = 0; g.visible = false; } }
    if (e.has('open:cell') && eye.z < -2.72 && eye.x > DOOR.x0 - 0.2 && eye.x < DOOR.x1 + 0.2) { if (e.has('proof:page') && e.has('proof:bag')) e.perform('leave.honest'); else e.perform('leave.outlaw'); }
    this.countdown(dt); void this.quiet;
  }
  protected override frame(dt: number, eye: THREE.Vector3) {
    super.frame(dt, eye); this.burst.update(dt); this.flashT -= dt; this.flash.visible = this.flashT > 0; const t = performance.now() / 1000;
    if (this.engine.has('open:clock') && this.hunted && this.spin <= 0) this.minute = 720 - this.left / 60;
    if (this.weedT >= 0) { if (!this.weed) { const g: Geo[] = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, k = i * 1.7; g.push(tube([[0.3 * Math.cos(a), 0.3 * Math.sin(k), 0.3 * Math.sin(a)], [0.1 * Math.cos(k), 0.12 * Math.sin(a), 0.1], [-0.3 * Math.sin(k), 0.28 * Math.cos(a), 0.3 * Math.cos(k * 2)]], 0.008, 6, 4)); } this.weed = new THREE.Mesh(mergeGeometries(g.map(x => x.index ? x.toNonIndexed() : x)), new THREE.MeshBasicMaterial({ color: '#8a6a3c' })); this.scene.add(this.weed); }
      this.weedT += dt; const w = this.weed, x = -8 + this.weedT * 1.9; w.visible = x < 9; w.position.set(x, 0.12 + 0.34 + Math.abs(Math.sin(this.weedT * 2.6)) * 0.35, -5.6); w.rotation.set(0.3, 0, -this.weedT * 6); if (!w.visible) this.weedT = -1; }
    if (this.swing > 0) { this.swing = Math.max(0, this.swing - dt * 0.18); this.bellObj.rotation.x = Math.sin(t * 5) * 0.7 * this.swing; }
    let mn = this.minute; if (this.spin > 0) { this.spin -= dt; mn -= Math.max(0, this.spin) * 70; } const run = this.engine.has('open:clock'); this.hands.children[0].rotation.z = -(mn / 60) * PI / 6; this.hands.children[1].rotation.z = -mn * PI / 30; this.pend.rotation.z = run ? Math.sin(t * PI) * 0.08 : 0;
    this.place.target[0] = 0.94 + 0.06 * Math.sin(t * 9) * Math.sin(t * 5.3); this.folk.children[0].parent!.rotation.z = this.deputyGo > 0 ? 0 : Math.sin(t * 0.7) * 0.012;
    const near = this.folk.visible ? this.folk : this.marshal; if (!this.deputyGo) near.rotation.y = 0.15 + Math.sin(t * 0.3) * 0.2;
  }
}
export const WESTERN_ROOM: RoomSpec = {
  id: 'western', puzzle: WESTERN, textures: ['planks', 'stone', 'sand', 'metal', 'leather', 'weave', 'linen', 'rust', 'paper'], voices: 'w.',
  models: ['barrel_stove', 'wooden_bucket_01', 'wooden_crate_02', 'Rockingchair_01', 'wooden_lantern_01', 'fishermans_hat', 'bull_head', 'dartboard'],
  place: { zones: ['main', 'out'], density: { main: 34, out: 6 }, probes: { min: [-2.9, 0.1, -3.6], max: [2.9, 2.75, 2.5], n: [18, 6, 20] }, lights: [['#ffc48a', 3.0], ['#ffe9c8', 3.2], ['#cfe2f4', 1.8], ['#000', 0]] },
  start: { x: 1.75, z: 1.45, yaw: 0.75, pitch: -0.05 }, bounds: [[-3.05, -0.3, -4.4], [3.05, 3, 2.65]], lost: [-0.4, 0.9, 0.4], ceiling: 30, env: [-0.4, 1.5, 0.4], build, make: c => new Western(c),
};
