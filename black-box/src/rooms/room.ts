import * as THREE from 'three';
import type { App } from '../app';
import type { Puzzle } from '../core/types';
import type { Materials } from '../engine/materials';
import type { Physics } from '../engine/physics';
import { Shell } from '../shell';
import { Builder } from './builder';
import type { Models } from './models';
import type { Place, PlaceOptions } from './place';

export interface RoomSpec {
  id: string; puzzle: Puzzle; textures: string[]; models?: string[]; voices?: string[]; place: PlaceOptions;
  start: { x: number; z: number; yaw: number; pitch?: number }; bounds: [number[], number[]]; /** Where lost things come back to. */ lost: number[]; ceiling?: number; env?: number[];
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
  /** A line of recorded speech with its caption. Without sound the caption still shows for as long. */
  speak(voice: string, text: string, who: string, at: THREE.Vector3 | number[] | null = null, o: { gain?: number; muffle?: number; delay?: number; queue?: boolean } = {}) {
    const d = this.audio.length(voice, Math.max(2.2, text.length * 0.065)); const go = () => { this.audio.play(voice, at, { voice: true, gain: o.gain ?? 1.4, muffle: o.muffle }); this.say(text, who, d + 0.5); };
    if (o.delay) this.after(o.delay, go); else go(); return d + (o.delay ?? 0);
  }
  /** Several lines one after another. Returns the total length. */
  script(lines: [voice: string, text: string][], who: string, at: THREE.Vector3 | number[] | null = null, gap = 0.45, start = 0, o: { gain?: number; muffle?: number } = {}) { let t = start; for (const [v, s] of lines) t = this.speak(v, s, who, at, { ...o, delay: Math.max(0.01, t) }) + gap; return t; }
}
