import { box, cyl, lathe, pillow, sphere, surf, tube, xf } from '../engine/geo';
import type { Stage } from '../engine/stage';
import { L } from './layout';
import { C, carcass, lamp, place, type Bit } from './kit';

const PI = Math.PI;
const noise = (x: number, y: number) => Math.sin(x * 2.1 + y * 1.3) * 0.5 + Math.sin(x * 4.7 - y * 3.9 + 1.7) * 0.28 + Math.sin(x * 9.1 + y * 7.3 + 0.6) * 0.14;

export interface Glow { group: number; region: 'room' | 'hall'; geo: ReturnType<typeof box>; pos: number[]; kind: 'shade' | 'bulb' | 'panel' }

export function buildFurniture(s: Stage): Glow[] {
  const glows: Glow[] = [];
  bed(s); curtains(s); desk(s); lounge(s); console_(s); rack(s); bathroom(s); wardrobe(s);

  // Bedside tables. Fronts face the room (+x), so turn them a quarter.
  const st = L.stand;
  for (const z of [st.zClock, st.zPhone]) {
    place(s, 'main', carcass(st.w, st.h - 0.1, st.d, [0.2]), [st.x, 0.1, z], PI / 2);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.add('main', 'brass', xf(cyl(0.008, 0.013, 0.1, 12), [st.x + a * (st.d / 2 - 0.035), 0.05, z + b * (st.w / 2 - 0.035)]), C.brass);
    s.solid(-3, 0, z - st.w / 2, st.x + st.d / 2 - 0.02, st.h, z + st.w / 2);
    s.block(-3, z - st.w / 2, st.x + st.d / 2, z + st.w / 2);
    const l = lamp(0.48), p = [st.x - 0.08, st.h, z + (z < 0 ? -0.1 : 0.12)];
    place(s, 'main', l.bits, p);
    s.solid(p[0] - 0.07, p[1], p[2] - 0.07, p[0] + 0.07, p[1] + 0.48, p[2] + 0.07);
    glows.push({ group: 0, region: 'room', geo: l.shade, pos: p, kind: 'shade' });
    glows.push({ group: 0, region: 'room', geo: sphere(0.028, 14, 10), pos: [p[0], p[1] + 0.35, p[2]], kind: 'bulb' });
    s.lights.push({ group: 0, region: 'room', kind: 'shade', pos: [p[0], p[1] + 0.35, p[2]], power: 1.05 });
  }
  return glows.concat(deskLamp(s), bathGlow(s));
}

