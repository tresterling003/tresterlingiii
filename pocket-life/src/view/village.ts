import * as THREE from 'three';
import { SKIN, TILE, glassMaterial, matter } from './look';
import { Rng } from '../sim/rng';
import { PIER, type Road } from '../sim/town';
import type { Entity } from '../sim/types';
import type { World } from '../sim/world';
import { Geo, blob, snowy } from './geo';

const WALLS = ['#f1e4c8', '#e6c9a0', '#c9d3c0', '#e9b89a', '#b9cbd0', '#f3efe4', '#d8a98a', '#dcd2a6'];
const ROOFS = ['#b4553c', '#8f4a3c', '#5f6b75', '#7a5b48', '#4f6d6a', '#a8663f'];
const DOORS = ['#3f6f73', '#c0503a', '#d9a23c', '#4c5f8a', '#5b7a4a', '#7b4d68'];
const TRIM = '#fbf6ea', STONE = '#a9a091', WOOD = '#8a6547', DARK = '#4a3b31';
const GLASS_DAY = new THREE.Color('#5d7f8c'), GLASS_LIT = new THREE.Color('#ffc772');

/** Two geometries per building: solid parts, and window panes that can light up. */
interface Kit { g: Geo; panes: Geo; rng: Rng; openings: Opening[] }
/** A window in a wall, in the building's own frame, so the room inside can be cut to match. */
export interface Opening { x: number; y: number; z: number; ry: number; w: number; h: number }

/** Window on a wall facing `ry` (0 = front). Origin is the middle of the pane. */
function windowAt(k: Kit, x: number, y: number, z: number, ry: number, w: number, h: number, shutter?: string, flowers = false): void {
  const s = Math.sin(ry), c = Math.cos(ry), at = (dx: number, dy: number, dz: number) => ({ x: x + dx * c + dz * s, y: y + dy, z: z - dx * s + dz * c, ry });
  const box = (bw: number, bh: number, bd: number, col: string, dx: number, dy: number, dz: number) => k.g.add(new THREE.BoxGeometry(bw, bh, bd), col, at(dx, dy, dz));
  // One-sided glass: solid from the street, clear from indoors.
  k.panes.add(new THREE.PlaneGeometry(w, h), '#ffffff', at(0, 0, 0.05));
  k.openings.push({ x, y, z, ry, w, h });
  box(w + 0.24, 0.13, 0.16, TRIM, 0, h / 2 + 0.06, 0.05); box(w + 0.36, 0.13, 0.28, TRIM, 0, -h / 2 - 0.06, 0.1);
  box(0.12, h, 0.16, TRIM, -w / 2 - 0.06, 0, 0.05); box(0.12, h, 0.16, TRIM, w / 2 + 0.06, 0, 0.05);
  box(0.06, h, 0.1, TRIM, 0, 0, 0.06); box(w, 0.06, 0.1, TRIM, 0, h * 0.12, 0.06);
  if (shutter) for (const side of [-1, 1]) { box(w * 0.42, h + 0.1, 0.08, shutter, side * (w * 0.71 + 0.14), 0, 0.05); }
  if (flowers) {
    box(w + 0.2, 0.24, 0.3, WOOD, 0, -h / 2 - 0.26, 0.2);
    for (let i = 0; i < 5; i++) k.g.add(new THREE.IcosahedronGeometry(0.13, 0), ['#e2705f', '#f2b84b', '#f6a6bd', '#fff4d6', '#7ba64b'][k.rng.int(5)]!, at((i - 2) * w * 0.2, -h / 2 - 0.09, 0.22));
  }
}

/** Pitched roof with layered shingles and closed gable ends. The ridge runs along x unless turned. */
function gable(k: Kit, w: number, d: number, y: number, rise: number, roof: string, wall: string, turn = false, cx = 0, cz = 0): void {
  const [len, span] = turn ? [d, w] : [w, d], ry = turn ? Math.PI / 2 : 0, run = span / 2 + 0.45, slope = Math.hypot(run, rise * (run / (span / 2)));
  const pitch = Math.atan2(rise, span / 2), base = k.g.base.clone();
  k.g.base = base.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(cx, y, cz));
  const tri = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, rise)]);
  k.g.add(new THREE.ExtrudeGeometry(tri, { depth: len, bevelEnabled: false }), wall, { x: -len / 2, ry: Math.PI / 2 });
  const c = new THREE.Color(roof), rows = 5;
  for (const side of [-1, 1]) for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows, px = side * Math.cos(pitch) * slope * t, py = rise - Math.sin(pitch) * slope * t;
    k.g.add(new THREE.BoxGeometry(len + 0.7, 0.13, slope / rows + 0.13), c.clone().multiplyScalar(0.9 + ((i * 3 + (side > 0 ? 1 : 0)) % 4) * 0.06), { y: py + 0.12, z: px, rx: side * pitch + side * 0.045, skin: SKIN.roof });
  }
  k.g.box(len + 0.74, 0.16, 0.26, c.clone().multiplyScalar(0.75), 0, rise + 0.2, 0);
  k.g.base = base;
}
function awning(k: Kit, w: number, y: number, z: number, a: string, b: string): void {
  const n = Math.round(w / 0.62), sw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + sw * (i + 0.5), c = i % 2 ? a : b;
    k.g.box(sw, 0.07, 1.5, c, x, y, z + 0.68, { rx: 0.42 });
    k.g.add(new THREE.CylinderGeometry(sw / 2, sw / 2, 0.06, 8, 1, false, 0, Math.PI), c, { x, y: y - 0.31, z: z + 1.37, rx: Math.PI / 2, rz: 0, ry: 0, sz: -1 });
  }
}
function door(k: Kit, z: number, color: string, y = 0.35): void {
  const { g } = k;
  g.box(1.5, 2.45, 0.16, TRIM, 0, y + 1.2, z).box(1.12, 2.2, 0.2, color, 0, y + 1.1, z + 0.03).ball(0.07, '#e5bd5a', 0.4, y + 1.05, z + 0.18, 0);
  k.panes.add(new THREE.PlaneGeometry(0.7, 0.45), '#ffffff', { y: y + 1.75, z: z + 0.16 });
  g.box(1.9, 0.2, 0.9, STONE, 0, y - 0.12, z + 0.45).box(1.5, 0.12, 0.8, STONE, 0, 0.06, z + 1.2);
}

