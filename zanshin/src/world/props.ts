import * as THREE from 'three';
import { G, type SceneryBuilder } from './builder';
import type { Collision } from './collision';
import { Rng } from '../core/rng';
import { gradientMap, makeCanvasTexture } from '../three/toon';

type B = SceneryBuilder;
type C = Collision;

export function groundY(col: C, x: number, z: number) {
  return col.terrain(x, z);
}

// ---------------- vegetation ----------------
export type TreeKind = 'round' | 'pine' | 'blossom' | 'palm' | 'dead' | 'willow';

export function tree(b: B, col: C, x: number, z: number, s: number, kind: TreeKind, color: string, rng: Rng, walkableTop = true) {
  const y = groundY(col, x, z);
  const trunk = kind === 'dead' ? '#3b3440' : kind === 'palm' ? '#8a6a44' : '#6b4a32';
  if (kind === 'pine') {
    b.add(G.cyl6, trunk, [x, y + 1.2 * s, z], [0, 0, 0], [0.25 * s, 2.4 * s, 0.25 * s]);
    for (let i = 0; i < 3; i++) b.add(G.cone, color, [x, y + (2.2 + i * 1.3) * s, z], [0, rng.next() * 3, 0], [(2.0 - i * 0.5) * s, 2.2 * s, (2.0 - i * 0.5) * s], false, 0.12);
    col.addCircle({ x, z, r: 0.35 * s, minY: y - 1, maxY: y + 6 * s, top: false });
    return;
  }
  if (kind === 'palm') {
    let px = x, pz = z, py = y;
    const lean = rng.range(0, Math.PI * 2);
    for (let i = 0; i < 5; i++) {
      b.add(G.cyl6, trunk, [px, py + 0.6 * s, pz], [Math.sin(lean) * 0.15 * i, 0, Math.cos(lean) * 0.15 * i], [0.2 * s * (1 - i * 0.08), 1.25 * s, 0.2 * s * (1 - i * 0.08)]);
      px += Math.cos(lean) * 0.18 * s * i;
      pz -= Math.sin(lean) * 0.18 * s * i;
      py += 1.15 * s;
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      b.add(G.cone4, color, [px + Math.cos(a) * 1.1 * s, py + 0.1, pz + Math.sin(a) * 1.1 * s], [Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3], [0.5 * s, 2.4 * s, 0.12 * s]);
    }
    col.addCircle({ x, z, r: 0.3 * s, minY: y - 1, maxY: y + 6 * s, top: false });
    return;
  }
  if (kind === 'dead') {
    b.add(G.cyl6, trunk, [x, y + 1.5 * s, z], [0, 0, 0], [0.22 * s, 3 * s, 0.22 * s]);
    for (let i = 0; i < 4; i++) {
      const a = rng.range(0, Math.PI * 2);
      b.add(G.cyl6, trunk, [x + Math.cos(a) * 0.5 * s, y + (2.2 + i * 0.4) * s, z + Math.sin(a) * 0.5 * s], [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], [0.08 * s, 1.4 * s, 0.08 * s]);
    }
    col.addCircle({ x, z, r: 0.3 * s, minY: y - 1, maxY: y + 3 * s, top: false });
    return;
  }
  const th = (kind === 'willow' ? 2.6 : 2.2) * s;
  b.add(G.cyl6, trunk, [x, y + th / 2, z], [0, 0, 0], [0.32 * s, th, 0.32 * s]);
  // branches
  b.add(G.cyl6, trunk, [x + 0.4 * s, y + th * 0.85, z], [0, 0, -0.7], [0.12 * s, 1.2 * s, 0.12 * s]);
  b.add(G.cyl6, trunk, [x - 0.3 * s, y + th * 0.9, z + 0.2 * s], [0.4, 0, 0.7], [0.12 * s, 1.1 * s, 0.12 * s]);
  const top = y + th + 1.2 * s;
  const blobs = kind === 'willow' ? 3 : 4;
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2 + rng.next();
    const r = i === 0 ? 0 : 0.95 * s;
    const sz = (i === 0 ? 1.75 : 1.25 + rng.next() * 0.35) * s;
    b.add(G.ico, color, [x + Math.cos(a) * r, top + (i === 0 ? 0.35 * s : rng.range(-0.4, 0.3) * s), z + Math.sin(a) * r], [rng.next(), rng.next(), 0], [sz, sz * (kind === 'willow' ? 1.3 : 0.88), sz], false, 0.18);
  }
  col.addCircle({ x, z, r: 0.38 * s, minY: y - 1, maxY: top - 0.8 * s, top: false });
  if (walkableTop && s > 1.1) col.addCircle({ x, z, r: 1.6 * s, minY: top + 1.2 * s - 0.6, maxY: top + 1.2 * s, top: true });
}

