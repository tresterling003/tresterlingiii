// Main-thread world: chunk data (for physics/picking), edits over the seed, the worker pool,
// the mesh job queue and the chunk meshes.
import * as THREE from 'three';
import { SHADOW_LAYER } from '../engine/shadows';
import { B, OPAQUE, SOLID } from './blocks';
import { CHUNK_VOL, CS, CS_BITS, CS_MASK, WH, WORLD_CHUNKS, WORLD_SIZE, chunkKey, outsideBlock } from './constants';
import type { FromWorker, ToWorker } from './protocol';
import { PAD, type MeshBuffers } from './mesher';
import type { WorldMode } from '../gen/types';

const WC = WORLD_CHUNKS;

interface Slot {
  cx: number;
  cz: number;
  genSent: boolean;
  hasData: boolean;
  ver: number; // bumped on every edit
  applied: number; // version of the mesh currently shown
  inflight: number; // version being meshed, or -1
  priority: boolean;
  dist: number;
  opaque: THREE.Mesh | null;
  trans: THREE.Mesh | null;
  minY: number;
  maxY: number;
}

export interface WorldStats {
  meshJobs: number;
  meshMsTotal: number;
  meshMsMax: number;
}

export class World {
  readonly group = new THREE.Group();
  readonly data: (Uint8Array | null)[] = new Array(WC * WC).fill(null);
  /** chunkKey -> (local index -> block id). The world is saved as these edits over the seed. */
  readonly edits = new Map<number, Map<number, number>>();
  /** Cells occupied by props: cellKey -> prop id. */
  readonly propCells = new Map<number, number>();
  readonly stats: WorldStats = { meshJobs: 0, meshMsTotal: 0, meshMsMax: 0 };
  private slots: Slot[] = [];
  private workers: Worker[] = [];
  private workerLoad: number[] = [];
  private results: Extract<FromWorker, { t: 'mesh' }>[] = [];
  private pendingSet: number[] = [];
  private viewBlocks = 192;
  disposed = false;