function house(k: Kit, w: number, d: number): void {
  const { g, rng } = k, wall = rng.pick(WALLS), roof = rng.pick(ROOFS), made = [SKIN.siding, SKIN.plaster, SKIN.brick, SKIN.siding, SKIN.plaster][(roof.charCodeAt(2) + wall.charCodeAt(4) + Math.round(w * 10)) % 5]!, dc = rng.pick(DOORS), bw = w - 1, bd = d - 1.4, z0 = -0.4, tall = rng.chance(0.55), H = tall ? 5.3 : 3.1, front = z0 + bd / 2;
  g.wear(wall, made).wear(roof, SKIN.roof);
  g.box(bw + 0.25, 1.4, bd + 0.25, STONE, 0, -0.35, z0).box(bw, H, bd, wall, 0, 0.35 + H / 2, z0, { shade: [0.88, 1.03] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(0.2, H, 0.2, TRIM, x * bw / 2, 0.35 + H / 2, z0 + z * bd / 2);
  const turn = rng.chance(0.4);
  gable(k, bw, bd, 0.35 + H, turn ? 2.5 : 2.1, roof, wall, turn, 0, z0);
  door(k, front + 0.05, dc);
  const sh = rng.chance(0.6) ? dc : undefined;
  for (const x of [-1, 1]) windowAt(k, x * bw * 0.32, 1.95, front, 0, 1.15, 1.3, sh, true);
  if (tall) for (const x of [-1, 0, 1]) windowAt(k, x * bw * 0.32, 4.45, front, 0, 1, 1.15, x ? sh : undefined);
  else if (turn) windowAt(k, 0, 4.5, front, 0, 0.8, 0.8);
  for (const side of [-1, 1]) {
    windowAt(k, side * bw / 2, 1.95, z0, (side * Math.PI) / 2, 1.2, 1.3);
    if (tall) windowAt(k, side * bw / 2, 4.45, z0, (side * Math.PI) / 2, 1, 1.15);
  }
  for (const x of [-1, 1]) windowAt(k, x * bw * 0.25, 1.95, z0 - bd / 2, Math.PI, 1.1, 1.2);
  // Porch roof on two posts.
  for (const x of [-1, 1]) g.box(0.14, 2.7, 0.14, TRIM, x * 1.1, 1.4, front + 1.15);
  g.box(2.8, 0.12, 1.6, roof, 0, 2.95, front + 0.68, { rx: 0.2 });
  const cx = (rng.chance(0.5) ? 1 : -1) * bw * 0.3;
  g.box(0.75, 2.6, 0.75, '#a5684f', cx, 0.35 + H + 1.6, z0 - bd * 0.2).box(0.95, 0.2, 0.95, STONE, cx, H + 3.25, z0 - bd * 0.2);
  // Garden: low picket fence and planting either side of the step.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) g.box(0.1, 0.72, 0.06, TRIM, side * (1.35 + i * 0.46), 0.34, d / 2 + 0.6);
    g.box(2.6, 0.07, 0.05, TRIM, side * 2.5, 0.5, d / 2 + 0.57).box(2.6, 0.07, 0.05, TRIM, side * 2.5, 0.22, d / 2 + 0.57);
    for (let i = 0; i < 4; i++) g.ball(0.24 + rng.next() * 0.14, ['#6f9a42', '#7fa84a', '#e2705f', '#f0a9b6', '#f2b84b'][rng.int(5)]!, side * (1.6 + i * 0.6), 0.2, front + 0.45, 0);
  }
  g.box(0.12, 1, 0.12, WOOD, 1.05, 0.45, d / 2 + 0.75).box(0.3, 0.26, 0.46, dc, 1.05, 1.05, d / 2 + 0.75);
}

function cafe(k: Kit, w: number, d: number): void {
  const { g } = k, bw = w - 0.8, bd = d - 1.2, z0 = -0.5, H = 3.5, f = z0 + bd / 2, wall = '#efdcc0', teal = '#2f6a69';
  g.wear(wall, SKIN.plaster);
  g.box(bw + 0.25, 1.4, bd + 0.25, STONE, 0, -0.35, z0).box(bw, H, bd, wall, 0, 0.35 + H / 2, z0, { shade: [0.9, 1.03] });
  g.box(bw + 0.06, 0.9, 0.12, teal, 0, 0.8, f + 0.03).box(bw + 0.3, 0.5, 0.24, teal, 0, 3.55, f + 0.06);
  gable(k, bw, bd, 0.35 + H, 2.3, '#a34e3a', wall, false, 0, z0);
  door(k, f + 0.06, teal);
  for (const x of [-1, 1]) windowAt(k, x * bw * 0.31, 2.1, f, 0, 2.5, 1.6);
  for (const s of [-1, 1]) windowAt(k, (s * bw) / 2, 2.1, z0, (s * Math.PI) / 2, 1.8, 1.4);
  awning(k, bw - 0.2, 3.15, f, '#c8553d', '#fbf1de');
  // A copper kettle over the door is the sign.
  const y = 4.75, z = f + 0.55, cu = '#c9763f';
  g.box(1.9, 0.14, 0.7, DARK, 0, y - 0.62, z).ball(0.62, cu, 0, y, z, 2, { sy: 0.86, shade: [0.75, 1.2] }).post(0.3, 0.22, 0.16, '#a95d30', 0, y + 0.46, z, 10).ball(0.09, DARK, 0, y + 0.68, z);
  g.post(0.15, 0.08, 0.7, cu, 0.72, y - 0.12, z, 8, { rz: -0.8 }).add(new THREE.TorusGeometry(0.5, 0.055, 6, 14, Math.PI), DARK, { x: 0, y: y + 0.36, z });
  g.box(0.9, 1.9, 0.9, '#a5684f', -bw * 0.32, 5.9, z0 - 1).box(1.1, 0.2, 1.1, STONE, -bw * 0.32, 6.9, z0 - 1);
}
function grocery(k: Kit, w: number, d: number): void {
  const { g, rng } = k, bw = w - 0.8, bd = d - 1.6, z0 = -0.6, H = 4.1, f = z0 + bd / 2, wall = '#c98564', green = '#4d7a4a';
  g.wear(wall, SKIN.brick);
  g.box(bw + 0.25, 1.4, bd + 0.25, STONE, 0, -0.35, z0).box(bw, H, bd, wall, 0, 0.35 + H / 2, z0, { shade: [0.88, 1.04] });
  g.box(bw + 0.4, 0.3, bd + 0.4, TRIM, 0, H + 0.45, z0).box(bw - 0.4, 0.2, bd - 0.4, '#6c675f', 0, H + 0.6, z0);
  g.box(bw * 0.62, 1.5, 0.34, green, 0, H + 1.1, f - 0.05).box(bw * 0.62 + 0.3, 0.18, 0.5, TRIM, 0, H + 1.9, f - 0.05);
  // Carved apple and pear on the parapet.
  g.ball(0.44, '#d94f3d', -0.55, H + 1.12, f + 0.2, 2, { sz: 0.5 }).box(0.06, 0.26, 0.06, DARK, -0.55, H + 1.58, f + 0.2).ball(0.34, '#d9c04a', 0.6, H + 1.0, f + 0.2, 2, { sz: 0.5 }).ball(0.21, '#d9c04a', 0.6, H + 1.36, f + 0.2, 1, { sz: 0.5 });
  door(k, f + 0.06, green);
  for (const x of [-1, 1]) windowAt(k, x * bw * 0.31, 2.15, f, 0, 3, 1.7);
  for (const s of [-1, 1]) windowAt(k, (s * bw) / 2, 2.6, z0, (s * Math.PI) / 2, 2, 1.1);
  awning(k, bw - 0.2, 3.5, f, green, '#fbf1de');
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (1.75 + i * 1.12), fruit = rng.pick(['#d94f3d', '#f09a37', '#8db04a', '#e8cf55', '#8b5a8c']);
    g.box(1, 0.5, 0.8, WOOD, x, 0.5, f + 0.85, { rx: 0.18 });
    for (let j = 0; j < 7; j++) g.ball(0.15, fruit, x - 0.33 + (j % 4) * 0.22, 0.83 - Math.floor(j / 4) * 0.05, f + 0.68 + Math.floor(j / 4) * 0.28, 0);
  }
  g.post(0.28, 0.28, 1, '#b9b2a3', bw * 0.3, H + 0.6, z0 - 1.4, 10).box(1.4, 0.8, 1, '#b9b2a3', -bw * 0.25, H + 1, z0 - 1.2);
}
function boathouse(k: Kit, w: number, d: number): void {
  const { g } = k, red = '#a34d3c', f = d / 2 - 0.4;
  g.wear(red, SKIN.siding);
  g.box(w - 0.4, 1.2, d - 0.6, STONE, 0, -0.35, 0).box(w - 0.7, 3.2, d - 0.9, red, 0, 1.85, 0, { shade: [0.86, 1.04] });
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) g.box(0.05, 3.2, d - 0.86, '#8f4133', s * (w / 2 - 0.34), 1.85, 0).box(0.05, 3.2, 0.05, '#8f4133', -w / 2 + 0.7 + i * ((w - 1.4) / 8), 1.85, s * (d / 2 - 0.44));
  gable(k, w - 0.7, d - 0.9, 3.45, 1.9, '#5f6b75', red, true);
  g.box(2.7, 2.6, 0.12, TRIM, 0, 1.6, f).box(1.22, 2.35, 0.16, '#7d5a42', -0.64, 1.5, f + 0.02).box(1.22, 2.35, 0.16, '#7d5a42', 0.64, 1.5, f + 0.02);
  windowAt(k, 0, 4.15, f, 0, 0.8, 0.7);
  for (const s of [-1, 1]) windowAt(k, s * (w / 2 - 0.35), 2, 0, (s * Math.PI) / 2, 1.3, 1);
  g.add(new THREE.TorusGeometry(0.38, 0.1, 6, 14), '#f3efe4', { x: 1.9, y: 2.4, z: f + 0.1 });
  for (let i = 0; i < 3; i++) g.box(0.8, 0.55, 0.7, WOOD, -w / 2 - 0.5, 0.25 + (i === 2 ? 0.55 : 0), -1 + (i % 2) * 0.95 + (i === 2 ? 0.45 : 0), { ry: i * 0.2 });
}
function lighthouse(k: Kit): void {
  const { g, panes } = k;
  g.post(3, 2.8, 1.6, STONE, 0, -1, 0, 16);
  const R = (y: number) => 2.1 - y * 0.068;
  for (let i = 0; i < 6; i++) g.post(R(i * 2.3), R((i + 1) * 2.3), 2.3, i % 2 ? '#c24a3a' : '#f7f1e4', 0, 0.6 + i * 2.3, 0, 18, { skin: SKIN.brick });
  g.post(1.85, 1.85, 0.25, DARK, 0, 14.4, 0, 16);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.box(0.07, 0.9, 0.07, DARK, Math.cos(a) * 1.72, 15.1, Math.sin(a) * 1.72); }
  g.add(new THREE.TorusGeometry(1.72, 0.05, 5, 24), DARK, { y: 15.55, rx: Math.PI / 2 });
  panes.add(new THREE.CylinderGeometry(0.95, 0.95, 1.7, 12), '#ffffff', { y: 15.5 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.box(0.09, 1.7, 0.09, DARK, Math.cos(a) * 0.98, 15.5, Math.sin(a) * 0.98); }
  g.add(new THREE.ConeGeometry(1.35, 1.2, 16), '#c24a3a', { y: 16.95 }).ball(0.16, '#e5bd5a', 0, 17.65, 0);
  door(k, 2.12, '#3f6f73', 0.6);
  for (const y of [5, 8.6, 12]) windowAt(k, 0, y, R(y - 0.6) - 0.02, 0, 0.5, 0.8);
}

