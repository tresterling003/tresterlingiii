import * as THREE from 'three';
import { SKIN, matter } from './look';
import { TABLE } from '../sim/fete';
import { CROPS } from '../sim/garden';
import { postSpot } from '../sim/round';
import { PARK, lotPoint } from '../sim/town';
import type { World } from '../sim/world';
import { Geo, blob } from './geo';

/** What the game wants shown for gardens, parties and passers-by. Written by Life, read here. */
export interface Extra {
  /** Beats still to come, in seconds from now, and how well the last one went. */
  dance: { x: number; y: number; z: number; ry: number; beats: number[]; flash: number; good: boolean } | null;
  say: { id: string; text: string } | null;
}
const SOIL = '#6b4a33', RIM = '#a67a50', DARK = '#4a3b31', MANY = 12;

function bed(): THREE.BufferGeometry {
  const g = new Geo().wear(SOIL, SKIN.soil).box(1.9, 0.18, 1.2, SOIL, 0, 0.1, 0);
  for (const s of [-1, 1]) g.box(2.06, 0.26, 0.09, RIM, 0, 0.12, s * 0.62).box(0.09, 0.26, 1.2, RIM, s * 0.99, 0.12, 0);
  for (let i = 0; i < 3; i++) g.add(new THREE.CapsuleGeometry(0.1, 1.6, 3, 8), '#7d583d', { y: 0.17, z: (i - 1) * 0.38, rz: Math.PI / 2, sx: 0.7 });
  return g.build();
}
/** A full-grown bed of one crop, with or without its fruit. */
function crop(kind: string, ready: boolean): THREE.BufferGeometry {
  const g = new Geo(), leaf = '#6f9f45', leaf2 = '#86b552', each = (nx: number, nz: number, f: (x: number, z: number, i: number) => void) => { for (let i = 0; i < nx * nz; i++) f(((i % nx) - (nx - 1) / 2) * (1.7 / nx), (Math.floor(i / nx) - (nz - 1) / 2) * 0.38, i); };
  const tuft = (x: number, z: number, h: number, n: number, y = 0.2) => { for (let k = 0; k < n; k++) { const a = k * 2.4 + x * 7; g.add(blob(0.07, 1), k % 2 ? leaf : leaf2, { x: x + Math.cos(a) * 0.05, y: y + h * 0.5, z: z + Math.sin(a) * 0.05, sx: 0.55, sy: h * 8, rx: Math.sin(a) * 0.5, rz: -Math.cos(a) * 0.5 }); } };
  if (kind === 'radishes') each(6, 3, (x, z) => { tuft(x, z, 0.16, 4); if (ready) g.ball(0.065, '#d9486a', x, 0.215, z, 1); });
  if (kind === 'tomatoes') each(4, 2, (x, z, i) => { z *= 1.4; g.post(0.014, 0.014, 0.95, RIM, x, 0.15, z, 5); for (let k = 0; k < 6; k++) g.ball(0.13 - k * 0.008, k % 2 ? leaf : leaf2, x + Math.sin(k * 2 + i) * 0.07, 0.32 + k * 0.13, z + Math.cos(k * 2.4) * 0.07, 1); if (ready) for (let k = 0; k < 6; k++) g.ball(0.055, '#dc4a34', x + Math.sin(k * 1.9 + i) * 0.17, 0.35 + k * 0.11, z + Math.cos(k * 1.9 + i) * 0.17, 1); });
  if (kind === 'strawberries') each(5, 3, (x, z, i) => { for (let k = 0; k < 5; k++) g.ball(0.085, k % 2 ? leaf : leaf2, x + Math.cos(k * 1.3) * 0.09, 0.26 + (k % 2) * 0.04, z + Math.sin(k * 1.3) * 0.08, 1, { sy: 0.45 }); if (ready) for (let k = 0; k < 3; k++) g.add(new THREE.ConeGeometry(0.045, 0.085, 7), '#d8344a', { x: x + Math.cos(k * 2.1 + i) * 0.13, y: 0.25, z: z + Math.sin(k * 2.1 + i) * 0.12, rx: Math.PI }); });
  if (kind === 'sunflowers') each(4, 2, (x, z, i) => { z *= 1.4; const h = 1.35 + (i % 3) * 0.14; g.post(0.025, 0.018, h, '#6f9a42', x, 0.15, z, 6); for (let k = 0; k < 4; k++) g.ball(0.12, k % 2 ? leaf : leaf2, x + (k % 2 ? 0.12 : -0.12), 0.45 + k * 0.22, z, 1, { sy: 0.3, sz: 0.7 }); g.ball(0.1, '#6d4a2c', x, h + 0.2, z + 0.04, 1, { sz: 0.45 }); if (ready) for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283; g.add(blob(0.07, 1), k % 2 ? '#f3bd34' : '#ffd457', { x: x + Math.cos(a) * 0.15, y: h + 0.2 + Math.sin(a) * 0.15, z: z + 0.03, sx: 1.4, sy: 0.6, sz: 0.3, rz: a }); } });
  if (kind === 'pumpkin') { each(4, 3, (x, z, i) => { for (let k = 0; k < 3; k++) g.ball(0.17, (k + i) % 2 ? leaf : leaf2, x + Math.cos(k * 2 + i) * 0.13, 0.27 + (k % 2) * 0.07, z + Math.sin(k * 2 + i) * 0.11, 1, { sy: 0.3 }); }); if (ready) { for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283; g.ball(0.24, k % 2 ? '#e8812c' : '#f0953f', 0.1 + Math.cos(a) * 0.17, 0.46, Math.sin(a) * 0.17, 2, { sy: 1.05 }); } g.post(0.05, 0.03, 0.16, '#6d7a3a', 0.1, 0.68, 0, 6, { rz: 0.25 }); } }
  return g.build();
}
function postBox(): THREE.BufferGeometry {
  const red = '#c23f34', g = new Geo().post(0.34, 0.34, 0.14, DARK, 0, 0, 0, 20).post(0.29, 0.29, 1.15, red, 0, 0.14, 0, 20, { shade: [0.85, 1.05] }).post(0.35, 0.35, 0.09, red, 0, 1.29, 0, 20).add(new THREE.SphereGeometry(0.34, 18, 8, 0, 6.3, 0, 1.57), red, { y: 1.36, sy: 0.45 }).box(0.3, 0.05, 0.03, '#2b2420', 0, 1.08, 0.285).box(0.24, 0.16, 0.02, '#fffaf0', 0, 0.82, 0.285);
  for (const [x, y, z, s] of [[0.75, 0, 0.1, 0.5], [0.78, 0.5, 0.06, 0.34], [1.3, 0, -0.1, 0.42]] as const) g.box(s, s * 0.8, s, '#cda06a', x, y + s * 0.4, z, { ry: x }).box(s * 1.01, s * 0.81, 0.05, '#f1e4c8', x, y + s * 0.4, z, { ry: x });
  return g.build();
}
function pennant(): THREE.BufferGeometry {
  const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.15, 0.3), new THREE.Vector2(0, 0.6)]), g = new Geo().post(0.05, 0.035, 4.2, '#fbf6ea', 0, 0, 0, 8).ball(0.1, '#e5bd5a', 0, 4.25, 0, 1);
  return g.add(new THREE.ShapeGeometry(s), '#2f8a72', { x: 0.03, y: 3.5 }).add(new THREE.ShapeGeometry(s).rotateY(Math.PI), '#2f8a72', { x: 0.03, y: 3.5, sx: -1 }).build();
}

