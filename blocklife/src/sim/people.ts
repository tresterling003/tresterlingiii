// The residents you can see: little blocky people who wander around their home, or their
// workplace during work hours. Two InstancedMeshes (outfit + head), so any crowd is 2 draw calls.
import * as THREE from 'three';
import { boxesGeometry } from '../engine/boxgeo';
import { makeLitMaterial } from '../engine/materials';
import { SHADOW_LAYER } from '../engine/shadows';
import type { World } from '../world/world';
import { cellKey } from '../world/world';
import type { Town } from './town';
import type { Unit } from './buildings';

interface Agent {
  unit: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  wait: number;
  yaw: number;
  phase: number;
}

const CAP = 256;
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3(1, 1, 1);
const tmpC = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export class People {
  readonly group = new THREE.Group();
  private body: THREE.InstancedMesh;
  private head: THREE.InstancedMesh;
  private agents = new Map<number, Agent>();
  private cellSets = new WeakMap<Unit, Set<number>>();
  private mat = makeLitMaterial();

  constructor() {
    // Person facing +z, centred on x/z, 3.3 cells (1.65 m) tall. Outfit colours are tinted per resident.
    const outfit = boxesGeometry([
      { x: -0.38, y: 0, z: -0.18, w: 0.34, h: 1.35, d: 0.36, color: 0x4a5266 },
      { x: 0.04, y: 0, z: -0.18, w: 0.34, h: 1.35, d: 0.36, color: 0x4a5266 },
      { x: -0.45, y: 1.35, z: -0.24, w: 0.9, h: 1.15, d: 0.48, color: 0xffffff },
      { x: -0.68, y: 1.45, z: -0.16, w: 0.22, h: 1.0, d: 0.32, color: 0xffffff },
      { x: 0.46, y: 1.45, z: -0.16, w: 0.22, h: 1.0, d: 0.32, color: 0xffffff },
    ]);
    const head = boxesGeometry([
      { x: -0.34, y: 2.52, z: -0.32, w: 0.68, h: 0.7, d: 0.64, color: 0xffffff },
      { x: -0.37, y: 3.1, z: -0.36, w: 0.74, h: 0.2, d: 0.72, color: 0x6a4a35 },
      { x: -0.2, y: 2.82, z: 0.32, w: 0.12, h: 0.12, d: 0.02, color: 0x23304a },
      { x: 0.08, y: 2.82, z: 0.32, w: 0.12, h: 0.12, d: 0.02, color: 0x23304a },
    ]);
    this.body = new THREE.InstancedMesh(outfit, this.mat, CAP);
    this.head = new THREE.InstancedMesh(head, this.mat, CAP);
    for (const m of [this.body, this.head]) {
      m.count = 0;
      m.frustumCulled = false;
      m.layers.enable(SHADOW_LAYER);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
      this.group.add(m);
    }
  }

  reset(): void {
    this.agents.clear();
    this.body.count = this.head.count = 0;
  }

  update(dt: number, town: Town, world: World, absHours: number): void {
    let i = 0;
    const live = new Set<number>();
    for (const r of town.residents) {
      if (i >= CAP) break;
      const u = town.placeOf(r, absHours);
      if (!u || !u.cells.length) continue;
      live.add(r.id);
      let a = this.agents.get(r.id);
      if (!a || a.unit !== u.id) {
        a = a ?? { unit: u.id, x: 0, y: 0, z: 0, tx: 0, tz: 0, wait: 0, yaw: 0, phase: Math.random() * 6 };
        a.unit = u.id;
        this.spot(u, world, a, true);
        this.agents.set(r.id, a);
      }
      // wander
      const dx = a.tx - a.x;
      const dz = a.tz - a.z;
      const d = Math.hypot(dx, dz);
      let walking = false;
      if (d > 0.05) {
        const step = Math.min(d, 1.6 * dt);
        a.x += (dx / d) * step;
        a.z += (dz / d) * step;
        a.yaw = Math.atan2(dx, dz);
        walking = true;
        a.phase += dt * 9;
      } else {
        a.wait -= dt;
        if (a.wait <= 0) this.spot(u, world, a, false);
      }
      const bob = walking ? Math.abs(Math.sin(a.phase)) * 0.08 : 0;
      tmpP.set(a.x, a.y + bob, a.z);
      tmpQ.setFromAxisAngle(UP, a.yaw);
      tmpM.compose(tmpP, tmpQ, tmpS);
      this.body.setMatrixAt(i, tmpM);
      this.head.setMatrixAt(i, tmpM);
      this.body.setColorAt(i, tmpC.setHex(r.shirt));
      this.head.setColorAt(i, tmpC.setHex(r.skin));
      i++;
    }
    for (const id of this.agents.keys()) if (!live.has(id)) this.agents.delete(id);
    this.body.count = this.head.count = i;
    for (const m of [this.body, this.head]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  /** True if every side of the cell is the unit's floor or a wall (keeps people off porches). */
  private inner(u: Unit, world: World, x: number, z: number): boolean {
    let set = this.cellSets.get(u);
    if (!set) {
      set = new Set(u.cells);
      this.cellSets.set(u, set);
    }
    const sides = [x + 1, z, x - 1, z, x, z + 1, x, z - 1];
    for (let i = 0; i < 8; i += 2) {
      const nx = sides[i];
      const nz = sides[i + 1];
      if (!set.has(nx * 4096 + nz) && !world.isSolid(nx, u.y + 1, nz)) return false;
    }
    return true;
  }

  /** Pick a free floor cell of the unit: jump there (arriving) or walk there. */
  private spot(u: Unit, world: World, a: Agent, jump: boolean): void {
    for (let tries = 0; tries < 10; tries++) {
      const c = u.cells[Math.floor(Math.random() * u.cells.length)];
      const x = Math.floor(c / 4096);
      const z = c % 4096;
      if (world.propCells.has(cellKey(x, u.y, z)) || world.propCells.has(cellKey(x, u.y + 1, z))) continue;
      if (!this.inner(u, world, x, z)) continue;
      a.tx = x + 0.5;
      a.tz = z + 0.5;
      a.y = u.y;
      if (jump) {
        a.x = a.tx;
        a.z = a.tz;
      }
      a.wait = 2 + Math.random() * 5;
      return;
    }
    a.wait = 1;
  }

  dispose(): void {
    this.body.geometry.dispose();
    this.head.geometry.dispose();
    this.mat.dispose();
  }
}