function barn(k: Kit, w: number, d: number): void {
  const { g } = k, red = '#9c3f34', bw = w - 0.8, bd = d - 1, f = bd / 2;
  g.wear(red, SKIN.siding);
  g.box(bw + 0.2, 1.3, bd + 0.2, STONE, 0, -0.35, 0).box(bw, 3.8, bd, red, 0, 2.2, 0, { shade: [0.84, 1.04] });
  gable(k, bw, bd, 4.1, 3.1, '#6b5a4e', red, true);
  for (const s of [-1, 1]) g.box(1.5, 2.9, 0.14, '#7d3028', s * 0.78, 1.75, f + 0.05).box(0.12, 3.3, 0.05, TRIM, s * 0.78, 1.75, f + 0.14, { rz: s * 0.47 }).box(1.5, 0.12, 0.05, TRIM, s * 0.78, 0.45, f + 0.14).box(1.5, 0.12, 0.05, TRIM, s * 0.78, 3.1, f + 0.14).box(0.12, 2.9, 0.05, TRIM, s * 1.5, 1.75, f + 0.14);
  g.box(1.3, 1.2, 0.12, TRIM, 0, 5.0, f + 0.05).box(1.05, 0.95, 0.14, DARK, 0, 5.0, f + 0.07);
  for (const s of [-1, 1]) { windowAt(k, s * bw * 0.36, 2.3, f, 0, 0.9, 0.9); windowAt(k, (s * bw) / 2, 2.3, 0, (s * Math.PI) / 2, 1.1, 0.9); }
  g.post(1.15, 1.15, 6.4, '#cfc6b4', bw / 2 + 1.0, 0, -1.4, 16).ball(1.17, '#8f9aa0', bw / 2 + 1.0, 6.4, -1.4, 2, { sy: 0.7 });
  for (let i = 0; i < 4; i++) g.post(0.5, 0.5, 0.9, '#d9b45a', -bw / 2 - 0.7, i === 3 ? 0.9 : 0, -1.6 + (i % 3) * 1.05 + (i === 3 ? 0.5 : 0), 12);
}
function windmill(k: Kit): void {
  const { g } = k, R = (y: number) => 2.35 - y * 0.13;
  g.post(2.7, 2.5, 1.4, STONE, 0, -0.9, 0, 14);
  for (let i = 0; i < 4; i++) g.post(R(i * 2), R((i + 1) * 2), 2, i % 2 ? '#efe5cf' : '#f6efde', 0, 0.5 + i * 2, 0, 14, { skin: SKIN.plaster });
  g.add(new THREE.ConeGeometry(1.75, 1.7, 14), '#8f4a3c', { y: 9.3, skin: SKIN.roof }).post(0.16, 0.16, 1.1, DARK, 0, 7.4, 1.75, 8, { rx: Math.PI / 2 });
  door(k, 2.3, '#3f6f73', 0.5);
  for (const y of [4, 6.3]) windowAt(k, 0, y, R(y - 0.5) - 0.02, 0, 0.55, 0.7);
  g.post(3.0, 3.0, 0.14, WOOD, 0, 2.85, 0, 16);
}
/** Turning part of the windmill, drawn apart from the walls. */
function sails(): Geo {
  const g = new Geo();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number) => ({ x: c * u - s * v, y: s * u + c * v, rz: a });
    g.add(new THREE.BoxGeometry(4.2, 0.13, 0.1), DARK, at(2.1, 0)).add(new THREE.BoxGeometry(3.2, 0.78, 0.04), '#f7efdd', at(2.5, 0.43));
    for (let j = 0; j < 5; j++) g.add(new THREE.BoxGeometry(0.06, 0.8, 0.07), WOOD, at(1.0 + j * 0.75, 0.43));
  }
  return g.ball(0.26, DARK, 0, 0, 0.05, 1);
}
function hall(k: Kit, w: number, d: number): void {
  const { g } = k, bw = w - 0.8, bd = d - 1.6, z0 = -0.6, f = z0 + bd / 2, wall = '#e3c79f';
  g.wear(wall, SKIN.brick).wear('#4f6d6a', SKIN.roof);
  g.box(bw + 0.25, 1.4, bd + 0.25, STONE, 0, -0.35, z0).box(bw, 4.3, bd, wall, 0, 2.5, z0, { shade: [0.88, 1.03] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(0.24, 4.3, 0.24, TRIM, x * bw / 2, 2.5, z0 + z * bd / 2);
  gable(k, bw, bd, 4.65, 2.7, '#4f6d6a', wall, false, 0, z0);
  g.box(2.5, 7.4, 1.8, wall, 0, 4.05, f - 0.2, { shade: [0.9, 1.04] }).box(2.8, 0.2, 2.1, TRIM, 0, 7.7, f - 0.2).box(1.7, 1.3, 1.3, TRIM, 0, 8.4, f - 0.2).ball(0.4, '#c9983f', 0, 8.35, f - 0.2, 1);
  g.add(new THREE.ConeGeometry(1.75, 1.9, 4).rotateY(Math.PI / 4), '#4f6d6a', { y: 10.0, z: f - 0.2 });
  g.post(0.72, 0.72, 0.1, '#fffaf0', 0, 6.35, f + 0.72, 24, { rx: Math.PI / 2, y: 6.4 }).box(0.07, 0.5, 0.05, DARK, 0, 6.55, f + 0.82).box(0.36, 0.07, 0.05, DARK, 0.16, 6.4, f + 0.82);
  door(k, f + 0.76, '#a34d3c');
  for (const x of [-1, 1]) for (const i of [0.24, 0.4]) windowAt(k, x * bw * i, 2.5, f, 0, 1.15, 2.1);
  for (const s of [-1, 1]) for (const z of [-0.22, 0.22]) windowAt(k, (s * bw) / 2, 2.5, z0 + z * bd, (s * Math.PI) / 2, 1.2, 2);
}
function flats(k: Kit, w: number, d: number): void {
  const { g, rng } = k, bw = w - 1, bd = d - 1.8, z0 = -0.6, f = z0 + bd / 2, wall = rng.pick(['#c98564', '#d9bd92', '#a9b9b4']), H = 11.2;
  g.wear(wall, SKIN.brick);
  g.box(bw + 0.25, 1.4, bd + 0.25, STONE, 0, -0.35, z0).box(bw, H, bd, wall, 0, 0.35 + H / 2, z0, { shade: [0.9, 1.04] });
  for (let i = 1; i <= 4; i++) g.box(bw + 0.16, 0.16, bd + 0.16, TRIM, 0, 0.35 + i * 2.8, z0);
  g.box(bw + 0.4, 0.5, bd + 0.4, TRIM, 0, H + 0.6, z0).box(bw - 0.2, 0.3, bd - 0.2, '#6c675f', 0, H + 0.75, z0).box(2.2, 1.6, 2.2, wall, -2.6, H + 1.6, z0 - 1).post(0.7, 0.7, 1.4, WOOD, 3, H + 0.8, z0 - 1, 12).add(new THREE.ConeGeometry(0.85, 0.7, 12), '#7a5b48', { x: 3, y: H + 2.5, z: z0 - 1 });
  door(k, f + 0.05, '#2f6a69');
  for (let r = 0; r < 4; r++) for (const x of [-0.38, -0.14, 0.14, 0.38]) {
    if (!r && Math.abs(x) < 0.2) continue;
    windowAt(k, x * bw, 1.95 + r * 2.8, f, 0, 1.1, 1.4, undefined, rng.chance(0.4));
    if (r && Math.abs(x) > 0.2) { g.box(1.8, 0.12, 0.9, STONE, x * bw, 0.9 + r * 2.8, f + 0.45).box(1.8, 0.07, 0.07, DARK, x * bw, 1.75 + r * 2.8, f + 0.87); for (let j = 0; j < 7; j++) g.box(0.04, 0.8, 0.04, DARK, x * bw - 0.84 + j * 0.28, 1.35 + r * 2.8, f + 0.87); }
  }
  for (let r = 0; r < 4; r++) for (const s of [-1, 1]) windowAt(k, (s * bw) / 2, 1.95 + r * 2.8, z0, (s * Math.PI) / 2, 1.1, 1.4);
}

function statue(k: Kit): void {
  const { g } = k, gold = '#e8b33a', lit = '#ffd569';
  g.post(1.7, 1.6, 0.35, STONE, 0, 0, 0, 24).post(1.35, 1.25, 0.3, '#bdb4a3', 0, 0.35, 0, 24).box(1.5, 1.9, 1.5, '#c9c0ae', 0, 1.6, 0, { shade: [0.85, 1.05] }).box(1.75, 0.22, 1.75, '#ddd5c4', 0, 2.62, 0).box(0.8, 0.45, 0.05, gold, 0, 1.6, 0.76);
  g.add(blob(0.55, 3), gold, { y: 3.55, sx: 0.8, sy: 0.75, sz: 1.35, rx: -0.35, shade: [0.75, 1.15] }).ball(0.34, lit, 0, 4.15, 0.62, 3).add(new THREE.ConeGeometry(0.12, 0.42, 10), '#d98b2b', { y: 4.1, z: 1.05, rx: Math.PI / 2 + 0.15 }).ball(0.05, DARK, 0.24, 4.24, 0.82, 1).ball(0.05, DARK, -0.24, 4.24, 0.82, 1);
  for (const s of [-1, 1]) { g.post(0.05, 0.05, 0.5, '#d98b2b', s * 0.2, 2.7, 0, 6); for (let i = 0; i < 5; i++) g.add(new THREE.CapsuleGeometry(0.15, 1.1 - i * 0.13, 3, 8), i % 2 ? gold : lit, { x: s * (0.75 + i * 0.1), y: 4.25 - i * 0.2, z: -0.05 - i * 0.14, rz: s * -0.85 - s * i * 0.12, sz: 0.4 }); }
  g.add(new THREE.ConeGeometry(0.4, 0.8, 8), gold, { y: 3.2, z: -0.85, rx: -1.75, sz: 0.35 });
}
function balloonPad(k: Kit): void {
  const { g } = k;
  g.post(2.9, 2.9, 0.18, STONE, 0, 0, 0, 32).post(2.5, 2.5, 0.05, '#e9dcc0', 0, 0.18, 0, 32);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52; g.post(0.08, 0.06, 0.8, DARK, Math.sin(a) * 2.7, 0.1, Math.cos(a) * 2.7, 6).ball(0.1, '#e5bd5a', Math.sin(a) * 2.7, 0.95, Math.cos(a) * 2.7); }
  g.box(1.2, 1.1, 0.12, WOOD, 2.5, 0.9, 2.6, { ry: -0.4 }).box(0.1, 1.2, 0.1, DARK, 2.5, 0.5, 2.5);
}
function balloon(rng: Rng): Geo {
  const g = new Geo(), [a, b, c] = rng.pick([['#d9584b', '#fbf1de', '#f2b84b'], ['#3f8f8b', '#fbf1de', '#f0913f'], ['#5f6fb0', '#f2b84b', '#fbf1de']]) as [string, string, string], N1 = 16, prof: [number, number][] = [[0.75, 3.4], [1.5, 4.3], [2.7, 5.9], [3.35, 7.7], [3.2, 9.5], [2.3, 11.1], [1.0, 12], [0.01, 12.25]];
  for (let i = 0; i < N1; i++) g.add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 2, (i / N1) * Math.PI * 2, (Math.PI * 2) / N1), i % 4 === 0 ? a : i % 4 === 2 ? c : b, { shade: [0.72, 1.08] });
  g.box(1.5, 0.1, 1.5, WOOD, 0, 0.3, 0);
  for (let j = 0; j < 4; j++) for (const s of [-1, 1]) g.box(1.56, 0.2, 0.09, j % 2 ? '#b98a55' : '#a67746', 0, 0.45 + j * 0.2, s * 0.75).box(0.09, 0.2, 1.56, j % 2 ? '#a67746' : '#b98a55', s * 0.75, 0.45 + j * 0.2, 0);
  for (const s of [-1, 1]) { g.box(1.66, 0.1, 0.16, '#6f4a30', 0, 1.22, s * 0.75).box(0.16, 0.1, 1.66, '#6f4a30', s * 0.75, 1.22, 0); for (const t of [-1, 1]) g.post(0.025, 0.025, 2.3, DARK, s * 0.72, 1.2, t * 0.72, 5); }
  return g.post(0.2, 0.14, 0.35, '#c9ced0', 0, 2.9, 0, 10).add(new THREE.ConeGeometry(0.14, 0.5, 8), '#ffb84d', { y: 3.5 });
}
const WHEEL = { y: 10, r: 7.4, cabins: 10 };
function ferrisFrame(k: Kit): void {
  const { g } = k;
  g.box(16.5, 0.25, 5.6, '#b58a5f', 0, 0.12, 0).box(16.7, 0.12, 5.8, WOOD, 0, 0.04, 0);
  for (const z of [-1.7, 1.7]) { for (const s of [-1, 1]) g.box(0.32, 11, 0.32, TRIM, s * 2.3, 5.1, z, { rz: s * 0.43 }); g.box(3.2, 0.2, 0.2, TRIM, 0, 5.6, z); }
  g.add(new THREE.CylinderGeometry(0.4, 0.4, 4.1, 16), '#c8553d', { y: WHEEL.y, rx: Math.PI / 2 }).box(1.6, 2, 1.2, '#c8553d', 5.8, 1.2, 1.9).box(1.9, 0.16, 1.5, TRIM, 5.8, 2.3, 1.9).box(0.9, 0.7, 0.05, '#fbf1de', 5.8, 1.5, 2.52);
}
function wheel(): Geo {
  const g = new Geo(), N2 = WHEEL.cabins;
  for (const z of [-0.95, 0.95]) {
    g.add(new THREE.TorusGeometry(WHEEL.r, 0.11, 8, 60), TRIM, { z }).add(new THREE.TorusGeometry(WHEEL.r * 0.62, 0.07, 6, 48), '#e5bd5a', { z });
    for (let i = 0; i < N2; i++) { const a = (i / N2) * Math.PI * 2; g.box(0.12, WHEEL.r, 0.1, i % 2 ? '#c8553d' : TRIM, (Math.sin(a) * WHEEL.r) / 2, (Math.cos(a) * WHEEL.r) / 2, z, { rz: -a }); }
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; g.ball(0.11, '#ffe3a0', Math.sin(a) * (WHEEL.r + 0.08), Math.cos(a) * (WHEEL.r + 0.08), z * 1.13, 0); }
  }
  for (let i = 0; i < N2; i++) { const a = (i / N2) * Math.PI * 2; g.add(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 6), DARK, { x: Math.sin(a) * WHEEL.r, y: Math.cos(a) * WHEEL.r, rx: Math.PI / 2 }); }
  return g;
}
const RIDE = { r: 3.4, horses: 8 };
function carouselBase(k: Kit): void { k.g.post(5.1, 5.0, 0.24, STONE, 0, 0, 0, 40).box(2.2, 0.16, 1.0, STONE, 0, 0.06, 5.1); }
/** Turning deck, poles and striped roof. */
function carousel(): Geo {
  const g = new Geo().post(4.6, 4.6, 0.16, '#c49a68', 0, 0.26, 0, 40).post(4.64, 4.64, 0.07, '#c8553d', 0, 0.27, 0, 40).post(1.05, 1.05, 3.6, '#fbf1de', 0, 0.4, 0, 16);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; g.box(0.5, 1.5, 0.05, i % 2 ? '#3f8f8b' : '#f2b84b', Math.sin(a) * 1.06, 2.2, Math.cos(a) * 1.06, { ry: a }); }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, w = (Math.PI * 2) / 16; g.add(new THREE.ConeGeometry(4.95, 1.9, 2, 1, true, a, w), i % 2 ? '#c8553d' : '#fbf1de', { y: 5.2 }).add(new THREE.CylinderGeometry(4.95, 4.95, 0.55, 2, 1, true, a, w), i % 2 ? '#fbf1de' : '#3f8f8b', { y: 3.98 }).ball(0.12, '#ffe3a0', Math.sin(a) * 4.98, 3.72, Math.cos(a) * 4.98, 1); }
  g.post(4.9, 4.9, 0.05, '#e9dcc0', 0, 4.2, 0, 32).ball(0.3, '#e5bd5a', 0, 6.25, 0, 2);
  for (let i = 0; i < RIDE.horses; i++) { const a = (i / RIDE.horses) * Math.PI * 2; g.post(0.04, 0.04, 3.8, '#e5bd5a', Math.sin(a) * RIDE.r, 0.4, Math.cos(a) * RIDE.r, 8); }
  return g;
}
function gallop(coat: string, saddle: string): Geo {
  const g = new Geo().add(new THREE.CapsuleGeometry(0.25, 0.75, 4, 12), coat, { y: 0.95, rx: Math.PI / 2, shade: [0.85, 1.08] }).add(new THREE.CapsuleGeometry(0.14, 0.5, 4, 10), coat, { y: 1.35, z: 0.62, rx: 0.65 }).add(new THREE.CapsuleGeometry(0.11, 0.26, 4, 10), coat, { y: 1.62, z: 0.92, rx: 1.95 });
  for (let i = 0; i < 6; i++) g.ball(0.09, '#5e3b22', 0, 1.72 - i * 0.12, 0.62 - i * 0.06, 1, { sx: 0.5 });
  for (const s of [-1, 1]) g.add(new THREE.ConeGeometry(0.04, 0.12, 6), coat, { x: s * 0.06, y: 1.8, z: 0.77 }).ball(0.022, DARK, s * 0.1, 1.68, 0.9, 1).add(new THREE.CapsuleGeometry(0.055, 0.5, 3, 8), coat, { x: s * 0.13, y: 0.6, z: 0.55 + s * 0.08, rx: -0.8 }).add(new THREE.CapsuleGeometry(0.055, 0.5, 3, 8), coat, { x: s * 0.13, y: 0.58, z: -0.5 + s * 0.08, rx: 0.8 });
  return g.add(blob(0.12, 1), '#5e3b22', { y: 0.95, z: -0.72, sy: 2, sx: 0.6 }).box(0.54, 0.08, 0.46, saddle, 0, 1.18, -0.05).box(0.56, 0.28, 0.36, saddle, 0, 1.02, -0.05).box(0.5, 0.08, 0.06, '#e5bd5a', 0, 1.14, 0.3);
}
function castle(k: Kit): void {
  const { g } = k, wall = '#d8ccb4', dark = '#c4b69c', roof = '#4f6d8a', X = 8, Z = 5.6;
  g.wear(wall, SKIN.slab).wear(dark, SKIN.slab).wear(roof, SKIN.roof);
  const crown = (len: number, x: number, y: number, z: number, turn: boolean) => { const n = Math.round(len / 1.1); for (let i = 0; i < n; i++) { const o = -len / 2 + (i + 0.5) * (len / n); g.box(turn ? 0.75 : 0.62, 0.6, turn ? 0.62 : 0.75, wall, x + (turn ? 0 : o), y, z + (turn ? o : 0)); } };
  g.box(X * 2 + 1.6, 1.4, Z * 2 + 1.6, STONE, 0, -0.35, 0);
  for (const s of [-1, 1]) { g.box(X * 2, 4.6, 0.8, wall, 0, 2.6, s * Z, { shade: [0.84, 1.03] }).box(0.8, 4.6, Z * 2, wall, s * X, 2.6, 0, { shade: [0.84, 1.03] }); crown(X * 2 - 3, 0, 5.2, s * Z, false); crown(Z * 2 - 3, s * X, 5.2, 0, true); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * X, z = sz * Z, h = sz > 0 ? 7.4 : 8.8;
    g.post(1.75, 1.6, h, wall, x, 0.2, z, 20, { shade: [0.82, 1.04] }).post(1.65, 1.95, 0.5, dark, x, h, z, 20).post(1.95, 1.95, 0.45, wall, x, h + 0.5, z, 20).add(new THREE.ConeGeometry(2.15, 3.2, 20), roof, { x, y: h + 2.5, z, shade: [0.8, 1.15] }).post(0.05, 0.04, 1.2, DARK, x, h + 4, z, 6).box(0.8, 0.42, 0.03, '#c8553d', x + 0.42, h + 4.95, z).ball(0.09, '#e5bd5a', x, h + 5.25, z, 1);
    windowAt(k, x, h * 0.62, z + sz * 1.66, sz > 0 ? 0 : Math.PI, 0.55, 1.2);
  }
  // The keep.
  g.box(6.4, 9, 5.2, dark, 0, 4.9, -1.6, { shade: [0.86, 1.05] }).box(6.9, 0.4, 5.7, wall, 0, 9.4, -1.6);
  crown(6.6, 0, 9.9, 1.0, false); crown(6.6, 0, 9.9, -4.2, false); crown(4, -3.2, 9.9, -1.6, true); crown(4, 3.2, 9.9, -1.6, true);
  g.post(1.35, 1.25, 4.6, wall, 1.4, 9.2, -2.4, 18).add(new THREE.ConeGeometry(1.75, 2.9, 18), roof, { x: 1.4, y: 15.2, z: -2.4, shade: [0.8, 1.15] }).ball(0.13, '#e5bd5a', 1.4, 16.7, -2.4, 1);
  windowAt(k, 1.4, 12, -1.12, 0, 0.5, 1.1);
  for (const x of [-1.9, 0, 1.9]) { windowAt(k, x, 7.3, 1.02, 0, 0.75, 1.6); g.box(0.95, 2.2, 0.06, x ? '#c8553d' : '#3f6f8a', x, 5.1, 1.05).box(0.95, 0.14, 0.09, '#e5bd5a', x, 6.2, 1.06).ball(0.17, '#e5bd5a', x, 5.2, 1.08, 1, { sz: 0.3 }); }
  // Gatehouse.
  for (const s of [-1, 1]) g.post(1.15, 1.05, 6, wall, s * 2.1, 0.2, Z + 0.5, 16, { shade: [0.84, 1.04] }).post(1.05, 1.3, 0.4, dark, s * 2.1, 6.2, Z + 0.5, 16).post(1.3, 1.3, 0.35, wall, s * 2.1, 6.6, Z + 0.5, 16).add(new THREE.ConeGeometry(1.4, 1.9, 16), roof, { x: s * 2.1, y: 7.85, z: Z + 0.5, shade: [0.8, 1.15] });
  g.box(2.6, 5.4, 1, wall, 0, 3, Z + 0.35).box(2, 3, 0.16, '#6f4a30', 0, 1.8, Z + 0.86).add(new THREE.CylinderGeometry(1, 1, 0.16, 20, 1, false, 0, Math.PI), '#6f4a30', { y: 3.3, z: Z + 0.86, rx: Math.PI / 2, rz: 0, ry: 0, sz: -1 });
  for (let i = 0; i < 4; i++) g.box(0.06, 3.4, 0.05, DARK, -0.75 + i * 0.5, 2, Z + 0.96); for (const y of [1, 2, 3]) g.box(1.95, 0.08, 0.05, DARK, 0, y, Z + 0.96);
  g.box(2.4, 0.16, 2, WOOD, 0, 0.1, Z + 1.9);
}
/** Hangs from the rim; the bench is about 1.75 m below the axle. */
function cabin(color: string): Geo {
  const g = new Geo().box(1.7, 0.08, 1.3, color, 0, -2.15, 0).box(1.8, 0.09, 1.4, color, 0, 0.12, 0).add(new THREE.ConeGeometry(1.15, 0.45, 4), color, { y: 0.38, ry: Math.PI / 4, sz: 0.8 });
  for (const s of [-1, 1]) { g.box(0.08, 0.62, 1.3, color, s * 0.82, -1.82, 0).box(1.7, 0.62, 0.07, color, 0, -1.82, s * 0.63).box(1.72, 0.07, 0.1, TRIM, 0, -1.49, s * 0.63); for (const t of [-1, 1]) g.box(0.05, 1.6, 0.05, TRIM, s * 0.8, -0.7, t * 0.6); }
  return g.box(1.5, 0.07, 0.42, WOOD, 0, -1.72, -0.38);
}
/** Where the balloon hangs t seconds into a flight, or null once it is back down. */
export const FLIGHT = 78;
export function balloonAt(e: Entity, t: number): { x: number; y: number; z: number; ry: number } | null {
  if (t >= FLIGHT) return null;
  const k = t / FLIGHT, ease = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c); }, up = Math.min(ease(k / 0.24), ease((1 - k) / 0.22)), out = Math.min(ease((k - 0.06) / 0.2), ease((0.94 - k) / 0.2)), a0 = Math.atan2(e.x, e.z), a = a0 + ease((k - 0.12) / 0.76) * Math.PI * 2, R = 62;
  return { x: e.x + (Math.sin(a) * R - e.x) * out, y: e.y + 0.1 + up * 36, z: e.z + (Math.cos(a) * R - e.z) * out, ry: e.ry };
}