export function rock(b: B, col: C, x: number, z: number, s: number, color: string, rng: Rng, collide = true) {
  const y = groundY(col, x, z);
  b.add(G.dodeca, color, [x, y + s * 0.35, z], [rng.next() * 3, rng.next() * 3, rng.next() * 3], [s * 1.2, s * 0.85, s], false, 0.1);
  if (collide && s > 0.7) col.addCircle({ x, z, r: s * 0.95, minY: y - 1, maxY: y + s * 1.05, top: true });
}

export function grassTuft(b: B, col: C, x: number, z: number, color: string, s = 1) {
  const y = groundY(col, x, z);
  for (let i = 0; i < 3; i++) b.add(G.cone4, color, [x + (i - 1) * 0.18 * s, y + 0.25 * s, z + ((i * 7) % 3 - 1) * 0.12 * s], [0.1 * (i - 1), i, 0.15 * (i - 1)], [0.08 * s, 0.55 * s, 0.08 * s]);
}

export function flowerPatch(b: B, col: C, x: number, z: number, color: string, rng: Rng) {
  for (let i = 0; i < 5; i++) {
    const px = x + rng.range(-1, 1), pz = z + rng.range(-1, 1);
    const y = groundY(col, px, pz);
    b.add(G.sphere, color, [px, y + 0.25, pz], [0, 0, 0], 0.12);
  }
}

// ---------------- buildings ----------------
export interface HouseOpts {
  w: number; d: number; h: number; rot?: number;
  wall: string; roof: string; trim?: string;
  style?: 'flat' | 'gable' | 'curved' | 'dome' | 'slab';
  windows?: boolean; glowWindows?: boolean; tank?: boolean; sign?: string; awning?: string;
  floors?: number; y?: number;
}