function bed(s: Stage) {
  const b = L.bed, len = b.x1 - b.x0, cx = (b.x0 + b.x1) / 2, w = b.w;
  s.add('main', 'weave', xf(box(len, 0.24, w - 0.04, { bevel: 0.02, seg: 0.12 }), [cx, 0.2, b.z]), '#7d6f5f');
  for (const x of [b.x0 + 0.1, b.x1 - 0.1]) for (const z of [-1, 1]) s.add('main', 'walnut', xf(cyl(0.02, 0.028, 0.08, 12), [x, 0.04, b.z + z * (w / 2 - 0.12)]), C.walnutDark);
  s.add('main', 'linen', xf(box(len - 0.02, 0.22, w - 0.03, { bevel: 0.05, seg: 0.12 }), [cx, 0.43, b.z]), '#d9d3c6');
  s.solid(b.x0, 0, b.z - w / 2, b.x1, b.top - 0.02, b.z + w / 2);
  s.block(b.x0, b.z - w / 2 - 0.02, b.x1 + 0.02, b.z + w / 2 + 0.02);

  // Draped cloth: arc length across the bed, folding down over both sides and the foot.
  const drape = (x0: number, x1: number, side: number, foot: number, top: number, wr: number, nu: number, nv: number, puff = 0, lift = 0) => {
    const R = 0.05, half = w / 2 + 0.012 + lift, fx = b.x1 + 0.014 + lift;
    const fold = (d: number): [number, number] => { // distance past the edge -> [out, down]
      if (d <= 0) return [d, 0];
      const a = Math.min(d / R, PI / 2);
      return [Math.sin(a) * R, (1 - Math.cos(a)) * R + Math.max(0, d - R * PI / 2)];
    };
    return surf(nu, nv, (u, v) => {
      const t = (u * 2 - 1) * (half + side), q = x0 + (x1 + foot - x0) * v;
      const [oz, dz] = fold(Math.abs(t) - half + R), [ox, dx] = fold(q - fx + R);
      const hang = Math.min(1, (dz + dx) * 6);
      const n = noise(q * 2.4, t * 2.2) * wr;
      const wave = Math.sin((dz > dx ? q : t) * 17 + noise(q, t) * 3) * 0.016 * hang;
      const y = top - Math.max(dz, dx) - Math.min(dz, dx) * 0.35 + (1 - hang) * (n + puff * Math.cos(t * 1.4) ** 2);
      return [fx - R + ox + (dx > 0 ? wave : 0), y, b.z + Math.sign(t) * (half - R + oz + (dz > 0 ? wave : 0))];
    }, [w + side * 2, x1 + foot - x0]);
  };
  s.add('main', 'linen', drape(b.x0 + 0.62, b.x1, 0.3, 0.3, 0.6, 0.02, 64, 46, 0.035), C.ivory);
  // sheet turned back over the duvet
  s.add('main', 'linen', drape(b.x0 + 0.54, b.x0 + 0.98, 0.27, 0, 0.618, 0.018, 60, 12, 0.036, 0.008), '#f0ebdf');
  // throw across the foot
  s.add('main', 'weave', drape(b.x1 - 0.62, b.x1 - 0.12, 0.26, 0, 0.614, 0.02, 60, 14, 0.036, 0.014), '#74403a');
  // pillows, one still dented
  const p = (x: number, y: number, z: number, rz: number, ry: number, c: string, sz = [0.44, 0.15, 0.7], look: 'linen' | 'weave' = 'linen') =>
    s.add('main', look, xf(pillow(sz[0], sz[1], sz[2], z * 7), [x, y, b.z + z], [0, ry, rz]), c);
  p(b.x0 + 0.27, 0.66, -0.46, 0.5, 0.03, '#efe9dc'); p(b.x0 + 0.27, 0.66, 0.46, 0.45, -0.05, '#efe9dc');
  p(b.x0 + 0.42, 0.7, -0.45, 0.85, 0.05, '#e6dfd0'); p(b.x0 + 0.44, 0.665, 0.5, 0.35, -0.16, '#e6dfd0');
  p(b.x0 + 0.6, 0.72, -0.05, 0.9, 0.1, '#3d5751', [0.36, 0.14, 0.42], 'weave');
  // channel-tufted headboard
  const hw = w + 0.36, ch = 13;
  s.add('main', 'walnut', xf(box(0.05, 1.32, hw + 0.06, { bevel: 0.01, seg: 0.12, grain: 'z' }), [-2.966, 0.66, b.z]), C.walnutDark);
  s.add('main', 'leather', surf(ch * 8, 10, (u, v) => {
    const c = Math.abs(Math.sin(u * ch * PI)), e = Math.min(1, Math.min(v, 1 - v) * 9);
    return [-2.94 + 0.045 * Math.pow(c, 0.55) * Math.pow(e, 0.5), 0.3 + v * 0.98, b.z + hw / 2 - u * hw];
  }, [hw, 1]), '#b98a63');
  s.solid(-3, 0, b.z - hw / 2, -2.9, 1.3, b.z + hw / 2);
}

function curtains(s: Stage) {
  const y0 = 0.015, y1 = 2.6, z = -2.36;
  s.add('main', 'brass', xf(cyl(0.014, 0.014, 4.7, 14), [0, 2.63, z], [0, 0, PI / 2]), C.brass);
  for (const x of [-2.36, 2.36]) s.add('main', 'brass', xf(lathe([[0, -0.03], [0.018, -0.028], [0.03, 0], [0.018, 0.028], [0, 0.03]], 16), [x, 2.63, z], [0, 0, PI / 2]), C.brass);
  for (const x of [-2.2, 0, 2.2]) s.add('main', 'brass', xf(box(0.018, 0.03, 0.16), [x, 2.63, z - 0.07]), C.brass);
  const drop = (a: number, b: number, folds: number, amp: number, color: string, look: 'linen' | 'weave') => {
    s.add('main', look, surf(folds * 10, 26, (u, v) => {
      const flare = 1 + 0.07 * v * v, m = (a + b) / 2, ph = (u = 1 - u) * folds * 2 * PI + Math.sin(u * 11) * 0.7;
      const w = amp * (0.75 + 0.25 * Math.sin(u * 7 + 1)) * (0.7 + 0.3 * v);
      return [m + (a + u * (b - a) - m) * flare + Math.sin(ph * 2) * 0.006, y1 - (y1 - y0) * v, z + Math.sin(ph) * w + Math.sin(v * 5 + u * 9) * 0.006];
    }, [(b - a) * 2.2, y1 - y0]), color);
    for (let i = 0; i < folds; i++) s.add('main', 'brass', xf(tube([[0.022, 0, 0], [0, 0.022, 0], [-0.022, 0, 0], [0, -0.022, 0]], 0.0025, 14, 5, true), [a + (i + 0.5) * (b - a) / folds, 2.617, z], [0, PI / 2, 0]), C.brass);
  };
  drop(-2.3, -1.42, 8, 0.055, '#80483f', 'weave');
  drop(1.42, 2.3, 8, 0.055, '#80483f', 'weave');
}

