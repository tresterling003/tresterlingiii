import * as THREE from 'three';
import { calendar } from '../sim/clock';
import { clamp } from '../sim/rng';
import { WORLD_R } from '../sim/terrain';
import type { Entity, Rect } from '../sim/types';
import type { Notice } from '../sim/quests';
import type { World } from '../sim/world';
import { Delight } from './delight';
import { Extras } from './extras';
import { FolkView } from './folk';
import { SNOW } from './geo';
import { HerdView } from './herd';
import { LandView } from './land';
import { NatureView } from './nature';
import { SkyView } from './sky';
import { VillageView } from './village';
import { GLOOM, WeatherView } from './weather';

export interface Spot { x: number; y: number; z: number }
/** Where the miniature sits in the room: position, turn and metres-per-world-metre. */
export interface Placement { x: number; y: number; z: number; yaw: number; scale: number }
export const MIN_SCALE = 1 / 420, MAX_SCALE = 1 / 9;

/** Height of each building, for picking and markers. */
export const TALL: Record<string, number> = { house: 8, cafe: 8, grocery: 8, lighthouse: 17, boathouse: 7, barn: 8, windmill: 11, hall: 11, flats: 13, statue: 7, balloon: 14, ferris: 19, carousel: 8, castle: 17 };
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
  herd!: HerdView;
  readonly weather = new WeatherView();
  readonly delight = new Delight();
  readonly extras = new Extras();
  onNotice: (n: Notice) => void = () => {};
  /** The ceiling light of whichever room you are in. */
  readonly lamp = new THREE.PointLight('#ffd9a0', 0, 16, 1.4);
  /** Set while you walk the island yourself: where you stand, and whether a roof is over you. */
  person: { x: number; y: number; z: number; indoors: boolean } | null = null;
  /** 0 seen as a miniature, 1 seen at full size, in between while diving in. */
  depth = 0;
  selected: string | null = null;
  followed: string | null = null;
  shadowEvery = 1;
  private ring: THREE.LineLoop;
  private marker: THREE.Mesh;
  private dirtyTrees = false;
  private dirtyLights = false;
  private dirtyVillage = false;
  private plan = new THREE.Group();
  private planBox: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private planDoor: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private track: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private fog = new THREE.FogExp2('#ffffff', 0);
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
    const see = { transparent: true, depthWrite: false };
    this.planBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ ...see, opacity: 0.45 }));
    this.planDoor = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 1.4).translate(0, 1.2, 0), new THREE.MeshBasicMaterial({ ...see, color: '#fff6df', opacity: 0.85 }));
    this.plan.add(this.planBox, this.planDoor);
    this.plan.visible = false;
    this.track = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(240 * 3), 3)), new THREE.LineBasicMaterial({ color: '#fff6df', depthTest: false }));
    this.track.renderOrder = 20;
    this.track.frustumCulled = this.track.visible = false;
    this.root.add(this.ring, this.marker, this.plan, this.track, this.weather.group, this.lamp, this.delight.group, this.extras.group);
    this.lamp.visible = false;
    this.scene.fog = this.fog;
    this.weather.onThunder = () => { this.sky.flash = 1; this.onThunder(); };
  }

  onThunder: () => void = () => {};

  show(world: World): void {
    if (this.world) {
      this.world.listener = {};
      for (const o of [this.land, this.nature, this.village, this.folk, this.herd]) { this.root.remove(o.group); o.dispose(); }
    }
    this.world = world;
    this.selected = this.followed = null;
    this.land = new LandView(world);
    this.nature = new NatureView(world);
    this.village = new VillageView(world);
    this.folk = new FolkView(world);
    this.herd = new HerdView(world);
    this.root.add(this.land.group, this.nature.group, this.village.group, this.folk.group, this.herd.group);
    world.listener = {
      terrain: (r: Rect) => { this.land.mark(r); this.nature.seat(r); },
      structures: () => { this.dirtyVillage = true; },
      notice: (n) => this.onNotice(n),
      fireworks: () => this.delight.fireworks(),
      entities: (kinds) => {
        if (kinds.has('tree') || kinds.has('rock')) this.dirtyTrees = true;
        if (kinds.has('building') || kinds.has('prop')) this.dirtyLights = true;
      },
    };
  }

  /** Set while standing in the world, where the scale is exactly one. */
  private full = false;
  applyPlacement(full = this.full): void {
    const p = this.place;
    this.full = p.scale === 1 && full;
    if (!this.full) p.scale = clamp(p.scale, MIN_SCALE, MAX_SCALE);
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
    const me = this.world.player;
    if (me && !me.player!.insideId && !this.person) {
      p.set(me.x, me.y + 0.9 * this.folk.exaggerate, me.z);
      const along = p.clone().sub(r.origin).dot(r.direction), d = r.distanceToPoint(p) / Math.max(1.1 * this.folk.exaggerate, along * 0.016);
      if (along > 0 && along < far + 4 && d < score) best = me;
    }
    if (best) return best;
    for (const e of this.world.animals()) {
      const at = this.herd.position(e);
      p.set(at.x, Math.max(0, e.y) + 0.5, at.z);
      const along = p.clone().sub(r.origin).dot(r.direction), d = r.distanceToPoint(p) / Math.max(0.9, along * 0.014);
      if (along > 0 && along < far + 4 && d < score) { score = d; best = e; }
    }
    if (best) return best;
    let near = far + 6;
    const box = new THREE.Box3(), local = new THREE.Ray(), m = new THREE.Matrix4();
    for (const e of this.world.entities.ofKind('building')) {
      const b = e.building!, h = TALL[b.type]!;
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

  /** Show where a building would stand, or hide it. */
  showPlan(p: { x: number; z: number; ry: number; w: number; d: number; h: number; ok: boolean } | null): void {
    this.plan.visible = !!p;
    if (!p) return;
    this.plan.position.set(p.x, Math.max(0, this.world.terrain.heightAt(p.x, p.z)), p.z);
    this.plan.rotation.y = p.ry;
    this.planBox.scale.set(p.w - 1, p.h, p.d - 1);
    this.planBox.material.color.set(p.ok ? '#9fd48a' : '#e0644c');
    this.planDoor.position.z = p.d / 2;
  }
  showTrack(points: [number, number][] | null): void {
    this.track.visible = !!points && points.length > 1;
    if (!points) return;
    const P = this.track.geometry.getAttribute('position') as THREE.BufferAttribute, n = Math.min(240, points.length);
    for (let i = 0; i < n; i++) P.setXYZ(i, points[i]![0], Math.max(0, this.world.terrain.heightAt(...points[i]!)) + 0.5, points[i]![1]);
    P.needsUpdate = true;
    this.track.geometry.setDrawRange(0, n);
  }

  /** Draw the simulation as it is now. `eye` is the viewer in room space. */
  update(dt: number, eye: THREE.Vector3): void {
    this.seconds += dt;
    this.frame++;
    this.applyPlacement();
    if (this.dirtyTrees) { this.nature.rebuild(); this.dirtyTrees = false; }
    if (this.dirtyVillage) {
      this.root.remove(this.village.group);
      this.village.dispose();
      this.village = new VillageView(this.world);
      this.root.add(this.village.group);
      this.dirtyVillage = this.dirtyLights = false;
    }
    if (this.dirtyLights) { this.village.refreshLights(); this.dirtyLights = false; }
    this.land.flush();
    const hour = calendar(this.world.time + this.world.partial * 5).hourF;
    const w = this.world.weather, type = w.type, P = this.person;
    // A headset keeps the room still, so only a person standing in the world gets a sun tied to the land.
    this.sky.heading = this.place.yaw * this.depth;
    this.sky.indoors = P?.indoors ? 1 : 0;
    this.sky.update(hour, this.seconds, dt, GLOOM[type]);
    SNOW.value += (w.snow - SNOW.value) * (1 - Math.exp(-dt * 2));
    this.weather.update(dt, this.seconds, type, P, this.place.scale, !!P?.indoors);
    const thick = type === 'fog' ? 1 : type === 'storm' ? 0.35 : type === 'rain' || type === 'snow' ? 0.25 : 0;
    this.haze += (thick - this.haze) * (1 - Math.exp(-dt * 1.2));
    // Density is per metre of the room, so the miniature needs far thicker air than the full-size island.
    this.fog.density = this.place.scale > 0.5 ? (0.003 + this.haze * 0.026) * this.depth : this.haze * 0.36;
    this.fog.color.copy(this.sky.horizon);
    this.sky.dome.position.copy(eye);
    this.nature.wind.value = this.seconds;
    this.folk.setScale(this.place.scale > 0.5 ? (1 / 60) * Math.pow(60, this.depth) : this.place.scale);
    const me = this.world.player;
    if (!P) this.folk.posed = me && !me.player!.insideId ? [{ id: me.id, look: me.player!.look, x: me.x, y: me.y, z: me.z, ry: me.ry, pose: 0 }] : [];
    this.folk.update(dt, this.seconds);
    this.herd.update(dt, this.seconds, this.folk.exaggerate);
    this.land.fog(this.fog);
    this.land.animate(this.seconds, this.sky.dir, this.sky.sunColor, this.sky.horizon, this.sky.daylight, this.sky.top, this.sky.low);
    this.sky.reflect(this.scene, this.renderer, hour);
    this.nature.sunThrough.value = 0.2 * this.sky.daylight * (1 - 0.7 * this.sky.gloom);
    const feet = this.depth > 0.5 && !P?.indoors ? this.toWorld(eye.x, eye.y, eye.z) : null;
    this.nature.carpet(feet && eye.y - this.place.y < 60 ? { x: feet.x, z: feet.z } : null);
    this.village.animate(this.seconds, this.sky.night, type === 'storm' ? 3 : type === 'clear' ? 1 : 1.5);
    const head = (id: string) => { const e = this.world.entities.get(id), pose = this.folk.posed.find((o) => o.id === id); return pose ?? (e && !e.citizen?.insideId ? this.folk.position(e) : null); };
    this.extras.update(dt, this.seconds, this.world, head, this.place.scale, this.sky.night, this.toWorld(eye.x, eye.y, eye.z).clone());
    this.delight.update(dt, this.seconds, this.world, head, this.folk.exaggerate, this.place.scale, this.sky.daylight, this.toWorld(eye.x, eye.y, eye.z).clone());
    this.nature.detail(this.place.scale > 1 / 95);

    const sel = this.world.entities.get(this.selected);
    this.marker.visible = !!sel && !this.depth;
    if (sel && !this.depth) {
      const inside = this.world.entities.get(sel.citizen?.insideId), on = inside ?? sel, at = sel.citizen && !inside ? this.folk.position(sel) : sel.animal ? { ...this.herd.position(sel), y: sel.y } : on;
      const top = on.building ? TALL[on.building.type]! + 2.2 : 2.3 * this.folk.exaggerate, size = clamp(0.012 / this.place.scale, 0.5, 2.4);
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
  private haze = 0;
  /** Desktop sets this to what the camera is looking at. */
  shadowCentre: THREE.Vector3 | null = null;
}
