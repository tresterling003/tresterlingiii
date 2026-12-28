import * as THREE from 'three';
import type { App } from './app';
import { PuzzleEngine } from './core/engine';
import { BUDGET, Hints, whereabouts, type Difficulty } from './core/hints';
import { lostAttempt, nightBudget, type NightSave } from './core/night';
import { info, mmss, ROOMS, tally, unlocked } from './core/rooms';
import type { GameSave, Settings } from './core/save';
import { solve } from './core/solver';
import type { Action, Puzzle } from './core/types';
import { Highlight } from './engine/highlight';
import { Button, Interactions, Item, Mover, Socket, type Hand, type Target } from './engine/interact';
import type { Materials } from './engine/materials';
import { Nav } from './engine/nav';
import type { Physics } from './engine/physics';
import type { Stage } from './engine/stage';
import { Show, type Beat, type Mood } from './show';
import type { Cut } from './cut';
import type { Menu, Row } from './ui/hud';

export interface ShellSetup { app: App; id: string; puzzle: Puzzle; scene: THREE.Scene; stage: Stage; mats: Materials; physics: Physics; bounds: THREE.Box3; lost: THREE.Vector3; start: { x: number; z: number; yaw: number; pitch?: number } }
export const newSeed = () => Math.random().toString(36).slice(2, 8);
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const GRADE: Record<Difficulty, string> = { easy: 'Easy, 5 hints', medium: 'Medium, 3 hints', hard: 'Hard, no hints' };

/** Seconds without progress before the game offers help. */
const STUCK = 150;

/** What every room shares: input, hints, difficulty, secrets, saving, menus, fades and the way in and out. Rooms add what is theirs. */
export abstract class Shell {
  readonly app: App; readonly id: string; readonly puzzle: Puzzle; readonly scene: THREE.Scene; readonly stage: Stage; readonly mats: Materials;
  readonly engine: PuzzleEngine; readonly hints: Hints; readonly ix: Interactions; readonly nav: Nav; readonly glow: Highlight;
  phase = 'title'; paused = true; elapsed = 0; free = false; difficulty: Difficulty;
  readonly pos: THREE.Vector3;
  /** Spots hints can point at that are not objects. */
  readonly marks = new Map<string, THREE.Vector3>();
  fadeTo = 0; private fadeNow = 1; private saveT = 0; protected timers: { t: number; fn: () => void }[] = [];
  protected paperItems = new Set<string>(); private dev = false; private placeXR = 0;
  readonly startAt: ShellSetup['start'];
  /** Set when this room is part of the whole game. */
  night: NightSave | null;
  /** Where this run is saved. */
  get slot() { return this.night ? 'night.' + this.level : this.level; }
  /** The room this counts as. Different from id only in the later chapters of a room. */
  get level() { return info(this.id)?.id ?? this.id; }
  protected get seed() { return this.puzzle.seed; }
  readonly show = new Show(this); score: Mood = '';
  /** A scene that is playing by itself. */
  cut: Cut | null = null;

  constructor(s: ShellSetup) {
    this.app = s.app; this.id = s.id; this.night = s.app.night; this.puzzle = s.puzzle; this.scene = s.scene; this.stage = s.stage; this.mats = s.mats; this.startAt = s.start;
    this.difficulty = this.settings.difficulty; this.engine = new PuzzleEngine(s.puzzle); this.hints = new Hints(this.engine, BUDGET[this.difficulty]);
    this.ix = new Interactions(s.scene, s.physics, s.bounds, s.lost); this.nav = new Nav(s.stage.walk); this.pos = new THREE.Vector3(s.start.x, 0, s.start.z);
    this.glow = new Highlight(s.scene, this.ix);
    this.ix.hands = () => [this.desktop.hand, ...this.xr.hands];
    this.ix.onInventory = () => this.hud.bag(this.ix.slots.map(x => x?.o.name ?? null));
    this.ix.onLand = (i, sp) => { this.audio.play('clack', i.obj.position, { gain: Math.min(0.6, sp * 0.12), rate: 0.7 + Math.random() * 0.5 }); this.landed(i); };
    this.ix.onLost = i => this.hud.say(`${i.o.name}: back within reach.`);
    this.engine.on((a, silent) => { this.react(a, silent); if (!silent) { this.auto(); this.autosave(); } });
  }
  get r() { return this.app.r; } get cam() { return this.app.cam; } get hud() { return this.app.hud; } get audio() { return this.app.audio; } get save() { return this.app.save; } get desktop() { return this.app.desktop; } get xr() { return this.app.xr; } get settings(): Settings { return this.app.settings; }
  get inXR() { return this.r.xr.isPresenting; }

