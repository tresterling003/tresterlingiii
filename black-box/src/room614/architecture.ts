import { box, cyl, lathe, sweep, xf } from '../engine/geo';
import type { Hole, Stage, Zone } from '../engine/stage';
import { L } from './layout';
import { against, C, doorLeaf, lever, number614, place, type Bit } from './kit';

/** Recessed ceiling lamps in the main room: x, z, power. */
export const SPOTS = [[2.3, -1.3, 1.5], [2.1, 0.8, 1.1], [0.55, 1.7, 1.5], [-1.4, 1.75, 1.1]] as const;

const CROWN: [number, number][] = [[0, 0], [0.012, 0], [0.02, 0.02], [0.05, 0.035], [0.062, 0.07], [0.09, 0.08], [0.09, 0.1], [0, 0.1]];

/** Walnut wainscot, base board and cap along a wall. gaps: [from, to] spans to leave open. */
function wainscot(s: Stage, zone: Zone, x0: number, z0: number, x1: number, z1: number, h = 0.95, gaps: [number, number][] = []) {
  const w = against(x0, z0, x1, z1), runs: [number, number][] = [];
  let a = 0;
  for (const g of [...gaps].sort((p, q) => p[0] - q[0])) { if (g[0] > a + 0.05) runs.push([a, g[0]]); a = g[1]; }
  if (w.len > a + 0.05) runs.push([a, w.len]);
  for (const [p, q] of runs) {
    const len = q - p, mid = (p + q) / 2, n = Math.max(1, Math.round(len / 0.62)), pw = len / n;
    s.add(zone, 'walnut', w.at(box(len, h - 0.1, 0.012, { bevel: 0.001, seg: 0.12, grain: 'y' }), mid, h / 2 + 0.04, 0.006), C.walnut);
    s.add(zone, 'walnut', w.at(box(len, 0.13, 0.026, { bevel: 0.006, seg: 0.12 }), mid, 0.065, 0.013), C.walnutDark);
    s.add(zone, 'walnut', w.at(box(len, 0.03, 0.045, { bevel: 0.008, seg: 0.12 }), mid, h - 0.015, 0.0225), C.walnutDark);
    s.add(zone, 'walnut', w.at(box(len, 0.07, 0.02, { bevel: 0.004, seg: 0.12 }), mid, h - 0.065, 0.01), C.walnut);
    s.add(zone, 'walnut', w.at(box(len, 0.06, 0.02, { bevel: 0.004, seg: 0.12 }), mid, 0.16, 0.01), C.walnut);
    for (let i = 0; i <= n; i++) {
      const x = Math.min(q - 0.03, Math.max(p + 0.03, p + i * pw));
      s.add(zone, 'walnut', w.at(box(0.06, h - 0.29, 0.02, { bevel: 0.004, seg: 0.12, grain: 'y' }), x, h / 2 + 0.045, 0.01), C.walnut);
    }
  }
}

function crown(s: Stage, zone: Zone, x0: number, z0: number, x1: number, z1: number, y: number, color = C.bone) {
  const w = against(x0, z0, x1, z1);
  // Profile x = out from wall, y = up; the sweep runs along z, so turn it to lie along the wall.
  s.add(zone, 'plaster', w.at(xf(sweep(CROWN, w.len, 0.15), [0, 0, 0], [0, -Math.PI / 2, 0], [1, 1, 1]), w.len / 2, y - 0.1, 0), color);
}

/** Door casing around an opening on one wall face. */
function casing(s: Stage, zone: Zone, w: ReturnType<typeof against>, a: number, b: number, h: number, color = C.walnutDark) {
  for (const x of [a - 0.04, b + 0.04]) {
    s.add(zone, 'walnut', w.at(box(0.08, h + 0.08, 0.024, { bevel: 0.006, grain: 'y' }), x, (h + 0.08) / 2, 0.012), color);
    s.add(zone, 'walnut', w.at(box(0.02, h + 0.08, 0.034, { bevel: 0.006, grain: 'y' }), x + (x < a ? -0.03 : 0.03), (h + 0.08) / 2, 0.017), color);
  }
  s.add(zone, 'walnut', w.at(box(b - a + 0.16, 0.08, 0.028, { bevel: 0.006 }), (a + b) / 2, h + 0.04, 0.014), color);
  s.add(zone, 'walnut', w.at(box(b - a + 0.2, 0.024, 0.05, { bevel: 0.006 }), (a + b) / 2, h + 0.09, 0.025), color);
}

