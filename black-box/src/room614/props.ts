import * as THREE from 'three';
import type { CaseData, ContainerId, ItemId, PaintingSpot, SymbolId } from '../core/types';
import { box, cyl, lathe, pillow, surf, tube, xf, type Geo } from '../engine/geo';
import { Button, hitBox, Interactions, Item, Mover, Socket, type Hand, type ItemOptions } from '../engine/interact';
import type { Region } from '../engine/materials';
import type { Physics } from '../engine/physics';
import * as doc from './docs';
import { C, doorLeaf, drawer, frame, lever, moving, number614, type Bit } from './kit';
import { L } from './layout';
import { texture } from './textures';
import type { World } from './world';

const PI = Math.PI, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/** Every object in the suite that can be touched. Behaviour that depends on the puzzle lives in game.ts. */
export class Props {
  readonly items = {} as Record<ItemId | 'note' | 'reservation' | 'handset', Item>;
  readonly torch = new THREE.SpotLight('#5a2bff', 0, 7, 0.42, 0.55, 1.2);
  readonly uv = { pos: { value: new THREE.Vector3() }, dir: { value: new THREE.Vector3(0, 0, -1) }, on: { value: 0 }, seen: [0, 0, 0, 0].map(() => ({ value: 0 })) };
  readonly symbols: THREE.Mesh[] = [];
  readonly paintings = {} as Record<SymbolId, Mover>;
  readonly clockFace = doc.sevenSeg(320, 128);
  readonly safeFace = doc.sevenSeg(256, 72);
  readonly wells = {} as Record<ContainerId, THREE.Object3D>;
  readonly reels: THREE.Object3D[] = [];
  readonly photoInFrame: THREE.Mesh;
  readonly reader: { mesh: THREE.Mesh; set(s: 'off' | 'ready' | 'ok'): void };
  readonly tv: THREE.ShaderMaterial;
  readonly water: THREE.Mesh;
  readonly tapeInside: THREE.Group;
  readonly on = { call: (_h: Hand) => {}, hour: () => {}, minute: () => {}, lamp: () => {}, room: () => {}, bath: () => {}, key: (_k: string) => {}, tv: () => {}, play: () => {}, tap: () => {}, flush: () => {}, peep: () => {}, use: (_i: string, _h: Hand) => {}, place: (_s: string, _i: Item, _h: Hand) => {} };

  constructor(private w: World, readonly ix: Interactions, private phys: Physics, private data: CaseData) {
    const scene = w.scene;
    scene.add(this.torch, this.torch.target);
    this.doors(); this.storage(); this.phoneAndClock(); this.suitcase(); this.safe();
    for (const s of Object.keys(data.paintings) as PaintingSpot[]) this.painting(s, data.paintings[s]);
    this.photoInFrame = this.photoWall();
    [this.tapeInside] = this.recorder();
    this.reader = this.cardReader();
    this.tv = this.television();
    this.water = this.basin();
    this.switches(); this.mirrorMarks(); this.documents(); this.caseItems(); this.clutter();
  }

