import * as THREE from 'three';
import { matter } from '../view/look';
import { DAY, HOUR } from '../sim/clock';
import { GREEN, TABLE } from '../sim/fete';
import { CROPS, digRefusal, ripe, thirsty } from '../sim/garden';
import { DROPS, ON_TIME, planRound, postSpot, type Stop } from '../sim/round';
import { DEEDS, TOP, dayIncome, upgradeCost } from '../sim/trade';
import { fixturesOf, insideSpots, roomOf } from '../sim/fixtures';
import { makeLook } from '../sim/people';
import { BAG, CATALOGUE, PAPERS, PAPER_COST, WARES, bagOf, doorRefusal, isOpen, money, remark, type PlayerAction, type Topic } from '../sim/player';
import { catchValue, dashCourse, dashStart, favourAsk, favourReady, favourText, favourTo, inPerson, medalTimes, FISH } from '../sim/quests';
import { Rng, clamp } from '../sim/rng';
import { PARK, lotPoint } from '../sim/town';
import type { Entity, Look } from '../sim/types';
import { stride } from '../sim/walk';
import type { World } from '../sim/world';
import type { Posed } from '../view/folk';
import { InteriorView, ware as wareShape } from '../view/interior';
import type { Stage } from '../view/stage';
import { FLIGHT, VillageView } from '../view/village';
import { current, place, type Tracked } from './guide';

export interface Choice { label: string; hint?: string; run: () => void }
/** A conversation or list. The page and the headset board draw the same panel. */
export interface Panel { title: string; text: string; look?: Look; choices: Choice[]; onClose?: () => void }
interface Action { label: string; run: () => void }
export interface Target { at: THREE.Vector3; reach: number; first: Action; second?: Action }
interface Order { drink: 'coffee' | 'tea'; pastry: boolean; who: Posed; name: string; since: number }

/** A cast line: waiting, a bite, then the tug of war. */
interface Line { x: number; z: number; stage: 'wait' | 'bite' | 'reel'; t: number; fish: number; aim: number; mark: number; speed: number; done: number; hard: number; age: number }
/** One dance: moments to tap, in seconds of real time, and which were caught. */
interface Dance { beats: { at: number; hit: boolean }[]; hits: number; strays: number; flash: number; good: boolean }
interface Race { rings: [number, number][]; next: number; t: number; length: number; ticks: number }

export const ORDERS = 5;
/** A bar of the band's tune, and how near a tap must be to its beat. */
const BAR = 2.4, CLOSE = 0.19, now = () => performance.now() / 1000;
/** Which quarter-beats of each bar to tap: easy at first, then livelier. */
const STEPS = [[0, 2], [0, 2], [0, 1, 2], [0, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3]];
export const PATCH = 0.3;
const TOPICS: [Topic, string][] = [['day', 'How is your day?'], ['news', 'Anything happen lately?'], ['friends', 'Who are you close to?'], ['work', 'What do you do?']];
const UP = new THREE.Vector3(0, 1, 0);

const feetOf = (l: Life) => new THREE.Vector3(l.me.x, l.floor + 1, l.me.z);

/** Living on the island as yourself. Holds no world state: everything lasting goes through World.execute. */
export class Life {
  active = false;
  target: Target | null = null;
  panel: Panel | null = null;
  /** Item in your hand. */
  held: string | null = null;
  seat: { x: number; z: number; ry: number; y?: number; stand?: boolean } | null = null;
  line: Line | null = null;
  race: Race | null = null;
  dance: Dance | null = null;
  round: { stops: Stop[]; next: number; t: number; limit: number; late: boolean } | null = null;
  private bandAt = 0;
  private hush = 6;
  private greeted = new Map<string, number>();
  private saying = 0;
  ride: { id: string; t: number; cabin: number } | null = null;
  riding = false;
  /** The goal you chose to follow, or null to be shown the next one. */
  chosen: string | null = null;
  tracked: Tracked | null = null;
  spot: { at: { x: number; z: number; id?: string } | null; near: number | null } = { at: null, near: null };
  private look = 0;
  private tune = 0;
  job: { done: number; order: Order | null; next: number; cup: 'none' | 'empty' | 'coffee' | 'tea'; pastry: boolean } | null = null;
  /** 0 clear, 1 black. Doors and sleep fade through this. */
  fade = 0;
  readonly hand = new THREE.Group();
  onSay: (text: string) => void = () => {};
  onSound: (name: 'door' | 'click' | 'coin' | 'pour' | 'eat' | 'pop' | 'chime' | 'step' | 'no' | 'splash' | 'bite' | 'reel' | 'ring' | 'count' | 'go' | 'bell' | 'burner' | 'piano' | 'gramophone' | 'band' | 'hello') => void = () => {};
  onChange: () => void = () => {};
  private interior: InteriorView | null = null;
  private pending: { run: () => void; t: number } | null = null;
  private inHand = '';
  private steps = 0;
  private handMat = matter({ vertexColors: true }, true);

  constructor(readonly stage: Stage) { stage.root.add(this.group); }
  private group = new THREE.Group();
  get world(): World { return this.stage.world; }
  get me(): Entity { return this.world.player!; }
  get here(): Entity | null { return this.world.entities.get(this.me.player!.insideId) ?? null; }
  /** Height your feet are at. */
  get floor(): number { if (this.seat?.y !== undefined) return this.seat.y; const b = this.here; return b ? b.y + roomOf(b.building!).floor : Math.max(-0.55, this.world.standingHeight(this.me.x, this.me.z)); }
  get eye(): number { return this.riding ? 1.72 : this.seat && !this.seat.stand ? 1.12 : this.me.player!.look.height * 0.935; }

  act(a: PlayerAction, quiet = false): boolean {
    const r = this.world.execute({ do: 'live', action: a });
    if (!r.ok) { this.onSay(r.why); this.onSound('no'); } else if (r.say && !quiet) this.onSay(r.say);
    this.interior?.refresh();
    this.onChange();
    return r.ok;
  }
  /** Move in with a face and a name. Headset players without one get a random look. */
  arrive(name = 'Robin Vale', look: Look = makeLook(new Rng(Date.now() % 1e6), Date.now() % 6, 30)): boolean { return this.act({ act: 'arrive', name, look }); }

