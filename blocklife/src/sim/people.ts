// The residents you can see: little blocky people who wander around their home, or their
// workplace during work hours. One InstancedMesh for everyone (one draw call): the shader swings
// arms and legs while they walk, turns their heads while they stand, and picks the face that
// matches their mood (smile, straight, frown with sad or cross brows) and blinks.
import * as THREE from 'three';
import { BOX_FACES as FACES } from '../engine/boxgeo';
import { makePersonMaterial } from '../engine/materials';
import { SHADOW_LAYER } from '../engine/shadows';
import type { World } from '../world/world';
import { cellKey } from '../world/world';
import type { Resident, Town } from './town';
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
  /** 0 standing .. 1 walking, eased so limbs settle instead of snapping. */
  swing: number;
  look: number;
  lookTo: number;
  blink: number;
}

const CAP = 256;
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3(1, 1, 1);
const tmpC = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

// body parts (pivots in the shader) and which per-resident colour tints a piece
const BODY = 0;
const LLEG = 1;
const RLEG = 2;
const LARM = 3;
const RARM = 4;
const HEAD = 5;
const OWN = 0;
const SHIRT = 1;
const SKIN = 2;
const HAIR = 3;
const PANTS = 4;
// when a piece shows: always, or for one mood / blink / hairstyle (see shown() in the shader)
const ALWAYS = 0;
const SMILE = 1;
const FLAT = 2;
const FROWN = 3;
const CALM = 4;
const SAD = 5;
const CROSS = 6;
const OPEN = 7;
const SHUT = 8;
const LONG = 9;

const HAIRS = [0x2b1d16, 0x4a3022, 0x6a4a35, 0x8c5a2b, 0xc89b5a, 0x1c1c22, 0x9a3f22, 0x8d8a86];
const TROUSERS = [0x3b4a6b, 0x2f3542, 0x5a4b3a, 0x6b6f78, 0x2a2a30, 0x44506a];

interface Piece {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color?: number;
  part: number;
  slot: number;
  show?: number;
  /** tilt about the z axis (brows), radians */
  rz?: number;
}

