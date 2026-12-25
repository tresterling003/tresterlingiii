import * as THREE from 'three';
import { SKIN, matter } from './look';
import { WALK } from '../sim/citizens';
import { SPEEDS, TICK } from '../sim/clock';
import { clamp, hashString as hash } from '../sim/rng';
import type { Entity, Look } from '../sim/types';
import type { World } from '../sim/world';
import { Geo, blob } from './geo';

/** Body parts in metres for a person 1.72 m tall. Colours come from each person's look. */
function parts(): Record<string, THREE.BufferGeometry> {
  const W = '#ffffff', head = new Geo(), eyes = new Geo(), ring = (pts: [number, number][], n = 20) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(14), n);
  // Skull, jaw, neck, nose, ears.
  head.add(ring([[0.001, -0.17], [0.05, -0.163], [0.092, -0.12], [0.121, -0.05], [0.134, 0.03], [0.13, 0.095], [0.1, 0.145], [0.001, 0.168]], 24), W, { y: 1.555, sz: 1.08, shade: [0.9, 1.04] });
  head.add(ring([[0.078, -0.02], [0.056, 0.05], [0.054, 0.12]], 14), W, { y: 1.33, shade: [0.92, 0.82] });
  head.add(blob(0.021, 2), W, { y: 1.538, z: 0.146, sy: 1.15, sz: 0.9 }).add(blob(0.015, 1), W, { y: 1.565, z: 0.139, sy: 1.9 });
  for (const s of [-1, 1]) {
    head.add(blob(0.03, 2), W, { x: s * 0.133, y: 1.55, sx: 0.45, sy: 1.15, shade: [0.85, 1] }).add(blob(0.036, 2), '#ffeae4', { x: s * 0.07, y: 1.523, z: 0.108, sz: 0.45, sy: 0.8 });
    head.add(new THREE.CapsuleGeometry(0.0055, 0.034, 3, 6), '#6a5348', { x: s * 0.052, y: 1.613, z: 0.136, rz: Math.PI / 2 - s * 0.14, ry: s * 0.35 });
    eyes.add(blob(0.0225, 2), W, { x: s * 0.05, y: 1.576, z: 0.119, sx: 1.05, sz: 0.62, skin: SKIN.gloss }).add(blob(0.0145, 2), '#3a2a20', { x: s * 0.049, y: 1.575, z: 0.1275, sz: 0.55, skin: SKIN.gloss }).ball(0.0035, W, s * 0.049 + 0.005, 1.581, 0.1355, 0);
  }
  // A small smile.
  head.add(new THREE.TorusGeometry(0.034, 0.0055, 6, 12, 1.7), '#9a4d47', { y: 1.522, z: 0.137, rz: -Math.PI / 2 - 0.85, sz: 0.7 });
  const torso = new Geo().wear(W, SKIN.cloth).add(ring([[0.001, 0.8], [0.13, 0.805], [0.148, 0.86], [0.137, 1.0], [0.152, 1.14], [0.168, 1.25], [0.135, 1.33], [0.07, 1.365], [0.06, 1.37]]), W, { sx: 1.12, sz: 0.74, shade: [0.82, 1.06] })
    .add(new THREE.TorusGeometry(0.066, 0.014, 8, 18), '#efe9e0', { y: 1.366, rx: Math.PI / 2, skin: SKIN.cloth }).add(new THREE.TorusGeometry(0.143, 0.011, 6, 22), '#cfc8c0', { y: 0.845, rx: Math.PI / 2, sx: 1.1, sy: 0.74, skin: SKIN.cloth });
  for (let i = 0; i < 3; i++) torso.ball(0.009, '#e8e0d4', 0, 1.27 - i * 0.1, 0.122 - i * 0.006, 1);
  // Limbs hang from their joint at the origin so they can swing.
  const sleeve = new Geo().wear(W, SKIN.cloth).add(ring([[0.001, 0.055], [0.05, 0.035], [0.062, -0.02], [0.058, -0.12], [0.054, -0.25], [0.057, -0.27], [0.044, -0.268]], 12), W, { shade: [0.88, 1.03] });
  const forearm = new Geo().add(ring([[0.04, -0.24], [0.041, -0.32], [0.031, -0.46], [0.029, -0.49]], 12), W).add(blob(0.043, 2), W, { y: -0.525, sx: 0.62, sy: 1.15, sz: 0.95 }).add(new THREE.CapsuleGeometry(0.0125, 0.035, 3, 6), W, { y: -0.515, z: 0.04, rx: 0.5 });
  for (let i = 0; i < 4; i++) forearm.add(new THREE.CapsuleGeometry(0.0105, 0.04, 3, 6), W, { y: -0.578 + Math.abs(i - 1.4) * 0.006, z: 0.026 - i * 0.018 });
  const leg = new Geo().wear(W, SKIN.cloth).add(ring([[0.001, 0.045], [0.07, 0.03], [0.083, -0.05], [0.074, -0.22], [0.061, -0.4], [0.06, -0.55], [0.055, -0.72], [0.06, -0.745], [0.045, -0.745]], 14), W, { shade: [0.84, 1] });
  const shoe = new Geo().add(blob(0.056, 2), W, { y: -0.785, z: 0.02, sx: 0.92, sy: 0.85, sz: 1.35 }).add(blob(0.05, 2), W, { y: -0.805, z: 0.085, sy: 0.66, sz: 1.35 }).box(0.09, 0.02, 0.21, '#d8d0c4', 0, -0.842, 0.045);
  const cap = (g: Geo) => g.add(new THREE.SphereGeometry(0.15, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), W, { y: 1.577, z: -0.012, rx: -0.34, sy: 1.1, sz: 1.06, shade: [0.78, 1.08] });
  const hair = [
    cap(new Geo()),
    cap(new Geo()).add(blob(0.13, 1), W, { y: 1.42, z: -0.09, sy: 1.5 }).ball(0.07, W, 0.12, 1.45, -0.02).ball(0.07, W, -0.12, 1.45, -0.02),
    cap(new Geo()).ball(0.1, W, 0.03, 1.72, 0.06).ball(0.09, W, -0.07, 1.71, 0.04).ball(0.08, W, 0.1, 1.68, 0.02),
    cap(new Geo()).ball(0.095, W, 0, 1.78, -0.05),
    cap(new Geo()).ball(0.085, W, 0, 1.55, -0.18).ball(0.05, W, 0, 1.55, -0.23),
    (() => { const g = new Geo(); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.05 + (i / 16) * 0.12; g.ball(0.085, W, Math.cos(a) * r, 1.76 - (i / 16) * 0.2, Math.sin(a) * r - 0.035); } return g; })(),
  ];
  const hat = new Geo().post(0.24, 0.24, 0.02, '#e3c98d', 0, 1.655, -0.015, 16).post(0.155, 0.13, 0.12, '#e3c98d', 0, 1.66, -0.015, 14).post(0.158, 0.155, 0.035, '#a8563e', 0, 1.675, -0.015, 14);
  const out: Record<string, THREE.BufferGeometry> = { head: head.build(), eyes: eyes.build(), torso: torso.build(), sleeve: sleeve.build(), forearm: forearm.build(), leg: leg.build(), shoe: shoe.build(), hat: hat.build() };
  hair.forEach((h, i) => (out[`hair${i}`] = h.build()));
  return out;
}
const root = new THREE.Matrix4(), part = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
const PAIRED = new Set(['sleeve', 'forearm', 'leg', 'shoe']);