  start(): void {
    this.active = true;
    this.world.execute({ do: 'speed', speed: 1 });
    this.refit();
    this.onChange();
  }
  stop(): void {
    this.endJob();
    this.close();
    if (this.line) this.act({ act: 'land', caught: false }, true);
    this.line = null; this.race = null; this.dance = null; this.round = null; this.riding = false; this.endRide();
    this.stage.extras.show.dance = this.stage.extras.show.say = null;
    Object.assign(this.stage.delight.play, { race: null, line: null, bike: null });
    this.active = false;
    this.seat = null; this.held = null; this.target = null; this.fade = 0; this.pending = null;
    this.clearRoom();
    this.stage.person = null;
    this.stage.folk.posed = [];
    this.hand.clear(); this.inHand = '';
    this.onChange();
  }
  private clearRoom(): void {
    if (this.interior) { this.interior.group.removeFromParent(); this.interior.dispose(); }
    this.interior = null;
  }
  /** Build the room you are standing in, or clear it away. */
  private refit(): void {
    const b = this.here;
    if (this.interior?.building === b && (!b || this.interior?.stamp === InteriorView.stamp(b))) return;
    this.clearRoom();
    if (b) { this.interior = new InteriorView(this.world, b, this.stage.village.openings.get(b.id) ?? []); this.group.add(this.interior.group); }
  }
  /** Do something behind a short blink. */
  private blink(run: () => void): void { if (!this.pending) this.pending = { run, t: 0 }; }

  // ---- moving ----

  move(dx: number, dz: number): void {
    if (!this.active || this.pending || this.panel || this.ride || this.dance || (this.race && this.race.t < 0)) return;
    const e = this.me, len = Math.hypot(dx, dz);
    if (len < 1e-5) return;
    if (this.seat) this.seat = null;
    if (this.line) { if (this.line.stage === 'reel' && len < 0.02) return; this.reelIn(false); }
    const [x, z] = stride(this.world, e.x, e.z, dx, dz, this.here);
    this.steps += Math.hypot(x - e.x, z - e.z);
    if (this.steps > (this.riding ? 9e9 : 0.78)) { this.steps = 0; this.onSound('step'); }
    this.act({ act: 'walk', x, z, ry: e.ry }, true);
  }
  face(ry: number): void { this.me.ry = ry; }

  // ---- what is within reach ----

