import * as THREE from 'three';
import { box, cyl, lathe, sphere, tube, xf } from '../engine/geo';
import type { Look } from '../engine/materials';
import type { Bit } from '../room614/kit';
import type { Models } from './models';
import { bar, fix, room, stand, type Gap } from './parts';
import type { Place } from './place';
import { STAIR } from '../core/story';

/** The Vale Hotel outside Room 614. Three floors lie next to each other on one plan; the lift cabin is the same on
 *  every floor, so moving the player from one to the next while its doors are shut cannot be noticed. */
export const PI = Math.PI;
export const FLOORS = ['six', 'lobby', 'base'] as const;
/** How far each floor lies from the sixth, along z. The lift is at x = LX on all of them. */
export const DZ = [0, 16, -16], LX = 8, LIFT_W = 0.55;
export const floorOf = (z: number) => (z > 10 ? 1 : z < -6.4 ? 2 : 0);
/** Near left corner of the stairwell on every floor. Its door is in the south wall. */
export const STAIRS = [[0.6, 1.26], [-6, 23.56], [-5.8, -11.84]];
export const STAIR_ZONES = ['sa', 'sb', 'sc'] as const;
const SD = STAIRS.map(([x]) => ({ a: x + STAIR.door[0], b: x + STAIR.door[1] }));
export const D611 = { a: -5.6, b: -4.7 }, DCL = { a: 4.1, b: 5.0 }, HOLE = { a: -4.2, b: -3.35 }, ZERO = { a: -6.7, b: -5.7 }, FRONT = { a: -1, b: 1 };
export const WALL6 = '#8f9a86', WOOD = '#6e4630', GOLD = '#c8a050';
/** Doors that only pretend: x, side of the hall, number. */
export const SHUT: [number, 1 | -1, string][] = [[-1.2, -1, '613'], [-5.2, 1, '614'], [-0.6, 1, '616'], [4.2, 1, '618'], [1.9, -1, '615']];

export const doorBits = (w: number, h = 2.08, c = WOOD): Bit[] => [['walnut', xf(box(w, h, 0.045, { bevel: 0.006, seg: 0.25 }), [w / 2, h / 2, 0]), c], ...[0.3, 0.72].flatMap((k): Bit[] => [1, -1].map((s): Bit => ['walnut', xf(box(w - 0.26, h * 0.32, 0.012, { bevel: 0.005, seg: 0.25 }), [w / 2, h * k, s * 0.024]), '#7d5238'])), ...[1, -1].map((s): Bit => ['brass', xf(sphere(0.03, 16, 12), [w - 0.08, 1.0, s * 0.055]), GOLD]), ...[1, -1].map((s): Bit => ['brass', xf(cyl(0.012, 0.012, 0.04, 10), [w - 0.08, 1.0, s * 0.035], [PI / 2, 0, 0]), GOLD])];

