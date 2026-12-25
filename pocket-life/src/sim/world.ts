import { animalHeight, resettle, suits, tickAnimal } from './animals';
import { decide, groundMoved, remember, tickCitizen } from './citizens';
import { DAY, HOUR, SPEEDS, TICK, calendar, isDark, type SpeedIndex } from './clock';
import { freshFete, tickFete, throwParty, type Fete } from './fete';
import { tickGarden } from './garden';
import { booksDue, closeBooks } from './trade';
import { EntityStore } from './entities';
import { generate } from './generate';
import { NavGrid } from './nav';
import { JOBS, PASTIMES, makeCitizen, makeLook, newcomer } from './people';
import { act, type PlayerAction } from './player';
import { forgetFavours, freshQuests, lockedWhy, questAct, seedQuests, tally, tickQuests, unlocked, type Notice, type QuestAction, type Quests } from './quests';
import { Rng, clamp, hashString, smoothstep } from './rng';
import { CELLS, EDIT_R, HALF, N, Terrain, type SculptMode } from './terrain';
import { PIER, boundsAround, lotPoint, nearLot, nearRoad, type Road } from './town';
import { SURFACES, WEATHERS, type AnimalSpecies, type BuildingType, type Citizen, type Entity, type EntityId, type LedgerEntry, type Rect, type Surface, type TreeSpecies, type Weather, type WeatherType, type WorldEvent } from './types';

/** Every way a player can change the world. Desktop, headset and later life mode all go through execute(). */
export type Command =
  | { do: 'sculpt'; mode: SculptMode; x: number; z: number; radius: number; amount: number; level?: number }
  | { do: 'paint'; x: number; z: number; radius: number; surface: Surface }
  | { do: 'plant'; species: TreeSpecies; x: number; z: number }
  | { do: 'rock'; x: number; z: number }
  | { do: 'clear'; x: number; z: number; radius: number }
  | { do: 'build'; type: BuildingType; x: number; z: number; ry: number }
  | { do: 'road'; points: [number, number][] }
  | { do: 'quest'; action: QuestAction } | { do: 'fireworks' } | { do: 'rainbow' } | { do: 'party' }
  | { do: 'person'; x: number; z: number }
  | { do: 'animal'; species: AnimalSpecies; x: number; z: number }
  | { do: 'remove'; id: EntityId }
  | { do: 'weather'; type: WeatherType }
  | { do: 'live'; action: PlayerAction }
  | { do: 'rename'; id: EntityId; name: string }
  | { do: 'speed'; speed: SpeedIndex };
export type Result = { ok: true; id?: EntityId; count?: number; say?: string } | { ok: false; why: string };

/** What the view listens to. The view never changes the world; it only hears about it. */
export interface WorldListener { terrain?(r: Rect): void; entities?(kinds: Set<Entity['kind']>): void; /** Buildings or roads came or went. */ structures?(): void; /** Something worth celebrating. */ notice?(n: Notice): void; fireworks?(): void }

interface Stroke { label: string; land?: boolean; heights: Map<number, number>; surface: Map<number, number>; added: EntityId[]; removed: Entity[]; x: number; z: number; roads?: Road[]; people: Map<EntityId, Citizen>; owners: Map<EntityId, EntityId | null | undefined> }

/** Footprint of each kind of building, in metres. */
export const PLOTS: Record<BuildingType, [number, number]> = { house: [9, 7.5], cafe: [10, 8], grocery: [12, 9], lighthouse: [6, 6], boathouse: [6, 7], barn: [10, 8], windmill: [6, 6], hall: [12, 9], flats: [12, 9], statue: [4, 4], balloon: [8, 8], ferris: [18, 7], carousel: [11, 11], castle: [20, 16] };
const NAMES: Record<BuildingType, string[]> = {
  house: ['Juniper Cottage', 'Rowan House', 'Plum Cottage', 'Hazel House', 'Thimble Cottage', 'Larkspur House', 'Willow Cottage', 'Primrose House'], cafe: ['The Corner Cup', 'Biscuit & Bean', 'The Blue Saucer'], grocery: ['Harvest Stores', 'The Little Larder', 'Barley & Co'],
  lighthouse: ['Tern Rock Light', 'Seal Point Light'], boathouse: ['The Slipway', 'Old Boathouse'], barn: ['Meadow Farm', 'Clover Farm', 'Hillside Farm'], windmill: ['Sail Mill', 'Windy Mill'], hall: ['Village School', 'Island Hall'], flats: ['Harbour Court', 'Garden Court'], statue: ['The Golden Gull', 'The Lucky Gull'], balloon: ['The Drifting Pear', 'Cloudhopper'], ferris: ['The Big Wheel', 'Starlight Wheel'], carousel: ['The Gallopers', 'The Merry Dance'], castle: ['Heron Castle', 'Castle Marlow'],
};

/** Years from seedling to full size are compressed so a player can watch a grove grow. */
export const GROW_DAYS = 6;
export function treeScale(t: NonNullable<Entity['tree']>, now: number): number {
  return t.size * (0.22 + 0.78 * smoothstep(0, GROW_DAYS * DAY, now - t.plantedAt));
}