  constructor(
    readonly seed: string,
    readonly mode: WorldMode,
    private mats: { opaque: THREE.Material; trans: THREE.Material },
    savedEdits?: Map<number, Map<number, number>>,
  ) {
    if (savedEdits) for (const [k, v] of savedEdits) this.edits.set(k, v);
    for (let cx = 0; cx < WC; cx++) {
      for (let cz = 0; cz < WC; cz++) {
        this.slots[cx * WC + cz] = {
          cx,
          cz,
          genSent: false,
          hasData: false,
          ver: 1,
          applied: 0,
          inflight: -1,
          priority: false,
          dist: 1e9,
          opaque: null,
          trans: null,
          minY: 0,
          maxY: 0,
        };
      }
    }
    const hc = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
    const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
    const n = Math.max(1, Math.min(touch ? 2 : 3, hc - 1));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<FromWorker>) => this.onWorker(i, e.data);
      this.post(w, { t: 'init', seed, mode });
      this.workers.push(w);
      this.workerLoad.push(0);
    }
  }

  setMaterials(mats: { opaque: THREE.Material; trans: THREE.Material }): void {
    this.mats = mats;
    for (const s of this.slots) {
      if (s.opaque) s.opaque.material = mats.opaque;
      if (s.trans) s.trans.material = mats.trans;
    }
  }

  /** Smooth natural terrain on/off: tells the workers and re-meshes everything. */
  /**
   * Mesh options: natural blocks as a smooth surface (off: cubes), and how finely curved parts of
   * it are split (degrees, 0 = off). Every loaded chunk is remeshed when they change.
   */
  setMeshOptions(smooth: boolean, detail: number): void {
    if (this.smooth === smooth && this.detail === detail) return;
    this.smooth = smooth;
    this.detail = detail;
    for (const w of this.workers) this.post(w, { t: 'opts', smooth, detail });
    for (const s of this.slots) if (s.hasData) s.ver++;
  }

  smooth = true;
  detail = 14;

  setViewDistance(blocks: number): void {
    this.viewBlocks = blocks;
  }

  private post(w: Worker, m: ToWorker, transfer: Transferable[] = []): void {
    w.postMessage(m, transfer);
  }

  private onWorker(i: number, m: FromWorker): void {
    if (this.disposed) return;
    if (m.t === 'chunk') {
      this.data[m.cx * WC + m.cz] = m.data;
      this.slots[m.cx * WC + m.cz].hasData = true;
    } else if (m.t === 'mesh') {
      this.workerLoad[i]--;
      this.results.push(m);
      this.stats.meshJobs++;
      this.stats.meshMsTotal += m.ms;
      if (m.ms > this.stats.meshMsMax) this.stats.meshMsMax = m.ms;
    }
  }

  // ---------- block access (hot paths, no allocation) ----------

  getBlock(x: number, y: number, z: number): number {
    if (y < 0) return B.BEDROCK;
    if (y >= WH) return B.AIR;
    const cx = x >> CS_BITS;
    const cz = z >> CS_BITS;
    if (cx < 0 || cz < 0 || cx >= WC || cz >= WC) return outsideBlock(y, B.WATER, B.STONE);
    const c = this.data[cx * WC + cz];
    if (!c) return B.BEDROCK; // not loaded yet: treat as solid so nobody falls through
    return c[(((y << CS_BITS) | (z & CS_MASK)) << CS_BITS) | (x & CS_MASK)];
  }

  isLoaded(x: number, z: number): boolean {
    const cx = x >> CS_BITS;
    const cz = z >> CS_BITS;
    if (cx < 0 || cz < 0 || cx >= WC || cz >= WC) return true;
    return this.data[cx * WC + cz] !== null;
  }

  /** Solid for physics: solid blocks, props, and the walls at the world edge. */
  isSolid(x: number, y: number, z: number): boolean {
    if (x < 0 || z < 0 || x >= WORLD_SIZE || z >= WORLD_SIZE) return y < WH + 8;
    if (SOLID[this.getBlock(x, y, z)]) return true;
    return this.propCells.size > 0 && this.propCells.has(cellKey(x, y, z));
  }

  isOpaque(x: number, y: number, z: number): boolean {
    return OPAQUE[this.getBlock(x, y, z)] === 1;
  }

  /**
   * Set a block. Records the edit, updates the local copy, queues the change for the workers
   * and marks every chunk whose mesh can change (neighbours for borders and AO corners).
   */
  setBlock(x: number, y: number, z: number, b: number): number {
    if (y < 0 || y >= WH || x < 0 || z < 0 || x >= WORLD_SIZE || z >= WORLD_SIZE) return -1;
    const cx = x >> CS_BITS;
    const cz = z >> CS_BITS;
    const c = this.data[cx * WC + cz];
    if (!c) return -1;
    const lx = x & CS_MASK;
    const lz = z & CS_MASK;
    const li = (((y << CS_BITS) | lz) << CS_BITS) | lx;
    const old = c[li];
    if (old === b) return old;
    c[li] = b;
    const key = chunkKey(cx, cz);
    let m = this.edits.get(key);
    if (!m) {
      m = new Map();
      this.edits.set(key, m);
    }
    m.set(li, b);
    this.pendingSet.push(x, y, z, b);
    this.markDirty(cx, cz);
    // the smooth surface reads PAD voxels into the neighbours
    const ex = lx < PAD ? -1 : lx >= CS - PAD ? 1 : 0;
    const ez = lz < PAD ? -1 : lz >= CS - PAD ? 1 : 0;
    if (ex) this.markDirty(cx + ex, cz);
    if (ez) this.markDirty(cx, cz + ez);
    if (ex && ez) this.markDirty(cx + ex, cz + ez);
    return old;
  }

  /** Mark a chunk for re-meshing at high priority (e.g. after a prop change). */
  markDirty(cx: number, cz: number): void {
    if (cx < 0 || cz < 0 || cx >= WC || cz >= WC) return;
    const s = this.slots[cx * WC + cz];
    s.ver++;
    s.priority = true;
  }

  /** Send queued block changes to every worker. Called before dispatching mesh jobs. */
  flushEdits(): void {
    if (this.pendingSet.length === 0) return;
    const list = new Int32Array(this.pendingSet);
    this.pendingSet.length = 0;
    for (const w of this.workers) this.post(w, { t: 'set', list });
  }

  // ---------- streaming ----------

  /** Number of chunks within `radius` blocks of (x, z) that have data and a mesh. */
  readiness(x: number, z: number, radius: number): { ready: number; total: number } {
    let ready = 0;
    let total = 0;
    for (const s of this.slots) {
      const d = Math.hypot(x - (s.cx * CS + CS / 2), z - (s.cz * CS + CS / 2));
      if (d > radius) continue;
      total++;
      if (s.hasData && s.applied > 0) ready++;
    }
    return { ready, total };
  }

  update(px: number, pz: number, maxApply: number): void {
    const view = this.viewBlocks;
    // 1. distances + generation requests
    for (const s of this.slots) {
      s.dist = Math.hypot(px - (s.cx * CS + CS / 2), pz - (s.cz * CS + CS / 2));
      if (!s.genSent && s.dist < view + CS * 3) this.requestGen(s);
    }
    this.flushEdits();
    // 2. dispatch mesh jobs: priority (edited) chunks first, then nearest first
    const nW = this.workers.length;
    for (const s of this.slots) {
      if (s.priority && s.inflight < 0 && s.applied > 0 && s.ver > s.applied && this.neighboursSent(s)) {
        this.dispatch(s, true);
      }
    }
    for (;;) {
      let best: Slot | null = null;
      let free = 0;
      for (let i = 0; i < nW; i++) free += Math.max(0, 2 - this.workerLoad[i]);
      if (free <= 0) break;
      for (const s of this.slots) {
        if (s.inflight >= 0 || s.ver <= s.applied || s.dist > view + CS / 2) continue;
        if (!best || s.dist < best.dist) {
          if (this.neighboursSent(s)) best = s;
        }
      }
      if (!best) break;
      this.dispatch(best, false);
    }
    // 3. apply finished meshes (budgeted)
    let applied = 0;
    while (this.results.length && applied < maxApply) {
      this.applyResult(this.results.shift()!);
      applied++;
    }
    // 4. visibility + unloading of far meshes
    for (const s of this.slots) {
      const vis = s.dist < view + CS;
      if (s.opaque) s.opaque.visible = vis;
      if (s.trans) s.trans.visible = vis;
      if (!vis && s.dist > view + CS * 2.5 && (s.opaque || s.trans)) {
        this.disposeMeshes(s);
        s.applied = 0;
        s.ver = Math.max(s.ver, 1);
      }
    }
  }

  private requestGen(s: Slot): void {
    s.genSent = true;
    const e = this.edits.get(chunkKey(s.cx, s.cz));
    let packed: Uint32Array | null = null;
    if (e && e.size) {
      packed = new Uint32Array(e.size);
      let i = 0;
      for (const [li, b] of e) packed[i++] = (li << 8) | b;
    }
    for (let i = 0; i < this.workers.length; i++) {
      this.post(this.workers[i], { t: 'gen', cx: s.cx, cz: s.cz, edits: packed, reply: i === 0 });
    }
  }

  private neighboursSent(s: Slot): boolean {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = s.cx + dx;
        const nz = s.cz + dz;
        if (nx < 0 || nz < 0 || nx >= WC || nz >= WC) continue;
        const n = this.slots[nx * WC + nz];
        if (!n.genSent) {
          this.requestGen(n);
          return false;
        }
      }
    }
    return s.genSent;
  }

  private dispatch(s: Slot, priority: boolean): void {
    let wi = 0;
    for (let i = 1; i < this.workers.length; i++) if (this.workerLoad[i] < this.workerLoad[wi]) wi = i;
    this.workerLoad[wi]++;
    s.inflight = s.ver;
    if (priority) s.priority = false;
    this.post(this.workers[wi], { t: 'mesh', cx: s.cx, cz: s.cz, ver: s.ver });
  }

  private applyResult(m: Extract<FromWorker, { t: 'mesh' }>): void {
    const s = this.slots[m.cx * WC + m.cz];
    if (s.inflight === m.ver) s.inflight = -1;
    if (m.ver < s.applied) return; // stale
    s.applied = m.ver;
    s.minY = m.minY;
    s.maxY = m.maxY;
    s.opaque = this.updateMesh(s, s.opaque, m.opaque, this.mats.opaque, m.minY, m.maxY);
    s.trans = this.updateMesh(s, s.trans, m.trans, this.mats.trans, m.minY, m.maxY);
  }

  private updateMesh(
    s: Slot,
    mesh: THREE.Mesh | null,
    buf: MeshBuffers | null,
    mat: THREE.Material,
    minY: number,
    maxY: number,
  ): THREE.Mesh | null {
    if (!buf) {
      if (mesh) {
        mesh.geometry.dispose();
        this.group.remove(mesh);
      }
      return null;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(buf.pos, 4));
    g.setAttribute('color', new THREE.BufferAttribute(buf.col, 4, true));
    g.setIndex(new THREE.BufferAttribute(buf.idx, 1));
    const cy = (minY + maxY) / 2;
    const hy = (maxY - minY) / 2;
    const h = CS / 2;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(h, cy, h), Math.sqrt(2 * h * h + hy * hy) + 0.5);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(0, minY, 0), new THREE.Vector3(CS, maxY, CS));
    if (mesh) {
      mesh.geometry.dispose();
      mesh.geometry = g;
      return mesh;
    }
    const m = new THREE.Mesh(g, mat);
    if (mat === this.mats.opaque) m.layers.enable(SHADOW_LAYER); // glass and water let the sun through
    m.position.set(s.cx * CS, 0, s.cz * CS);
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    this.group.add(m);
    return m;
  }

  private disposeMeshes(s: Slot): void {
    for (const m of [s.opaque, s.trans]) {
      if (!m) continue;
      m.geometry.dispose();
      this.group.remove(m);
    }
    s.opaque = null;
    s.trans = null;
  }

  /** Counts for the debug overlay. */
  meshCounts(): { chunks: number; visible: number; queued: number } {
    let chunks = 0;
    let visible = 0;
    let queued = 0;
    for (const s of this.slots) {
      if (s.opaque || s.trans) chunks++;
      if ((s.opaque && s.opaque.visible) || (s.trans && s.trans.visible)) visible++;
      if (s.ver > s.applied && s.dist < this.viewBlocks + CS / 2) queued++;
    }
    return { chunks, visible, queued };
  }

  dispose(): void {
    this.disposed = true;
    for (const w of this.workers) w.terminate();
    for (const s of this.slots) this.disposeMeshes(s);
    this.workers = [];
  }

  static emptyChunk(): Uint8Array {
    return new Uint8Array(CHUNK_VOL);
  }
}

/** Key for a world cell (used for prop occupancy). */
export function cellKey(x: number, y: number, z: number): number {
  return (y * WORLD_SIZE + z) * WORLD_SIZE + x;
}