/** Somebody drawn without a walk of their own: seated indoors, a cafe visitor, or you seen from above. */
export interface Posed { id: string; look: Look; x: number; y: number; z: number; ry: number; /** 0 standing, 1 seated, 2 lying down */ pose: number }
interface Drawn { x: number; y: number; z: number; ry: number; phase: number; stride: number }

/** Draws whoever is outdoors. Motion between ticks is worked out here; positions belong to the simulation. */
export class FolkView {
  /** Whoever is calling out to you turns to look. */
  greeting: string | null = null;
  readonly group = new THREE.Group();
  /** People are drawn a little larger when the island is table-sized so they stay readable. */
  exaggerate = 1;
  posed: Posed[] = [];
  private meshes = new Map<string, THREE.InstancedMesh>();
  private drawn = new Map<string, Drawn>();

  constructor(private world: World) {
    const mat = matter({ vertexColors: true });
    for (const [k, g] of Object.entries(parts())) {
      const mesh = new THREE.InstancedMesh(g, mat, (PAIRED.has(k) ? 2 : 1) * 120);
      mesh.castShadow = k !== 'hat' && k !== 'eyes'; mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, c.set('#ffffff'));
      this.meshes.set(k, mesh);
      this.group.add(mesh);
    }
  }
  /** Where a person appears right now, in world metres. */
  position(e: Entity): { x: number; y: number; z: number } { return this.drawn.get(e.id) ?? e; }

  update(dt: number, seconds: number): void {
    const count = new Map<string, number>(), speed = SPEEDS[this.world.speed];
    const put = (k: string, color: string, x: number, y: number, z: number, rx = 0) => {
      const mesh = this.meshes.get(k)!, i = count.get(k) ?? 0;
      if (i >= mesh.instanceMatrix.count) return;
      part.compose(p.set(x, y, z), q.setFromEuler(e3.set(rx, 0, 0)), s.set(1, 1, 1)).premultiply(root);
      mesh.setMatrixAt(i, part);
      mesh.setColorAt(i, c.set(color));
      count.set(k, i + 1);
    };
    for (const e of this.world.citizens()) {
      const z = e.citizen!;
      if (z.insideId) { this.drawn.delete(e.id); continue; }
      let tx = e.x, tz = e.z, ry = e.ry;
      const me = e.id === this.greeting && !e.citizen!.path.length ? this.world.player : null;
      if (me) ry = Math.atan2(me.x - e.x, me.z - e.z);
      const walking = z.path.length > 0;
      if (walking) {
        const dx = z.path[0]! - e.x, dz = z.path[1]! - e.z, d = Math.hypot(dx, dz), go = Math.min(d, WALK * TICK * this.world.partial);
        if (d > 0.001) { tx += (dx / d) * go; tz += (dz / d) * go; ry = Math.atan2(dx, dz); }
        // Keep to one side of the path so people pass each other.
        tx += Math.cos(ry) * 0.45; tz -= Math.sin(ry) * 0.45;
      }
      let d = this.drawn.get(e.id);
      if (!d) this.drawn.set(e.id, (d = { x: tx, y: e.y, z: tz, ry, phase: 0, stride: 0 }));
      const k = 1 - Math.exp(-dt * (speed > 200 ? 30 : 9)), ox = d.x, oz = d.z;
      d.x += (tx - d.x) * k; d.z += (tz - d.z) * k;
      d.y = this.world.standingHeight(d.x, d.z);
      d.ry += Math.atan2(Math.sin(ry - d.ry), Math.cos(ry - d.ry)) * (1 - Math.exp(-dt * 8));
      d.phase += Math.min(Math.hypot(d.x - ox, d.z - oz) * 4.2, dt * 13);
      d.stride += ((walking && speed ? 1 : 0) - d.stride) * (1 - Math.exp(-dt * 7));
      const L = z.look, size = (L.height / 1.72) * this.exaggerate, swing = Math.sin(d.phase) * 0.62 * d.stride, breath = Math.sin(seconds * 1.7 + e.x) * 0.006;
      // At a party people hop from foot to foot, each a little differently.
      const jig = z.activity.type === 'party' && !walking && z.heldUntil === undefined && this.world.fete.on ? 1 : 0, beat = seconds * 5.7 + (hash(e.id) % 3) * 1.05, raise = jig * (hash(e.id) % 2 ? 2.3 : 1.1), kick = jig * Math.sin(beat);
      const bob = Math.abs(Math.cos(d.phase)) * 0.035 * d.stride + jig * Math.abs(Math.sin(beat)) * 0.09;
      root.compose(p.set(d.x, d.y + bob * size, d.z), q.setFromEuler(e3.set(0, d.ry + jig * Math.sin(beat / 4) * 0.7, jig * Math.sin(beat) * 0.06)), s.set(size * L.build, size, size * L.build));
      put('head', L.skin, 0, breath, 0); put('eyes', '#ffffff', 0, breath, 0);
      put(`hair${L.hairStyle}`, L.hair, 0, breath, 0);
      if (L.hat) put('hat', '#ffffff', 0, breath, 0);
      put('torso', L.top, 0, 0, 0);
      for (const side of [-1, 1]) {
        put('sleeve', L.top, side * 0.205, 1.26 + breath, 0, side * swing * 0.8 - raise + side * kick * 0.35);
        put('forearm', L.skin, side * 0.205, 1.26 + breath, 0, side * swing * 0.8 - 0.05 - raise + side * kick * 0.35);
        put('leg', L.bottom, side * 0.085, 0.86, 0, -side * swing - Math.max(0, side * kick) * 0.7);
        put('shoe', L.shoes, side * 0.085, 0.86, 0, -side * swing - Math.max(0, side * kick) * 0.7);
      }
    }
    for (const o of this.posed) {
      const L = o.look, size = (L.height / 1.72) * this.exaggerate, sit = o.pose === 1, breath = Math.sin(seconds * 1.7 + o.x) * 0.006;
      root.compose(p.set(o.x, o.y + (o.pose === 2 ? 0.66 : sit ? -0.36 : 0), o.z), q.setFromEuler(e3.set(o.pose === 2 ? -Math.PI / 2 : 0, o.ry, 0, 'YXZ')), s.set(size * L.build, size, size * L.build));
      put('head', L.skin, 0, breath, 0); put('eyes', '#ffffff', 0, breath, 0); put(`hair${L.hairStyle}`, L.hair, 0, breath, 0); put('torso', L.top, 0, 0, 0);
      for (const side of [-1, 1]) {
        put('sleeve', L.top, side * 0.205, 1.26 + breath, 0, sit ? -0.5 : 0); put('forearm', L.skin, side * 0.205, 1.26 + breath, 0, sit ? -0.5 : 0);
        put('leg', L.bottom, side * 0.085, 0.86, 0, sit ? -1.45 : 0); put('shoe', L.shoes, side * 0.085, 0.86, 0, sit ? -1.45 : 0);
      }
    }
    e3.order = 'XYZ';
    for (const [k, mesh] of this.meshes) {
      mesh.count = count.get(k) ?? 0;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
  setScale(worldScale: number): void { this.exaggerate = 1 + 0.9 * clamp((0.03 - worldScale) / 0.022, 0, 1); }
  dispose(): void { for (const m of this.meshes.values()) { m.geometry.dispose(); m.dispose(); } }
}