export class World {
  readonly terrain = new Terrain();
  readonly nav = new NavGrid();
  entities = new EntityStore();
  roads: Road[] = [];
  history: WorldEvent[] = [];
  weather: Weather = { type: 'clear', until: 0, snow: 0 };
  ledger: LedgerEntry[] = [];
  quests: Quests = freshQuests();
  fete: Fete = freshFete();
  nextEventId = 1;
  time = 4 * 28 * DAY + 7 * HOUR + 1800;
  speed: SpeedIndex = 1;
  rng: Rng;
  createdOn = new Date().toISOString();
  listener: WorldListener = {};
  private carry = 0;
  private stroke: Stroke | null = null;
  private undoList: Stroke[] = [];

  constructor(readonly id: string, public name: string, readonly seed: number) {
    this.rng = new Rng(seed ^ 0x5eed);
  }
  static create(name: string, seedText: string, id = `world-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`): World {
    const w = new World(id, name, hashString(seedText) % 1_000_000);
    generate(w);
    seedQuests(w);
    tickQuests(w);
    return w;
  }

  // ---- entities and history ----

  spawn(kind: Entity['kind'], x: number, z: number, ry: number, parts: Partial<Entity>): Entity {
    return this.entities.add({ id: this.entities.newId(kind), kind, x, y: this.terrain.heightAt(x, z), z, ry, createdAt: this.time, ...parts });
  }
  record(type: string, text: string, entities: EntityId[] = []): void {
    this.history.push({ id: this.nextEventId++, t: this.time, type, text, entities });
  }
  historyOf(id: EntityId): WorldEvent[] {
    return this.history.filter((e) => e.entities.includes(id));
  }
  standingHeight(x: number, z: number): number {
    const c = this.nav.cell(x, z);
    return c >= 0 && this.nav.fixed[c] === 4 ? PIER.deck : this.terrain.heightAt(x, z);
  }