  // ---------- what a room provides ----------
  /** Something was solved, or is being restored silently from a save. */
  protected abstract react(a: Action, silent: boolean): void;
  /** Gameplay, only while running. */
  protected abstract tick(dt: number, eye: THREE.Vector3): void;
  /** Pictures and light, every frame. */
  protected abstract frame(dt: number, eye: THREE.Vector3): void;
  /** The player is in. Start the ambience and the story. */
  protected abstract opened(from: GameSave | null, xr: boolean): void;
  /** What this room can do by itself while the player thinks. */
  beats(): Beat[] { return []; }
  /** How hard the room should press, 0 to 1. By default it grows as the way out gets closer. */
  stress(): number { return 0.15 + 0.6 * Math.min(1, this.engine.done.size / (this.puzzle.actions.length * 0.65)); }
  /** Somebody is talking, something is about to happen, or the player has their hands full. */
  get busy() { return this.hud.speaking || this.timers.length > 0 || [this.desktop.hand, ...this.xr.hands].some(h => !!h.drag); }
  /** One teasing line for the end card about how this player went about it. */
  protected award(_route: string): string { return ''; }
  private generalAward() {
    const t = this.elapsed, n = this.hints.used;
    if (this.free) return ''; if (!n && t < 300) return 'The Burglar. That was not solving. That was breaking out.'; if (!n) return 'The Mastermind. No hints. The room would like a rematch.';
    if (t > 2400) return 'The Tourist. You looked at everything. Twice. It is what rooms are for.'; return n >= 3 ? 'The Team Player. You asked for help and used it well. Most people only do the first part.' : 'The Escape Artist. In by the front, out by your wits.';
  }
  protected saveExtra(): Record<string, unknown> { return {}; }
  protected loadExtra(_x: Record<string, unknown>) {}
  protected landed(_i: Item) {}
  /** Lines for the end card. */
  protected epilogue(_route: string): string[] { return []; }
  applySettings() {}
  dispose() { this.cut?.drop(); this.ix.physics.dispose(); }

  // ---------- small helpers for rooms ----------
  after(t: number, fn: () => void) { this.timers.push({ t, fn }); }
  say(text: string, who = '', dur = 0, queue = false) { this.hud.say(text, who, dur, queue); }
  find(id: string): Target | undefined { const x = this.ix; return x.items.get(id) ?? x.movers.get(id) ?? x.buttons.get(id) ?? x.sockets.get(id); }
  /** World position of anything with an id. */
  at(id: string): THREE.Vector3 { const m = this.marks.get(id); if (m) return m.clone(); const t = this.find(id); if (!t) throw new Error(`Nothing here is called ${id}`); if (t instanceof Item) return t.obj.getWorldPosition(new THREE.Vector3()); t.hits[0]?.updateWorldMatrix(true, false); return t.hits[0] ? new THREE.Vector3().setFromMatrixPosition(t.hits[0].matrixWorld) : (t as Mover).obj.getWorldPosition(new THREE.Vector3()); }
  mover(id: string) { return this.ix.movers.get(id)!; }
  slide(id: string, v: number, silent: boolean) { if (silent) this.mover(id).set(v, true); else this.mover(id).goal = v; }
  /** Steps that happen by themselves once everything they need is there. */
  private auto() { for (const a of this.puzzle.actions) if (!a.hints[0] && !this.engine.done.has(a.id)) this.engine.perform(a.id); }
  /** Default behaviour of doors, drawers and things you can pick up. Call once everything exists. */
  protected wireDefaults() {
    const a = this.audio, e = this.engine;
    for (const [id, m] of this.ix.movers) {
      let acc = 0; const drawer = m.kind === 'slide';
      m.onMove = (_v, d) => { acc += d; if (acc > (drawer ? 0.09 : 0.5)) { acc = 0; a.play(drawer ? 'slide' : 'creak', this.at(id), { gain: drawer ? 0.3 : 0.22, rate: 0.85 + Math.random() * 0.3 }); } };
      m.onLimit = open => { a.play(open && !drawer ? 'click' : 'thud', this.at(id), { gain: open ? 0.25 : 0.45, rate: drawer ? 1.5 : 1 }); };
    }
    for (const [id, i] of this.ix.items) i.onGrab = (first, h) => {
      a.play(this.paperItems.has(id) ? 'paper' : i.o.half[0] < 0.045 && (i.o.density ?? 0) > 1400 ? 'metal' : 'click', i.obj.getWorldPosition(new THREE.Vector3()), { gain: 0.35 });
      if (this.puzzle.actions.some(x => x.id === 'take.' + id)) e.perform('take.' + id);
      if (i.egg) { this.collect(id.replace('egg.', '')); this.after(2.4, () => { if (i.state !== 'used') this.ix.consume(i); }); }
      else if (first && i.o.text) this.say(i.o.text, i.o.name);
      this.grabbed(id, first, h);
    };
  }
  protected grabbed(_id: string, _first: boolean, _h: Hand) {}

