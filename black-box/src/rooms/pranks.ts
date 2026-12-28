import * as THREE from 'three';
import { box, cyl, lathe, sphere, tube, xf } from '../engine/geo';
import type { Materials } from '../engine/materials';
import { moving, type Bit } from '../room614/kit';
import { center, Face, person } from './parts';

const PI = Math.PI, GOLD = '#c8a050', RED = '#8a2028', SKIN = '#d8a888';
/** The night porter: neat, round-cheeked, very pleased with his moustache. */
const body = (): Bit[] => [...person({ coat: RED, hat: 'cap', hatColor: RED, legs: '#22202a', skin: SKIN, arms: 'none' }), ['weave', lathe([[0.213, 0.55], [0.2, 0.7], [0.166, 0.95]], 24), RED], ['weave', xf(cyl(0.166, 0.166, 0.04, 24), [0, 0.96, 0], [0, 0, 0], [1.06, 1, 0.74]), '#22202a'],
  ...[1.36, 1.26, 1.16, 1.06].flatMap((y): Bit[] => [-0.05, 0.05].map((x): Bit => ['brass', xf(sphere(0.013, 10, 8), [x, y, 0.137]), GOLD])), ...[-1, 1].flatMap((k): Bit[] => [
    ['gloss', xf(sphere(0.021, 14, 10), [k * 0.036, 1.69, 0.096], [0, 0, 0], [1, 1.15, 0.6]), '#f4f0e6'], ['gloss', xf(sphere(0.01, 12, 10), [k * 0.034, 1.69, 0.109], [0, 0, 0], [1, 1.1, 0.5]), '#241a14'], ['matte', xf(box(0.036, 0.008, 0.01, { bevel: 0.003 }), [k * 0.038, 1.728, 0.104], [0, 0, k * -0.2]), '#2a1c14'],
    ['paint', xf(sphere(0.02, 12, 10), [k * 0.058, 1.65, 0.088], [0, 0, 0], [1, 0.8, 0.5]), '#e08878'], ['matte', xf(tube([[0, 0, 0], [k * 0.03, -0.008, 0.004], [k * 0.058, 0.0, -0.006], [k * 0.07, 0.02, -0.014], [k * 0.06, 0.03, -0.014]], 0.0085, 18, 8), [0, 1.638, 0.116]), '#2a1c14'], ['brass', xf(box(0.07, 0.014, 0.1, { bevel: 0.004 }), [k * 0.17, 1.43, 0]), GOLD]]),
  ['paint', xf(sphere(0.017, 12, 10), [0, 1.665, 0.118], [0, 0, 0], [0.9, 1.1, 1]), '#d89478'], ['matte', tube([[-0.026, 1.612, 0.103], [0, 1.603, 0.109], [0.026, 1.612, 0.103]], 0.0035, 12, 6), '#7a2a20'], ['brass', xf(cyl(0.107, 0.107, 0.014, 24), [0, 1.752, 0]), GOLD]];
const arm = (k: number, pts: number[][]): Bit[] => { const e = pts[pts.length - 1]; return [['weave', tube(pts.map(q => [q[0] * k, q[1], q[2]]), 0.048, 16, 10), RED], ['linen', xf(sphere(0.047, 12, 10), [e[0] * k, e[1] - 0.02, e[2]], [0, 0, 0], [0.85, 1.15, 0.85]), '#f0ece0']]; };
export type Pose = 'stand' | 'wave' | 'sign' | 'bow';