function desk(s: Stage) {
  const d = L.desk, cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2, len = d.z1 - d.z0, dep = d.x1 - d.x0;
  s.add('main', 'walnut', xf(box(dep + 0.02, 0.03, len + 0.02, { bevel: 0.006, grain: 'z', seg: 0.08 }), [cx, d.h - 0.015, cz]), C.walnut);
  s.add('main', 'leather', xf(box(0.4, 0.004, 0.8, { bevel: 0.001, seg: 0.08 }), [cx - 0.05, d.h + 0.001, cz + 0.02]), '#5a7a6d');
  // apron and turned legs on the far side; drawer pedestal nearest the bed-side aisle
  s.add('main', 'walnut', xf(box(0.02, 0.09, len - 0.1, { grain: 'z' }), [d.x1 - 0.04, d.h - 0.075, cz]), C.walnut);
  s.add('main', 'walnut', xf(box(0.02, 0.09, len - 0.54, { grain: 'z' }), [d.x0 + 0.04, d.h - 0.075, d.z0 + (len - 0.54) / 2 + 0.05]), C.walnut);
  s.add('main', 'walnut', xf(box(dep - 0.08, 0.09, 0.02), [cx, d.h - 0.075, d.z0 + 0.05]), C.walnut);
  for (const x of [d.x0 + 0.05, d.x1 - 0.05]) {
    s.add('main', 'walnut', xf(lathe([[0.012, 0], [0.018, 0.03], [0.014, 0.05], [0.024, 0.45], [0.026, 0.62], [0.018, 0.65], [0.026, 0.68], [0.026, 0.72]], 16), [x, 0, d.z0 + 0.05]), C.walnutDark);
  }
  place(s, 'main', carcass(0.42, 0.64, dep - 0.04, [0.32]), [cx, 0.09, d.z1 - 0.25], -PI / 2);
  s.add('main', 'walnut', xf(box(dep - 0.1, 0.09, 0.36), [cx, 0.045, d.z1 - 0.25]), C.walnutDark);
  s.solid(d.x0, d.h - 0.03, d.z0, d.x1, d.h, d.z1);
  s.solid(d.x0 + 0.03, 0, d.z1 - 0.46, d.x1, d.h - 0.03, d.z1 - 0.04);
  s.block(d.x0, d.z0, 3, d.z1);

  // chair, pushed back as if someone just stood up
  const ch: Bit[] = [];
  const legs = [[-0.21, 0.2], [0.21, 0.2], [-0.19, -0.2], [0.19, -0.2]];
  for (const [x, z] of legs) ch.push(['walnut', xf(box(0.034, 0.44, 0.034, { bevel: 0.006, grain: 'y' }), [x, 0.22, z], [z < 0 ? 0.08 : -0.04, 0, 0]), C.walnutDark]);
  for (const z of [0.19, -0.19]) ch.push(['walnut', xf(box(0.4, 0.05, 0.022), [0, 0.4, z]), C.walnutDark]);
  for (const x of [-0.2, 0.2]) ch.push(['walnut', xf(box(0.022, 0.05, 0.38, { grain: 'z' }), [x, 0.4, 0]), C.walnutDark]);
  ch.push(['leather', xf(pillow(0.48, 0.13, 0.46, 1), [0, 0.46, 0]), '#a5714a']);
  for (const x of [-0.2, 0.2]) ch.push(['walnut', xf(box(0.032, 0.52, 0.026, { bevel: 0.006, grain: 'y' }), [x, 0.68, -0.235], [-0.14, 0, 0]), C.walnutDark]);
  ch.push(['leather', xf(pillow(0.4, 0.08, 0.36, 2), [0, 0.74, -0.235], [PI / 2 - 0.14, 0, 0]), '#a5714a']);
  ch.push(['walnut', xf(box(0.44, 0.055, 0.03, { bevel: 0.008 }), [0, 0.945, -0.275], [-0.14, 0, 0]), C.walnutDark]);
  place(s, 'main', ch, [1.92, 0, -1.02], 1.2);
  s.block(1.72, -1.22, 2.12, -0.82);
  s.solid(1.7, 0, -1.24, 2.14, 0.5, -0.8);

  // waste basket
  s.add('main', 'leather', xf(lathe([[0, 0], [0.095, 0], [0.095, 0], [0.12, 0.28], [0.116, 0.28], [0.092, 0.01], [0, 0.01]], 26), [2.68, 0, -0.38]), '#6d4a33');
  s.solid(2.58, 0, -0.48, 2.78, 0.05, -0.28); s.block(2.56, -0.5, 3, -0.26);
}

