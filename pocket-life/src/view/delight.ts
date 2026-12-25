import * as THREE from 'three';
import { matter } from './look';
import { dashStart, favourReady, favourTo } from '../sim/quests';
import { PIER } from '../sim/town';
import type { World } from '../sim/world';
import { Geo, blob } from './geo';

/** What the game wants drawn on top of the island. Written by Life and main, read here. */
export interface Play {
  /** Where the followed goal is. */
  guide: { x: number; y: number; z: number } | null;
  race: { rings: [number, number][]; next: number } | null;
  line: { x: number; z: number; y0: number; bite: boolean; reel: { fish: number; mark: number; size: number; done: number } | null } | null;
  bike: { x: number; y: number; z: number; ry: number } | null;
}
const SPARKS = 130, SHOTS = 7, COLOURS = ['#ffcf5a', '#ff7d6b', '#8fe0c8', '#b9a2ff', '#fff2cf', '#7cc4ff'];

function shell(): THREE.BufferGeometry {
  const g = new Geo();
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.3; g.add(new THREE.CapsuleGeometry(0.042, 0.24, 3, 7), i % 2 ? '#f4c04a' : '#ffdc7d', { x: Math.sin(a) * 0.17, y: 0.1 + Math.cos(a) * 0.17, rz: -a, sz: 0.7, shade: [0.75, 1.15] }); }
  return g.box(0.16, 0.07, 0.07, '#e0a232', 0, 0.05, 0).build();
}
function pouch(): THREE.BufferGeometry { return new Geo().add(blob(0.13, 2), '#b5654a', { y: 0.12, sy: 0.9 }).post(0.05, 0.09, 0.08, '#c97a5a', 0, 0.21, 0, 10).add(new THREE.TorusGeometry(0.055, 0.014, 6, 14), '#f4c04a', { y: 0.22, rx: Math.PI / 2 }).build(); }
function exclaim(): THREE.BufferGeometry { return new Geo().post(0.06, 0.13, 0.42, '#ffc93d', 0, 0.2, 0, 10).ball(0.13, '#ffc93d', 0, 0.62, 0, 2).ball(0.085, '#ffc93d', 0, 0.05, 0, 2).build(); }
function tick(): THREE.BufferGeometry { return new Geo().box(0.13, 0.32, 0.12, '#58b98a', -0.12, 0.2, 0, { rz: 0.8 }).box(0.13, 0.62, 0.12, '#58b98a', 0.12, 0.32, 0, { rz: -0.6 }).build(); }
function flag(): THREE.BufferGeometry {
  const g = new Geo();
  for (const s of [-1, 1]) g.post(0.07, 0.05, 3.1, '#fbf6ea', s * 1.7, 0, 0, 8).ball(0.11, '#e5bd5a', s * 1.7, 3.15, 0, 1);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) g.box(0.28, 0.28, 0.03, (i + j) % 2 ? '#3d342d' : '#fffaf0', -1.54 + i * 0.28, 2.55 + j * 0.28, 0);
  return g.build();
}
export function bicycle(): THREE.BufferGeometry {
  const g = new Geo(), c = '#c8553d', D = '#3d342d', bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number, col: string) => {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), 'YXZ');
    g.add(new THREE.CylinderGeometry(r, r, d.length(), 8), col, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, rx: e.x, ry: e.y, rz: e.z });
  };
  for (const z of [-0.5, 0.55]) { g.add(new THREE.TorusGeometry(0.32, 0.022, 8, 26), D, { y: 0.34, z, ry: Math.PI / 2 }); for (let i = 0; i < 6; i++) g.box(0.008, 0.62, 0.008, '#c9ced0', 0, 0.34, z, { rx: (i * Math.PI) / 6 }); }
  bar(0, 0.34, 0.55, 0, 1.0, 0.4, 0.022, c); bar(0, 0.85, 0.43, 0, 0.36, -0.02, 0.022, c); bar(0, 0.36, -0.02, 0, 0.88, -0.2, 0.022, c); bar(0, 0.8, -0.17, 0, 0.82, 0.42, 0.022, c); bar(0, 0.34, -0.5, 0, 0.8, -0.17, 0.016, c); bar(0, 0.34, -0.5, 0, 0.36, -0.02, 0.016, c);
  bar(-0.29, 1.04, 0.32, 0.29, 1.04, 0.32, 0.016, '#c9ced0');
  for (const s of [-1, 1]) bar(s * 0.29, 1.04, 0.32, s * 0.17, 1.04, 0.32, 0.024, '#8a5f40');
  g.add(blob(0.11, 2), '#8a5f40', { y: 0.92, z: -0.2, sy: 0.35, sz: 1.3 }).box(0.36, 0.22, 0.24, '#cda06a', 0, 0.94, 0.62).box(0.32, 0.03, 0.2, '#8a6547', 0, 1.05, 0.62).ball(0.03, '#e5bd5a', 0.12, 1.08, 0.33, 1);
  return g.build();
}