export function buildArchitecture(s: Stage) {
  const { main: m, bath: b, corr: c, ward: w, hall: h, window: win, exit: e, bathDoor: d, mirror: mi, niche: n } = L;
  const WP = '#ffffff';

  // ---- main room ----
  s.shell('main', 'carpet', [m.x0, 0, m.z0], [0, 0, m.z1 - m.z0], [m.x1 - m.x0, 0, 0]);
  s.shell('main', 'plaster', [m.x0, m.h, m.z0], [m.x1 - m.x0, 0, 0], [0, 0, m.z1 - m.z0], '#d8d2c4');
  s.wall('main', 'wallpaper', m.x0, m.z0, m.x1, m.z0, 0, m.h, WP, [{ a: win.x0 - m.x0, b: win.x1 - m.x0, y0: win.y0, y1: win.y1 }]);
  s.wall('main', 'wallpaper', m.x1, m.z0, m.x1, m.z1, 0, m.h, WP);
  s.wall('main', 'wallpaper', m.x0, m.z1, m.x0, m.z0, 0, m.h, WP);
  s.wall('main', 'wallpaper', c.x0, m.z1, m.x0, m.z1, 0, m.h, WP, [{ a: c.x0 - n.x - n.w / 2, b: c.x0 - n.x + n.w / 2, y0: n.y0, y1: n.y1 }]);
  s.wall('main', 'plaster', m.x1, m.z1, c.x0, m.z1, c.h, m.h, '#cfc8b8', [], false);
  s.block(m.x0, m.z1, c.x0, m.z1 + 0.2);
  wainscot(s, 'main', m.x0, m.z0, m.x1, m.z0, 0.5, []);
  wainscot(s, 'main', m.x1, m.z0, m.x1, m.z1);
  wainscot(s, 'main', m.x0, m.z1, m.x0, m.z0);
  wainscot(s, 'main', c.x0, m.z1, m.x0, m.z1);
  for (const [x0, z0, x1, z1] of [[m.x0, m.z0, m.x1, m.z0], [m.x1, m.z0, m.x1, m.z1], [m.x1, m.z1, m.x0, m.z1], [m.x0, m.z1, m.x0, m.z0]]) crown(s, 'main', x0, z0, x1, z1, m.h);
  // corner trim where the corridor meets the room
  s.add('main', 'walnut', xf(box(0.05, c.h, 0.05, { bevel: 0.01, grain: 'y' }), [c.x0 + 0.004, c.h / 2, m.z1 - 0.004]), C.walnutDark);
  s.add('main', 'walnut', xf(box(c.x1 - c.x0, 0.07, 0.05, { bevel: 0.008 }), [(c.x0 + c.x1) / 2, c.h - 0.01, m.z1 - 0.006]), C.walnutDark);
  // air conditioning grille above the corridor
  s.add('main', 'metal', xf(box(1.0, 0.17, 0.012), [2.2, 2.65, m.z1 - 0.012]), '#6d675d');
  for (let i = 0; i < 9; i++) s.add('main', 'metal', xf(box(0.96, 0.004, 0.022, { bevel: 0.001 }), [2.2, 2.582 + i * 0.017, m.z1 - 0.024], [0.6, 0, 0]), '#b9b2a3');
  // smoke detector and ceiling medallion
  s.add('main', 'plastic', xf(lathe([[0, -0.035], [0.035, -0.035], [0.05, -0.02], [0.055, 0]], 24), [0.7, m.h, 0.9]), '#d5d0c4');
  s.add('main', 'plaster', xf(lathe([[0, -0.012], [0.12, -0.02], [0.2, -0.008], [0.26, -0.022], [0.3, 0]], 40), [-0.2, m.h, -0.1]), C.bone);

  // window: deep reveal, stone sill, bronze mullions
  const ww = win.x1 - win.x0, wh = win.y1 - win.y0, wx = 0, wy = (win.y0 + win.y1) / 2, wz = m.z0;
  s.add('main', 'marble', xf(box(ww + 0.12, 0.035, 0.3, { bevel: 0.008 }), [wx, win.y0 - 0.0175, wz - 0.09]), '#8a8d94');
  s.add('main', 'plaster', xf(box(ww, 0.02, 0.24, { bevel: 0.002 }), [wx, win.y1 + 0.009, wz - 0.12]), C.bone);
  for (const k of [-1, 1]) s.add('main', 'plaster', xf(box(0.02, wh, 0.24, { bevel: 0.002 }), [wx + k * (ww / 2 + 0.009), wy, wz - 0.12]), C.bone);
  const bronze = '#5b4a38';
  for (const y of [win.y0 + 0.022, win.y1 - 0.022]) s.add('main', 'metal', xf(box(ww, 0.045, 0.06, { bevel: 0.005 }), [wx, y, wz - 0.18]), bronze);
  for (const x of [win.x0 + 0.022, -0.57, 0.57, win.x1 - 0.022]) s.add('main', 'metal', xf(box(0.045, wh, 0.06, { bevel: 0.005, grain: 'y' }), [x, wy, wz - 0.18]), bronze);
  s.solid(win.x0, win.y0, wz - 0.3, win.x1, win.y1, wz - 0.17);
  s.lights.push({ group: 3, region: 'room', kind: 'area', pos: [win.x0, win.y0, wz - 0.15], u: [ww, 0, 0], v: [0, wh, 0], power: 1 });
  // casing
  for (const k of [-1, 1]) s.add('main', 'walnut', xf(box(0.07, wh + 0.12, 0.022, { bevel: 0.006, grain: 'y' }), [wx + k * (ww / 2 + 0.045), wy, wz + 0.011]), C.walnutDark);
  s.add('main', 'walnut', xf(box(ww + 0.2, 0.07, 0.026, { bevel: 0.006 }), [wx, win.y1 + 0.045, wz + 0.013]), C.walnutDark);

  // ---- corridor ----
  s.shell('corridor', 'carpet', [c.x0, 0, c.z0], [0, 0, c.z1 - c.z0], [c.x1 - c.x0, 0, 0]);
  s.shell('corridor', 'plaster', [c.x0, c.h, c.z0], [c.x1 - c.x0, 0, 0], [0, 0, c.z1 - c.z0], '#d0c9b8');
  const doorHole: Hole = { a: c.z1 - d.z1, b: c.z1 - d.z0, y0: 0, y1: d.h };
  s.wall('corridor', 'wallpaper', c.x0, c.z1, c.x0, c.z0, 0, c.h, WP, [doorHole]);
  s.wall('corridor', 'wallpaper', c.x1, c.z0, c.x1, c.z1, 0, c.h, WP, [{ a: w.z0 - c.z0, b: w.z1 - c.z0, y0: 0, y1: w.h }]);
  s.wall('corridor', 'wallpaper', c.x1, c.z1, c.x0, c.z1, 0, c.h, WP, [{ a: c.x1 - e.x1, b: c.x1 - e.x0, y0: 0, y1: e.h }]);
  wainscot(s, 'corridor', c.x0, c.z1, c.x0, c.z0, 0.95, [[doorHole.a - 0.09, doorHole.b + 0.09]]);
  wainscot(s, 'corridor', c.x1, c.z0, c.x1, c.z1, 0.95, [[w.z0 - c.z0 - 0.09, w.z1 - c.z0 + 0.09]]);
  casing(s, 'corridor', against(c.x0, c.z1, c.x0, c.z0), doorHole.a, doorHole.b, d.h);
  casing(s, 'corridor', against(c.x1, c.z0, c.x1, c.z1), w.z0 - c.z0, w.z1 - c.z0, w.h);
  casing(s, 'corridor', against(c.x1, c.z1, c.x0, c.z1), c.x1 - e.x1, c.x1 - e.x0, e.h);
  // bathroom door jamb and marble threshold
  for (const z of [d.z0, d.z1]) s.add('corridor', 'walnut', xf(box(0.1, d.h, 0.02, { bevel: 0.002, grain: 'y' }), [1.35, d.h / 2, z + (z === d.z0 ? 0.004 : -0.004)]), C.walnutDark);
  s.add('corridor', 'walnut', xf(box(0.1, 0.02, d.z1 - d.z0, { bevel: 0.002 }), [1.35, d.h - 0.004, (d.z0 + d.z1) / 2]), C.walnutDark);
  s.add('corridor', 'marble', xf(box(0.12, 0.012, d.z1 - d.z0, { bevel: 0.004 }), [1.35, 0.004, (d.z0 + d.z1) / 2]), '#9a9a9c');
  // entrance jamb
  for (const x of [e.x0, e.x1]) s.add('corridor', 'walnut', xf(box(0.02, e.h, 0.2, { bevel: 0.002, grain: 'y' }), [x + (x === e.x0 ? 0.004 : -0.004), e.h / 2, 5.8]), C.walnutDark);
  s.add('corridor', 'walnut', xf(box(e.x1 - e.x0, 0.02, 0.2, { bevel: 0.002 }), [2.2, e.h - 0.004, 5.8]), C.walnutDark);
  s.add('corridor', 'brass', xf(box(e.x1 - e.x0, 0.008, 0.2, { bevel: 0.003 }), [2.2, 0.003, 5.8]), '#8a7350');
  // recessed ceiling light
  s.add('corridor', 'metal', xf(lathe([[0.045, 0.0], [0.045, -0.006], [0.062, -0.008], [0.068, 0]], 28), [2.2, c.h, 3.1]), '#cfcac0');
  s.lights.push({ group: 1, region: 'room', kind: 'down', pos: [2.2, c.h - 0.03, 3.1], power: 2.4 });
  s.add('corridor', 'metal', xf(lathe([[0.045, 0.0], [0.045, -0.006], [0.062, -0.008], [0.068, 0]], 28), [2.2, c.h, 4.9]), '#cfcac0');
  s.lights.push({ group: 1, region: 'room', kind: 'down', pos: [2.2, c.h - 0.03, 4.9], power: 2.0 });
  for (const [x, z, p] of SPOTS) {
    s.add('main', 'metal', xf(lathe([[0.045, 0.0], [0.045, -0.006], [0.062, -0.008], [0.068, 0]], 28), [x, m.h, z]), '#cfcac0');
    s.lights.push({ group: 1, region: 'room', kind: 'down', pos: [x, m.h - 0.03, z], power: p });
  }

  // ---- wardrobe ----
  const wd = w.z1 - w.z0, wc = (w.z0 + w.z1) / 2, wm = (w.x0 + w.x1) / 2;
  // The back has an opening into a maintenance shaft, closed off by a sliding panel (props.ts).
  const sh = L.shaft, bx = w.x1 + 0.01, back = (z0: number, z1: number, y0: number, y1: number) => s.add('corridor', 'walnut', xf(box(0.02, y1 - y0, z1 - z0, { bevel: 0.001, grain: 'y', seg: 0.1 }), [bx, (y0 + y1) / 2, (z0 + z1) / 2]), '#a89078', true);
  back(w.z0, sh.z0, 0, w.h); back(sh.z1, w.z1, 0, w.h); back(sh.z0, sh.z1, sh.y, w.h);
  const sx = bx + sh.d, sm = bx + sh.d / 2, sc = (sh.z0 + sh.z1) / 2, dark = '#6d6458';
  s.add('corridor', 'plaster', xf(box(0.02, 2.5, 0.9, { seg: 0.1 }), [sx, 1.2, sc]), dark, true); for (const z of [sc - 0.42, sc + 0.42]) s.add('corridor', 'plaster', xf(box(sh.d, 2.5, 0.02, { seg: 0.1 }), [sm, 1.2, z]), dark, true); s.add('corridor', 'plaster', xf(box(sh.d, 0.02, 0.84, { seg: 0.1 }), [sm, 0.0, sc]), '#3a342e');
  for (const z of [-0.16, 0.16]) s.add('corridor', 'metal', xf(cyl(0.014, 0.014, 2.6, 10), [sx - 0.07, 1.25, sc + z]), '#6f7376'); for (let i = 0; i < 8; i++) s.add('corridor', 'metal', xf(cyl(0.01, 0.01, 0.32, 8), [sx - 0.07, 0.2 + i * 0.29, sc], [Math.PI / 2, 0, 0]), '#7f8386');
  s.lights.push({ group: 2, region: 'room', kind: 'bulb', pos: [sm + 0.1, 2.3, sc], power: 0.12 });
  for (const z of [w.z0, w.z1]) s.add('corridor', 'walnut', xf(box(w.x1 - w.x0 + 0.06, w.h, 0.02, { bevel: 0.001, grain: 'y', seg: 0.1 }), [wm + 0.03, w.h / 2, z + (z === w.z0 ? -0.006 : 0.006)]), '#a89078', true);
  s.add('corridor', 'walnut', xf(box(w.x1 - w.x0 + 0.06, 0.02, wd, { bevel: 0.001, seg: 0.1 }), [wm + 0.03, w.h + 0.006, wc]), '#a89078');
  s.add('corridor', 'walnut', xf(box(w.x1 - w.x0 + 0.02, 0.06, wd, { bevel: 0.002, seg: 0.1 }), [wm + 0.03, 0.03, wc]), '#a89078');
  for (const [a, b, c2, d] of [[w.x0, w.z0 - 0.3, w.x1 + 0.1, w.z0], [w.x0, w.z1, w.x1 + 0.1, w.z1 + 0.3], [w.x1, w.z0 - 0.3, w.x1 + 1.1, sh.z0], [w.x1, sh.z1, w.x1 + 1.1, w.z1 + 0.3], [w.x1 + sh.d, w.z0, w.x1 + 1.1, w.z1]]) s.block(a, b, c2, d, true); // nobody gets behind the wardrobe
  s.block(w.x0 + 0.05, 4.18, w.x1, w.z1); s.block(sx - 0.25, w.z0, sx + 0.3, w.z1);
  s.add('corridor', 'walnut', xf(box(0.55, 0.02, wd, { bevel: 0.003, seg: 0.1 }), [wm + 0.03, 1.93, wc]), '#a89078');
  s.add('corridor', 'chrome', xf(cyl(0.012, 0.012, wd, 14), [wm, 1.8, wc], [Math.PI / 2, 0, 0]), C.steel);

  // ---- bathroom ----
  s.shell('bath', 'checker', [b.x0, 0, b.z0], [0, 0, b.z1 - b.z0], [b.x1 - b.x0, 0, 0]);
  s.shell('bath', 'plaster', [b.x0, b.h, b.z0], [b.x1 - b.x0, 0, 0], [0, 0, b.z1 - b.z0], '#cfcdc6');
  const split = 1.32, tile = '#dfe3dc', paint = '#48635c';
  const both = (x0: number, z0: number, x1: number, z1: number, holes: Hole[] = []) => {
    const clip = (y0: number, y1: number) => holes.map(q => ({ ...q, y0: Math.max(q.y0, y0), y1: Math.min(q.y1, y1) })).filter(q => q.y1 > q.y0);
    s.wall('bath', 'tile', x0, z0, x1, z1, 0, split, tile, clip(0, split));
    s.wall('bath', 'plaster', x0, z0, x1, z1, split, b.h, paint, clip(split, b.h));
  };
  both(b.x0, b.z1, b.x0, b.z0, [{ a: b.z1 - mi.z1, b: b.z1 - mi.z0, y0: mi.y0, y1: mi.y1 }]);
  both(b.x0, b.z0, b.x1, b.z0);
  both(b.x1, b.z0, b.x1, b.z1, [{ a: d.z0 - b.z0, b: d.z1 - b.z0, y0: 0, y1: d.h }]);
  both(b.x1, b.z1, b.x0, b.z1);
  casing(s, 'bath', against(b.x1, b.z0, b.x1, b.z1), d.z0 - b.z0, d.z1 - b.z0, d.h, '#77685a');
  const rail = (x0: number, z0: number, x1: number, z1: number, gaps: [number, number][] = []) => {
    const q = against(x0, z0, x1, z1); let at = 0;
    for (const g of [...gaps, [q.len, q.len] as [number, number]]) {
      if (g[0] - at > 0.02) {
        s.add('bath', 'gloss', q.at(box(g[0] - at, 0.03, 0.018, { bevel: 0.007 }), (g[0] + at) / 2, split, 0.009), '#161b1a');
        s.add('bath', 'gloss', q.at(box(g[0] - at, 0.11, 0.014, { bevel: 0.005 }), (g[0] + at) / 2, 0.055, 0.007), '#161b1a');
      }
      at = g[1];
    }
  };
  rail(b.x0, b.z1, b.x0, b.z0, [[b.z1 - mi.z1 - 0.05, b.z1 - mi.z0 + 0.05]]);
  rail(b.x0, b.z0, b.x1, b.z0); rail(b.x1, b.z1, b.x0, b.z1);
  rail(b.x1, b.z0, b.x1, b.z1, [[d.z0 - b.z0 - 0.09, d.z1 - b.z0 + 0.09]]);
  s.lights.push({ group: 2, region: 'room', kind: 'bulb', pos: [b.x0 + 0.12, 2.2, 3.65], power: 0.7 }, { group: 2, region: 'room', kind: 'bulb', pos: [b.x0 + 0.12, 2.2, 4.35], power: 0.7 });
  s.lights.push({ group: 2, region: 'room', kind: 'down', pos: [0.2, b.h - 0.03, 4.4], power: 1.6 });
  s.add('bath', 'metal', xf(lathe([[0.045, 0.0], [0.045, -0.006], [0.062, -0.008], [0.068, 0]], 28), [0.2, b.h, 4.4]), '#cfcac0');

  buildHall(s);
  void h;
}

