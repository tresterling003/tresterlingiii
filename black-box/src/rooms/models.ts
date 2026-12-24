import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Materials } from '../engine/materials';

/** CC0 scanned models (Poly Haven), loaded once per visit. Each room lights its own copies. */
const cache = new Map<string, Promise<THREE.Group>>();
export class Models {
  private got = new Map<string, THREE.Group>();
  static async load(base: string, names: string[], tick: () => void = () => {}) {
    const m = new Models(), L = new GLTFLoader();
    await Promise.all(names.map(async n => { if (!cache.has(n)) cache.set(n, L.loadAsync(`${base}models/${n}.glb`).then(g => g.scene)); const s = await cache.get(n)!; m.got.set(n, s); tick(); }));
    return m;
  }
  /** The loaded original, for fixed scenery. */
  raw(name: string) { const g = this.got.get(name); if (!g) throw new Error(`Model ${name} was not loaded for this room`); return g; }
  make(name: string, mats: Materials): THREE.Group {
    const g = this.raw(name).clone(true), seen = new Map<THREE.Material, THREE.Material>();
    // Leaving a room frees its graphics memory; three.js uploads the original again if it is needed later.
    g.traverse(o => { if (o instanceof THREE.Mesh) { const src = o.material as THREE.MeshStandardMaterial; let m = seen.get(src); if (!m) { m = mats.wire(src.clone(), 'probe'); seen.set(src, m); } o.material = m; } });
    return g;
  }
}
