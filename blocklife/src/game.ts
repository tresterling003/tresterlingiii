// Game: owns the renderer, the loop, the world, the player and the HUD.
import * as THREE from 'three';
import { globals, makeVoxelMaterials } from './engine/materials';
import { Sky } from './engine/sky';
import { Input, type Action } from './engine/input';
import { TouchControls } from './engine/touch';
import { Player, EYE } from './engine/player';
import { newHit, raycast } from './engine/raycast';
import { World } from './world/world';
import { B, BLOCKS } from './world/blocks';
import { CS, WH } from './world/constants';
import { createGenerator } from './gen';
import type { WorldMode } from './gen/types';
import { Hud, type HotbarItem } from './ui/hud';
import { blockIcon } from './ui/icons';
import { LoadingScreen, PauseMenu } from './ui/overlays';
import { isTouch, loadSettings, qualityProfile, saveSettings, type Settings } from './save/settings';

export interface WorldConfig {
  id: string;
  name: string;
  mode: WorldMode;
  seed: string;
  creative: boolean;
}

const STEP = 1 / 60;
const REPEAT_FIRST = 0.32;
const REPEAT_NEXT = 0.2;

type Item = { kind: 'block'; id: number } | null;

export class Game {
  readonly app: HTMLElement;
  readonly settings: Settings;
  renderer!: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sky = new Sky();
  mats = makeVoxelMaterials(true);
  world: World | null = null;
  readonly player = new Player();
  readonly input: Input;
  readonly touch: TouchControls | null;
  readonly hud: Hud;
  readonly loading: LoadingScreen;
  readonly pause: PauseMenu;
  cfg: WorldConfig | null = null;

  state: 'idle' | 'loading' | 'playing' | 'paused' = 'idle';
  private lastT = 0;
  private acc = 0;
  time = 0;
  hours = 9;
  day = 1;
  readonly hit = newHit();
  private highlight: THREE.LineSegments;
  hotbar: Item[] = [];
  sel = 0;
  private hotbarDirty = true;
  private repeatT = 0;
  private repeating: 'build' | 'break' | null = null;
  private spawn = { x: 256, y: 60, z: 256, yaw: 0 };
  /** Reach in blocks (6 m; Long Arms extends it). */
  reach = 12;
  private placedSpawn = false;
  // perf
  private fpsFrames = 0;
  private fpsTime = 0;
  private fpsWorst = 0;
  fps = 60;
  private lowFpsTime = 0;
  frameMs = 0;
  private profile = qualityProfile('high');
  private renderedWhilePaused = false;
  private moveIn = { fwd: 0, right: 0, jump: false, down: false };