  private people(): Posed[] {
    const b = this.here;
    if (!b) return [];
    const spots = insideSpots(b.building!), used = { staff: 0, guests: 0, beds: 0 }, out: Posed[] = [];
    for (const c of this.world.citizens()) {
      const z = c.citizen!;
      if (z.insideId !== b.id) continue;
      const k = z.activity.type === 'sleep' ? 'beds' : z.workId === b.id && z.activity.type === 'work' ? 'staff' : 'guests';
      const s = spots[k][used[k]++] ?? (k === 'beds' ? undefined : spots.guests[used.guests++]);
      if (!s) continue;
      const [x, pz] = lotPoint(b, s[0]!, s[1]!);
      out.push({ id: c.id, look: z.look, x, y: b.y + roomOf(b.building!).floor, z: pz, ry: b.ry + s[2]!, pose: s[3] ?? 0 });
    }
    if (this.job?.order) out.push(this.job.order.who);
    return out;
  }
  private targets(): Target[] {
    const w = this.world, me = this.me, p = me.player!, b = this.here, out: Target[] = [], posed = this.stage.folk.posed;
    const add = (at: THREE.Vector3, reach: number, first: Action, second?: Action) => { out.push({ at, reach, first, second }); };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), first = (e: Entity) => e.name!.split(' ')[0]!;
    const held = w.entities.get(this.held);
    if (b) {
      const B = b.building!, room = roomOf(B), y = b.y + room.floor, home = b.id === p.homeId, at = (lx: number, h: number, lz: number) => { const [x, z] = lotPoint(b, lx, lz); return V(x, y + h, z); };
      add(at(0, 1.2, room.z1), 2, { label: 'Go outside', run: () => this.exit() });
      for (const f of fixturesOf(B)) {
        const c = at(f.x, f.type === 'switch' ? 1.2 : Math.min(f.h, 1.3) * 0.8, f.z), open = B.open?.includes(f.id);
        const put = held && f.holds && (!f.closes || open) && B.type === 'house' ? { label: `Put the ${WARES[held.item!.type]!.name.toLowerCase()} here`, run: () => { if (this.act({ act: 'put', item: held.id, spot: f.id })) { this.held = null; this.onSound('click'); } } } : null;
        if (f.type === 'switch') add(c, 1.8, { label: B.lightsOn ? 'Turn the light off' : 'Turn the light on', run: () => { this.act({ act: 'toggle', spot: f.id }); this.onSound('click'); } });
        else if (f.closes) {
          const flip = { label: `${open ? 'Close' : 'Open'} the ${f.name.toLowerCase()}`, run: () => { this.act({ act: 'toggle', spot: f.id }); this.onSound('click'); } };
          if (put) add(c, 2, put, flip); else add(c, 2, flip);
        } else if (put) add(c, 2, put);
        else if (f.type === 'chair' || f.type === 'sofa') { if (!posed.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 0.5)) add(c, 1.9, { label: 'Sit down', run: () => this.sit(b, f.x, f.z, f.ry) }); }
        else if (f.type === 'bed') {
          if (home) add(c, 2.2, { label: 'Sleep until morning', run: () => this.sleep() });
          else if (!w.citizens().some((o) => o.citizen!.homeId === b.id)) add(c, 2.2, { label: 'Make this my home', run: () => this.act({ act: 'moveHome', id: b.id }) });
        } else if (f.type === 'stove' && home) add(c, 2, { label: 'Cook a meal', run: () => { if (this.act({ act: 'cook' })) this.onSound('eat'); } });
        else if (f.type === 'shelf') { const g = WARES[f.ware!]!; add(at(f.x, 0.95, f.z), 2.2, { label: `Buy: ${g.name.toLowerCase()}, ${money(g.cents)}`, run: () => { if (this.act({ act: 'buy', ware: f.ware! })) this.onSound('coin'); } }); }
        else if (f.type === 'fireplace') add(c, 2, { label: open ? 'Put the fire out' : 'Light the fire', run: () => { this.act({ act: 'toggle', spot: f.id }); this.onSound(open ? 'click' : 'burner'); } });
        else if (f.type === 'gramophone') add(c, 2, { label: open ? 'Stop the record' : 'Play a record', run: () => { this.act({ act: 'toggle', spot: f.id }); this.tune = 0; this.onSound('click'); } });
        else if (f.type === 'piano') add(c, 2, { label: 'Play the piano', run: () => this.onSound('piano') });
        else if (f.type === 'aquarium') add(c, 2, { label: 'Tap on the glass', run: () => this.onSound('pop') });
        else if (f.type === 'trophies') add(c, 2, { label: 'Look at your trophies', run: () => { const q = w.quests, best = Object.entries(q.fish).sort((x, y) => y[1] - x[1])[0]; this.onSay(`${q.counts.shell ?? 0} golden shells, ${q.medals.length} medals${best ? `, and a ${FISH[best[0]]!.name.toLowerCase()} of ${best[1]} cm` : ''}`); } });
        else if (f.type === 'checkout') { const v = catchValue(w); if (v) add(c, 2.4, { label: `Sell what you caught and grew, ${money(v)}`, run: () => { if (this.act({ act: 'sell' })) this.onSound('coin'); } }); }
        else if (B.type === 'cafe') this.jobTargets(f.type, at(f.x, 1.15, f.z), add);
      }
      if (home) for (const f of fixturesOf(B)) if (f.holds && (!f.closes || B.open?.includes(f.id))) w.itemsAt(b.id, f.id).forEach((i, k) => {
        const s = InteriorView.seat(f, k, 0);
        if (i.ownerId === me.id) add(at(s.x, s.y + 0.06, s.z), 1.9, { label: `Take the ${WARES[i.item!.type]!.name.toLowerCase()}`, run: () => { if (this.act({ act: 'take', item: i.id }, true)) { this.held = i.id; this.onSound('pop'); } } });
      });
      for (const o of posed) { const c = w.entities.get(o.id); if (c?.citizen && o.pose !== 2) add(V(o.x, o.y + (o.pose ? 1.05 : 1.4), o.z), 2.6, { label: `Talk to ${first(c)}`, run: () => this.talk(c) }); }
      return out;
    }
    for (const e of w.entities.near(me.x, me.z, 12)) {
      if (e.find) add(V(e.x, Math.max(0, e.y) + 0.25, e.z), 2.8, { label: `Pick up the ${e.find.name}`, run: () => this.collect(e.id) });
      else if (e.bed) this.bedTargets(e, add);
      else if (e.building?.type === 'balloon' || e.building?.type === 'ferris' || e.building?.type === 'carousel') add(V(e.building.doorX, e.y + 1.4, e.building.doorZ), 3.4, { label: e.building.type === 'balloon' ? 'Fly in the balloon' : e.building.type === 'ferris' ? 'Ride the wheel' : 'Ride the carousel', run: () => this.board(e) }, this.deal(e));
      else if (e.building?.type === 'statue') continue;
      else if (e.building) {
        const [x, z] = lotPoint(e, 0, e.building.d / 2 - 0.3), why = doorRefusal(w, e);
        add(V(x, e.y + 1.35, z), 3, { label: why ? `${e.name}. ${why}` : `Go into ${e.name}`, run: () => (why ? (this.onSay(why), this.onSound('no')) : this.enter(e)) }, this.deal(e));
      } else if (e.citizen && !e.citizen.insideId) { const d = this.stage.folk.position(e); add(V(d.x, d.y + 1.4, d.z), 3.2, { label: `Talk to ${first(e)}`, run: () => this.talk(e) }); }
      else if (e.animal) { const d = this.stage.herd.position(e), big = e.animal.species === 'cow' || e.animal.species === 'horse' || e.animal.species === 'deer'; add(V(d.x, Math.max(0, e.y) + (big ? 1.2 : 0.4), d.z), big ? 2.8 : 2.4, { label: `Stroke the ${e.animal.species}`, run: () => this.act({ act: 'pet', id: e.id }) }); }
      else if (e.prop?.type === 'bench') add(V(e.x, e.y + 0.6, e.z), 2.4, { label: 'Sit down', run: () => { this.seat = { x: e.x, z: e.z, ry: e.ry }; } });
    }
    if (w.fete.on && Math.hypot(me.x - PARK.x, me.z - PARK.z) < GREEN) {
      const y = w.terrain.heightAt(PARK.x, PARK.z);
      add(V(PARK.x, y + 1.6, PARK.z), 13, { label: w.fete.on.danced ? 'Dance again' : 'Join the dance', run: () => this.startDance() });
      if (!w.fete.on.cake) add(V(TABLE.x, w.terrain.heightAt(TABLE.x, TABLE.z) + 1.1, TABLE.z), 3.2, { label: 'Have some cake', run: () => { if (this.act({ act: 'cake' })) this.onSound('eat'); } });
    }
    const box = this.race || this.round ? null : postSpot(w);
    if (box && Math.hypot(box.x - me.x, box.z - me.z) < 5) add(V(box.x, w.terrain.heightAt(box.x, box.z) + 1.1, box.z), 3.2, { label: 'Start a courier round', run: () => this.startRound() });
    const start = this.race || this.round ? null : dashStart(w);
    if (start) add(V(start.x, w.terrain.heightAt(start.x, start.z) + 1.7, start.z), 3.6, { label: 'Run the Lighthouse Dash', run: () => this.startRace() });
    return out;
  }
  /** Choose what the gaze or the hand is pointing at. */
  aim(origin: THREE.Vector3, dir: THREE.Vector3): void {
    this.target = null;
    if (this.panel || this.pending) return;
    if (this.line) { const l = this.line, at = new THREE.Vector3(l.x, 0.2, l.z), stop = { label: 'Stop fishing', run: () => this.reelIn(false) }; this.target = { at, reach: 99, first: l.stage === 'reel' ? { label: 'Pull! Tap to lift the green patch', run: () => { l.speed = Math.min(0.95, l.speed + 0.62); this.onSound('reel'); } } : l.stage === 'bite' ? { label: 'Strike now!', run: () => this.strike() } : { label: 'Wait for the float to dip…', run: () => { this.onSay('Too soon. Wait for the float to dip'); } }, second: l.stage === 'reel' ? undefined : stop }; return; }
    if (this.ride) { this.target = { at: feetOf(this), reach: 99, first: { label: 'Get off', run: () => this.blink(() => this.endRide()) } }; return; }
    if (this.dance) { this.target = { at: feetOf(this), reach: 99, first: { label: 'Tap as each ring closes', run: () => this.step() } }; return; }
    if (this.race) { this.target = { at: feetOf(this), reach: 99, first: { label: 'Give up the race', run: () => { this.race = null; this.onSay('Race over. The flag is by the green'); } } }; if (this.race.t >= 0 && this.race.t < 60) this.target = null; return; }
    let best = 1;
    const feet = new THREE.Vector3(this.me.x, this.floor + 1.2, this.me.z), to = new THREE.Vector3();
    for (const t of this.targets()) {
      const d = Math.hypot(t.at.x - feet.x, t.at.z - feet.z);
      if (d > t.reach) continue;
      to.copy(t.at).sub(origin);
      // Close things fill more of the view, so allow a wider miss.
      const off = to.angleTo(dir) / (0.2 + 0.3 / Math.max(0.6, to.length()));
      if (off < best) { best = off; this.target = t; }
    }
    // Nothing else in reach, and water ahead: you can fish.
    if (!this.target && !this.here && !this.riding && !this.ride && !this.seat && dir.y < 0.35) {
      const l = Math.hypot(dir.x, dir.z) || 1, x = this.me.x + (dir.x / l) * 5, z = this.me.z + (dir.z / l) * 5;
      if (this.world.terrain.heightAt(x, z) < -0.45) this.target = { at: new THREE.Vector3(x, 0.1, z), reach: 9, first: { label: 'Cast your line', run: () => this.cast(x, z) } };
    }
  }
  use(second = false): void {
    const a = second ? this.target?.second : this.target?.first;
    if (a && !this.pending) { a.run(); this.onChange(); }
  }

  // ---- garden, business, parties, parcels ----

  private bedTargets(e: Entity, add: (at: THREE.Vector3, reach: number, first: Action, second?: Action) => void): void {
    const b = e.bed!, w = this.world, name = b.crop ? WARES[b.crop]!.name.toLowerCase() : '', at = new THREE.Vector3(e.x, e.y + 0.4, e.z);
    const wet = { label: `Water the ${name}`, run: () => { if (this.act({ act: 'water', id: e.id })) { this.onSound('pour'); this.stage.delight.burst(e.x, e.y + 0.5, e.z, 0.6); } } };
    if (!b.crop) add(at, 3, { label: 'Plant something', run: () => this.sowing(e) }, { label: 'Put the grass back', run: () => this.act({ act: 'fill', id: e.id }) });
    else if (ripe(e)) add(at, 3, { label: `Pick the ${name}`, run: () => { if (this.act({ act: 'harvest', id: e.id })) { this.onSound('chime'); this.stage.delight.burst(e.x, e.y + 0.7, e.z, 1); } } });
    else if (thirsty(w, e)) add(at, 3, wet);
    else { const left = ((1 - b.grown) * CROPS[b.crop]!.days * 24); add(at, 3, { label: `${WARES[b.crop]!.name}, watered. Ripe in about ${left < 24 ? `${Math.max(1, Math.round(left))} hours` : `${Math.round(left / 24)} ${Math.round(left / 24) === 1 ? 'day' : 'days'}`}`, run: () => this.onSay('Growing nicely. Come back later') }); }
  }
  private sowing(e: Entity): void {
    this.open({ title: 'What will you plant?', text: 'Water it once a day. Rain helps too.', choices: [...Object.entries(CROPS).map(([k, c]) => ({ label: WARES[k]!.name, hint: `Seed ${money(c.seed)}, sells for ${money(c.sells)}. ${c.days < 1 ? 'One night' : `About ${Math.round(c.days)} ${Math.round(c.days) === 1 ? 'day' : 'days'}`}`, run: () => { this.close(); if (this.act({ act: 'sow', id: e.id, crop: k })) this.onSound('pop'); } })), { label: 'Not now', run: () => this.close() }] });
  }
  private dig(): void {
    const e = this.me;
    this.close();
    // Try straight ahead first, then a little to either side.
    const spots = [[2, 0], [2.4, 0.5], [2.4, -0.5], [1.7, 0.9], [1.7, -0.9]].map(([r, a]) => [e.x + Math.sin(e.ry + a!) * r!, e.z + Math.cos(e.ry + a!) * r!] as const), s = spots.find(([x, z]) => !digRefusal(this.world, x, z)) ?? spots[0]!;
    if (this.act({ act: 'dig', x: s[0], z: s[1], ry: e.ry })) this.onSound('step');
  }
  /** What the second button offers at a place you could run. */
  private deal(e: Entity): Action | undefined {
    const b = e.building!, deed = DEEDS[b.type];
    if (!deed || (b.yours && b.yours.level >= TOP)) return undefined;
    return { label: b.yours ? 'Improve your place' : `Buy this place, ${money(deed.cents)}`, run: () => this.dealing(e) };
  }
  private dealing(e: Entity): void {
    const b = e.building!, deed = DEEDS[b.type]!, cost = b.yours ? upgradeCost(e) : deed.cents, day = dayIncome(this.world, e);
    this.open({ title: e.name!, text: b.yours ? `Step ${b.yours.level} of ${TOP}. It took ${money(b.yours.last)} yesterday. Improving it earns half as much again.` : `${deed.about}. Today that comes to ${money(day)} so far. You have ${money(this.me.player!.money)}.`, choices: [
      { label: b.yours ? 'Improve it' : 'Buy it', hint: money(cost), run: () => { this.close(); if (this.act({ act: 'trade', id: e.id })) { this.onSound('coin'); this.stage.delight.burst(b.doorX, e.y + 2, b.doorZ, 3); } } }, { label: 'Not now', run: () => this.close() }] });
  }
  /** The band plays bar by bar, so a dance can start on the beat. */
  private band(): void {
    const w = this.world, t = now(), near = !!w.fete.on && !this.here && Math.hypot(this.me.x - PARK.x, this.me.z - PARK.z) < 34;
    if (!near && !this.dance) { this.bandAt = 0; return; }
    if (t < this.bandAt) return;
    this.bandAt = t - this.bandAt > 0.5 ? t + BAR : this.bandAt + BAR;
    this.onSound('band');
  }
  private startDance(): void {
    const from = (this.bandAt || now()) + BAR;
    this.riding = false; this.seat = null;
    this.dance = { beats: STEPS.flatMap((s, bar) => s.map((q) => ({ at: from + (bar + q / 4) * BAR, hit: false }))), hits: 0, strays: 0, flash: 0, good: true };
    this.onSay('Tap when a white ring meets the gold one');
  }
  private step(): void {
    const d = this.dance!, t = now(), b = d.beats.filter((x) => !x.hit).sort((p, q) => Math.abs(p.at - t) - Math.abs(q.at - t))[0];
    if (b && Math.abs(b.at - t) < CLOSE) { b.hit = true; d.hits++; d.good = true; this.onSound('pop'); }
    else if (t > d.beats[0]!.at - 1) { d.strays++; d.good = false; this.onSound('no'); }
    d.flash = 1;
  }
  private dancing(dt: number): void {
    const d = this.dance!, t = now();
    d.flash = Math.max(0, d.flash - dt * 4);
    if (t < d.beats.at(-1)!.at + 0.5) return;
    this.dance = null;
    this.act({ act: 'danced', score: clamp((d.hits - d.strays * 0.5) / d.beats.length, 0, 1) });
  }
  private startRound(): void {
    const r = planRound(this.world);
    if (!r) { this.onSay('No parcels to deliver just now'); return; }
    this.round = { stops: r.stops, next: 0, t: 0, limit: r.seconds, late: false };
    this.look = 0;
    this.onSound('go');
    this.onSay(`${r.stops.length} parcels. Be done in ${r.seconds} seconds for a ${money(ON_TIME)} bonus`);
  }
  private delivering(dt: number): void {
    const r = this.round!, s = r.stops[r.next]!, me = this.me;
    if (!this.panel) r.t += dt;
    if (!r.late && r.t > r.limit) { r.late = true; this.onSound('no'); this.onSay('Out of time for the bonus. The parcels still pay'); }
    if (this.here || Math.hypot(me.x - s.x, me.z - s.z) > 2.6) return;
    this.stage.delight.burst(s.x, me.y + 1.2, s.z, 1.5);
    this.onSound('ring');
    this.look = 0;
    if (++r.next < r.stops.length) return;
    this.round = null;
    this.act({ act: 'round', drops: Math.min(DROPS, r.stops.length), onTime: !r.late });
  }
  /** People you pass have something to say, now and then. */
  private passing(dt: number): void {
    const x = this.stage.extras.show, busy = this.panel || this.here || this.race || this.line || this.ride || this.dance || this.pending;
    if (x.say && (busy || (this.saying -= dt) <= 0)) { x.say = null; this.stage.folk.greeting = null; }
    if (busy || x.say || (this.hush -= dt) > 0) return;
    this.hush = 0.5;
    const t = now(), c = this.world.entities.near(this.me.x, this.me.z, 5.5).find((e) => e.citizen && !e.citizen.insideId && e.citizen.activity.type !== 'sleep' && t - (this.greeted.get(e.id) ?? -1e9) > 75);
    if (!c) return;
    this.greeted.set(c.id, t);
    this.stage.folk.greeting = c.id;
    x.say = { id: c.id, text: remark(this.world, c) };
    this.saying = 4; this.hush = 7;
    this.onSound('hello');
  }

  // ---- treasure, fishing, racing, rides ----

  private collect(id: string): void { const e = this.world.entities.get(id); if (!e) return; const p = { x: e.x, y: Math.max(0, e.y) + 0.6, z: e.z }; if (this.act({ act: 'pickup', id })) { this.stage.delight.burst(p.x, p.y, p.z); this.onSound('chime'); } }
  private cast(x: number, z: number): void {
    if (!this.act({ act: 'cast' })) return;
    this.onSound('splash');
    this.line = { x, z, stage: 'wait', t: 1.8 + Math.random() * 3.4, fish: 0.5, aim: 0.5, mark: 0.3, speed: 0, done: 0.35, hard: FISH[this.world.quests.line!.fish]!.hard, age: 0 };
  }
  private strike(): void { const l = this.line!; l.stage = 'reel'; l.t = 0; l.mark = l.fish = 0.4; this.onSound('reel'); }
  private reelIn(caught: boolean): void { this.line = null; const l = this.act({ act: 'land', caught }); this.onSound(caught && l ? 'splash' : 'no'); }
  private fishing(dt: number): void {
    const l = this.line!;
    l.t -= dt;
    if (l.stage === 'wait') { if (l.t <= 0) { l.stage = 'bite'; l.t = 1.5; this.onSound('bite'); } return; }
    if (l.stage === 'bite') { if (l.t <= 0) this.reelIn(false); return; }
    l.age += dt;
    // The fish darts about; harder ones dart further and more often.
    if (l.t <= 0) { l.t = 1.5 - l.hard * 0.75 + Math.random() * 0.8; l.aim = clamp(l.fish + (Math.random() - 0.5) * (0.6 + l.hard * 0.7), 0.1, 0.9); }
    l.fish += (l.aim - l.fish) * (1 - Math.exp(-dt * (1.5 + l.hard * 1.3)));
    l.speed = clamp(l.speed - dt * 1.7, -0.9, 0.95);
    l.mark += l.speed * dt;
    if (l.mark < PATCH / 2) { l.mark = PATCH / 2; l.speed = 0; } else if (l.mark > 1 - PATCH / 2) { l.mark = 1 - PATCH / 2; l.speed = Math.min(0, l.speed); }
    const on = Math.abs(l.fish - l.mark) < PATCH / 2 + 0.03;
    l.done = clamp(l.done + dt * (on ? 0.27 : l.age < 1.5 ? 0 : -0.13 - l.hard * 0.08), 0, 1);
    if (l.done >= 1) this.reelIn(true); else if (l.done <= 0) this.reelIn(false);
  }
  private startRace(): void {
    const c = dashCourse(this.world);
    if (!c) { this.onSay('There is no way through to the lighthouse just now'); return; }
    this.riding = false;
    this.act({ act: 'walk', x: c.start.x, z: c.start.z, ry: Math.atan2(c.rings[0]![0] - c.start.x, c.rings[0]![1] - c.start.z) }, true);
    this.turned = true;
    this.race = { rings: c.rings, next: 0, t: -3, length: c.length, ticks: 4 };
    this.onSay(`Run through every ring. Gold is ${medalTimes(c.length).gold.toFixed(0)} seconds`);
  }
  private racing(dt: number): void {
    const r = this.race!, me = this.me;
    r.t += dt;
    if (r.t < 0) { const n = Math.ceil(-r.t); if (n < r.ticks) { r.ticks = n; this.onSound('count'); } return; }
    if (r.ticks) { r.ticks = 0; this.onSound('go'); }
    if (this.here || r.t > 300) { this.race = null; return; }
    const [x, z] = r.rings[r.next]!;
    if (Math.hypot(me.x - x, me.z - z) > 2.3) return;
    this.stage.delight.burst(x, me.y + 1.6, z, 2);
    this.onSound('ring');
    if (++r.next < r.rings.length) return;
    this.race = null;
    this.act({ act: 'dash', seconds: r.t });
  }
  private board(e: Entity): void {
    if (this.world.speed === 0) this.world.execute({ do: 'speed', speed: 1 });
    this.onSound('bell');
    this.blink(() => { this.riding = false; this.ride = { id: e.id, t: 0, cabin: this.stage.village.lowest(e) }; this.me.ry = e.ry; this.turned = true; this.rideOn(0); if (e.building!.type === 'carousel') this.me.ry = this.seat!.ry; });
  }
  private rideOn(dt: number): void {
    const r = this.ride!, e = this.world.entities.get(r.id), was = r.t;
    r.t += dt;
    VillageView.ride = r;
    const at = e && this.stage.village.riderAt(e, r);
    if (!at) { this.endRide(); this.onSay('Back on the ground'); return; }
    if (e!.building!.type === 'balloon' && r.t < FLIGHT * 0.3 && Math.floor(was / 5) !== Math.floor(r.t / 5)) this.onSound('burner');
    this.seat = { x: at.x, y: at.y, z: at.z, ry: at.ry, stand: at.stand };
  }
  private endRide(): void { if (this.ride) this.seat = null; this.ride = null; VillageView.ride = null; }
  bicycle(): void {
    if (this.dance) return;
    if (!this.me.player!.bike) { this.onSay('Order a bicycle by post, from your bag'); return; }
    if (this.here || this.race || this.ride || this.line) { this.onSay(this.here ? 'Not indoors!' : 'Not just now'); return; }
    this.riding = !this.riding; this.seat = null;
    this.onSound('bell'); this.onChange();
  }

  // ---- places ----

  private enter(b: Entity): void { this.dance = null; this.riding = false; this.race = null; this.onSound('door'); this.blink(() => { if (this.act({ act: 'enter', id: b.id })) { this.me.ry = b.ry + Math.PI; this.turned = true; } this.refit(); }); }
  private exit(): void {
    const b = this.here!;
    this.endJob();
    this.onSound('door');
    this.blink(() => { this.act({ act: 'leave' }); this.me.ry = b.ry; this.turned = true; this.refit(); });
  }
  /** Set when the world turned you round, so the camera or headset can follow. */
  turned = false;
  private sit(b: Entity, lx: number, lz: number, ry: number): void { const [x, z] = lotPoint(b, lx, lz); this.seat = { x, z, ry: b.ry + ry }; this.me.ry = b.ry + ry; this.turned = true; }
  private sleep(): void { this.blink(() => { if (this.act({ act: 'sleep' })) this.onSound('chime'); }); }

  // ---- talking and belongings ----

  open(p: Panel): void { this.panel = p; this.target = null; this.onChange(); }
  close(): void { const p = this.panel; this.panel = null; p?.onClose?.(); this.onChange(); }
  talk(c: Entity): void {
    const say = (a: PlayerAction): string => { const r = this.world.execute({ do: 'live', action: a }); return r.ok ? r.say ?? '' : r.why; };
    const favour = () => this.world.quests.favours.find((f) => f.from === c.id && !f.taken), due = () => this.world.quests.favours.find((f) => favourTo(f) === c.id && favourReady(this.world, f));
    const offer = () => {
      const f = favour()!;
      this.open({ title: `${c.name} needs a hand`, text: favourAsk(this.world, f), look: c.citizen!.look, choices: [
        { label: inPerson(f) ? 'Leave it to me' : 'I will see what I can do', run: () => { const r = this.world.execute({ do: 'quest', action: { act: 'accept', id: f.id } }); if (r.ok) { this.chosen = f.id; this.look = 0; this.onSound('chime'); show('Thank you! I knew I could count on you.'); } else show(r.why); } },
        { label: 'Not today', run: () => show('No matter. Maybe another time.') }] });
    };
    const show = (text: string) => {
      const held = this.world.entities.get(this.held), bond = c.citizen!.relations[this.me.id] ?? 0;
      this.open({
        title: `${c.name}, ${bond >= 0.5 ? 'friend' : bond > 0.12 ? 'getting to know you' : 'new face'}`, text, look: c.citizen!.look,
        choices: [...(due() ? [{ label: favourText(this.world, due()!).replace(/^Take/, 'Hand over:').replace(/ (back )?to .*$/, ''), hint: 'favour', run: () => { const f = due()!, r = this.world.execute({ do: 'quest', action: { act: 'finish', id: f.id } }); this.look = 0; show(r.ok ? r.say ?? '' : r.why); } }] : []),
          ...(favour() ? [{ label: 'Is there anything you need?', hint: 'favour', run: offer }] : []), ...TOPICS.map(([t, label]) => ({ label, run: () => show(say({ act: 'talk', id: c.id, topic: t })) })),
          ...(held ? [{ label: `Give the ${WARES[held.item!.type]!.name.toLowerCase()}`, run: () => { const s = say({ act: 'give', id: c.id, item: held.id }); this.held = null; this.onSound('chime'); show(s); } }] : []),
          { label: 'Goodbye', run: () => this.close() }],
        onClose: () => { if (this.world.entities.get(c.id)) this.world.execute({ do: 'live', action: { act: 'bye', id: c.id } }); },
      });
    };
    show(say({ act: 'talk', id: c.id, topic: 'hello' }));
  }
  bag(): void {
    if (this.panel) { this.close(); return; }
    const items = bagOf(this.world), pick = (i: Entity) => {
      const g = WARES[i.item!.type]!;
      this.open({ title: g.name, text: g.food ? 'Something to eat.' : 'Yours to keep, or to give away.', choices: [
        { label: 'Hold it', run: () => { this.held = i.id; this.close(); } },
        ...(g.food ? [{ label: 'Eat it', run: () => { if (this.act({ act: 'eat', item: i.id })) this.onSound('eat'); if (this.held === i.id) this.held = null; this.close(); } }] : []),
        { label: 'Back', run: () => { this.panel = null; this.bag(); } }] });
    };
    this.open({ title: 'Your bag', text: items.length ? `${items.length} of ${BAG} places used.` : 'Empty. The grocer sells food, flowers and books.', choices: [
      ...(this.me.player!.bike && !this.here ? [{ label: this.riding ? 'Get off the bicycle' : 'Ride your bicycle', run: () => { this.close(); this.bicycle(); } }] : []),
      ...(!this.here ? [{ label: 'Dig a garden bed', hint: 'near your home', run: () => this.dig() }] : []),
      ...(this.round ? [{ label: 'Hand back the parcels', run: () => { this.round = null; this.look = 0; this.close(); } }] : []),
      { label: 'Order by post', hint: 'furniture, bicycle', run: () => this.shop() },
      ...(this.held ? [{ label: 'Put away what I am holding', run: () => { this.held = null; this.close(); } }] : []),
      ...items.map((i) => ({ label: WARES[i.item!.type]!.name, hint: i.id === this.held ? 'in hand' : undefined, run: () => pick(i) })), { label: 'Close', run: () => this.close() }] });
  }

  /** Order things for your home from anywhere. */
  shop(papers = false, note?: string): void {
    const home = this.world.entities.get(this.me.player!.homeId)!.building!, p = this.me.player!, buy = (what: string) => { const r = this.world.execute({ do: 'live', action: { act: 'order', what } }); this.onSound(r.ok ? 'coin' : 'no'); this.shop(papers, r.ok ? r.say : r.why); };
    this.open({ title: `Order by post. You have ${money(p.money)}`, text: note ?? (papers ? `Fresh wallpaper for ${money(PAPER_COST)}.` : 'Everything is delivered to your home at once.'), choices: papers
      ? [...PAPERS.map((x) => ({ label: x.name, hint: home.paper === x.color ? 'on your walls' : money(PAPER_COST), run: () => buy(x.name) })), { label: 'Back', run: () => this.shop() }]
      : [...Object.entries(CATALOGUE).map(([id, x]) => { const own = id === 'bike' ? p.bike : home.extras?.includes(id); return { label: x.name, hint: own ? 'yours' : `${money(x.cents)}. ${x.about}`, run: () => buy(id) }; }), { label: 'Wallpaper', hint: money(PAPER_COST), run: () => this.shop(true) }, { label: 'Close', run: () => this.close() }] });
  }
  /** The goal list as a simple panel, for the headset board. */
  goals(list: Tracked[]): void {
    this.open({ title: 'What to do', text: 'Choose something to follow. The arrow shows the way.', choices: [...list.map((t) => ({ label: `${t.title}${t.need > 1 ? ` (${t.have}/${t.need})` : ''}`, run: () => { this.chosen = t.key; this.look = 0; this.close(); } })), { label: 'Close', run: () => this.close() }] });
  }

  // ---- working at the cafe ----

  private jobTargets(type: string, at: THREE.Vector3, add: (at: THREE.Vector3, reach: number, first: Action, second?: Action) => void): void {
    const j = this.job;
    if (type === 'register') {
      if (!j) add(at, 2.3, { label: 'Start a shift', run: () => this.startJob() });
      else if (j.order && (j.cup === 'coffee' || j.cup === 'tea' || j.pastry)) add(at, 2.3, { label: 'Serve the order', run: () => this.serve() }, { label: 'Hang up the apron', run: () => this.endJob() });
      else add(at, 2.3, { label: 'Hang up the apron', run: () => this.endJob() });
      return;
    }
    if (!j) return;
    if (type === 'cups') add(at, 2, j.cup === 'none' ? { label: 'Take a cup', run: () => { j.cup = 'empty'; this.onSound('click'); } } : { label: 'Tip it out', run: () => { j.cup = 'none'; this.onSound('pour'); } });
    const fill = (d: 'coffee' | 'tea') => ({ label: `Pour ${d}`, run: () => { if (j.cup === 'empty') { j.cup = d; this.onSound('pour'); } else { this.onSay(j.cup === 'none' ? 'Take a cup first' : 'The cup is already full'); this.onSound('no'); } } });
    if (type === 'machine') add(at, 2, fill('coffee'));
    if (type === 'urn') add(at, 2, fill('tea'));
    if (type === 'pastries') add(at, 2, { label: j.pastry ? 'Put the pastry back' : 'Take a pastry', run: () => { j.pastry = !j.pastry; this.onSound('pop'); } });
  }
  private startJob(): void {
    if (!isOpen(this.world, this.here!)) { this.onSay('The café is closing. Come back in the morning'); return; }
    this.job = { done: 0, order: null, next: 1.2, cup: 'none', pastry: false };
    this.onSay(`Apron on. Serve ${ORDERS} orders at the till`);
  }
  private nextOrder(): void {
    const j = this.job!, b = this.here!, till = fixturesOf(b.building!).find((f) => f.type === 'register')!, [x, z] = lotPoint(b, till.x, till.z + 1.15);
    const look = makeLook(new Rng(Math.floor(Math.random() * 1e9)), Math.floor(Math.random() * 6), 20 + Math.random() * 50);
    j.order = { drink: Math.random() < 0.6 ? 'coffee' : 'tea', pastry: Math.random() < 0.5, name: 'A visitor off the boat', since: this.world.time, who: { id: 'visitor', look, x, y: b.y + roomOf(b.building!).floor, z, ry: b.ry + Math.PI, pose: 0 } };
    this.onSound('chime');
    this.onChange();
  }
  get orderText(): string {
    const j = this.job;
    if (!j) return '';
    const o = j.order, tray = [j.cup === 'empty' ? 'an empty cup' : j.cup !== 'none' ? j.cup : '', j.pastry ? 'a pastry' : ''].filter(Boolean).join(' and ');
    return `${o ? `Order ${j.done + 1} of ${ORDERS}: ${o.drink}${o.pastry ? ' and a pastry' : ', nothing to eat'}` : j.done ? 'The next customer is coming' : 'Waiting for the first customer'}. ${tray ? `On your tray: ${tray}` : 'Your tray is empty'}.`;
  }
  private serve(): void {
    const j = this.job!, o = j.order!, right = j.cup === o.drink && j.pastry === o.pastry;
    // World time runs thirty times faster than yours at normal speed.
    this.act({ act: 'serve', right, seconds: (this.world.time - o.since) / 30 });
    this.onSound(right ? 'coin' : 'no');
    Object.assign(j, { order: null, cup: 'none', pastry: false, next: 1.6, done: j.done + 1 });
    if (j.done >= ORDERS) this.endJob();
  }
  endJob(): void {
    const j = this.job;
    if (!j) return;
    this.job = null;
    this.act({ act: 'finishShift', orders: j.done });
  }

  // ---- each frame ----

  update(dt: number): void {
    if (!this.active || !this.world.player) return;
    const { stage } = this, b = this.here;
    if (this.pending) {
      this.pending.t += dt;
      this.fade = Math.min(1, this.pending.t / 0.22);
      if (this.fade >= 1) { const { run } = this.pending; this.pending = null; run(); }
    } else this.fade = Math.max(0, this.fade - dt / 0.35);
    this.refit();
    this.interior?.refresh();
    if (this.line) this.fishing(dt);
    if (this.race) this.racing(dt);
    if (this.dance) this.dancing(dt);
    if (this.round) this.delivering(dt);
    this.band();
    this.passing(dt);
    if (this.ride) this.rideOn(dt);
    if (b || this.panel) this.riding &&= !b;
    if (!b && !this.ride && !this.pending) for (const e of this.world.entities.near(this.me.x, this.me.z, 1.3)) if (e.find) this.collect(e.id);
    if (b?.building!.open?.includes('gramophone') && (this.tune -= dt) <= 0) { this.tune = 15; this.onSound('gramophone'); }
    this.follow(dt);
    const dn = this.dance, far = dn && [Math.sin(this.me.ry) * 2.2, Math.cos(this.me.ry) * 2.2];
    stage.extras.show.dance = dn && { x: this.me.x + far![0]!, y: this.floor + 1.5, z: this.me.z + far![1]!, ry: this.me.ry, beats: dn.beats.filter((b) => !b.hit).map((b) => b.at - now()), flash: dn.flash, good: dn.good };
    const play = stage.delight.play, l = this.line;
    play.race = this.race && { rings: this.race.rings, next: this.race.next };
    play.line = l && { x: l.x, z: l.z, y0: this.floor, bite: l.stage === 'bite', reel: l.stage === 'reel' ? { fish: l.fish, mark: l.mark, size: PATCH, done: l.done } : null };
    play.bike = this.riding ? { x: this.me.x, y: this.floor, z: this.me.z, ry: this.me.ry } : null;
    if (this.job && !this.job.order && (this.job.next -= dt) <= 0) this.nextOrder();
    if (this.held && this.world.entities.get(this.held)?.item?.at.in !== this.me.id) this.held = null;
    stage.person = { x: this.seat?.x ?? this.me.x, y: this.floor, z: this.seat?.z ?? this.me.z, indoors: !!b };
    stage.folk.posed = this.people();
    const lamp = stage.lamp;
    lamp.intensity = b?.building!.lightsOn ? 9 : b?.building!.open?.includes('fireplace') && b.building!.extras?.includes('fireplace') ? 4.5 + Math.sin(performance.now() * 0.011) * 0.5 : 0;
    if (b) { lamp.position.set(0, roomOf(b.building!).top - 0.6, 0).applyAxisAngle(UP, b.ry).add(new THREE.Vector3(b.x, b.y, b.z)); }
    this.carry();
  }
  /** Keep the arrow and the goal line pointing at the right thing. */
  private follow(dt: number): void {
    if ((this.look -= dt) <= 0) { this.look = 0.4; this.tracked = current(this.world, this.chosen, true); this.spot = this.tracked ? place(this.world, this.tracked) : { at: null, near: null }; }
    if (this.round) {
      const s = this.round.stops[this.round.next]!;
      this.tracked = { key: 'round', kind: 'goal', title: `Parcel for ${s.name}`, how: 'Take it to the front door.', have: 0, need: 1 };
      this.spot = { at: s, near: null };
    }
    const at = this.spot.at, e = this.world.entities.get(at?.id), d = e?.citizen && !e.citizen.insideId ? this.stage.folk.position(e) : null, near = at && Math.hypot(at.x - this.me.x, at.z - this.me.z) < (e?.citizen ? 7 : 3);
    this.stage.delight.play.guide = at && !this.here && !near && !this.ride && !this.line ? { x: d?.x ?? at.x, y: d ? d.y + (e!.id && this.world.quests.favours.some((f) => f.from === e!.id || f.to === e!.id) ? 2.7 : 2.1) : this.world.standingHeight(at.x, at.z) + 2.9, z: d?.z ?? at.z } : null;
  }
  /** How to get there, in words, and which way to turn (radians, left is positive). */
  way(): { text: string; turn: number | null } {
    const { at, near } = this.spot, me = this.me, warm = (m: number) => `${Math.round(m)} m away. ${m < 8 ? 'Right by you!' : m < 20 ? 'Very warm' : m < 40 ? 'Warm' : m < 70 ? 'Cool' : 'Cold'}`;
    if (this.here) return { text: at && at.id !== this.here.id || near !== null ? 'Go outside first' : this.tracked?.how ?? '', turn: null };
    if (near !== null) return { text: warm(near), turn: null };
    if (!at) return { text: this.tracked?.how ?? '', turn: null };
    const d = Math.hypot(at.x - me.x, at.z - me.z), a = Math.atan2(at.x - me.x, at.z - me.z) - me.ry;
    return d < 5 ? { text: this.tracked?.how ?? '', turn: null } : { text: `${Math.round(d)} m`, turn: Math.atan2(Math.sin(a), Math.cos(a)) };
  }
  /** One line about what you are in the middle of. */
  get doing(): string {
    const r = this.race, l = this.line;
    if (r) return r.t < 0 ? `Ready… ${Math.ceil(-r.t)}` : `${r.t.toFixed(1)} s   Ring ${r.next} of ${r.rings.length}`;
    if (l) return l.stage === 'wait' ? 'Line in the water' : l.stage === 'bite' ? 'A bite! Strike now!' : 'Tap to keep the green patch on the fish';
    if (this.dance) return `${this.dance.hits} on the beat`;
    if (this.round) return `Parcel ${this.round.next + 1} of ${this.round.stops.length}. ${this.round.late ? 'No bonus now' : `${Math.ceil(this.round.limit - this.round.t)} s left`}`;
    return this.orderText;
  }
  /** What you are holding, drawn in front of you or on the controller. */
  private carry(): void {
    const j = this.job, i = this.world.entities.get(this.held), key = j ? `${j.cup}${j.pastry}` : i?.item?.type ?? '';
    if (key === this.inHand) return;
    this.inHand = key;
    for (const o of [...this.hand.children]) { this.hand.remove(o); (o as THREE.Mesh).geometry.dispose(); }
    const put = (g: THREE.BufferGeometry, x: number, color?: string) => { const m = new THREE.Mesh(g, color ? matter({ color }, true) : this.handMat); m.position.x = x; this.hand.add(m); return m; };
    if (j) {
      put(new THREE.CylinderGeometry(0.15, 0.14, 0.012, 28), 0, '#8a5f40');
      if (j.cup !== 'none') { put(new THREE.CylinderGeometry(0.036, 0.028, 0.075, 18), -0.05, '#fbf6ea').position.y = 0.045; if (j.cup !== 'empty') put(new THREE.CylinderGeometry(0.032, 0.032, 0.002, 18), -0.05, j.cup === 'coffee' ? '#4a2a18' : '#c98a3a').position.y = 0.083; }
      if (j.pastry) { const m = put(new THREE.TorusGeometry(0.035, 0.017, 8, 14, 4.4), 0.06, '#d9984a'); m.rotation.x = Math.PI / 2; m.position.y = 0.022; }
    } else if (i) put(wareShape(i.item!.type), 0);
  }
  /** Lines for the status display. */
  status(): { money: string; food: number; energy: number; place: string } {
    const p = this.me.player!, b = this.here;
    return { money: money(p.money), food: p.food, energy: p.energy, place: b?.name ?? `Near ${this.world.describe(this.me.x, this.me.z)}` };
  }
  /** Gentle reminders, at most one an hour. */
  private told = -1;
  advice(): string | null {
    const p = this.me.player!, h = Math.floor(this.world.time / HOUR), late = (this.world.time % DAY) / HOUR;
    if (h === this.told) return null;
    this.told = h;
    return p.food < 0.2 ? 'You are getting hungry' : p.energy < 0.2 ? 'You are worn out. Home to bed' : late >= 22 ? 'It is late. Your bed is at home' : null;
  }
}
