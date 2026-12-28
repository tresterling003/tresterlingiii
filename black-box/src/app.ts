import * as THREE from 'three';
import { ROOMS, info, unlocked, CHAPTERS } from './core/rooms';
import { leftRoom, MEMORY, newNight, type NightSave } from './core/night';
import { SaveFile, type Settings } from './core/save';
import { Audio3D } from './engine/audio';
import { Desktop } from './engine/desktop';
import type { Interactions } from './engine/interact';
import type { Nav } from './engine/nav';
import { XRInput } from './engine/xr';
import { Film } from './film';
import { isShared } from './room614/textures';
import { load } from './rooms/load';
import type { Shell } from './shell';
import type { Hud } from './ui/hud';
import { Vortex } from './vortex';

/** The visit: one renderer, one headset session, one set of hands. Rooms come and go inside it, so changing room never leaves VR. */
export class App {
  readonly save = new SaveFile(); readonly audio = new Audio3D(); readonly settings: Settings; readonly desktop: Desktop; readonly xr: XRInput;
  readonly base = import.meta.env.BASE_URL; room: Shell | null = null; xrReady = false; busy = false; readonly devMode: boolean;
  /** Cabinets that were awake at the last visit to the arcade, and whether anybody has said hello yet. */
  known: string[] | null = null; greeted = false;
  /** Room 614 can be shuffled. */
  seed: string | null = null;
  private black: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private lobby = new THREE.Scene(); readonly vortex = new Vortex(); private film: Film | null = null;
  constructor(readonly r: THREE.WebGLRenderer, readonly cam: THREE.PerspectiveCamera, readonly hud: Hud, readonly q: URLSearchParams) {
    this.settings = this.save.loadSettings(); this.devMode = import.meta.env.DEV || q.has('dev');
    this.desktop = new Desktop(cam, r.domElement); this.xr = new XRInput(r, cam);
    this.black = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: '#000', side: THREE.BackSide, transparent: true, opacity: 1, depthTest: false })); this.black.renderOrder = 998; cam.add(this.black, this.vortex.mesh);
    this.desktop.onKey = c => this.room?.key(c); this.desktop.onStep = this.xr.onStep = () => this.room?.step();
    this.desktop.onUnlock = () => { const g = this.room; if (g && g.phase !== 'done' && !g.inXR && !this.busy) g.pause(true); };
    this.xr.onMenu = () => { const g = this.room; if (g) g.pause(!g.paused); }; this.xr.onTray = () => { const g = this.room; if (g) this.xr.openTray(!g.ix.tray.visible); }; this.xr.onHint = () => { const g = this.room; if (g && !g.paused) g.hint(); };
    this.xr.panel = h => hud.point(h); hud.onClick = () => this.audio.play('tick', null, { gain: 0.25 });
  }
  dark(a: number) { this.black.material.opacity = a; this.black.visible = a > 0.002; }
  applySettings() {
    const s = this.settings, x = this.xr; this.audio.setVolume(s.volume); this.r.toneMappingExposure = 1.15 * s.brightness; this.audio.gentle = s.reduceSudden; this.hud.textSize = s.textSize; this.hud.captions = s.captions; document.body.classList.toggle('nocap', !s.captions); this.desktop.sensitivity = s.sensitivity;
    x.leftHanded = s.leftHanded; x.seated = s.seated; x.smooth = s.stickWalk; x.snap = s.snapTurn; x.vignette = s.vignette; this.room?.applySettings(); this.save.saveSettings(s);
  }
  attach(scene: THREE.Scene, pos: THREE.Vector3, nav: Nav, ix: Interactions, glove: THREE.Material) {
    this.desktop.attach(pos, nav, ix); this.xr.attach(scene, nav, ix, glove); this.hud.attach(scene);
    if (!this.r.xr.isPresenting) scene.add(this.cam);
  }
  /** The game being played right now, or null while in the arcade or in a single room. */
  night: NightSave | null = null;
  /** Starts the whole game from the top. */
  startNight() { const p = this.save.loadProfile(), n = newNight(this.settings.difficulty, p.nights?.length ? `night-${p.nights.length}` : null); this.save.clearNight(); this.save.saveNight(n); void this.go('prologue', null, n); }
  /** Back to wherever the player was: the street, the arcade between two games, or the middle of a game. */
  continueNight() { const n = this.save.loadNight(); if (!n) return; const r = ROOMS[n.at]?.id; void this.go(!n.intro ? 'prologue' : r && this.save.loadGame('night.' + r) ? r : 'arcade', null, n); }
  /** The player has just been pulled through the screen for the first time. */
  fellIn() { const n = this.save.loadNight(); if (!n) { void this.go('arcade'); return; } const next = { ...n, intro: true }; this.save.saveNight(next); void this.go('arcade', null, next); }
  /** Into the game that is next. */
  enterRoom() { const n = this.save.loadNight(); if (n) void this.go(ROOMS[n.at]?.id ?? 'arcade', null, n); }
  /** Starts being pulled through the machine. It ends by itself in the next room. */
  pull(tint = '#ff4ac8') { const s = this.settings; this.vortex.aim(this.cam.getWorldDirection(new THREE.Vector3()), tint, s.reduceFlash || (this.r.xr.isPresenting && s.vignette)); this.vortex.goal = 1; this.audio.play('suck', null, { gain: 0.8, rate: 1.7 }); }
  /** Out of a room and back to the arcade, where he is waiting. */
  onward(n: NightSave, route: string, seconds: number, hints: number, award: string) {
    const from = ROOMS[n.at].id, next = leftRoom({ ...n, eggs: this.save.loadNight()?.eggs ?? n.eggs }, route, seconds, hints); this.save.clearGame('night.' + from); this.save.saveNight(next);
    void this.go('arcade', null, next, [MEMORY[from], ...(award ? [`You were: ${award}`] : [])]);
  }
  private skip = false;
  /** Waits until the player has had time to read, or asks to go on. */
  private async read(chars: number, since: number) {
    const go = () => { this.skip = true; }; this.skip = false; addEventListener('pointerdown', go); addEventListener('keydown', go); this.hud.ready();
    while (!this.skip && performance.now() - since < 2500 + chars * 50) await new Promise(f => setTimeout(f, 50)); removeEventListener('pointerdown', go); removeEventListener('keydown', go);
  }
  /** Leaves this room and enters another. With a night, the next room starts by itself. */
  async go(id: string, seed: string | null = null, night: NightSave | null = null, story: string[] = []) {
    if (this.busy) return; this.busy = true; const old = this.room, t0 = performance.now();
    try {
      const part = CHAPTERS[id], kept = night || part ? this.save.loadGame((night ? 'night.' : '') + (part?.of ?? id)) : null, later = kept?.extra.chapter; if (night && !part && typeof later === 'string' && CHAPTERS[later]) id = later;
      if (!night && info(id) && !this.devMode && !this.q.has('test') && !unlocked(this.save.loadProfile(), part?.of ?? id)) id = 'arcade';
      if (old) { old.autosave(); old.phase = 'done'; old.paused = true; }
      this.desktop.enabled = false; this.xr.openTray(false); if (!night) document.exitPointerLock?.(); else if (!this.r.xr.isPresenting) this.desktop.lock(); this.hud.close(); this.hud.play(false); this.hud.clearCaptions(); this.hud.bag([]); this.hud.stat(''); this.audio.stopAll(); this.audio.suspend(false); const through = this.vortex.goal > 0, quiet = !!CHAPTERS[id] && !!story.length; if (through) this.vortex.level = 1; else this.dark(1);
      this.night = night; const known = info(id); this.hud.loading((through && !known) || quiet ? '' : known?.title ?? (night ? '' : 'The arcade'), story, night && known && !quiet ? `Room ${night.at + 1} of ${ROOMS.length}` : '', through); if (night?.at && story.length) this.audio.play('win', null, { gain: 0.35 }); await new Promise(f => setTimeout(f, 30));
      this.seed = id !== 'room614' ? null : this.night ? this.night.seed : seed ?? this.save.loadGame(id)?.seed ?? null;
      this.covered = !through; const next = await load(id, this, f => this.hud.progress(f)); this.covered = false;
      if (old) { this.room = null; this.free(old); }
      this.room = next; this.attach(next.scene, next.pos, next.nav, next.ix, next.mats.wire(new THREE.MeshStandardMaterial({ color: '#8d8371', roughness: 0.85 }), 'probe')); this.applySettings();
      if (story.length && !quiet) await this.read(story.join('').length, t0);
      if (!this.r.xr.isPresenting) { this.cam.fov = this.cam.aspect < 1 ? 88 : 70; this.cam.updateProjectionMatrix(); } // the last scene may have left it wide
      const go = this.night || CHAPTERS[id] ? this.save.loadGame(next.slot) : null; if (night || (old && go?.extra.chapter === id)) await next.begin(go); else if (this.r.xr.isPresenting) next.xrStarted(); else { this.cam.position.set(next.startAt.x, 1.62, next.startAt.z); next.intro(); }
      this.vortex.goal = 0; this.hud.loaded(); if (this.q.has('test') || import.meta.env.DEV) Object.assign(window, { __game: next, __THREE: THREE, __app: this });
    } catch (e) { this.covered = false; this.vortex.goal = this.vortex.level = 0; console.error(e); this.hud.fatal(`Could not open this room: ${(e as Error).message}`); }
    this.busy = false;
  }
  /** Gives memory back. Shared textures stay. */
  private free(g: Shell) {
    g.dispose(); this.lobby.add(this.xr.rig, this.cam);
    if (this.r.xr.isPresenting) this.xr.rig.add(this.cam);
    g.scene.environment?.dispose();
    g.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh && !(o as THREE.Sprite).isSprite) return; if (o.parent && this.loose(o)) return; m.geometry?.dispose(); for (const x of Array.isArray(m.material) ? m.material : [m.material]) { for (const v of Object.values(x ?? {})) if (v instanceof THREE.Texture && !isShared(v)) v.dispose(); x?.dispose(); } });
    g.mats.dispose();
  }
  /** Things that move on to the next room: hands, captions, the menu panel. */
  private loose(o: THREE.Object3D) { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData.keep) return true; return false; }
  async enterVR() {
    const xr = navigator.xr; if (!xr || this.r.xr.isPresenting) return; let s: XRSession;
    try { s = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] }); } catch (e) { this.hud.say('The headset did not start: ' + (e as Error).message); return; }
    void this.audio.start(this.base); this.xr.rig.add(this.cam);
    s.addEventListener('end', () => { this.xr.rig.remove(this.cam); this.room?.scene.add(this.cam); this.xr.openTray(false); this.hud.inXR = false; this.room?.xrEnded(); });
    await this.r.xr.setSession(s); this.r.xr.setFoveation(1); this.hud.inXR = true;
    const f = s as unknown as { supportedFrameRates?: Float32Array; updateTargetFrameRate(n: number): Promise<void> }; if (f.supportedFrameRates?.length) void f.updateTargetFrameRate([...f.supportedFrameRates].includes(90) ? 90 : 72).catch(() => {});
    this.room?.xrStarted();
  }
  /** A solid loading page is over the picture, so there is nothing to draw and loading gets the time instead. */
  private covered = false;
  frame(dt: number) {
    if (this.covered && !this.r.xr.isPresenting) return;
    const g = this.room, real = dt; this.vortex.update(dt); if (!g) { this.draw(this.lobby, real); return; }
    if (this.busy) { dt = 0; if (this.xr.hands.some(h => h.active && h.pressed)) this.skip = true; } g.update(dt); if (this.busy) this.dark(this.vortex.level > 0 ? 0 : 1); this.draw(g.scene, real);
  }
  /** Puts the picture together. Tests draw it plainly, because their computers have no graphics card. */
  draw(scene: THREE.Scene, dt: number, film = this.settings.film && !this.q.has('test')) { if (!film || this.r.xr.isPresenting || this.film?.tired) this.r.render(scene, this.cam); else (this.film ??= new Film(this.r)).render(scene, this.cam, dt); }
}
export { ROOMS };
