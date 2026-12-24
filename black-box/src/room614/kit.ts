import * as THREE from 'three';
import { join, tint, xf, box, lathe, tube, cyl, type Geo } from '../engine/geo';
import type { Look, Materials, Region } from '../engine/materials';
import type { Stage, Zone } from '../engine/stage';

/** One coloured piece of an object. */
export type Bit = [Look, Geo, string?];

export const C = {
  walnut: '#c9b4a0', walnutDark: '#8d7a6b', brass: '#c79a55', steel: '#c9ccd0', black: '#17181a', ivory: '#e6dcc8',
  green: '#27443f', wine: '#5d1f22', cream: '#d9cdb4', bone: '#cfc7b6', cognac: '#8a5a38',
};

export function place(stage: Stage, zone: Zone, bits: Bit[], pos: number[], rotY = 0) {
  for (const [look, geo, color] of bits) stage.add(zone, look, xf(geo, pos, [0, rotY, 0]), color);
}

/** Builds a moving object. Its parts are merged per material and lit from the light probes. */
export function moving(mats: Materials, bits: Bit[], region: Region = 'room', mirrored = false): THREE.Group {
  const g = new THREE.Group(), looks = [...new Set(bits.map(b => b[0]))];
  for (const l of looks) {
    const geo = join(bits.filter(b => b[0] === l).map(b => (b[1].attributes.color ? b[1] : tint(b[1], b[2] ?? '#ffffff'))));
    g.add(new THREE.Mesh(geo, mats.get(l, 'probe', region, mirrored)));
  }
  return g;
}

/** Places things against a wall: along it, up it, and out from it. */
export function against(x0: number, z0: number, x1: number, z1: number) {
  const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, th = Math.atan2(-uz, ux);
  return { len, th, at: (g: Geo, along: number, y: number, out: number) => xf(g, [x0 + ux * along - uz * out, y, z0 + uz * along + ux * out], [0, th, 0]) };
}

/** Bar-pull handle, centred, sticking out along +z. */
export const pull = (w: number, color = C.brass): Bit[] => [
  ['brass', xf(cyl(0.005, 0.005, w, 10), [0, 0, 0.028], [0, 0, Math.PI / 2]), color],
  ...[-1, 1].map((s): Bit => ['brass', xf(cyl(0.0065, 0.0045, 0.026, 10), [s * w * 0.38, 0, 0.014], [Math.PI / 2, 0, 0]), color]),
];

/** Drawer: origin at the centre of its closed front face, opening towards +z. */
export function drawer(w: number, h: number, d: number, color = C.walnut): Bit[] {
  const t = 0.012, iw = w - 0.03, ih = h - 0.035;
  return [
    ['walnut', xf(box(w, h, 0.02, { bevel: 0.003 }), [0, 0, -0.01]), color],
    ['walnut', xf(box(iw, t, d, { bevel: 0.001 }), [0, -ih / 2, -0.02 - d / 2]), '#a08a70'],
    ...[-1, 1].map((s): Bit => ['walnut', xf(box(t, ih, d, { bevel: 0.001, grain: 'z' }), [s * (iw / 2 - t / 2), 0, -0.02 - d / 2]), '#a08a70']),
    ['walnut', xf(box(iw, ih, t, { bevel: 0.001 }), [0, 0, -0.02 - d + t / 2]), '#a08a70'],
    ...pull(Math.min(0.14, w * 0.4)).map(([l, g, c]): Bit => [l, xf(g, [0, h * 0.12, 0]), c]),
  ];
}

/** Open-fronted carcass, front at +z. Shelves are heights from the bottom. */
export function carcass(w: number, h: number, d: number, shelves: number[], color = C.walnut, t = 0.022): Bit[] {
  return [
    ['walnut', xf(box(w + 0.03, 0.026, d + 0.025), [0, h - 0.013, 0.004]), color],
    ['walnut', xf(box(w, t, d), [0, t / 2, 0]), color],
    ...[-1, 1].map((s): Bit => ['walnut', xf(box(t, h - 0.026, d, { grain: 'y' }), [s * (w / 2 - t / 2), (h - 0.026) / 2, 0]), color]),
    ['walnut', xf(box(w - 0.01, h - 0.03, 0.01), [0, h / 2, -d / 2 + 0.006]), C.walnutDark],
    ...shelves.map((y): Bit => ['walnut', xf(box(w - 2 * t, 0.014, d - 0.02), [0, y, 0]), color]),
  ];
}

