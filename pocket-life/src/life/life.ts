import * as THREE from 'three';
import { DAY, HOUR } from '../sim/clock';
import { fixturesOf, insideSpots, roomOf } from '../sim/fixtures';
import { makeLook } from '../sim/people';
import { BAG, WARES, bagOf, doorRefusal, isOpen, money, type PlayerAction, type Topic } from '../sim/player';
import { Rng } from '../sim/rng';
import { lotPoint } from '../sim/town';
import type { Entity, Look } from '../sim/types';
import { stride } from '../sim/walk';
import type { World } from '../sim/world';
import type { Posed } from '../view/folk';
import { InteriorView, ware as wareShape } from '../view/interior';
import type { Stage } from '../view/stage';

export interface Choice { label: string; hint?: string; run: () => void }
/** A conversation or list. The page and the headset board draw the same panel. */
export interface Panel { title: string; text: string; look?: Look; choices: Choice[]; onClose?: () => void }
interface Action { label: string; run: () => void }
export interface Target { at: THREE.Vector3; reach: number; first: Action; second?: Action }
interface Order { drink: 'coffee' | 'tea'; pastry: boolean; who: Posed; name: string; since: number }

export const ORDERS = 5;
const TOPICS: [Topic, string][] = [['day', 'How is your day?'], ['news', 'Anything happen lately?'], ['friends', 'Who are you close to?'], ['work', 'What do you do?']];
const UP = new THREE.Vector3(0, 1, 0);