function deskLamp(s: Stage): Glow[] {
  const p = [2.78, L.desk.h, -1.82];
  s.add('main', 'brass', xf(lathe([[0, 0], [0.085, 0], [0.085, 0], [0.088, 0.008], [0.07, 0.018], [0.012, 0.024], [0.008, 0.03]], 30), p), C.brass);
  s.add('main', 'brass', xf(tube([[0, 0.02, 0], [0.01, 0.18, 0], [0, 0.33, 0.01], [-0.05, 0.39, 0.03], [-0.1, 0.38, 0.05]], 0.0065, 26, 10), p), C.brass);
  s.add('main', 'gloss', xf(surf(28, 10, (u, v) => { // banker's shade: half barrel
    const a = PI * ((1 - v) * 0.92 + 0.04), l = (u - 0.5) * 0.27; return [Math.cos(a) * 0.075, Math.sin(a) * 0.06, l];
  }), [p[0] - 0.1, p[1] + 0.33, p[2] + 0.05], [0, 0.45, 0]), '#0f4a3a');
  s.solid(p[0] - 0.09, p[1], p[2] - 0.09, p[0] + 0.09, p[1] + 0.35, p[2] + 0.09);
  s.lights.push({ group: 1, region: 'room', kind: 'down', pos: [p[0] - 0.1, p[1] + 0.315, p[2] + 0.05], power: 0.4 });
  return [{ group: 1, region: 'room', geo: xf(cyl(0.012, 0.012, 0.2, 12), [0, 0, 0], [PI / 2, 0.45, 0]), pos: [p[0] - 0.1, p[1] + 0.345, p[2] + 0.05], kind: 'bulb' }];
}

function lounge(s: Stage) { // armchair and side table by the window
  const c: Bit[] = [], col = '#5b776e';
  c.push(['weave', xf(box(0.72, 0.2, 0.7, { bevel: 0.03, seg: 0.08 }), [0, 0.25, 0]), col]);
  c.push(['weave', xf(pillow(0.56, 0.2, 0.62, 3), [0, 0.42, 0.05]), col]);
  for (const x of [-1, 1]) {
    c.push(['weave', xf(box(0.16, 0.42, 0.74, { bevel: 0.055, seg: 0.07 }), [x * 0.36, 0.4, 0.02]), col]);
  }
  c.push(['weave', xf(surf(24, 14, (u, v) => { // curved back
    const a = (u - 0.5) * 1.5, y = v; return [Math.sin(a) * 0.52, 0.32 + y * 0.6 - 0.05 * (u - 0.5) ** 2 * 4, -0.42 + (1 - Math.cos(a)) * 0.3 + 0.1 * Math.sin(v * PI) - v * 0.1];
  }, [0.9, 0.6]), [0, 0, 0]), col]);
  c.push(['weave', xf(box(0.74, 0.62, 0.1, { bevel: 0.045, seg: 0.08 }), [0, 0.62, -0.37], [-0.14, 0, 0]), col]);
  for (const x of [-0.3, 0.3]) for (const z of [-0.28, 0.28]) c.push(['walnut', xf(cyl(0.012, 0.02, 0.16, 12), [x, 0.08, z], [z > 0 ? -0.12 : 0.12, 0, x > 0 ? 0.12 : -0.12]), C.walnutDark]);
  place(s, 'main', c, [-2.3, 0, -1.83], 0.72);
  s.block(-2.72, -2.3, -1.88, -1.4); s.solid(-2.66, 0, -2.25, -1.95, 0.5, -1.5);
  // round marble side table with a cold coffee
  s.add('main', 'marble', xf(lathe([[0, 0.5], [0.2, 0.5], [0.2, 0.5], [0.205, 0.51], [0.2, 0.52], [0.2, 0.52], [0, 0.52]], 36), [-1.5, 0, -1.98]), '#cfd2d6');
  s.add('main', 'brass', xf(cyl(0.014, 0.014, 0.49, 14), [-1.5, 0.25, -1.98]), C.brass);
  s.add('main', 'brass', xf(lathe([[0, 0], [0.14, 0], [0.14, 0.008], [0.02, 0.02]], 30), [-1.5, 0, -1.98]), C.brass);
  s.solid(-1.66, 0.49, -2.14, -1.34, 0.52, -1.82); s.block(-1.64, -2.12, -1.36, -1.84);
}