export function house(b: B, col: C, x: number, z: number, o: HouseOpts) {
  const rot = o.rot ?? 0;
  const y = o.y ?? Math.min(groundY(col, x - o.w / 2, z), groundY(col, x + o.w / 2, z), groundY(col, x, z - o.d / 2), groundY(col, x, z + o.d / 2)) - 0.2;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const P = (lx: number, ly: number, lz: number): THREE.Vector3Tuple => [x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos];
  const trim = o.trim ?? '#e8e2d4';
  // foundation + body
  b.add(G.box, '#8d8a86', P(0, 0.25, 0), [0, rot, 0], [o.w + 0.3, 0.5, o.d + 0.3]);
  b.add(G.box, o.wall, P(0, o.h / 2 + 0.4, 0), [0, rot, 0], [o.w, o.h, o.d], false, 0.04);
  // trim band between floors
  const floors = o.floors ?? Math.max(1, Math.round(o.h / 3.2));
  for (let f = 1; f < floors; f++) b.add(G.box, trim, P(0, 0.4 + (o.h / floors) * f, 0), [0, rot, 0], [o.w + 0.12, 0.18, o.d + 0.12]);
  // windows on the two long faces
  if (o.windows !== false) {
    const glow = !!o.glowWindows;
    const wc = glow ? '#ffd98a' : '#5b7fa3';
    for (let f = 0; f < floors; f++) {
      const wy = 0.4 + (o.h / floors) * (f + 0.55);
      const n = Math.max(1, Math.floor(o.w / 2.2));
      for (let i = 0; i < n; i++) {
        const lx = -o.w / 2 + (o.w / n) * (i + 0.5);
        for (const s of [1, -1]) {
          b.add(G.box, wc, P(lx, wy, (s * o.d) / 2 + s * 0.03), [0, rot, 0], [0.8, 0.9, 0.06], glow && (i + f) % 3 !== 0);
          b.add(G.box, trim, P(lx, wy - 0.5, (s * o.d) / 2 + s * 0.06), [0, rot, 0], [0.95, 0.1, 0.12]);
        }
      }
    }
  }
  // door
  b.add(G.box, '#4a3526', P(0, 1.3, o.d / 2 + 0.03), [0, rot, 0], [1.1, 1.9, 0.08]);
  if (o.awning) b.add(G.box, o.awning, P(0, 2.6, o.d / 2 + 0.6), [-0.35, rot, 0], [Math.min(o.w, 3.4), 0.1, 1.3]);
  const top = y + o.h + 0.4;
  const style = o.style ?? 'flat';
  if (style === 'flat') {
    b.add(G.box, o.roof, P(0, o.h + 0.55, 0), [0, rot, 0], [o.w + 0.4, 0.3, o.d + 0.4]);
    b.add(G.box, o.roof, P(0, o.h + 0.85, o.d / 2 + 0.1), [0, rot, 0], [o.w + 0.4, 0.4, 0.2]);
    b.add(G.box, o.roof, P(0, o.h + 0.85, -o.d / 2 - 0.1), [0, rot, 0], [o.w + 0.4, 0.4, 0.2]);
    if (o.tank) {
      b.add(G.cyl, '#cfd6dc', P(o.w * 0.25, o.h + 1.6, -o.d * 0.15), [0, 0, 0], [0.8, 1.4, 0.8]);
      for (const lx of [-0.5, 0.5]) b.add(G.box, '#7d7d84', P(o.w * 0.25 + lx, o.h + 0.9, -o.d * 0.15), [0, 0, 0], [0.08, 0.6, 0.08]);
    }
    col.addBoxAt(x, z, o.w + 0.4, o.d + 0.4, y - 1, top + 0.3, rot, true);
  } else if (style === 'gable' || style === 'curved') {
    b.add(G.prism, o.roof, P(0, o.h + 0.4, 0), [0, rot + Math.PI / 2, 0], [o.d + 1.2, Math.min(o.w, o.d) * 0.45, o.w + 0.9]);
    if (style === 'curved') {
      // upturned eaves
      for (const s of [1, -1]) b.add(G.box, o.roof, P(s * (o.w / 2 + 0.5), o.h + 0.55, 0), [0, rot, s * 0.35], [0.5, 0.12, o.d + 1.2]);
    }
    b.add(G.box, trim, P(0, o.h + 0.42 + Math.min(o.w, o.d) * 0.45, 0), [0, rot, 0], [0.25, 0.2, o.w + 1]);
    col.addBoxAt(x, z, o.w, o.d, y - 1, top, rot, true);
  } else if (style === 'dome') {
    const r = Math.min(o.w, o.d) / 2;
    b.add(G.dome, o.roof, P(0, o.h + 0.4, 0), [0, 0, 0], [r * 1.05, r * 0.8, r * 1.05]);
    col.addBoxAt(x, z, o.w, o.d, y - 1, top, rot, true);
  } else {
    b.add(G.box, o.roof, P(0, o.h + 0.5, 0), [0, rot, 0], [o.w + 0.2, 0.2, o.d + 0.2]);
    col.addBoxAt(x, z, o.w + 0.2, o.d + 0.2, y - 1, top + 0.2, rot, true);
  }
  if (o.sign) b.add(G.box, o.sign, P(0, o.h * 0.75 + 0.4, o.d / 2 + 0.15), [0, rot, 0], [Math.min(o.w * 0.7, 4), 0.8, 0.1]);
  return top;
}