function prop(g: Geo, e: Entity): void {
  switch (e.prop!.type) {
    case 'lamp':
      g.post(0.17, 0.12, 0.35, DARK, 0, 0, 0, 8).post(0.06, 0.05, 3.1, DARK, 0, 0.3, 0, 6).box(0.1, 0.07, 0.7, DARK, 0, 3.35, 0.28).add(new THREE.ConeGeometry(0.3, 0.24, 8), DARK, { y: 3.32, z: 0.6 });
      break;
    case 'bench':
      for (let i = 0; i < 3; i++) g.box(1.7, 0.06, 0.14, '#a97c50', 0, 0.46, -0.18 + i * 0.18).box(1.7, 0.12, 0.05, '#a97c50', 0, 0.62 + i * 0.17, -0.31 - i * 0.03);
      for (const x of [-0.7, 0.7]) g.box(0.08, 0.95, 0.08, DARK, x, 0.47, -0.32).box(0.08, 0.45, 0.08, DARK, x, 0.22, 0.2);
      break;
    case 'fountain': {
      const s = '#cfc6b2', water = '#7fc4c6';
      g.post(2, 1.9, 0.55, s, 0, 0, 0, 20).post(1.68, 1.68, 0.06, water, 0, 0.51, 0, 20).post(0.3, 0.2, 1.5, s, 0, 0.5, 0, 10).post(0.3, 0.95, 0.3, s, 0, 1.6, 0, 16).post(0.82, 0.82, 0.05, water, 0, 1.88, 0, 16).post(0.12, 0.09, 0.6, s, 0, 1.9, 0, 8).ball(0.2, '#e5bd5a', 0, 2.6, 0);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.post(0.035, 0.03, 1.3, '#cfeceb', Math.cos(a) * 1.02, 0.56, Math.sin(a) * 1.02, 4); }
      break;
    }
    case 'table':
      g.post(0.25, 0.25, 0.05, DARK, 0, 0, 0, 8).post(0.05, 0.05, 2.3, DARK, 0, 0, 0, 6).post(0.55, 0.55, 0.06, '#f3efe4', 0, 0.74, 0, 14);
      for (let i = 0; i < 8; i++) g.add(new THREE.ConeGeometry(1.35, 0.6, 1, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), i % 2 ? '#c8553d' : '#fbf1de', { y: 2.45 }).add(new THREE.ConeGeometry(1.33, 0.58, 1, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4).scale(-1, 1, 1), '#d8b79c', { y: 2.43 });
      for (const s of [-1, 1]) g.post(0.22, 0.24, 0.46, WOOD, s * 0.92, 0, 0, 8);
      break;
    case 'boat': {
      const hull = e.id.length % 2 ? '#3f6f73' : '#c8553d', sh = new THREE.Shape();
      sh.moveTo(-0.75, -1.7); sh.lineTo(0.75, -1.7); sh.quadraticCurveTo(1.0, 0.6, 0, 2.2); sh.quadraticCurveTo(-1.0, 0.6, -0.75, -1.7);
      g.add(new THREE.ExtrudeGeometry(sh, { depth: 0.62, bevelEnabled: false, curveSegments: 6 }), hull, { rx: Math.PI / 2, y: 0.48, shade: [0.75, 1.05] });
      g.add(new THREE.ShapeGeometry(sh, 6), '#d9b98a', { rx: -Math.PI / 2, y: 0.5, sx: 0.86, sy: 0.88 });
      g.box(1.4, 0.08, 0.32, WOOD, 0, 0.6, -0.5).box(1.2, 0.08, 0.3, WOOD, 0, 0.6, 0.5);
      if (e.x > PIER.x) g.post(0.06, 0.04, 3.6, WOOD, 0, 0.4, 0.4, 6).add(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.9, 0), new THREE.Vector2(0, 2.7)])), '#f7efdd', { x: 0, y: 1.1, z: 0.32, ry: Math.PI / 2 });
      break;
    }
    case 'pier': {
      const len = PIER.z1 - PIER.z0, y = PIER.deck;
      for (let i = 0; i < len / 0.5; i++) g.box(PIER.width, 0.1, 0.44, ['#a97f56', '#9b7450', '#b58a5f'][i % 3]!, (i % 5) * 0.02, y - 0.05, -len / 2 + 0.25 + i * 0.5);
      for (let i = 0; i <= 7; i++) for (const s of [-1, 1]) g.post(0.13, 0.13, 5, '#6d5139', s * (PIER.width / 2 - 0.02), y - 4.1, -len / 2 + 0.3 + i * ((len - 0.6) / 7), 6);
      for (const s of [-1, 1]) g.box(0.1, 0.14, len, '#7d5f43', s * (PIER.width / 2 - 0.05), y - 0.18, 0);
      break;
    }
  }
}

