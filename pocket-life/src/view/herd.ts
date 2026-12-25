import * as THREE from 'three';
import { matter } from './look';
import { animalHeight } from '../sim/animals';
import type { AnimalSpecies } from '../sim/types';
import type { World } from '../sim/world';
import { Geo, blob } from './geo';

interface Build { body: THREE.BufferGeometry; leg: THREE.BufferGeometry | null; hip: number; gap: [number, number]; size: number }
const S: [number, number] = [0.74, 1.08], EYE = '#231c19';

/** Original animal shapes in metres, facing +z. Legs are apart so they can walk. */
function shape(k: AnimalSpecies): Build {
  const g = new Geo(), eyes = (x: number, y: number, z: number, r: number) => { for (const s of [-1, 1]) g.ball(r, EYE, s * x, y, z, 1); };
  const legs = (h: number, r: number, color: string, hoof: string) => new Geo().post(r * 0.8, r, h, color, 0, -h, 0, 7).post(r * 0.95, r * 0.9, h * 0.14, hoof, 0, -h, 0.005, 7).build();
  const oval = (r: number, c: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, lump = 0) => g.add(blob(r, 2, lump, 3), c, { x, y, z, sx, sy, sz, shade: S });
  switch (k) {
    case 'sheep':
      oval(0.4, '#f2ece0', 0, 0.68, 0, 0.95, 0.9, 1.3, 0.14); oval(0.2, '#f2ece0', 0, 0.98, 0.42, 1, 0.8, 0.9, 0.12);
      oval(0.15, '#4a4039', 0, 0.88, 0.62, 0.85, 1.05, 1.25); eyes(0.095, 0.92, 0.72, 0.022);
      for (const s of [-1, 1]) oval(0.07, '#4a4039', s * 0.18, 0.95, 0.52, 1.6, 0.5, 0.8);
      return { body: g.build(), leg: legs(0.42, 0.05, '#4a4039', '#2c2623'), hip: 0.42, gap: [0.19, 0.28], size: 1 };
    case 'cow':
      oval(0.52, '#f1ebe0', 0, 1.02, 0, 0.86, 0.86, 1.55); oval(0.3, '#57463c', 0.2, 1.18, 0.3, 0.9, 0.9, 1.1); oval(0.33, '#57463c', -0.18, 1.1, -0.35, 0.85, 0.9, 1);
      oval(0.24, '#57463c', 0, 1.38, 0.92, 0.85, 1.05, 1.2); oval(0.17, '#e6b8a6', 0, 1.24, 1.17, 1.05, 0.8, 0.8); eyes(0.17, 1.44, 1.05, 0.032);
      for (const s of [-1, 1]) { oval(0.1, '#57463c', s * 0.3, 1.46, 0.85, 1.6, 0.6, 0.7); g.add(new THREE.ConeGeometry(0.04, 0.2, 7), '#e8dcc0', { x: s * 0.16, y: 1.66, z: 0.84, rz: -s * 0.5 }); }
      g.post(0.03, 0.02, 0.6, '#57463c', 0, 0.75, -0.82, 5).ball(0.06, '#3a2f29', 0, 0.73, -0.82, 1);
      return { body: g.build(), leg: legs(0.72, 0.085, '#efe8dc', '#3a322d'), hip: 0.74, gap: [0.27, 0.5], size: 1 };
    case 'horse': case 'deer': {
      const deer = k === 'deer', c = deer ? '#b27a4a' : '#8a5a3a', dark = deer ? '#6b4a33' : '#33251d';
      oval(0.42, c, 0, 1.22, 0, 0.78, 0.86, 1.6);
      g.add(new THREE.CapsuleGeometry(0.17, 0.62, 4, 10), c, { y: 1.68, z: 0.66, rx: 0.55, shade: S });
      oval(0.17, c, 0, 2.05, 0.98, 0.85, 0.9, 1.75); oval(0.11, deer ? '#3a2d26' : dark, 0, 1.97, 1.23, 1, 0.9, 0.8); eyes(0.135, 2.1, 1.02, 0.03);
      for (const s of [-1, 1]) oval(0.07, c, s * 0.1, 2.25, 0.84, 0.7, 1.8, 0.6);
      if (deer) {
        oval(0.2, '#f1e4cf', 0, 1.3, -0.62, 0.7, 0.9, 0.5);
        for (const s of [-1, 1]) for (const [y, z, r, h] of [[2.25, 0.86, 0.35, 0.55], [2.5, 0.8, -0.5, 0.3], [2.6, 0.78, 0.9, 0.26]] as const) g.post(0.028, 0.014, h, '#d8c6a4', s * (0.1 + (y - 2.25) * 0.5), y, z, 5, { rz: -s * r });
      } else {
        for (let i = 0; i < 6; i++) oval(0.1, dark, 0, 2.2 - i * 0.12, 0.74 - i * 0.085, 0.5, 1.2, 0.9);
        g.add(new THREE.CapsuleGeometry(0.07, 0.6, 3, 8), dark, { y: 1.05, z: -0.74, rx: 0.2 });
      }
      return { body: g.build(), leg: legs(0.95, 0.07, c, dark), hip: 0.98, gap: [0.2, 0.48], size: deer ? 0.72 : 1 };
    }
    case 'dog':
      oval(0.2, '#d9a35f', 0, 0.44, 0, 0.85, 0.9, 1.6); oval(0.15, '#d9a35f', 0, 0.68, 0.34, 1, 1, 1.05); oval(0.085, '#f4e6cd', 0, 0.63, 0.48, 1, 0.85, 1.1); g.ball(0.03, EYE, 0, 0.66, 0.57, 1); eyes(0.07, 0.73, 0.455, 0.02);
      for (const s of [-1, 1]) oval(0.07, '#a8743d', s * 0.13, 0.7, 0.32, 0.55, 1.5, 0.9);
      oval(0.12, '#f4e6cd', 0, 0.42, 0.24, 0.9, 1, 0.7); g.post(0.04, 0.02, 0.32, '#d9a35f', 0, 0.52, -0.3, 6, { rx: -0.7 }).add(new THREE.TorusGeometry(0.125, 0.022, 6, 14), '#c8553d', { y: 0.57, z: 0.27, rx: 0.9 });
      return { body: g.build(), leg: legs(0.32, 0.045, '#d9a35f', '#f4e6cd'), hip: 0.33, gap: [0.1, 0.2], size: 1 };
    case 'rabbit':
      oval(0.13, '#a98d74', 0, 0.15, -0.02, 0.9, 0.95, 1.25); oval(0.085, '#a98d74', 0, 0.27, 0.13, 0.95, 1, 1.1); eyes(0.055, 0.29, 0.18, 0.014); oval(0.05, '#fbf6ec', 0, 0.16, -0.18, 1, 1, 1);
      for (const s of [-1, 1]) oval(0.035, '#a98d74', s * 0.035, 0.42, 0.1, 0.7, 3, 0.5);
      return { body: g.build(), leg: null, hip: 0, gap: [0, 0], size: 1.1 };
    case 'chicken':
      oval(0.15, '#f6efe1', 0, 0.27, 0, 0.85, 0.95, 1.2); oval(0.08, '#f6efe1', 0, 0.45, 0.13, 0.9, 1.25, 0.9); g.add(new THREE.ConeGeometry(0.03, 0.08, 5), '#e8a03a', { y: 0.47, z: 0.23, rx: Math.PI / 2 }); eyes(0.055, 0.5, 0.16, 0.012);
      for (let i = 0; i < 3; i++) oval(0.026, '#cf3d32', 0, 0.565 - Math.abs(i - 1) * 0.012, 0.1 + i * 0.04, 0.6, 1.2, 1);
      oval(0.09, '#e9dcc4', 0, 0.38, -0.17, 0.6, 1.3, 0.8);
      return { body: g.build(), leg: new Geo().post(0.013, 0.013, 0.15, '#e8a03a', 0, -0.15, 0, 5).box(0.07, 0.012, 0.09, '#e8a03a', 0, -0.145, 0.03).build(), hip: 0.155, gap: [0.055, 0], size: 1.1 };
    case 'duck':
      oval(0.16, '#8d7b66', 0, 0.1, 0, 0.85, 0.75, 1.45); oval(0.1, '#ece4d4', 0, 0.12, 0.13, 1, 0.9, 0.9); oval(0.08, '#2f7358', 0, 0.31, 0.2, 0.95, 1.1, 1.05); g.add(new THREE.TorusGeometry(0.05, 0.014, 5, 12), '#f4efe4', { y: 0.235, z: 0.185, rx: 1.4 });
      oval(0.05, '#e2a63d', 0, 0.295, 0.3, 1.0, 0.4, 1.3); eyes(0.055, 0.335, 0.245, 0.012);
      return { body: g.build(), leg: null, hip: 0, gap: [0, 0], size: 1.25 };
  }
}
const root = new THREE.Matrix4(), part = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();

