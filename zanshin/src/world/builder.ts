import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { envMaterial, glowMaterial } from '../three/toon';
import type { Heightfield } from './collision';

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const col = new THREE.Color();

const CHUNK = 90;

/** Collects coloured primitives and merges them into chunked meshes (very few draw calls). */
export class SceneryBuilder {
  private buckets = new Map<string, THREE.BufferGeometry[]>();
  tris = 0;

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, pos: THREE.Vector3Tuple, rot: THREE.Vector3Tuple = [0, 0, 0], scale: THREE.Vector3Tuple | number = 1, glow = false, jitter = 0) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    tmpE.set(rot[0], rot[1], rot[2]);
    tmpQ.setFromEuler(tmpE);
    const s = typeof scale === 'number' ? tmpS.set(scale, scale, scale) : tmpS.set(scale[0], scale[1], scale[2]);
    tmpM.compose(tmpP.set(pos[0], pos[1], pos[2]), tmpQ, s);
    g.applyMatrix4(tmpM);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    col.set(color);
    for (let i = 0; i < n; i++) {
      let r = col.r, gg = col.g, b = col.b;
      if (jitter) {
        const j = 1 + (Math.sin(i * 12.9898 + pos[0] * 3.1 + pos[2] * 7.7) * 0.5) * jitter;
        r *= j; gg *= j; b *= j;
      }
      c[i * 3] = r; c[i * 3 + 1] = gg; c[i * 3 + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const key = `${Math.floor(pos[0] / CHUNK)},${Math.floor(pos[2] / CHUNK)},${glow ? 1 : 0}`;
    let arr = this.buckets.get(key);
    if (!arr) this.buckets.set(key, (arr = []));
    arr.push(g);
    this.tris += n / 3;
  }

  build(parent: THREE.Object3D, shadows: boolean) {
    for (const [key, geos] of this.buckets) {
      const glow = key.endsWith(',1');
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, glow ? glowMaterial() : envMaterial());
      m.castShadow = shadows && !glow;
      m.receiveShadow = shadows;
      parent.add(m);
    }
    this.buckets.clear();
  }
}

/** Builds the terrain mesh with per-vertex colours; triangulation matches Heightfield.heightAt. */
export function terrainMesh(hf: Heightfield, color: (x: number, z: number, h: number, slope: number) => THREE.ColorRepresentation): THREE.Mesh {
  const r = hf.res;
  const pos = new Float32Array(r * r * 3);
  const cols = new Float32Array(r * r * 3);
  const n = new THREE.Vector3();
  for (let j = 0; j < r; j++) {
    for (let i = 0; i < r; i++) {
      const k = j * r + i;
      const x = -hf.size / 2 + i * hf.cell, z = -hf.size / 2 + j * hf.cell;
      const h = hf.h[k];
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      hf.normalAt(x, z, n);
      col.set(color(x, z, h, 1 - n.y));
      // subtle checker variation gives the ground a painted feel
      const v = 1 + Math.sin(x * 0.37 + z * 0.21) * 0.035 + Math.sin(x * 0.11 - z * 0.17) * 0.04;
      cols[k * 3] = col.r * v; cols[k * 3 + 1] = col.g * v; cols[k * 3 + 2] = col.b * v;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < r - 1; j++) {
    for (let i = 0; i < r - 1; i++) {
      const a = j * r + i, d = a + 1, b = a + r, c = b + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, envMaterial());
  m.receiveShadow = true;
  return m;
}

// Shared primitive geometries (cloned on add)
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cyl20: new THREE.CylinderGeometry(1, 1, 1, 20),
  cone: new THREE.ConeGeometry(1, 1, 8),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  cone12: new THREE.ConeGeometry(1, 1, 12),
  sphere: new THREE.SphereGeometry(1, 10, 8),
  ico: new THREE.IcosahedronGeometry(1, 1),
  ico0: new THREE.IcosahedronGeometry(1, 0),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
  dome: new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  torus: new THREE.TorusGeometry(1, 0.12, 6, 20),
  plane: new THREE.PlaneGeometry(1, 1),
  prism: (() => {
    // triangular prism for gable roofs: ridge along X
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0);
    s.lineTo(0.5, 0);
    s.lineTo(0, 1);
    s.lineTo(-0.5, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    g.translate(0, 0, -0.5);
    g.rotateY(Math.PI / 2);
    return g;
  })(),
};