/** Flat strips laid just over the ground: pavement, then road, then centre dashes. */
function roads(world: World): THREE.BufferGeometry {
  const P: number[] = [], K: number[] = [], S: number[] = [], h = (x: number, z: number) => world.terrain.heightAt(x, z), c = new THREE.Color();
  let kind: number = SKIN.cobble;
  const quad = (a: number[], b: number[], d: number[], e: number[]) => { for (const v of [a, d, b, b, d, e]) { P.push(v[0]!, v[1]!, v[2]!); K.push(c.r, c.g, c.b); } };
  /** Note what everything laid since the last call is made of. */
  const lay = () => { for (let i = S.length; i < P.length; i += 3) S.push(P[i]! / TILE[kind]!, -P[i + 2]! / TILE[kind]!, kind); };
  const samples = (r: Road) => {
    const out: [number, number][] = [];
    for (let i = 0; i + 1 < r.points.length; i++) {
      const [ax, az] = r.points[i]!, [bx, bz] = r.points[i + 1]!, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
      for (let k = i ? 1 : 0; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    return out;
  };
  const strip = (r: Road, half: number, lift: number, color: string) => {
    const pts = samples(r);
    c.set(color);
    let prev: number[][] | null = null;
    pts.forEach(([x, z], i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
      const row = [-1, -0.33, 0.33, 1].map((t) => { const px = x + nx * half * t, pz = z + nz * half * t; return [px, h(px, pz) + lift, pz]; });
      if (prev) for (let k = 0; k < 3; k++) quad(prev[k + 1]!, prev[k]!, row[k + 1]!, row[k]!);
      prev = row;
    });
    for (const [x, z] of [pts[0]!, pts[pts.length - 1]!]) for (let k = 0; k < 14; k++) {
      const q = (j: number) => { const px = x + Math.cos((j / 14) * 6.2832) * half, pz = z + Math.sin((j / 14) * 6.2832) * half; return [px, h(px, pz) + lift, pz]; };
      for (const v of [[x, h(x, z) + lift, z], q(k + 1), q(k)]) { P.push(v[0]!, v[1]!, v[2]!); K.push(c.r, c.g, c.b); }
    }
  };
  kind = SKIN.slab;
  for (const r of world.roads) strip(r, r.width / 2 + 1.25, 0.07, '#d3c6ac');
  lay(); kind = SKIN.slab;
  for (const r of world.roads) strip(r, r.width / 2 + 0.16, 0.11, '#b5a78e');
  lay(); kind = SKIN.cobble;
  for (const r of world.roads) strip(r, r.width / 2, 0.13, '#9a8f80');
  lay();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  g.setAttribute('skin', new THREE.Float32BufferAttribute(S, 3));
  g.computeVertexNormals();
  return g;
}

export class VillageView {
  readonly group = new THREE.Group();
  private panes!: THREE.Mesh;
  private ranges: { id: string; from: number; to: number }[] = [];
  private bulbs!: THREE.InstancedMesh;
  private pools!: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private boats: { mesh: THREE.Object3D; e: Entity }[] = [];
  private beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private lights1: Entity[] = [];
  private balloons: { mesh: THREE.Mesh; e: Entity }[] = [];
  private wheels: { rim: THREE.Mesh; cabins: THREE.Mesh[]; e: Entity }[] = [];
  /** The ride somebody is on, and how long they have been on it. */
  static ride: { id: string; t: number; cabin: number } | null = null;
  private moving(g: Geo): THREE.Mesh { const m = new THREE.Mesh(g.build(), matter({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = true; return m; }
  private spin = 0;
  /** The cabin nearest the ground, to climb into. */
  /** How fast a ride turns you round, radians a second. */
  turning(e: Entity): number { return e.building!.type === 'carousel' ? 0.42 : 0; }
  lowest(e: Entity): number {
    if (e.building!.type === 'carousel') return ((Math.round((-this.whirl / (Math.PI * 2)) * RIDE.horses) % RIDE.horses) + RIDE.horses) % RIDE.horses; let best = 0, low = 9; for (let i = 0; i < WHEEL.cabins; i++) { const y = Math.cos(this.spin + (i / WHEEL.cabins) * Math.PI * 2); if (y < low) { low = y; best = i; } } return best; }
  /** Where a rider sits, or null when the ride is over. */
  riderAt(e: Entity, r: { t: number; cabin: number }): { x: number; y: number; z: number; ry: number; stand: boolean } | null {
    if (e.building!.type === 'balloon') { const b = balloonAt(e, r.t); return b && { ...b, y: b.y + 0.35, stand: true }; }
    if (e.building!.type === 'carousel') { if (r.t > 45) return null; const a = this.whirl + (r.cabin % RIDE.horses / RIDE.horses) * Math.PI * 2 + e.ry; const back = -0.5; return { x: e.x + Math.sin(a) * (RIDE.r + 0.22) + Math.cos(a) * back, y: e.y + 0.42 + this.leap(r.cabin % RIDE.horses) + 0.95, z: e.z + Math.cos(a) * (RIDE.r + 0.22) - Math.sin(a) * back, ry: a + Math.PI / 2, stand: false }; }
    const a = this.spin + (r.cabin / WHEEL.cabins) * Math.PI * 2, lx = Math.sin(a) * WHEEL.r, c = Math.cos(e.ry), s = Math.sin(e.ry), lz = -0.38;
    return { x: e.x + lx * c + lz * s, y: e.y + WHEEL.y + Math.cos(a) * WHEEL.r - 2.11, z: e.z - lx * s + lz * c, ry: e.ry, stand: false };
  }
  private rounds: { deck: THREE.Mesh; horses: THREE.Mesh[]; e: Entity }[] = [];
  private whirl = 0;
  private seconds = 0;
  /** How high a galloper is just now. */
  private leap(i: number): number { return 0.18 + Math.sin(this.seconds * 1.9 + i * 2.1) * 0.24; }
  private mills: { mesh: THREE.Mesh; e: Entity }[] = [];
  /** Windows of each building, for cutting the rooms inside. */
  readonly openings = new Map<string, Opening[]>();

  constructor(private world: World) {
    const mat = snowy(matter({ vertexColors: true }), 'village', 0.9), solid = new Geo(), glass = new Geo(), base = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    const seat = (e: Entity, y = e.y) => base.compose(new THREE.Vector3(e.x, y, e.z), q.setFromAxisAngle(up, e.ry), one);
    for (const e of world.entities.ofKind('building')) {
      const b = e.building!, k: Kit = { g: solid, panes: glass, rng: new Rng(b.style), openings: [] }, from = glass.vertexCount;
      solid.plain(); solid.base = seat(e).clone(); glass.base = solid.base;
      if (b.type === 'house') house(k, b.w, b.d);
      else if (b.type === 'cafe') cafe(k, b.w, b.d);
      else if (b.type === 'grocery') grocery(k, b.w, b.d);
      else if (b.type === 'boathouse') boathouse(k, b.w, b.d);
      else if (b.type === 'barn') barn(k, b.w, b.d);
      else if (b.type === 'hall') hall(k, b.w, b.d);
      else if (b.type === 'flats') flats(k, b.w, b.d);
      else if (b.type === 'statue') statue(k);
      else if (b.type === 'balloon') { balloonPad(k); const mesh = this.moving(balloon(new Rng(b.style))); this.group.add(mesh); this.balloons.push({ mesh, e }); }
      else if (b.type === 'ferris') {
        ferrisFrame(k);
        const holder = new THREE.Group(), rim = this.moving(wheel()), cabins: THREE.Mesh[] = [];
        holder.applyMatrix4(solid.base); rim.position.y = WHEEL.y; holder.add(rim);
        for (let i = 0; i < WHEEL.cabins; i++) { const c = this.moving(cabin(['#c8553d', '#3f8f8b', '#f2b84b', '#7b68a8', '#7aa650'][i % 5]!)); cabins.push(c); holder.add(c); }
        this.group.add(holder);
        this.wheels.push({ rim, cabins, e });
      } else if (b.type === 'castle') castle(k);
      else if (b.type === 'carousel') {
        carouselBase(k);
        const holder = new THREE.Group(), deck = this.moving(carousel()), horses: THREE.Mesh[] = [];
        holder.applyMatrix4(solid.base);
        for (let i = 0; i < RIDE.horses; i++) { const h = this.moving(gallop(['#fbf6ea', '#b98a5a', '#5b4636', '#d9cfc2'][i % 4]!, ['#c8553d', '#3f8f8b', '#f2b84b', '#7b68a8'][i % 4]!)), a = (i / RIDE.horses) * Math.PI * 2; h.position.set(Math.sin(a) * RIDE.r, 0.4, Math.cos(a) * RIDE.r); h.rotation.y = a + Math.PI / 2; horses.push(h); deck.add(h); }
        holder.add(deck); this.group.add(holder); this.rounds.push({ deck, horses, e });
      } else if (b.type === 'windmill') {
        windmill(k);
        const mesh = new THREE.Mesh(sails().build(), matter({ vertexColors: true, side: THREE.DoubleSide })), holder = new THREE.Group();
        holder.applyMatrix4(solid.base);
        mesh.position.set(0, 7.9, 2.35);
        mesh.castShadow = true;
        holder.add(mesh);
        this.group.add(holder);
        this.mills.push({ mesh, e });
      } else { lighthouse(k); this.lights1.push(e); }
      this.openings.set(e.id, k.openings);
      this.ranges.push({ id: e.id, from, to: glass.vertexCount });
    }
    const lamps: Entity[] = [];
    for (const e of world.entities.ofKind('prop')) {
      if (e.prop!.type === 'boat') {
        const g = new Geo();
        prop(g, e);
        const m = new THREE.Mesh(g.build(), matter({ vertexColors: true, side: THREE.DoubleSide }));
        m.castShadow = true;
        this.boats.push({ mesh: m, e });
        this.group.add(m);
        continue;
      }
      solid.base = seat(e, e.prop!.type === 'pier' ? 0 : e.y).clone();
      prop(solid, e);
      if (e.prop!.type === 'lamp') lamps.push(e);
    }
    const body = new THREE.Mesh(solid.build(), mat);
    body.castShadow = body.receiveShadow = true;
    this.panes = new THREE.Mesh(glass.build(), glassMaterial());
    const road = new THREE.Mesh(roads(world), matter({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    road.receiveShadow = true;
    snowy(road.material, 'road', 0.55);
    this.group.add(body, this.panes, road);

    this.bulbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshBasicMaterial(), lamps.length);
    const pool = new THREE.CircleGeometry(4.6, 28).rotateX(-Math.PI / 2), n = pool.getAttribute('position').count, k = new Float32Array(n * 3);
    k.set([1, 0.72, 0.36]);
    pool.setAttribute('color', new THREE.BufferAttribute(k, 3));
    this.pools = new THREE.InstancedMesh(pool, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), lamps.length);
    this.pools.renderOrder = 3;
    lamps.forEach((e, i) => {
      const m = seat(e).clone(), p = new THREE.Vector3(0, 3.16, 0.6).applyMatrix4(m);
      this.bulbs.setMatrixAt(i, new THREE.Matrix4().setPosition(p));
      this.pools.setMatrixAt(i, new THREE.Matrix4().setPosition(p.x, e.y + 0.2, p.z));
    });
    this.group.add(this.bulbs, this.pools);

    this.beam = new THREE.Mesh(new THREE.ConeGeometry(3.6, 46, 20, 1, true).translate(0, -23, 0).rotateZ(Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { power: { value: 0 } },
      vertexShader: 'varying float d; void main(){ d = position.x / 46.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float d; uniform float power; void main(){ float a = pow(1.0 - clamp(d, 0.0, 1.0), 2.2) * power; gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * a, a); }',
    }));
    this.beam.renderOrder = 4;
    this.group.add(this.beam);
    this.lights();
  }

  /** Copy the simulation's light switches onto the windows and lamps. */
  lights(): void {
    const c = this.panes.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (const r of this.ranges) {
      const on = this.world.entities.get(r.id)?.building?.lightsOn, k = on ? GLASS_LIT : GLASS_DAY;
      for (let i = r.from; i < r.to; i++) c.setXYZ(i, k.r, k.g, k.b);
    }
    c.needsUpdate = true;
    const lit = this.world.entities.ofKind('prop').some((p) => p.prop!.on);
    (this.bulbs.material as THREE.MeshBasicMaterial).color.set(lit ? '#ffe0a0' : '#e9e2d0');
    this.pools.visible = lit;
  }
  animate(seconds: number, night: number, wind = 1): void {
    // Unlit panes should darken with the sky rather than glow.
    this.dim(1 - night * 0.82);
    this.pools.material.opacity = 0.42 * night;
    const lamp = this.lights1[0];
    if (lamp) this.beam.position.set(lamp.x, lamp.y + 15.5, lamp.z);
    this.spin = seconds * 0.16; this.seconds = seconds; this.whirl = seconds * 0.42;
    for (const r of this.rounds) { r.deck.rotation.y = this.whirl; r.horses.forEach((h, i) => { h.position.y = 0.42 + this.leap(i); }); }
    for (const b of this.balloons) { const r = VillageView.ride, at = r?.id === b.e.id ? balloonAt(b.e, r.t) : null; b.mesh.position.set(at?.x ?? b.e.x, at?.y ?? b.e.y + 0.1 + Math.max(0, Math.sin(seconds * 0.6)) * 0.12, at?.z ?? b.e.z); b.mesh.rotation.y = b.e.ry; }
    for (const w of this.wheels) { w.rim.rotation.z = -this.spin; w.cabins.forEach((c, i) => { const a = this.spin + (i / WHEEL.cabins) * Math.PI * 2; c.position.set(Math.sin(a) * WHEEL.r, WHEEL.y + Math.cos(a) * WHEEL.r, 0); c.rotation.z = Math.sin(seconds * 0.9 + i) * 0.03; }); }
    for (const m of this.mills) m.mesh.rotation.z = -seconds * 0.55 * wind;
    this.beam.visible = night > 0.05 && !!lamp;
    this.beam.material.uniforms.power!.value = night * 0.34;
    this.beam.rotation.y = seconds * 0.35;
    this.boats.forEach(({ mesh, e }, i) => {
      mesh.position.set(e.x, Math.sin(seconds * 0.9 + i * 2) * 0.07 - 0.12, e.z);
      mesh.rotation.set(Math.sin(seconds * 0.7 + i) * 0.03, e.ry, Math.sin(seconds * 1.1 + i * 3) * 0.05);
    });
  }
  private lastDim = -1;
  private dim(k: number): void {
    if (Math.abs(k - this.lastDim) < 0.02) return;
    this.lastDim = k;
    const c = this.panes.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (const r of this.ranges) {
      if (this.world.entities.get(r.id)?.building?.lightsOn) continue;
      for (let i = r.from; i < r.to; i++) c.setXYZ(i, GLASS_DAY.r * k, GLASS_DAY.g * k, GLASS_DAY.b * k);
    }
    c.needsUpdate = true;
  }
  refreshLights(): void { this.lights(); this.lastDim = -1; }
  dispose(): void { this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
}