/** Living on the island as yourself. Holds no world state: everything lasting goes through World.execute. */
export class Life {
  active = false;
  target: Target | null = null;
  panel: Panel | null = null;
  /** Item in your hand. */
  held: string | null = null;
  seat: { x: number; z: number; ry: number } | null = null;
  job: { done: number; order: Order | null; next: number; cup: 'none' | 'empty' | 'coffee' | 'tea'; pastry: boolean } | null = null;
  /** 0 clear, 1 black. Doors and sleep fade through this. */
  fade = 0;
  readonly hand = new THREE.Group();
  onSay: (text: string) => void = () => {};
  onSound: (name: 'door' | 'click' | 'coin' | 'pour' | 'eat' | 'pop' | 'chime' | 'step' | 'no') => void = () => {};
  onChange: () => void = () => {};
  private interior: InteriorView | null = null;
  private pending: { run: () => void; t: number } | null = null;
  private inHand = '';
  private steps = 0;
  private handMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  constructor(readonly stage: Stage) { stage.root.add(this.group); }
  private group = new THREE.Group();
  get world(): World { return this.stage.world; }
  get me(): Entity { return this.world.player!; }
  get here(): Entity | null { return this.world.entities.get(this.me.player!.insideId) ?? null; }
  /** Height your feet are at. */
  get floor(): number { const b = this.here; return b ? b.y + roomOf(b.building!).floor : Math.max(-0.55, this.world.standingHeight(this.me.x, this.me.z)); }
  get eye(): number { return this.seat ? 1.12 : this.me.player!.look.height * 0.935; }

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
    if (this.interior?.building === b) return;
    this.clearRoom();
    if (b) { this.interior = new InteriorView(this.world, b, this.stage.village.openings.get(b.id) ?? []); this.group.add(this.interior.group); }
  }
  /** Do something behind a short blink. */
  private blink(run: () => void): void { if (!this.pending) this.pending = { run, t: 0 }; }

  // ---- moving ----

  move(dx: number, dz: number): void {
    if (!this.active || this.pending || this.panel) return;
    const e = this.me, len = Math.hypot(dx, dz);
    if (len < 1e-5) return;
    if (this.seat) this.seat = null;
    const [x, z] = stride(this.world, e.x, e.z, dx, dz, this.here);
    this.steps += Math.hypot(x - e.x, z - e.z);
    if (this.steps > 0.78) { this.steps = 0; this.onSound('step'); }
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
      if (e.building) {
        const [x, z] = lotPoint(e, 0, e.building.d / 2 - 0.3), why = doorRefusal(w, e);
        add(V(x, e.y + 1.35, z), 3, { label: why ? `${e.name}. ${why}` : `Go into ${e.name}`, run: () => (why ? (this.onSay(why), this.onSound('no')) : this.enter(e)) });
      } else if (e.citizen && !e.citizen.insideId) { const d = this.stage.folk.position(e); add(V(d.x, d.y + 1.4, d.z), 3.2, { label: `Talk to ${first(e)}`, run: () => this.talk(e) }); }
      else if (e.animal) { const d = this.stage.herd.position(e), big = e.animal.species === 'cow' || e.animal.species === 'horse' || e.animal.species === 'deer'; add(V(d.x, Math.max(0, e.y) + (big ? 1.2 : 0.4), d.z), big ? 2.8 : 2.4, { label: `Stroke the ${e.animal.species}`, run: () => this.act({ act: 'pet', id: e.id }) }); }
      else if (e.prop?.type === 'bench') add(V(e.x, e.y + 0.6, e.z), 2.4, { label: 'Sit down', run: () => { this.seat = { x: e.x, z: e.z, ry: e.ry }; } });
    }
    return out;
  }
  /** Choose what the gaze or the hand is pointing at. */
  aim(origin: THREE.Vector3, dir: THREE.Vector3): void {
    this.target = null;
    if (this.panel || this.pending) return;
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
  }
  use(second = false): void {
    const a = second ? this.target?.second : this.target?.first;
    if (a && !this.pending) { a.run(); this.onChange(); }
  }

  // ---- places ----

  private enter(b: Entity): void { this.onSound('door'); this.blink(() => { if (this.act({ act: 'enter', id: b.id })) { this.me.ry = b.ry + Math.PI; this.turned = true; } this.refit(); }); }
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
    const show = (text: string) => {
      const held = this.world.entities.get(this.held), bond = c.citizen!.relations[this.me.id] ?? 0;
      this.open({
        title: `${c.name}, ${bond >= 0.5 ? 'friend' : bond > 0.12 ? 'getting to know you' : 'new face'}`, text, look: c.citizen!.look,
        choices: [...TOPICS.map(([t, label]) => ({ label, run: () => show(say({ act: 'talk', id: c.id, topic: t })) })),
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
      ...(this.held ? [{ label: 'Put away what I am holding', run: () => { this.held = null; this.close(); } }] : []),
      ...items.map((i) => ({ label: WARES[i.item!.type]!.name, hint: i.id === this.held ? 'in hand' : undefined, run: () => pick(i) })), { label: 'Close', run: () => this.close() }] });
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
    if (this.job && !this.job.order && (this.job.next -= dt) <= 0) this.nextOrder();
    if (this.held && this.world.entities.get(this.held)?.item?.at.in !== this.me.id) this.held = null;
    stage.person = { x: this.me.x, y: this.floor, z: this.me.z, indoors: !!b };
    stage.folk.posed = this.people();
    const lamp = stage.lamp;
    lamp.intensity = b?.building!.lightsOn ? 9 : 0;
    if (b) { lamp.position.set(0, roomOf(b.building!).top - 0.6, 0).applyAxisAngle(UP, b.ry).add(new THREE.Vector3(b.x, b.y, b.z)); }
    this.carry();
  }
  /** What you are holding, drawn in front of you or on the controller. */
  private carry(): void {
    const j = this.job, i = this.world.entities.get(this.held), key = j ? `${j.cup}${j.pastry}` : i?.item?.type ?? '';
    if (key === this.inHand) return;
    this.inHand = key;
    for (const o of [...this.hand.children]) { this.hand.remove(o); (o as THREE.Mesh).geometry.dispose(); }
    const put = (g: THREE.BufferGeometry, x: number, color?: string) => { const m = new THREE.Mesh(g, color ? new THREE.MeshLambertMaterial({ color }) : this.handMat); m.position.x = x; this.hand.add(m); return m; };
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