  // ---------- secrets ----------
  collect(egg: string) {
    const r = info(this.id), e = r?.eggs.find(x => x.id === egg); if (!r || !e) return;
    if (this.night) { const k = `${r.id}.${egg}`; if (!this.night.eggs.includes(k)) this.night.eggs.push(k); this.save.saveNight(this.night); }
    const fresh = this.save.addEgg(r.id, egg), n = tally(this.save.loadProfile(), r).eggs.length;
    this.audio.play('egg', null, { gain: 0.6 }); this.say(fresh ? `${e.name}. Secret ${n} of ${r.eggs.length}. It is waiting on your shelf in the arcade.` : `${e.name}. You already have this one on your shelf.`, 'Secret found');
  }

  // ---------- hints ----------
  hint() {
    if (this.phase !== 'play') { this.hintOutside(); return; }
    if (this.difficulty === 'hard' && !this.free) { this.say('You chose hard. Nobody is coming to help.', 'No hints'); this.audio.play('bad', null, { gain: 0.15 }); return; }
    const h = this.hints.next(); if (!h) return;
    if (h === 'empty') { this.say(this.night ? 'You have used every hint this game gave you. You are on your own now.' : 'That was the last one. You are on your own now.', 'No hints left'); this.audio.play('bad', null, { gain: 0.15 }); return; }
    const eye = this.cam.getWorldPosition(new THREE.Vector3()), yaw = this.viewYaw(), spot = this.hintSpot(h.action);
    const where = spot ? whereabouts(eye, yaw, spot()) + ' ' : '', left = this.free ? '' : h.again ? ' (free)' : h.left === 1 ? ', 1 left' : `, ${h.left} left`;
    this.say(where + h.text + (h.again || this.inXR ? '' : ' Press H again for the full answer. It is free.'), `${h.again ? 'Full answer' : 'Hint'}${left}`, 12);
    if (spot) this.glow.point(spot); this.audio.play('beep', null, { gain: 0.2, rate: 0.7 }); this.autosave();
  }
  /** Somebody has been getting nowhere for a while: remind them that help exists. Costs nothing. */
  private nudge() { if (this.phase === 'play' && info(this.id) && (this.free || (this.difficulty !== 'hard' && this.hints.left > 0))) this.say(this.inXR ? 'Stuck? Ask for a hint. It knows where you are and points the way.' : 'Stuck? Press H for a hint. It knows where you are and points the way.', '', 7, true); }
  protected hintOutside() {}
  viewYaw() { return new THREE.Euler().setFromQuaternion(this.cam.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y; }
  /** Where a hint should point. If the step needs something the player has put down somewhere, that comes first. */
  private hintSpot(a: Action): (() => THREE.Vector3) | null {
    for (const f of a.requires) if (f.startsWith('have:')) { const i = this.ix.items.get(f.slice(5)); if (i && i.state === 'world') return () => this.at(i.id); }
    if (!a.at || !(this.marks.has(a.at) || this.find(a.at))) return null; return () => this.at(a.at!);
  }

  // ---------- menus ----------
  /** The card shown on arriving at a room. */
  intro() {
    const g = this.save.loadGame(this.level), r = info(this.id), p = this.save.loadProfile(), part = typeof g?.extra.chapter === 'string' ? g.extra.chapter : this.level, same = !!g && (part === this.id || this.id === this.level) && g.seed === this.puzzle.seed, t = r && tally(p, r);
    const rows: Row[] = [], go = (from: GameSave | null, free = false) => () => void this.begin(from, free);
    if (same) rows.push({ label: g.free ? 'Continue free play' : 'Continue', primary: true, act: part === this.id ? go(g) : () => void this.app.go(part) });
    rows.push({ label: same ? 'Start over' : 'Begin', primary: !same, act: go(null) });
    if (t?.done) rows.push({ label: 'Free play: no clock, all the hints you like', act: go(null, true) });
    if (this.app.xrReady && !this.inXR) rows.push({ label: 'Enter VR', primary: true, act: () => void this.app.enterVR() });
    rows.push(this.gradeRow(() => { this.difficulty = this.settings.difficulty; this.hints.budget = BUDGET[this.difficulty]; }), ...this.introRows(), { label: 'Settings', act: () => this.settingsMenu(() => this.intro()) }, { label: 'Controls', act: () => this.controlsMenu(() => this.intro()) }, { label: 'Back to the arcade', act: () => void this.app.go('arcade') });
    this.hud.open({ title: (r?.title ?? this.puzzle.title).toUpperCase(), sub: r ? r.where : '', lines: r ? [r.blurb, ...(t?.done ? [`Ways out found ${t.routes.length} of ${r.routes.length} · Secrets ${t.eggs.length} of ${r.eggs.length}${t.best ? ` · Best time ${mmss(t.best)}` : ''}`] : [])] : [], rows });
  }
  protected introRows(): Row[] { return []; }
  protected gradeRow(changed: () => void = () => {}): Row {
    const o: Difficulty[] = ['easy', 'medium', 'hard'];
    return { label: 'Difficulty', value: () => GRADE[this.settings.difficulty], act: () => { this.settings.difficulty = o[(o.indexOf(this.settings.difficulty) + 1) % 3]; this.save.saveSettings(this.settings); changed(); } };
  }
  protected controlsMenu(back: () => void) {
    this.hud.open({ title: 'CONTROLS', lines: ['Mouse and keyboard: WASD walk, Shift hurry, C crouch, mouse look. Left click or E: take, press, open; hold and drag doors and drawers.', 'Holding something: left click or F uses it, hold right click to look closer and turn it, Q pockets it, 1 to 8 takes it out, G drops it. H asks for a hint.', 'VR controllers: grip takes and pulls, trigger presses and uses. Left stick walks, pushed in it runs. Right stick turns; push it forward to teleport. A: hint. B: menu. X or Y: belt.', 'Hands: pinch to take, pull or press. Pinch while pointing at the floor to teleport.'], rows: [{ label: 'Back', primary: true, act: back }] });
  }
  protected settingsMenu(back: () => void) {
    const s = this.settings, app = this.app, b = (label: string, k: keyof Settings) => ({ label, value: () => (s[k] ? 'On' : 'Off'), act: () => { (s[k] as boolean) = !s[k]; app.applySettings(); } }), cyc = (label: string, k: 'volume' | 'textSize' | 'sensitivity' | 'brightness', v: number[]) => ({ label, value: () => Math.round(s[k] * 100) + '%', act: () => { s[k] = v[(v.findIndex(x => Math.abs(x - s[k]) < 0.01) + 1) % v.length]; app.applySettings(); } });
    this.hud.open({ title: 'SETTINGS', rows: [cyc('Volume', 'volume', [0, 0.2, 0.4, 0.6, 0.8, 1]), b('Tension music', 'music'), b('Captions', 'captions'), cyc('Brightness', 'brightness', [1, 1.25, 1.5, 0.8]), cyc('Text size', 'textSize', [1, 1.25, 1.5, 0.85]), cyc('Mouse speed', 'sensitivity', [0.5, 0.75, 1, 1.5, 2]), b('Glint on things to take', 'glint'), b('Film look (screens)', 'film'), b('Reduce flashing', 'reduceFlash'), b('Soften scares and sudden sounds', 'reduceSudden'), b('Left-handed (VR)', 'leftHanded'), b('Seated height (VR)', 'seated'), b('Walk with the thumbstick (VR)', 'stickWalk'), b('Snap turning (VR)', 'snapTurn'), b('Comfort vignette (VR)', 'vignette'), { label: 'Back', primary: true, act: () => { this.save.saveSettings(s); back(); } }] });
  }
  pause(on: boolean) {
    if (this.phase === 'title' || this.phase === 'done') return;
    this.paused = on; this.desktop.enabled = !on && !this.inXR && !this.cut; this.audio.suspend(on); this.hud.play(!on && !this.inXR);
    if (!on) { this.hud.close(); if (!this.inXR) this.desktop.lock(); return; }
    this.autosave(); document.exitPointerLock?.(); this.hud.open(this.pauseMenu(() => this.pause(true)));
  }
  protected pauseMenu(again: () => void): Menu {
    const left = this.free ? 'unlimited' : this.difficulty === 'hard' ? 'none' : `${this.hints.left} left`;
    return { title: 'PAUSED', sub: this.night ? `Room ${this.night.at + 1} of ${ROOMS.length} · ${mmss(this.night.seconds + this.elapsed)} so far · Saved` : 'Your progress is saved.', lines: [info(this.id)?.blurb ?? ''].filter(Boolean), rows: [{ label: 'Resume', primary: true, act: () => this.pause(false) }, { label: 'Ask for a hint', value: () => left, act: () => { this.pause(false); this.hint(); } }, { label: 'Settings', act: () => this.settingsMenu(again) }, { label: 'Controls', act: () => this.controlsMenu(again) }, ...this.pauseRows(again), ...this.vrRow(), { label: this.night ? 'Stop here, and go on another time' : 'Back to the arcade', act: () => { this.autosave(); void this.app.go('arcade'); } }] };
  }
  protected pauseRows(_again: () => void): Row[] { return []; }
  protected vrRow(): Row[] { return this.inXR ? [{ label: 'Leave VR', act: () => void this.r.xr.getSession()?.end() }] : this.app.xrReady ? [{ label: 'Enter VR', act: () => void this.app.enterVR() }] : []; }

  // ---------- starting, saving, finishing ----------
  async begin(from: GameSave | null, free = false) {
    this.hud.close(); await this.audio.start(this.app.base); this.audio.setVolume(this.settings.volume); this.audio.suspend(false);
    const n = this.night; this.free = from ? from.free : free; this.difficulty = n ? n.difficulty : from ? from.difficulty : this.settings.difficulty; this.hints.budget = this.free ? Infinity : n ? nightBudget(n) : BUDGET[this.difficulty];
    if (from) this.restore(from); else this.save.clearGame(this.slot); for (const id of n?.paid ?? []) this.hints.paid.add(id);
    this.glow.glint = this.settings.glint && (this.difficulty !== 'hard' || this.free);
    const xr = this.inXR; this.phase = 'play'; this.paused = false; this.fadeNow = this.app.vortex.level > 0 ? 0 : 1; this.fadeTo = 0; this.desktop.enabled = !xr; this.hud.play(!xr);
    if (xr) this.placeXR = 3; else { this.desktop.lock(); if (!from) { this.desktop.yaw = this.startAt.yaw; this.desktop.pitch = this.startAt.pitch ?? -0.1; } }
    this.opened(from, xr);
  }
  /** Called when the headset session starts while this room is showing. */
  xrStarted() { this.placeXR = 3; this.desktop.enabled = false; this.hud.play(false); if (this.desktop.hand.held) this.ix.release(this.desktop.hand); if (this.phase !== 'title' && this.phase !== 'done') this.pause(false); else if (this.phase === 'title') this.intro(); else this.hud.refresh(); }
  xrEnded() { for (const h of this.xr.hands) { h.active = false; if (h.held) this.ix.release(h); } if (this.phase !== 'title' && this.phase !== 'done') this.pause(true); else this.hud.refresh(); }

  snapshot(): GameSave {
    const items: GameSave['items'] = {};
    for (const [id, i] of this.ix.items) if ((i.touched || i.state === 'used') && !i.o.tethered) { const s = i.state === 'held' ? 'world' : i.state; items[id] = s === 'world' ? { at: s, p: i.obj.getWorldPosition(new THREE.Vector3()).toArray().map(r3), q: i.obj.getWorldQuaternion(new THREE.Quaternion()).toArray().map(r3) } : s === 'inventory' ? { at: s, slot: i.slot } : { at: s }; }
    return { version: 2, seed: this.puzzle.seed, done: [...this.engine.done], items, elapsed: r3(this.elapsed), hintsUsed: this.hints.used, hintsPaid: [...this.hints.paid], difficulty: this.difficulty, free: this.free, player: [r3(this.pos.x), r3(this.pos.z), r3(this.desktop.yaw)], extra: { ...this.saveExtra(), shown: [...this.show.fired] } };
  }
  autosave() { if (this.phase === 'play' && info(this.id)) this.save.saveGame(this.slot, this.snapshot()); }
  restore(g: GameSave) {
    this.engine.restore(g.done); this.elapsed = g.elapsed || 0; this.hints.used = g.hintsUsed || 0; this.hints.paid = new Set(g.hintsPaid); this.loadExtra(g.extra); if (Array.isArray(g.extra?.shown)) for (const id of g.extra.shown) this.show.fired.add(String(id));
    if (Array.isArray(g.player) && g.player.length === 3 && this.nav.free(g.player[0], g.player[1], 0.05) && this.nav.reaches(g.player[0], g.player[1], this.homes())) { this.pos.set(g.player[0], 0, g.player[1]); this.desktop.yaw = g.player[2]; }
    for (const [id, s] of Object.entries(g.items)) {
      const i = this.ix.items.get(id); if (!i) continue; i.touched = true;
      if (s.at === 'inventory') this.ix.stash(i, s.slot); else if (s.at === 'used') this.ix.consume(i);
      else if (s.at === 'world' && s.p && s.q) { this.scene.attach(i.obj); i.obj.position.fromArray(s.p); i.obj.quaternion.fromArray(s.q); this.ix.toWorld(i); }
    }
  }
  /** Ends the run: fade, record, card. */
  finish(route: string, delay = 0.6) {
    if (this.phase === 'ending' || this.phase === 'done') return; this.phase = 'ending';
    this.after(delay, () => { if (this.night) this.app.pull(info(this.id)?.color); else this.fadeTo = 1; }); this.after(delay + 2.2, () => this.complete(route));
  }
  /** Out of time, for good. */
  protected lose(title: string, sub: string, lines: string[], again: string) {
    this.phase = 'done'; this.save.clearGame(this.slot); this.paused = true; this.desktop.enabled = false; this.hud.play(false); this.hud.clearCaptions(); document.exitPointerLock?.(); this.fadeTo = 0.8; this.audio.stopAll();
    if (this.night) this.save.saveNight(lostAttempt(this.night, this.elapsed, this.hints.used, this.hints.paid)); // the clock and the hints of the night do not come back
    this.hud.open({ title, sub, lines, rows: [{ label: again, primary: true, act: () => (this.night ? this.app.enterRoom() : void this.app.go(this.id)) }, { label: 'Back to the arcade', act: () => void this.app.go('arcade') }] });
  }
  protected complete(route: string) {
    this.phase = 'done'; const before = this.save.loadProfile(), r = info(this.id)!, had = tally(before, r), next = ROOMS[ROOMS.indexOf(r) + 1], opened = next && !unlocked(before, next.id);
    const p = this.save.addRecord({ when: new Date().toISOString(), seconds: Math.round(this.elapsed), hints: this.hints.used, ending: route, seed: this.seed, room: r.id, difficulty: this.difficulty, free: this.free }), t = tally(p, r), name = r.routes.find(x => x.id === route)?.name ?? route, isNew = !had.routes.some(x => x.id === route);
    if (this.night) { this.paused = true; this.desktop.enabled = false; this.hud.play(false); this.hud.clearCaptions(); this.app.onward(this.night, route, this.elapsed, this.hints.used, this.award(route)); return; }
    this.save.clearGame(this.level); this.paused = true; this.desktop.enabled = false; this.hud.play(false); this.hud.clearCaptions(); document.exitPointerLock?.(); this.fadeTo = 0.8; this.audio.stopAll(); this.audio.play('win', null, { gain: 0.5 }); this.audio.play('cheer', null, { gain: 0.45, delay: 0.3 }); const prize = this.award(route) || this.generalAward();
    const rows: Row[] = [];
    if (next && unlocked(p, next.id)) rows.push({ label: `${opened ? 'Unlocked' : 'Next'}: ${next.title}`, primary: true, act: () => void this.app.go(next.id) });
    rows.push({ label: 'Back to the arcade', primary: !rows.length, act: () => void this.app.go('arcade') }, { label: t.routes.length < r.routes.length ? 'Play again and look for another way out' : 'Play again', act: () => void this.app.go(this.level) }, ...this.introRows());
    this.hud.open({ title: 'ESCAPED', sub: `${r.title}: ${name}${isNew ? ' (new way out)' : ''}`, lines: [...this.epilogue(route), ...(prize ? [`You are: ${prize}`] : []), `${this.free ? 'Free play' : `Time ${mmss(this.elapsed)} · Hints used ${this.hints.used}`} · Ways out ${t.routes.length} of ${r.routes.length} · Secrets ${t.eggs.length} of ${r.eggs.length}`, ...(next ? [] : ['That was the last cabinet. Something in the arcade is waiting for you.'])], rows });
  }

  // ---------- frame ----------
  private stat() {
    const r = info(this.id); if (!r) return ''; const n = this.save.loadProfile().eggs[r.id]?.length ?? 0;
    return `${this.statExtra()}${this.night ? `Room <b>${this.night.at + 1}/${ROOMS.length}</b><br>` : ''}${this.free ? 'Free play' : this.difficulty === 'hard' ? 'No hints' : `Hints <b>${'●'.repeat(this.hints.left)}${'○'.repeat(Math.max(0, (this.night ? BUDGET[this.difficulty] : this.hints.budget) - this.hints.left))}</b>`}<br>Secrets <b>${n}/${r.eggs.length}</b>`;
  }
  protected statExtra() { return ''; }
  private statT = 0; private doneN = 0; private idleT = 0;
  /** What using the thing under the hand would do. */
  verb(t: Target, h: Hand): string {
    const n = t.label(), low = /^[A-Z]{2}/.test(n) ? n : n.charAt(0).toLowerCase() + n.slice(1);
    if (t instanceof Item) return t.o.tethered ? n : `Take: ${low}`;
    if (t instanceof Mover) { const o = Math.abs(t.value) > Math.abs(t.max) * 0.4; return o ? (t.empty ? `${n}: empty` : `${n}: open`) : `Open: ${low}`; }
    if (t instanceof Socket) return h.held ? `Use ${h.held.o.name.toLowerCase()}: ${low}` : n;
    return t instanceof Button ? n : n;
  }
  protected heldTip(h: Hand): string { return h.held && h.held.throws ? 'Click to throw' : ''; }
  update(dt: number) {
    if (this.placeXR > 0 && this.inXR && --this.placeXR === 0) { this.xr.placeAt(this.pos.x, this.pos.z, this.phase === 'title' ? this.startAt.yaw : this.desktop.yaw); this.hud.replace(); }
    if (this.inXR) { this.xr.update(this.paused ? 0 : dt); if (this.cut && !this.paused) { if (this.xr.hands.some(h => h.active && h.pressed)) this.cut.skip(); this.cut?.update(dt); } } else if (this.phase === 'title') { this.titleCam(performance.now() / 1000); } else { this.desktop.update(this.paused ? 0 : dt); if (this.cut) { if (!this.paused) this.cut.update(dt); this.cut?.camera(); } if (!this.paused) this.show.late(dt); }
    if (this.phase !== 'title') this.moved();
    const eye = this.cam.getWorldPosition(new THREE.Vector3()), look = this.cam.getWorldQuaternion(new THREE.Quaternion()); this.ix.eye.copy(eye);
    if (this.phase === 'title') this.fadeNow = 0; else if (this.inXR && !this.placeXR) this.pos.set(eye.x, 0, eye.z); // not before they have been put where the room begins
    this.audio.listener(eye, look); this.hud.update(this.paused ? 0 : dt, this.cam);
    const hands = [this.desktop.hand, ...this.xr.hands];
    if (!this.paused) {
      this.elapsed += dt; const due: (() => void)[] = []; this.timers = this.timers.filter(t => { t.t -= dt; if (t.t > 0) return true; due.push(t.fn); return false; }); for (const f of due) f(); // afterwards, so that they may set timers themselves
      this.ix.update(dt, hands); this.tick(dt, eye); if (this.id !== 'arcade') this.show.update(dt);
      if (this.engine.done.size !== this.doneN) { this.doneN = this.engine.done.size; this.idleT = 0; } else if ((this.idleT += dt) > STUCK) { this.idleT = -Infinity; this.nudge(); }
      this.saveT += dt; if (this.saveT > 10) { this.saveT = 0; this.autosave(); }
      this.statT -= dt; if (this.statT < 0) { this.statT = 0.25; if (this.inXR) this.hud.watch(this.id === 'arcade' ? '' : this.stat()); else this.hud.stat(this.stat()); }
    }
    const over = new Set<Target>(); if (!this.paused) for (const h of hands) if (h.active) { const t = h.drag?.m ?? h.hover; if (t) over.add(t); }
    this.glow.update(dt, over, eye);
    const h = this.desktop.hand; if (!this.inXR) this.hud.prompt(this.paused || h.drag ? '' : h.hover ? this.verb(h.hover, h) : this.heldTip(h));
    else { const vh = this.xr.hands.find(x => x.active && x.hover && !x.drag); this.hud.label(vh && !this.paused ? this.verb(vh.hover!, vh) : '', vh ? vh.hoverPoint : null, eye); }
    this.frame(dt, eye); this.hud.wear(this.inXR ? this.xr.hands[this.xr.leftHanded ? 1 : 0] : null, eye);
    this.fadeNow += THREE.MathUtils.clamp(this.fadeTo - this.fadeNow, -dt * 0.55, dt * 0.6); let dark = this.fadeNow;
    if (this.inXR && this.stage.solids.some(s => eye.x > s.min[0] && eye.x < s.max[0] && eye.y > s.min[1] && eye.y < s.max[1] && eye.z > s.min[2] && eye.z < s.max[2])) dark = 1; // head inside a wall
    this.app.dark(dark); if (this.dev) this.drawDev();
  }
  /** A place in every part of the room that is certainly inside. */
  protected homes() { return [{ x: this.startAt.x, z: this.startAt.z }]; }
  /** Called as soon as the player has been moved for this frame, before anything looks at where they are. */
  protected moved() {}
  /** Moves the player, their hands and what they hold together, so that nobody notices. For places that are twins of each other. */
  protected carry(dx: number, dz: number, dy = 0) {
    this.pos.x += dx; this.pos.z += dz; if (this.nav.safe) { this.nav.safe.x += dx; this.nav.safe.z += dz; } const xr = this.inXR, y0 = this.xr.rig.position.y;
    if (xr) { this.xr.rig.position.x += dx; this.xr.rig.position.z += dz; this.xr.floor(); this.ix.tray.position.add(new THREE.Vector3(dx, dy, dz)); } else { this.cam.position.x += dx; this.cam.position.z += dz; this.cam.updateMatrixWorld(); }
    const d = new THREE.Vector3(dx, xr ? this.xr.rig.position.y - y0 : 0, dz); for (const h of xr ? this.xr.hands : [this.desktop.hand]) { h.pos.add(d); h.origin.add(d); h.tip?.add(d); if (h.held) h.held.obj.position.add(new THREE.Vector3(dx, dy, dz)); } if (xr && dy) this.hud.replace();
  }
  /** Puts the player somewhere else, on a screen or in a headset. */
  protected moveTo(x: number, z: number, yaw: number) { this.pos.set(x, 0, z); this.desktop.yaw = yaw; this.desktop.pitch = 0; if (this.inXR) this.placeXR = 1; }
  /** Cuts to black at once, for example when something catches you. */
  protected snapDark() { this.fadeNow = 1; }
  protected titleCam(t: number) { const s = this.startAt; this.cam.position.set(s.x, 1.6, s.z); this.cam.rotation.set(-0.06, s.yaw + Math.sin(t * 0.08) * 0.12, 0, 'YXZ'); }

  key(c: string) {
    const h = this.desktop.hand, ix = this.ix;
    if (c === 'Backquote' && this.app.devMode) { this.dev = !this.dev; if (!this.dev) this.hud.dev(''); return; }
    if (c === 'Escape' || c === 'KeyP') { if (this.phase !== 'done') this.pause(!this.paused); return; }
    if (this.paused) return;
    if (c === 'KeyG' || c === 'KeyX') { if (h.held) ix.release(h, 1.5); }
    if (c === 'KeyQ' && h.held && !ix.stash(h.held)) this.say(h.held.o.tethered ? 'It is attached.' : 'Your pockets are full.');
    if (c === 'KeyH') this.hint();
    const n = /^Digit([1-8])$/.exec(c); if (n) { const i = ix.slots[Number(n[1]) - 1]; if (i) { const old = h.held; if (old) { h.held = null; old.onRelease(); if (old.o.tethered) old.goHome(); } ix.grab(h, i); if (old && !old.o.tethered) ix.stash(old, Number(n[1]) - 1); } }
  }
  step() { this.audio.play('step', this.feet(), { gain: 0.24, rate: 0.9 + Math.random() * 0.25 }); }
  protected feet() { const c = this.cam.getWorldPosition(new THREE.Vector3()); c.y = 0.05; return c; }
  private drawDev() {
    const s = solve(this.puzzle, this.engine.facts, this.engine.done), i = this.r.info.render;
    this.hud.dev(`${this.id} seed ${this.puzzle.seed ?? 'handcrafted'} | ${i.calls} calls, ${(i.triangles / 1000).toFixed(0)}k tris | ${this.phase}<br>` + this.puzzle.actions.filter(a => this.engine.done.has(a.id)).map(a => `<div class=d>done ${a.label}</div>`).join('') + s.plan.map((a, k) => `<div class="${k ? '' : 'n'}">${k ? 'then' : 'NEXT'} ${a.label}</div>`).join(''));
  }
}
