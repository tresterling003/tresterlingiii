import * as THREE from 'three';
import type { App } from './app';
import { dailySeed } from './core/cases/generate614';
import type { GameSave } from './core/save';
import type { Beat } from './show';
import { clockMinutes, type Action, type CaseData } from './core/types';
import type { Sound } from './engine/audio';
import { Physics } from './engine/physics';
import { photograph } from './room614/docs';
import { L } from './room614/layout';
import { Props } from './room614/props';
import { load, texture } from './room614/textures';
import type { World } from './room614/world';
import { newSeed, Shell } from './shell';
import type { Row } from './ui/hud';

const START = { x: 1.0, z: 1.95, yaw: 0.66 };

/** Room 614: turns touches into puzzle actions, and puzzle results into things that happen in the room. */
export class Game extends Shell {
  readonly props: Props;
  private clock = 0; private clockHold = 0; private clockTouched = false;
  private code = ''; private wrong = 0; private lockout = 0; private msg = { t: 0, text: '' };
  private torchOn = false; private lens: THREE.MeshBasicMaterial;
  private ring: Sound | null = null; private ringing = false; private ringT = 0; private call: Sound | null = null; private callT = 0; private heard = false;
  private loaded = false; private tapeT = -1; private tapeCue = 0;
  private hallT = 0; private tvOn = false; private tapOn = false; private tapSound: Sound | null = null; private footT = 40;
  private lamps: Record<string, boolean> = { bed: true, room: true, bath: true };