/** Treasure, favour marks, the race, fishing tackle, fireworks and the rainbow. */
export class Delight {
  readonly group = new THREE.Group();
  readonly play: Play = { guide: null, race: null, line: null, bike: null };
  onBang: () => void = () => {};
  private mat = matter({ vertexColors: true, emissive: '#332200' }, true);
  private bright = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  private finds: Record<'shell' | 'lost', THREE.InstancedMesh>;
  private marks: Record<'ask' | 'done', THREE.InstancedMesh>;
  private arrow: THREE.Mesh;
  private flag: THREE.Mesh;
  private rings: THREE.InstancedMesh;
  private bike: THREE.Mesh;
  private bobber = new THREE.Group();
  private thread: THREE.Line;
  private meter = new THREE.Group();
  private fishMark!: THREE.Mesh;
  private patch!: THREE.Mesh;
  private filled!: THREE.Mesh;
  private bow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private vel = new Float32Array(SPARKS * SHOTS * 3);
  private life = new Float32Array(SHOTS).fill(-1);
  private shot = 0;
  private queue: { t: number; x: number; y: number; z: number; r: number }[] = [];
  private startAt = 0;

  constructor() {
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; this.group.add(i); return i; };
    const one = (g: THREE.BufferGeometry, m: THREE.Material) => { const i = new THREE.Mesh(g, m); i.visible = false; this.group.add(i); return i; };
    this.finds = { shell: many(shell(), this.mat, 16), lost: many(pouch(), this.mat, 8) };
    this.marks = { ask: many(exclaim(), this.bright, 8), done: many(tick(), this.bright, 8) };
    this.arrow = one(new Geo().add(new THREE.ConeGeometry(0.42, 0.7, 4).rotateX(Math.PI), '#ffb52e', { y: 0.35, shade: [0.7, 1.05] }).box(0.24, 0.5, 0.24, '#ffb52e', 0, 0.92, 0).build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, depthTest: false, transparent: true }));
    this.arrow.renderOrder = 22;
    this.flag = one(flag(), this.mat);
    this.rings = many(new THREE.TorusGeometry(1.7, 0.13, 10, 36), new THREE.MeshBasicMaterial({ toneMapped: false }), 60);
    this.bike = one(bicycle(), this.mat);
    this.bobber.add(new THREE.Mesh(new Geo().ball(0.09, '#c8553d', 0, 0.05, 0, 2).add(new THREE.SphereGeometry(0.0905, 14, 6, 0, 6.3, 1.6, 1.6), '#fffaf0', { y: 0.05 }).post(0.01, 0.01, 0.16, '#3d342d', 0, 0.1, 0, 6).build(), this.mat));
    this.thread = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: '#fffaf0' }));
    this.thread.frustumCulled = false;
    // A painted board beside the float: keep the green patch over the fish.
    const flat = (w: number, h: number, c: string, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); m.position.z = z; this.meter.add(m); return m; };
    flat(0.5, 1.72, '#6f5039', 0); flat(0.28, 1.6, '#8fcad3', 0.004).position.x = -0.07; flat(0.09, 1.6, '#4d3728', 0.004).position.x = 0.15;
    this.patch = flat(0.28, 1, '#58b98a', 0.008); this.patch.position.x = -0.07;
    this.filled = flat(0.09, 1, '#ffc93d', 0.008); this.filled.position.x = 0.15;
    const f = new THREE.Shape(); f.moveTo(0.1, 0); f.quadraticCurveTo(0.02, 0.075, -0.05, 0.012); f.lineTo(-0.11, 0.055); f.lineTo(-0.11, -0.055); f.lineTo(-0.05, -0.012); f.quadraticCurveTo(0.02, -0.075, 0.1, 0);
    this.fishMark = new THREE.Mesh(new THREE.ShapeGeometry(f), new THREE.MeshBasicMaterial({ color: '#fffaf0', toneMapped: false })); this.fishMark.position.set(-0.07, 0, 0.012); this.meter.add(this.fishMark);
    this.bobber.visible = this.meter.visible = this.thread.visible = false;
    this.group.add(this.bobber, this.thread, this.meter);

    const bow = new Geo();
    ['#d9584b', '#f0913f', '#f4cf4d', '#6fb26a', '#4f93c4', '#7a68b0'].forEach((c, i) => bow.add(new THREE.RingGeometry(66 - i * 1.7, 67.7 - i * 1.7, 72, 1, 0, Math.PI), c));
    this.bow = new THREE.Mesh(bow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    this.bow.position.set(-6, -8, -30); this.bow.rotation.y = 0.35; this.bow.renderOrder = 2;
    this.group.add(this.bow);

    const P = new THREE.BufferGeometry(), c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = c.height = 32; const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(0.4, '#ffffffcc'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    P.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * SHOTS * 3), 3)); P.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARKS * SHOTS * 3), 3));
    this.sparks = new THREE.Points(P, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    this.sparks.frustumCulled = false; this.sparks.visible = false; this.sparks.renderOrder = 5;
    this.group.add(this.sparks);
  }
  /** Rockets over the pier, or a small burst wherever something good happened. */
  fireworks(n = 14): void { for (let i = 0; i < n; i++) this.queue.push({ t: i * 0.42 + Math.random() * 0.2, x: PIER.x + (Math.random() - 0.5) * 46, y: 38 + Math.random() * 20, z: PIER.z1 + (Math.random() - 0.3) * 18, r: 24 + Math.random() * 12 }); }
  burst(x: number, y: number, z: number, r = 1.6): void { this.queue.push({ t: 0, x, y, z, r }); }

  private fire(b: { x: number; y: number; z: number; r: number }): void {
    const n = this.shot++ % SHOTS, P = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute, C = this.sparks.geometry.getAttribute('color') as THREE.BufferAttribute, a = new THREE.Color(COLOURS[Math.floor(Math.random() * 6)]!), c2 = new THREE.Color(COLOURS[Math.floor(Math.random() * 6)]!);
    this.life[n] = 0;
    for (let i = 0; i < SPARKS; i++) {
      const k = n * SPARKS + i, u = 1 - (2 * (i + 0.5)) / SPARKS, t = i * 2.39996, s = Math.sqrt(1 - u * u), v = b.r * (0.85 + Math.random() * 0.3), c = i % 3 ? a : c2;
      P.setXYZ(k, b.x, b.y, b.z); this.vel.set([Math.cos(t) * s * v, u * v, Math.sin(t) * s * v], k * 3); C.setXYZ(k, c.r * 3, c.g * 3, c.b * 3);
    }
    if (b.r > 5) this.onBang();
  }
  update(dt: number, seconds: number, world: World, head: (id: string) => { x: number; y: number; z: number } | null, big: number, scale: number, day: number, eye: THREE.Vector3): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), full = scale > 0.5, face = (x: number, z: number) => Math.atan2(eye.x - x, eye.z - z);
    const n = { shell: 0, lost: 0 };
    for (const e of world.entities.ofKind('find')) {
      const k = e.find!.type, i = n[k]++;
      if (i >= 16) continue;
      this.finds[k].setMatrixAt(i, m.compose(p.set(e.x, Math.max(0, e.y) + 0.16 + Math.sin(seconds * 2 + i) * 0.05, e.z), q.setFromAxisAngle(up, seconds * 1.4 + i), s.setScalar(full ? 1.15 : 2.1)));
    }
    for (const k of ['shell', 'lost'] as const) { this.finds[k].count = Math.min(n[k], k === 'shell' ? 16 : 8); this.finds[k].instanceMatrix.needsUpdate = true; }
    const c = { ask: 0, done: 0 };
    for (const f of world.quests.favours) {
      const ready = favourReady(world, f);
      if (f.taken && !ready) continue;
      const at = head(f.taken ? favourTo(f) : f.from);
      if (!at) continue;
      const k = f.taken ? 'done' : 'ask';
      this.marks[k].setMatrixAt(c[k]++, m.compose(p.set(at.x, at.y + 2.02 * big + Math.sin(seconds * 3) * 0.05 * big, at.z), q.setFromAxisAngle(up, face(at.x, at.z)), s.setScalar(big * 0.75)));
    }
    for (const k of ['ask', 'done'] as const) { this.marks[k].count = c[k]; this.marks[k].instanceMatrix.needsUpdate = true; }

    const { guide, race, line, bike } = this.play;
    this.arrow.visible = !!guide && !race;
    if (guide) {
      const d = eye.distanceTo(p.set(guide.x, guide.y, guide.z)), k = full ? Math.min(5, Math.max(0.35, d * 0.045)) : Math.max(1.6, 0.011 / scale);
      this.arrow.position.set(guide.x, guide.y + (Math.sin(seconds * 3.2) + 1) * 0.16 * k, guide.z); this.arrow.scale.setScalar(k); this.arrow.rotation.y = seconds * 1.6;
    }
    this.startAt -= dt;
    if (this.startAt <= 0) { this.startAt = 2; const a = dashStart(world); this.flag.visible = !!a; if (a) { this.flag.position.set(a.x, world.terrain.heightAt(a.x, a.z), a.z); this.flag.rotation.y = 0.9; } }
    this.rings.count = race ? Math.min(60, race.rings.length) : 0;
    if (race) {
      race.rings.slice(0, 60).forEach(([x, z], i) => {
        const [bx, bz] = race.rings[i - 1] ?? race.rings[i + 1] ?? [x, z + 1], now = i === race.next;
        this.rings.setMatrixAt(i, m.compose(p.set(x, world.standingHeight(x, z) + 1.55, z), q.setFromAxisAngle(up, Math.atan2(x - bx, z - bz)), s.setScalar(i < race.next ? 0 : now ? 1.08 + Math.sin(seconds * 7) * 0.06 : 0.9)));
        this.rings.setColorAt(i, new THREE.Color(now ? '#ffb52e' : i === race.next + 1 ? '#ffe3a0' : '#fbf3df'));
      });
      this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor!.needsUpdate = true;
    }
    this.bike.visible = !!bike;
    if (bike) { this.bike.position.set(bike.x + Math.sin(bike.ry) * 0.25, bike.y, bike.z + Math.cos(bike.ry) * 0.25); this.bike.rotation.y = bike.ry; }
    this.bobber.visible = this.thread.visible = !!line;
    this.meter.visible = !!line?.reel;
    if (line) {
      const y = line.bite || line.reel ? -0.13 + Math.sin(seconds * 17) * 0.07 : Math.sin(seconds * 2.2) * 0.03, shake = line.reel ? 0.25 : 0, x = line.x + Math.sin(seconds * 4) * shake, z = line.z + Math.cos(seconds * 3.1) * shake;
      this.bobber.position.set(x, y, z); this.bobber.scale.setScalar(1.5);
      const P = this.thread.geometry.getAttribute('position') as THREE.BufferAttribute, a = face(line.x, line.z), d = Math.hypot(eye.x - line.x, eye.z - line.z);
      P.setXYZ(0, line.x + Math.sin(a) * (d - 0.6) + Math.cos(a) * 0.3, line.y0 + 0.75, line.z + Math.cos(a) * (d - 0.6) - Math.sin(a) * 0.3); P.setXYZ(1, x, y + 0.3, z); P.needsUpdate = true;
      const r = line.reel;
      if (r) {
        this.meter.position.set(line.x + Math.cos(a) * 1.05, Math.max(1.05, line.y0 + 0.75), line.z - Math.sin(a) * 1.05); this.meter.rotation.y = a;
        const at = (v: number) => (v - 0.5) * 1.6;
        this.patch.scale.y = r.size * 1.6; this.patch.position.y = at(r.mark); this.fishMark.position.y = at(r.fish);
        this.filled.scale.y = Math.max(0.001, r.done * 1.6); this.filled.position.y = -0.8 + r.done * 0.8;
      }
    }
    this.bow.material.opacity += ((world.quests.rainbow ? 0.5 * day : 0) - this.bow.material.opacity) * (1 - Math.exp(-dt));
    this.bow.visible = this.bow.material.opacity > 0.01;

    for (const b of this.queue) b.t -= dt;
    for (const b of this.queue.filter((x) => x.t <= 0)) this.fire(b);
    this.queue = this.queue.filter((x) => x.t > 0);
    const P = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute, C = this.sparks.geometry.getAttribute('color') as THREE.BufferAttribute;
    let live = false;
    for (let k = 0; k < SHOTS; k++) {
      if (this.life[k]! < 0) continue;
      this.life[k]! += dt;
      const over = this.life[k]! > 2.1, drag = Math.exp(-dt * 1.7), fade = Math.exp(-dt * 1.2);
      live ||= !over;
      for (let i = k * SPARKS; i < (k + 1) * SPARKS; i++) {
        if (over) { C.setXYZ(i, 0, 0, 0); continue; }
        const v = this.vel;
        v[i * 3]! *= drag; v[i * 3 + 1] = v[i * 3 + 1]! * drag - dt * 2.4; v[i * 3 + 2]! *= drag;
        P.setXYZ(i, P.getX(i) + v[i * 3]! * dt, P.getY(i) + v[i * 3 + 1]! * dt, P.getZ(i) + v[i * 3 + 2]! * dt); C.setXYZ(i, C.getX(i) * fade, C.getY(i) * fade, C.getZ(i) * fade);
      }
      if (over) this.life[k] = -1;
      P.needsUpdate = C.needsUpdate = true;
    }
    this.sparks.visible = live || this.life.some((x) => x >= 0);
    this.sparks.material.size = (full ? 0.95 : 1.9) * scale;
  }
}