  /** Rebuild everything derived from buildings, roads and trees. Used after generating or loading. */
  refreshGround(): void {
    const { nav, terrain } = this, buildings = this.entities.ofKind('building');
    const props = this.entities.ofKind('prop').filter((p) => p.prop!.type !== 'boat' && p.prop!.type !== 'pier');
    nav.fixed.fill(0);
    terrain.hold.fill(0);
    const roads = this.roads.map((r) => ({ ...r, by: boundsAround(r.points.map((p) => [p[0], p[1]] as const), r.width / 2 + 6) }));
    const lots = buildings.map((b) => ({ x: b.x, z: b.z, ry: b.ry, w: b.building!.w, d: b.building!.d }));
    const inVillage = boundsAround([...roads.flatMap((r) => r.points.map((p) => [p[0], p[1]] as const)), ...lots.map((l) => [l.x, l.z] as const), ...props.map((p) => [p.x, p.z] as const), [PIER.x, PIER.z1]], 16);
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      const x = ix - HALF, z = iz - HALF;
      if (!inVillage(x, z)) continue;
      let near = Infinity;
      const close = roads.filter((r) => r.by(x, z)), beside = lots.filter((l) => Math.abs(l.x - x) + Math.abs(l.z - z) < 22);
      for (const r of close) near = Math.min(near, nearRoad(r.points, x, z).d - r.width / 2 - 1.4);
      for (const l of beside) near = Math.min(near, nearLot(l, x, z) - 1.6);
      for (const p of props) near = Math.min(near, Math.hypot(p.x - x, p.z - z) - (p.prop!.type === 'fountain' ? 4 : 1));
      terrain.hold[iz * N + ix] = 1 - smoothstep(0, 3, near);
      if (ix === CELLS || iz === CELLS) continue;
      const cx = x + 0.5, cz = z + 0.5;
      let f = 0;
      for (const r of close) {
        const d = nearRoad(r.points, cx, cz).d - r.width / 2;
        if (d < 0) f = 1; else if (d < 1.3 && f === 0) f = 2;
      }
      for (const l of beside) if (nearLot(l, cx, cz) < 0.35) f = 3;
      for (const p of props) if (p.prop!.type === 'fountain' && Math.hypot(p.x - cx, p.z - cz) < 2) f = 3;
      if (Math.abs(cx - PIER.x) < PIER.width / 2 && cz > PIER.z0 - 1 && cz < PIER.z1) f = 4;
      nav.fixed[iz * CELLS + ix] = f;
    }
    nav.trees.fill(0);
    for (const e of this.entities.values()) { this.markTree(e, 1); if (e.bed) this.markBed(e); }
    nav.rebuild(terrain);
  }
  /** Keep grass, trees, feet and digging off a garden bed. */
  markBed(e: Entity): void {
    for (const t of [-0.9, -0.45, 0, 0.45, 0.9]) for (const u of [-0.5, 0, 0.5]) {
      const x = e.x + Math.cos(e.ry) * t + Math.sin(e.ry) * u, z = e.z - Math.sin(e.ry) * t + Math.cos(e.ry) * u, c = this.nav.cell(x, z);
      if (c >= 0 && !this.nav.fixed[c]) this.nav.fixed[c] = 3;
    }
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const ix = Math.round(e.x) + dx + HALF, iz = Math.round(e.z) + dz + HALF; if (ix >= 0 && iz >= 0 && ix < N && iz < N) this.terrain.hold[iz * N + ix] = 1; }
  }
  private markTree(e: Entity, on: 0 | 1): void {
    if (e.kind !== 'tree' && !(e.rock && e.rock.size > 0.8)) return;
    const c = this.nav.cell(e.x, e.z);
    if (c >= 0) this.nav.trees[c] = on;
  }

  // ---- time ----

  /** Advance by real seconds. Always whole ticks, so results do not depend on frame rate. */
  advance(realSeconds: number, maxTicks = 400): void {
    const rate = SPEEDS[this.speed];
    if (!rate) return;
    this.carry = Math.min(this.carry + realSeconds * rate, maxTicks * TICK);
    while (this.carry >= TICK) { this.carry -= TICK; this.tick(); }
  }
  /** How far between the last tick and the next, for smooth drawing. */
  get partial(): number { return this.carry / TICK; }

  tick(): void {
    this.time += TICK;
    for (const e of this.citizens()) tickCitizen(this, e, TICK);
    for (const e of this.animals()) tickAnimal(this, e, TICK);
    if (this.time % 60 === 0) { this.updateLights(); this.tickWeather(); tickQuests(this); tickGarden(this); tickFete(this); if (booksDue(this.time)) closeBooks(this); }
    if (this.time % HOUR === 0) this.growTrees();
  }
  private cachedCitizens: Entity[] | null = null;
  private cachedAnimals: Entity[] | null = null;
  animals(): Entity[] { return (this.cachedAnimals ??= this.entities.ofKind('animal')); }
  private cachedPlayer: Entity | null | undefined;
  /** The person you live as, once you have moved in. */
  get player(): Entity | null { return this.cachedPlayer === undefined ? (this.cachedPlayer = this.entities.ofKind('player')[0] ?? null) : this.cachedPlayer; }
  forgetPlayer(): void { this.cachedPlayer = undefined; }
  itemsAt(inId: EntityId, spot: string): Entity[] { return this.entities.ofKind('item').filter((e) => e.item!.at.in === inId && e.item!.at.spot === spot); }
  citizens(): Entity[] { return (this.cachedCitizens ??= this.entities.ofKind('citizen')); }
  runUntil(t: number): void { while (this.time < t) this.tick(); }
  /** Jump to the next 7 am by simulating everything in between. */
  advanceToMorning(): void {
    const day = Math.floor(this.time / DAY) * DAY;
    this.runUntil(day + 7 * HOUR > this.time ? day + 7 * HOUR : day + DAY + 7 * HOUR);
    this.changed('tree', 'building', 'prop');
  }

  /** One minute of weather: snow settles or melts, and the sky changes its mind every few hours. */
  private tickWeather(): void {
    const w = this.weather;
    w.snow = clamp(w.snow + (w.type === 'snow' ? 1 / 150 : w.type === 'rain' || w.type === 'storm' ? -1 / 90 : -1 / 420), 0, 1);
    const p = this.player?.player;
    if (p) { p.food = clamp(p.food - 1 / (15 * 60), 0, 1); p.energy = clamp(p.energy - 1 / (20 * 60), 0, 1); }
    if (!w.until) w.until = this.time + 10 * HOUR;
    if (this.time < w.until) return;
    const cold = calendar(this.time).season === 'Winter', r = this.rng.next();
    w.type = r < 0.5 ? 'clear' : r < 0.72 ? 'cloudy' : r < 0.88 ? (cold ? 'snow' : 'rain') : r < 0.94 ? 'fog' : cold ? 'snow' : 'storm';
    w.until = this.time + this.rng.range(3, w.type === 'clear' ? 16 : 7) * HOUR;
  }

  updateLights(): void {
    const dark = isDark(calendar(this.time).hourF);
    const awake = new Set<EntityId>();
    for (const e of this.citizens()) {
      const c = e.citizen!;
      if (c.insideId && c.activity.type !== 'sleep') awake.add(c.insideId);
    }
    const mine = this.player?.player!.insideId;
    if (mine) awake.add(mine);
    let any = false;
    for (const e of this.entities.values()) {
      if (e.building) {
        const b = e.building, on = b.lights ? b.lights === 'on' : dark && (awake.has(e.id) || b.type === 'lighthouse');
        if (on !== e.building.lightsOn) { e.building.lightsOn = on; any = true; }
      } else if (e.prop?.type === 'lamp' && e.prop.on !== dark) { e.prop.on = dark; any = true; }
    }
    if (any) this.changed('building', 'prop');
  }
  private growTrees(): void {
    let any = false;
    for (const e of this.entities.values()) {
      if (!e.tree || e.tree.mature) continue;
      any = true;
      // Rain brings seedlings on twice as fast.
      if (this.weather.type === 'rain' || this.weather.type === 'storm') e.tree.plantedAt -= HOUR;
      if (this.time - e.tree.plantedAt >= GROW_DAYS * DAY) e.tree.mature = true;
    }
    if (any) this.changed('tree');
  }
  private changed(...kinds: Entity['kind'][]): void { this.listener.entities?.(new Set(kinds)); }

  announce(n: Notice): void { this.listener.notice?.(n); }
  touch(...kinds: Entity['kind'][]): void { this.changed(...kinds); }

  // ---- player actions ----

  /** Group commands into one undoable gesture. */
  beginStroke(label: string, x: number, z: number): void {
    this.endStroke();
    this.stroke = { label, x, z, heights: new Map(), surface: new Map(), added: [], removed: [], people: new Map(), owners: new Map() };
  }
  endStroke(): void {
    const s = this.stroke;
    this.stroke = null;
    if (!s || !(s.heights.size || s.surface.size || s.added.length || s.removed.length || s.roads)) return;
    this.undoList.push(s);
    if (this.undoList.length > 30) this.undoList.shift();
    const last = this.history[this.history.length - 1], text = `${s.label} near ${this.describe(s.x, s.z)}.`;
    if (last?.type === 'player' && last.text === text && this.time - last.t < 6 * HOUR) last.t = this.time;
    else this.record('player', text, [...s.added, ...s.removed.map((e) => e.id)]);
    if (s.land) tally(this, 'land');
    // People close by notice. One such memory per person per day is enough.
    if (s.heights.size) for (const e of this.entities.near(s.x, s.z, 28)) {
      const c = e.citizen;
      if (!c || c.insideId || c.memories.some((m) => m.type === 'wonder' && this.time - m.t < DAY)) continue;
      remember(e, { t: this.time, type: 'wonder', text: `Saw the ground move near ${this.describe(s.x, s.z)}`, importance: 0.8, with: [], feeling: -0.1, source: 'witnessed' });
    }
  }
  get canUndo(): boolean { return this.undoList.length > 0; }
  undo(): boolean {
    this.endStroke();
    const s = this.undoList.pop();
    if (!s) return false;
    const built = !!s.roads || [...s.removed, ...s.added.map((id) => this.entities.get(id))].some((e) => e?.kind === 'building');
    for (const id of s.added) {
      const e = this.entities.get(id);
      if (!e) continue;
      if (e.building) { if (this.player?.player!.homeId === id) { this.undoList.push(s); return false; } this.vacate(e); }
      if (e.citizen) this.forgetPerson(e);
      this.entities.remove(id);
      this.markTree(e, 0);
    }
    if (s.roads) this.roads = s.roads;
    for (const [i, h] of s.heights) this.terrain.heights[i] = h;
    for (const [i, v] of s.surface) this.terrain.surface[i] = v;
    for (const e of s.removed) { this.entities.add(e); this.markTree(e, 1); }
    for (const [id, c] of s.people) { const e = this.entities.get(id); if (e?.citizen) Object.assign(e.citizen, { homeId: c.homeId, workId: c.workId, shift: c.shift, occupation: c.occupation, relations: { ...e.citizen.relations, ...c.relations } }); }
    for (const [id, o] of s.owners) { const e = this.entities.get(id); if (e) e.ownerId = o; }
    this.cachedCitizens = this.cachedAnimals = null;
    if (built) this.refreshGround();
    if (s.heights.size || s.surface.size) this.landChanged(boundsOf([...s.heights.keys(), ...s.surface.keys()]), s.heights.size > 0);
    this.changed('tree', 'rock');
    if (built) { this.settleAll(); this.listener.structures?.(); }
    this.record('player', `Undone: ${s.label.toLowerCase()} near ${this.describe(s.x, s.z)}.`);
    return true;
  }

  execute(cmd: Command): Result {
    const single = !this.stroke;
    const loc = 'x' in cmd ? cmd : null;
    if (loc && !(Number.isFinite(loc.x) && Number.isFinite(loc.z))) return { ok: false, why: 'That is not a place' };
    if (loc && Math.hypot(loc.x, loc.z) > EDIT_R) return { ok: false, why: 'Too close to the edge of the world' };
    const open = (label: string) => { if (single) this.beginStroke(label, loc!.x, loc!.z); };
    const close = <T extends Result>(r: T): T => { if (single) this.endStroke(); return r; };
    switch (cmd.do) {
      case 'speed':
        if (!(cmd.speed in SPEEDS)) return { ok: false, why: 'No such speed' };
        this.speed = cmd.speed;
        return { ok: true };
      case 'rename': {
        const e = this.entities.get(cmd.id), name = cmd.name.trim().slice(0, 40);
        if (!e || !name) return { ok: false, why: 'Nothing to rename' };
        this.record('renamed', `${e.name ?? 'Something'} is now called ${name}.`, [e.id]);
        e.name = name;
        return { ok: true };
      }
      case 'live': return act(this, cmd.action);
      case 'weather':
        if (!WEATHERS.includes(cmd.type)) return { ok: false, why: 'No such weather' };
        this.weather.type = cmd.type;
        this.weather.until = this.time + 8 * HOUR;
        this.record('player', cmd.type === 'clear' ? 'The sky was cleared.' : `The weather was turned to ${cmd.type}.`);
        return { ok: true };
      case 'quest': return questAct(this, cmd.action);
      case 'party': return throwParty(this);
      case 'fireworks': case 'rainbow':
        if (!unlocked(this, cmd.do)) return { ok: false, why: lockedWhy(cmd.do) };
        if (cmd.do === 'rainbow') this.quests.rainbow = !this.quests.rainbow;
        else { this.listener.fireworks?.(); this.record('player', 'Fireworks lit up the sky.'); }
        return { ok: true };
      case 'build': return this.build(cmd.type, cmd.x, cmd.z, cmd.ry);
      case 'road': return this.layRoad(cmd.points);
      case 'person': {
        const at = this.nav.nearest(cmd.x, cmd.z, 3);
        if (!at) return { ok: false, why: 'People need dry, level ground' };
        if (this.citizens().length >= 100) return { ok: false, why: 'The island is full: 100 people live here' };
        const count = (id: EntityId) => this.citizens().filter((c) => c.citizen!.homeId === id).length;
        const homes = this.entities.ofKind('building').filter((b) => (b.building!.type === 'house' && b.id !== this.player?.player!.homeId && count(b.id) < 5) || (b.building!.type === 'flats' && count(b.id) < 16));
        const home = homes.sort((a, b) => count(a.id) - count(b.id) || Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
        if (!home) return { ok: false, why: 'Every home is full. Build another house' };
        open('Welcomed a newcomer');
        const staff = (id: EntityId) => this.citizens().filter((c) => c.citizen!.workId === id).length;
        const work = this.entities.ofKind('building').filter((b) => JOBS[b.building!.type] && staff(b.id) < 3).sort((a, b) => staff(a.id) - staff(b.id))[0], job = work && this.rng.chance(0.8) ? JOBS[work.building!.type]! : null;
        const p = newcomer(this.rng, job?.title ?? this.rng.pick(PASTIMES), job?.shift ?? null, job ? work!.id : null);
        const e = this.spawn('citizen', at.x, at.z, this.rng.range(0, 6.28), { name: `${p.first} ${p.last}`, citizen: { ...makeCitizen(p, makeLook(this.rng, p.hairStyle, p.age), home.id, job ? work!.id : null), insideId: null } });
        e.citizen!.activity = { type: 'walk', label: 'Just arrived, looking around', placeId: null, until: this.time + 600 };
        this.cachedCitizens = null;
        this.stroke!.added.push(e.id);
        tally(this, 'person');
        this.record('arrival', `${e.name} came to live at ${home.name}.`, [e.id, home.id]);
        return close({ ok: true, id: e.id });
      }
      case 'animal': {
        const { species, x, z } = cmd;
        if (!suits(this, species, x, z)) return { ok: false, why: species === 'duck' ? 'Ducks need water' : 'Animals need dry, open ground' };
        if (this.animals().length >= 150) return { ok: false, why: 'There are already 150 animals' };
        open('Added animals');
        const e = this.spawn('animal', x, z, this.rng.range(0, 6.28), { animal: { species, homeX: x, homeZ: z, tx: x, tz: z, rest: this.time + this.rng.range(0, 400) } });
        e.y = animalHeight(this, e);
        this.cachedAnimals = null;
        tally(this, 'animal');
        this.stroke!.added.push(e.id);
        return close({ ok: true, id: e.id });
      }
      case 'remove': {
        const e = this.entities.get(cmd.id);
        if (!e || !['building', 'citizen', 'animal'].includes(e.kind)) return { ok: false, why: 'That cannot be removed' };
        const houses = this.entities.ofKind('building').filter((b) => b.building!.type === 'house');
        if (e.id === this.player?.player!.homeId) return { ok: false, why: 'You live here. Move home first' };
        if (e.building && houses.length === 1 && houses[0] === e) return { ok: false, why: 'This is the last house' };
        this.beginStroke(e.building ? `Took down ${e.name}` : e.citizen ? `Sent ${e.name} away` : `Moved on a ${e.animal!.species}`, e.x, e.z);
        const s = this.stroke!;
        if (e.building) {
          this.vacate(e);
          // A terrace goes with its café.
          for (const n of this.entities.near(e.x, e.z, 11)) if ((e.building.type === 'cafe') && (n.place?.type === 'cafe' || n.prop?.type === 'table')) { this.entities.remove(n.id); s.removed.push(n); }
        }
        if (e.citizen) this.forgetPerson(e);
        this.entities.remove(e.id);
        s.removed.push(e);
        this.cachedCitizens = this.cachedAnimals = null;
        this.endStroke();
        if (e.building) { this.refreshGround(); this.settleAll(); this.listener.structures?.(); }
        return { ok: true };
      }
      case 'sculpt': {
        const radius = clamp(cmd.radius, 1.5, 40), amount = clamp(cmd.amount, -20, 20);
        open('Reshaped the land');
        const s = this.stroke!;
        if (cmd.mode === 'land') s.land = true;
        const r = this.terrain.sculpt(cmd.mode, cmd.x, cmd.z, radius, amount, cmd.level ?? 0, (i) => { if (!s.heights.has(i)) s.heights.set(i, this.terrain.heights[i]!); });
        this.landChanged(r, true);
        return close({ ok: true });
      }
      case 'paint': {
        open('Changed the ground');
        const s = this.stroke!;
        const r = this.terrain.paint(cmd.x, cmd.z, clamp(cmd.radius, 1.5, 40), SURFACES.indexOf(cmd.surface), (i) => { if (!s.surface.has(i)) s.surface.set(i, this.terrain.surface[i]!); });
        this.landChanged(r, false);
        return close({ ok: true });
      }
      case 'plant':
      case 'rock': {
        const { x, z } = cmd, plant = cmd.do === 'plant';
        if (plant && this.terrain.heightAt(x, z) < 0.15) return { ok: false, why: 'Too wet to plant here' };
        const c = this.nav.cell(x, z);
        if (this.nav.fixed[c]) return { ok: false, why: 'Something is already built here' };
        const gap = plant ? (cmd.species === 'bush' ? 1 : 1.7) : 1;
        if (this.entities.near(x, z, gap).some((e) => e.kind === 'tree' || e.kind === 'rock')) return { ok: false, why: 'Too crowded here' };
        if (this.entities.near(x, z, 6).some((e) => e.building && Math.hypot(e.building.doorX - x, e.building.doorZ - z) < 1.6)) return { ok: false, why: 'That would block a door' };
        open(plant ? 'Planted trees' : 'Placed stones');
        const e = plant
          ? this.spawn('tree', x, z, this.rng.range(0, 6.28), { tree: { species: cmd.species, size: this.rng.range(0.8, 1.2), plantedAt: this.time, mature: false } })
          : this.spawn('rock', x, z, this.rng.range(0, 6.28), { rock: { size: this.rng.range(0.5, 1.5), shape: this.rng.int(3) } });
        this.stroke!.added.push(e.id);
        this.markTree(e, 1);
        this.nav.rebuild(this.terrain, { x0: Math.floor(x), z0: Math.floor(z), x1: Math.ceil(x), z1: Math.ceil(z) });
        this.changed(e.kind);
        tally(this, plant ? 'tree' : 'stone');
        return close({ ok: true, id: e.id });
      }
      case 'clear': {
        const hit = this.entities.near(cmd.x, cmd.z, clamp(cmd.radius, 0.5, 40)).filter((e) => e.kind === 'tree' || e.kind === 'rock');
        const paths = this.roads.filter((r) => r.id.startsWith('road-') && nearRoad(r.points, cmd.x, cmd.z).d < 2.5);
        if (!hit.length && !paths.length) return { ok: false, why: 'Nothing to clear here' };
        open('Cleared the ground');
        if (paths.length) {
          this.stroke!.roads ??= this.roads;
          this.roads = this.roads.filter((r) => !paths.includes(r));
          this.refreshGround(); this.settleAll(); this.listener.structures?.();
        }
        for (const e of hit) this.take(e);
        this.nav.rebuild(this.terrain, { x0: Math.floor(cmd.x - cmd.radius) - 1, z0: Math.floor(cmd.z - cmd.radius) - 1, x1: Math.ceil(cmd.x + cmd.radius) + 1, z1: Math.ceil(cmd.z + cmd.radius) + 1 });
        this.changed('tree', 'rock');
        return close({ ok: true, count: hit.length });
      }
    }
  }
  /** Why a building cannot stand here, or null when it can. */
  buildRefusal(type: BuildingType, x: number, z: number, ry: number): string | null {
    const [w, d] = PLOTS[type], lot = { x, z, ry, w, d }, level = this.terrain.heightAt(x, z);
    if (!unlocked(this, type)) return lockedWhy(type);
    if (!Number.isFinite(ry)) return 'That is not a direction';
    if (level < 0.5) return 'Buildings need dry land. Add land here first';
    if (Math.hypot(x, z) > EDIT_R - 8) return 'Too close to the edge of the world';
    const corners = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((k) => lotPoint(lot, (i * (w + 1)) / 2, (k * (d + 2.6)) / 2)));
    for (const b of this.entities.ofKind('building')) if (corners.some(([cx, cz]) => nearLot({ x: b.x, z: b.z, ry: b.ry, w: b.building!.w, d: b.building!.d }, cx, cz) < 1)) return 'Too close to another building';
    for (const r of this.roads) if (nearLot(lot, x, z) < 0 || corners.some(([cx, cz]) => nearRoad(r.points, cx, cz).d < r.width / 2 + 0.6)) return 'A road runs through here';
    for (const p of this.entities.ofKind('prop')) if (p.prop!.type !== 'boat' && nearLot(lot, p.x, p.z) < 1) return 'Something is in the way';
    if (this.entities.near(x, z, Math.hypot(w, d) / 2 + 2).some((e) => e.bed && nearLot(lot, e.x, e.z) < 1.6)) return 'A garden bed is in the way';
    return null;
  }
  /** Level a plot and put a building on it, clearing whatever grew there. */
  private build(type: BuildingType, x: number, z: number, ry: number): Result {
    const why = this.buildRefusal(type, x, z, ry);
    if (why) return { ok: false, why };
    const [w, d] = PLOTS[type], lot = { x, z, ry, w, d }, level = this.terrain.heightAt(x, z);
    this.beginStroke(`Built a ${type === 'flats' ? 'block of flats' : type === 'hall' ? 'school' : type}`, x, z);
    const s = this.stroke!, H = this.terrain.heights, R = Math.ceil(Math.hypot(w, d) / 2 + 7);
    for (let iz = Math.max(0, Math.floor(z) - R + HALF); iz <= Math.min(CELLS, z + R + HALF); iz++) for (let ix = Math.max(0, Math.floor(x) - R + HALF); ix <= Math.min(CELLS, x + R + HALF); ix++) {
      const i = iz * N + ix, k = (1 - smoothstep(2, 6.5, nearLot(lot, ix - HALF, iz - HALF))) * (1 - this.terrain.hold[i]!);
      if (k < 0.001) continue;
      s.heights.set(i, H[i]!);
      H[i] = H[i]! + (level - H[i]!) * k;
    }
    for (const e of this.entities.near(x, z, R)) if ((e.kind === 'tree' || e.kind === 'rock') && nearLot(lot, e.x, e.z) < 1.8) this.take(e);
    const used = new Set(this.entities.ofKind('building').map((b) => b.name)), n = this.entities.ofKind('building').length + 1, [doorX, doorZ] = lotPoint(lot, 0, d / 2 + 1);
    const e = this.spawn('building', x, z, ry, { name: NAMES[type].find((t) => !used.has(t)) ?? `${NAMES[type][n % NAMES[type].length]} ${n}`, building: { type, w, d, style: this.rng.int(1e6), doorX, doorZ, lightsOn: false } });
    e.y = level;
    s.added.push(e.id);
    this.finishStructure({ x0: Math.floor(x) - R, z0: Math.floor(z) - R, x1: Math.ceil(x) + R, z1: Math.ceil(z) + R });
    this.endStroke();
    tally(this, 'build');
    return { ok: true, id: e.id };
  }

  /** Lay a road along a drawn line, easing the ground to a walkable grade. */
  private layRoad(raw: [number, number][]): Result {
    const pts: [number, number][] = [];
    for (const [x, z] of raw) {
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x, z) > EDIT_R - 3) return { ok: false, why: 'Too close to the edge of the world' };
      const l = pts[pts.length - 1];
      if (!l || Math.hypot(x - l[0], z - l[1]) >= 4) pts.push([x, z]);
    }
    if (pts.length < 2 || pts.length > 80) return { ok: false, why: 'Drag further to draw a road' };
    // Join up with a road that starts or ends close by.
    for (const k of [0, pts.length - 1]) for (const r of this.roads) for (let i = 0; i + 1 < r.points.length; i++) {
      const [ax, az] = r.points[i]!, [bx, bz] = r.points[i + 1]!, t = clamp(((pts[k]![0] - ax) * (bx - ax) + (pts[k]![1] - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1), jx = ax + (bx - ax) * t, jz = az + (bz - az) * t;
      if (Math.hypot(jx - pts[k]![0], jz - pts[k]![1]) < 5) { pts[k] = [jx, jz]; break; }
    }
    if (pts.some(([x, z]) => this.terrain.heightAt(x, z) < 0.3)) return { ok: false, why: 'Roads cannot cross water. Add land first' };
    let level = pts.map(([x, z]) => this.terrain.heightAt(x, z));
    for (let k = 0; k < 3; k++) level = level.map((v, i) => (i && i < level.length - 1 ? (level[i - 1]! + v * 2 + level[i + 1]!) / 4 : v));
    const line = pts.map(([x, z], i): [number, number, number] => [x, z, level[i]!]);
    for (const b of this.entities.ofKind('building')) for (let i = 0; i + 1 < line.length; i++) for (let t = 0; t <= 1; t += 0.2) {
      if (nearLot({ x: b.x, z: b.z, ry: b.ry, w: b.building!.w, d: b.building!.d }, line[i]![0] + (line[i + 1]![0] - line[i]![0]) * t, line[i]![1] + (line[i + 1]![1] - line[i]![1]) * t) < 2.6) return { ok: false, why: `${b.name} is in the way` };
    }
    if (this.entities.ofKind('bed').some((e) => nearRoad(line, e.x, e.z).d < 3.4)) return { ok: false, why: 'A garden bed is in the way' };
    this.beginStroke('Laid a road', pts[0]![0], pts[0]![1]);
    const s = this.stroke!, H = this.terrain.heights, by = boundsAround(pts, 9), r: Rect = { x0: HALF, z0: HALF, x1: -HALF, z1: -HALF };
    s.roads = this.roads;
    for (let i = 0; i < H.length; i++) {
      const x = (i % N) - HALF, z = Math.floor(i / N) - HALF;
      if (!by(x, z)) continue;
      const q = nearRoad(line, x, z), k = (1 - smoothstep(3, 7, q.d)) * (1 - this.terrain.hold[i]!);
      if (k < 0.001) continue;
      s.heights.set(i, H[i]!);
      H[i] = H[i]! + (q.level - H[i]!) * k;
      r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.z0 = Math.min(r.z0, z); r.z1 = Math.max(r.z1, z);
    }
    for (const e of [...this.entities.values()]) if ((e.kind === 'tree' || e.kind === 'rock') && by(e.x, e.z) && nearRoad(line, e.x, e.z).d < 3.8) this.take(e);
    this.roads = [...this.roads, { id: `road-${this.nextEventId}`, name: 'New road', width: 3.2, points: line }];
    this.finishStructure(r);
    this.endStroke();
    tally(this, 'road');
    return { ok: true };
  }
  private finishStructure(r: Rect): void {
    this.refreshGround();
    this.landChanged(r, true);
    this.settleAll();
    this.changed('tree', 'rock', 'building');
    this.listener.structures?.();
  }
  /** Walking routes changed everywhere: make sure nobody is stuck in a wall or on a vanished road. */
  private settleAll(): void {
    for (const e of this.citizens()) groundMoved(this, e);
    for (const e of [...this.animals()]) resettle(this, e);
  }
  private snapshotPerson(e: Entity): void { const s = this.stroke; if (s && !s.people.has(e.id)) s.people.set(e.id, structuredClone(e.citizen!)); }
  /** Empty a building before it goes: people step out, find another home, and lose jobs there. */
  private vacate(b: Entity): void {
    const door = this.nav.nearest(b.building!.doorX, b.building!.doorZ) ?? { x: b.building!.doorX, z: b.building!.doorZ };
    const homes = this.entities.ofKind('building').filter((h) => h.id !== b.id && (h.building!.type === 'house' || h.building!.type === 'flats')), count = (id: EntityId) => this.citizens().filter((c) => c.citizen!.homeId === id).length;
    for (const e of this.citizens()) {
      const c = e.citizen!;
      if (c.homeId !== b.id && c.workId !== b.id && c.insideId !== b.id && c.goal?.insideId !== b.id && c.activity.placeId !== b.id) continue;
      this.snapshotPerson(e);
      if (c.insideId === b.id) { c.insideId = null; e.x = door.x; e.z = door.z; e.y = this.standingHeight(door.x, door.z); this.entities.index(e); }
      if (c.homeId === b.id && homes.length) {
        c.homeId = homes.sort((p, q) => count(p.id) - count(q.id))[0]!.id;
        remember(e, { t: this.time, type: 'lost-home', text: `Had to leave ${b.name}`, importance: 0.95, with: [], feeling: -0.8, source: 'experienced' });
      }
      if (c.workId === b.id) { c.workId = null; c.shift = null; remember(e, { t: this.time, type: 'lost-job', text: `Lost my job when ${b.name} closed`, importance: 0.9, with: [], feeling: -0.7, source: 'experienced' }); }
      c.path = []; c.goal = null; c.activity = { type: 'walk', label: 'Working out what to do', placeId: null, until: this.time + 300 };
    }
    const me = this.player;
    if (me?.player!.insideId === b.id) { me.player!.insideId = null; me.x = door.x; me.z = door.z; }
    for (const i of this.entities.ofKind('item')) if (i.item!.at.in === b.id) { if (me) i.item!.at = { in: me.id, spot: 'bag' }; else this.entities.remove(i.id); }
  }
  private forgetPerson(gone: Entity): void {
    forgetFavours(this, gone.id);
    for (const e of this.citizens()) if (gone.id in e.citizen!.relations) { this.snapshotPerson(e); delete e.citizen!.relations[gone.id]; }
    if (this.player) delete this.player.player!.talked[gone.id];
    for (const b of this.entities.values()) if (b.ownerId === gone.id) { this.stroke?.owners.set(b.id, b.ownerId); b.ownerId = null; }
  }

  private take(e: Entity): void {
    this.entities.remove(e.id);
    this.markTree(e, 0);
    const s = this.stroke, k = s ? s.added.indexOf(e.id) : -1;
    if (k >= 0) s!.added.splice(k, 1); else s?.removed.push(e);
  }

  /** Bring everything standing on changed ground back into agreement with it. */
  private landChanged(r: Rect, shape: boolean): void {
    if (shape) {
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, reach = Math.hypot(r.x1 - r.x0, r.z1 - r.z0) / 2 + 1.5;
      const kinds = new Set<Entity['kind']>(), people: Entity[] = [];
      for (const e of this.entities.near(cx, cz, reach)) {
        if (e.kind === 'citizen') { people.push(e); continue; }
        if (e.kind === 'building' || e.kind === 'prop' || e.kind === 'item') continue;
        if (e.animal) { resettle(this, e); continue; }
        const y = this.terrain.heightAt(e.x, e.z);
        if (e.tree && y < -0.25) { this.take(e); kinds.add('tree'); continue; }
        if (y !== e.y) { e.y = y; kinds.add(e.kind); }
      }
      this.nav.rebuild(this.terrain, r);
      for (const e of people) groundMoved(this, e);
      // Walkers elsewhere may be heading through this area.
      for (const e of this.citizens()) {
        const p = e.citizen!.path;
        if (people.includes(e)) continue;
        let px = e.x, pz = e.z;
        for (let i = 0; i < p.length; i += 2) {
          if (Math.min(px, p[i]!) <= r.x1 && Math.max(px, p[i]!) >= r.x0 && Math.min(pz, p[i + 1]!) <= r.z1 && Math.max(pz, p[i + 1]!) >= r.z0) { groundMoved(this, e); break; }
          px = p[i]!; pz = p[i + 1]!;
        }
      }
      if (kinds.size) this.listener.entities?.(kinds);
    }
    this.listener.terrain?.(r);
  }

  /** The nearest named thing, for readable history. */
  describe(x: number, z: number): string {
    let best = Infinity, name = 'the open sea';
    for (const e of this.entities.values()) {
      if ((e.kind !== 'building' && e.kind !== 'place') || !e.name) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < best) { best = d; name = e.name; }
    }
    return name;
  }
  /** Make a citizen reconsider now. Used after loading damaged activity data. */
  rethink(e: Entity): void { decide(this, e); }
  forgetCaches(): void { this.cachedCitizens = this.cachedAnimals = null; this.cachedPlayer = undefined; this.carry = 0; this.undoList = []; }
}

function boundsOf(cells: number[]): Rect {
  const r = { x0: HALF, z0: HALF, x1: -HALF, z1: -HALF };
  for (const i of cells) {
    const x = (i % N) - HALF, z = Math.floor(i / N) - HALF;
    r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.z0 = Math.min(r.z0, z); r.z1 = Math.max(r.z1, z);
  }
  return r;
}