/** Stacked cylinders with coloured bands (round civic buildings). */
export function roundTower(b: B, col: C, x: number, z: number, r: number, h: number, bands: string[], cap: 'dome' | 'cone' | 'flat' = 'dome', capColor = '#d84a3a') {
  const y = groundY(col, x, z) - 0.2;
  const n = bands.length;
  for (let i = 0; i < n; i++) {
    const rr = r * (1 - i * 0.06);
    b.add(G.cyl20, bands[i], [x, y + (h / n) * (i + 0.5), z], [0, 0, 0], [rr, h / n, rr]);
    b.add(G.cyl20, '#e8e2d4', [x, y + (h / n) * (i + 1), z], [0, 0, 0], [rr + 0.15, 0.2, rr + 0.15]);
    // window ring
    const wn = Math.floor(rr * 2.2);
    for (let k = 0; k < wn; k++) {
      const a = (k / wn) * Math.PI * 2;
      b.add(G.box, '#5b7fa3', [x + Math.cos(a) * (rr + 0.02), y + (h / n) * (i + 0.55), z + Math.sin(a) * (rr + 0.02)], [0, -a, 0], [0.08, 0.8, 0.7]);
    }
  }
  const top = y + h;
  const rt = r * (1 - (n - 1) * 0.06);
  if (cap === 'dome') b.add(G.dome, capColor, [x, top, z], [0, 0, 0], [rt * 1.02, rt * 0.6, rt * 1.02]);
  else if (cap === 'cone') b.add(G.cone12, capColor, [x, top + rt * 0.9, z], [0, 0, 0], [rt * 1.05, rt * 1.8, rt * 1.05]);
  else b.add(G.cyl20, capColor, [x, top + 0.15, z], [0, 0, 0], [rt + 0.3, 0.3, rt + 0.3]);
  col.addCircle({ x, z, r: r + 0.1, minY: y - 1, maxY: cap === 'flat' ? top + 0.3 : top, top: true });
  return top;
}

export function pagoda(b: B, col: C, x: number, z: number, tiers: number, size: number, wall: string, roof: string, trim = '#f2e6c8') {
  const y = groundY(col, x, z) - 0.2;
  b.add(G.box, '#9a958c', [x, y + 0.6, z], [0, 0, 0], [size + 3, 1.2, size + 3]);
  let cy = y + 1.2;
  let s = size;
  for (let i = 0; i < tiers; i++) {
    const h = 3.2 - i * 0.25;
    b.add(G.box, wall, [x, cy + h / 2, z], [0, 0, 0], [s, h, s]);
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      b.add(G.box, '#3a2a20', [x + Math.sin(a) * (s / 2 + 0.03), cy + h * 0.55, z + Math.cos(a) * (s / 2 + 0.03)], [0, a, 0], [s * 0.5, h * 0.45, 0.06]);
    }
    cy += h;
    // flared roof: flat slab + four sloped skirts with upturned corners
    b.add(G.box, roof, [x, cy + 0.15, z], [0, 0, 0], [s + 3, 0.3, s + 3]);
    b.add(G.cone4, roof, [x, cy + 0.9, z], [0, Math.PI / 4, 0], [(s + 3) * 0.72, 1.6, (s + 3) * 0.72]);
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.add(G.cone4, trim, [x + dx * (s / 2 + 1.4), cy + 0.45, z + dz * (s / 2 + 1.4)], [0, 0, 0], [0.18, 0.7, 0.18]);
    cy += 1.0;
    s *= 0.78;
  }
  b.add(G.cyl6, '#c9a640', [x, cy + 1.6, z], [0, 0, 0], [0.12, 3.2, 0.12]);
  for (let i = 0; i < 5; i++) b.add(G.torus, '#c9a640', [x, cy + 0.6 + i * 0.45, z], [Math.PI / 2, 0, 0], [0.35, 0.35, 0.35]);
  col.addBoxAt(x, z, size + 3, size + 3, y - 1, y + 1.2, 0, true);
  col.addBoxAt(x, z, size, size, y - 1, cy - 1, 0, true);
  return cy;
}

export function wallRing(b: B, col: C, cx: number, cz: number, radius: number, height: number, thick: number, color: string, gaps: [number, number][], segLen = 6) {
  const n = Math.floor((Math.PI * 2 * radius) / segLen);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let skip = false;
    for (const [g0, g1] of gaps) if (a >= g0 && a <= g1) skip = true;
    if (skip) continue;
    const x = cx + Math.cos(a) * radius, z = cz + Math.sin(a) * radius;
    const y = Math.min(col.terrain(x, z), col.terrain(x + Math.sin(a) * 2, z - Math.cos(a) * 2)) - 0.5;
    const len = (Math.PI * 2 * radius) / n + 0.4;
    b.add(G.box, color, [x, y + height / 2, z], [0, -a + Math.PI / 2, 0], [len, height, thick], false, 0.05);
    b.add(G.box, '#7a3328', [x, y + height + 0.25, z], [0, -a + Math.PI / 2, 0], [len + 0.2, 0.5, thick + 0.6]);
    col.addBoxAt(x, z, len * 0.9, thick, y - 2, y + height + 0.5, -a + Math.PI / 2, true);
  }
}

