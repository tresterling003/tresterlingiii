import * as THREE from 'three';
import { box, cyl, lathe, sphere, tube, xf, type Geo } from '../engine/geo';
import type { Look } from '../engine/materials';
import type { Stage, Zone } from '../engine/stage';
import { type G, sheet } from '../room614/docs';
import type { Bit } from '../room614/kit';
import { canvas, texture } from '../room614/textures';
import type { Place } from './place';

const PI = Math.PI;
/** An opening in a wall, in world coordinates along that wall. */
export interface Gap { from: number; to: number; y0: number; y1: number }
export type Side = 'n' | 's' | 'e' | 'w';
export interface BoxRoom { x0: number; x1: number; z0: number; z1: number; h: number; zone?: Zone; floor?: [Look, string]; ceiling?: [Look, string]; wall: [Look, string]; walls?: Partial<Record<Side, [Look, string] | null>>; gaps?: Partial<Record<Side, Gap[]>> }
/** A plain rectangular room seen from inside. n is -z, s is +z, e is +x, w is -x. */
export function room(s: Stage, r: BoxRoom) {
  const z = r.zone ?? 'main', { x0, x1, z0, z1, h } = r;
  if (r.floor) s.shell(z, r.floor[0], [x0, 0, z0], [0, 0, z1 - z0], [x1 - x0, 0, 0], r.floor[1]);
  if (r.ceiling) s.shell(z, r.ceiling[0], [x0, h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], r.ceiling[1]);
  const go = (k: Side, a: [number, number], b: [number, number], along: (g: Gap) => [number, number]) => {
    const w = r.walls?.[k] === undefined ? r.wall : r.walls[k]; if (!w) return;
    s.wall(z, w[0], a[0], a[1], b[0], b[1], 0, h, w[1], (r.gaps?.[k] ?? []).map(g => { const [p, q] = along(g); return { a: Math.min(p, q), b: Math.max(p, q), y0: g.y0, y1: g.y1 }; }));
  };
  go('n', [x0, z0], [x1, z0], g => [g.from - x0, g.to - x0]); go('s', [x1, z1], [x0, z1], g => [x1 - g.from, x1 - g.to]);
  go('w', [x0, z1], [x0, z0], g => [z1 - g.from, z1 - g.to]); go('e', [x1, z0], [x1, z1], g => [g.from - z0, g.to - z0]);
}
/** Collision for something open at the top, so things inside can be seen and reached from above. */
export function openBox(s: Stage, x: number, z: number, w: number, h: number, d: number, y = 0, t = 0.02, walk = true) {
  for (const k of [-1, 1]) { s.solid(x + k * (w / 2) - t / 2, y, z - d / 2, x + k * (w / 2) + t / 2, y + h, z + d / 2); s.solid(x - w / 2, y, z + k * (d / 2) - t / 2, x + w / 2, y + h, z + k * (d / 2) + t / 2); }
  s.solid(x - w / 2, y, z - d / 2, x + w / 2, y + 0.02, z + d / 2); if (walk) s.block(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
}
/** Fixed bits, placed. solid adds one collision box around everything and keeps people out of it. */
export function fix(s: Stage, bits: Bit[], pos: number[], rotY = 0, solid = false, zone: Zone = 'main') {
  const b = new THREE.Box3(); for (const [look, geo, color] of bits) { const g = xf(geo, pos, [0, rotY, 0]); s.add(zone, look, g, color); g.computeBoundingBox(); b.union(g.boundingBox!); }
  if (solid) { s.solids.push({ min: b.min.toArray(), max: b.max.toArray() }); if (b.min.y < 1.2) s.block(b.min.x, b.min.z, b.max.x, b.max.z); } return b;
}
/** A scanned model as fixed scenery that people cannot walk through. */
export function stand(s: Stage, src: THREE.Object3D, pos: number[], rotY = 0, scale: number | number[] = 1, o: { solid?: boolean; walk?: boolean; color?: string; zone?: Zone } = {}) {
  const b = s.model(o.zone ?? 'main', src, pos, rotY, scale, o.solid ?? true, o.color); if (o.walk ?? pos[1] < 0.5) s.block(b.min.x, b.min.z, b.max.x, b.max.z); return b;
}
/** A flat drawing. */
export function draw(w: number, h: number, f: (g: G, w: number, h: number) => void, bg?: string) { const [c, g] = canvas(w, h); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } f(g, w, h); return texture(c); }
export function drawPaper(w: number, h: number, f: (g: G, w: number, h: number) => void, color = '#e8dcbc', seed = 'x') { const [c, g] = sheet(w, h, color, seed); f(g, w, h); return texture(c); }
/** Text centred on a line, shrunk to fit. */
export function center(g: G, t: string, x: number, y: number, size: number, font: string, color: string, max = 9999, bold = '') { g.fillStyle = color; g.textAlign = 'center'; g.font = `${bold} ${size}px ${font}`; const w = g.measureText(t).width; if (w > max) g.font = `${bold} ${size * max / w}px ${font}`; g.fillText(t, x, y); }
export function lines(g: G, t: string, x: number, y: number, w: number, size: number, font: string, color: string, lh = 1.35, align: CanvasTextAlign = 'left') { g.fillStyle = color; g.textAlign = align; g.font = `${size}px ${font}`; for (const para of t.split('\n')) { let l = ''; for (const k of para.split(' ')) { if (l && g.measureText(l + ' ' + k).width > w) { g.fillText(l, x, y); y += size * lh; l = k; } else l = l ? l + ' ' + k : k; } g.fillText(l, x, y); y += size * lh; } return y; }
/** A picture that changes while the room is running: a screen, a dial, a counter. */
export class Face {
  readonly tex: THREE.CanvasTexture; readonly g: G; readonly w: number; readonly h: number;
  constructor(w: number, h: number, first?: (g: G, w: number, h: number) => void) { const [c, g] = canvas(w, h); this.g = g; this.w = w; this.h = h; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; if (first) this.draw(first); }
  draw(f: (g: G, w: number, h: number) => void) { f(this.g, this.w, this.h); this.tex.needsUpdate = true; }
}
/** Sky or city seen from inside: a big ball painted from the horizon up. */
export function sky(p: Place, stops: [number, string][], r = 42) {
  const t = draw(8, 512, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); for (const [a, c] of stops) q.addColorStop(a, c); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, depthWrite: false, fog: false })); m.renderOrder = -10; p.scene.add(m); return m;
}
export function woodBarrel(r: number, h: number, color = '#c79a6a'): Bit[] { const b = (y: number) => r * (0.84 + 0.16 * Math.sin(y / h * PI)); const pts: [number, number][] = [[0, h - 0.03], [b(h) - 0.02, h - 0.03], [b(h) - 0.02, h], [b(h), h]]; for (let i = 10; i >= 0; i--) pts.push([b(h * i / 10), h * i / 10]); return [['planks', lathe(pts.reverse(), 26), color], ...[0.08, 0.3, 0.7, 0.92].map((k): Bit => ['rust', xf(cyl(b(h * k) + 0.004, b(h * k) + 0.004, 0.035, 26), [0, h * k, 0]), '#6d665f'])]; }
/** An iron bar between two points. */
export const bar = (a: number[], b: number[], r = 0.012, color = '#6a6866', look: Look = 'metal'): Bit => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), g = cyl(r, r, l, 10); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, 1, 1))); return [look, g, color]; };
export interface Look2 { coat: string; skin?: string; hat?: 'cowboy' | 'cap' | 'nurse' | 'none'; hatColor?: string; legs?: string; skirt?: boolean; badge?: boolean; h?: number; arms?: 'down' | 'folded' | 'reach' | 'none' }
/** A simple standing person, facing +z, feet at the origin. */
export function person(o: Look2): Bit[] {
  const c = o.coat, sk = o.skin ?? '#c08d6b', out: Bit[] = [], L = o.legs ?? '#33302e';
  if (o.skirt) out.push(['linen', lathe([[0.2, 0.3], [0.215, 0.36], [0.17, 0.7], [0.125, 0.98], [0.16, 1.25], [0.165, 1.38], [0.07, 1.47], [0, 1.49]], 28), c], ...[-1, 1].map((s): Bit => ['paint', xf(cyl(0.035, 0.028, 0.3, 12), [s * 0.08, 0.17, 0]), '#b9b2a4']), ...[-1, 1].map((s): Bit => ['leather', xf(box(0.08, 0.06, 0.2, { bevel: 0.02 }), [s * 0.08, 0.03, 0.03]), '#e6e2d8']));
  else out.push(...[-1, 1].map((s): Bit => ['weave', xf(cyl(0.075, 0.06, 0.8, 14), [s * 0.1, 0.45, 0]), L]), ...[-1, 1].map((s): Bit => ['leather', xf(box(0.1, 0.1, 0.27, { bevel: 0.03 }), [s * 0.1, 0.05, 0.04]), '#4a3426']), ['weave', xf(lathe([[0.2, 0.55], [0.205, 0.6], [0.17, 0.95], [0.2, 1.3], [0.19, 1.42], [0.08, 1.5], [0, 1.52]], 24), [0, 0, 0], [0, 0, 0], [1, 1, 0.68]), c]);
  const y = 1.4, arm = (s: number, p: number[][]): Bit => [o.skirt ? 'linen' : 'weave', tube(p.map(q => [q[0] * s, q[1], q[2]]), 0.048, 16, 10), c], hand = (x: number, yy: number, z: number): Bit => ['paint', xf(sphere(0.045, 12, 10), [x, yy, z], [0, 0, 0], [0.8, 1.2, 0.8]), sk];
  if (o.arms === 'folded') out.push(arm(1, [[0.17, y, 0], [0.25, 1.15, 0.05], [0.1, 1.12, 0.17], [-0.08, 1.14, 0.17]]), arm(-1, [[0.17, y, 0], [0.25, 1.17, 0.05], [0.1, 1.17, 0.2], [-0.08, 1.18, 0.18]]), hand(-0.1, 1.14, 0.17), hand(0.1, 1.18, 0.18));
  else if (o.arms === 'reach') for (const s of [-1, 1]) out.push(arm(s, [[0.16, y, 0], [0.21, 1.25, 0.12], [0.17, 1.24, 0.34], [0.12, 1.28, 0.52]]), hand(s * 0.12, 1.29, 0.56));
  else if (o.arms !== 'none') for (const s of [-1, 1]) out.push(arm(s, [[0.17, y, 0], [0.24, 1.2, 0], [0.25, 0.98, 0.03], [0.24, 0.8, 0.06]]), hand(s * 0.24, 0.74, 0.07));
  out.push(['paint', xf(cyl(0.05, 0.055, 0.12, 12), [0, 1.52, 0]), sk], ['paint', xf(sphere(0.105, 22, 16), [0, 1.67, 0.01], [0, 0, 0], [0.88, 1.12, 0.98]), sk]);
  if (o.hat === 'cowboy') out.push(['leather', xf(surfBrim(0.24), [0, 1.74, 0]), o.hatColor ?? '#6b4a30'], ['leather', xf(lathe([[0.12, 0], [0.112, 0.08], [0.095, 0.13], [0.03, 0.115], [0, 0.11]], 22), [0, 1.74, 0]), o.hatColor ?? '#6b4a30'], ['paint', xf(box(0.09, 0.025, 0.03, { bevel: 0.01 }), [0, 1.635, 0.1]), '#4a3020']);
  if (o.hat === 'cap') out.push(['weave', xf(lathe([[0.105, 0], [0.13, 0.06], [0.12, 0.09], [0, 0.095]], 22), [0, 1.74, 0]), o.hatColor ?? '#26334a'], ['gloss', xf(cyl(0.1, 0.1, 0.012, 20), [0, 1.745, 0.05]), '#14181f']);
  if (o.hat === 'nurse') out.push(['linen', xf(lathe([[0.095, 0], [0.118, 0.055], [0.11, 0.075], [0, 0.07]], 20), [0, 1.755, -0.01]), '#e9e6de'], ['matte', xf(sphere(0.112, 20, 14), [0, 1.675, -0.022], [0, 0, 0], [0.95, 1.08, 0.95]), '#2b2522']);
  if (o.badge) out.push(['brass', xf(cyl(0.032, 0.032, 0.008, 5), [0.09, 1.33, 0.14], [PI / 2, 0, 0]), '#d9c06a']);
  return o.h ? out.map(([l, g, k]): Bit => [l, xf(g, [0, 0, 0], [0, 0, 0], o.h! / 1.8), k]) : out;
}
const surfBrim = (r: number): Geo => { const g = lathe([[0.1, 0], [r, 0.012], [r, 0.004], [0.1, -0.008]], 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + x * x * 1.1); } g.computeVertexNormals(); return g; };
/** A key: ring, shaft and bit. About 11 cm at scale 1. Middle at the origin, lying along x. */
export const keyBits = (color: string, s = 1, look: Look = 'brass'): Bit[] => ([[look, xf(new THREE.TorusGeometry(0.018, 0.0042, 8, 26), [-0.035, 0, 0], [PI / 2, 0, 0]), color], [look, xf(cyl(0.0042, 0.0042, 0.075, 10), [0.018, 0, 0], [0, 0, PI / 2]), color], [look, xf(box(0.008, 0.004, 0.02, { bevel: 0.001 }), [0.046, 0, 0.011]), color], [look, xf(box(0.006, 0.004, 0.015, { bevel: 0.001 }), [0.033, 0, 0.009]), color]] as Bit[]).map(([l, g, c]): Bit => [l, xf(g, [0, 0, 0], [0, 0, 0], s), c]);
/** Little burst of pieces: glass, splinters, confetti. Draws itself out and disappears. */
export class Burst {
  private live: { m: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; t: number }[] = []; private geo = new THREE.TetrahedronGeometry(1);
  constructor(private parent: THREE.Object3D) {}
  at(p: THREE.Vector3, colors: string[], n = 22, speed = 2.2, size = 0.014, life = 1.6, dir = new THREE.Vector3(0, 1, 0)) {
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length] })); m.position.copy(p); m.scale.setScalar(size * (0.5 + Math.random())); this.parent.add(m); this.live.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() - 0.2, (Math.random() - 0.5) * 2).add(dir).multiplyScalar(speed * (0.3 + Math.random() * 0.7)), w: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9), t: life * (0.6 + Math.random() * 0.6) }); }
  }
  update(dt: number) { this.live = this.live.filter(q => { q.t -= dt; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt); if (q.m.position.y < 0.012) { q.m.position.y = 0.012; q.v.set(q.v.x * 0.5, 0, q.v.z * 0.5); q.w.multiplyScalar(0.6); } q.m.rotation.x += q.w.x * dt; q.m.rotation.y += q.w.y * dt; if (q.t < 0) { q.m.removeFromParent(); (q.m.material as THREE.Material).dispose(); } return q.t > 0; }); }
}
/** Push button on a plate, for keypads and consoles. Faces +z. */
export const cap = (w: number, h: number, color: string, look: Look = 'plastic'): Bit[] => [[look, box(w, h, 0.014, { bevel: 0.004 }), color]];