function console_(s: Stage) {
  const c = L.console, cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, len = c.z1 - c.z0;
  place(s, 'main', carcass(len, c.h - 0.07, c.x1 - c.x0, []), [cx, 0.07, cz], -PI / 2);
  for (const z of [-len / 6, len / 6]) s.add('main', 'walnut', xf(box(c.x1 - c.x0 - 0.02, c.h - 0.13, 0.02, { grain: 'y' }), [cx, 0.07 + (c.h - 0.1) / 2, cz + z]), C.walnut);
  s.add('main', 'walnut', xf(box(c.x1 - c.x0 - 0.06, 0.07, len - 0.08, { grain: 'z' }), [cx + 0.02, 0.035, cz]), C.walnutDark);
  s.solid(c.x0 + 0.02, 0, c.z0, 3, c.h, c.z1); s.block(c.x0, c.z0, 3, c.z1);
  // television body, wall bracket
  s.add('main', 'plastic', xf(box(0.035, 0.76, 1.3, { bevel: 0.006 }), [2.93, 1.35, cz]), '#0c0d0e');
  s.add('main', 'metal', xf(box(0.05, 0.3, 0.4), [2.975, 1.35, cz]), '#222');
  s.solid(2.9, 0.97, cz - 0.65, 3, 1.73, cz + 0.65);
  // tray, kettle and glasses
  s.add('main', 'gloss', xf(box(0.3, 0.012, 0.42, { bevel: 0.005 }), [cx + 0.02, c.h + 0.006, 1.42]), '#1b1412');
  s.add('main', 'chrome', xf(lathe([[0, 0], [0.075, 0], [0.078, 0.01], [0.074, 0.1], [0.055, 0.17], [0.05, 0.175], [0.03, 0.185], [0.012, 0.19], [0.014, 0.205], [0, 0.21]], 30), [cx + 0.04, c.h + 0.012, 1.52]), C.steel);
  s.add('main', 'plastic', xf(tube([[0, 0.17, 0.05], [0, 0.17, 0.11], [0, 0.1, 0.125], [0, 0.04, 0.085]], 0.009, 18, 8), [cx + 0.04, c.h + 0.012, 1.52]), '#111');
  s.solid(cx - 0.05, c.h, 1.43, cx + 0.13, c.h + 0.22, 1.65);
}

function rack(s: Stage) {
  const r = L.rack, w = 0.8, d = 0.46;
  for (const x of [-w / 2, w / 2]) for (const k of [-1, 1]) s.add('main', 'walnut', xf(box(0.024, 0.66, 0.036, { grain: 'y' }), [r.x + x, r.h / 2 - 0.015, r.z], [k * 0.72, 0, 0]), C.walnutDark);
  for (const z of [-1, 1]) s.add('main', 'walnut', xf(box(w + 0.05, 0.03, 0.036), [r.x, r.h - 0.025, r.z + z * d / 2]), C.walnutDark);
  for (let i = 0; i < 5; i++) s.add('main', 'leather', xf(box(0.055, 0.006, d + 0.03, { grain: 'z', bevel: 0.001 }), [r.x - w / 2 + 0.1 + i * (w - 0.2) / 4, r.h - 0.008, r.z]), '#7a5233');
  s.solid(r.x - w / 2, r.h - 0.03, r.z - d / 2, r.x + w / 2, r.h - 0.005, r.z + d / 2);
  s.block(r.x - w / 2, r.z - d / 2, r.x + w / 2, 2.5);
}