/** Great gate with painted doors (doors are their own textured meshes). */
export function greatGate(b: B, col: C, parent: THREE.Object3D, x: number, z: number, rot: number, width = 14, height = 13, color = '#4f9a6a') {
  const y = col.terrain(x, z) - 0.2;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const P = (lx: number, ly: number, lz: number): THREE.Vector3Tuple => [x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos];
  for (const s of [-1, 1]) {
    b.add(G.box, '#7a8a90', P(s * (width / 2 + 1.5), height / 2, 0), [0, rot, 0], [3, height, 4]);
    col.addBoxAt(P(s * (width / 2 + 1.5), 0, 0)[0], P(s * (width / 2 + 1.5), 0, 0)[2], 3.4, 4.4, y - 1, y + height, rot, true);
  }
  b.add(G.box, '#7a8a90', P(0, height + 0.8, 0), [0, rot, 0], [width + 6, 1.6, 4.4]);
  b.add(G.box, '#a33a2c', P(0, height + 1.9, 0), [0, rot, 0], [width + 7, 0.6, 5]);
  col.addBoxAt(x, z, width + 6, 4.4, y + height, y + height + 2.2, rot, true);
  // doors (open, swung inward)
  const doorTex = (glyph: string) =>
    makeCanvasTexture(256, 512, (g) => {
      g.fillStyle = color;
      g.fillRect(0, 0, 256, 512);
      g.strokeStyle = 'rgba(0,0,0,0.25)';
      g.lineWidth = 6;
      g.strokeRect(12, 12, 232, 488);
      g.fillStyle = '#c2262e';
      g.font = 'bold 190px serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(glyph, 128, 230);
    });
  const mats = ['守', '心'].map((gl) => new THREE.MeshToonMaterial({ map: doorTex(gl), gradientMap: gradientMap() }));
  for (const s of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(width / 2, height - 1, 0.5), [mats[0], mats[0], mats[0], mats[0], mats[s < 0 ? 0 : 1], mats[s < 0 ? 0 : 1]]);
    const hinge = P(s * (width / 2), 0, -1);
    door.geometry.translate(-s * width / 4, (height - 1) / 2, 0);
    door.position.set(hinge[0], y, hinge[2]);
    door.rotation.y = rot + s * 1.25;
    door.castShadow = true;
    parent.add(door);
  }
}

export function torii(b: B, col: C, x: number, z: number, rot: number, s: number, color = '#d8352a') {
  const y = col.terrain(x, z);
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const P = (lx: number, ly: number): THREE.Vector3Tuple => [x + lx * cos, y + ly, z - lx * sin];
  for (const side of [-1, 1]) {
    b.add(G.cyl, color, P(side * 2.2 * s, 2.6 * s), [0, 0, 0], [0.25 * s, 5.2 * s, 0.25 * s]);
    col.addCircle({ x: P(side * 2.2 * s, 0)[0], z: P(side * 2.2 * s, 0)[2], r: 0.3 * s, minY: y - 1, maxY: y + 5.2 * s, top: false });
  }
  b.add(G.box, '#1b1b22', P(0, 5.5 * s), [0, rot, 0], [6.4 * s, 0.4 * s, 0.6 * s]);
  b.add(G.box, color, P(0, 5.1 * s), [0, rot, 0], [5.8 * s, 0.35 * s, 0.45 * s]);
  b.add(G.box, color, P(0, 4.2 * s), [0, rot, 0], [5.0 * s, 0.25 * s, 0.3 * s]);
}

export function stall(b: B, col: C, x: number, z: number, rot: number, awning: string, goods: string[]) {
  const y = col.terrain(x, z);
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const P = (lx: number, ly: number, lz: number): THREE.Vector3Tuple => [x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos];
  b.add(G.box, '#8a5a34', P(0, 0.5, 0), [0, rot, 0], [3, 1, 1.4]);
  for (const [lx, lz] of [[-1.4, -0.6], [1.4, -0.6], [-1.4, 0.6], [1.4, 0.6]]) b.add(G.box, '#5a3a22', P(lx, 1.3, lz), [0, rot, 0], [0.1, 2.6, 0.1]);
  b.add(G.box, awning, P(0, 2.7, 0.2), [0.25, rot, 0], [3.4, 0.12, 2.2]);
  b.add(G.box, '#f2efe8', P(0, 2.62, 0.2), [0.25, rot, 0], [3.42, 0.1, 0.4]);
  goods.forEach((c, i) => b.add(G.sphere, c, P(-1 + i * 0.5, 1.15, 0.2), [0, 0, 0], 0.18));
  col.addBoxAt(x, z, 3.2, 1.6, y - 1, y + 1.05, rot, true);
}

