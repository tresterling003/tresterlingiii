import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { box, xf } from '../engine/geo';
import type { Bit } from '../room614/kit';

const PI = Math.PI;
/** The body of an arcade cabinet, facing +z, feet at the origin. c: the colour of its sides. Screen, sign and buttons are added by whoever needs them. */
export function cabinet(c: string, deck = '#1e1a2c'): Bit[] {
  const B: Bit[] = [];
    for (const k of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(-0.4, 0); sh.lineTo(0.38, 0); sh.lineTo(0.42, 0.86); sh.lineTo(0.42, 0.96); sh.lineTo(0.14, 1.06); sh.lineTo(0.04, 1.62); sh.lineTo(0.2, 1.72); sh.lineTo(0.2, 1.98); sh.lineTo(-0.4, 1.98); sh.closePath(); const e = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: false }), g = new TessellateModifier(0.16, 7).modify(e); const q = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) q.setAttribute(n, g.getAttribute(n)); const ix = Array.from({ length: q.attributes.position.count }, (_, j) => j); q.setIndex(ix); B.push(['gloss', xf(q, [k * 0.37 - 0.0175, 0, 0], [0, -PI / 2, 0]), c]); }
    B.push(['paint', xf(box(0.7, 0.86, 0.04, { seg: 0.15 }), [0, 0.43, 0.36]), '#14121c'], ['paint', xf(box(0.7, 0.05, 0.3), [0, 0.985, 0.27], [0.36, 0, 0]), deck], ['paint', xf(box(0.7, 0.62, 0.03), [0, 1.33, 0.045], [-0.176, 0, 0]), '#0a0a10'], ['paint', xf(box(0.7, 0.05, 0.62), [0, 1.965, -0.1]), '#14121c'], ['paint', xf(box(0.7, 1.95, 0.03), [0, 0.98, -0.385]), '#14121c'], ['metal', xf(box(0.24, 0.26, 0.02, { bevel: 0.006 }), [0, 0.4, 0.385]), '#8a909a'], ...[-1, 1].map((k): Bit => ['matte', xf(box(0.012, 0.05, 0.01), [k * 0.05, 0.44, 0.394]), '#050505']));
  return B;
}
