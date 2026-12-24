import * as THREE from 'three';
import { calendar } from '../sim/clock';
import { clamp } from '../sim/rng';
import { WORLD_R } from '../sim/terrain';
import type { Entity, Rect } from '../sim/types';
import type { World } from '../sim/world';
import { FolkView } from './folk';
import { LandView } from './land';
import { NatureView } from './nature';
import { SkyView } from './sky';
import { VillageView } from './village';

export interface Spot { x: number; y: number; z: number }
/** Where the miniature sits in the room: position, turn and metres-per-world-metre. */
export interface Placement { x: number; y: number; z: number; yaw: number; scale: number }
export const MIN_SCALE = 1 / 420, MAX_SCALE = 1 / 9;

const v = new THREE.Vector3(), inv = new THREE.Matrix4(), ray = new THREE.Ray();

/** The one scene shared by desktop, VR and mixed reality. Everything island-shaped hangs under `root`. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly root = new THREE.Group();
  readonly sky = new SkyView();
  readonly place: Placement = { x: 0, y: 0.9, z: 0, yaw: 0, scale: 1 / 150 };
  world!: World;
  land!: LandView;
  nature!: NatureView;
  village!: VillageView;
  folk!: FolkView;
  selected: string | null = null;
  followed: string | null = null;
  shadowEvery = 1;
  private ring: THREE.LineLoop;
  private marker: THREE.Mesh;
  private dirtyTrees = false;
  private dirtyLights = false;
  private seconds = 0;
  private frame = 0;

  constructor(readonly renderer: THREE.WebGLRenderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    this.scene.add(this.root, this.sky.dome, this.sky.sun, this.sky.sun.target, this.sky.fill);
    this.root.add(this.sky.clouds);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(72 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.ring = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: '#fff6df', transparent: true, opacity: 0.95, depthTest: false }));
    this.ring.renderOrder = 20;
    this.ring.frustumCulled = false;
    this.ring.visible = false;
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#f2a73d', depthTest: false }));
    this.marker.renderOrder = 21;
    this.marker.visible = false;
    this.root.add(this.ring, this.marker);
  }

  show(world: World): void {
    if (this.world) {
      this.world.listener = {};
      for (const o of [this.land, this.nature, this.village, this.folk]) { this.root.remove(o.group); o.dispose(); }
    }
    this.world = world;
    this.selected = this.followed = null;
    this.land = new LandView(world);
    this.nature = new NatureView(world);
    this.village = new VillageView(world);
    this.folk = new FolkView(world);
    this.root.add(this.land.group, this.nature.group, this.village.group, this.folk.group);
    world.listener = {
      terrain: (r: Rect) => { this.land.mark(r); this.nature.seat(r); },
      entities: (kinds) => {
        if (kinds.has('tree') || kinds.has('rock')) this.dirtyTrees = true;
        if (kinds.has('building') || kinds.has('prop')) this.dirtyLights = true;
      },
    };
  }

  applyPlacement(): void {
    const p = this.place;
    p.scale = clamp(p.scale, MIN_SCALE, MAX_SCALE);
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.y = p.yaw;
    this.root.scale.setScalar(p.scale);
    this.root.updateMatrixWorld();
  }
  toWorld(x: number, y: number, z: number): THREE.Vector3 { return v.set(x, y, z).applyMatrix4(inv.copy(this.root.matrixWorld).invert()); }
  toRoom(x: number, y: number, z: number, out = new THREE.Vector3()): THREE.Vector3 { return out.set(x, y, z).applyMatrix4(this.root.matrixWorld); }

  localRay(origin: THREE.Vector3, dir: THREE.Vector3): THREE.Ray {
    inv.copy(this.root.matrixWorld).invert();
    ray.origin.copy(origin).applyMatrix4(inv);
    ray.direction.copy(dir).transformDirection(inv);
    return ray;
  }
  /** The ground or sea a room-space ray points at. */
  ground(origin: THREE.Vector3, dir: THREE.Vector3): Spot | null {
    const r = this.localRay(origin, dir), o = r.origin, d = r.direction;
    return this.world.terrain.raycast(o.x, o.y, o.z, d.x, d.y, d.z);
  }
  /** The person or building a ray points at, being generous with small people. */
  pick(origin: THREE.Vector3, dir: THREE.Vector3): Entity | null {
    const hit = this.ground(origin, dir), r = this.localRay(origin, dir).clone(), far = hit ? v.set(hit.x, hit.y, hit.z).distanceTo(r.origin) + 3 : 600;
    let best: Entity | null = null, score = 1, p = new THREE.Vector3();
    for (const e of this.world.citizens()) {
      if (e.citizen!.insideId) continue;
      const at = this.folk.position(e);
      p.set(at.x, at.y + 0.9 * this.folk.exaggerate, at.z);
      const along = p.clone().sub(r.origin).dot(r.direction);
      if (along < 0 || along > far + 4) continue;
      const reach = Math.max(1.1 * this.folk.exaggerate, along * 0.016), d = r.distanceToPoint(p) / reach;
      if (d < score) { score = d; best = e; }
    }
    if (best) return best;
    let near = far + 6;
    const box = new THREE.Box3(), local = new THREE.Ray(), m = new THREE.Matrix4();
    for (const e of this.world.entities.ofKind('building')) {
      const b = e.building!, h = b.type === 'lighthouse' ? 17 : 8;
      m.makeRotationY(e.ry).setPosition(e.x, e.y, e.z).invert();
      local.copy(r).applyMatrix4(m);
      box.min.set(-b.w / 2, 0, -b.d / 2); box.max.set(b.w / 2, h, b.d / 2);
      const q = local.intersectBox(box, p);
      if (q && q.distanceTo(local.origin) < near) { near = q.distanceTo(local.origin); best = e; }
    }
    return best;
  }

  /** Lay the brush outline on the ground, or hide it. */
  showBrush(at: Spot | null, radius: number): void {
    this.ring.visible = at !== null;
    if (!at) return;
    const P = this.ring.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      const a = (i / P.count) * Math.PI * 2, x = at.x + Math.cos(a) * radius, z = at.z + Math.sin(a) * radius, r = Math.hypot(x, z), k = r > WORLD_R ? WORLD_R / r : 1;
      P.setXYZ(i, x * k, Math.max(0, this.world.terrain.heightAt(x * k, z * k)) + 0.25, z * k);
    }
    P.needsUpdate = true;
  }

  /** Draw the simulation as it is now. `eye` is the viewer in room space. */
  update(dt: number, eye: THREE.Vector3): void {
    this.seconds += dt;
    this.frame++;
    this.applyPlacement();
    if (this.dirtyTrees) { this.nature.rebuild(); this.dirtyTrees = false; }
    if (this.dirtyLights) { this.village.refreshLights(); this.dirtyLights = false; }
    this.land.flush();
    const hour = calendar(this.world.time + this.world.partial * 5).hourF;
    this.sky.update(hour, this.seconds, dt);
    this.sky.dome.position.copy(eye);
    this.nature.wind.value = this.seconds;
    this.folk.setScale(this.place.scale);
    this.folk.update(dt, this.seconds);
    this.land.animate(this.seconds, this.sky.dir, this.sky.sunColor, this.sky.horizon, this.sky.daylight);
    this.village.animate(this.seconds, this.sky.night);
    this.nature.detail(this.place.scale > 1 / 95);

    const sel = this.world.entities.get(this.selected);
    this.marker.visible = !!sel;
    if (sel) {
      const inside = this.world.entities.get(sel.citizen?.insideId), on = inside ?? sel, at = sel.citizen && !inside ? this.folk.position(sel) : on;
      const top = on.building ? (on.building.type === 'lighthouse' ? 19 : 10.5) : 2.3 * this.folk.exaggerate, size = clamp(0.012 / this.place.scale, 0.5, 2.4);
      this.marker.scale.setScalar(size);
      this.marker.position.set(at.x, at.y + top + size * (0.4 + 0.15 * Math.sin(this.seconds * 3)), at.z);
      this.marker.rotation.y = this.seconds * 1.5;
    }
    if (this.frame % this.shadowEvery === 0) {
      const half = Math.min(WORLD_R * this.place.scale * 1.02, Math.max(1.15, this.place.scale * 30));
      const centre = half < WORLD_R * this.place.scale ? new THREE.Vector3(clamp(eye.x, this.place.x - 9, this.place.x + 9), this.place.y, eye.z - 1.4) : new THREE.Vector3(this.place.x, this.place.y, this.place.z);
      this.sky.aim(this.shadowCentre ?? centre, half);
      this.renderer.shadowMap.needsUpdate = true;
    }
  }
  /** Desktop sets this to what the camera is looking at. */
  shadowCentre: THREE.Vector3 | null = null;
}