function wardrobe(s: Stage) {
  const w = L.ward, x = 3.33;
  // hangers with a robe and one coat that is not yours
  const hanger = (z: number, tilt: number) => {
    s.add('corridor', 'walnut', xf(tube([[-0.21, -0.12, 0], [-0.12, -0.06, 0], [0, -0.015, 0], [0.12, -0.06, 0], [0.21, -0.12, 0]], 0.009, 20, 8), [x, 1.72, z], [0, tilt, 0]), '#b08d66');
    s.add('corridor', 'chrome', xf(tube([[0, -0.01, 0], [0, 0.05, 0], [0.018, 0.075, 0], [0.005, 0.098, 0], [-0.016, 0.085, 0]], 0.0022, 20, 6), [x, 1.722, z], [0, tilt, 0]), C.steel);
  };
  const garment = (z: number, len: number, color: string, tilt: number, look: 'linen' | 'weave') => {
    s.add('corridor', look, xf(surf(46, 20, (u, v) => { // closed tube of cloth hung from shoulders
      const a = u * 2 * PI, half = 0.23 + 0.03 * v, thick = 0.055 + 0.02 * v + 0.012 * Math.sin(a * 7 + v * 2) * v, sh = v < 0.08 ? 0.35 + 8 * v : 1;
      const px = Math.cos(a) * half * sh, slope = -0.1 * Math.pow(Math.abs(Math.cos(a) * sh), 1.4);
      return [px, slope * (1 - v) - len * v, Math.sin(a) * thick * (0.5 + 0.5 * sh)];
    }, [1, len]), [x, 1.71, z], [0, tilt, 0]), color);
  };
  hanger(3.45, 0.1); garment(3.45, 1.1, '#e4dfd2', 0.1, 'linen');
  hanger(3.62, -0.08); garment(3.62, 1.05, '#35302f', -0.08, 'weave');
  hanger(3.8, 0.24); hanger(3.98, -0.2);
  // cabinet that carries the safe
  const cz = L.safe.z;
  s.add('corridor', 'walnut', xf(box(0.54, 0.7, 0.62, { bevel: 0.004, grain: 'y', seg: 0.1 }), [3.35, 0.4, cz]), C.walnut, true);
  s.add('corridor', 'walnut', xf(box(0.56, 0.025, 0.66, { bevel: 0.006, seg: 0.1 }), [3.34, 0.765, cz]), C.walnutDark, true);
  // folded blanket on the top shelf, slippers below
  s.add('corridor', 'weave', xf(pillow(0.4, 0.16, 0.6, 4), [3.34, 2.02, 3.75]), '#7c7062');
  for (const z of [3.5, 3.62]) {
    s.add('corridor', 'linen', xf(pillow(0.26, 0.025, 0.1, 5), [3.3, 0.075, z]), '#dcd6c8');
    s.add('corridor', 'linen', xf(surf(12, 8, (u, v) => { const a = PI * (1 - u); return [0.02 - v * 0.1, 0.012 + Math.sin(a) * 0.05 * (1 - v * 0.4), -Math.cos(a) * 0.048]; }), [3.24, 0.075, z]), '#dcd6c8');
  }
  void w;
}

