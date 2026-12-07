// Placed props: cell occupancy (for physics and picking), one InstancedMesh per prop type.
import * as THREE from 'three';
import { boxesGeometry } from '../engine/boxgeo';
import { makeLitMaterial } from '../engine/materials';
import { SHADOW_LAYER } from '../engine/shadows';
import { SOLID } from '../world/blocks';
import { WH, WORLD_SIZE } from '../world/constants';
import { cellKey, type World } from '../world/world';
import { PROP_BY_ID, PROPS, footprint, type PropDef } from './props';

export interface PropInst {
  id: number;
  type: string;
  /** Footprint min corner. */
  x: number;
  y: number;
  z: number;
  f: number;
  /** What was paid (pick-up refunds 75% of it). */
  paid: number;
  /** The player's own things (their bed marks their home). */
  owner?: 'you';
}

interface TypeMesh {
  mesh: THREE.InstancedMesh;
  ids: number[];
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

export class PropManager {
  readonly group = new THREE.Group();
  readonly list = new Map<number, PropInst>();
  nextId = 1;
  /** Bumped on every add/remove (the town re-reads buildings when it changes). */
  version = 0;
  private world: World | null = null;
  private meshes = new Map<string, TypeMesh>();
  private geos = new Map<string, THREE.BufferGeometry>();
  private mat = makeLitMaterial();

  setWorld(w: World | null): void {
    for (const [, tm] of this.meshes) {
      this.group.remove(tm.mesh);
      tm.mesh.dispose();
    }
    this.meshes.clear();
    this.list.clear();
    this.world = w;
    this.nextId = 1;
    this.version++;
  }

  /** Model geometry centred on x/z, base at y 0 (shared by all instances of a type). */
  private geo(def: PropDef): THREE.BufferGeometry {
    let g = this.geos.get(def.id);
    if (!g) {
      const [w, , d] = def.size;
      g = boxesGeometry(def.boxes.map((bx) => ({ ...bx, x: bx.x - w / 2, z: bx.z - d / 2 })));
      this.geos.set(def.id, g);
    }
    return g;
  }

  /** Every cell a prop at (x0,y,z0) with facing f covers. */
  static forCells(def: PropDef, x0: number, y: number, z0: number, f: number, fn: (x: number, y: number, z: number) => void): void {
    const [W, D] = footprint(def, f);
    for (let yy = y; yy < y + def.size[1]; yy++) for (let z = z0; z < z0 + D; z++) for (let x = x0; x < x0 + W; x++) fn(x, yy, z);
  }

  /** Why a prop can't go here, or '' if it can. */
  check(def: PropDef, x0: number, y: number, z0: number, f: number, blocked: (x: number, y: number, z: number) => boolean): string {
    const w = this.world;
    if (!w) return 'No world';
    const [W, D] = footprint(def, f);
    if (x0 < 0 || z0 < 0 || x0 + W > WORLD_SIZE || z0 + D > WORLD_SIZE) return 'Too close to the edge';
    if (y < 1 || y + def.size[1] > WH) return 'No room here';
    let reason = '';
    PropManager.forCells(def, x0, y, z0, f, (x, yy, z) => {
      if (reason) return;
      if (SOLID[w.getBlock(x, yy, z)] || w.propCells.has(cellKey(x, yy, z))) reason = 'Something is in the way';
      else if (blocked(x, yy, z)) reason = "You're standing there";
    });
    if (reason) return reason;
    let support = 0;
    for (let z = z0; z < z0 + D; z++) for (let x = x0; x < x0 + W; x++) if (w.isSolid(x, y - 1, z)) support++;
    if (support * 2 < W * D) return 'Needs a floor under it';
    return '';
  }

  add(p: PropInst): void {
    const w = this.world;
    const def = PROP_BY_ID.get(p.type);
    if (!w || !def) return;
    this.list.set(p.id, p);
    this.nextId = Math.max(this.nextId, p.id + 1);
    PropManager.forCells(def, p.x, p.y, p.z, p.f, (x, y, z) => w.propCells.set(cellKey(x, y, z), p.id));
    let tm = this.meshes.get(def.id);
    if (!tm) {
      tm = { mesh: this.makeMesh(def, 8), ids: [] };
      this.meshes.set(def.id, tm);
      this.group.add(tm.mesh);
    }
    tm.ids.push(p.id);
    if (tm.ids.length > tm.mesh.instanceMatrix.count) {
      this.group.remove(tm.mesh);
      tm.mesh.dispose();
      tm.mesh = this.makeMesh(def, tm.ids.length * 2);
      this.group.add(tm.mesh);
    }
    this.writeAll(def, tm);
    this.version++;
  }

  remove(id: number): PropInst | null {
    const w = this.world;
    const p = this.list.get(id);
    if (!w || !p) return null;
    const def = PROP_BY_ID.get(p.type)!;
    this.list.delete(id);
    PropManager.forCells(def, p.x, p.y, p.z, p.f, (x, y, z) => {
      const k = cellKey(x, y, z);
      if (w.propCells.get(k) === id) w.propCells.delete(k);
    });
    const tm = this.meshes.get(def.id);
    if (tm) {
      tm.ids.splice(tm.ids.indexOf(id), 1);
      this.writeAll(def, tm);
    }
    this.version++;
    return p;
  }

  /** Prop at a cell, if any. */
  at(x: number, y: number, z: number): PropInst | undefined {
    const id = this.world?.propCells.get(cellKey(x, y, z));
    return id === undefined ? undefined : this.list.get(id);
  }

  /** Centre of a prop's footprint (world units). */
  static centre(p: PropInst): [number, number, number] {
    const def = PROP_BY_ID.get(p.type)!;
    const [W, D] = footprint(def, p.f);
    return [p.x + W / 2, p.y, p.z + D / 2];
  }

  private makeMesh(def: PropDef, cap: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geo(def), this.mat, cap);
    m.layers.enable(SHADOW_LAYER);
    m.count = 0;
    m.frustumCulled = false;
    return m;
  }

  private writeAll(def: PropDef, tm: TypeMesh): void {
    tm.ids.forEach((id, i) => {
      const p = this.list.get(id)!;
      const [W, D] = footprint(def, p.f);
      tmpP.set(p.x + W / 2, p.y, p.z + D / 2);
      tmpQ.setFromAxisAngle(UP, (p.f * Math.PI) / 2);
      tmpM.compose(tmpP, tmpQ, tmpS);
      tm.mesh.setMatrixAt(i, tmpM);
    });
    tm.mesh.count = tm.ids.length;
    tm.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.setWorld(null);
    for (const g of this.geos.values()) g.dispose();
    this.geos.clear();
    this.mat.dispose();
  }
}

export { PROPS };
