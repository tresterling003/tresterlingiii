import * as THREE from 'three';
import { dailySeed } from './core/cases/generate614';
import { PuzzleEngine } from './core/engine';
import { Hints } from './core/hints';
import type { GameSave, SaveFile, Settings } from './core/save';
import { solve } from './core/solver';
import { clockMinutes, type Action, type CaseData } from './core/types';
import type { Audio3D, Sound } from './engine/audio';
import { Desktop } from './engine/desktop';
import { Interactions, Item, type Hand } from './engine/interact';
import type { Materials } from './engine/materials';
import { Nav } from './engine/nav';
import { Physics } from './engine/physics';
import { XRInput } from './engine/xr';
import { photograph } from './room614/docs';
import { L } from './room614/layout';
import { Props } from './room614/props';
import { texture } from './room614/textures';
import type { World } from './room614/world';
import type { Hud, Menu } from './ui/hud';

const START = { x: 1.0, z: 1.95, yaw: 0.66 };
type Phase = 'title' | 'play' | 'hall' | 'ending' | 'done';

/** Room 614: turns touches into puzzle actions, and puzzle results into things that happen in the room. */
export class Game {
  readonly engine: PuzzleEngine; readonly hints: Hints; readonly ix: Interactions; readonly props: Props; readonly desktop: Desktop; readonly xr: XRInput; readonly nav: Nav;
  readonly scene: THREE.Scene;
  phase: Phase = 'title'; paused = true; elapsed = 0;
  private pos = new THREE.Vector3(START.x, 0, START.z);
  private clock = 0; private clockHold = 0; private clockTouched = false;
  private code = ''; private wrong = 0; private lockout = 0; private msg = { t: 0, text: '' };
  private torchOn = false; private lens: THREE.MeshBasicMaterial;
  private ring: Sound | null = null; private ringing = false; private ringT = 0; private call: Sound | null = null; private callT = 0; private heard = false;
  private loaded = false; private tapeT = -1; private tapeCue = 0;
  private timers: { t: number; fn: () => void }[] = []; private hallT = 0; private fadeTo = 0; private fadeNow = 1; private saveT = 0;
  private tvOn = false; private tapOn = false; private tapSound: Sound | null = null; 
  private lamps: Record<string, boolean> = { bed: true, room: true, bath: true };
  private blackout: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private dev = false; private footT = 40;