function piecesGeometry(pieces: Piece[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const part: number[] = [];
  const idx: number[] = [];
  for (const b of pieces) {
    const c = b.color ?? 0xffffff;
    const r = ((c >> 16) & 255) / 255;
    const g = ((c >> 8) & 255) / 255;
    const bl = (c & 255) / 255;
    const cos = Math.cos(b.rz ?? 0);
    const sin = Math.sin(b.rz ?? 0);
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    for (const F of FACES) {
      const base = pos.length / 3;
      for (const k of F.c) {
        const lx = b.x + k[0] * b.w - cx;
        const ly = b.y + k[1] * b.h - cy;
        pos.push(cx + lx * cos - ly * sin, cy + lx * sin + ly * cos, b.z + k[2] * b.d);
        nor.push(F.n[0] * cos - F.n[1] * sin, F.n[0] * sin + F.n[1] * cos, F.n[2]);
        col.push(r, g, bl);
        part.push(b.part, b.slot, b.show ?? ALWAYS);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

/** A person facing +z, centred on x/z, 3.3 cells (1.65 m) tall. */
function personGeometry(): THREE.BufferGeometry {
  const F = 0.32; // front of the face
  const fz = F;
  const fd = 0.016;
  const DARK = 0x262c3a;
  const MOUTH = 0x6e3434;
  const p: Piece[] = [
    // shoes, legs (trousers), belt
    { x: -0.39, y: 0, z: -0.19, w: 0.36, h: 0.14, d: 0.44, color: 0x2b2522, part: LLEG, slot: OWN },
    { x: 0.03, y: 0, z: -0.19, w: 0.36, h: 0.14, d: 0.44, color: 0x2b2522, part: RLEG, slot: OWN },
    { x: -0.38, y: 0.14, z: -0.17, w: 0.34, h: 1.24, d: 0.34, part: LLEG, slot: PANTS },
    { x: 0.04, y: 0.14, z: -0.17, w: 0.34, h: 1.24, d: 0.34, part: RLEG, slot: PANTS },
    { x: -0.43, y: 1.3, z: -0.22, w: 0.86, h: 0.12, d: 0.44, color: 0x3a2c22, part: BODY, slot: OWN },
    // torso, a little narrower at the waist than the shoulders
    { x: -0.42, y: 1.42, z: -0.22, w: 0.84, h: 0.5, d: 0.44, part: BODY, slot: SHIRT },
    { x: -0.46, y: 1.92, z: -0.24, w: 0.92, h: 0.5, d: 0.48, part: BODY, slot: SHIRT },
    // arms: sleeve, then bare forearm and hand
    { x: -0.68, y: 1.86, z: -0.15, w: 0.22, h: 0.56, d: 0.3, part: LARM, slot: SHIRT },
    { x: 0.46, y: 1.86, z: -0.15, w: 0.22, h: 0.56, d: 0.3, part: RARM, slot: SHIRT },
    { x: -0.665, y: 1.42, z: -0.12, w: 0.19, h: 0.44, d: 0.24, part: LARM, slot: SKIN },
    { x: 0.475, y: 1.42, z: -0.12, w: 0.19, h: 0.44, d: 0.24, part: RARM, slot: SKIN },
    // neck, head, ears, nose
    { x: -0.14, y: 2.4, z: -0.13, w: 0.28, h: 0.14, d: 0.26, part: HEAD, slot: SKIN },
    { x: -0.34, y: 2.52, z: -0.32, w: 0.68, h: 0.7, d: 0.64, part: HEAD, slot: SKIN },
    { x: -0.385, y: 2.76, z: -0.06, w: 0.05, h: 0.16, d: 0.12, part: HEAD, slot: SKIN },
    { x: 0.335, y: 2.76, z: -0.06, w: 0.05, h: 0.16, d: 0.12, part: HEAD, slot: SKIN },
    { x: -0.045, y: 2.74, z: fz, w: 0.09, h: 0.1, d: 0.05, color: 0xf0d8d0, part: HEAD, slot: SKIN },
    // hair: cap, back, sides and a side-swept fringe; long hair adds more at the back and sides
    { x: -0.37, y: 3.08, z: -0.36, w: 0.74, h: 0.2, d: 0.72, part: HEAD, slot: HAIR },
    { x: -0.37, y: 2.7, z: -0.36, w: 0.74, h: 0.38, d: 0.08, part: HEAD, slot: HAIR },
    { x: -0.37, y: 2.88, z: -0.3, w: 0.04, h: 0.2, d: 0.42, part: HEAD, slot: HAIR },
    { x: 0.33, y: 2.88, z: -0.3, w: 0.04, h: 0.2, d: 0.42, part: HEAD, slot: HAIR },
    { x: -0.37, y: 3.05, z: 0.28, w: 0.5, h: 0.08, d: 0.08, part: HEAD, slot: HAIR },
    { x: -0.4, y: 2.28, z: -0.4, w: 0.8, h: 0.5, d: 0.12, part: HEAD, slot: HAIR, show: LONG },
    { x: -0.41, y: 2.5, z: -0.3, w: 0.06, h: 0.4, d: 0.38, part: HEAD, slot: HAIR, show: LONG },
    { x: 0.35, y: 2.5, z: -0.3, w: 0.06, h: 0.4, d: 0.38, part: HEAD, slot: HAIR, show: LONG },
    // eyes (open, or shut for a blink)
    { x: -0.2, y: 2.82, z: fz, w: 0.11, h: 0.13, d: fd, color: DARK, part: HEAD, slot: OWN, show: OPEN },
    { x: 0.09, y: 2.82, z: fz, w: 0.11, h: 0.13, d: fd, color: DARK, part: HEAD, slot: OWN, show: OPEN },
    { x: -0.17, y: 2.9, z: fz + fd, w: 0.04, h: 0.04, d: 0.004, color: 0xffffff, part: HEAD, slot: OWN, show: OPEN },
    { x: 0.12, y: 2.9, z: fz + fd, w: 0.04, h: 0.04, d: 0.004, color: 0xffffff, part: HEAD, slot: OWN, show: OPEN },
    { x: -0.21, y: 2.86, z: fz, w: 0.13, h: 0.03, d: fd, color: DARK, part: HEAD, slot: OWN, show: SHUT },
    { x: 0.08, y: 2.86, z: fz, w: 0.13, h: 0.03, d: fd, color: DARK, part: HEAD, slot: OWN, show: SHUT },
    // brows in the hair colour: relaxed, sad (inner ends up) or cross (inner ends down)
    { x: -0.22, y: 2.98, z: fz, w: 0.15, h: 0.04, d: fd, color: 0xb0b0b0, part: HEAD, slot: HAIR, show: CALM },
    { x: 0.07, y: 2.98, z: fz, w: 0.15, h: 0.04, d: fd, color: 0xb0b0b0, part: HEAD, slot: HAIR, show: CALM },
    { x: -0.22, y: 2.98, z: fz, w: 0.15, h: 0.04, d: fd, color: 0xb0b0b0, part: HEAD, slot: HAIR, show: SAD, rz: 0.4 },
    { x: 0.07, y: 2.98, z: fz, w: 0.15, h: 0.04, d: fd, color: 0xb0b0b0, part: HEAD, slot: HAIR, show: SAD, rz: -0.4 },
    { x: -0.22, y: 2.965, z: fz, w: 0.15, h: 0.04, d: fd, color: 0xb0b0b0, part: HEAD, slot: HAIR, show: CROSS, rz: -0.45 },
    { x: 0.07, y: 2.965, z: fz, w: 0.15, h: 0.04, d: fd, color: 0xb0b0b0, part: HEAD, slot: HAIR, show: CROSS, rz: 0.45 },
    // mouth: smile (corners up), straight, or frown (corners down)
    { x: -0.1, y: 2.62, z: fz, w: 0.2, h: 0.045, d: fd, color: MOUTH, part: HEAD, slot: OWN, show: SMILE },
    { x: -0.15, y: 2.655, z: fz, w: 0.05, h: 0.05, d: fd, color: MOUTH, part: HEAD, slot: OWN, show: SMILE },
    { x: 0.1, y: 2.655, z: fz, w: 0.05, h: 0.05, d: fd, color: MOUTH, part: HEAD, slot: OWN, show: SMILE },
    { x: -0.1, y: 2.64, z: fz, w: 0.2, h: 0.04, d: fd, color: MOUTH, part: HEAD, slot: OWN, show: FLAT },
    { x: -0.1, y: 2.655, z: fz, w: 0.2, h: 0.045, d: fd, color: MOUTH, part: HEAD, slot: OWN, show: FROWN },
    { x: -0.15, y: 2.615, z: fz, w: 0.05, h: 0.05, d: fd, color: MOUTH, part: HEAD, slot: OWN, show: FROWN },
    { x: 0.1, y: 2.615, z: fz, w: 0.05, h: 0.05, d: fd, color: MOUTH, part: HEAD, slot: OWN, show: FROWN },
  ];
  return piecesGeometry(p);
}

function hashId(n: number): number {
  n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  n ^= n >>> 13;
  n = Math.imul(n, 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

/** 0 happy, 1 fine, 2 unhappy, 3 upset about a missed request. */
export function moodOf(r: Resident, absHours: number): number {
  if (r.upsetUntil > absHours) return 3;
  return r.happy >= 62 ? 0 : r.happy >= 38 ? 1 : 2;
}

export class People {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private skin = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  private hair = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  private pants = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  private anim = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private agents = new Map<number, Agent>();
  private cellSets = new WeakMap<Unit, Set<number>>();
  private mat = makePersonMaterial();

  constructor() {
    const geo = personGeometry();
    for (const a of [this.skin, this.hair, this.pants, this.anim]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iSkin', this.skin);
    geo.setAttribute('iHair', this.hair);
    geo.setAttribute('iPants', this.pants);
    geo.setAttribute('iAnim', this.anim);
    this.mesh = new THREE.InstancedMesh(geo, this.mat, CAP);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(SHADOW_LAYER);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
    this.group.add(this.mesh);
  }

  /** How many residents are drawn. */
  get count(): number {
    return this.mesh.count;
  }

  reset(): void {
    this.agents.clear();
    this.mesh.count = 0;
  }

  update(dt: number, town: Town, world: World, absHours: number): void {
    let i = 0;
    const live = new Set<number>();
    const ease = 1 - Math.exp(-dt * 8);
    for (const r of town.residents) {
      if (i >= CAP) break;
      const u = town.placeOf(r, absHours);
      if (!u || !u.cells.length) continue;
      live.add(r.id);
      let a = this.agents.get(r.id);
      if (!a || a.unit !== u.id) {
        a = a ?? {
          unit: u.id,
          x: 0,
          y: 0,
          z: 0,
          tx: 0,
          tz: 0,
          wait: 0,
          yaw: 0,
          phase: 0,
          swing: 0,
          look: 0,
          lookTo: 0,
          blink: Math.random() * 4,
        };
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
      } else {
        a.wait -= dt;
        if (a.wait <= 0) this.spot(u, world, a, false);
      }
      a.swing += ((walking ? 1 : 0) - a.swing) * ease;
      // keep the stride going while the limbs settle, so they swing back to rest
      if (a.swing > 0.01) a.phase += dt * 9;
      else a.phase = 0;
      a.look += ((walking ? 0 : a.lookTo) - a.look) * ease * 0.4;
      a.blink -= dt;
      if (a.blink < 0) a.blink = 2 + Math.random() * 4;
      const h = hashId(r.id);
      const bob = Math.abs(Math.sin(a.phase)) * 0.08 * a.swing;
      tmpP.set(a.x, a.y + bob, a.z);
      tmpQ.setFromAxisAngle(UP, a.yaw);
      tmpM.compose(tmpP, tmpQ, tmpS);
      this.mesh.setMatrixAt(i, tmpM);
      this.mesh.setColorAt(i, tmpC.setHex(r.shirt));
      tmpC.setHex(r.skin).toArray(this.skin.array, i * 3);
      tmpC.setHex(HAIRS[h % HAIRS.length]).toArray(this.hair.array, i * 3);
      tmpC.setHex(TROUSERS[(h >>> 8) % TROUSERS.length]).toArray(this.pants.array, i * 3);
      const flags = moodOf(r, absHours) + (a.blink < 0.14 ? 4 : 0) + ((h >>> 16) % 3 === 0 ? 8 : 0);
      this.anim.setXYZW(i, a.phase, a.swing, a.look, flags);
      i++;
    }
    for (const id of this.agents.keys()) if (!live.has(id)) this.agents.delete(id);
    this.mesh.count = i;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    for (const at of [this.skin, this.hair, this.pants, this.anim]) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, i * at.itemSize);
      at.needsUpdate = true;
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
      a.lookTo = (Math.random() - 0.5) * 1.1;
      return;
    }
    a.wait = 1;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