export function lanternString(b: B, a: THREE.Vector3, c: THREE.Vector3, n: number, color: string, sag = 1) {
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const p = new THREE.Vector3().lerpVectors(a, c, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    b.add(G.sphere, color, [p.x, p.y, p.z], [0, 0, 0], [0.28, 0.36, 0.28], true);
    b.add(G.cyl6, '#222', [p.x, p.y + 0.36, p.z], [0, 0, 0], [0.12, 0.1, 0.12]);
  }
  const mid = new THREE.Vector3().lerpVectors(a, c, 0.5);
  const len = a.distanceTo(c);
  const dir = new THREE.Vector3().subVectors(c, a);
  b.add(G.box, '#2a2a2a', [mid.x, mid.y - sag * 0.6, mid.z], [0, -Math.atan2(dir.z, dir.x), 0], [len, 0.03, 0.03]);
}

export function lampPost(b: B, col: C, x: number, z: number, color = '#ffe3a8', h = 5) {
  const y = col.terrain(x, z);
  b.add(G.cyl6, '#2a2a33', [x, y + h / 2, z], [0, 0, 0], [0.1, h, 0.1]);
  b.add(G.box, '#2a2a33', [x + 0.5, y + h, z], [0, 0, 0], [1.1, 0.1, 0.12]);
  b.add(G.sphere, color, [x + 1, y + h - 0.2, z], [0, 0, 0], [0.25, 0.18, 0.25], true);
  col.addCircle({ x, z, r: 0.15, minY: y - 1, maxY: y + h, top: false });
}

export function fence(b: B, col: C, x1: number, z1: number, x2: number, z2: number, color = '#8a6a44', h = 1.2, chain = false) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.max(1, Math.round(len / 2));
  const yaw = -Math.atan2(z2 - z1, x2 - x1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
    const y = col.terrain(x, z);
    b.add(G.box, color, [x, y + h / 2, z], [0, yaw, 0], [0.14, h, 0.14]);
  }
  const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
  const my = col.terrain(mx, mz);
  if (chain) b.add(G.box, '#9aa0a8', [mx, my + h * 0.55, mz], [0, yaw, 0], [len, h * 0.85, 0.03]);
  else for (const fy of [0.45, 0.9]) b.add(G.box, color, [mx, my + h * fy, mz], [0, yaw, 0], [len, 0.1, 0.08]);
  const cx = Math.abs(Math.cos(yaw)), sx = Math.abs(Math.sin(yaw));
  col.addBox({ minX: Math.min(x1, x2) - 0.15 - sx * 0.1, maxX: Math.max(x1, x2) + 0.15 + sx * 0.1, minZ: Math.min(z1, z2) - 0.15 - cx * 0.1, maxZ: Math.max(z1, z2) + 0.15 + cx * 0.1, minY: my - 1, maxY: my + h, top: false });
}

export function bridge(b: B, col: C, x: number, z: number, len: number, rot: number, width: number, y: number, color = '#a0522d') {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const P = (lx: number, ly: number, lz: number): THREE.Vector3Tuple => [x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos];
  b.add(G.box, color, P(0, 0, 0), [0, rot, 0], [len, 0.4, width]);
  for (const s of [-1, 1]) {
    b.add(G.box, '#c8452f', P(0, 1.0, (s * width) / 2), [0, rot, 0], [len, 0.15, 0.15]);
    for (let i = 0; i <= 6; i++) b.add(G.box, '#c8452f', P(-len / 2 + (len / 6) * i, 0.55, (s * width) / 2), [0, rot, 0], [0.18, 1.0, 0.18]);
  }
  col.addBoxAt(x, z, len, width, y - 0.4, y + 0.2, rot, true);
}