/** Draws every animal, two draws per species present. */
export class HerdView {
  readonly group = new THREE.Group();
  private kinds = new Map<AnimalSpecies, Build & { bodies: THREE.InstancedMesh; legs: THREE.InstancedMesh | null }>();
  private drawn = new Map<string, { x: number; z: number; ry: number; phase: number; stride: number }>();
  private mat = matter({ vertexColors: true }, true);
  constructor(private world: World) {}

  update(dt: number, seconds: number, exaggerate: number): void {
    const n = new Map<AnimalSpecies, number>();
    for (const e of this.world.animals()) {
      const sp = e.animal!.species;
      let k = this.kinds.get(sp);
      if (!k) {
        const b = shape(sp), make = (g: THREE.BufferGeometry, c: number) => { const m = new THREE.InstancedMesh(g, this.mat, c); m.frustumCulled = false; m.castShadow = true; this.group.add(m); return m; };
        this.kinds.set(sp, (k = { ...b, bodies: make(b.body, 150), legs: b.leg ? make(b.leg, 600) : null }));
      }
      const i = n.get(sp) ?? 0;
      n.set(sp, i + 1);
      let d = this.drawn.get(e.id);
      if (!d) this.drawn.set(e.id, (d = { x: e.x, z: e.z, ry: e.ry, phase: i, stride: 0 }));
      const f = 1 - Math.exp(-dt * 5), ox = d.x, oz = d.z;
      d.x += (e.x - d.x) * f; d.z += (e.z - d.z) * f;
      d.ry += Math.atan2(Math.sin(e.ry - d.ry), Math.cos(e.ry - d.ry)) * (1 - Math.exp(-dt * 4));
      const moved = Math.hypot(d.x - ox, d.z - oz), walking = moved > dt * 0.06;
      d.phase += Math.min(moved * (sp === 'cow' || sp === 'horse' ? 3.4 : 7), dt * 14);
      d.stride += ((walking ? 1 : 0) - d.stride) * (1 - Math.exp(-dt * 6));
      const hop = sp === 'rabbit' ? Math.abs(Math.sin(d.phase * 0.8)) * 0.16 * d.stride : 0, afloat = sp === 'duck' ? Math.sin(seconds * 1.6 + e.animal!.homeX) * 0.02 - 0.03 : 0;
      const size = k.size * exaggerate, graze = !walking && k.legs && sp !== 'dog' ? Math.max(0, Math.sin(seconds * 0.23 + i * 2.1)) * 0.07 : 0;
      const y = sp === 'duck' ? Math.max(0, this.world.terrain.heightAt(d.x, d.z)) : animalHeight(this.world, { ...e, x: d.x, z: d.z });
      root.compose(p.set(d.x, y + hop + afloat, d.z), q.setFromEuler(e3.set(graze, d.ry, 0, 'YXZ')), s.setScalar(size));
      k.bodies.setMatrixAt(i, root);
      if (k.legs) for (let l = 0; l < 4; l++) {
        const two = k.gap[1] === 0, side = l % 2 ? 1 : -1, fore = l < 2 ? 1 : -1, w = Math.sin(d.phase + (l === 0 || l === 3 ? 0 : Math.PI)) * 0.5 * d.stride;
        part.compose(p.set(side * k.gap[0], two && l > 1 ? -9 : k.hip, fore * k.gap[1]), q.setFromEuler(e3.set(w, 0, 0)), s.setScalar(1)).premultiply(root);
        k.legs.setMatrixAt(i * 4 + l, part);
      }
    }
    for (const [sp, k] of this.kinds) {
      const c = n.get(sp) ?? 0;
      k.bodies.count = c; k.bodies.visible = c > 0; k.bodies.instanceMatrix.needsUpdate = true;
      if (k.legs) { k.legs.count = c * 4; k.legs.visible = c > 0; k.legs.instanceMatrix.needsUpdate = true; }
    }
  }
  position(e: { id: string; x: number; z: number }): { x: number; z: number } { return this.drawn.get(e.id) ?? e; }
  dispose(): void { this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); o.dispose(); } }); }
}
