// Game: owns the renderer, the loop, the world, the player and the HUD.
import * as THREE from 'three';
import { globals, makeVoxelMaterials } from './engine/materials';
import { Sky } from './engine/sky';
import { Input, type Action } from './engine/input';
import { TouchControls } from './engine/touch';
import { Player, EYE } from './engine/player';
import { newHit, raycast } from './engine/raycast';
import { Builder } from './build/builder';
import { KITS } from './build/kits';
import {
  MATERIALS,
  TIER_NAMES,
  blockItem,
  fmtMoney,
  itemName,
  itemPrice,
  itemTier,
  kitItem,
  sameItem,
  type Item,
} from './build/items';
import { Economy } from './sim/economy';
import { Catalog, MatPopover, type CatEntry, type CatTab, type MatEntry, type TierInfo } from './ui/catalog';
import { Thumbs } from './ui/thumbs';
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

const START_MONEY = { city: 500, plot: 300 } as const;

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
  econ = new Economy(0, true);
  readonly builder: Builder;
  readonly thumbs = new Thumbs();
  readonly catalog: Catalog;
  readonly matPop: MatPopover;
  /** Material new kits are built from. */
  kitMat: number = B.PLASTER;
  /** Which panel has the input (the world only gets look/move with 'none'). */
  ui: 'none' | 'catalog' | 'mat' = 'none';
  private lastToast = '';
  private lastToastT = 0;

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
      if (!locked && this.state === 'playing' && !isTouch && this.ui === 'none') this.setPaused(true);
    };
    if (isTouch) document.body.classList.add('is-touch');
    this.touch = isTouch ? new TouchControls(app) : null;
    if (this.touch) this.touch.onAction = (a) => this.action(a);
    this.hud = new Hud(app);
    this.hud.onSlot = (i) => this.selectSlot(i);
    this.hud.onButton = (b) => this.action(b as Action);
    this.hud.onMatChip = () => this.openMat();
    this.builder = new Builder(this.player, this.econ);
    this.scene.add(this.builder.ghost.mesh);
    this.catalog = new Catalog(app, {
      entries: (tab) => this.catalogEntries(tab),
      materials: () => this.materialEntries(),
      kitMat: () => this.kitMat,
      setKitMat: (m) => this.setKitMat(m),
      tierInfo: () => this.tierInfo(),
      unlockNext: () => this.unlockNext(),
      pick: (it) => this.pickItem(it),
      close: () => this.closeUi(),
    });
    this.matPop = new MatPopover(app);
    this.matPop.onPick = (m) => {
      this.setKitMat(m);
      this.closeUi();
    };
    this.matPop.onClose = () => this.closeUi();
    this.thumbs.onReady = () => {
      this.hotbarDirty = true;
      this.catalog.refresh();
    };
    this.hud.setVisible(false);
    this.loading = new LoadingScreen(app);
    this.pause = new PauseMenu(app);
    this.pause.onResume = () => this.setPaused(false);
    this.pause.onQuit = () => this.setPaused(false);
    this.pause.onSettingsChange = (k) => this.applySetting(k);
    this.pause.toggles = [{ label: 'Creative mode', value: () => this.econ.creative, set: (v) => this.setCreative(v) }];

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
    const kits = ['wall', 'window', 'door', 'floor', 'flatroof', 'stairs', 'tree'];
    this.hotbar = [...kits.map((k) => kitItem(k, this.kitMat)), blockItem(B.PLASTER), blockItem(B.GLASS)];
    this.sel = 0;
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
    this.closeUi();
    this.econ = new Economy(START_MONEY[cfg.mode], cfg.creative);
    this.kitMat = B.PLASTER;
    this.defaultHotbar();
    const gen = createGenerator(cfg.seed, cfg.mode);
    this.spawn = gen.spawn();
    this.world = new World(cfg.seed, cfg.mode, this.mats);
    this.world.setViewDistance(this.profile.viewChunks * CS);
    this.scene.add(this.world.group);
    this.builder.setWorld(this.world, this.econ);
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
    if (!isTouch) {
      this.hud.toast('Click to look around · WASD to move · Left click build · Right click break', '', 4200);
      this.hud.toast('B opens the catalog · R turns kits · Ctrl+Z undoes', '', 4200);
    } else {
      this.hud.toast('Left thumb moves · drag right side to look', '', 3600);
      this.hud.toast('Tap the grid button for the build catalog', '', 3600);
    }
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
    if (this.ui !== 'none' && (a === 'pause' || a === 'catalog')) {
      this.closeUi();
      return;
    }
    if (a === 'pause') {
      if (this.state === 'playing') this.setPaused(true);
      else if (this.state === 'paused') this.setPaused(false);
      return;
    }
    if (this.state !== 'playing') return;
    if (this.ui !== 'none' && (a === 'build' || a === 'break' || a === 'use' || a === 'rotate' || a === 'jump')) return;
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
        // kits place once per press; blocks repeat while held
        this.repeating = this.hotbar[this.sel]?.kind === 'block' ? 'build' : null;
        this.repeatT = REPEAT_FIRST;
        break;
      case 'break':
        this.doBreak();
        this.repeating = 'break';
        this.repeatT = REPEAT_FIRST;
        break;
      case 'fly':
        if (!this.econ.creative && !this.player.flying) {
          this.say('Flying is a Creative mode power (the Jetpack upgrade comes later)', 'bad');
          break;
        }
        this.player.flying = !this.player.flying;
        this.player.vy = 0;
        this.hud.toast(this.player.flying ? 'Flying on (Space up, Shift down)' : 'Flying off');
        break;
      case 'rotate':
        this.builder.rotate();
        break;
      case 'catalog':
        this.openCatalog();
        break;
      case 'undo':
        this.undo();
        break;
      case 'redo':
        this.redo();
        break;
      case 'upgrades':
        this.say('Upgrades open with the life sim. Tiers unlock in the catalog.', '');
        this.openCatalog();
        break;
      default:
        break;
    }
  }

  selectSlot(i: number): void {
    if (i < 0 || i > 8) return;
    this.sel = i;
    const it = this.hotbar[i];
    if (it && it.kind === 'kit') this.kitMat = KITS.find((k) => k.id === it.id)?.usesMaterial ? it.mat : this.kitMat;
    this.hotbarDirty = true;
  }

  /** Build the selected item where the ghost is. */
  doBuild(): boolean {
    const item = this.hotbar[this.sel];
    if (!item) return false;
    const r = this.builder.build(item);
    if (!r.ok) {
      if (r.reason) this.say(r.reason, 'bad');
      return false;
    }
    if (item.kind === 'kit') this.say(r.cost > 0 && !this.econ.creative ? `${r.label} · −${fmtMoney(r.cost)}` : r.label, 'good');
    return true;
  }

  doBreak(): boolean {
    const r = this.builder.breakBlock(this.hit);
    if (!r.ok && r.reason) this.say(r.reason, 'bad');
    return r.ok;
  }

  private undo(): void {
    const e = this.builder.undo();
    if (!e) this.say('Nothing to undo');
    else this.say(e.cost > 0 && !this.econ.creative ? `Undid ${e.label} · +${fmtMoney(e.cost)}` : `Undid ${e.label}`);
  }

  private redo(): void {
    const e = this.builder.redo();
    if (e === 'poor') this.say('Not enough money to redo that', 'bad');
    else if (!e) this.say('Nothing to redo');
    else this.say(`Redid ${e.label}`);
  }

  /** Toast, but never the same message twice in quick succession. */
  private say(msg: string, kind: '' | 'good' | 'bad' = ''): void {
    if (msg === this.lastToast && this.time - this.lastToastT < 1.2) return;
    this.lastToast = msg;
    this.lastToastT = this.time;
    this.hud.toast(msg, kind);
  }

  setCreative(v: boolean): void {
    this.econ.creative = v;
    if (this.cfg) this.cfg.creative = v;
    if (!v) this.player.flying = false;
    this.hotbarDirty = true;
    this.catalog.refresh();
  }

  // ---------- catalog / material picker ----------

  openCatalog(tab?: CatTab): void {
    if (this.state !== 'playing') return;
    this.matPop.hide();
    this.ui = 'catalog';
    this.repeating = null;
    this.input.exitLock();
    this.touch?.reset();
    const it = this.hotbar[this.sel];
    if (!tab && it && it.kind === 'block' && this.catalog.tab === 'kits' && !this.catalog.visible) tab = 'blocks';
    this.catalog.open(tab);
  }

  private openMat(): void {
    const it = this.hotbar[this.sel];
    if (this.state !== 'playing' || !it || it.kind !== 'kit') return;
    this.catalog.hide();
    this.ui = 'mat';
    this.input.exitLock();
    this.touch?.reset();
    this.matPop.show(this.materialEntries(), it.mat);
  }

  closeUi(): void {
    const was = this.ui;
    this.catalog.hide();
    this.matPop.hide();
    this.ui = 'none';
    if (was !== 'none' && this.state === 'playing' && !isTouch) this.input.requestLock();
  }

  private catalogEntries(tab: CatTab): CatEntry[] {
    const cur = this.hotbar[this.sel];
    const out: CatEntry[] = [];
    const add = (item: Item, desc: string, icon: string) => {
      const tier = itemTier(item);
      out.push({
        item,
        name: item?.kind === 'kit' ? KITS.find((k) => k.id === item.id)!.name : itemName(item),
        desc,
        price: fmtMoney(itemPrice(item)),
        tierName: TIER_NAMES[tier],
        locked: !this.econ.unlocked(tier),
        icon,
        sel: sameItem(item, cur),
      });
    };
    if (tab === 'kits') {
      for (const k of KITS) {
        const it = kitItem(k.id, this.kitMat);
        add(it, k.desc, this.thumbs.get(k.id, this.kitMat) ?? '');
      }
    } else if (tab === 'blocks') {
      for (const d of BLOCKS) if (d && !d.hidden) add(blockItem(d.id), d.name, blockIcon(d.id, 96));
    }
    return out;
  }

  private materialEntries(): MatEntry[] {
    return MATERIALS.map((id) => ({
      id,
      name: BLOCKS[id].name,
      icon: blockIcon(id, 96),
      locked: !this.econ.unlocked(BLOCKS[id].tier),
      tierName: TIER_NAMES[BLOCKS[id].tier],
    }));
  }

  private setKitMat(m: number): void {
    if (!this.econ.unlocked(BLOCKS[m].tier)) {
      this.say(`${BLOCKS[m].name} unlocks with the ${TIER_NAMES[BLOCKS[m].tier]} tier`, 'bad');
      return;
    }
    this.kitMat = m;
    const it = this.hotbar[this.sel];
    if (it && it.kind === 'kit') it.mat = m;
    this.hotbarDirty = true;
  }

  private tierInfo(): TierInfo {
    const n = this.econ.nextTier;
    return {
      current: TIER_NAMES[this.econ.tier],
      next: n ? { name: n.name, cost: fmtMoney(n.cost) } : null,
      money: fmtMoney(this.econ.money),
      creative: this.econ.creative,
      afford: !!n && this.econ.money >= n.cost,
    };
  }

  private unlockNext(): void {
    const n = this.econ.nextTier;
    if (!n) return;
    if (this.econ.unlockNext()) {
      this.say(`${n.name} tier unlocked!`, 'good');
      this.hotbarDirty = true;
    } else this.say(`You need ${fmtMoney(n.cost - this.econ.money)} more`, 'bad');
  }

  private pickItem(item: Item): void {
    if (!item) return;
    const i = this.hotbar.findIndex((h) => sameItem(h, item));
    if (i >= 0) {
      this.hotbar[i] = item;
      this.sel = i;
    } else this.hotbar[this.sel] = item;
    if (item.kind === 'kit') this.kitMat = item.mat;
    this.hotbarDirty = true;
    this.closeUi();
    this.hud.flashSlotName(itemName(item));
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

    if (this.thumbs.hasPending) this.thumbs.flush(this.renderer);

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
    if (this.ui !== 'none') ldx = ldy = 0;
    p.yaw -= ldx;
    p.pitch -= this.settings.invertY ? -ldy : ldy;
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch));

    // Move
    const mi = this.moveIn;
    mi.fwd = Math.max(-1, Math.min(1, this.input.fwd + (this.touch ? this.touch.fwd : 0)));
    mi.right = Math.max(-1, Math.min(1, this.input.right + (this.touch ? this.touch.right : 0)));
    mi.jump = this.input.jumpHeld || (this.touch?.jumpHeld ?? false);
    mi.down = this.input.downHeld || (this.touch?.downHeld ?? false);
    if (this.ui !== 'none') {
      mi.fwd = mi.right = 0;
      mi.jump = mi.down = false;
    }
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
    this.builder.update(this.hotbar[this.sel], p.yaw, this.hit);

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
    const it = this.hotbar[this.sel];
    this.highlight.visible = this.hit.hit && (!it || it.kind !== 'kit');
    if (this.highlight.visible) this.highlight.position.set(this.hit.x + 0.5, this.hit.y + 0.5, this.hit.z + 0.5);
  }

  private updateHud(): void {
    const cur = this.hotbar[this.sel];
    if (this.hotbarDirty) {
      this.hotbarDirty = false;
      const items: HotbarItem[] = this.hotbar.map((it) => {
        if (!it) return { icon: '', name: 'Empty' };
        const icon = it.kind === 'kit' ? this.thumbs.get(it.id, it.mat) ?? blockIcon(it.mat) : it.kind === 'block' ? blockIcon(it.id) : '';
        return { icon, name: itemName(it), locked: !this.econ.unlocked(itemTier(it)) };
      });
      this.hud.setHotbar(items, this.sel);
      const usesMat = cur?.kind === 'kit' && KITS.find((k) => k.id === cur.id)?.usesMaterial;
      if (usesMat && cur?.kind === 'kit') this.hud.setMatChip(blockIcon(cur.mat), BLOCKS[cur.mat].name);
      else this.hud.setMatChip(null);
      this.touch?.setRotate(cur?.kind === 'kit');
    }
    const plan = this.builder.plan;
    if (plan.active && this.ui === 'none') {
      if (!plan.valid) this.hud.setPrice(plan.reason, false);
      else if (plan.locked) this.hud.setPrice(`🔒 ${TIER_NAMES[plan.tier]} tier`, false);
      else this.hud.setPrice(fmtMoney(plan.price) + (plan.stacked ? ' · stack' : ''), plan.afford);
    } else this.hud.setPrice(null);
    this.hud.setMoney(this.econ.money, this.econ.creative);
    this.hud.setClock(this.hours, this.day);
    this.hud.setNeeds([100, 100, 100, 100], false);
    this.hud.setPower(0, 0, 0, false);
    this.touch?.setFlyState(this.econ.creative || this.player.flying, this.player.flying);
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