  constructor(app: HTMLElement) {
    this.app = app;
    this.settings = loadSettings();
    THREE.ColorManagement.enabled = false;
    this.profile = qualityProfile(this.settings.quality);
    this.createRenderer();
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.1, 2000);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.sky.group);
    this.sky.setTime(this.hours);

    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.highlight = new THREE.LineSegments(hlGeo, new THREE.LineBasicMaterial({ color: 0x1b2438, transparent: true, opacity: 0.55 }));
    this.highlight.visible = false;
    this.scene.add(this.highlight);

    this.input = new Input(this.renderer.domElement);
    this.input.onAction = (a) => this.action(a);
    this.input.onLockChange = (locked) => {
      if (!locked && this.state === 'playing' && !isTouch) this.setPaused(true);
    };
    if (isTouch) document.body.classList.add('is-touch');
    this.touch = isTouch ? new TouchControls(app) : null;
    if (this.touch) this.touch.onAction = (a) => this.action(a);
    this.hud = new Hud(app);
    this.hud.onSlot = (i) => this.selectSlot(i);
    this.hud.onButton = (b) => this.action(b as Action);
    this.hud.setVisible(false);
    this.loading = new LoadingScreen(app);
    this.pause = new PauseMenu(app);
    this.pause.onResume = () => this.setPaused(false);
    this.pause.onQuit = () => this.setPaused(false);
    this.pause.onSettingsChange = (k) => this.applySetting(k);

    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.setPaused(true);
    });
    this.resize();
    this.applyQuality();
    this.defaultHotbar();
    requestAnimationFrame(this.frame);
  }

  private createRenderer(): void {
    const canvas = document.createElement('canvas');
    canvas.id = 'gl';
    canvas.tabIndex = 0;
    this.app.prepend(canvas);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.profile.antialias,
      powerPreference: 'high-performance',
      stencil: false,
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0x8fd0ff);
    this.renderer.info.autoReset = true;
  }

  private resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(this.profile.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderedWhilePaused = false;
  };

  applyQuality(): void {
    this.profile = qualityProfile(this.settings.quality);
    this.renderer.setPixelRatio(this.profile.pixelRatio);
    this.resize();
    const old = this.mats;
    this.mats = makeVoxelMaterials(this.profile.patterns);
    this.world?.setMaterials(this.mats);
    old.opaque.dispose();
    old.trans.dispose();
    const view = this.profile.viewChunks * CS;
    this.world?.setViewDistance(view);
    globals.uFogFar.value = view - 12;
    globals.uFogNear.value = view * 0.5;
  }

  private applySetting(k: keyof Settings): void {
    saveSettings(this.settings);
    if (k === 'quality') this.applyQuality();
    this.renderedWhilePaused = false;
  }

  private defaultHotbar(): void {
    const ids = [B.GRASS, B.DIRT, B.STONE, B.PLANKS, B.LOG, B.GLASS, B.PLASTER, B.BRICK, B.LAMP];
    this.hotbar = ids.map((id) => ({ kind: 'block' as const, id }));
    this.hotbarDirty = true;
  }

  // ---------- world lifecycle ----------

  async start(cfg: WorldConfig): Promise<void> {
    this.cfg = cfg;
    this.state = 'loading';
    this.loading.show('Building your world…');
    this.hud.setVisible(false);
    this.touch?.setVisible(false);
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    const gen = createGenerator(cfg.seed, cfg.mode);
    this.spawn = gen.spawn();
    this.world = new World(cfg.seed, cfg.mode, this.mats);
    this.world.setViewDistance(this.profile.viewChunks * CS);
    this.scene.add(this.world.group);
    this.player.setPos(this.spawn.x, this.spawn.y + 0.01, this.spawn.z);
    this.player.yaw = this.spawn.yaw;
    this.player.pitch = -0.12;
    this.player.flying = false;
    this.player.frozen = true;
    this.placedSpawn = false;
    this.loadStart = performance.now();
  }

  loadStart = 0;
  loadMs = 0;

  private finishLoading(): void {
    this.state = 'playing';
    this.loadMs = performance.now() - this.loadStart;
    this.loading.hide();
    this.hud.setVisible(true);
    this.touch?.setVisible(true);
    this.player.frozen = false;
    this.hotbarDirty = true;
    if (!isTouch) this.hud.toast('Click to look around · WASD to move · Left click build · Right click break', '', 4200);
    else this.hud.toast('Left thumb moves · drag right side to look', '', 3600);
  }

  setPaused(p: boolean): void {
    if (p && this.state === 'playing') {
      this.state = 'paused';
      this.input.exitLock();
      this.touch?.reset();
      this.pause.show(this.settings, this.cfg?.name ?? 'World', this.cfg?.mode === 'city' ? 'Modern City' : 'Startup Plot');
      this.renderedWhilePaused = false;
    } else if (!p && this.state === 'paused') {
      this.state = 'playing';
      this.pause.hide();
      this.lastT = performance.now();
      if (!isTouch) this.input.requestLock();
    }
  }

  // ---------- actions ----------

  private action(a: Action): void {
    if (a === 'pause') {
      if (this.state === 'playing') this.setPaused(true);
      else if (this.state === 'paused') this.setPaused(false);
      return;
    }
    if (this.state !== 'playing') return;
    if (a.startsWith('slot') && a !== 'slotNext' && a !== 'slotPrev') {
      this.selectSlot(Number(a.slice(4)));
      return;
    }
    switch (a) {
      case 'slotNext':
        this.selectSlot((this.sel + 1) % 9);
        break;
      case 'slotPrev':
        this.selectSlot((this.sel + 8) % 9);
        break;
      case 'build':
        this.doBuild();
        this.repeating = 'build';
        this.repeatT = REPEAT_FIRST;
        break;
      case 'break':
        this.doBreak();
        this.repeating = 'break';
        this.repeatT = REPEAT_FIRST;
        break;
      case 'fly':
        this.player.flying = !this.player.flying;
        this.player.vy = 0;
        this.hud.toast(this.player.flying ? 'Flying on (Space up, Shift down)' : 'Flying off');
        break;
      default:
        break;
    }
  }

  selectSlot(i: number): void {
    if (i < 0 || i > 8) return;
    this.sel = i;
    this.hotbarDirty = true;
  }

  /** Place the selected block against the targeted face. */
  private doBuild(): boolean {
    const w = this.world;
    const item = this.hotbar[this.sel];
    if (!w || !this.hit.hit || !item) return false;
    const x = this.hit.x + this.hit.nx;
    const y = this.hit.y + this.hit.ny;
    const z = this.hit.z + this.hit.nz;
    if (y < 1 || y >= WH) return false;
    const cur = w.getBlock(x, y, z);
    if (cur !== B.AIR && cur !== B.WATER) return false;
    if (BLOCKS[item.id].solid && this.player.overlapsCell(x, y, z)) return false;
    w.setBlock(x, y, z, item.id);
    return true;
  }

  private doBreak(): boolean {
    const w = this.world;
    if (!w || !this.hit.hit) return false;
    const b = w.getBlock(this.hit.x, this.hit.y, this.hit.z);
    if (!BLOCKS[b] || BLOCKS[b].breakable === false) return false;
    w.setBlock(this.hit.x, this.hit.y, this.hit.z, B.AIR);
    return true;
  }

  // ---------- frame loop ----------

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, this.lastT ? (now - this.lastT) / 1000 : 0.016);
    this.lastT = now;
    const t0 = performance.now();
    this.time += dt;
    globals.uTime.value = this.time;
    const w = this.world;

    if (this.state === 'loading' && w) {
      w.update(this.spawn.x, this.spawn.z, 64);
      const r = w.readiness(this.spawn.x, this.spawn.z, Math.min(112, this.profile.viewChunks * CS));
      this.loading.set(r.total ? r.ready / r.total : 0, `Building your world… ${r.ready}/${r.total}`);
      if (!this.placedSpawn && w.isLoaded(Math.floor(this.spawn.x), Math.floor(this.spawn.z))) {
        this.placeAtSurface(this.spawn.x, this.spawn.z);
        this.placedSpawn = true;
      }
      if (r.total && r.ready >= r.total && this.placedSpawn) this.finishLoading();
      this.updateCamera(1);
      this.sky.update(dt, this.camera.position);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.state === 'paused') {
      if (!this.renderedWhilePaused) {
        this.renderer.render(this.scene, this.camera);
        this.renderedWhilePaused = true;
      }
      return;
    }
    if (this.state !== 'playing' || !w) {
      this.sky.update(dt, this.camera.position);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Look
    const sens = 0.0022 * this.settings.sensitivity;
    const tsens = 0.0048 * this.settings.sensitivity;
    let ldx = this.input.lookDX * sens;
    let ldy = this.input.lookDY * sens;
    this.input.lookDX = this.input.lookDY = 0;
    if (this.touch) {
      ldx += this.touch.lookDX * tsens;
      ldy += this.touch.lookDY * tsens;
      this.touch.lookDX = this.touch.lookDY = 0;
    }
    const p = this.player;
    p.yaw -= ldx;
    p.pitch -= this.settings.invertY ? -ldy : ldy;
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch));

    // Move
    const mi = this.moveIn;
    mi.fwd = Math.max(-1, Math.min(1, this.input.fwd + (this.touch ? this.touch.fwd : 0)));
    mi.right = Math.max(-1, Math.min(1, this.input.right + (this.touch ? this.touch.right : 0)));
    mi.jump = this.input.jumpHeld || (this.touch?.jumpHeld ?? false);
    mi.down = this.input.downHeld || (this.touch?.downHeld ?? false);
    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < 6) {
      p.tick(STEP, mi, w, 1);
      this.acc -= STEP;
      steps++;
    }
    if (steps === 6) this.acc = 0;
    p.smooth(dt);
    this.updateCamera(this.acc / STEP);

    w.update(p.x, p.z, 6);
    this.pick();

    // Hold-to-repeat build/break
    const holdB = this.input.holdBuild || (this.touch?.holdBuild ?? false);
    const holdK = this.input.holdBreak || (this.touch?.holdBreak ?? false);
    if (this.repeating === 'build' && holdB) {
      this.repeatT -= dt;
      if (this.repeatT <= 0) {
        this.doBuild();
        this.repeatT = REPEAT_NEXT;
      }
    } else if (this.repeating === 'break' && holdK) {
      this.repeatT -= dt;
      if (this.repeatT <= 0) {
        this.doBreak();
        this.repeatT = REPEAT_NEXT;
      }
    } else this.repeating = null;

    this.updateHud();
    this.sky.update(dt, this.camera.position);
    this.renderer.render(this.scene, this.camera);
    this.frameMs = performance.now() - t0;
    this.perf(dt);
  };

  private placeAtSurface(x: number, z: number): void {
    const w = this.world!;
    let y = WH - 1;
    while (y > 0 && !w.isSolid(Math.floor(x), y, Math.floor(z))) y--;
    this.player.setPos(x, y + 1.001, z);
  }

  private updateCamera(alpha: number): void {
    const p = this.player;
    const x = p.px + (p.x - p.px) * alpha;
    const y = p.py + (p.y - p.py) * alpha;
    const z = p.pz + (p.z - p.pz) * alpha;
    this.camera.position.set(x, y + EYE + p.stepOffset, z);
    this.camera.rotation.set(p.pitch, p.yaw, 0);
  }

  private probe = (x: number, y: number, z: number): number => {
    const b = this.world!.getBlock(x, y, z);
    return b === B.AIR || b === B.WATER ? 0 : b;
  };

  private pick(): void {
    const p = this.player;
    const cp = Math.cos(p.pitch);
    const dx = -Math.sin(p.yaw) * cp;
    const dy = Math.sin(p.pitch);
    const dz = -Math.cos(p.yaw) * cp;
    const c = this.camera.position;
    raycast(this.probe, c.x, c.y, c.z, dx, dy, dz, this.reach, this.hit);
    this.highlight.visible = this.hit.hit;
    if (this.hit.hit) this.highlight.position.set(this.hit.x + 0.5, this.hit.y + 0.5, this.hit.z + 0.5);
  }

  private updateHud(): void {
    if (this.hotbarDirty) {
      this.hotbarDirty = false;
      const items: HotbarItem[] = this.hotbar.map((it) =>
        it ? { icon: blockIcon(it.id), name: BLOCKS[it.id].name } : { icon: '', name: 'Empty' },
      );
      this.hud.setHotbar(items, this.sel);
    }
    this.hud.setMoney(0, true);
    this.hud.setClock(this.hours, this.day);
    this.hud.setNeeds([100, 100, 100, 100], false);
    this.hud.setPower(0, 0, 0, false);
    this.touch?.setFlyState(true, this.player.flying);
  }

  private perf(dt: number): void {
    this.fpsFrames++;
    this.fpsTime += dt;
    if (dt > this.fpsWorst) this.fpsWorst = dt;
    if (this.fpsTime >= 0.5) {
      this.fps = this.fpsFrames / this.fpsTime;
      if (this.settings.showFps) {
        const info = this.renderer.info.render;
        const mc = this.world?.meshCounts();
        this.hud.setFps(
          `${this.fps.toFixed(0)} fps  worst ${(this.fpsWorst * 1000).toFixed(0)}ms\n` +
            `cpu ${this.frameMs.toFixed(1)}ms  draws ${info.calls}\n` +
            `tris ${(info.triangles / 1000).toFixed(0)}k  chunks ${mc?.visible}/${mc?.chunks}`,
        );
      } else this.hud.setFps(null);
      // Auto-drop to Low if fps stays under 45.
      if (this.fps < 45 && this.settings.quality !== 'low' && !this.settings.autoLowered) {
        this.lowFpsTime += this.fpsTime;
        if (this.lowFpsTime > 6) {
          this.settings.quality = 'low';
          this.settings.autoLowered = true;
          saveSettings(this.settings);
          this.applyQuality();
          this.hud.toast('Graphics set to Low for smoother play (change in Settings)', '', 4000);
        }
      } else this.lowFpsTime = 0;
      this.fpsFrames = 0;
      this.fpsTime = 0;
      this.fpsWorst = 0;
    }
  }
}
