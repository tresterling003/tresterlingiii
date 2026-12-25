import * as THREE from 'three';
import { WALK } from '../sim/citizens';
import { SPEEDS, TICK } from '../sim/clock';
import { clamp, hashString as hash } from '../sim/rng';
import type { Entity, Look } from '../sim/types';
import type { World } from '../sim/world';
import { Geo, blob } from './geo';

/** Body parts in metres for a person 1.72 m tall. Colours come from each person's look. */
function parts(): Record<string, THREE.BufferGeometry> {
  const W = '#ffffff', head = new Geo();
  head.add(blob(0.15, 2), W, { y: 1.55, sy: 1.12, sz: 1.02 }).post(0.055, 0.055, 0.14, W, 0, 1.33, 0, 8);
  head.ball(0.026, W, 0, 1.53, 0.155, 1);
  for (const s of [-1, 1]) head.ball(0.022, '#2a211d', s * 0.055, 1.57, 0.137, 1).ball(0.03, W, s * 0.15, 1.54, 0, 1).box(0.045, 0.01, 0.012, '#4a3830', s * 0.055, 1.612, 0.137);
  head.box(0.055, 0.011, 0.012, '#8d4a42', 0, 1.472, 0.141);
  const torso = new Geo().add(new THREE.CapsuleGeometry(0.165, 0.3, 4, 12), W, { y: 1.07, sz: 0.74, shade: [0.86, 1.05] }).add(blob(0.17, 1), W, { y: 0.88, sz: 0.78, sy: 0.6, shade: [0.8, 0.9] });
  // Limbs hang from their joint at the origin so they can swing.
  const sleeve = new Geo().add(new THREE.CapsuleGeometry(0.055, 0.2, 3, 8), W, { y: -0.13 });
  const forearm = new Geo().add(new THREE.CapsuleGeometry(0.04, 0.2, 3, 8), W, { y: -0.36 }).ball(0.05, W, 0, -0.51, 0, 1);
  const leg = new Geo().add(new THREE.CapsuleGeometry(0.075, 0.6, 3, 8), W, { y: -0.38, shade: [0.84, 1] });
  const shoe = new Geo().add(new THREE.CapsuleGeometry(0.055, 0.12, 3, 8), W, { y: -0.79, z: 0.045, rx: Math.PI / 2 });
  const cap = (g: Geo) => g.add(new THREE.SphereGeometry(0.168, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), W, { y: 1.575, z: -0.018, rx: -0.28, sy: 1.12 });
  const hair = [
    cap(new Geo()),
    cap(new Geo()).add(blob(0.13, 1), W, { y: 1.42, z: -0.09, sy: 1.5 }).ball(0.07, W, 0.12, 1.45, -0.02).ball(0.07, W, -0.12, 1.45, -0.02),
    cap(new Geo()).ball(0.1, W, 0.03, 1.72, 0.06).ball(0.09, W, -0.07, 1.71, 0.04).ball(0.08, W, 0.1, 1.68, 0.02),
    cap(new Geo()).ball(0.095, W, 0, 1.78, -0.05),
    cap(new Geo()).ball(0.085, W, 0, 1.55, -0.18).ball(0.05, W, 0, 1.55, -0.23),
    (() => { const g = new Geo(); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.05 + (i / 16) * 0.12; g.ball(0.085, W, Math.cos(a) * r, 1.76 - (i / 16) * 0.2, Math.sin(a) * r - 0.035); } return g; })(),
  ];
  const hat = new Geo().post(0.24, 0.24, 0.02, '#e3c98d', 0, 1.655, -0.015, 16).post(0.155, 0.13, 0.12, '#e3c98d', 0, 1.66, -0.015, 14).post(0.158, 0.155, 0.035, '#a8563e', 0, 1.675, -0.015, 14);
  const out: Record<string, THREE.BufferGeometry> = { head: head.build(), torso: torso.build(), sleeve: sleeve.build(), forearm: forearm.build(), leg: leg.build(), shoe: shoe.build(), hat: hat.build() };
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
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (const [k, g] of Object.entries(parts())) {
      const mesh = new THREE.InstancedMesh(g, mat, (PAIRED.has(k) ? 2 : 1) * 120);
      mesh.castShadow = k !== 'hat';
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
      put('head', L.skin, 0, breath, 0);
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
      put('head', L.skin, 0, breath, 0); put(`hair${L.hairStyle}`, L.hair, 0, breath, 0); put('torso', L.top, 0, 0, 0);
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