const THEMES: Record<string, { lamps: string[]; bunting: string[]; cloth: string }> = {
  Spring: { lamps: ['#ffc4d6', '#fff0c8', '#ffd7a0'], bunting: ['#f0a0b8', '#fff4e2', '#9cc98a'], cloth: '#f6b8c8' }, Summer: { lamps: ['#ffcf6a', '#ff9d5c', '#ffe9b0'], bunting: ['#f2b84b', '#3f8f8b', '#fbf1de'], cloth: '#3f8f8b' },
  Autumn: { lamps: ['#ffb04a', '#ff8a3c', '#ffdc92'], bunting: ['#c8653d', '#e0a33a', '#8b5a3c'], cloth: '#b5583a' }, Winter: { lamps: ['#cfe8ff', '#fff4d8', '#a8d4ff'], bunting: ['#c23f44', '#f7f4ec', '#3f7a5a'], cloth: '#b83a40' },
};
const POLES = 8, RING = 10.6, SKY = 34;

/** Garden beds, the courier's post box, flags on places you own, parties, and speech over people's heads. */
export class Extras {
  readonly group = new THREE.Group();
  readonly show: Extra = { dance: null, say: null };
  private mat = matter({ vertexColors: true, side: THREE.DoubleSide });
  private glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  private beds: THREE.InstancedMesh;
  private crops = new Map<string, [THREE.InstancedMesh, THREE.InstancedMesh]>();
  private post: THREE.Mesh;
  private flags: THREE.InstancedMesh;
  private balls: THREE.InstancedMesh;
  private fair: THREE.Group | null = null;
  private fairKey = '';
  private lanterns: THREE.InstancedMesh;
  private pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private target: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private rings: THREE.InstancedMesh;
  private bubble: THREE.Sprite;
  private words = '';
  private canvas = document.createElement('canvas');
  private wait = 0;