/** Six-panel hotel door. Origin at the hinge edge bottom, extending along +x, thickness centred on z. */
export function doorLeaf(w: number, h: number, color = C.walnut, t = 0.045): Bit[] {
  const out: Bit[] = [['walnut', xf(box(w, h, t, { bevel: 0.003, grain: 'y', seg: 0.2 }), [w / 2, h / 2, 0]), color]];
  const pw = w - 0.24, rows = [[0.14, 0.78], [1.0, h - 0.13]];
  for (const s of [-1, 1]) for (const [y0, y1] of rows) {
    const cy = (y0 + y1) / 2, ph = y1 - y0, r = 0.022;
    for (const k of [-1, 1]) {
      out.push(['walnut', xf(box(pw, r, 0.016, { bevel: 0.006 }), [w / 2, cy + k * (ph / 2 - r / 2), s * (t / 2 + 0.003)]), C.walnutDark]);
      out.push(['walnut', xf(box(r, ph, 0.016, { bevel: 0.006, grain: 'y' }), [w / 2 + k * (pw / 2 - r / 2), cy, s * (t / 2 + 0.003)]), C.walnutDark]);
    }
    out.push(['walnut', xf(box(pw - 0.1, ph - 0.1, 0.012, { bevel: 0.005, grain: 'y' }), [w / 2, cy, s * (t / 2 + 0.002)]), color]);
  }
  for (const y of [0.25, h / 2, h - 0.25]) out.push(['brass', xf(cyl(0.008, 0.008, 0.1, 10), [-0.004, y, t / 2 + 0.002]), C.brass]);
  return out;
}

/** Lever handle on a backplate, both sides. Origin at the spindle, leaf thickness t. dir: way the lever points. */
export function lever(t: number, dir: number, color = C.brass): Bit[] {
  const out: Bit[] = [];
  for (const s of [-1, 1]) {
    out.push(['brass', xf(box(0.045, 0.2, 0.008, { bevel: 0.003 }), [0, -0.02, s * (t / 2 + 0.004)]), color]);
    out.push(['brass', xf(cyl(0.011, 0.011, 0.05, 12), [0, 0, s * (t / 2 + 0.03)], [Math.PI / 2, 0, 0]), color]);
    out.push(['brass', tube([[0, 0, s * (t / 2 + 0.05)], [dir * 0.03, 0.002, s * (t / 2 + 0.056)], [dir * 0.08, 0, s * (t / 2 + 0.055)], [dir * 0.125, -0.003, s * (t / 2 + 0.046)]], 0.0085, 14, 10), color]);
  }
  return out;
}

/** Solid brass room number, 7 cm tall, facing +z. */
export function number614(size = 0.075): Bit[] {
  const r = size * 0.075, k = size;
  const six = tube([[0.2, 0.42, 0], [0, 0.5, 0], [-0.2, 0.3, 0], [-0.26, 0, 0], [-0.24, -0.25, 0], [0, -0.48, 0], [0.24, -0.25, 0], [0.02, -0.02, 0], [-0.22, -0.2, 0]].map(p => p.map(q => q * k)), r, 40, 6);
  const one = tube([[-0.14, 0.32, 0], [0.02, 0.48, 0], [0.02, 0.47, 0], [0.02, -0.48, 0]].map(p => p.map(q => q * k)), r, 24, 6);
  const f1 = tube([[0.12, -0.48, 0], [0.12, 0.48, 0], [0.11, 0.48, 0], [-0.28, -0.16, 0], [-0.27, -0.17, 0], [0.3, -0.17, 0]].map(p => p.map(q => q * k)), r, 48, 6);
  return [['brass', xf(six, [-0.85 * k, 0, r]), C.brass], ['brass', xf(one, [0, 0, r]), C.brass], ['brass', xf(f1, [0.8 * k, 0, r]), C.brass]];
}

/** Table lamp body and shade. Origin at the base. The shade is returned separately because it glows. */
export function lamp(h = 0.46): { bits: Bit[]; shade: Geo } {
  const b = h * 0.52;
  return {
    bits: [
      ['brass', lathe([[0, 0], [0.068, 0], [0.068, 0], [0.07, 0.006], [0.064, 0.016], [0.022, 0.024], [0.012, 0.04]], 28), C.brass],
      ['gloss', lathe([[0.012, 0.035], [0.03, 0.06], [0.056, 0.1], [0.062, 0.14], [0.046, 0.19], [0.018, 0.225], [0.012, b]], 28), '#1d3b38'],
      ['brass', lathe([[0.013, b - 0.012], [0.016, b], [0.016, b + 0.02], [0.006, b + 0.026], [0.006, h - 0.06]], 14), C.brass],
    ],
    shade: lathe([[0.135, b + 0.015], [0.095, h], [0.093, h], [0.133, b + 0.015]], 36),
  };
}

/** Picture frame, facing +z, centred. Outer size w x h. */
export function frame(w: number, h: number, bar = 0.035, color = C.walnutDark, look: Look = 'walnut'): Bit[] {
  const out: Bit[] = [];
  for (const s of [-1, 1]) {
    out.push([look, xf(box(w, bar, 0.022, { bevel: 0.006 }), [0, s * (h / 2 - bar / 2), 0.011]), color]);
    out.push([look, xf(box(bar, h - 2 * bar + 0.002, 0.022, { bevel: 0.006, grain: 'y' }), [s * (w / 2 - bar / 2), 0, 0.011]), color]);
    out.push(['brass', xf(box(w - 2 * bar + 0.006, 0.004, 0.018, { bevel: 0.001 }), [0, s * (h / 2 - bar), 0.012]), C.brass]);
    out.push(['brass', xf(box(0.004, h - 2 * bar + 0.006, 0.018, { bevel: 0.001 }), [s * (w / 2 - bar), 0, 0.012]), C.brass]);
  }
  return out;
}