export class Porter {
  readonly g = new THREE.Group(); pose: Pose = 'stand'; readonly face = new Face(640, 400); on = false; /** Seconds shown. */ t = 0; /** Turns to look at the player. */ watch = true; sign = '';
  private L: THREE.Group; private R: THREE.Group; private hold: THREE.Group; private inner = new THREE.Group();
  constructor(mats: Materials) {
    const M = (b: Bit[]) => moving(mats, b); this.inner.add(M(body())); this.inner.scale.setScalar(1.03); this.g.add(this.inner); this.g.visible = false;
    const down = [[0, 0, 0], [0.07, -0.2, 0], [0.08, -0.42, 0.03], [0.07, -0.6, 0.06]]; const a = (k: number) => { const q = new THREE.Group(); q.position.set(k * 0.17, 1.4, 0); q.add(M(arm(k, down))); this.inner.add(q); return q; }; this.L = a(-1); this.R = a(1);
    this.hold = new THREE.Group(); this.hold.add(M([...[-1, 1].flatMap(k => arm(k, [[0.17, 1.4, 0], [0.25, 1.2, 0.1], [0.25, 1.12, 0.24], [0.24, 1.16, 0.32]])), ['planks', xf(box(0.62, 0.4, 0.014, { bevel: 0.004 }), [0, 1.24, 0.36]), '#6e4630']]));
    const q = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.3625), new THREE.MeshBasicMaterial({ map: this.face.tex })); q.material.color.setScalar(0.95); q.position.set(0, 1.24, 0.3685); this.hold.add(q); this.inner.add(this.hold);
  }
  write(text: string) { this.sign = text; const l = text.split('\n'); this.face.draw((g, w, h) => { g.fillStyle = '#f4ead0'; g.fillRect(0, 0, w, h); g.strokeStyle = RED; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28); const s = text.length < 3 ? 280 : l.length > 1 ? 118 : 150; l.forEach((q, i) => center(g, q, w / 2, h / 2 + s * 0.36 + (i - (l.length - 1) / 2) * s * 1.06, s, 'Georgia,"Times New Roman",serif', '#2a1410', w - 70, 'bold')); }); }
  show(x: number, z: number, yaw: number, pose: Pose = 'stand', sign = '', y = 0) { this.g.position.set(x, y, z); this.g.rotation.set(0, yaw, 0); this.pose = sign ? 'sign' : pose; if (sign) this.write(sign); this.on = this.g.visible = true; this.t = 0; this.watch = true; this.update(0, null); }
  hide() { this.on = this.g.visible = false; }
  update(dt: number, eye: THREE.Vector3 | null) {
    if (!this.on) return; this.t += dt; const s = this.pose === 'sign'; this.hold.visible = s; this.L.visible = this.R.visible = !s; this.R.rotation.z = this.pose === 'wave' ? 2.35 + Math.sin(this.t * 7) * 0.28 : 0.04; this.inner.rotation.x = this.pose === 'bow' ? Math.max(0, Math.sin(Math.min(PI, this.t * 1.6))) * 0.7 : 0; this.inner.position.y = Math.sin(this.t * 1.7) * 0.004;
    if (eye && this.watch) { let a = Math.atan2(eye.x - this.g.position.x, eye.z - this.g.position.z) - this.g.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); this.g.rotation.y += a * Math.min(1, dt * 4); }
  }
}

/** One of the things he does. run() starts it and says for how many seconds nothing else should. level: 0 from the start, 4 only for those who stay. */
export interface Prank { id: string; level: number; when?: () => boolean; run: () => number }
/** Picks them. The longer somebody stays, the more often he strikes and the stranger his ideas get. He never comes near anybody. */
export class Prankster {
  /** Seconds spent in the hotel. */ stay = 0; readonly log: { id: string; at: number }[] = []; private wait = 24; private left: string[] = [];
  constructor(private list: () => Prank[], private calm: () => boolean) {}
  get level() { return Math.min(4, Math.floor(this.stay / 140)); }
  /** Average seconds between two pranks: from more than a minute down to under twenty seconds after a quarter of an hour. */
  get gap() { return (70 - 52 * Math.min(1, this.stay / 900)) * (this.calm() ? 1.5 : 1); }
  /** What he could do now, newest ideas first, without repeating himself until he has run out. */
  pick(): Prank | undefined {
    const fit = this.list().filter(p => p.level <= this.level && (p.when?.() ?? true)); if (!fit.length) return; let l = fit.filter(p => !this.left.includes(p.id)); if (!l.length) { const recent = this.left.slice(-3); this.left = recent; l = fit.filter(p => !recent.includes(p.id)); if (!l.length) l = fit; }
    const top = Math.max(...l.map(p => p.level)), best = l.filter(p => p.level === top); return Math.random() < 0.6 ? best[Math.floor(Math.random() * best.length)] : l[Math.floor(Math.random() * l.length)];
  }
  play(p: Prank) { this.left.push(p.id); this.log.push({ id: p.id, at: this.stay }); this.wait = p.run() + this.gap * (0.8 + Math.random() * 0.4); }
  update(dt: number, free: boolean) { this.stay += dt; this.wait -= dt; if (this.wait > 0 || !free) return; const p = this.pick(); if (p) this.play(p); else this.wait = 4; }
}