  constructor() {
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; i.castShadow = i.receiveShadow = m === this.mat; this.group.add(i); return i; };
    this.beds = many(bed(), this.mat, MANY);
    for (const k of Object.keys(CROPS)) this.crops.set(k, [many(crop(k, false), this.mat, MANY), many(crop(k, true), this.mat, MANY)]);
    this.post = new THREE.Mesh(postBox(), this.mat); this.post.castShadow = true;
    this.flags = many(pennant(), this.mat, 40);
    this.balls = many(new THREE.IcosahedronGeometry(0.13, 2), matter({ color: '#f0bf45', emissive: '#4a3000' }), 120);
    // Paper lanterns drifting up into the night.
    this.lanterns = many(new Geo().post(0.24, 0.33, 0.62, '#ffb562', 0, 0, 0, 10, { shade: [1.5, 0.75] }).post(0.33, 0.2, 0.1, '#e8904a', 0, 0.62, 0, 10).build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0 }), SKY);
    const disc = new THREE.CircleGeometry(15, 40).rotateX(-Math.PI / 2), n = disc.getAttribute('position').count, k = new Float32Array(n * 3);
    k.set([1, 0.62, 0.3]);
    disc.setAttribute('color', new THREE.BufferAttribute(k, 3));
    this.pool = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    this.pool.renderOrder = 3;
    this.target = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 10, 40), new THREE.MeshBasicMaterial({ color: '#ffc93d', toneMapped: false, depthTest: false, transparent: true }));
    this.target.renderOrder = 24;
    this.rings = many(new THREE.TorusGeometry(0.2, 0.012, 8, 40), new THREE.MeshBasicMaterial({ color: '#fffaf0', toneMapped: false, depthTest: false, transparent: true, opacity: 0.9 }), 6);
    this.rings.renderOrder = 23;
    this.canvas.width = 640; this.canvas.height = 200;
    this.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(this.canvas), transparent: true, toneMapped: false, depthWrite: false, fog: false }));
    this.bubble.material.map!.colorSpace = THREE.SRGBColorSpace;
    this.bubble.scale.set(1.9, 0.594, 1); this.bubble.center.set(0.5, 0);
    this.target.visible = this.bubble.visible = this.pool.visible = false;
    this.group.add(this.post, this.pool, this.target, this.bubble);
  }

  private write(text: string): void {
    if (text === this.words) return;
    this.words = text;
    const g = this.canvas.getContext('2d')!, W = 640;
    g.clearRect(0, 0, W, 200);
    let size = 44;
    do g.font = `600 ${size}px "Bricolage Grotesque Variable", sans-serif`; while (g.measureText(text).width > 580 && (size -= 2) > 20);
    const w = Math.min(W - 8, g.measureText(text).width + 60), x = (W - w) / 2;
    g.fillStyle = '#f8f1e2'; g.beginPath(); g.roundRect(x, 40, w, 100, 34); g.fill();
    g.beginPath(); g.moveTo(296, 136); g.lineTo(344, 136); g.lineTo(320, 172); g.fill();
    g.fillStyle = '#2f2a24'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, 92);
    this.bubble.material.map!.needsUpdate = true;
  }
  private dress(world: World): void {
    const on = world.fete.on, key = on ? `${world.id}:${on.from}` : '';
    if (key === this.fairKey) return;
    this.fairKey = key;
    if (this.fair) { this.fair.removeFromParent(); this.fair.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.fair = null; }
    if (!on) return;
    const t = THEMES[on.season]!, g = new Geo(), l = new Geo(), H = (x: number, z: number) => world.terrain.heightAt(x, z), tops: THREE.Vector3[] = [];
    for (let i = 0; i < POLES; i++) {
      const a = ((i + 0.5) / POLES) * Math.PI * 2, x = PARK.x + Math.sin(a) * RING, z = PARK.z + Math.cos(a) * RING, y = H(x, z);
      g.post(0.09, 0.07, 4.6, '#fbf6ea', x, y - 0.2, z, 8).ball(0.15, '#e5bd5a', x, y + 4.5, z, 1);
      tops.push(new THREE.Vector3(x, y + 4.3, z));
    }
    const hub = new THREE.Vector3(PARK.x, H(PARK.x, PARK.z) + 6.2, PARK.z), at = new THREE.Vector3();
    g.post(0.08, 0.06, 3.8, '#fbf6ea', hub.x, hub.y - 3.6, hub.z, 8).ball(0.26, '#e5bd5a', hub.x, hub.y + 0.3, hub.z, 2);
    let n = 0;
    const string = (a: THREE.Vector3, b: THREE.Vector3, sag: number, flags: boolean) => {
      const len = a.distanceTo(b), steps = Math.round(len / 0.62), prev = a.clone(), keep = g.base, turn = new THREE.Quaternion(), x = new THREE.Vector3(1, 0, 0);
      const link = (to: THREE.Vector3) => { const d = to.clone().sub(prev), l = d.length(); g.base = new THREE.Matrix4().compose(prev.clone().addScaledVector(d, 0.5), turn.setFromUnitVectors(x, d.normalize()), new THREE.Vector3(1, 1, 1)); g.box(l + 0.02, 0.02, 0.02, DARK, 0, 0, 0); g.base = keep; prev.copy(to); };
      for (let i = 1; i < steps; i++) {
        const k = i / steps;
        at.lerpVectors(a, b, k); at.y -= Math.sin(k * Math.PI) * sag;
        link(at);
        if (flags && i % 2) g.add(new THREE.ConeGeometry(0.17, 0.36, 3).rotateX(Math.PI), t.bunting[n++ % 3]!, { x: at.x, y: at.y - 0.18, z: at.z, sz: 0.25, ry: Math.atan2(-(b.z - a.z), b.x - a.x) });
        else if (!flags && i % 3 === 0) l.add(blob(0.17, 2), t.lamps[n++ % 3]!, { x: at.x, y: at.y - 0.2, z: at.z, sy: 1.15 });
      }
      link(b);
    };
    tops.forEach((p, i) => { string(p, tops[(i + 1) % POLES]!, 0.7, true); string(p, hub, 1.0, false); });
    // The cake table, with the band's corner beside it.
    const { x, z } = TABLE, y = H(x, z), face = Math.atan2(PARK.x - x, PARK.z - z);
    g.base = new THREE.Matrix4().makeRotationY(face).setPosition(x, y, z);
    g.box(2.6, 0.85, 0.95, t.cloth, 0, 0.42, 0, { shade: [0.82, 1.03] }).box(2.7, 0.05, 1.05, '#fffaf0', 0, 0.87, 0);
    g.post(0.34, 0.34, 0.24, '#f3e2c4', 0, 0.9, 0, 22).post(0.25, 0.25, 0.2, '#f7ecd6', 0, 1.14, 0, 22).post(0.16, 0.16, 0.17, '#f3e2c4', 0, 1.34, 0, 18);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; g.ball(0.045, t.bunting[0]!, Math.cos(a) * 0.29, 1.17, Math.sin(a) * 0.29, 1); }
    for (const s of [-1, 1]) { g.post(0.14, 0.26, 0.16, '#8fb7b6', s * 0.85, 0.9, 0, 14); for (let i = 0; i < 6; i++) g.ball(0.08, t.lamps[i % 3]!, s * 0.85 + Math.cos(i) * 0.11, 1.1, Math.sin(i * 1.7) * 0.11, 1); }
    // Accordion and drum on stools.
    g.post(0.34, 0.34, 0.42, '#c8553d', 2.6, 0.45, 0.2, 20).post(0.36, 0.36, 0.05, '#fffaf0', 2.6, 0.86, 0.2, 20).post(0.2, 0.2, 0.45, RIM, 2.6, 0, 0.2, 10).post(0.2, 0.2, 0.5, RIM, -2.5, 0, 0.2, 10).box(0.62, 0.42, 0.3, '#8e2f34', -2.5, 0.72, 0.2).box(0.2, 0.36, 0.26, '#fbf1de', -2.5, 0.72, 0.21);
    g.base = new THREE.Matrix4();
    const extra = (r: number, n2: number, f: (x: number, y: number, z: number, i: number) => void) => { for (let i = 0; i < n2; i++) { const a = (i / n2) * Math.PI * 2 + 0.2, ex = PARK.x + Math.sin(a) * r, ez = PARK.z + Math.cos(a) * r; f(ex, H(ex, ez), ez, i); } };
    if (on.season === 'Autumn') extra(RING - 0.7, 8, (x, y, z) => { for (let k = 0; k < 8; k++) g.ball(0.2, k % 2 ? '#e8812c' : '#f0953f', x + Math.cos(k * 0.785) * 0.14, y + 0.2, z + Math.sin(k * 0.785) * 0.14, 1); g.post(0.04, 0.03, 0.14, '#6d7a3a', x, y + 0.38, z, 5); });
    if (on.season === 'Spring') extra(RING - 0.7, 16, (x, y, z, i) => { for (let k = 0; k < 7; k++) g.ball(0.13, [t.bunting[0]!, '#fff4e2', '#7ba64b', '#f7cf6a'][(k + i) % 4]!, x + Math.cos(k * 0.9) * 0.2, y + 0.16 + (k % 3) * 0.05, z + Math.sin(k * 0.9) * 0.2, 1); });
    if (on.season === 'Winter') extra(RING - 0.9, 4, (x, y, z) => { g.post(0.13, 0.1, 0.5, '#6d5139', x, y, z, 8); for (let k = 0; k < 4; k++) g.add(new THREE.ConeGeometry(0.95 - k * 0.2, 0.95, 12), '#3f6b4a', { x, y: y + 0.8 + k * 0.55, z }); for (let k = 0; k < 20; k++) { const u = k / 20, r = 0.92 - u * 0.75; l.ball(0.06, t.lamps[k % 3]!, x + Math.cos(k * 2.4) * r, y + 0.55 + u * 2, z + Math.sin(k * 2.4) * r, 1); } l.ball(0.14, '#ffe08a', x, y + 3, z, 1); });
    if (on.season === 'Summer') extra(RING - 0.7, 12, (x, y, z, i) => { g.post(0.05, 0.05, 1.1, RIM, x, y, z, 6); l.add(blob(0.13, 1), t.lamps[i % 3]!, { x, y: y + 1.2, z, sy: 1.5 }); });
    this.fair = new THREE.Group();
    const solid = new THREE.Mesh(g.build(), this.mat); solid.castShadow = true;
    this.fair.add(solid, new THREE.Mesh(l.build(), this.glow));
    this.group.add(this.fair);
  }

  update(dt: number, seconds: number, world: World, head: (id: string) => { x: number; y: number; z: number } | null, scale: number, night: number, eye: THREE.Vector3): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), full = scale > 0.5;
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.25;
      const n = new Map<THREE.InstancedMesh, number>(), put = (mesh: THREE.InstancedMesh, tint?: string) => { const i = n.get(mesh) ?? 0; if (i >= mesh.instanceMatrix.count) return; mesh.setMatrixAt(i, m); if (tint) mesh.setColorAt(i, c.set(tint)); n.set(mesh, i + 1); };
      for (const e of world.entities.ofKind('bed')) {
        const b = e.bed!;
        q.setFromAxisAngle(up, e.ry);
        m.compose(p.set(e.x, e.y, e.z), q, s.setScalar(1)); put(this.beds, b.wet > world.time ? '#b9aaa4' : '#ffffff');
        if (!b.crop) continue;
        const done = b.grown >= 1, k = done ? 1 : 0.2 + 0.72 * b.grown;
        // Seedlings start small but keep their spacing.
        m.compose(p.set(e.x, e.y + 0.18 * (1 - k), e.z), q, s.set(0.86 + 0.14 * k, k, 0.86 + 0.14 * k)); put(this.crops.get(b.crop)![done ? 1 : 0]);
      }
      for (const e of world.entities.ofKind('building')) {
        const b = e.building!;
        if (!b.yours) continue;
        const [x, z] = lotPoint(e, b.w / 2 - 0.5, b.d / 2 + 0.5), y = world.terrain.heightAt(x, z), k = full ? 1 : 1.35;
        m.compose(p.set(x, y, z), q.setFromAxisAngle(up, e.ry), s.setScalar(k)); put(this.flags);
        for (let i = 0; i < b.yours.level; i++) { m.compose(p.set(x, y + (4.6 + i * 0.34) * k, z), q, s.setScalar(k)); put(this.balls); }
      }
      for (const mesh of [this.beds, this.flags, this.balls, ...[...this.crops.values()].flat()]) { mesh.count = n.get(mesh) ?? 0; mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
      const at = postSpot(world);
      this.post.visible = !!at;
      if (at) { this.post.position.set(at.x, world.terrain.heightAt(at.x, at.z), at.z); this.post.rotation.y = Math.PI; }
      this.dress(world);
    }
    const on = world.fete.on, ground = world.terrain.heightAt(PARK.x, PARK.z), lift = this.lanterns.material as THREE.MeshBasicMaterial;
    lift.opacity += ((on ? night : 0) - lift.opacity) * (1 - Math.exp(-dt * 0.7));
    this.lanterns.count = lift.opacity > 0.02 ? SKY : 0;
    for (let i = 0; i < this.lanterns.count; i++) {
      const t = (seconds * 0.021 + i / SKY) % 1, a = i * 2.4, r = 2 + (i % 7) + t * 22, fade = Math.min(1, t * 9, (1 - t) * 5);
      this.lanterns.setMatrixAt(i, m.compose(p.set(PARK.x + Math.cos(a + t * 1.3) * r + t * 14, ground + 3 + t * 52, PARK.z + Math.sin(a + t * 1.3) * r), q.setFromAxisAngle(up, a + seconds * 0.2), s.setScalar((full ? 1 : 1.7) * fade)));
    }
    this.lanterns.instanceMatrix.needsUpdate = true;
    this.pool.visible = !!on && night > 0.05;
    this.pool.material.opacity = 0.34 * night;
    this.pool.position.set(PARK.x, ground + 0.22, PARK.z);

    const { dance, say } = this.show;
    this.target.visible = !!dance;
    let k = 0;
    if (dance) {
      this.target.position.set(dance.x, dance.y, dance.z); this.target.rotation.y = dance.ry;
      this.target.scale.setScalar(1 + dance.flash * 0.35);
      this.target.material.color.set(dance.flash > 0.05 ? (dance.good ? '#7fe0a8' : '#ff7d6b') : '#ffc93d');
      q.setFromAxisAngle(up, dance.ry);
      for (const t of dance.beats) if (t > -0.12 && t < 1.25 && k < 6) this.rings.setMatrixAt(k++, m.compose(p.set(dance.x, dance.y, dance.z), q, s.setScalar(1 + Math.max(-0.1, t) * 2.7)));
      this.rings.instanceMatrix.needsUpdate = true;
    }
    this.rings.count = k; this.rings.visible = k > 0;
    const who = say && head(say.id);
    this.bubble.visible = !!who;
    if (who) { this.write(say.text); const d = eye.distanceTo(p.set(who.x, who.y + 2, who.z)), z = Math.min(1.6, Math.max(0.8, d * 0.26)); this.bubble.position.set(who.x, who.y + 1.92, who.z); this.bubble.scale.set(1.9 * z, 0.594 * z, 1); }
  }
}
