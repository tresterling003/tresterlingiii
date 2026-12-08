// Geometry builders: merged unit cells (ghost previews, kit icons) and merged boxes (props).
import * as THREE from 'three';
import { BLOCKS } from '../world/blocks';

// face: normal, 4 corners (CCW from outside)
export const BOX_FACES: { n: [number, number, number]; c: [number, number, number][] }[] = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];
const FACES = BOX_FACES;

function hexToRgb(c: number, out: number[]): void {
  out[0] = ((c >> 16) & 255) / 255;
  out[1] = ((c >> 8) & 255) / 255;
  out[2] = (c & 255) / 255;
}

/** Unit cells (block ids) merged into one geometry; faces between cells are dropped. */
export function cellsGeometry(cells: { x: number; y: number; z: number; b: number }[]): THREE.BufferGeometry {
  const K = (x: number, y: number, z: number) => ((x + 512) * 2048 + (y + 512)) * 2048 + (z + 512);
  const occ = new Set<number>();
  for (const c of cells) occ.add(K(c.x, c.y, c.z));
  let faces = 0;
  for (const c of cells) for (let f = 0; f < 6; f++) if (!occ.has(K(c.x + FACES[f].n[0], c.y + FACES[f].n[1], c.z + FACES[f].n[2]))) faces++;
  const pos = new Float32Array(faces * 12);
  const nor = new Float32Array(faces * 12);
  const col = new Float32Array(faces * 12);
  const emi = new Float32Array(faces * 4);
  const idx = faces * 4 > 65535 ? new Uint32Array(faces * 6) : new Uint16Array(faces * 6);
  const rgb = [0, 0, 0];
  let v = 0;
  let i = 0;
  for (const c of cells) {
    const def = BLOCKS[c.b];
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      if (occ.has(K(c.x + F.n[0], c.y + F.n[1], c.z + F.n[2]))) continue;
      hexToRgb(def.colors[f === 2 ? 0 : f === 3 ? 2 : 1], rgb);
      const base = v;
      for (const k of F.c) {
        pos[v * 3] = c.x + k[0];
        pos[v * 3 + 1] = c.y + k[1];
        pos[v * 3 + 2] = c.z + k[2];
        nor[v * 3] = F.n[0];
        nor[v * 3 + 1] = F.n[1];
        nor[v * 3 + 2] = F.n[2];
        col[v * 3] = rgb[0];
        col[v * 3 + 1] = rgb[1];
        col[v * 3 + 2] = rgb[2];
        emi[v] = def.emissive ? 1 : 0;
        v++;
      }
      idx[i++] = base;
      idx[i++] = base + 1;
      idx[i++] = base + 2;
      idx[i++] = base;
      idx[i++] = base + 2;
      idx[i++] = base + 3;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('emissive', new THREE.BufferAttribute(emi, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export interface BoxSpec {
  /** min corner */
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: number;
  emissive?: boolean;
}

/** Axis-aligned boxes merged into one geometry (one draw call per prop type). */
export function boxesGeometry(boxes: BoxSpec[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const emi: number[] = [];
  const idx: number[] = [];
  const rgb = [0, 0, 0];
  for (const b of boxes) {
    hexToRgb(b.color, rgb);
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      // slightly darker bottoms and lighter tops are handled by lighting; keep colour flat
      const base = pos.length / 3;
      for (const k of F.c) {
        pos.push(b.x + k[0] * b.w, b.y + k[1] * b.h, b.z + k[2] * b.d);
        nor.push(F.n[0], F.n[1], F.n[2]);
        col.push(rgb[0], rgb[1], rgb[2]);
        emi.push(b.emissive ? 1 : 0);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return finish(pos, nor, col, emi, idx);
}

function finish(pos: number[], nor: number[], col: number[], emi: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('emissive', new THREE.Float32BufferAttribute(emi, 1));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}
