import * as THREE from 'three';
import { surf, xf } from '../engine/geo';
import { Button, hitBox, type Hand, Interactions, Item, Mover, Socket, type ItemOptions } from '../engine/interact';
import type { Materials, Region } from '../engine/materials';
import type { Physics } from '../engine/physics';
import { drawer, moving, type Bit } from '../room614/kit';

const PI = Math.PI;
export const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
export const flat = -PI / 2;

/** Makes touchable things. Every room builds its props with these. */
export class Builder {
  /** Items made from paper, which sound like paper. */
  readonly papers = new Set<string>();
  constructor(readonly mats: Materials, readonly ix: Interactions, readonly phys: Physics, protected home: THREE.Object3D) {}
  put(bits: Bit[], pos: number[], rotY = 0, parent: THREE.Object3D = this.home, region: Region = 'room') {
    const g = moving(this.mats, bits, region); g.position.fromArray(pos); g.rotation.y = rotY; parent.add(g); return g;
  }
  group(pos: number[], rotY = 0, parent: THREE.Object3D = this.home) { const g = new THREE.Group(); g.position.fromArray(pos); g.rotation.y = rotY; parent.add(g); return g; }
  /** A printed surface lit by the room. */
  picture(map: THREE.Texture, w: number, h: number, rough = 0.8, bend = 0): THREE.Mesh {
    const g = bend ? xf(surf(12, 4, (u, v) => [(u - 0.5) * w, (0.5 - v) * h, Math.sin(u * PI) * bend + (1 - v) * (1 - v) * bend * 0.6]), [0, 0, 0]) : new THREE.PlaneGeometry(w, h);
    if (bend) { g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); if (g.attributes.normal.getZ(0) < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } g.computeVertexNormals(); } }
    return new THREE.Mesh(g, this.mats.wire(new THREE.MeshStandardMaterial({ map, roughness: rough, side: THREE.FrontSide }), 'probe'));
  }
  /** A picture hung on something. */
  hang(map: THREE.Texture, w: number, h: number, pos: number[], rotY = 0, parent: THREE.Object3D = this.home, rough = 0.85) { const m = this.picture(map, w, h, rough); m.position.fromArray(pos); m.rotation.y = rotY; parent.add(m); return m; }
  /** Lifts a clue out of the dark a little, so it can be read without lighting the room up. */
  lift<T extends THREE.Mesh>(m: T, k = 0.3): T { const q = m.material as unknown as THREE.MeshStandardMaterial; q.emissive.set('#ffffff'); q.emissiveMap = q.map; q.emissiveIntensity = k; return m; }
  /** A surface that gives its own light: a screen, a sign, a lit dial. */
  screen(map: THREE.Texture, w: number, h: number, pos: number[], rotY = 0, parent: THREE.Object3D = this.home, gain = 1.2) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true })); m.material.color.setScalar(gain); m.position.fromArray(pos); m.rotation.y = rotY; parent.add(m); return m; }
  mover(id: string, obj: THREE.Object3D, kind: 'hinge' | 'slide', axis: THREE.Vector3, max: number, name: string, hits: [number[], number[]][], solids?: { c: number[]; h: number[] }[]) {
    const m = this.ix.add(new Mover(id, obj, kind, axis, max, name));
    for (const [s, p] of hits) hitBox(m, obj, s, p);
    if (solids) m.body = this.phys.kinematic(solids);
    return m;
  }
  button(id: string, obj: THREE.Object3D, travel: THREE.Vector3, size: number[], press: (h: Hand) => void, name: string, off = [0, 0, 0]) {
    const b = this.ix.add(new Button(id, obj, travel, press, name)); hitBox(b, obj, size, off); return b;
  }
  /** A thing with no moving part that still answers when pressed. */
  touch(id: string, pos: number[], size: number[], name: string, press: (h: Hand) => void, parent: THREE.Object3D = this.home) { return this.button(id, this.group(pos, 0, parent), new THREE.Vector3(), size, press, name); }
  socket(id: string, parent: THREE.Object3D, size: number[], pos: number[], name: string, accepts: (i: Item) => boolean, place: (i: Item, h: Hand) => void) {
    const s = this.ix.add(new Socket(id, accepts, place, name)); hitBox(s, parent, size, pos); return s;
  }
  item(id: string, obj: THREE.Object3D, o: ItemOptions, inside?: Mover, min = 0) {
    const i = this.ix.add(new Item(id, obj, o));
    if (inside) { (inside.contents ??= []).push(i); i.inside = { m: inside, min: min || Math.abs(inside.max) * 0.5 }; }
    return i;
  }
  /** A sheet of paper with a printed front and plain back, resting on a surface. */
  paper(id: string, map: THREE.Texture, w: number, h: number, parent: THREE.Object3D, pos: number[], rot: number[], name: string, text: string, bend = 0.004, rough = 0.85, inside?: Mover) {
    const g = new THREE.Group(), front = this.picture(map, w, h, rough, bend), back = front.clone(); back.material = this.mats.wire(new THREE.MeshStandardMaterial({ color: '#cfc6b0', roughness: 0.95, side: THREE.BackSide }), 'probe');
    g.add(front, back); g.position.fromArray(pos); g.rotation.fromArray(rot as [number, number, number]); parent.add(g); this.papers.add(id);
    const d = Math.max(0.24, Math.max(w / 1.35, h) * 1.45);
    return this.item(id, g, { name, half: [w / 2, h / 2, 0.003], text, density: 200, view: { pos: [0.02, -0.03, -d], rot: [-0.12, -0.03, 0.01] }, grip: { pos: [0, 0.02 + h * 0.3, -0.05], rot: [-0.6, 0, 0] } }, inside);
  }
  /** A drawer, front facing +z before turning. Things go in well(), which is the part that comes out into the light. */
  drawerAt(id: string, w: number, h: number, d: number, pos: number[], rotY: number, travel: number, name = 'Drawer', bits = drawer(w, h, d), parent: THREE.Object3D = this.home) {
    const g = this.put(bits, pos, rotY, parent);
    const m = this.mover(id, g, 'slide', AX.z, travel, name, [[[w, h, 0.07], [0, 0, 0.012]]], [{ c: [0, 0, -0.01], h: [w / 2, h / 2, 0.01] }, { c: [0, -h / 2 + 0.02, -d / 2 - 0.02], h: [w / 2 - 0.02, 0.006, d / 2] }, ...[-1, 1].map(k => ({ c: [k * (w / 2 - 0.021), 0, -d / 2 - 0.02], h: [0.006, (h - 0.035) / 2, d / 2] }))]);
    m.contents = [];
    const well = new THREE.Group(); well.position.set(0, -h / 2 + 0.026, -0.02 - Math.min(d, travel) / 2); g.add(well); g.userData.well = well;
    return m;
  }
  well(id: string) { return this.ix.movers.get(id)!.obj.userData.well as THREE.Object3D; }
}