/** The corridor outside. Every door is 614. */
function buildHall(s: Stage) {
  const { hall: h, exit: e } = L, WP = '#c98f6a', len = h.x1 - h.x0;
  s.shell('hall', 'hallCarpet', [h.x0, 0, h.z0], [0, 0, h.z1 - h.z0], [len, 0, 0]);
  s.shell('hall', 'plaster', [h.x0, h.h, h.z0], [len, 0, 0], [0, 0, h.z1 - h.z0], '#c9bfa8');
  s.wall('hall', 'wallpaper', h.x0, h.z0, h.x1, h.z0, 0, h.h, WP, [{ a: e.x0 - h.x0, b: e.x1 - h.x0, y0: 0, y1: e.h }]);
  s.block(h.x0, L.corr.z1, e.x0, h.z0, true); s.block(e.x1, L.corr.z1, h.x1, h.z0, true);
  s.wall('hall', 'wallpaper', h.x1, h.z1, h.x0, h.z1, 0, h.h, WP);
  s.wall('hall', 'wallpaper', h.x1, h.z0, h.x1, h.z1, 0, h.h, WP);
  s.wall('hall', 'wallpaper', h.x0, h.z1, h.x0, h.z0, 0, h.h, WP);
  const north = against(h.x0, h.z0, h.x1, h.z0), south = against(h.x1, h.z1, h.x0, h.z1);
  const w = e.x1 - e.x0, first = 2.2 - h.pitch * 3;
  for (const side of [north, south]) {
    const gaps: [number, number][] = [];
    for (let k = 0; k < 7; k++) {
      const x = first + k * h.pitch, along = side === north ? x - h.x0 : h.x1 - x;
      if (along < 1 || along > side.len - 1) continue;
      gaps.push([along - w / 2 - 0.09, along + w / 2 + 0.09]);
      casing(s, 'hall', side, along - w / 2, along + w / 2, e.h);
      const own = side === north && Math.abs(x - 2.2) < 0.01;
      if (!own) {
        const bits: Bit[] = [...doorLeaf(w, e.h, C.walnut), ...number614(0.085).map(([l, g, c]): Bit => [l, xf(g, [w / 2, 1.56, 0.03]), c]),
          ['brass', xf(cyl(0.009, 0.009, 0.01, 12), [w / 2, 1.46, 0.026], [Math.PI / 2, 0, 0]), C.brass],
          ...lever(0.045, side === north ? -1 : -1).map(([l, g, c]): Bit => [l, xf(g, [w - 0.07, 1.0, 0]), c])];
        for (const [l, g, c] of bits) s.add('hall', l, side.at(xf(g, [-w / 2, 0, 0]), along, 0, -0.012), c);
      }
    }
    gaps.sort((p, q) => p[0] - q[0]);
    let at = 0;
    for (const [p, q] of [...gaps, [side.len, side.len] as [number, number]]) {
      const l = p - at, mid = (p + at) / 2;
      if (l > 0.05) {
        s.add('hall', 'walnut', side.at(box(l, 0.8, 0.014, { bevel: 0.001, seg: 0.2, grain: 'y' }), mid, 0.5, 0.007), C.walnut);
        s.add('hall', 'walnut', side.at(box(l, 0.13, 0.026, { bevel: 0.006, seg: 0.3 }), mid, 0.065, 0.013), C.walnutDark);
        s.add('hall', 'walnut', side.at(box(l, 0.035, 0.05, { bevel: 0.008, seg: 0.3 }), mid, 0.91, 0.025), C.walnutDark);
      }
      if (l > 1.6) { // wall sconce between doors
        for (const [g, c, look] of [
          [xf(lathe([[0, 0], [0.05, 0], [0.055, 0.008], [0.03, 0.02], [0, 0.022]], 20), [0, 0, 0], [Math.PI / 2, 0, 0]), C.brass, 'brass'],
          [xf(cyl(0.007, 0.007, 0.09, 8), [0, 0.0, 0.05], [Math.PI / 2, 0, 0]), C.brass, 'brass'],
          [xf(lathe([[0, -0.03], [0.03, -0.028], [0.036, 0]], 18), [0, 0.0, 0.1]), C.brass, 'brass'],
        ] as const) s.add('hall', look, side.at(g, mid, 1.72, 0), c);
        const p3 = side.at(box(0.01, 0.01, 0.01), mid, 1.8, 0.13); p3.computeBoundingSphere();
        const ctr = p3.boundingSphere!.center, dist = Math.abs(ctr.x - 2.2);
        s.lights.push({ group: dist < 3 ? 0 : dist < 7 ? 1 : 2, region: 'hall', kind: 'shade', pos: ctr.toArray(), power: 0.8 });
      }
      at = q;
    }
    crown(s, 'hall', side === north ? h.x0 : h.x1, side === north ? h.z0 : h.z1, side === north ? h.x1 : h.x0, side === north ? h.z0 : h.z1, h.h, '#b9ad95');
  }
  // the ends of the hall
  for (const end of [against(h.x1, h.z0, h.x1, h.z1), against(h.x0, h.z1, h.x0, h.z0)]) {
    casing(s, 'hall', end, 1 - w / 2, 1 + w / 2, e.h);
    for (const [l, g, c] of [...doorLeaf(w, e.h), ...number614(0.085).map(([l2, g2, c2]): Bit => [l2, xf(g2, [w / 2, 1.56, 0.03]), c2]), ...lever(0.045, -1).map(([l2, g2, c2]): Bit => [l2, xf(g2, [w - 0.07, 1.0, 0]), c2])]) s.add('hall', l, end.at(xf(g, [-w / 2, 0, 0]), 1, 0, -0.012), c);
  }
}

export { place };
