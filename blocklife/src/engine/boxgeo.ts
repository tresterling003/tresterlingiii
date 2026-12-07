// Geometry builders: merged unit cells (ghost previews, kit icons) and merged boxes (props).
import * as THREE from 'three';
import { BLOCKS } from '../world/blocks';

// face: normal, 4 corners (CCW from outside)
const FACES: { n: [number, number, number]; c: [number, number, number][] }[] = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

function hexToRgb(c: number, out: number[]): void {
  out[0] = ((c >> 16) & 255) / 255;
  out[1] = ((c >> 8) & 255) / 255;
  out[2] = (c & 255) / 255;
}

/** Unit cells (block ids) merged into one geometry; faces between cells are dropped. */
export function cellsGeometry(cells: { x: number; y: number; z: number; b: number }[]): THREE.BufferGeometry {
  const occ = new Set<string>();
  for (const c of cells) occ.add(`${c.x},${c.y},${c.z}`);
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const emi: number[] = [];
  const idx: number[] = [];
  const rgb = [0, 0, 0];
  for (const c of cells) {
    const def = BLOCKS[c.b];
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      if (occ.has(`${c.x + F.n[0]},${c.y + F.n[1]},${c.z + F.n[2]}`)) continue;
      hexToRgb(def.colors[f === 2 ? 0 : f === 3 ? 2 : 1], rgb);
      const base = pos.length / 3;
      for (const k of F.c) {
        pos.push(c.x + k[0], c.y + k[1], c.z + k[2]);
        nor.push(F.n[0], F.n[1], F.n[2]);
        col.push(rgb[0], rgb[1], rgb[2]);
        emi.push(def.emissive ? 1 : 0);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return finish(pos, nor, col, emi, idx);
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