  static async create(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, world: World, mats: Materials, hud: Hud, audio: Audio3D, save: SaveFile, data: CaseData) {
    return new Game(r, cam, world, mats, hud, audio, save, data, await Physics.create(world.stage.solids));
  }
  private constructor(readonly r: THREE.WebGLRenderer, readonly cam: THREE.PerspectiveCamera, readonly world: World, mats: Materials, readonly hud: Hud, readonly audio: Audio3D, readonly save: SaveFile, readonly data: CaseData, physics: Physics) {
    this.scene = world.scene; this.settings = save.loadSettings();
    this.engine = new PuzzleEngine(data); this.hints = new Hints(this.engine);
    this.ix = new Interactions(this.scene, physics, new THREE.Box3(new THREE.Vector3(-3.05, -0.1, -2.6), new THREE.Vector3(L.hall.x1, 2.9, 7.95)), new THREE.Vector3(-1.5, 0.95, 0.3));
    this.props = new Props(world, this.ix, physics, data);
    this.nav = new Nav(world.stage.walk);
    const exit = this.ix.movers.get('exit')!;
    this.nav.extra.push(() => (Math.abs(exit.value) < 0.9 ? { x0: L.exit.x0 - 0.05, x1: L.exit.x1 + 0.05, z0: 5.7, z1: 5.86, wall: true } : null));
    this.desktop = new Desktop(cam, this.pos, this.nav, this.ix, r.domElement);
    this.xr = new XRInput(r, this.scene, cam, this.nav, this.ix, mats.wire(new THREE.MeshStandardMaterial({ color: '#8d8371', roughness: 0.85 }), 'probe'));
    this.ix.hands = () => [this.desktop.hand, ...this.xr.hands];
    this.lens = (this.ix.items.get('uv')!.obj.userData.lens as THREE.Mesh).material as THREE.MeshBasicMaterial;
    this.blackout = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: '#000', side: THREE.BackSide, transparent: true, opacity: 1, depthTest: false })); this.blackout.renderOrder = 998; cam.add(this.blackout); this.scene.add(cam);
    this.wire(); this.applySettings();
    this.engine.on((a, silent) => this.react(a, silent));
    this.props.gate(c => (c === 'drawer' ? this.ix.movers.get('hidden')!.value > 0.1 : Math.abs(this.ix.movers.get(c)!.value) > 0.5));
  }
  settings: Settings;
  get inXR() { return this.r.xr.isPresenting; }
  private after(t: number, fn: () => void) { this.timers.push({ t, fn }); }
  private at(id: string) { const t = this.ix.movers.get(id) ?? this.ix.items.get(id); return (t as { obj: THREE.Object3D }).obj.getWorldPosition(new THREE.Vector3()); }

  // ---------- wiring touches to meaning ----------
  private wire() {
    const { ix, props: p, engine: e, audio: a, hud } = this, on = p.on;
    const M = (id: string) => ix.movers.get(id)!;
    for (const [id, m] of ix.movers) {
      let acc = 0; const drawerish = m.kind === 'slide';
      m.onMove = (_v, d) => { acc += d; if (acc > (drawerish ? 0.09 : 0.5)) { acc = 0; a.play(drawerish ? 'slide' : 'creak', this.at(id), { gain: drawerish ? 0.3 : 0.22, rate: 0.85 + Math.random() * 0.3 }); } };
      m.onLimit = open => { a.play(open && !drawerish ? 'click' : 'thud', this.at(id), { gain: open ? 0.25 : 0.45, rate: drawerish ? 1.5 : 1 }); };
    }
    M('exit').locked = () => !e.has('open:exit'); M('exit').onLocked = () => { a.play('rattle', [2.0, 1, 5.6]); hud.say(e.has('tape:done') ? 'Locked. The card reader is lit now.' : 'Locked. The card reader beside it is dead.'); };
    M('hidden').enabled = () => e.has('open:drawer');
    M('suitcase').locked = () => !e.has('open:suitcase'); M('suitcase').onLocked = () => { a.play('rattle', this.at('suitcase'), { rate: 1.5, gain: 0.6 }); hud.say('Locked. It wants a small key.'); };
    M('safe').locked = () => !e.has('open:safe'); M('safe').onLocked = () => { a.play('clack', this.at('safe')); hud.say('Locked. Four digits.'); };
    for (const s of this.data.order) { const m = p.paintings[s], prev = m.onMove; m.onMove = (v, d) => { prev(v, d); if (Math.abs(v) > 0.7) e.perform('painting.' + s); }; }
    for (const [s, m] of Object.entries(p.paintings)) m.label = () => `Painting of ${/^[aeiou]/.test(s) ? 'an' : 'a'} ${s}`;

    for (const [id, i] of ix.items) {
      i.onGrab = first => {
        a.play(['note', 'reservation', 'booklet', 'receipt0', 'receipt1', 'photo', 'photo2', 'message'].includes(id) ? 'paper' : id === 'key' ? 'metal' : 'click', i.obj.getWorldPosition(new THREE.Vector3()), { gain: 0.35 });
        if (first && this.data.actions.some(x => x.id === 'take.' + id)) e.perform('take.' + id);
        if (id === 'reservation') { e.perform('reservation.read'); }
        if (id === 'note' && first) hud.say(i.o.text!, 'Note');
        if (id === 'message' && first) hud.say(i.o.text!, 'Message');
        if (id === 'photo2' && first) hud.say('A photograph of the frame on the wall. The torn picture used to be in it.');
        if (id === 'photo' && first) hud.say('A torn-out photograph. The face is scratched away.');
        if (id === 'uv' && first) { this.torchOn = true; hud.say(this.inXR ? 'Ultraviolet. Hold with grip, press trigger to switch it.' : 'Ultraviolet. Click or press F to switch it.'); }
      };
    }
    const hs = p.items.handset; hs.onGrab = () => this.liftPhone(); hs.onRelease = () => { this.call?.stop(); this.call = null; this.callT = 0; a.play('clack', this.phonePos(), { gain: 0.5 }); };
    ix.onLand = (i, sp) => a.play('clack', i.obj.position, { gain: Math.min(0.6, sp * 0.12), rate: 0.7 + Math.random() * 0.5 });
    ix.onLost = i => { hud.say(`${i.o.name}: back on the bed.`); };
    ix.onInventory = () => { hud.bag(ix.slots.map(s => s?.o.name ?? null)); };

    on.use = (id, h) => {
      if (id === 'uv') { this.torchOn = !this.torchOn; a.play('click', h.pos, { gain: 0.5 }); }
      else if (id === 'remote') on.tv();
      else if (id === 'handset') return;
      else { const t = ix.items.get(id)!.o.text; if (t) hud.say(t); }
    };
    on.hour = () => { this.setClock((this.clock + 60) % 1440); }; on.minute = () => { this.setClock(Math.floor(this.clock / 60) * 60 + (this.clock % 60 + 5) % 60); };
    on.lamp = () => this.lamp('bed'); on.room = () => this.lamp('room'); on.bath = () => this.lamp('bath');
    on.key = k => this.keypad(k);
    on.tv = () => { this.tvOn = !this.tvOn; a.play('click', [2.9, 1.3, 0.8]); if (this.tvOn) { a.play('static', [2.9, 1.3, 0.8], { gain: 0.1 }); hud.say('Welcome back. Room 614. Night 1 of 1. We hope you enjoy your next stay.', 'Television'); } };
    on.tap = () => { this.tapOn = !this.tapOn; p.water.visible = this.tapOn; a.play('click', p.water.position, { gain: 0.3 }); if (this.tapOn) this.tapSound = a.play('water', p.water.position, { loop: true, gain: 0.35 }); else this.tapSound?.stop(); };
    on.flush = () => { a.play('water', [0.1, 0.5, 3], { gain: 0.6, rate: 0.7 }); };
    on.peep = () => { hud.say('An empty hallway. The door opposite is 614. So is the one next to it.'); a.play('step', [3.5, 0.5, 7], { gain: 0.4, muffle: 500, delay: 1.2 }); a.play('step', [4.3, 0.5, 7], { gain: 0.35, muffle: 500, delay: 1.9 }); };
    on.play = () => this.playTape();
    on.place = (where, i, h) => {
      if (where === 'suitcaseLock') { if (e.perform('suitcase.unlock')) ix.consume(i); }
      else if (where === 'frame') { if (e.perform('photo.place')) ix.consume(i); }
      else if (where === 'deck') { if (!e.has('open:niche')) return; ix.consume(i); this.loaded = true; p.tapeInside.visible = true; a.play('latch', this.deckPos(), { gain: 0.8 }); hud.say('The tape is in. Press PLAY.'); this.autosave(); }
      else if (where === 'reader') { if (e.perform('exit.unlock')) h.pulse(1, 120); else if (!e.has('open:exit')) { a.play('clack', [1.55, 1.1, 5.6], { gain: 0.3 }); hud.say('Nothing. The reader has no power.'); } }
    };
    ix.sockets.get('deck')!.enabled = () => e.has('open:niche') && !this.loaded; ix.buttons.get('play')!.enabled = () => e.has('open:niche');
    ix.sockets.get('frame')!.enabled = () => !e.has('open:niche'); ix.sockets.get('suitcaseLock')!.enabled = () => !e.has('open:suitcase');
    for (const k of '1234567890CE') ix.buttons.get('safe' + k)!.enabled = () => !M('safe').open;

    this.desktop.onKey = c => this.key(c); this.desktop.onStep = this.xr.onStep = () => a.play('step', this.feet(), { gain: this.pos.z > 2.7 && this.pos.x < 1.35 ? 0.35 : 0.2, rate: 0.9 + Math.random() * 0.25 });
    this.desktop.onUnlock = () => { if (this.phase !== 'done' && !this.inXR) this.pause(true); };
    this.xr.onMenu = () => (this.paused ? this.pause(false) : this.pause(true)); this.xr.onTray = () => this.xr.openTray(!ix.tray.visible); this.xr.onHint = () => this.hint(); this.xr.panel = h => hud.point(h); hud.onClick = () => a.play('tick', null, { gain: 0.25 });
    this.world.rain.onThunder = (delay, power) => a.play('thunder', [-2, 3, -9], { gain: power * (this.settings.reduceSudden ? 0.35 : 0.9), delay, rate: 0.8 + Math.random() * 0.3, muffle: 900 });
  }
  private phonePos() { return new THREE.Vector3(L.stand.x + 0.06, L.stand.h + 0.08, L.stand.zPhone); }
  private deckPos() { return new THREE.Vector3(L.niche.x, L.niche.y0 + 0.08, 2.55); }
  private feet() { const c = this.cam.getWorldPosition(new THREE.Vector3()); c.y = 0.05; return c; }

  private key(c: string) {
    const h = this.desktop.hand, ix = this.ix;
    if (c === 'Backquote' && (import.meta.env.DEV || new URLSearchParams(location.search).has('dev'))) { this.dev = !this.dev; if (!this.dev) this.hud.dev(''); return; }
    if (c === 'Escape' || c === 'KeyP') { if (this.phase !== 'done') this.pause(!this.paused); return; }
    if (this.paused) return;
    if (c === 'KeyG' || c === 'KeyX') { if (h.held) ix.release(h, 1.5); }
    if (c === 'KeyQ' && h.held && !ix.stash(h.held)) this.hud.say(h.held.o.tethered ? 'The cord will not reach.' : 'Your pockets are full.');
    if (c === 'KeyH') this.hint();
    const n = /^Digit([1-8])$/.exec(c); if (n) { const i = ix.slots[Number(n[1]) - 1]; if (i) { const old = h.held; if (old) { h.held = null; old.onRelease(); if (old.o.tethered) old.goHome(); } ix.grab(h, i); if (old && !old.o.tethered) ix.stash(old, Number(n[1]) - 1); } }
  }
  hint() {
    if (this.phase === 'ending' || this.phase === 'done') return;
    if (!this.settings.hints) { this.hud.say('Hints are off. You can turn them on in the menu.'); return; }
    if (this.phase === 'hall') { this.hud.say('The telephone behind you is ringing. The hallway goes on without it.', 'Front desk'); return; }
    const n = this.hints.next(); if (n) { this.hud.say(n.text, `Front desk, hint ${n.level} of 3`); this.audio.play('beep', null, { gain: 0.2, rate: 0.7 }); }
  }

  // ---------- telephone ----------
  private liftPhone() {
    const a = this.audio, e = this.engine; this.ringing = false; this.ring?.stop(); this.ring = null; a.play('click', this.phonePos(), { gain: 0.6 });
    if (this.phase === 'hall') { this.finish('answered'); return; }
    if (!this.heard) {
      this.call = a.play('call', this.phonePos(), { voice: true, gain: 1.5 });
      this.after(0.9, () => { if (this.props.items.handset.state === 'held') { this.hud.say('Check the reservation.', 'Recorded voice', 2.9); this.hud.say('They gave you the wrong night.', 'Recorded voice', 3.4, true); } });
      this.callT = 5.6; e.perform('phone.answer');
    } else if (this.settings.hints) this.after(1.1, () => { if (this.props.items.handset.state === 'held') this.hint(); });
    else this.hud.say('No dial tone. Somebody is breathing.');
  }

  // ---------- clock ----------
  private setClock(m: number) { this.clock = m; this.clockTouched = true; this.clockHold = 0; this.audio.play('tick', this.at('standClock'), { gain: 0.5 }); this.drawClock(); }
  private drawClock() { const h = Math.floor(this.clock / 60), pm = h >= 12, on = this.clockTouched || (this.elapsed * 1.2) % 1 < 0.6; this.props.clockFace.draw(on ? `${h % 12 || 12}:${String(this.clock % 60).padStart(2, '0')}` : '', '#ff5a3c', on && pm); }

  // ---------- safe ----------
  private keypad(k: string) {
    const a = this.audio, p = this.at('safe');
    if (this.lockout > 0) { a.play('bad', p, { gain: 0.4 }); return; }
    a.play('beep', p, { gain: 0.4 }); this.msg.t = 0;
    if (k === 'C') this.code = '';
    else if (k === 'E') {
      if (this.code === this.data.code) { this.code = ''; this.msg = { t: 3, text: 'OPEn' }; this.engine.perform('safe.open'); }
      else if (this.code) { this.code = ''; this.msg = { t: 1.2, text: 'Err' }; a.play('bad', p, { gain: 0.5 }); if (++this.wrong % 3 === 0) { this.lockout = 8; this.hud.say('Three wrong codes. The keypad has locked itself for a moment.'); } }
    } else if (this.code.length < 4) this.code += k;
  }

  // ---------- tape ----------
  private playTape() {
    const a = this.audio; if (!this.loaded) { a.play('click', this.deckPos()); this.hud.say('There is no tape in it.'); return; }
    if (this.tapeT >= 0) return;
    a.play('latch', this.deckPos(), { gain: 0.8 }); a.play('tape', this.deckPos(), { voice: true, gain: 1.5, delay: 0.3 }); this.tapeT = 0; this.tapeCue = 0;
  }
  private static readonly TAPE: [number, string][] = [[1.4, 'If you are hearing this, it worked. Or it did not, and you are me again.'], [5.9, 'I stayed in this room. I got out. And then I woke up in it.'], [10.0, 'The clock. The mirror. The paintings. I left them for you, because I know how you think.'], [16.0, 'The door will take your card now. Go. And listen to me.'], [20.6, 'Whatever you do, do not trust the number on the next door.']];

  // ---------- what each puzzle result does ----------
  private react(a: Action, silent: boolean) {
    const M = (id: string) => this.ix.movers.get(id)!, au = this.audio, open = (id: string, v: number) => { if (silent) M(id).set(v, true); else M(id).goal = v; };
    switch (a.id) {
      case 'phone.answer': if (silent) this.heard = true; break;
      case 'clock.set': open('hidden', M('hidden').max); if (!silent) { au.play('bolt', this.at('hidden')); this.hud.say('Something unlatches inside the bedside table.'); } break;
      case 'suitcase.unlock': open('suitcase', M('suitcase').max); if (!silent) { au.play('latch', this.at('suitcase')); au.play('latch', this.at('suitcase'), { delay: 0.2, rate: 1.2 }); } break;
      case 'mirror.reveal': if (silent) this.props.uv.seen.forEach(s => { s.value = 1; }); else { au.play('drone', null, { gain: 0.5 }); this.hud.say(`On the glass, left to right: ${this.data.order.join(', ')}.`); } break;
      case 'safe.open': open('safe', M('safe').max); if (!silent) { au.play('good', this.at('safe')); au.play('bolt', this.at('safe'), { delay: 0.3 }); } break;
      case 'photo.place': this.props.photoInFrame.visible = true; open('niche', M('niche').max); if (!silent) { au.play('click', [L.frame.x, L.frame.y, 2.4]); au.play('slide', this.deckPos(), { delay: 0.4, rate: 0.6, gain: 0.8 }); this.hud.say('The wall below the frame slides open.'); this.world.flickerLights(0, 0.7); } break;
      case 'tape.play': this.props.reader.set('ready'); if (!silent) { au.play('good', [1.55, 1.1, 5.6], { gain: 0.9 }); this.world.flickerLights(9, 1.1); this.after(0.6, () => this.hud.say('By the entrance, something switches on.')); } break;
      case 'exit.unlock': this.props.reader.set('ok'); if (!silent) { au.play('good', [1.55, 1.1, 5.6]); au.play('bolt', [2.0, 1, 5.7], { delay: 0.35 }); } break;
      case 'exit.leave': if (!silent) this.enterHall(); break;
      default: if (a.id.startsWith('painting.') && !silent) { const s = a.id.slice(9) as keyof typeof this.data.numbers; this.hud.say(`Behind the painting, in dark red: ${this.data.numbers[s]}.`); }
    }
    if (!silent) this.autosave();
  }
  private enterHall() { this.phase = 'hall'; this.hallT = 0; this.audio.play('drone', null, { gain: 0.6 }); }
  private finish(ending: 'answered' | 'walked') {
    if (this.phase === 'ending' || this.phase === 'done') return; this.phase = 'ending'; this.ringing = ending === 'walked';
    const end = (t: number) => { this.after(t, () => { this.fadeTo = 1; }); this.after(t + 2.2, () => this.complete(ending)); };
    if (ending === 'answered') {
      this.call = this.audio.play('desk', this.phonePos(), { voice: true, gain: 1.6 }); const c = (t: number, s: string) => this.after(t, () => this.hud.say(s, 'Front desk', 2.4)); c(0.9, 'Front desk.'); c(2.9, 'Welcome back.'); c(5.4, 'Your room is ready.'); c(8.4, 'Room six fourteen.'); this.after(8.4, () => { this.world.target.room = [0, 0, 0, 1]; }); end(10.4);
    } else { this.hud.say('Every door is the same door.'); this.after(1.6, () => { this.fadeTo = 1; }); this.after(4, () => this.hud.say('You wake. Thunder. The telephone is ringing.')); this.after(7.5, () => { this.ringing = false; this.ring?.stop(); this.complete(ending); }); }
  }
  private complete(ending: string) {
    this.phase = 'done'; this.ringing = false; this.ring?.stop(); this.ring = null; const n = this.save.addRecord({ when: new Date().toISOString(), seconds: Math.round(this.elapsed), hints: this.hints.used, ending, seed: this.data.seed }).records.length;
    this.save.clearGame(); this.paused = true; this.desktop.enabled = false; this.hud.play(false); this.hud.clearCaptions(); document.exitPointerLock?.(); this.fadeTo = 0.8;
    const t = Math.round(this.elapsed);
    this.hud.open({ title: 'CASE 614', sub: 'Status: escaped. Again.', lines: [`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} · Hints ${this.hints.used} · Escapes ${n}`, ending === 'answered' ? 'You answered. They knew your name before you said it.' : 'You did not answer. It rang all the way down the hall.', 'There is another way this ends. The file stays open.'],
      rows: [{ label: 'Stay another night (new variation)', primary: true, act: () => this.go(newSeed()) }, { label: 'Return to the original case', act: () => this.go(null) }] });
  }
  go(seed: string | null) { this.save.clearGame(); const u = new URL(location.href); u.searchParams.delete('seed'); if (seed) u.searchParams.set('seed', seed); location.href = u.toString(); }

  // ---------- lights ----------
  private lamp(k: string) { this.lamps[k] = !this.lamps[k]; this.audio.play('click', null, { gain: 0.25 }); this.applyLamps(); this.autosave(); }
  private applyLamps() { this.world.target.room = [this.lamps.bed ? 1 : 0, this.lamps.room ? 1 : 0, this.lamps.bath ? 1 : 0, 1]; }

  // ---------- menus, settings ----------
  titleMenu() {
    const g = this.save.loadGame(), same = g && g.seed === this.data.seed, n = this.save.loadProfile().records.length;
    const m: Menu = { title: 'THE BLACK BOX', sub: this.data.seed ? `Room 614, variation ${this.data.seed}` : 'Room 614', lines: ['You have already escaped this room once.' + (n ? ` The register says ${n + 1}.` : '')], rows: [] };
    if (same) m.rows.push({ label: 'Continue', primary: true, act: () => void this.begin(g) });
    else if (g) m.rows.push({ label: `Continue ${g.seed ? 'variation ' + g.seed : 'the original case'}`, act: () => { const u = new URL(location.href); u.searchParams.delete('seed'); if (g.seed) u.searchParams.set('seed', g.seed); location.href = u.toString(); } });
    m.rows.push({ label: same ? 'Start over' : 'Wake up', primary: !same, act: () => void this.begin(null) });
    if (this.xrReady) m.rows.push({ label: 'Enter VR', primary: true, act: () => void this.enterVR(same ? g : null) });
    m.rows.push({ label: 'New variation', act: () => this.leave(newSeed()) }, { label: 'Daily mystery', act: () => this.leave(dailySeed()) });
    if (this.data.seed) m.rows.push({ label: 'The original case', act: () => this.leave(null) });
    m.rows.push({ label: 'Settings', act: () => this.settingsMenu(() => this.titleMenu()) }, { label: 'Controls', act: () => this.controlsMenu(() => this.titleMenu()) });
    this.hud.open(m);
  }
  /** Changes case without deleting a run in progress; starting a new run is what replaces it. */
  private leave(seed: string | null) { const u = new URL(location.href); u.searchParams.delete('seed'); if (seed) u.searchParams.set('seed', seed); location.href = u.toString(); }
  xrReady = false;
  private controlsMenu(back: () => void) {
    this.hud.open({ title: 'CONTROLS', lines: ['Mouse and keyboard: WASD walk, Shift hurry, C crouch, mouse look. Left click or E: take, press, open; hold and drag doors and drawers.', 'Holding something: left click or F uses it, hold right click to look closer and turn it, Q pockets it, 1 to 8 takes it out, G drops it. H asks for a hint.', 'VR controllers: grip takes and pulls, trigger presses and uses. Turn with the right stick; push a stick forward to teleport. A: hint. B: menu. X or Y: belt.', 'Hands: pinch to take, pull or press. Pinch while pointing at the floor to teleport.'], rows: [{ label: 'Back', primary: true, act: back }] });
  }
  private settingsMenu(back: () => void) {
    const s = this.settings, b = (label: string, k: keyof Settings) => ({ label, value: () => (s[k] ? 'On' : 'Off'), act: () => { (s[k] as boolean) = !s[k]; this.applySettings(); } }), cyc = (label: string, k: 'volume' | 'textSize' | 'sensitivity' | 'brightness', v: number[]) => ({ label, value: () => Math.round(s[k] * 100) + '%', act: () => { s[k] = v[(v.findIndex(x => Math.abs(x - s[k]) < 0.01) + 1) % v.length]; this.applySettings(); } });
    this.hud.open({ title: 'SETTINGS', rows: [cyc('Volume', 'volume', [0, 0.2, 0.4, 0.6, 0.8, 1]), b('Captions', 'captions'), cyc('Brightness', 'brightness', [1, 1.25, 1.5, 0.8]), cyc('Text size', 'textSize', [1, 1.25, 1.5, 0.85]), cyc('Mouse speed', 'sensitivity', [0.5, 0.75, 1, 1.5, 2]), b('Hints', 'hints'), b('Reduce flashing', 'reduceFlash'), b('Soften sudden sounds', 'reduceSudden'), b('Left-handed (VR)', 'leftHanded'), b('Seated height (VR)', 'seated'), b('Smooth walking (VR)', 'smoothMove'), b('Snap turning (VR)', 'snapTurn'), b('Comfort vignette (VR)', 'vignette'), { label: 'Back', primary: true, act: () => { this.save.saveSettings(s); back(); } }] });
  }
  private applySettings() {
    const s = this.settings, x = this.xr; this.audio.setVolume(s.volume); this.r.toneMappingExposure = 1.15 * s.brightness; this.audio.gentle = s.reduceSudden; this.hud.textSize = s.textSize; this.hud.captions = s.captions; document.body.classList.toggle('nocap', !s.captions); this.world.rain.reduceFlash = s.reduceFlash; this.desktop.sensitivity = s.sensitivity;
    x.leftHanded = s.leftHanded; x.seated = s.seated; x.smooth = s.smoothMove; x.snap = s.snapTurn; x.vignette = s.vignette; this.save.saveSettings(s);
  }
  pause(on: boolean) {
    if (this.phase === 'title' || this.phase === 'done') return;
    this.paused = on; this.desktop.enabled = !on && !this.inXR; this.audio.suspend(on); this.hud.play(!on && !this.inXR);
    if (!on) { this.hud.close(); if (!this.inXR) this.desktop.lock(); return; }
    this.autosave(); document.exitPointerLock?.(); const again = () => this.pause(true);
    this.hud.open({ title: 'PAUSED', sub: 'Your progress is saved.', rows: [{ label: 'Resume', primary: true, act: () => this.pause(false) }, { label: 'Settings', act: () => this.settingsMenu(again) }, { label: 'Controls', act: () => this.controlsMenu(again) }, ...(this.xrReady && !this.inXR ? [{ label: 'Enter VR', act: () => void this.enterVR(null, true) }] : []), ...(this.inXR ? [{ label: 'Leave VR', act: () => void this.r.xr.getSession()?.end() }] : []), { label: 'Quit to title', act: () => { this.autosave(); location.reload(); } }] });
  }

  // ---------- start, save, restore ----------
  async begin(from: GameSave | null, xr = false) {
    this.hud.close(); await this.audio.start(import.meta.env.BASE_URL); this.audio.setVolume(this.settings.volume);
    if (!from) this.save.clearGame(); else this.restore(from);
    this.phase = this.engine.has('escaped') ? 'hall' : 'play'; this.paused = false; this.fadeNow = 1; this.fadeTo = 0; this.hud.fade(1);
    this.desktop.enabled = !xr; this.hud.play(!xr); if (!xr) { this.desktop.lock(); if (!from) { this.desktop.yaw = START.yaw; this.desktop.pitch = -0.1; } }
    this.audio.play('rain', [0, 1.6, -2.7], { loop: true, gain: 0.55 }); this.audio.play('air', [2.2, 2.6, 2.4], { loop: true, gain: 0.16 });
    if (!this.heard && this.phase === 'play') this.after(2.2, () => { if (!this.heard) this.ringing = true; });
    if (!from) this.after(4.5, () => { if (!this.engine.has('know:reservation')) this.hud.say(xr ? 'Grip or pinch to take things. The telephone is ringing.' : 'Look around with the mouse. Click to take, press or open. The telephone is ringing.'); });
  }
  async enterVR(from: GameSave | null, running = false) {
    const xr = navigator.xr!; let s: XRSession;
    try { s = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] }); } catch (e) { this.hud.say('The headset did not start: ' + (e as Error).message); return; }
    this.scene.remove(this.cam); this.xr.rig.add(this.cam);
    s.addEventListener('end', () => { this.xr.rig.remove(this.cam); this.scene.add(this.cam); this.xr.openTray(false); this.hud.inXR = false; for (const h of this.xr.hands) { h.active = false; if (h.held) this.ix.release(h); } if (this.phase === 'play' || this.phase === 'hall') this.pause(true); });
    await this.r.xr.setSession(s); this.r.xr.setFoveation(1); this.hud.inXR = true;
    const rates = (s as unknown as { supportedFrameRates?: Float32Array }).supportedFrameRates; if (rates?.length) void (s as unknown as { updateTargetFrameRate(n: number): Promise<void> }).updateTargetFrameRate([...rates].includes(90) ? 90 : 72).catch(() => {});
    if (running) { if (this.desktop.hand.held) this.ix.release(this.desktop.hand); this.pause(false); this.hud.play(false); } else await this.begin(from, true);
    this.placeXR = 3;
  }
  private placeXR = 0;

  snapshot(): GameSave {
    const items: GameSave['items'] = {};
    for (const [id, i] of this.ix.items) if (i.touched && !i.o.tethered) { const s = i.state === 'held' ? 'world' : i.state; items[id] = s === 'world' ? { at: s, p: i.obj.getWorldPosition(new THREE.Vector3()).toArray().map(r3), q: i.obj.getWorldQuaternion(new THREE.Quaternion()).toArray().map(r3) } : s === 'inventory' ? { at: s, slot: i.slot } : { at: s }; }
    return { version: 1, seed: this.data.seed, done: [...this.engine.done], items, clock: this.clockTouched ? this.clock : -1, lamps: { ...this.lamps }, elapsed: r3(this.elapsed), hintsUsed: this.hints.used, player: [r3(this.pos.x), r3(this.pos.z), r3(this.desktop.yaw)] };
  }
  autosave() { if (this.phase === 'play' || this.phase === 'hall') this.save.saveGame(this.snapshot()); }
  restore(g: GameSave) {
    this.engine.restore(g.done); this.elapsed = g.elapsed || 0; this.hints.used = g.hintsUsed || 0; if (g.clock >= 0) { this.clock = g.clock; this.clockTouched = true; }
    Object.assign(this.lamps, g.lamps); this.applyLamps();
    if (Array.isArray(g.player) && g.player.length === 3 && this.nav.free(g.player[0], g.player[1], 0.05)) { this.pos.set(g.player[0], 0, g.player[1]); this.desktop.yaw = g.player[2]; }
    for (const [id, s] of Object.entries(g.items)) {
      const i = this.ix.items.get(id); if (!i) continue; i.touched = true;
      if (s.at === 'inventory') this.ix.stash(i, s.slot); else if (s.at === 'used') { this.ix.consume(i); if (id === 'cassette') { this.loaded = true; this.props.tapeInside.visible = true; } }
      else if (s.at === 'world' && s.p && s.q) { this.scene.attach(i.obj); i.obj.position.fromArray(s.p); i.obj.quaternion.fromArray(s.q); this.ix.toWorld(i); }
    }
  }

  /** Photographs in the case are real pictures of these rooms, taken before play begins. */
  takePhotographs() {
    const c = new THREE.PerspectiveCamera(50, this.r.domElement.width / this.r.domElement.height, 0.05, 30), w = this.world, p = this.props;
    const put = (id: 'photo' | 'photo2', cv: HTMLCanvasElement) => { const m = p.items[id].obj.children[0] as THREE.Mesh, t = texture(cv); (m.material as THREE.MeshStandardMaterial).map = t; return t; };
    this.blackout.visible = false;
    const shoot = (eye: number[], at: number[], fov: number) => { c.fov = fov; c.updateProjectionMatrix(); c.position.fromArray(eye); c.lookAt(at[0], at[1], at[2]); w.hallOpen = eye[2] > 5; w.update(0, c.position); this.r.render(this.scene, c); return this.r.domElement; };
    const a = put('photo', photograph(shoot([2.05, 1.5, 7.75], [2.2, 1.18, 5.8], 62), 1, true));
    p.photoInFrame.visible = true; const pm = p.photoInFrame.material as THREE.MeshStandardMaterial; pm.map = a; const boost = w.target.room.slice(); w.target.room = [1.6, 2.4, 1, 1]; w.update(0, c.position);
    put('photo2', photograph(shoot([0.62, 1.56, 1.55], [L.frame.x, 1.56, 2.5], 42), 1)); p.photoInFrame.visible = false; w.target.room = boost; w.hallOpen = false; this.blackout.visible = true;
  }

  // ---------- frame ----------
  update(dt: number) {
    const p = this.props, e = this.engine, au = this.audio;
    if (this.placeXR > 0 && --this.placeXR === 0) this.xr.placeAt(this.pos.x, this.pos.z, this.desktop.yaw);
    if (this.phase === 'title') { const t = performance.now() / 1000; this.cam.position.set(1.15 + Math.sin(t * 0.05) * 0.12, 1.55, 1.85); this.cam.rotation.set(-0.09, 0.72 + Math.sin(t * 0.07) * 0.05, 0, 'YXZ'); this.fadeNow = 0; }
    else if (this.inXR) this.xr.update(this.paused ? 0 : dt); else this.desktop.update(this.paused ? 0 : dt);
    const eye = this.cam.getWorldPosition(new THREE.Vector3()), look = this.cam.getWorldQuaternion(new THREE.Quaternion()); this.ix.eye.copy(eye);
    if (this.inXR && this.phase !== 'title') { this.pos.set(eye.x, 0, eye.z); }
    au.listener(eye, look); this.hud.update(this.paused ? 0 : dt, this.cam);
    if (!this.paused) {
      this.elapsed += dt; this.timers = this.timers.filter(t => { t.t -= dt; if (t.t > 0) return true; t.fn(); return false; });
      this.ix.update(dt, [this.desktop.hand, ...this.xr.hands]);
      this.tick(dt, eye);
    }
    // interface
    const h = this.desktop.hand; if (!this.inXR) this.hud.prompt(this.paused ? '' : h.hover && !h.drag ? h.hover.label() : '');
    // torch
    const uv = p.items.uv, lit = this.torchOn && (uv.state === 'held' || uv.state === 'world') ? 1 : 0; uv.obj.updateWorldMatrix(true, false); const dir = new THREE.Vector3(0, 0, -1).transformDirection(uv.obj.matrixWorld), tp = new THREE.Vector3(0, 0, -0.07).applyMatrix4(uv.obj.matrixWorld);
    // On the desktop the torch sits low and to the right, so aim its beam at whatever the crosshair is on.
    if (!this.inXR && h.held === uv) dir.copy(h.origin).addScaledVector(h.dir, Math.max(0.7, this.ix.physics.sight(h.origin, h.dir, 5))).sub(tp).normalize();
    p.torch.position.copy(tp); p.torch.target.position.copy(tp).add(dir); p.torch.intensity = lit * 16; p.uv.pos.value.copy(tp); p.uv.dir.value.copy(dir); p.uv.on.value = lit; this.lens.color.set(lit ? '#b9a2ff' : '#241a40');
    // world
    this.drawClock(); this.props.safeFace.draw(this.lockout > 0 ? '----' : this.msg.t > 0 ? this.msg.text : this.code || (e.has('open:safe') ? '' : '-'), '#7dffb0'); const u = p.tv.uniforms; u.uTime.value = this.elapsed; u.uOn.value += ((this.tvOn ? 1 : 0) - u.uOn.value) * Math.min(1, dt * 8);
    this.world.hallOpen = this.ix.movers.get('exit')!.value !== 0; this.world.update(dt, eye);
    this.fadeNow += THREE.MathUtils.clamp(this.fadeTo - this.fadeNow, -dt * 0.55, dt * 0.6); let dark = this.fadeNow;
    if (this.inXR && this.world.stage.solids.some(s => eye.x > s.min[0] && eye.x < s.max[0] && eye.y > s.min[1] && eye.y < s.max[1] && eye.z > s.min[2] && eye.z < s.max[2])) dark = 1; // head inside a wall
    this.blackout.material.opacity = dark; this.blackout.visible = dark > 0.002; if (!this.inXR) this.hud.fade(0);
    if (this.dev) this.drawDev();
  }
  private tick(dt: number, eye: THREE.Vector3) {
    const p = this.props, e = this.engine, au = this.audio;
    if (this.clockTouched && this.clock === clockMinutes(this.data.time)) { this.clockHold += dt; if (this.clockHold > 0.9) e.perform('clock.set'); }
    if (this.msg.t > 0) this.msg.t -= dt; if (this.lockout > 0) this.lockout -= dt;
    if (this.callT > 0) { this.callT -= dt; if (this.callT <= 0 || p.items.handset.state !== 'held') { const done = this.callT <= 0; this.callT = 0; if (done || this.elapsed > 0) this.heard = done || this.heard; if (!done) this.after(3, () => { if (!this.heard) this.ringing = true; }); } }
    if (this.ringing) { this.ringT -= dt; if (this.ringT <= 0) { this.ringT = 4; this.ring = au.play('ring', this.phonePos(), { gain: this.settings.reduceSudden ? 0.4 : 0.8 }); } p.items.handset.obj.rotation.z = p.items.handset.state === 'home' && this.ringT > 2.1 ? Math.sin(this.elapsed * 90) * 0.012 : p.items.handset.state === 'home' ? 0 : p.items.handset.obj.rotation.z; }
    if (this.tapeT >= 0) {
      this.tapeT += dt; for (const r of p.reels) r.rotation.y += dt * 3; const cue = Game.TAPE[this.tapeCue]; if (cue && this.tapeT > cue[0]) { this.tapeCue++; const next = Game.TAPE[this.tapeCue]; this.hud.say(cue[1], 'Your own voice', (next ? next[0] : 25.6) - cue[0]); }
      if (this.tapeT > 26.6) { this.tapeT = -1; au.play('latch', this.deckPos()); e.perform('tape.play'); }
    }
    // ultraviolet on the mirror
    if (p.uv.on.value && !e.has('know:order') && tpNear(p.uv.pos.value)) {
      let all = true; p.symbols.forEach((m, i) => { const c = m.getWorldPosition(new THREE.Vector3()), d = c.sub(p.uv.pos.value), l = d.length(); if (l < 3 && d.divideScalar(l).dot(p.uv.dir.value) > 0.955) p.uv.seen[i].value = Math.min(1, p.uv.seen[i].value + dt * 2.2); if (p.uv.seen[i].value < 1) all = false; }); if (all) e.perform('mirror.reveal');
    }
    if (eye.z > 6.05 && this.phase === 'play' && e.has('open:exit')) { e.perform('exit.leave'); }
    if (this.phase === 'hall') {
      this.hallT += dt; const was = this.hallT - dt, on = (t: number) => was < t && this.hallT >= t, H = this.world.target.hall;
      if (on(0.8)) this.hud.say('Every door says 614.'); if (on(3.5)) { this.ringing = true; this.ringT = 0; } if (on(5)) this.hud.say('Behind you, the telephone is ringing again.');
      if (on(9)) { H[2] = 0; au.play('clack', [9, 2, 7], { gain: 0.8, rate: 0.5 }); } if (on(15)) { H[1] = 0.12; au.play('clack', [6, 2, 7], { gain: 0.9, rate: 0.5 }); }
      if (Math.abs(eye.x - 2.2) > 5.2 && eye.z > 5.9) this.finish('walked');
    }
    this.footT -= dt; if (this.footT < 0) { this.footT = 45 + Math.random() * 60; const s = Math.random() < 0.5 ? -1 : 1; for (let i = 0; i < 9; i++) au.play('step', [2.2 - s * (4 - i), 0.2, 7], { gain: 0.5, muffle: 380, delay: i * 0.62 }); } // someone in the hall
    this.saveT += dt; if (this.saveT > 10) { this.saveT = 0; this.autosave(); }
  }
  private drawDev() {
    const s = solve(this.data, this.engine.facts, this.engine.done), i = this.r.info.render;
    this.hud.dev(`seed ${this.data.seed ?? 'handcrafted'} | ${i.calls} calls, ${(i.triangles / 1000).toFixed(0)}k tris | ${this.phase}<br>` + this.data.actions.filter(a => this.engine.done.has(a.id)).map(a => `<div class=d>done ${a.label}</div>`).join('') + s.plan.map((a, k) => `<div class="${k ? '' : 'n'}">${k ? 'then' : 'NEXT'} ${a.label}</div>`).join(''));
  }
}
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const tpNear = (p: THREE.Vector3) => p.x < 1.4 && p.z > 2.6 && p.z < 5.8;
export const newSeed = () => Math.random().toString(36).slice(2, 8);
export type { Hand, Item };