function bathroom(s: Stage) {
  const b = L.bath, mi = L.mirror, vz = (mi.z0 + mi.z1) / 2, vx = b.x0 + 0.27, top = 0.86;
  // vanity
  place(s, 'bath', carcass(1.46, 0.49, 0.5, [0.25]), [vx - 0.01, 0.22, vz], PI / 2);
  for (const z of [-0.365, 0.365]) {
    s.add('bath', 'walnut', xf(box(0.02, 0.54, 0.7, { bevel: 0.004, grain: 'y' }), [vx + 0.25, 0.51, vz + z]), C.walnut);
    s.add('bath', 'brass', xf(cyl(0.006, 0.006, 0.14, 10), [vx + 0.285, 0.6, vz + z * 0.2]), C.brass);
  }
  s.add('bath', 'walnut', xf(box(0.4, 0.22, 1.36), [vx - 0.03, 0.11, vz]), C.walnutDark);
  // marble top with a real opening for the basin
  const cx = vx + 0.03, r = 0.19, tw = 0.29, tl = 0.76, seg = 48;
  s.add('bath', 'marble', surf(seg, 6, (u, v) => {
    const a = u * 2 * PI, k = Math.max(Math.abs(Math.cos(a)) / tw, Math.abs(Math.sin(a)) / tl), R = 1 / k, q = r + (R - r) * v;
    return [cx - 0.03 + Math.cos(a) * q + (1 - v) * 0.03, top, vz + Math.sin(a) * q];
  }, [1.2, 0.6]), '#e3e4e6');
  for (const [w, d, x, z] of [[0.02, 1.52, cx - 0.03 + tw, vz], [0.58, 0.02, cx - 0.03, vz - tl], [0.58, 0.02, cx - 0.03, vz + tl]]) s.add('bath', 'marble', xf(box(w, 0.04, d, { bevel: 0.004 }), [x, top - 0.02, z]), '#e3e4e6');
  s.add('bath', 'marble', xf(box(0.02, 0.12, 1.52, { bevel: 0.004, seg: 0.1 }), [b.x0 + 0.012, top + 0.06, vz]), '#e3e4e6');
  s.add('bath', 'gloss', xf(lathe([[0.192, 0], [0.175, -0.045], [0.13, -0.1], [0.05, -0.128], [0.012, -0.13]], 40), [cx, top, vz]), '#eceae4');
  s.add('bath', 'chrome', xf(lathe([[0, 0.003], [0.018, 0.002], [0.022, -0.002]], 20), [cx, top - 0.127, vz]), C.steel);
  s.solid(b.x0, 0, vz - 0.76, vx + 0.29, top - 0.14, vz + 0.76);
  for (const z of [-1, 1]) s.solid(b.x0, top - 0.14, vz + (z < 0 ? -0.76 : 0.2), vx + 0.29, top, vz + (z < 0 ? -0.2 : 0.76));
  s.block(b.x0, vz - 0.77, vx + 0.3, vz + 0.77);
  // tap
  s.add('bath', 'brass', xf(tube([[0, 0, 0], [0, 0.17, 0], [0.03, 0.225, 0], [0.09, 0.23, 0], [0.125, 0.2, 0], [0.128, 0.165, 0]], 0.0115, 40, 12), [b.x0 + 0.1, top, vz]), C.brass);
  s.add('bath', 'brass', xf(lathe([[0.026, 0], [0.026, 0.006], [0.014, 0.014]], 20), [b.x0 + 0.1, top, vz]), C.brass);
  // mirror frame around the opening (the reflection is a second room built behind it)
  const my = (mi.y0 + mi.y1) / 2, mw = mi.z1 - mi.z0, mh = mi.y1 - mi.y0;
  for (const k of [-1, 1]) {
    s.add('bath', 'brass', xf(box(0.035, 0.03, mw + 0.06, { bevel: 0.008, seg: 0.1 }), [b.x0 + 0.012, my + k * (mh / 2 + 0.012), vz]), C.brass);
    s.add('bath', 'brass', xf(box(0.035, mh + 0.05, 0.03, { bevel: 0.008, seg: 0.1 }), [b.x0 + 0.012, my, vz + k * (mw / 2 + 0.012)]), C.brass);
  }
  s.solid(b.x0 - 0.1, mi.y0, mi.z0, b.x0 - 0.005, mi.y1, mi.z1);
  // vanity light bar
  s.add('bath', 'brass', xf(box(0.03, 0.05, 0.95, { bevel: 0.008 }), [b.x0 + 0.016, 2.2, vz]), C.brass);
  for (const z of [3.65, 4.0, 4.35]) s.add('bath', 'brass', xf(cyl(0.02, 0.028, 0.05, 16), [b.x0 + 0.055, 2.2, z], [0, 0, -PI / 2]), C.brass);
  // soap dish, tumbler, folded towels
  s.add('bath', 'gloss', xf(lathe([[0, 0.004], [0.045, 0.004], [0.06, 0.018], [0.056, 0.018], [0.042, 0.009], [0, 0.009]], 26), [-1.0, top, vz + 0.4]), '#24302d');
  s.add('bath', 'matte', xf(pillow(0.06, 0.024, 0.045, 1), [-1.0, top + 0.02, vz + 0.4]), '#e9dfc6');
  for (let i = 0; i < 3; i++) s.add('bath', 'linen', xf(pillow(0.26, 0.075, 0.36, i), [-0.98, top + 0.035 + i * 0.055, vz - 0.52]), i === 1 ? '#d5d0c3' : '#e8e4d9');

  // toilet
  const t = [0.1, 0, b.z0], por = '#e9e7e0';
  s.add('bath', 'gloss', xf(box(0.4, 0.36, 0.17, { bevel: 0.03, seg: 0.1 }), [t[0], 0.58, t[2] + 0.095]), por);
  s.add('bath', 'gloss', xf(box(0.42, 0.035, 0.19, { bevel: 0.012 }), [t[0], 0.775, t[2] + 0.095]), por);
  s.add('bath', 'chrome', xf(cyl(0.02, 0.02, 0.01, 18), [t[0], 0.797, t[2] + 0.095]), C.steel);
  s.add('bath', 'gloss', xf(lathe([[0.12, 0], [0.115, 0.05], [0.1, 0.16], [0.13, 0.27], [0.185, 0.36], [0.19, 0.39], [0.18, 0.4], [0.13, 0.39]], 36), [t[0], 0, t[2] + 0.43], [0, 0, 0], [1, 1, 1.28]), por);
  s.add('bath', 'gloss', xf(lathe([[0, 0.4], [0.19, 0.4], [0.198, 0.41], [0.19, 0.425], [0, 0.43]], 36), [t[0], 0, t[2] + 0.42], [0, 0, 0], [1, 1, 1.22]), '#efede7');
  s.solid(t[0] - 0.21, 0, t[2], t[0] + 0.21, 0.42, t[2] + 0.68); s.solid(t[0] - 0.21, 0.42, t[2], t[0] + 0.21, 0.8, t[2] + 0.19);
  s.block(t[0] - 0.22, t[2], t[0] + 0.22, t[2] + 0.68);
  s.add('bath', 'chrome', xf(tube([[0, 0, 0], [0, 0, 0.06], [0.13, 0, 0.065]], 0.006, 14, 8), [t[0] + 0.27, 0.72, t[2]]), C.steel);
  s.add('bath', 'paper', xf(cyl(0.052, 0.052, 0.1, 26), [t[0] + 0.34, 0.72, t[2] + 0.065], [0, 0, PI / 2]), '#f2efe8');

  // bathtub
  const x0 = b.x0, x1 = 0.55, z0 = 4.98, z1 = b.z1, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  s.add('bath', 'tile', xf(box(x1 - x0, 0.52, 0.03, { bevel: 0.002, seg: 0.1 }), [mx, 0.26, z0 + 0.015]), '#dfe3dc');
  s.add('bath', 'tile', xf(box(0.03, 0.52, z1 - z0, { bevel: 0.002, seg: 0.1 }), [x1 - 0.015, 0.26, mz]), '#dfe3dc');
  s.add('bath', 'gloss', surf(56, 14, (u, v) => { // rim to basin in one skin
    const a = -u * 2 * PI, c = Math.cos(a), q = Math.sin(a), sq = (e: number, w: number, h: number) => { const k = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(q), e), -1 / e); return [c * k * w, q * k * h]; };
    if (v < 0.2) { const o = sq(60, hx, hz), i = sq(5, hx - 0.07, hz - 0.07), t2 = v / 0.2; return [mx + o[0] + (i[0] - o[0]) * t2, 0.55 + 0.004 * Math.sin(t2 * PI), mz + o[1] + (i[1] - o[1]) * t2]; }
    const t2 = (v - 0.2) / 0.8, sh = Math.pow(t2, 2.2), i = sq(5 - 2 * t2, (hx - 0.07) * (1 - 0.22 * sh) * (t2 > 0.9 ? 1 - (t2 - 0.9) * 9.9 : 1), (hz - 0.07) * (1 - 0.3 * sh) * (t2 > 0.9 ? 1 - (t2 - 0.9) * 9.9 : 1));
    return [mx + i[0], 0.55 - 0.42 * Math.sin(Math.min(1, t2 / 0.9) * PI / 2), mz + i[1]];
  }), por);
  s.add('bath', 'gloss', xf(box(x1 - x0, 0.03, 0.03, { bevel: 0.01 }), [mx, 0.535, z0 + 0.012]), por);
  s.solid(x0, 0, z0, x1, 0.12, z1); s.solid(x0, 0.12, z0, x1, 0.55, z0 + 0.06); s.solid(x1 - 0.06, 0.12, z0, x1, 0.55, z1);
  s.block(x0, z0, x1, z1);
  s.add('bath', 'brass', xf(tube([[0, 0, 0], [0, 0, -0.08], [0, -0.03, -0.12]], 0.014, 20, 12), [-0.9, 0.72, z1]), C.brass);
  for (const k of [-0.09, 0.09]) s.add('bath', 'brass', xf(lathe([[0, 0.05], [0.026, 0.045], [0.022, 0.02], [0.03, 0]], 16), [-0.9 + k, 0.74, z1], [-PI / 2, 0, 0]), C.brass);
  // shower rail, curtain pushed to one end, shower head
  s.add('bath', 'chrome', xf(cyl(0.011, 0.011, x1 - x0, 12), [mx, 2.05, z0 + 0.03], [0, 0, PI / 2]), C.steel);
  s.add('bath', 'linen', surf(80, 18, (u, v) => { const ph = u * 9 * 2 * PI; return [x0 + 0.06 + u * 0.42, 2.03 - 1.45 * v, z0 + 0.03 + Math.sin(ph) * (0.03 + 0.01 * v)]; }, [1.4, 1.45]), '#cfd3cb');
  s.add('bath', 'chrome', xf(tube([[0, 0, 0], [0, 0.05, -0.1], [0, 0.01, -0.2]], 0.009, 18, 10), [-0.9, 2.05, z1]), C.steel);
  s.add('bath', 'chrome', xf(lathe([[0, 0], [0.07, 0], [0.07, 0.008], [0.02, 0.03], [0.01, 0.05]], 28), [-0.9, 2.01, z1 - 0.2]), C.steel);
  // towel ring by the door, bath mat
  s.add('bath', 'weave', xf(box(0.75, 0.018, 0.5, { bevel: 0.008, seg: 0.08 }), [-0.15, 0.009, 4.66]), '#d8d4c8');
}

function bathGlow(s: Stage): Glow[] {
  void s;
  return [3.65, 4.0, 4.35].map((z): Glow => ({ group: 2, region: 'room', geo: sphere(0.05, 20, 14), pos: [L.bath.x0 + 0.12, 2.2, z], kind: 'bulb' }));
}