export function stairs(b: B, col: C, x: number, z: number, rot: number, steps: number, stepH: number, stepD: number, width: number, color = '#9a958c', y0?: number) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const base = y0 ?? col.terrain(x, z);
  for (let i = 0; i < steps; i++) {
    const lz = i * stepD;
    const px = x + lz * sin, pz = z + lz * cos;
    const top = base + (i + 1) * stepH;
    const bottom = Math.min(base, col.terrain(px, pz)) - 1;
    b.add(G.box, color, [px, (top + bottom) / 2, pz], [0, rot, 0], [width, top - bottom, stepD + 0.02], false, 0.05);
    col.addBoxAt(px, pz, width, stepD, bottom, top, rot, true);
  }
}

export function statue(b: B, col: C, x: number, z: number, s: number, stone = '#a8a4a0') {
  const y = col.terrain(x, z);
  b.add(G.box, '#6e6a66', [x, y + 0.8 * s, z], [0, 0, 0], [3 * s, 1.6 * s, 3 * s]);
  b.add(G.box, stone, [x, y + 3.2 * s, z], [0, 0, 0], [1.4 * s, 3.2 * s, 1 * s]);
  b.add(G.sphere, stone, [x, y + 5.3 * s, z], [0, 0, 0], 0.75 * s);
  b.add(G.cone, stone, [x, y + 6.3 * s, z], [0, 0, 0], [0.6 * s, 1.2 * s, 0.6 * s]);
  col.addBoxAt(x, z, 3 * s, 3 * s, y - 1, y + 1.6 * s, 0, true);
  col.addCircle({ x, z, r: 0.9 * s, minY: y, maxY: y + 6.9 * s, top: true });
}

/** Dark high-rise with a glowing window grid (Rainspire). */
export function tower(b: B, col: C, x: number, z: number, w: number, d: number, h: number, color: string, rng: Rng, glowColors = ['#ffcf7a', '#9b7bff', '#5fd0ff']) {
  const y = col.terrain(x, z) - 0.3;
  b.add(G.box, color, [x, y + h / 2, z], [0, 0, 0], [w, h, d], false, 0.06);
  const floors = Math.floor(h / 3);
  const cols = Math.max(1, Math.floor(w / 2.4));
  const colsD = Math.max(1, Math.floor(d / 2.4));
  for (let f = 1; f < floors; f++) {
    for (let i = 0; i < Math.max(cols, colsD); i++) {
      if (rng.next() < 0.35) continue;
      const glow = rng.next() < 0.55;
      const c = glow ? rng.pick(glowColors) : '#2a2a3c';
      const wy = y + f * 3;
      if (i < cols) {
        const lx = -w / 2 + (w / cols) * (i + 0.5);
        b.add(G.box, c, [x + lx, wy, z + d / 2 + 0.04], [0, 0, 0], [1.1, 1.4, 0.06], glow);
        if (rng.next() < 0.6) b.add(G.box, rng.pick(glowColors), [x + lx, wy, z - d / 2 - 0.04], [0, 0, 0], [1.1, 1.4, 0.06], rng.next() < 0.5);
      }
      if (i < colsD) {
        const lz = -d / 2 + (d / colsD) * (i + 0.5);
        if (rng.next() < 0.6) b.add(G.box, c, [x + w / 2 + 0.04, wy, z + lz], [0, 0, 0], [0.06, 1.4, 1.1], glow);
        if (rng.next() < 0.6) b.add(G.box, c, [x - w / 2 - 0.04, wy, z + lz], [0, 0, 0], [0.06, 1.4, 1.1], glow && rng.next() < 0.5);
      }
    }
  }
  // rooftop clutter
  b.add(G.box, '#1d1d28', [x, y + h + 0.4, z], [0, 0, 0], [w + 0.3, 0.8, d + 0.3]);
  if (rng.next() < 0.6) b.add(G.cyl, '#3a3a48', [x + w * 0.2, y + h + 1.6, z - d * 0.2], [0, 0, 0], [0.9, 2, 0.9]);
  if (rng.next() < 0.4) b.add(G.box, rng.pick(glowColors), [x, y + h + 2.2, z + d / 2], [0, 0, 0], [w * 0.6, 1.2, 0.2], true);
  col.addBoxAt(x, z, w + 0.3, d + 0.3, y - 1, y + h + 0.8, 0, true);
  return y + h + 0.8;
}