  // ---------- helpers ----------
  private put(bits: Bit[], pos: number[], rotY = 0, parent: THREE.Object3D = this.w.stage.zones.main, region: Region = 'room') {
    const g = moving(this.w.mats, bits, region); g.position.fromArray(pos); g.rotation.y = rotY; parent.add(g); return g;
  }
  private picture(map: THREE.Texture, w: number, h: number, rough = 0.8, bend = 0): THREE.Mesh {
    const g = bend ? xf(surf(12, 4, (u, v) => [(u - 0.5) * w, (0.5 - v) * h, Math.sin(u * PI) * bend + (1 - v) * (1 - v) * bend * 0.6]), [0, 0, 0]) : new THREE.PlaneGeometry(w, h);
    if (bend) { g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); if (g.attributes.normal.getZ(0) < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } g.computeVertexNormals(); } }
    return new THREE.Mesh(g, this.w.mats.wire(new THREE.MeshStandardMaterial({ map, roughness: rough, side: THREE.FrontSide }), 'probe'));
  }
  private mover(id: string, obj: THREE.Object3D, kind: 'hinge' | 'slide', axis: THREE.Vector3, max: number, name: string, hits: [number[], number[]][], solids?: { c: number[]; h: number[] }[]) {
    const m = this.ix.add(new Mover(id, obj, kind, axis, max, name));
    for (const [s, p] of hits) hitBox(m, obj, s, p);
    if (solids) m.body = this.phys.kinematic(solids);
    return m;
  }
  private button(id: string, obj: THREE.Object3D, travel: THREE.Vector3, size: number[], press: (h: Hand) => void, name: string, off = [0, 0, 0]) {
    const b = this.ix.add(new Button(id, obj, travel, press, name)); hitBox(b, obj, size, off); return b;
  }
  private item(id: string, obj: THREE.Object3D, o: ItemOptions) {
    const i = this.ix.add(new Item(id, obj, o));
    i.onUse = h => this.on.use(id, h);
    return i;
  }
  /** A sheet of paper with a printed front and plain back, resting on a surface. */
  private paper(id: string, map: THREE.Texture, w: number, h: number, parent: THREE.Object3D, pos: number[], rot: number[], name: string, text: string, bend = 0.004, rough = 0.85) {
    const g = new THREE.Group(), front = this.picture(map, w, h, rough, bend), back = front.clone(); back.material = this.w.mats.wire(new THREE.MeshStandardMaterial({ color: '#cfc6b0', roughness: 0.95, side: THREE.BackSide }), 'probe');
    g.add(front, back); g.position.fromArray(pos); g.rotation.fromArray(rot as [number, number, number]); parent.add(g);
    const d = Math.max(0.24, Math.max(w / 1.35, h) * 1.45);
    return this.item(id, g, { name, half: [w / 2, h / 2, 0.003], text, density: 200, view: { pos: [0.02, -0.03, -d], rot: [-0.12, -0.03, 0.01] }, grip: { pos: [0, 0.02 + h * 0.3, -0.05], rot: [-0.6, 0, 0] } });
  }

  // ---------- doors and storage ----------
  private doors() {
    const e = L.exit, z = this.w.stage.zones.corridor, w = e.x1 - e.x0 - 0.03;
    // Entrance: hinge on the east jamb, leaf extends west, opens into the corridor.
    const bits: Bit[] = [...doorLeaf(w, e.h - 0.025), ...lever(0.045, -1).map(([l, g, c]): Bit => [l, xf(g, [w - 0.07, 1.0, 0]), c]), ...number614(0.085).map(([l, g, c]): Bit => [l, xf(g, [w / 2, 1.56, -0.03], [0, PI, 0]), c]),
      ['brass', xf(cyl(0.012, 0.012, 0.055, 16), [w / 2, 1.46, 0], [PI / 2, 0, 0]), C.brass], ['brass', xf(box(0.05, 0.03, 0.02), [w - 0.05, 1.32, 0.032]), C.brass], ['brass', xf(tube([[0, 0, 0], [0.03, 0, 0.012], [0.07, 0, 0.012], [0.1, 0, 0]], 0.004, 14, 6), [w - 0.16, 1.32, 0.03]), C.brass]];
    const pivot = new THREE.Group(); pivot.position.set(e.x1 - 0.015, 0.012, 5.735); pivot.rotation.y = PI; z.add(pivot);
    const leaf = moving(this.w.mats, bits); // +z faces the corridor, -z the hallway
    pivot.add(leaf);
    const plan = this.picture(doc.evacuation(), 0.24, 0.3); plan.position.set(w / 2, 1.18, 0.026); pivot.add(plan);
    this.mover('exit', pivot, 'hinge', Y, -1.75, 'Entrance door', [[[w, e.h, 0.09], [w / 2, e.h / 2, 0]]], [{ c: [w / 2, e.h / 2, 0], h: [w / 2, e.h / 2, 0.022] }]);
    const peep = new THREE.Group(); peep.position.set(w / 2, 1.46, 0.03); pivot.add(peep);
    this.button('peephole', peep, new THREE.Vector3(), [0.07, 0.07, 0.03], () => this.on.peep(), 'Peephole');

    const d = L.bathDoor, bw = d.z1 - d.z0 - 0.03, bp = new THREE.Group(); bp.position.set(1.325, 0.015, d.z0 + 0.015); bp.rotation.y = -PI / 2; z.add(bp);
    const bb: Bit[] = [...doorLeaf(bw, d.h - 0.03, '#b9a690', 0.04), ...lever(0.04, -1).map(([l, g, c]): Bit => [l, xf(g, [bw - 0.06, 1.0, 0]), c])]; bp.add(moving(this.w.mats, bb));
    this.mover('bathDoor', bp, 'hinge', Y, -1.5, 'Bathroom door', [[[bw, d.h, 0.08], [bw / 2, d.h / 2, 0]]], [{ c: [bw / 2, d.h / 2, 0], h: [bw / 2, d.h / 2, 0.02] }]).set(-1.42, true);
    this.w.reflect(bp, moving(this.w.mats, bb.map(([l, g, c]): Bit => [l, g.clone(), c]), 'room', true));

    const k = L.ward, kw = (k.z1 - k.z0) / 2 - 0.004;
    for (const s of [0, 1]) {
      const p = new THREE.Group(); p.position.set(k.x0 + 0.012, 0.02, s ? k.z1 : k.z0); p.rotation.y = s ? PI / 2 : -PI / 2; z.add(p);
      const leafBits = [...doorLeaf(kw, k.h - 0.03, C.walnut, 0.026), ['brass', xf(cyl(0.006, 0.006, 0.2, 10), [kw - 0.05, 1.05, s ? -0.045 : 0.045]), C.brass] as Bit, ...[-0.08, 0.08].map((y): Bit => ['brass', xf(cyl(0.005, 0.005, 0.034, 8), [kw - 0.05, 1.05 + y, s ? -0.028 : 0.028], [PI / 2, 0, 0]), C.brass])];
      p.add(moving(this.w.mats, leafBits)); this.w.reflect(p, moving(this.w.mats, leafBits.map(([l, g, c]): Bit => [l, g.clone(), c]), 'room', true));
      this.mover('wardrobe' + s, p, 'hinge', Y, s ? 1.75 : -1.75, 'Wardrobe door', [[[kw, k.h, 0.07], [kw / 2, k.h / 2, 0]]], [{ c: [kw / 2, k.h / 2, 0], h: [kw / 2, k.h / 2, 0.013] }]);
    }
  }
  private drawerAt(id: string, w: number, h: number, d: number, pos: number[], rotY: number, travel: number, name = 'Drawer', bits = drawer(w, h, d)) {
    const g = this.put(bits, pos, rotY);
    const m = this.mover(id, g, 'slide', Z, travel, name, [[[w, h, 0.07], [0, 0, 0.012]]], [{ c: [0, 0, -0.01], h: [w / 2, h / 2, 0.01] }, { c: [0, -h / 2 + 0.02, -d / 2 - 0.02], h: [w / 2 - 0.02, 0.006, d / 2] }]);
    const well = new THREE.Group(); well.position.set(0, -h / 2 + 0.026, -0.02 - d / 2); g.add(well); g.userData.well = well;
    return m;
  }
  private storage() {
    const s = L.stand, fx = s.x + s.d / 2 + 0.002, up = s.h - 0.125, lo = 0.215;
    for (const [id, z] of [['standClock', s.zClock], ['standPhone', s.zPhone]] as const) this.drawerAt(id, s.w - 0.05, 0.2, 0.33, [fx, up - 0.01, z], PI / 2, 0.24);
    this.drawerAt('standPhoneLow', s.w - 0.05, 0.165, 0.33, [fx, lo, s.zPhone], PI / 2, 0.24);
    // The hidden compartment looks like a fixed panel: no handle, no gap to speak of.
    const w = s.w - 0.05, plain = drawer(w, 0.165, 0.33).filter(b => b[0] !== 'brass');
    plain.push(['walnut', xf(box(w - 0.09, 0.09, 0.008, { bevel: 0.003 }), [0, 0, 0.002]), C.walnutDark], ['weave', xf(box(w - 0.06, 0.006, 0.3, { bevel: 0.002 }), [0, -0.05, -0.18]), '#5d1f22']);
    const m = this.drawerAt('hidden', w, 0.165, 0.33, [fx, lo, s.zClock], PI / 2, 0.27, 'Hidden compartment', plain);
    this.wells.drawer = m.obj.userData.well as THREE.Object3D;
    const d = L.desk, dz = d.z1 - 0.25, dx = d.x0 + 0.018;
    this.drawerAt('desk0', 0.37, 0.27, 0.42, [dx, 0.565, dz], -PI / 2, 0.3); this.drawerAt('desk1', 0.37, 0.27, 0.42, [dx, 0.262, dz], -PI / 2, 0.3);
    const c = L.console, cl = (c.z1 - c.z0) / 3;
    for (let i = 0; i < 3; i++) this.drawerAt('console' + i, cl - 0.03, 0.44, 0.38, [c.x0 - 0.002, 0.33, c.z0 + cl * (i + 0.5)], -PI / 2, 0.28);
  }

  // ---------- bedside ----------
  private phoneAndClock() {
    const s = L.stand, y = s.h;
    const base = this.put([
      ['plastic', xf(surf(1, 1, () => [0, 0, 0]), [0, -9, 0]), '#111'],
      ['plastic', xf(box(0.2, 0.035, 0.18, { bevel: 0.012 }), [0, 0.02, 0]), '#18181a'], ['plastic', xf(box(0.19, 0.03, 0.1, { bevel: 0.012 }), [0, 0.045, -0.035], [0.12, 0, 0]), '#18181a'],
      ...[-1, 1].map((k): Bit => ['plastic', xf(box(0.045, 0.034, 0.05, { bevel: 0.01 }), [k * 0.075, 0.066, -0.04]), '#18181a']),
      ['chrome', xf(lathe([[0.05, 0], [0.054, 0.003], [0.052, 0.006], [0.046, 0.006]], 36), [0, 0.042, 0.043], [0.25, 0, 0]), C.steel],
      ...Array.from({ length: 12 }, (_, i): Bit => ['plastic', xf(box(0.018, 0.008, 0.014, { bevel: 0.003 }), [(i % 3 - 1) * 0.026, 0.048 + (1.5 - Math.floor(i / 3)) * 0.0052, 0.043 - (1.5 - Math.floor(i / 3)) * 0.02], [0.25, 0, 0]), '#e9e4d6']),
    ], [s.x + 0.06, y + 0.002, s.zPhone - 0.05], PI / 2 - 0.12);
    const hs = moving(this.w.mats, [['plastic', tube([[-0.095, 0, 0], [-0.07, 0.022, 0], [0, 0.03, 0], [0.07, 0.022, 0], [0.095, 0, 0]], 0.0135, 30, 12), '#18181a'], ...[-1, 1].map((k): Bit => ['plastic', xf(lathe([[0, -0.012], [0.024, -0.012], [0.028, -0.004], [0.026, 0.012], [0.012, 0.022]], 24), [k * 0.09, -0.004, 0], [0, 0, k * -0.25]), '#18181a'])]);
    hs.position.set(0, 0.096, -0.04); base.add(hs);
    this.items.handset = this.item('handset', hs, { name: 'Telephone', half: [0.115, 0.03, 0.028], tethered: true, view: { pos: [0.21, -0.1, -0.34], rot: [0.2, 0.5, 1.2] }, grip: { pos: [0, 0.01, -0.04], rot: [0, PI / 2, 0] } });
    const cord = new THREE.Mesh(tube(Array.from({ length: 60 }, (_, i) => { const t = i / 59, a = i * 1.4; return [0.1 + t * 0.08 + Math.cos(a) * 0.006, 0.012 + Math.sin(a) * 0.006 + Math.sin(t * PI) * 0.01, -0.02 + t * 0.09]; }), 0.0017, 220, 5), this.w.mats.wire(new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.5 }), 'probe')); base.add(cord);

    const clock = this.put([['plastic', xf(box(0.19, 0.075, 0.09, { bevel: 0.012 }), [0, 0.0385, 0]), '#2a2422'], ['walnut', xf(box(0.194, 0.012, 0.094, { bevel: 0.004 }), [0, 0.008, 0]), C.walnut], ['plastic', xf(box(0.15, 0.052, 0.004, { bevel: 0.001 }), [0, 0.042, 0.045]), '#050505']], [s.x + 0.08, y + 0.001, s.zClock + 0.06], PI / 2 - 0.18);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.142, 0.0568 * 0.86), new THREE.MeshBasicMaterial({ map: this.clockFace.tex, toneMapped: false })); face.position.set(0, 0.042, 0.0476); clock.add(face);
    for (const [k, name, fn] of [[-1, 'Hour', () => this.on.hour()], [1, 'Minute', () => this.on.minute()]] as const) {
      const b = this.put([['plastic', box(0.05, 0.014, 0.024, { bevel: 0.004 }), '#d8cfb8']], [k * 0.045, 0.081, 0.012], 0, clock);
      const lab = this.picture(texture(label(k < 0 ? 'HOUR' : 'MIN')), 0.044, 0.018); lab.rotation.x = -PI / 2; lab.position.y = 0.0076; b.add(lab);
      this.button('clock' + name, b, new THREE.Vector3(0, -0.005, 0), [0.075, 0.03, 0.05], fn, name + ' button', [0, 0.004, 0]).repeat = true;
    }
  }

  // ---------- suitcase ----------
  private suitcase() {
    const r = L.rack, W = 0.68, D = 0.44, H = 0.13, t = 0.008, hide = '#b07a52', edge = '#6b4128';
    const shell = (up: number, h: number): Bit[] => [
      ['leather', xf(box(W, t, D, { bevel: 0.003 }), [0, up > 0 ? t / 2 : h - t / 2, 0]), hide],
      ...[-1, 1].flatMap((k): Bit[] => [['leather', xf(box(t, h, D, { bevel: 0.002 }), [k * (W / 2 - t / 2), h / 2, 0]), hide], ['leather', xf(box(W, h, t, { bevel: 0.002 }), [0, h / 2, k * (D / 2 - t / 2)]), hide]]),
      ...[-1, 1].flatMap(a => [-1, 1].map((b): Bit => ['leather', xf(box(0.05, h * 0.55, 0.05, { bevel: 0.01 }), [a * (W / 2 - 0.022), up > 0 ? h * 0.26 : h * 0.74, b * (D / 2 - 0.022)]), edge])),
      ...[-0.2, 0.2].map((x): Bit => ['leather', xf(box(0.032, h + 0.002, D + 0.008, { bevel: 0.003 }), [x, h / 2 + (up > 0 ? -0.002 : 0.002), 0]), edge]),
      ['linen', xf(box(W - 0.02, 0.003, D - 0.02, { bevel: 0.001 }), [0, up > 0 ? t + 0.002 : h - t - 0.002, 0]), '#7d3a38'],
    ];
    const base = this.put([...shell(1, H), ['brass', xf(tube([[-0.06, 0, 0], [-0.055, 0, -0.03], [0.055, 0, -0.03], [0.06, 0, 0]], 0.007, 24, 10), [0, H * 0.6, -D / 2]), edge], ['brass', xf(box(0.045, 0.04, 0.008, { bevel: 0.003 }), [0, H - 0.02, -D / 2 - 0.004]), C.brass], ['matte', xf(cyl(0.004, 0.004, 0.002, 10), [0, H - 0.024, -D / 2 - 0.009], [PI / 2, 0, 0]), '#050505']], [r.x, r.h, r.z], 0);
    this.phys.addSolid({ min: [r.x - W / 2, r.h, r.z - D / 2], max: [r.x + W / 2, r.h + 0.012, r.z + D / 2] });
    const lid = new THREE.Group(); lid.position.set(0, H, D / 2); base.add(lid);
    const lg = moving(this.w.mats, [...shell(-1, 0.075), ...[-0.2, 0.2].map((x): Bit => ['brass', xf(box(0.04, 0.03, 0.006, { bevel: 0.002 }), [x, 0.004, -D / 2 - 0.004]), C.brass])]); lg.position.z = -D / 2; lid.add(lg);
    this.mover('suitcase', lid, 'hinge', X, 1.75, 'Suitcase', [[[W, 0.085, D], [0, 0.04, -D / 2]]], [{ c: [0, 0.04, -D / 2], h: [W / 2, 0.038, D / 2] }]);
    const k = this.ix.add(new Socket('suitcaseLock', i => i.id === 'key', (i, h) => this.on.place('suitcaseLock', i, h), 'Suitcase lock')); hitBox(k, base, [0.12, 0.1, 0.07], [0, H - 0.02, -D / 2 - 0.02]);
    const well = new THREE.Group(); well.position.set(0, 0.014, 0); base.add(well); this.wells.suitcase = well;
  }

  // ---------- safe ----------
  private safe() {
    const s = L.safe, W = 0.42, H = 0.28, D = 0.34, t = 0.012, col = '#3b3f42';
    const b = this.put([['metal', xf(box(W, t, D), [0, t / 2, 0]), col], ['metal', xf(box(W, t, D), [0, H - t / 2, 0]), col], ...[-1, 1].map((k): Bit => ['metal', xf(box(t, H, D), [k * (W / 2 - t / 2), H / 2, 0]), col]), ['metal', xf(box(W, H, t), [0, H / 2, -D / 2 + t / 2]), col], ['weave', xf(box(W - 0.03, 0.005, D - 0.03, { bevel: 0.001 }), [0, t + 0.002, 0]), '#24302d']], [3.36, 0.778, s.z], -PI / 2, this.w.stage.zones.corridor);
    this.phys.addSolid({ min: [3.19, 0.778, s.z - W / 2], max: [3.53, 0.792, s.z + W / 2] }); this.phys.addSolid({ min: [3.19, 0.778 + H - t, s.z - W / 2], max: [3.53, 0.778 + H, s.z + W / 2] });
    const dw = W - 0.006, door = new THREE.Group(); door.position.set(-dw / 2, 0.003, D / 2); b.add(door);
    const dh = H - 0.006;
    door.add(moving(this.w.mats, [['metal', xf(box(dw, dh, 0.022, { bevel: 0.004 }), [dw / 2, dh / 2, 0.011]), '#4a4f53'], ['plastic', xf(box(0.125, 0.225, 0.006, { bevel: 0.002 }), [dw - 0.085, dh / 2, 0.024]), '#0d0e0f'], ['chrome', xf(lathe([[0, 0.03], [0.024, 0.028], [0.027, 0.012], [0.02, 0]], 26), [0.09, dh / 2, 0.022], [PI / 2, 0, 0]), C.steel], ['chrome', xf(box(0.075, 0.014, 0.012, { bevel: 0.004 }), [0.09, dh / 2, 0.054]), C.steel]]));
    this.mover('safe', door, 'hinge', Y, -1.9, 'Safe', [[[dw, dh, 0.05], [dw / 2, dh / 2, 0.005]]], [{ c: [dw / 2, dh / 2, 0.011], h: [dw / 2, dh / 2, 0.011] }]);
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.105, 0.03), new THREE.MeshBasicMaterial({ map: this.safeFace.tex, toneMapped: false })); disp.position.set(dw - 0.085, dh / 2 + 0.088, 0.0275); door.add(disp);
    '123456789C0E'.split('').forEach((k, i) => {
      const g = this.put([['plastic', box(0.03, 0.03, 0.009, { bevel: 0.003 }), k === 'E' ? '#2f6b48' : k === 'C' ? '#7a2f28' : '#c9c4b6']], [dw - 0.085 + (i % 3 - 1) * 0.036, dh / 2 + 0.045 - Math.floor(i / 3) * 0.036, 0.031], 0, door);
      const m = this.picture(texture(label(k === 'E' ? '\u2713' : k === 'C' ? '\u2715' : k, k === 'E' || k === 'C' ? '#f0ead8' : '#1a1a1a', 64)), 0.024, 0.024); m.position.z = 0.0049; (m.material as THREE.MeshStandardMaterial).transparent = true; g.add(m);
      this.button('safe' + k, g, new THREE.Vector3(0, 0, -0.004), [0.034, 0.034, 0.02], () => this.on.key(k), k === 'E' ? 'Enter' : k === 'C' ? 'Clear' : k, [0, 0, 0.004]);
    });
    const well = new THREE.Group(); well.position.set(0, t + 0.006, 0.02); b.add(well); this.wells.safe = well;
  }

  // ---------- pictures ----------
  private painting(spot: PaintingSpot, sym: SymbolId) {
    const w = 0.44, h = 0.54, P: Record<PaintingSpot, [number[], number, THREE.Object3D]> = { southWall: [[-2.12, 1.6, 2.5], PI, this.w.stage.zones.main], desk: [[3, 1.58, -1.3], -PI / 2, this.w.stage.zones.main], corridor: [[1.4, 1.6, 4.72], PI / 2, this.w.stage.zones.corridor], bathroom: [[1.3, 1.72, 4.72], -PI / 2, this.w.stage.zones.bath] };
    const [pos, rot, zone] = P[spot], root = new THREE.Group(); root.position.fromArray(pos); root.rotation.y = rot; zone.add(root);
    const num = this.picture(doc.behind(sym, this.data.numbers[sym]!), w - 0.1, h - 0.1, 0.95); num.position.z = 0.003; root.add(num);
    const pv = new THREE.Group(); pv.position.set(-w / 2, 0, 0.012); root.add(pv);
    const bits: Bit[] = [...frame(w, h, 0.045, '#a48a5c', 'walnut').map(([l, g, c]): Bit => [l, xf(g, [w / 2, 0, 0]), c]), ['walnut', xf(box(w - 0.03, h - 0.03, 0.005, { bevel: 0.001 }), [w / 2, 0, 0.002]), '#8d7a60']];
    const art = this.picture(doc.painting(sym), w - 0.088, h - 0.088, 0.5); art.position.set(w / 2, 0, 0.007); pv.add(moving(this.w.mats, bits), art);
    this.paintings[sym] = this.mover('painting.' + sym, pv, 'hinge', Y, -2.0, 'Painting', [[[w, h, 0.06], [w / 2, 0, 0.01]]]);
    if (spot === 'bathroom' || spot === 'corridor') {
      const twin = moving(this.w.mats, bits.map(([l, g, c]): Bit => [l, g.clone(), c]), 'room', true), a2 = art.clone(); a2.material = this.w.mats.wire((art.material as THREE.MeshStandardMaterial).clone(), 'probe', 'room', true); twin.add(a2); this.w.reflect(pv, twin);
    }
  }
  private photoWall() {
    const f = L.frame, n = L.niche, main = this.w.stage.zones.main;
    const root = this.put([...frame(0.42, 0.34, 0.036), ['paper', xf(box(0.36, 0.28, 0.002, { bevel: 0.0005 }), [0, 0, 0.002]), '#3a3630']], [f.x, f.y, 2.499], PI, main);
    const photo = this.picture(texture(doc.photograph(document.createElement('canvas'), 1)), 0.29, 0.2175, 0.35); photo.position.z = 0.006; photo.visible = false; root.add(photo);
    const s = this.ix.add(new Socket('frame', i => i.id === 'photo', (i, h) => this.on.place('frame', i, h), 'Empty frame')); hitBox(s, root, [0.42, 0.34, 0.09], [0, 0, 0.03]);
    // Niche lining and the papered panel that hides it.
    const w = n.w, h = n.y1 - n.y0, my = (n.y0 + n.y1) / 2;
    this.put([['walnut', xf(box(w, 0.012, n.d), [0, -h / 2 + 0.002, n.d / 2]), C.walnut], ['walnut', xf(box(w, 0.012, n.d), [0, h / 2 + 0.004, n.d / 2]), C.walnut], ...[-1, 1].map((k): Bit => ['walnut', xf(box(0.012, h, n.d), [k * (w / 2 + 0.004), 0, n.d / 2]), C.walnut]), ['walnut', xf(box(w, h, 0.01), [0, 0, n.d]), C.walnutDark]], [n.x, my, 2.502], 0, main);
    const pg = xf(new THREE.PlaneGeometry(w, h), [0, 0, 0], [0, PI, 0]), uv = pg.attributes.uv, p = pg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, -(n.x + p.getX(i)), my + p.getY(i)); // continue the wallpaper pattern
    const panel = moving(this.w.mats, [['wallpaper', pg], ['walnut', xf(box(w, h, 0.008), [0, 0, 0.006]), C.walnut]]); panel.position.set(n.x, my, 2.5005); main.add(panel);
    const m = this.mover('niche', panel, 'slide', X, 0.375, 'Panel', []); m.enabled = () => false;
    const inner = m.set.bind(m); m.set = (v: number, q = false) => { inner(v, q); panel.position.z = 2.5005 + Math.min(1, v / 0.02) * 0.012; };
    return photo;
  }
  private recorder(): [THREE.Group] {
    const n = L.niche, g = this.put([['plastic', xf(box(0.26, 0.055, 0.14, { bevel: 0.008 }), [0, 0.028, 0]), '#2b2c2e'], ['metal', xf(box(0.25, 0.004, 0.06, { bevel: 0.001 }), [0, 0.056, 0.036]), '#8f9396'], ['plastic', xf(box(0.112, 0.004, 0.07, { bevel: 0.001 }), [-0.05, 0.056, -0.03]), '#0c0d0e'], ...Array.from({ length: 6 }, (_, i): Bit => ['metal', xf(box(0.06, 0.003, 0.004, { bevel: 0.001 }), [0.075, 0.057, -0.052 + i * 0.009]), '#777b7e'])], [n.x, n.y0 + 0.012, 2.578], PI);
    const tape = moving(this.w.mats, [['plastic', box(0.1, 0.012, 0.063, { bevel: 0.002 }), '#1a1b1d']]); const lab = this.picture(doc.cassette(), 0.094, 0.059); lab.rotation.x = -PI / 2; lab.position.y = 0.0066; tape.add(lab);
    for (const x of [-0.0205, 0.0205]) { const r = new THREE.Mesh(xf(cyl(0.005, 0.005, 0.002, 6), [0, 0, 0]), this.w.mats.wire(new THREE.MeshStandardMaterial({ color: '#ddd' }), 'probe')); r.position.set(x, 0.0075, -0.005); tape.add(r); this.reels.push(r); }
    tape.position.set(-0.05, 0.063, -0.03); tape.visible = false; g.add(tape);
    const s = this.ix.add(new Socket('deck', i => i.id === 'cassette', (i, h) => this.on.place('deck', i, h), 'Cassette player')); hitBox(s, g, [0.28, 0.12, 0.16], [0, 0.05, 0]);
    const b = this.put([['plastic', box(0.05, 0.014, 0.022, { bevel: 0.004 }), '#b5432f']], [0.075, 0.066, 0.04], 0, g); const pl = this.picture(texture(label('PLAY', '#fff')), 0.044, 0.016); pl.rotation.x = -PI / 2; pl.position.y = 0.0075; (pl.material as THREE.MeshStandardMaterial).transparent = true; b.add(pl);
    this.button('play', b, new THREE.Vector3(0, -0.006, 0), [0.08, 0.05, 0.06], () => this.on.play(), 'Play', [0, 0.01, 0]);
    return [tape];
  }
  private cardReader() {
    const tex = { off: doc.reader('off'), ready: doc.reader('ready'), ok: doc.reader('ok') };
    const g = this.put([['plastic', box(0.085, 0.13, 0.022, { bevel: 0.006 }), '#1a1c1e']], [1.545, 1.12, 5.689], PI, this.w.stage.zones.corridor);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.076, 0.114), new THREE.MeshBasicMaterial({ map: tex.off })); m.position.z = 0.0115; g.add(m);
    const s = this.ix.add(new Socket('reader', i => i.id === 'keycard', (i, h) => this.on.place('reader', i, h), 'Card reader')); hitBox(s, g, [0.12, 0.17, 0.08], [0, 0, 0.02]);
    return { mesh: m, set: (k: 'off' | 'ready' | 'ok') => { m.material.map = tex[k]; m.material.color.setScalar(k === 'off' ? 0.35 : 1.4); } };
  }

  // ---------- room services ----------
  private television() {
    const c = L.console, z = (c.z0 + c.z1) / 2, [cv, g] = [document.createElement('canvas'), 0]; void g; cv.width = 1024; cv.height = 576; const q = cv.getContext('2d')!;
    q.fillStyle = '#12302c'; q.fillRect(0, 0, 1024, 576); q.fillStyle = '#d9b978'; q.textAlign = 'center'; q.font = '64px Georgia'; q.fillText('Welcome back.', 512, 250); q.font = '32px Georgia'; q.fillText('ROOM 614   ·   NIGHT 1 OF 1', 512, 330); q.font = 'italic 24px Georgia'; q.fillText('We hope you enjoy your next stay.', 512, 470);
    const mat = new THREE.ShaderMaterial({ uniforms: { uMap: { value: texture(cv) }, uTime: { value: 0 }, uOn: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D uMap; uniform float uTime, uOn; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23))) * 43758.5); }
        void main(){ vec2 u = vUv; float roll = step(0.985, h(vec2(floor(uTime * 3.0), 2.0))); u.x += (h(vec2(floor(u.y * 90.0), floor(uTime * 20.0))) - 0.5) * (0.004 + roll * 0.1);
        vec3 c = texture2D(uMap, u).rgb * (0.9 + 0.1 * sin(u.y * 700.0)); c = mix(c, vec3(h(floor(u * vec2(240.0, 135.0)) + fract(uTime) * 50.0)) * 0.6, 0.06 + roll * 0.6);
        vec3 off = vec3(0.006, 0.007, 0.008) + 0.012 * smoothstep(0.7, 0.2, length(vUv - vec2(0.2, 0.75))); gl_FragColor = vec4(mix(off, c * 1.3, uOn), 1.0);
        #include <colorspace_fragment>
        }` });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.72), mat); m.rotation.y = -PI / 2; m.position.set(2.9115, 1.35, z); this.w.stage.zones.main.add(m);
    const b = new THREE.Group(); b.position.set(2.905, 0.99, z); this.w.stage.zones.main.add(b); this.button('tv', b, new THREE.Vector3(), [0.05, 0.75, 1.3], () => this.on.tv(), 'Television', [0, 0.36, 0]);
    return mat;
  }
  private basin() {
    const zc = (L.mirror.z0 + L.mirror.z1) / 2, x = L.bath.x0 + 0.1;
    const wm = new THREE.Mesh(cyl(0.005, 0.007, 0.28, 10), new THREE.MeshBasicMaterial({ color: '#b9d2d6', transparent: true, opacity: 0.35 })); wm.position.set(x + 0.128, 0.885, zc); wm.visible = false; this.w.stage.zones.bath.add(wm);
    const h = this.put([['brass', lathe([[0.012, 0], [0.012, 0.03], [0.022, 0.034], [0.022, 0.044], [0, 0.048]], 18), C.brass], ['brass', xf(cyl(0.004, 0.004, 0.07, 8), [0, 0.04, 0], [PI / 2, 0, 0]), C.brass]], [x, 0.86, zc + 0.12], 0, this.w.stage.zones.bath);
    this.button('tap', h, new THREE.Vector3(0, -0.004, 0), [0.07, 0.09, 0.09], () => this.on.tap(), 'Tap', [0, 0.03, 0]);
    const f = new THREE.Group(); f.position.set(0.1, 0.8, 2.795); this.w.stage.zones.bath.add(f); this.button('flush', f, new THREE.Vector3(), [0.12, 0.06, 0.12], () => this.on.flush(), 'Flush');
    return wm;
  }
  private switches() {
    const plate = (id: string, pos: number[], rot: number, zone: THREE.Object3D, name: string, fn: () => void) => {
      const g = this.put([['brass', box(0.08, 0.12, 0.007, { bevel: 0.003 }), C.brass]], pos, rot, zone), r = this.put([['plastic', box(0.034, 0.064, 0.012, { bevel: 0.004 }), '#e6dfcd']], [0, 0, 0.006], 0, g);
      this.button(id, r, new THREE.Vector3(0, 0, -0.003), [0.1, 0.14, 0.05], fn, name, [0, 0, 0.01]);
    };
    plate('roomSwitch', [1.404, 1.15, 2.78], PI / 2, this.w.stage.zones.corridor, 'Ceiling lights', () => this.on.room());
    plate('bathSwitch', [1.404, 1.15, 4.24], PI / 2, this.w.stage.zones.corridor, 'Bathroom light', () => this.on.bath());
    const s = L.stand; // touching either bedside lamp works both, as hotels do
    for (const z of [s.zClock - 0.1, s.zPhone + 0.12]) { const g = new THREE.Group(); g.position.set(s.x - 0.08, s.h + 0.16, z); this.w.stage.zones.main.add(g); this.button('lamp' + z, g, new THREE.Vector3(), [0.16, 0.32, 0.16], () => this.on.lamp(), 'Lamp'); }
    const d = new THREE.Group(); d.position.set(2.74, 0.93, -1.8); this.w.stage.zones.main.add(d); this.button('deskLamp', d, new THREE.Vector3(), [0.22, 0.34, 0.24], () => this.on.room(), 'Desk lamp');
  }

  // ---------- ultraviolet ----------
  private uvMat(map: THREE.Texture, seen: { value: number }, keep = 1) {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uMap: { value: map }, uPos: this.uv.pos, uDir: this.uv.dir, uOn: this.uv.on, uSeen: seen },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uPos, uDir; uniform float uOn, uSeen; varying vec2 vUv; varying vec3 vW;
        void main(){ vec3 d = vW - uPos; float l = length(d), c = dot(d / l, uDir); float k = uOn * smoothstep(0.9, 0.97, c) * smoothstep(4.5, 1.0, l); float a = texture2D(uMap, vUv).a;
        gl_FragColor = vec4(vec3(0.35, 0.95, 1.0) * a * (k * 1.5 + uSeen * ${keep.toFixed(2)}), 1.0);
        #include <colorspace_fragment>
        }` });
  }
  private mirrorMarks() {
    const m = L.mirror, zc = (m.z0 + m.z1) / 2, y = 1.6, bath = this.w.stage.zones.bath;
    this.data.order.forEach((s, i) => { // read left to right when facing the glass
      const q = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.2625), this.uvMat(doc.uvMark(s, i), this.uv.seen[i], 0.16)); q.rotation.y = PI / 2; q.position.set(L.bath.x0 + 0.004, y, zc - (i - 1.5) * 0.28); bath.add(q); this.symbols.push(q);
    });
    const none = { value: 0 }, add = (t: string, n: number, w: number, h: number, pos: number[], rot: number[], zone: THREE.Object3D) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.uvMat(doc.uvScrawl(t, n), none, 0)); q.position.fromArray(pos); q.rotation.fromArray(rot as [number, number, number]); zone.add(q); };
    add('', 97, 1.5, 0.75, [-2.993, 1.85, 0.3], [0, PI / 2, 0], this.w.stage.zones.main);
    add('not the first time', 0, 1.1, 0.55, [-1.2, 1.75, 2.492], [0, PI, 0], this.w.stage.zones.main);
    add('it is always 614', 0, 0.9, 0.45, [2.2, 2.3, 5.692], [0, PI, 0], this.w.stage.zones.corridor);
  }

  // ---------- things to pick up ----------
  private documents() {
    const main = this.w.stage.zones.main, d = L.desk, s = L.stand, flat = -PI / 2, t = this.data.text;
    this.items.note = this.paper('note', doc.note(this.data), 0.148, 0.19, main, [2.62, d.h + 0.006, -1.24], [flat, 0, -PI / 2 + 0.14], 'Handwritten note', t.note.replaceAll('\n', ' '));
    const time = this.data.time;
    this.items.reservation = this.paper('reservation', doc.reservation(this.data), 0.2, 0.138, main, [s.x + 0.115, s.h + 0.0035, s.zPhone - 0.085], [flat, 0, PI / 2 - 0.34], 'Reservation card', `The Vale Hotel. Guest ${t.guest}. Room 614. One night. Check-in ${time.hour}:${String(time.minute).padStart(2, '0')} ${time.pm ? 'PM' : 'AM'}, circled in red. In the margin: "the clock stopped when you arrived."`, 0.001);
    this.paper('booklet', doc.booklet(), 0.15, 0.21, main, [2.6, d.h + 0.006, -0.78], [flat, 0, -PI / 2 - 0.2], 'Guest services booklet', 'Front desk: lift the handset. Wardrobe safe: four digits. Lights: switch by the entrance. Check-out is at your discretion.', 0.002, 0.45);
    this.paper('receipt0', doc.receipt(0), 0.075, 0.158, main, [2.76, d.h + 0.008, -1.52], [flat, 0, -PI / 2 + 0.6], 'Bar receipt', 'One UV torch. One cassette. One photograph. Charged to: self. Signed: you.', 0.008);
    this.paper('receipt1', doc.receipt(1), 0.075, 0.158, main, [-1.44, 0.527, -1.9], [flat, 0, 0.9], 'Bar receipt', 'Four coffees. One guest.', 0.008);
  }
  private caseItems() {
    const slots: Record<ContainerId, number[][]> = { drawer: [[-0.08, 0], [0.1, 0]], suitcase: [[-0.21, -0.04], [-0.04, 0.08], [0.05, -0.1], [0.22, 0.03]], safe: [[-0.1, 0.02], [0.03, 0.0], [0.12, 0.02]] };
    const make: Record<ItemId, (p: THREE.Object3D) => Item> = {
      key: p => { const g = this.put([['brass', xf(lathe([[0.008, -0.0025], [0.0135, -0.0025], [0.0135, 0.0025], [0.008, 0.0025], [0.008, -0.0025]], 26), [-0.024, 0, 0]), C.brass], ['brass', xf(cyl(0.0028, 0.0028, 0.045, 10), [0.012, 0, 0], [0, 0, PI / 2]), C.brass], ['brass', xf(box(0.004, 0.003, 0.012, { bevel: 0.0008 }), [0.024, 0, 0.007]), C.brass], ['brass', xf(box(0.004, 0.003, 0.009, { bevel: 0.0008 }), [0.031, 0, 0.006]), C.brass]], [0, 0.006, 0], 0.5, p); return this.item('key', g, { name: 'Small brass key', half: [0.036, 0.004, 0.013], density: 4000, view: { pos: [0.12, -0.1, -0.32], rot: [0.9, 1.4, 0.1] }, grip: { pos: [0, 0, -0.07], rot: [PI / 2, PI / 2, 0] } }); },
      uv: p => { const g = this.put([['metal', xf(lathe([[0, -0.07], [0.0135, -0.07], [0.014, -0.066], [0.014, 0.03], [0.019, 0.05], [0.0205, 0.052], [0.0205, 0.072], [0.018, 0.072], [0.016, 0.066]], 26), [0, 0, 0], [-PI / 2, 0, 0]), '#26282b'], ['plastic', xf(cyl(0.005, 0.005, 0.004, 14), [0, 0.0145, -0.01]), '#8a5cff']], [0, 0.022, 0], 0.4, p);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0165, 22), new THREE.MeshBasicMaterial({ color: '#241a40' })); lens.rotation.y = PI; lens.position.z = -0.067; g.add(lens); g.userData.lens = lens; return this.item('uv', g, { name: 'Ultraviolet flashlight', half: [0.02, 0.02, 0.072], density: 1500, view: { pos: [0.19, -0.17, -0.38], rot: [0.06, 0.05, 0] }, grip: { pos: [0, 0, -0.03], rot: [0, 0, 0] } }); },
      photo: p => this.paper('photo', texture(doc.photograph(document.createElement('canvas'), 1)), 0.155, 0.116, p, [0, 0.004, 0], [-PI / 2, 0, PI - 0.25], 'Torn-out photograph', 'Someone standing at the door of room 614. The face has been scratched away. The edge is torn, as if it was pulled out of a frame.', 0.003, 0.35),
      photo2: p => this.paper('photo2', texture(doc.photograph(document.createElement('canvas'), 1)), 0.155, 0.116, p, [0, 0.004, 0], [-PI / 2, 0, 0.15], 'Photograph of a frame', 'The frame on the wall of this room. In the picture, the torn-out photograph is still inside it.', 0.003, 0.35),
      message: p => this.paper('message', doc.message(this.data), 0.17, 0.108, p, [0, 0.004, 0], [-PI / 2, 0, PI + 0.12], 'Handwritten message', this.data.text.message.replaceAll('\n', ' '), 0.004),
      keycard: p => this.paper('keycard', doc.keycard(), 0.0856, 0.054, p, [0, 0.004, 0], [-PI / 2, 0, 0.3], 'Room keycard', 'The Vale Hotel, room 614.', 0.0001, 0.3),
      cassette: p => { const g = this.put([['plastic', box(0.1, 0.012, 0.063, { bevel: 0.002 }), '#1a1b1d']], [0, 0.008, 0], -0.2, p); const l = this.picture(doc.cassette(), 0.094, 0.059); l.rotation.x = -PI / 2; l.position.y = 0.0063; g.add(l); return this.item('cassette', g, { name: 'Cassette tape', half: [0.05, 0.006, 0.032], text: 'The label reads: "for me, next time."', density: 900, view: { pos: [0.08, -0.08, -0.3], rot: [1.1, 0, 0] }, grip: { pos: [0, 0.01, -0.06], rot: [0.5, 0, 0] } }); },
    };
    for (const c of Object.keys(this.data.contents) as ContainerId[]) this.data.contents[c].forEach((id, i) => {
      const spot = new THREE.Group(), q = slots[c][i]; spot.position.set(q[0], 0.001 * i, q[1]); this.wells[c].add(spot); const it = make[id](spot); this.items[id] = it;
      if (c === 'suitcase') spot.rotation.y = PI; // turned to face someone standing at the rack
    });
  }
  private clutter() {
    const main = this.w.stage.zones.main;
    const cup = (id: string, pos: number[], rot: number) => { const g = this.put([['gloss', lathe([[0, -0.038], [0.024, -0.038], [0.026, -0.036], [0.036, 0.0], [0.04, 0.04], [0.0375, 0.04], [0.033, 0.0], [0.022, -0.032], [0, -0.033]], 30), '#ece7da'], ['gloss', tube([[0.037, 0.024, 0], [0.06, 0.02, 0], [0.058, -0.012, 0], [0.032, -0.014, 0]], 0.0042, 18, 8), '#ece7da'], ['gloss', xf(cyl(0.031, 0.031, 0.001, 24), [0, -0.006, 0]), '#2a150b']], pos, rot, main); this.item(id, g, { name: 'Coffee, long cold', half: [0.04, 0.04, 0.04], density: 500, view: { pos: [0.2, -0.18, -0.42], rot: [0, 0.6, 0] } }); };
    cup('cup0', [-1.55, 0.56, -2.03], 0.7); cup('cup1', [2.83, 0.8, -0.72], 2.4); cup('cup2', [-1.38, 0.56, -2.06], 3); cup('cup3', [2.62, 0.639, 0.06], 1.2);
    const pen = this.put([['gloss', xf(cyl(0.0045, 0.004, 0.12, 12), [0, 0, 0], [0, 0, PI / 2]), '#12233a'], ['brass', xf(cyl(0.0048, 0.0048, 0.01, 12), [0.01, 0, 0], [0, 0, PI / 2]), C.brass], ['brass', xf(cyl(0.004, 0.0008, 0.014, 10), [-0.066, 0, 0], [0, 0, PI / 2]), C.brass]], [2.54, 0.768, -1.38], 0.9, main); this.item('pen', pen, { name: 'Hotel pen', half: [0.07, 0.005, 0.005], density: 1200 });
    const remote = this.put([['plastic', box(0.045, 0.018, 0.16, { bevel: 0.005 }), '#161718'], ...Array.from({ length: 12 }, (_, i): Bit => ['plastic', xf(box(0.008, 0.004, 0.008, { bevel: 0.002 }), [(i % 3 - 1) * 0.012, 0.01, -0.03 + Math.floor(i / 3) * 0.018]), i ? '#777' : '#b5432f'])], [2.68, 0.611, 0.6], 1.2, main); this.item('remote', remote, { name: 'Television remote', half: [0.023, 0.01, 0.08], density: 800, view: { pos: [0.16, -0.14, -0.36], rot: [0.25, 0.1, 0] } });
    const well = this.ix.movers.get('desk0')!.obj.userData.well as THREE.Object3D, bible = this.put([['leather', box(0.13, 0.032, 0.19, { bevel: 0.005 }), '#51302a'], ['paper', xf(box(0.122, 0.024, 0.185, { bevel: 0.001 }), [0.006, 0, 0]), '#e9dfc4'], ['brass', xf(box(0.05, 0.001, 0.05), [0, 0.0165, -0.02]), C.brass]], [0, 0.02, 0.05], 0.2, well); this.item('ledger', bible, { name: 'Guest ledger', half: [0.065, 0.017, 0.095], text: 'Every line is the same handwriting. Every line says 614. The last line is still wet.', density: 700, view: { pos: [0.05, -0.08, -0.36], rot: [1.2, 0, 0] } });
    const soap = this.put([['plastic', lathe([[0, -0.05], [0.017, -0.05], [0.018, -0.046], [0.018, 0.02], [0.009, 0.03], [0.009, 0.034]], 22), '#b9a77a'], ['plastic', xf(cyl(0.011, 0.011, 0.018, 18), [0, 0.042, 0]), '#17181a']], [-0.93, 0.911, 4.62], 0, this.w.stage.zones.bath); this.item('soap', soap, { name: 'Bath gel', half: [0.018, 0.05, 0.018], density: 900 });
    void pillow;
  }
  /** Every hit volume inside a container only works once that container is open. */
  gate(open: (c: ContainerId) => boolean) {
    for (const c of Object.keys(this.data.contents) as ContainerId[]) for (const id of this.data.contents[c]) { const it = this.items[id]; it.enabled = () => it.state !== 'home' || open(c); }
    const led = this.ix.items.get('ledger')!, d0 = this.ix.movers.get('desk0')!; led.enabled = () => led.state !== 'home' || d0.value > 0.1;
  }
}

function label(t: string, color = '#2a2422', size = 0): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = size || 128; c.height = size || 52; const g = c.getContext('2d')!;
  if (!size && color === '#2a2422') { g.fillStyle = '#d8cfb8'; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = color; g.font = `bold ${size ? 46 : 36}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, c.width / 2, c.height / 2 + 2); return c;
}
export type { Geo };
