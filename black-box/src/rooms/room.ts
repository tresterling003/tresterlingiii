import * as THREE from 'three';
import type { App } from '../app';
import { LINES, NAMES, type Line } from '../core/lines';
import type { Puzzle } from '../core/types';
import type { Item, ItemOptions, Mover } from '../engine/interact';
import type { Materials } from '../engine/materials';
import type { Physics } from '../engine/physics';
import { Shell } from '../shell';
import { Builder } from './builder';
import type { Models } from './models';
import type { Place, PlaceOptions } from './place';

export interface RoomSpec {
  id: string; puzzle: Puzzle; textures: string[]; models?: string[]; /** Prefix of this room's lines. */ voices?: string; place: PlaceOptions;
  start: { x: number; z: number; yaw: number; pitch?: number }; bounds: [number[], number[]]; /** Where lost things come back to. */ lost: number[]; ceiling?: number; /** Stairwells, where the ground is open: x0, z0, x1, z1. */ pits?: number[][]; env?: number[];
  /** Fixed scenery and light. Runs in the light baker too, so nothing here may depend on the player. */
  build(p: Place, m: Models): void;
  make(c: RoomContext): Room;
}
export interface RoomContext { app: App; spec: RoomSpec; place: Place; models: Models; mats: Materials; physics: Physics }

/** Base of every room in the arcade except 614, which came first. */
export abstract class Room extends Shell {
  readonly place: Place; readonly models: Models; readonly b: Builder; readonly root: THREE.Object3D;
  constructor(c: RoomContext) {
    super({ app: c.app, id: c.spec.id, puzzle: c.spec.puzzle, scene: c.place.scene, stage: c.place.stage, mats: c.mats, physics: c.physics, start: c.spec.start, bounds: new THREE.Box3(new THREE.Vector3().fromArray(c.spec.bounds[0]), new THREE.Vector3().fromArray(c.spec.bounds[1])), lost: new THREE.Vector3().fromArray(c.spec.lost) });
    this.place = c.place; this.models = c.models; this.root = new THREE.Group(); this.scene.add(this.root); this.b = new Builder(c.mats, this.ix, c.physics, this.root);
  }
  protected override wireDefaults() { this.paperItems = this.b.papers; super.wireDefaults(); }
  /** A loaded model as a moving thing, lit by the probes. */
  model(name: string, pos: number[], rotY = 0, scale = 1, parent: THREE.Object3D = this.root) { const g = this.models.make(name, this.mats); g.position.fromArray(pos); g.rotation.y = rotY; g.scale.setScalar(scale); parent.add(g); return g; }
  /** A model whose middle is at the origin of the returned group, so it can be held. */
  prop(name: string, pos: number[], rot: number[] = [0, 0, 0], scale = 1, parent: THREE.Object3D = this.root): { obj: THREE.Group; half: number[] } {
    const g = this.models.make(name, this.mats), box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).multiplyScalar(scale / 2);
    const inner = new THREE.Group(), obj = new THREE.Group(); g.position.sub(c); inner.add(g); inner.scale.setScalar(scale); obj.add(inner); obj.position.fromArray(pos); obj.rotation.fromArray(rot as [number, number, number]); parent.add(obj); return { obj, half: s.toArray() };
  }
  override applySettings() { this.place.reduceFlash = this.settings.reduceFlash; }
  protected frame(dt: number, _eye: THREE.Vector3) { this.place.update(dt); }
  /** A recorded line with its caption. Without sound the caption still shows for as long. Returns its length. */
  speak(id: Line, at: THREE.Vector3 | number[] | null = null, o: { gain?: number; muffle?: number; delay?: number } = {}) {
    const [who, text] = LINES[id], d = this.audio.length(id, Math.max(2.2, text.length * 0.065)), go = () => { this.audio.play(id, at, { voice: true, gain: o.gain ?? 1.5, muffle: o.muffle }); this.say(text, NAMES[who], d + 0.5); };
    if (o.delay) this.after(o.delay, go); else go(); return d + (o.delay ?? 0);
  }
  /** The lights go. fn runs in the dark, half way through. */
  blackout(dur = 2.4, fn?: () => void, back?: () => void) { const p = this.place; p.lightsOut = 1; this.audio.play('slam', null, { gain: 0.4, rate: 0.7 }); if (fn) this.after(dur * 0.5, fn); this.after(dur, () => { p.lightsOut = 0; this.audio.play('zap', null, { gain: 0.25 }); p.flicker(9, 0.6); back?.(); }); }
  /** A spot beside the player's ear: 0 behind, -1 left, 1 right. */
  ear(side = 0, d = 0.5) { const e = this.cam.getWorldPosition(new THREE.Vector3()), y = this.viewYaw(); return new THREE.Vector3(e.x + Math.cos(y) * side * d + Math.sin(y) * d * 0.7, e.y, e.z - Math.sin(y) * side * d + Math.cos(y) * d * 0.7); }
  /** Several lines one after another. Returns the total length. */
  script(ids: Line[], at: THREE.Vector3 | number[] | null = null, start = 0, gap = 0.5, o: { gain?: number; muffle?: number } = {}) { let t = start; for (const id of ids) t = this.speak(id, at, { ...o, delay: Math.max(0.01, t) }) + gap; return t; }
  /** A secret that only appears once something has happened. */
  hideItem(i: Item) { i.obj.visible = false; const was = i.enabled; i.enabled = () => i.obj.visible && was(); }
  protected egg(id: string, obj: THREE.Object3D, name: string, half: number[], inside?: Mover, o: Partial<ItemOptions> = {}) { const i = this.b.item('egg.' + id, obj, { name, half, density: 700, ...o }, inside); i.egg = true; return i; }
}