  static async create(app: App, world: World, data: CaseData) {
    const [a, b] = await Promise.all(['a', 'b'].map(k => load(`${app.base}photo/614${k}.jpg`)));
    return new Game(app, world, data, await Physics.create(world.stage.solids), a, b);
  }
  private constructor(app: App, readonly world: World, readonly data: CaseData, physics: Physics, photoA: HTMLImageElement, photoB: HTMLImageElement) {
    super({ app, id: 'room614', puzzle: data, scene: world.scene, stage: world.stage, mats: world.mats, physics, start: START, bounds: new THREE.Box3(new THREE.Vector3(-3.05, -0.1, -2.6), new THREE.Vector3(L.hall.x1, 2.9, 7.95)), lost: new THREE.Vector3(-1.5, 0.95, 0.3) });
    this.props = new Props(world, this.ix, physics, data); this.paperItems = this.props.papers;
    const exit = this.mover('exit'), k = L.ward;
    this.nav.extra.push(() => (Math.abs(exit.value) < 0.9 ? { x0: L.exit.x0 - 0.05, x1: L.exit.x1 + 0.05, z0: 5.7, z1: 5.86, wall: true } : null), () => (this.engine.has('open:shaft') ? null : { x0: k.x0 + 0.05, x1: k.x1, z0: k.z0, z1: 4.18 }));
    this.marks.set('mirror', new THREE.Vector3(L.mirror ? -1.18 : 0, 1.6, 4)); this.marks.set('shaftMark', new THREE.Vector3(3.6, 1.2, 3.7));
    this.lens = (this.ix.items.get('uv')!.obj.userData.lens as THREE.Mesh).material as THREE.MeshBasicMaterial;
    this.setPhotos(photoA, photoB); this.wire();
  }
  private setPhotos(a: TexImageSource, b: TexImageSource) {
    const p = this.props, put = (id: 'photo' | 'photo2', src: TexImageSource) => { const t = texture(src); for (const m of [p.items[id].obj.children[0]]) ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).map = t; return t; };
    (p.photoInFrame.material as THREE.MeshStandardMaterial).map = put('photo', a); put('photo2', b);
  }

  // ---------- wiring touches to meaning ----------
  private wire() {
    const { ix, props: p, engine: e, audio: a, hud } = this, on = p.on;
    const M = (id: string) => ix.movers.get(id)!;
    this.wireDefaults(); const more = p.items.uv.onGrab;
    p.items.uv.onGrab = (first, h) => { more(first, h); if (first) { this.torchOn = true; hud.say(this.inXR ? 'Ultraviolet. Hold with grip, press trigger to switch it.' : 'Ultraviolet. Click or press F to switch it.'); } };
    const take = p.items.reservation.onGrab; p.items.reservation.onGrab = (first, h) => { take(first, h); e.perform('reservation.read'); };
    M('exit').locked = () => !e.has('open:exit'); M('exit').onLocked = () => { a.play('rattle', [2.0, 1, 5.6]); hud.say(e.has('tape:done') ? 'Locked. The card reader is lit now.' : 'Locked. The card reader beside it is dead.'); };
    M('hidden').enabled = () => e.has('open:drawer');
    M('suitcase').locked = () => !e.has('open:suitcase'); M('suitcase').onLocked = () => { a.play('rattle', this.at('suitcase'), { rate: 1.5, gain: 0.6 }); hud.say('Locked. It wants a small key.'); };
    M('safe').locked = () => !e.has('open:safe'); M('safe').onLocked = () => { a.play('clack', this.at('safe')); hud.say('Locked. Four digits.'); };
    for (const s of this.data.order) { const m = p.paintings[s], prev = m.onMove; m.onMove = (v, d) => { prev(v, d); if (Math.abs(v) > 0.7) e.perform('painting.' + s); }; }
    for (const [s, m] of Object.entries(p.paintings)) m.label = () => `Painting of ${/^[aeiou]/.test(s) ? 'an' : 'a'} ${s}`;

    const hs = p.items.handset; hs.onGrab = () => this.liftPhone(); hs.onRelease = () => { this.call?.stop(); this.call = null; this.callT = 0; a.play('clack', this.phonePos(), { gain: 0.5 }); };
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
    for (const k of '1234567890CE') ix.buttons.get('safe' + k)!.enabled = () => Math.abs(M('safe').value) < 0.4;

    this.world.rain.onThunder = (delay, power) => a.play('thunder', [-2, 3, -9], { gain: power * (this.settings.reduceSudden ? 0.35 : 0.9), delay, rate: 0.8 + Math.random() * 0.3, muffle: 900 });
  }
  private phonePos() { return new THREE.Vector3(L.stand.x + 0.06, L.stand.h + 0.08, L.stand.zPhone); }
  private deckPos() { return new THREE.Vector3(L.niche.x, L.niche.y0 + 0.08, 2.55); }
  override step() { this.audio.play('step', this.feet(), { gain: this.pos.z > 2.7 && this.pos.x < 1.35 ? 0.35 : 0.2, rate: 0.9 + Math.random() * 0.25 }); }

  // ---------- telephone ----------
  private liftPhone() {
    const a = this.audio, e = this.engine; this.ringing = false; this.ring?.stop(); this.ring = null; a.play('click', this.phonePos(), { gain: 0.6 });
    if (this.phase === 'hall') { this.end614('answered'); return; }
    if (!this.heard) {
      this.call = a.play('call', this.phonePos(), { voice: true, gain: 1.5 });
      this.after(0.9, () => { if (this.props.items.handset.state === 'held') { this.hud.say('Check the reservation.', 'Recorded voice', 2.9); this.hud.say('They gave you the wrong night.', 'Recorded voice', 2.8, true); } });
      this.callT = 6.6; e.perform('phone.answer');
    } else this.after(0.8, () => { if (this.props.items.handset.state === 'held') this.hud.say('No dial tone. Somebody is breathing. They sound like you.'); });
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
      if (this.engine.has('open:safe') && this.code === [...this.data.code].reverse().join('') && this.engine.perform('shaft.open')) { this.code = ''; this.msg = { t: 3, text: 'dOnE' }; }
      else if (this.code === this.data.code) { this.code = ''; this.msg = { t: 3, text: 'OPEn' }; this.engine.perform('safe.open'); }
      else if (this.code) { this.code = ''; this.msg = { t: 1.2, text: 'Err' }; a.play('bad', p, { gain: 0.5 }); if (++this.wrong % 3 === 0) { this.lockout = 8; this.hud.say('Three wrong codes. The keypad has locked itself for a moment.'); } }
    } else if (this.code.length < 4) this.code += k;
  }

  // ---------- tape ----------
  private playTape() {
    const a = this.audio; if (!this.loaded) { a.play('click', this.deckPos()); this.hud.say('There is no tape in it.'); return; }
    if (this.tapeT >= 0) return;
    a.play('latch', this.deckPos(), { gain: 0.8 }); a.play('tape', this.deckPos(), { voice: true, gain: 1.5, delay: 0.3 }); this.tapeT = 0; this.tapeCue = 0;
  }
  private static readonly TAPE: [number, string][] = [[1.6, 'If you are hearing this, it worked. Or it did not, and you are me again.'], [7.1, 'I stayed in this room. I got out. And then I woke up in it.'], [12.1, 'The clock. The mirror. The paintings. I left them for you, because I know how you think.'], [18.8, 'The door will take your card now. Go. And listen to me.'], [23.8, 'Whatever you do, do not trust the number on the next door.']];

  // ---------- what each puzzle result does ----------
  protected react(a: Action, silent: boolean) {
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
      case 'shaft.open': open('shaft', M('shaft').max); if (!silent) { au.play('slide', [3.6, 1, 3.7], { gain: 0.9, rate: 0.5 }); this.world.flickerLights(2, 0.8); this.after(0.7, () => this.hud.say('Behind the coats, something heavy slides aside. Cold air.')); } break;
      case 'shaft.leave': if (!silent) { au.play('metal', [3.9, 1, 3.7]); this.hud.say('A ladder, going down. Someone has scratched numbers on every rung. They all say 614. Then one says 613.'); this.leaveBy('service', 3.4); } break;
      default: if (a.id.startsWith('painting.') && !silent) { const s = a.id.slice(9) as keyof typeof this.data.numbers; this.hud.say(`Behind the painting, in dark red: ${this.data.numbers[s]}.`); }
    }
  }
  private enterHall() { this.phase = 'hall'; this.hallT = 0; this.audio.play('drone', null, { gain: 0.6 }); }
  private end614(ending: 'answered' | 'walked') {
    if (this.phase !== 'hall') return; this.ringing = ending === 'walked';
    if (ending === 'answered') {
      this.phase = 'over'; this.call = this.audio.play('desk', this.phonePos(), { voice: true, gain: 1.6 }); const c = (t: number, s: string) => this.after(t, () => this.hud.say(s, 'Front desk', 2.4)); c(0.9, 'Front desk.'); c(2.5, 'Welcome back.'); c(4.6, 'Your room is ready.'); c(7.2, 'Room six fourteen.'); this.after(7.2, () => { this.world.target.room = [0, 0, 0, 1]; }); this.leaveBy('answered', 10.4);
    } else { this.phase = 'over'; this.hud.say('Every door is the same door.'); this.after(1.6, () => { this.fadeTo = 1; }); this.after(4, () => this.hud.say('You wake. Thunder. The telephone is ringing.')); this.after(7.5, () => { this.ringing = false; this.ring?.stop(); }); this.leaveBy('walked', 6); }
  }
  private leaveBy(route: string, delay: number) { this.ringing = false; this.finish(route, delay); }
  protected override epilogue(route: string) { return [route === 'answered' ? 'You answered. They knew your name before you said it.' : route === 'walked' ? 'You did not answer. It rang all the way down the hall.' : 'You climbed down. It was a long way. At the bottom there was a door, and the light under it was the colour of an arcade.']; }
  // ---------- lights ----------
  private lamp(k: string) { this.lamps[k] = !this.lamps[k]; this.audio.play('click', null, { gain: 0.25 }); this.applyLamps(); this.autosave(); }
  private applyLamps() { this.world.target.room = [this.lamps.bed ? 1 : 0, this.lamps.room ? 1 : 0, this.lamps.bath ? 1 : 0, 1]; }

  protected override introRows(): Row[] {
    const r: Row[] = [{ label: 'New variation: same room, new secrets', act: () => void this.app.go('room614', newSeed()) }, { label: 'Daily mystery', act: () => void this.app.go('room614', dailySeed()) }];
    if (this.data.seed) r.push({ label: 'The original case', act: () => { this.save.clearGame('room614'); void this.app.go('room614'); } }); return r;
  }
  protected override hintOutside() { if (this.phase === 'hall') this.say('The telephone behind you is ringing. The hallway goes on without it.', 'Your choice'); }
  protected override saveExtra() { return { clock: this.clockTouched ? this.clock : -1, lamps: { ...this.lamps }, loaded: this.loaded }; }
  protected override loadExtra(x: Record<string, unknown>) {
    if (typeof x.clock === 'number' && x.clock >= 0) { this.clock = x.clock; this.clockTouched = true; } Object.assign(this.lamps, x.lamps ?? {}); this.applyLamps();
    if (x.loaded) { this.loaded = true; this.props.tapeInside.visible = true; }
  }
  override applySettings() { this.world.rain.reduceFlash = this.settings.reduceFlash; }
  override stress() { return this.phase === 'hall' ? 0.9 : super.stress() * 0.8; }
  override beats(): Beat[] {
    const au = this.audio, eye = () => this.cam.getWorldPosition(new THREE.Vector3()), shut = () => Math.abs(this.mover('exit').value) < 0.1 && this.pos.z < 5.6, door = [2.2, 1.3, 5.9];
    const behind = () => { const y = this.viewYaw(); return eye().add(new THREE.Vector3(Math.sin(y) * 0.4, 0, Math.cos(y) * 0.4)); };
    return [
      { id: 'knock', when: shut, run: () => { au.play('knock', door, { gain: 1.4 }); this.after(3.5, () => { au.play('knock', door, { gain: 1.6, rate: 0.8 }); this.hud.say('Somebody is knocking. Three times. Then three times more, slower.'); }); } },
      { id: 'handle', scare: true, when: shut, run: () => { for (let i = 0; i < 3; i++) au.play('rattle', door, { gain: 0.9, rate: 0.7, delay: i * 0.45 }); au.play('slam', door, { gain: 1.1, delay: 1.9 }); this.after(1.9, () => { this.show.shake(1, 0.5); this.hud.say('Somebody tried the handle of your door. It is quiet again.'); }); } },
      { id: 'lights', scare: true, run: () => { this.world.flickerLights(9, 2.6); au.play('drone', null, { gain: 0.5 }); au.play('whisper', behind(), { gain: 0.8, delay: 1.3 }); this.after(2.9, () => this.hud.say('The lights come back. For a moment you were sure somebody said your name.')); } },
      { id: 'above', run: () => { for (let i = 0; i < 6; i++) au.play('step', [-2 + i * 0.7, 2.9, 0.5 + i * 0.3], { gain: 1, rate: 0.7, muffle: 500, delay: i * 0.7 }); au.play('slam', [2, 2.9, 2.2], { gain: 0.8, muffle: 450, delay: 4.6 }); this.after(4.8, () => { this.show.shake(0.5, 0.4); this.hud.say('Something heavy is dropped in the room above. This is the top floor.'); }); } },
      { id: 'thunder', scare: true, run: () => { au.play('thunder', [0, 3, -6], { gain: 1.5 }); this.world.flickerLights(9, 1.2); this.show.shake(1.2, 1.4); } },
    ];
  }
  protected override award() { return this.wrong > 3 ? `The Safecracker. ${this.wrong} wrong codes. The keypad has filed a complaint.` : ''; }
  protected opened(from: GameSave | null, xr: boolean) {
    this.score = 'dread';
    if (this.engine.has('escaped')) this.phase = 'hall';
    this.audio.play('rain', [0, 1.6, -2.7], { loop: true, gain: 0.55 }); this.audio.play('air', [2.2, 2.6, 2.4], { loop: true, gain: 0.16 });
    if (!this.heard && this.phase === 'play') this.after(2.2, () => { if (!this.heard) this.ringing = true; });
    if (!from) this.after(4.5, () => { if (!this.engine.has('know:reservation')) this.hud.say(xr ? 'Grip or pinch to take things. The telephone is ringing.' : 'Look around with the mouse. Click to take, press or open. The telephone is ringing.'); });
  }
  protected override titleCam(t: number) { this.cam.position.set(1.15 + Math.sin(t * 0.05) * 0.12, 1.55, 1.85); this.cam.rotation.set(-0.09, 0.72 + Math.sin(t * 0.07) * 0.05, 0, 'YXZ'); }

  /** Photographs in the case are real pictures of these rooms. tools/photos.mjs calls this and saves them. */
  takePhotographs() {
    const c = new THREE.PerspectiveCamera(50, this.r.domElement.width / this.r.domElement.height, 0.05, 30), w = this.world, p = this.props;
    const put = (id: 'photo' | 'photo2', cv: HTMLCanvasElement) => { const m = p.items[id].obj.children[0] as THREE.Mesh, t = texture(cv); (m.material as THREE.MeshStandardMaterial).map = t; return t; };
    this.app.dark(0); const out: string[] = [];
    const shoot = (eye: number[], at: number[], fov: number) => { c.fov = fov; c.updateProjectionMatrix(); c.position.fromArray(eye); c.lookAt(at[0], at[1], at[2]); w.hallOpen = eye[2] > 5; w.update(0, c.position); this.r.render(this.scene, c); return this.r.domElement; };
    const ex = this.r.toneMappingExposure; this.r.toneMappingExposure = ex * 3.2; const a = put('photo', photograph(shoot([2.05, 1.5, 7.75], [2.2, 1.18, 5.8], 62), 1, true)); out.push((a.image as HTMLCanvasElement).toDataURL('image/jpeg', 0.9));
    this.r.toneMappingExposure = ex; p.photoInFrame.visible = true; const pm = p.photoInFrame.material as THREE.MeshStandardMaterial; pm.map = a; const boost = w.target.room.slice(); w.target.room = [1.6, 2.4, 1, 1]; w.update(0, c.position);
    const b2 = put('photo2', photograph(shoot([0.62, 1.56, 1.55], [L.frame.x, 1.56, 2.5], 42), 1)); out.push((b2.image as HTMLCanvasElement).toDataURL('image/jpeg', 0.9)); p.photoInFrame.visible = false; w.target.room = boost; w.hallOpen = false; return out;
  }

  // ---------- frame ----------
  protected frame(dt: number, eye: THREE.Vector3) {
    const p = this.props, e = this.engine, h = this.desktop.hand;
    // torch
    const uv = p.items.uv, lit = this.torchOn && (uv.state === 'held' || uv.state === 'world') ? 1 : 0; uv.obj.updateWorldMatrix(true, false); const dir = new THREE.Vector3(0, 0, -1).transformDirection(uv.obj.matrixWorld), tp = new THREE.Vector3(0, 0, -0.07).applyMatrix4(uv.obj.matrixWorld);
    // On the desktop the torch sits low and to the right, so aim its beam at whatever the crosshair is on.
    if (!this.inXR && h.held === uv) dir.copy(h.origin).addScaledVector(h.dir, Math.max(0.7, this.ix.physics.sight(h.origin, h.dir, 5))).sub(tp).normalize();
    p.torch.position.copy(tp); p.torch.target.position.copy(tp).add(dir); p.torch.intensity = lit * 16; p.uv.pos.value.copy(tp); p.uv.dir.value.copy(dir); p.uv.on.value = lit; this.lens.color.set(lit ? '#b9a2ff' : '#241a40');
    // world
    this.drawClock(); this.props.safeFace.draw(this.lockout > 0 ? '----' : this.msg.t > 0 ? this.msg.text : this.code || (e.has('open:safe') ? '' : '-'), '#7dffb0'); const u = p.tv.uniforms; u.uTime.value = this.elapsed; u.uOn.value += ((this.tvOn ? 1 : 0) - u.uOn.value) * Math.min(1, dt * 8);
    this.world.hallOpen = this.mover('exit').value !== 0; this.world.update(dt, eye);
  }
  protected tick(dt: number, eye: THREE.Vector3) {
    const p = this.props, e = this.engine, au = this.audio;
    if (this.clockTouched && this.clock === clockMinutes(this.data.time)) { this.clockHold += dt; if (this.clockHold > 0.9) e.perform('clock.set'); }
    if (this.msg.t > 0) this.msg.t -= dt; if (this.lockout > 0) this.lockout -= dt;
    if (this.callT > 0) { this.callT -= dt; if (this.callT <= 0 || p.items.handset.state !== 'held') { const done = this.callT <= 0; this.callT = 0; if (done || this.elapsed > 0) this.heard = done || this.heard; if (!done) this.after(3, () => { if (!this.heard) this.ringing = true; }); } }
    if (this.ringing) { this.ringT -= dt; if (this.ringT <= 0) { this.ringT = 4; this.ring = au.play('ring', this.phonePos(), { gain: this.settings.reduceSudden ? 0.4 : 0.8 }); } p.items.handset.obj.rotation.z = p.items.handset.state === 'home' && this.ringT > 2.1 ? Math.sin(this.elapsed * 90) * 0.012 : p.items.handset.state === 'home' ? 0 : p.items.handset.obj.rotation.z; }
    if (this.tapeT >= 0) {
      this.tapeT += dt; for (const r of p.reels) r.rotation.y += dt * 3; const cue = Game.TAPE[this.tapeCue]; if (cue && this.tapeT > cue[0]) { this.tapeCue++; const next = Game.TAPE[this.tapeCue]; this.hud.say(cue[1], 'Your own voice', (next ? next[0] : 28.4) - cue[0]); }
      if (this.tapeT > 28.6) { this.tapeT = -1; au.play('latch', this.deckPos()); e.perform('tape.play'); }
    }
    // ultraviolet on the mirror
    if (p.uv.on.value && !e.has('know:order') && tpNear(p.uv.pos.value)) {
      let all = true; p.symbols.forEach((m, i) => { const c = m.getWorldPosition(new THREE.Vector3()), d = c.sub(p.uv.pos.value), l = d.length(); if (l < 3 && d.divideScalar(l).dot(p.uv.dir.value) > 0.955) p.uv.seen[i].value = Math.min(1, p.uv.seen[i].value + dt * 2.2); if (p.uv.seen[i].value < 1) all = false; }); if (all) e.perform('mirror.reveal');
    }
    if (eye.z > 6.05 && this.phase === 'play' && e.has('open:exit')) { e.perform('exit.leave'); }
    if (e.has('open:shaft') && this.phase === 'play' && eye.x > 3.3 && eye.z > 3.35 && eye.z < 4.1) e.perform('shaft.leave');
    if (this.phase === 'hall') {
      this.hallT += dt; const was = this.hallT - dt, on = (t: number) => was < t && this.hallT >= t, H = this.world.target.hall;
      if (on(0.8)) this.hud.say('Every door says 614.'); if (on(3.5)) { this.ringing = true; this.ringT = 0; } if (on(5)) this.hud.say('Behind you, the telephone is ringing again.');
      if (on(9)) { H[2] = 0; au.play('clack', [9, 2, 7], { gain: 0.8, rate: 0.5 }); } if (on(15)) { H[1] = 0.12; au.play('clack', [6, 2, 7], { gain: 0.9, rate: 0.5 }); }
      if (Math.abs(eye.x - 2.2) > 5.2 && eye.z > 5.9) this.end614('walked');
    }
    this.footT -= dt; if (this.footT < 0) { this.footT = 45 + Math.random() * 60; const s = Math.random() < 0.5 ? -1 : 1; for (let i = 0; i < 9; i++) au.play('step', [2.2 - s * (4 - i), 0.2, 7], { gain: 0.5, muffle: 380, delay: i * 0.62 }); } // someone in the hall
  }
}
const tpNear = (p: THREE.Vector3) => p.x < 1.4 && p.z > 2.6 && p.z < 5.8;