export function buildHotel(p: Place, m: Models) {
  const s = p.stage, bulb = (group: number, pos: number[], power: number) => s.lights.push({ group, region: 'room', kind: 'bulb', pos, power: power * [2, 2.6, 2.8, 2.4][group] }), G = (from: number, to: number, y1 = 2.1): Gap => ({ from, to, y0: 0, y1 });
  const T = (z: string, look: Look, w: number, h: number, d: number, x: number, y: number, zz: number, c: string, solid = false) => s.add(z, look, xf(box(w, h, d, { bevel: 0.006, seg: 0.3 }), [x, y, zz]), c, solid);
  const strip = (z: string, look: Look, x0: number, x1: number, z0: number, z1: number, c: string, y = 0) => s.shell(z, look, [x0, y, z0], [0, 0, z1 - z0], [x1 - x0, 0, 0], c);
  /** The lining of a doorway through a wall. axis x: the wall runs along x. */
  const jamb = (z: string, along: 'x' | 'z', a: number, b: number, c: number, h = 2.1, t = 0.2, color = '#5a3a28', look: Look = 'walnut') => { for (const k of [a, b]) along === 'x' ? T(z, look, 0.06, h, t, k, h / 2, c, color) : T(z, look, t, h, 0.06, c, h / 2, k, color); along === 'x' ? T(z, look, b - a + 0.06, 0.06, t, (a + b) / 2, h, c, color) : T(z, look, t, 0.06, b - a + 0.06, c, h, (a + b) / 2, color); };
  /** Skirting and rail along a wall, with gaps left out. side: which way the wall faces. */
  const trim = (z: string, along: 'x' | 'z', from: number, to: number, c: number, side: 1 | -1, gaps: [number, number][], rail = 0.95, color = '#5a3a28') => { let at = from; for (const [a, b] of [...gaps, [to, to] as [number, number]]) { const l = a - at; if (l > 0.05) for (const [y, h, d] of [[0.07, 0.14, 0.02], ...(rail ? [[rail, 0.05, 0.03]] : [])]) along === 'x' ? T(z, 'walnut', l, h, d, (at + a) / 2, y, c + side * d / 2, color) : T(z, 'walnut', d, h, l, c + side * d / 2, y, (at + a) / 2, color); at = b; } };

  // ---------- the lift, the same on every floor ----------
  FLOORS.forEach((f, i) => {
    const zc = DZ[i]; room(s, { x0: LX + 0.16, x1: LX + 1.6, z0: zc - 0.8, z1: zc + 0.8, h: 2.35, zone: f, floor: ['checker', '#8a8478'], ceiling: ['walnut', '#6e5040'], wall: ['walnut', '#7a5238'], walls: { w: null } });
    s.wall(f, 'walnut', LX + 0.16, zc + 0.8, LX + 0.16, zc - 0.8, 0, 2.35, '#7a5238', [{ a: 0.8 - LIFT_W, b: 0.8 + LIFT_W, y0: 0, y1: 2.1 }], false); for (const k of [-1, 1]) s.block(LX, zc + k * (LIFT_W + 0.35) - 0.35, LX + 0.18, zc + k * (LIFT_W + 0.35) + 0.35, true);
    strip(f, 'metal', LX, LX + 0.16, zc - LIFT_W, zc + LIFT_W, '#8a7a58'); jamb(f, 'z', zc - LIFT_W, zc + LIFT_W, LX + 0.04, 2.1, 0.14, GOLD, 'brass');
    fix(s, [['brass', tube([[0, 0.95, -0.7], [0, 0.95, 0.7]], 0.018, 8, 10), GOLD]], [LX + 1.55, 0, zc], 0, false, f); p.glow(3, box(0.7, 0.015, 0.5), [LX + 0.9, 2.335, zc], '#ffe2b0', 1.7, 0, f); bulb(3, [LX + 0.9, 2.12, zc], 2.4);
    // a small lamp outside the doors: with the cabin it is all that stays on when the rest fails
    T(f, 'brass', 0.03, 0.16, 0.5, LX - 0.015, 2.32, zc, GOLD); p.glow(3, box(0.012, 0.09, 0.4), [LX - 0.036, 2.32, zc], '#ff5038', 1.4, 0, f); bulb(3, [LX - 0.25, 2.3, zc], 0.5);
  });

  // ---------- the stairs, the same on every floor ----------
  STAIRS.forEach(([ox, oz], i) => {
    const f = STAIR_ZONES[i], { w, d, main, mid, a, b, rise } = STAIR, x1 = ox + w, z1 = oz + d, lo = -4.8, hi = 6.6, W: [Look, string] = ['plaster', '#e2cfa4'], [da, db] = [SD[i].a, SD[i].b], tread = (mid - main) / 8;
    s.wall(f, W[0], ox, oz, x1, oz, lo, hi, W[1], [{ a: STAIR.door[0], b: STAIR.door[1], y0: 0, y1: 2.1 }], false); s.wall(f, W[0], x1, z1, ox, z1, lo, hi, W[1], [], false); s.wall(f, W[0], ox, z1, ox, oz, lo, hi, W[1], [], false); s.wall(f, W[0], x1, oz, x1, z1, lo, hi, W[1], [], false);
    for (const [p0, q0, p1, q1] of [[ox - 0.2, oz - 0.17, da, oz + 0.02], [db, oz - 0.17, x1 + 0.2, oz + 0.02], [ox - 0.2, oz, ox, z1 + 0.2], [x1, oz, x1 + 0.2, z1 + 0.2], [ox, z1, x1, z1 + 0.2], [ox + a, oz + main, ox + b, oz + mid]]) { s.block(p0, q0, p1, q1, true); s.solid(p0, lo, q0, p1, hi, q1); }
    T(f, 'plaster', b - a, hi - lo, mid - main, ox + (a + b) / 2, (hi + lo) / 2, oz + (main + mid) / 2, W[1]); T(f, 'plaster', w, 0.1, d, ox + w / 2, hi, oz + d / 2, W[1]);
    strip(f, 'walnut', da, db, oz - 0.16, oz, WOOD); jamb(f, 'x', da, db, oz - 0.08);
    for (const y of [-3.2, 0, 3.2]) {
      T(f, 'planks', w, 0.21, main, ox + w / 2, y - 0.105, oz + main / 2, '#a8794e', true); T(f, 'planks', w, 0.21, d - mid + 0.01, ox + w / 2, y + rise - 0.105, oz + (mid + d) / 2, '#a8794e', true); T(f, 'walnut', w, 0.12, 0.02, ox + w / 2, y + rise + 0.06, z1 - 0.01, '#5a3a28');
      for (const [x0, k] of [[0, 1], [b, -1]]) {
        for (let n = 1; n <= 8; n++) { const top = y + k * n * 0.2, zz = oz + main + (n - 0.5) * tread; T(f, 'planks', a, 0.21, tread + 0.01, ox + x0 + a / 2, top - 0.105, zz, '#a8794e', true); T(f, 'weave', a - 0.26, 0.012, tread + 0.012, ox + x0 + a / 2, top + 0.002, zz, '#a83a36'); T(f, 'weave', a - 0.26, 0.2, 0.012, ox + x0 + a / 2, top - (k > 0 ? 0.1 : -0.1), oz + main + (n - 1) * tread + (k > 0 ? -0.004 : 0.004), '#a83a36'); T(f, 'brass', a - 0.2, 0.012, 0.03, ox + x0 + a / 2, top + 0.003, oz + main + (k > 0 ? n - 1 : n) * tread + (k > 0 ? 0.02 : -0.02), GOLD); }
        const under = xf(box(a, 0.05, Math.hypot(rise, mid - main), { seg: 0.3 }), [ox + x0 + a / 2, y + k * rise / 2 - 0.27, oz + (main + mid) / 2], [-k * Math.atan2(rise, mid - main), 0, 0]); s.add(f, 'plaster', under, W[1]);
        const hx = x0 ? x1 - 0.06 : ox + 0.06; fix(s, [['brass', tube([[hx, y + 0.95, oz + main - 0.1], [hx, y + 0.95 + k * rise * 0.5, oz + (main + mid) / 2], [hx, y + 0.95 + k * rise, oz + mid + 0.1]], 0.018, 12, 10), GOLD]], [0, 0, 0], 0, false, f);
      }
      if (y) { fix(s, doorBits(0.92), [da + 0.01, y + 0.01, oz + 0.02], 0, false, f); }
      for (const q of [da - 0.04, db + 0.04]) T(f, 'walnut', 0.08, 2.16, 0.05, q, y + 1.08, oz + 0.02, '#5a3a28'); T(f, 'walnut', 1.1, 0.08, 0.05, (da + db) / 2, y + 2.14, oz + 0.02, '#5a3a28');
      for (const [ly, lz] of [[y + 3.0, oz + 0.62], [y + rise - 0.2, oz + 4.2]]) { p.glow(i, xf(cyl(0.12, 0.12, 0.03, 26), [0, 0, 0]), [ox + w / 2, ly, lz], '#ffe6b8', 1.5, 0.7, f); s.lights.push({ group: i, region: 'room', kind: 'bulb', pos: [ox + w / 2, ly - 0.14, lz], power: 2.9 / [2.9, 2.4, 2.6][i] }); }
    }
  });

  // ---------- the sixth floor ----------
  const HC = 2.7; room(s, { x0: -8, x1: 8, z0: -1.1, z1: 1.1, h: HC, zone: 'six', floor: ['hallCarpet', '#ffffff'], ceiling: ['plaster', '#8f8a7c'], wall: ['wallpaper', '#ffffff'], gaps: { n: [G(D611.a, D611.b), G(DCL.a, DCL.b)], e: [G(-LIFT_W, LIFT_W)], s: [G(SD[0].a, SD[0].b)] } });
  trim('six', 'x', -8, 8, -1.1, 1, [[D611.a - 0.04, D611.b + 0.04], [-1.68, -0.72], [1.42, 2.38], [DCL.a - 0.04, DCL.b + 0.04]]); trim('six', 'x', -8, 8, 1.1, -1, [[-5.68, -4.72], [-1.08, -0.12], [SD[0].a - 0.04, SD[0].b + 0.04], [3.72, 4.68]]); trim('six', 'z', -1.1, 1.1, -8, 1, []);
  room(s, { x0: -7.6, x1: -2.9, z0: -5.2, z1: -1.26, h: HC, zone: 'six', floor: ['carpet', '#b0a890'], ceiling: ['plaster', '#8f8a7c'], wall: ['wallpaper', '#d8c8b0'], gaps: { s: [G(D611.a, D611.b)], e: [G(HOLE.a, HOLE.b, 2.0)] } });
  room(s, { x0: -2.74, x1: 1.9, z0: -5.2, z1: -1.26, h: HC, zone: 'six', floor: ['carpet', '#9aa0a8'], ceiling: ['plaster', '#837e72'], wall: ['wallpaper', '#a8b0b8'], gaps: { w: [G(HOLE.a, HOLE.b, 2.0)] } });
  room(s, { x0: 3.2, x1: 6.2, z0: -3.6, z1: -1.26, h: HC, zone: 'six', floor: ['oldtile', '#8a8c84'], ceiling: ['plaster', '#837e72'], wall: ['damaged', '#9a9a8c'], gaps: { s: [G(DCL.a, DCL.b)] } });
  strip('six', 'walnut', D611.a, D611.b, -1.26, -1.1, WOOD); strip('six', 'walnut', DCL.a, DCL.b, -1.26, -1.1, WOOD); strip('six', 'planks', -2.9, -2.74, HOLE.a, HOLE.b, '#6e5a48'); jamb('six', 'x', D611.a, D611.b, -1.18); jamb('six', 'x', DCL.a, DCL.b, -1.18); jamb('six', 'z', HOLE.a, HOLE.b, -2.82, 2.0, 0.16, '#4a3a30', 'planks');
  for (const [x, k] of SHUT) { const z = k * 1.1, b = doorBits(0.86, 2.08, '#b08a68').map(([l, g, c]): Bit => [l, xf(g, [-0.43, 0, 0]), c === '#7d5238' ? '#c89a70' : c]); fix(s, b, [x, 0.01, z - k * 0.005], k > 0 ? PI : 0, false, 'six'); for (const q of [-0.46, 0.46]) T('six', 'walnut', 0.07, 2.16, 0.06, x + q, 1.08, z - k * 0.03, '#8a6448'); T('six', 'walnut', 0.99, 0.08, 0.06, x, 2.14, z - k * 0.03, '#8a6448'); }
  const sconce = (f: string, g: number, x: number, z: number, k: number, y = 1.85, pw = 1.5, col = '#ffd090') => { fix(s, [['brass', xf(box(0.07, 0.2, 0.02, { bevel: 0.006 }), [0, -0.04, 0.01]), GOLD], ['brass', tube([[0, -0.06, 0.02], [0, -0.09, 0.09], [0, -0.02, 0.11]], 0.008, 12, 8), GOLD]], [x, y, z], k > 0 ? 0 : PI, false, f); p.glow(g, lathe([[0.045, 0], [0.075, 0.13], [0.072, 0.13], [0.043, 0]], 20), [x, y - 0.01, z + k * 0.11], col, 1.5, 0.75, f); bulb(g, [x, y + 0.08, z + k * 0.2], pw); };
  sconce('six', 0, -3.2, 1.1, -1); sconce('six', 0, 2.95, 1.1, -1); sconce('six', 0, 6.4, -1.1, 1, 1.85, 1.1); sconce('six', 0, -7.0, -1.1, 1, 1.85, 0.8);
  // window at the end of the hall
  p.glow(3, box(0.02, 1.2, 1.0), [-7.985, 1.5, 0], '#3a5a8a', 0.55, 0, 'six'); for (const q of [-0.5, 0, 0.5]) T('six', 'walnut', 0.05, 1.26, 0.05, -7.97, 1.5, q, '#4a3426'); for (const y of [0.88, 1.5, 2.12]) T('six', 'walnut', 0.05, 0.05, 1.05, -7.97, y, 0, '#4a3426'); bulb(3, [-7.6, 1.6, 0], 0.35);
  const bed = (x: number, z: number, k: number, blanket: string, messy: boolean) => { // head points along k (x)
    stand(s, m.raw('old_bed_frame'), [x, 0, z], k < 0 ? PI / 2 : -PI / 2, 1, { solid: false, walk: false, zone: 'six' }); s.block(x - 1, z - 0.47, x + 1, z + 0.47); s.solid(x - 0.98, 0.42, z - 0.43, x + 0.98, 0.62, z + 0.43); s.solid(x + k * 0.98 - 0.03, 0, z - 0.45, x + k * 0.98 + 0.03, 1.15, z + 0.45);
    fix(s, [['linen', xf(box(1.86, 0.14, 0.8, { bevel: 0.05, seg: 0.12 }), [0, 0.54, 0]), '#c8c0ac'], ['linen', xf(box(0.34, 0.12, 0.6, { bevel: 0.055, seg: 0.08 }), [k * 0.72, 0.66, 0], [0, messy ? 0.3 : 0, k * 0.1]), '#d8d2c0'], messy ? ['linen', xf(box(0.8, 0.1, 0.84, { bevel: 0.04, seg: 0.1 }), [-k * 0.5, 0.64, 0.1], [0, 0.3, 0]), blanket] : ['linen', xf(box(1.05, 0.035, 0.86, { bevel: 0.015, seg: 0.1 }), [-k * 0.36, 0.615, 0]), blanket]], [x, 0, z], 0, false, 'six'); };
  const table = (z: string, x: number, zz: number, w: number, d: number, h = 0.6, c = WOOD) => { fix(s, [['walnut', xf(box(w, 0.03, d, { bevel: 0.008, seg: 0.2 }), [0, h - 0.015, 0]), c], ...[-1, 1].flatMap(a => [-1, 1].map((b): Bit => ['walnut', xf(cyl(0.022, 0.015, h - 0.03, 10), [a * (w / 2 - 0.05), (h - 0.03) / 2, b * (d / 2 - 0.05)]), c])), ['walnut', xf(box(w - 0.08, 0.09, d - 0.08, { bevel: 0.004 }), [0, h - 0.08, 0]), c]], [x, 0, zz], 0, true, z); };
  const lampOn = (f: string, g: number, x: number, y: number, z: number, pw: number, col = '#ffc888') => { fix(s, [['brass', lathe([[0.07, 0], [0.065, 0.02], [0.015, 0.05], [0.02, 0.14], [0.012, 0.2], [0, 0.2]], 20), GOLD]], [x, y, z], 0, false, f); p.glow(g, lathe([[0.12, 0], [0.075, 0.17], [0.072, 0.17], [0.117, 0]], 26), [x, y + 0.19, z], col, 1.25, 0.9, f); bulb(g, [x, y + 0.42, z], pw); };
  // 611: somebody who packs neatly and sleeps badly
  bed(-6.5, -2.75, -1, '#7a4a42', false); table('six', -7.25, -3.6, 0.5, 0.5); lampOn('six', 0, -7.25, 0.6, -3.6, 1.3); table('six', -5.2, -4.85, 1.2, 0.5, 0.74); stand(s, m.raw('modern_arm_chair_01'), [-6.9, 0, -4.7], 0.8, 0.9, { zone: 'six' });
  for (let i = 0; i < 5; i++) fix(s, [['matte', box(0.012, 0.002, 1.0), '#2a2018']], [-3.34 + i * 0.09, 0.003, -3.0 + (i % 2) * 0.1], 0, false, 'six');
  // 613: nobody has slept here, and nobody has left either
  bed(0.85, -4.65, 1, '#48566a', true); table('six', 1.6, -3.75, 0.5, 0.5); lampOn('six', 0, 1.6, 0.6, -3.75, 1.1, '#ffc080'); table('six', -1.6, -1.6, 0.9, 0.5, 0.55); table('six', -2.4, -4.9, 0.6, 0.5, 0.74);
  bulb(0, [-4.6, 2.35, -3.0], 0.7); bulb(0, [-0.8, 2.35, -2.9], 0.75); bulb(0, [4.6, 2.4, -2.3], 0.5);
  // housekeeping
  for (const y of [0.45, 0.95, 1.45, 1.95]) T('six', 'planks', 2.7, 0.03, 0.4, 4.7, y, -3.38, '#8a765c'); s.solid(3.35, 0, -3.6, 6.05, 1.97, -3.18); s.block(3.35, -3.6, 6.05, -3.18); for (let i = 0; i < 9; i++) T('six', 'linen', 0.4, 0.05 + (i % 3) * 0.05, 0.3, 3.65 + (i % 5) * 0.52, 0.5 + Math.floor(i / 5) * 0.5 + (i % 3) * 0.025, -3.38, ['#d8d4c8', '#b8c0b8', '#c8b8a8'][i % 3]); stand(s, m.raw('cardboard_box_01'), [5.85, 0, -2.0], 0.3, 1, { zone: 'six' }); sconce('six', 0, 5.6, -1.26, -1, 2.0, 0.5);
  // the housekeeping cart, left where somebody stopped
  fix(s, [['metal', xf(box(0.9, 0.03, 0.48, { bevel: 0.006 }), [0, 0.86, 0]), '#8f9490'], ['metal', xf(box(0.9, 0.03, 0.48, { bevel: 0.006 }), [0, 0.25, 0]), '#8f9490'], ...[-1, 1].flatMap(a => [-1, 1].map((b): Bit => ['metal', xf(cyl(0.012, 0.012, 0.86, 8), [a * 0.43, 0.48, b * 0.22]), '#a8aca8'])), ['linen', xf(box(0.42, 0.18, 0.36, { bevel: 0.03, seg: 0.1 }), [-0.18, 0.36, 0]), '#d8d4c8'], ['linen', xf(box(0.3, 0.1, 0.3, { bevel: 0.03, seg: 0.1 }), [-0.25, 0.92, 0]), '#d0ccc0'], ...[-1, 1].flatMap(a => [-1, 1].map((b): Bit => ['rubber', xf(cyl(0.05, 0.05, 0.025, 14), [a * 0.4, 0.05, b * 0.2], [PI / 2, 0, 0]), '#2a2a2a']))], [2.9, 0, -0.8], 0, true, 'six');

  // ---------- the lobby ----------
  const LB = 'lobby', z0 = 14.4, z1 = 23.4, HL = 4; room(s, { x0: -8, x1: 8, z0, z1, h: HL, zone: LB, floor: ['checker', '#ffffff'], ceiling: ['plaster', '#8a8272'], wall: ['walnut', '#c08a62'], gaps: { e: [G(16 - LIFT_W, 16 + LIFT_W)], w: [G(15.1, 16.1), G(19.6, 21.6, 2.6)], s: [G(SD[1].a, SD[1].b), G(FRONT.a, FRONT.b, 2.4)] } });
  room(s, { x0: -12.2, x1: -8.16, z0: 14.4, z1: 17.8, h: 2.7, zone: LB, floor: ['planks', '#8a6a4c'], ceiling: ['plaster', '#837e72'], wall: ['plaster', '#8f8f78'], gaps: { e: [G(15.1, 16.1)] } });
  room(s, { x0: -14.5, x1: -8.16, z0: 17.96, z1: 23.4, h: 3, zone: LB, floor: ['planks', '#5a4030'], ceiling: ['plaster', '#4a4c5a'], wall: ['wallpaper', '#6a88c0'], gaps: { e: [G(19.6, 21.6, 2.6)] } });
  strip(LB, 'walnut', -8.16, -8, 15.1, 16.1, WOOD); strip(LB, 'walnut', -8.16, -8, 19.6, 21.6, WOOD); jamb(LB, 'z', 15.1, 16.1, -8.08, 2.1); jamb(LB, 'z', 19.6, 21.6, -8.08, 2.6); jamb(LB, 'x', FRONT.a, FRONT.b, 23.5, 2.4, 0.24, GOLD, 'brass');
  room(s, { x0: -1.6, x1: 1.6, z0: 23.6, z1: 26.4, h: 3, zone: LB, floor: ['pavement', '#8a8f98'], ceiling: null as never, wall: ['darkbrick', '#707078'], walls: { n: null, s: null } }); strip(LB, 'metal', FRONT.a, FRONT.b, 23.4, 23.6, '#8a7a58'); s.block(-1.6, 26.0, 1.6, 26.5, true); s.block(-1.9, 23.4, FRONT.a, 23.66, true); s.block(FRONT.b, 23.4, 1.9, 23.66, true); p.glow(3, box(3.2, 3, 0.02), [0, 1.5, 26.3], '#26406a', 0.6, 0, LB); bulb(3, [0, 2.4, 25.2], 1.6);
  trim(LB, 'x', -8, 8, z1, -1, [[SD[1].a - 0.04, SD[1].b + 0.04], [FRONT.a - 0.05, FRONT.b + 0.05]], 1.1); trim(LB, 'x', -8, 8, z0, 1, [], 0); trim(LB, 'z', z0, z1, 8, -1, [[16 - LIFT_W - 0.05, 16 + LIFT_W + 0.05]], 1.1); trim(LB, 'z', z0, z1, -8, 1, [[15.05, 16.15], [19.55, 21.65]], 1.1);
  strip(LB, 'hallCarpet', -1.3, 1.3, 17.6, 23.3, '#ffffff', 0.006);
  for (const x of [-4.4, 4.4]) for (const z of [18.6, 21.9]) { fix(s, [['marble', xf(cyl(0.2, 0.2, HL, 26), [0, HL / 2, 0]), '#a89a88'], ['marble', xf(box(0.52, 0.16, 0.52, { bevel: 0.02 }), [0, 0.08, 0]), '#8a7e70'], ['brass', xf(cyl(0.225, 0.225, 0.05, 26), [0, 0.2, 0]), GOLD], ['brass', xf(cyl(0.26, 0.21, 0.12, 26), [0, HL - 0.08, 0]), GOLD]], [x, 0, z], 0, true, LB); }
  // chandelier
  fix(s, [['brass', xf(cyl(0.02, 0.02, 1.0, 10), [0, HL - 0.5, 0]), GOLD], ['brass', xf(new THREE.TorusGeometry(0.55, 0.02, 10, 40), [0, 3.0, 0], [PI / 2, 0, 0]), GOLD], ...Array.from({ length: 4 }, (_, i): Bit => bar([0, 3.05, 0], [Math.cos(i * PI / 2) * 0.55, 3.0, Math.sin(i * PI / 2) * 0.55], 0.01, GOLD, 'brass'))], [0, 0, 19.4], 0, false, LB); for (let i = 0; i < 8; i++) { const a = i * PI / 4; p.glow(1, sphere(0.035, 12, 10), [Math.cos(a) * 0.55, 3.07, 19.4 + Math.sin(a) * 0.55], '#ffdca0', i % 3 ? 1.8 : 0.1, i % 3 ? 0.4 : 0, LB); } for (const k of [-1, 1]) bulb(1, [k * 0.4, 2.85, 19.4], 3.4);
  // the front desk: counter, gate at its right end, pigeonholes behind it
  T(LB, 'walnut', 5.0, 1.02, 0.5, -2.6, 0.51, 16.5, '#6e4630', true); s.block(-5.1, 16.25, -0.1, 16.75); T(LB, 'marble', 5.1, 0.04, 0.62, -2.6, 1.04, 16.5, '#b8aa98', true); T(LB, 'walnut', 0.5, 1.02, 2.1, -5.1, 0.51, 15.45, '#6e4630', true); s.block(-5.35, 14.4, -4.85, 16.5); T(LB, 'marble', 0.6, 0.04, 2.1, -5.1, 1.04, 15.45, '#b8aa98', true); for (let i = 0; i < 6; i++) T(LB, 'walnut', 0.68, 0.7, 0.02, -4.65 + i * 0.82, 0.52, 16.76, '#7d5238'); T(LB, 'walnut', 0.12, 1.06, 0.12, 0.85, 0.53, 16.5, '#5a3a28', true); s.block(0.79, 14.4, 0.91, 16.56); T(LB, 'walnut', 0.05, 1.0, 2.0, 0.85, 0.5, 15.45, '#6e4630', true);
  T(LB, 'walnut', 3.4, 1.7, 0.04, -2.2, 1.75, z0 + 0.03, '#4a3022'); for (let i = 0; i <= 6; i++) T(LB, 'walnut', 0.03, 1.7, 0.22, -3.9 + i * 3.4 / 6, 1.75, z0 + 0.13, '#6e4630'); for (let j = 0; j <= 4; j++) T(LB, 'walnut', 3.43, 0.03, 0.22, -2.2, 0.9 + j * 0.425, z0 + 0.13, '#6e4630'); s.solid(-3.92, 0.88, z0, -0.48, 0.92, z0 + 0.24); lampOn(LB, 1, -4.6, 1.06, 16.45, 1.5, '#a8ffb0');
  stand(s, m.raw('sofa_02'), [5.6, 0, 22.7], PI, 0.95, { zone: LB }); stand(s, m.raw('modern_arm_chair_01'), [7.1, 0, 20.6], -PI / 2, 0.95, { zone: LB }); table(LB, 5.7, 21.1, 0.9, 0.6, 0.42); stand(s, m.raw('potted_plant_04'), [7.4, 0, 14.95], 0, 1.3, { zone: LB }); stand(s, m.raw('potted_plant_04'), [-7.4, 0, 22.8], 1, 1.4, { zone: LB }); stand(s, m.raw('marble_bust_01'), [2.6, 1.05, 14.75], 0, 1.2, { zone: LB, walk: false }); T(LB, 'marble', 0.5, 1.05, 0.5, 2.6, 0.525, 14.75, '#a89a88', true); s.block(2.35, 14.5, 2.85, 15.0); stand(s, m.raw('wall_clock'), [0.2, 2.7, z0 + 0.02], 0, 1.7, { solid: false, walk: false, zone: LB });
  sconce(LB, 1, 5, z1, -1, 2.0, 1.2); sconce(LB, 1, -2.8, z1, -1, 2.0, 1.2); sconce(LB, 1, 5, z0, 1, 2.0, 1.2);
  // the switchboard office
  T(LB, 'walnut', 1.7, 0.75, 0.6, -10.2, 0.375, 14.74, '#6e4630', true); s.block(-11.05, 14.4, -9.35, 15.05); T(LB, 'walnut', 1.7, 1.1, 0.18, -10.2, 1.3, 14.52, '#5a3a28', true); stand(s, m.raw('wooden_stool_01'), [-10.9, 0, 15.6], 0, 1, { zone: LB }); table(LB, -11.8, 16.9, 0.7, 1.2, 0.74); lampOn(LB, 1, -11.85, 0.74, 17.2, 1.5, '#ffd8a0'); bulb(1, [-10, 2.4, 16.4], 0.7); stand(s, m.raw('cardboard_box_01'), [-8.6, 0, 17.4], 0.4, 1, { zone: LB });
  // the Blue Room
  T(LB, 'walnut', 0.6, 1.08, 3.8, -12.7, 0.54, 20.7, '#3a2a30', true); s.block(-13.0, 18.8, -12.4, 22.6); T(LB, 'marble', 0.72, 0.04, 3.9, -12.7, 1.1, 20.7, '#7a88a8', true); for (const y of [1.0, 1.45, 1.9]) T(LB, 'walnut', 0.28, 0.03, 3.4, -14.34, y, 20.7, '#5a3a28'); s.solid(-14.5, 0.98, 19, -14.2, 1.03, 22.4); for (let i = 0; i < 26; i++) { const h = 0.2 + (i * 7 % 5) * 0.025; fix(s, [['gloss', lathe([[0.032, 0], [0.035, h * 0.6], [0.012, h * 0.75], [0.013, h], [0, h]], 14), ['#2f5a48', '#6a3a1c', '#38506a', '#7a2a2a', '#b8b49c'][i * 3 % 5]]], [-14.34, 1.015 + Math.floor(i / 9) * 0.45, 19.2 + (i % 9) * 0.36], 0, false, LB); }
  for (const z of [19.6, 20.7, 21.8]) stand(s, m.raw('wooden_stool_01'), [-12.0, 0, z], z, 1.2, { zone: LB }); stand(s, m.raw('CashRegister_01'), [-12.72, 1.12, 22.1], PI / 2, 0.8, { zone: LB, walk: false }); table(LB, -9.6, 18.8, 0.8, 0.8, 0.72); table(LB, -9.8, 22.6, 0.8, 0.8, 0.72); p.glow(1, box(0.03, 0.05, 3.4), [-14.44, 2.3, 20.7], '#4a78ff', 1.7, 0, LB); bulb(1, [-13.8, 2.3, 20.7], 1.7); bulb(1, [-10, 2.6, 20.7], 0.9);

  // ---------- the basement ----------
  const BS = 'base'; room(s, { x0: -2, x1: 8, z0: -17.1, z1: -14.9, h: 2.5, zone: BS, floor: ['dirtyconcrete', '#8a8a80'], ceiling: ['concrete', '#6a6a64'], wall: ['damaged', '#8c8c7c'], gaps: { e: [G(-16 - LIFT_W, -16 + LIFT_W)], w: [G(-16.6, -15.4)], s: [G(2, 3.2)] } });
  room(s, { x0: -10, x1: -2.16, z0: -21, z1: -12, h: 3.3, zone: BS, floor: ['dirtyconcrete', '#7a766c'], ceiling: ['concrete', '#58564f'], wall: ['darkbrick', '#8a7468'], gaps: { e: [G(-16.6, -15.4)], n: [G(ZERO.a, ZERO.b, 2.05)], s: [G(SD[2].a, SD[2].b)] } });
  room(s, { x0: -8.2, x1: -4.2, z0: -24.6, z1: -21.16, h: 2.5, zone: BS, floor: ['dirtycarpet', '#a89888'], ceiling: ['plaster', '#6a665c'], wall: ['peeling', '#8a8a78'], gaps: { s: [G(ZERO.a, ZERO.b, 2.05)] } });
  room(s, { x0: 0, x1: 6, z0: -14.74, z1: -10.6, h: 2.6, zone: BS, floor: ['oldtile', '#8f9690'], ceiling: ['concrete', '#6a6a64'], wall: ['oldtile', '#a8b0a4'], gaps: { n: [G(2, 3.2)] } });
  strip(BS, 'concrete', -2.16, -2, -16.6, -15.4, '#8a8a80'); strip(BS, 'concrete', 2, 3.2, -14.9, -14.74, '#8a8a80'); strip(BS, 'concrete', ZERO.a, ZERO.b, -21.16, -21, '#8a8a80'); jamb(BS, 'z', -16.6, -15.4, -2.08, 2.1, 0.2, '#6a5a50', 'rust'); jamb(BS, 'x', 2, 3.2, -14.82, 2.1, 0.2, '#6a5a50', 'rust'); jamb(BS, 'x', ZERO.a, ZERO.b, -21.08, 2.05, 0.2, '#5a4a40', 'planks');
  for (const [y, z, r, c] of [[2.3, -16.95, 0.07, '#8a5a48'], [2.12, -16.98, 0.035, '#7a7f78'], [2.32, -15.05, 0.05, '#6a6a60']] as const) fix(s, [['rust', tube([[-2, y, z], [3, y, z], [8, y, z]], r, 24, 12), c]], [0, 0, 0], 0, false, BS);
  // the boiler: a sleeping animal with a fire in it
  const bz = -13.4, bx = -7.2; fix(s, [['rust', xf(cyl(0.85, 0.85, 2.2, 36), [0, 1.15, 0], [0, 0, PI / 2]), '#7a5648'], ...[-1.12, -0.4, 0.4, 1.12].map((x): Bit => ['metal', xf(cyl(0.89, 0.89, 0.06, 36), [x, 1.15, 0], [0, 0, PI / 2]), '#5a5650']), ...[-0.8, 0.8].map((x): Bit => ['concrete', box(0.3, 0.5, 1.4), '#6a6860']).map(([l, g, c], i): Bit => [l, xf(g, [i ? 0.8 : -0.8, 0.25, 0]), c]), ['rust', xf(cyl(0.16, 0.16, 1.4, 20), [-0.6, 2.6, 0]), '#5a4a40'], ['metal', xf(cyl(0.3, 0.3, 0.08, 24), [0, 0.95, -0.86], [PI / 2, 0, 0]), '#4a4640']], [bx, 0, bz], 0, true, BS); for (let i = 0; i < 4; i++) p.glow(2, box(0.36, 0.03, 0.02), [bx, 0.83 + i * 0.075, bz - 0.91], '#ff7a28', 2.2, i === 1 ? 1.1 : 0, BS); bulb(2, [bx, 0.95, bz - 1.25], 2.6);
  for (const [a, c, r] of [[[[-9.9, 0.4, -19.6], [-9.9, 1.6, -19.6], [-9.9, 2.7, -19], [-9.9, 2.9, -16], [-8.2, 2.9, -13.6], [-7.8, 2.6, -13.4]], '#8a4a3a', 0.07], [[[-9.9, 0.4, -18.8], [-9.9, 2.3, -18.8], [-9.9, 2.5, -15], [-7, 2.5, -13.2]], '#6a7a6a', 0.05], [[[-9.9, 0.4, -18.0], [-9.9, 2.0, -18.0], [-9.9, 2.1, -14.5]], '#7a7048', 0.05], [[[-9.8, 2.75, -20.85], [-6.2, 2.75, -20.85], [-2.3, 2.75, -20.85]], '#8a5a48', 0.08]] as [number[][], string, number][]) fix(s, [['rust', tube(a, r, 40, 12), c]], [0, 0, 0], 0, false, BS); s.block(-10, -20, -9.7, -17.6);
  stand(s, m.raw('wooden_crate_02'), [-3.0, 0, -20.3], 0.2, 1, { zone: BS }); stand(s, m.raw('wooden_crate_02'), [-3.2, 0, -13.0], 0.5, 1.1, { zone: BS }); stand(s, m.raw('trashbag'), [-9.3, 0, -12.8], 1, 1, { zone: BS }); stand(s, m.raw('utility_box_01'), [7.4, 1.2, -17.05], 0, 1, { zone: BS, walk: false, solid: false }); stand(s, m.raw('cardboard_box_01'), [-1.4, 0, -16.8], 0.8, 1, { zone: BS });
  // two brick piers to hide behind
  for (const [x, z] of [[-5.2, -16.4], [-7.6, -18.0]]) { T(BS, 'darkbrick', 0.7, 3.3, 0.7, x, 1.65, z, '#8a7468', true); s.block(x - 0.35, z - 0.35, x + 0.35, z + 0.35); }
  // laundry: drums along the far wall, a rail of bags, sheets nobody took down
  for (let i = 0; i < 3; i++) { fix(s, [['paint', xf(box(0.85, 1.25, 0.75, { bevel: 0.03, seg: 0.2 }), [0, 0.63, 0]), '#a8aca0'], ['chrome', xf(new THREE.TorusGeometry(0.26, 0.03, 12, 34), [0, 0.68, -0.38]), '#b8bcb8'], ['gloss', xf(cyl(0.25, 0.25, 0.02, 30), [0, 0.68, -0.375], [PI / 2, 0, 0]), '#10161a'], ['metal', xf(box(0.7, 0.12, 0.02, { bevel: 0.004 }), [0, 1.12, -0.38]), '#6a706c']], [0.7 + i * 0.95, 0, -11.0], 0, true, BS); }
  fix(s, [bar([3.3, 1.95, -10.95], [5.9, 1.95, -10.95], 0.018, '#9a9c98', 'chrome')], [0, 0, 0], 0, false, BS);
  const sheet = (x: number, z: number, w: number, c: string) => { const g = new THREE.PlaneGeometry(w, 1.5, 24, 3), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 11 + x) * 0.03 * (1 - P.getY(i))); g.computeVertexNormals(); const h = g.clone(), ix = h.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } h.computeVertexNormals(); for (const q of [g, h]) s.add(BS, 'linen', xf(q, [x, 1.32, z]), c); s.block(x - w / 2, z - 0.05, x + w / 2, z + 0.05); s.solid(x - w / 2, 0.57, z - 0.03, x + w / 2, 2.07, z + 0.03); fix(s, [bar([x - w / 2 - 0.1, 2.09, z], [x + w / 2 + 0.1, 2.09, z], 0.008, '#9a9c98', 'chrome')], [0, 0, 0], 0, false, BS); };
  sheet(4.4, -13.2, 1.7, '#c8ccc4'); sheet(1.1, -13.0, 1.3, '#b8bcae');
  for (const [x, z, pw] of [[5.6, -16, 1.5], [0.6, -16, 1.1], [3.2, -12.4, 1.6], [-5.0, -19.2, 1.4], [-4.4, -13.6, 1.8]] as const) { fix(s, [['matte', xf(cyl(0.005, 0.005, 0.35, 6), [0, 0.2, 0]), '#1a1a1a'], ['metal', lathe([[0.13, -0.02], [0.05, 0.05], [0.03, 0.07], [0, 0.07]], 20), '#4a5048']], [x, 2.15, z], 0, false, BS); p.glow(2, sphere(0.035, 14, 10), [x, 2.12, z], '#ffd8a0', 1.8, 0.55, BS); bulb(2, [x, 2.02, z], pw); }
  bulb(2, [-8.6, 2.6, -18.8], 1.9); bulb(2, [-5.4, 2.9, -15.0], 1.9); bulb(1, [5.8, 2.9, 19.6], 0.9); bulb(1, [-5.8, 2.9, 19.4], 0.9); bulb(1, [0, 2.9, 16.0], 0.8);
  bulb(3, [-6.2, 2.2, -23.0], 1.1); p.glow(3, sphere(0.03, 12, 10), [-6.2, 2.36, -22.6], '#ffd0a0', 1.4, 0.4, BS);
}
