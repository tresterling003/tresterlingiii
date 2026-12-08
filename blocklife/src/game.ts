// Game: owns the renderer, the loop, the world, the player, the town and the HUD.
import * as THREE from 'three';
import { globals, makeVoxelMaterials } from './engine/materials';
import { Sky } from './engine/sky';
import { Shadows } from './engine/shadows';
import { Input, type Action } from './engine/input';
import { TouchControls } from './engine/touch';
import { Player, EYE } from './engine/player';
import { PROP_BASE, newHit, raycast } from './engine/raycast';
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
  propItem,
  sameItem,
  type Item,
} from './build/items';
import { Economy } from './sim/economy';
import { PropManager, type PropInst } from './sim/propmgr';
import { PROPS, PROP_BY_ID, type Activity, type PropDef } from './sim/props';
import { GRID_BASE, LEVELS, Town, type DayReport } from './sim/town';
import type { Unit } from './sim/buildings';
import { People } from './sim/people';
import { NEED_NAMES, PlayerNeeds } from './sim/needs';
import { Catalog, MatPopover, type CatEntry, type CatTab, type MatEntry, type TierInfo } from './ui/catalog';
import { Thumbs } from './ui/thumbs';
import { ReportCard, TownPanel, face, type TownTab, type TownView } from './ui/townpanel';
import { World, cellKey } from './world/world';
import { B, BLOCKS } from './world/blocks';
import { CS, WH } from './world/constants';
import { createGenerator } from './gen';
import { G, cityLayout } from './gen/city';
import { seedToInt } from './gen/rng';
import type { WorldMode } from './gen/types';
import { Hud, type HotbarItem } from './ui/hud';
import { blockIcon } from './ui/icons';
import { LoadingScreen, PauseMenu, escapeHtml } from './ui/overlays';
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
/** In-game hours per real second: a 24 h day takes 8 minutes. */
const HOURS_PER_SEC = 24 / 480;
const START_HOUR = 8;

const START_MONEY = { city: 500, plot: 450 } as const;
/** Your own bed, fridge and desk are free (one of each). */
const FREEBIES = new Set(['bed', 'fridge', 'desk']);

const UNIT_ICON: Record<Unit['type'], string> = { home: '🏠', shop: '🛒', office: '💼', cafe: '☕', arcade: '🕹️', room: '📦' };
const UNIT_NAME: Record<Unit['type'], string> = { home: 'Home', shop: 'Shop', office: 'Office', cafe: 'Café', arcade: 'Arcade', room: 'Room' };
const NEED_HINT = ['Sleep in a bed', 'Eat at a fridge or stove', 'Relax on a sofa, TV or bench', 'Use a shower or toilet'];

interface Doing {
  prop: number;
  def: PropDef;
  use: Activity;
  t: number;
}

export class Game {
  readonly app: HTMLElement;
  readonly settings: Settings;
  renderer!: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sky = new Sky();
  mats = makeVoxelMaterials(true, false);
  readonly shadows = new Shadows();
  /** Dynamic resolution: fraction of the quality's pixel ratio (lowered when frames are slow). */
  private resScale = 1;
  private resCool = 0;
  private fastTime = 0;
  world: World | null = null;
  readonly player = new Player();
  readonly input: Input;
  readonly touch: TouchControls | null;
  readonly hud: Hud;
  readonly loading: LoadingScreen;
  readonly pause: PauseMenu;
  cfg: WorldConfig | null = null;
  econ = new Economy(0, true);
  readonly props = new PropManager();
  readonly town: Town;
  readonly people = new People();
  readonly needs = new PlayerNeeds();
  readonly builder: Builder;
  readonly thumbs = new Thumbs();
  readonly catalog: Catalog;
  readonly matPop: MatPopover;
  readonly townPanel: TownPanel;
  readonly report: ReportCard;
  /** Material new kits are built from. */
  kitMat: number = B.PLASTER;
  /** Which panel has the input (the world only gets look/move with 'none'). */
  ui: 'none' | 'catalog' | 'mat' | 'town' | 'report' = 'none';
  private lastToast = '';
  private lastToastT = 0;

  state: 'idle' | 'loading' | 'playing' | 'paused' = 'idle';
  private lastT = 0;
  private acc = 0;
  time = 0;
  /** Game clock in hours since midnight of day 1. */
  absHours = START_HOUR;
  hours = START_HOUR;
  day = 1;
  doing: Doing | null = null;
  private pendingReports: DayReport[] = [];
  private needWarned = [false, false, false, false];
  private ownedTypes = new Set<string>();
  private ownedVersion = -1;
  private goalsKey = '';
  private panelVersion = -1;
  readonly hit = newHit();
  private highlight: THREE.LineSegments;
  hotbar: Item[] = [];
  sel = 0;
  private hotbarDirty = true;
  private repeatT = 0;
  private repeating: 'build' | 'break' | null = null;
  private spawn = { x: 256, y: 60, z: 256, yaw: 0 };
  /** Reach in blocks (6 m). */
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
    this.scene.add(this.props.group);
    this.scene.add(this.people.group);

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

    this.town = new Town({
      world: { getBlock: (x, y, z) => this.world?.getBlock(x, y, z) ?? B.AIR },
      props: this.props,
      econ: () => this.econ,
      toast: (m, k) => this.say(m, k),
    });
    this.town.onReport = (r) => {
      this.pendingReports.push(r);
    };
    this.town.onLevel = () => {
      this.syncTier();
      this.hotbarDirty = true;
      this.catalog.refresh();
    };

    this.builder = new Builder(this.player, this.econ, this.props);
    this.builder.priceOf = (it) => (this.isFreebie(it) ? 0 : itemPrice(it));
    this.builder.onPropPlaced = (p) => this.claimFreebie(p);
    this.builder.onChange = () => this.town.markDirty();
    this.scene.add(this.builder.ghost.mesh);
    this.catalog = new Catalog(app, {
      entries: (tab) => this.catalogEntries(tab),
      materials: () => this.materialEntries(),
      kitMat: () => this.kitMat,
      setKitMat: (m) => this.setKitMat(m),
      tierInfo: () => this.tierInfo(),
      pick: (it) => this.pickItem(it),
      close: () => this.closeUi(),
    });
    this.matPop = new MatPopover(app);
    this.matPop.onPick = (m) => {
      this.setKitMat(m);
      this.closeUi();
    };
    this.matPop.onClose = () => this.closeUi();
    this.townPanel = new TownPanel(app, () => this.townView());
    this.townPanel.onClose = () => this.closeUi();
    this.report = new ReportCard(app);
    this.report.onClose = () => this.closeUi();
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
    this.defaultHotbar('city');
    requestAnimationFrame(this.frame);
  }

  private createRenderer(): void {
    const canvas = document.createElement('canvas');
    canvas.id = 'gl';
    canvas.tabIndex = 0;
    this.app.prepend(canvas);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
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
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderedWhilePaused = false;
  };

  private pixelRatio(): number {
    return Math.max(0.5, this.profile.pixelRatio * (this.settings.autoRes ? this.resScale : 1));
  }

  applyQuality(): void {
    this.profile = qualityProfile(this.settings.quality);
    this.resScale = 1;
    this.resize();
    const pr = this.profile;
    const shadowOn = this.settings.shadows && pr.shadowSize > 0;
    this.shadows.configure(shadowOn ? pr.shadowSize : 0, pr.shadowRadius, pr.shadowEvery);
    const old = this.mats;
    this.mats = makeVoxelMaterials(pr.patterns, shadowOn && pr.softShadows);
    this.world?.setMaterials(this.mats);
    this.world?.setMeshOptions(this.settings.smoothTerrain, pr.detailAngle);
    old.opaque.dispose();
    old.trans.dispose();
    const view = this.profile.viewChunks * CS;
    this.world?.setViewDistance(view);
    globals.uFogFar.value = view - 12;
    globals.uFogNear.value = view * 0.5;
  }

  private applySetting(k: keyof Settings): void {
    saveSettings(this.settings);
    if (k === 'quality' || k === 'shadows') this.applyQuality();
    if (k === 'smoothTerrain') this.world?.setMeshOptions(this.settings.smoothTerrain, this.profile.detailAngle);
    if (k === 'autoRes') {
      this.resScale = 1;
      this.resize();
    }
    this.renderedWhilePaused = false;
  }

  private defaultHotbar(mode: WorldMode): void {
    if (mode === 'plot') {
      // a fresh plot: a room to live in and your free starter furniture
      this.hotbar = [
        kitItem('room', this.kitMat),
        propItem('bed'),
        propItem('fridge'),
        propItem('desk'),
        kitItem('wall', this.kitMat),
        kitItem('door', this.kitMat),
        kitItem('window', this.kitMat),
        kitItem('floor', this.kitMat),
        propItem('solar'),
      ];
    } else {
      // the city has empty buildings: furniture first
      this.hotbar = [
        propItem('bed'),
        propItem('toilet'),
        propItem('fridge'),
        propItem('desk'),
        propItem('solar'),
        kitItem('wall', this.kitMat),
        kitItem('door', this.kitMat),
        kitItem('room', this.kitMat),
        blockItem(B.PLASTER),
      ];
    }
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
    this.defaultHotbar(cfg.mode);
    const gen = createGenerator(cfg.seed, cfg.mode);
    this.spawn = gen.spawn();
    this.world = new World(cfg.seed, cfg.mode, this.mats);
    this.world.setMeshOptions(this.settings.smoothTerrain, this.profile.detailAngle);
    this.world.setViewDistance(this.profile.viewChunks * CS);
    this.scene.add(this.world.group);
    this.props.setWorld(this.world);
    this.builder.setWorld(this.world, this.econ);
    this.absHours = START_HOUR;
    this.doing = null;
    this.pendingReports = [];
    this.needWarned = [false, false, false, false];
    this.town.reset(cfg.mode, seedToInt(cfg.seed), START_HOUR);
    this.people.reset();
    this.needs.reset();
    this.syncTier();
    this.player.setPos(this.spawn.x, this.spawn.y + 0.01, this.spawn.z);
    this.player.yaw = this.spawn.yaw;
    this.player.pitch = -0.12;
    this.player.flying = false;
    this.player.frozen = true;
    this.placedSpawn = false;
    this.furnished = cfg.mode !== 'city';
    this.loadStart = performance.now();
  }

  loadStart = 0;
  loadMs = 0;
  private furnished = true;

  /** The city's starter house comes with your furniture in it. */
  private furnishStarterHome(): void {
    const w = this.world!;
    const [x0, z0, x1, z1] = cityLayout(seedToInt(this.cfg!.seed)).home.interior;
    const y = G + 1;
    // [type, x, z, facing]; the door is in the middle of the north wall (z0 - 1)
    const plan: [string, number, number, number][] = [
      ['bed', x0 + 1, z1 - 4, 2],
      ['lamp', x0 + 4, z1, 2],
      ['fridge', x1 - 1, z1 - 1, 2],
      ['desk', x1 - 1, z0 + 5, 3],
      ['toilet', x0, z0 + 1, 1],
      ['sofa', x0, z0 + 5, 1],
      ['plant', x1, z0, 0],
    ];
    for (const [type, x, z, f] of plan) {
      const def = PROP_BY_ID.get(type)!;
      if (this.props.check(def, x, y, z, f, () => false)) continue;
      // the floor must really be at y (the generator owns the house)
      if (!w.isSolid(x, y - 1, z)) continue;
      this.props.add({ id: this.props.nextId, type, x, y, z, f, paid: 0, owner: 'you' });
    }
    this.town.markDirty();
  }

  private finishLoading(): void {
    this.state = 'playing';
    this.loadMs = performance.now() - this.loadStart;
    this.loading.hide();
    this.hud.setVisible(true);
    this.touch?.setVisible(true);
    this.player.frozen = false;
    this.hotbarDirty = true;
    this.lastT = performance.now();
    const city = this.cfg?.mode === 'city';
    if (!isTouch) {
      this.hud.toast('Click to look around · WASD to move · E uses things · T opens your town', '', 4600);
      this.hud.toast(city ? 'This is your house. Follow the goals on the left!' : 'Build a room, then put your free bed, fridge and desk in it', '', 4600);
    } else {
      this.hud.toast('Left thumb moves · drag right side to look', '', 3800);
      this.hud.toast(city ? 'This is your house. Follow the goals on the left!' : 'Build a room, then put your free bed, fridge and desk in it', '', 4600);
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
      if (!isTouch && this.ui === 'none') this.input.requestLock();
    }
  }

  // ---------- actions ----------

  private action(a: Action): void {
    if (this.ui !== 'none' && (a === 'pause' || a === 'catalog' || a === 'town')) {
      // the morning report needs its button; Esc / B / T close the other panels
      if (this.ui !== 'report' || a === 'pause') this.closeUi();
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
        // kits and furniture place once per press; blocks repeat while held
        this.repeating = this.hotbar[this.sel]?.kind === 'block' ? 'build' : null;
        this.repeatT = REPEAT_FIRST;
        break;
      case 'break':
        this.doBreak();
        this.repeating = this.hit.id >= PROP_BASE ? null : 'break';
        this.repeatT = REPEAT_FIRST;
        break;
      case 'use':
        this.doUse();
        break;
      case 'fly':
        if (!this.econ.creative && !this.player.flying) {
          this.say('Flying is a Creative mode power (Pause → Creative mode)', 'bad');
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
      case 'town':
        this.openTown();
        break;
      case 'undo':
        this.undo();
        break;
      case 'redo':
        this.redo();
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
    if (item.kind === 'kit' || item.kind === 'prop') {
      const paid = r.cost > 0 && !this.econ.creative;
      this.say(paid ? `${r.label} · −${fmtMoney(r.cost)}` : item.kind === 'prop' && r.cost === 0 ? `${r.label} · free!` : r.label, 'good');
    }
    return true;
  }

  doBreak(): boolean {
    const r = this.builder.breakBlock(this.hit);
    if (!r.ok && r.reason) this.say(r.reason, 'bad');
    else if (r.ok && r.cost < 0) this.say(`Picked up ${r.label} · +${fmtMoney(-r.cost)}`);
    else if (r.ok && this.hit.id >= PROP_BASE) this.say(`Picked up ${r.label}`);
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

  private syncTier(): void {
    this.econ.tier = Math.min(TIER_NAMES.length - 1, this.town.levelReached - 1);
  }

  // ---------- your own furniture ----------

  private refreshOwned(): void {
    if (this.ownedVersion === this.props.version) return;
    this.ownedVersion = this.props.version;
    this.ownedTypes.clear();
    for (const p of this.props.list.values()) if (p.owner === 'you') this.ownedTypes.add(p.type);
  }

  private isFreebie(it: Item): boolean {
    if (!it || it.kind !== 'prop' || !FREEBIES.has(it.id)) return false;
    this.refreshOwned();
    return !this.ownedTypes.has(it.id);
  }

  private claimFreebie(p: PropInst): void {
    if (!FREEBIES.has(p.type) || p.paid !== 0) return;
    this.refreshOwned();
    if (this.ownedTypes.has(p.type)) return;
    p.owner = 'you';
    this.ownedTypes.add(p.type);
    this.town.markDirty();
    this.catalog.refresh();
  }

  // ---------- using things ----------

  private doUse(): void {
    if (this.doing) {
      this.stopDoing('Stopped');
      return;
    }
    if (!this.hit.hit || this.hit.id < PROP_BASE) {
      this.say('Aim at furniture to use it');
      return;
    }
    const inst = this.props.list.get(this.hit.id - PROP_BASE);
    if (!inst) return;
    const def = PROP_BY_ID.get(inst.type)!;
    const use = def.use;
    if (!use) {
      this.say(`${def.name}: ${def.desc}`);
      return;
    }
    if ((use.money ?? 0) < 0 && !this.econ.canAfford(-use.money!)) {
      this.say(`You need ${fmtMoney(-use.money!)} for that`, 'bad');
      return;
    }
    if ((def.power ?? 0) < 0 && inst.owner !== 'you' && this.town.outage) {
      this.say('No power! Build a solar panel or generator', 'bad');
      return;
    }
    if (def.role === 'desk' && !this.econ.creative && this.needs.v[0] < 4) {
      this.say('Too tired to work. Sleep first!', 'bad');
      return;
    }
    this.doing = { prop: inst.id, def, use, t: 0 };
    this.repeating = null;
  }

  private stopDoing(msg?: string): void {
    this.doing = null;
    this.hud.setProgress(null);
    if (msg) this.say(msg);
  }

  private updateDoing(dt: number, moving: boolean): void {
    const d = this.doing;
    if (!d) return;
    if (moving) return this.stopDoing('Stopped');
    if (!this.props.list.has(d.prop)) return this.stopDoing();
    if (this.ui !== 'none') return;
    d.t += dt;
    this.hud.setProgress(`${d.use.label}…`, Math.min(1, d.t / d.use.secs));
    if (d.t < d.use.secs) return;
    this.doing = null;
    this.hud.setProgress(null);
    if (d.use.needs) this.needs.apply(d.use.needs);
    const m = d.use.money ?? 0;
    if (m > 0) {
      const earned = Math.round(m * (this.econ.creative ? 1 : this.needs.payMul));
      this.econ.add(earned);
      this.town.addWork(earned);
      this.say(earned < m ? `+${fmtMoney(earned)} (half pay: you're worn out)` : `+${fmtMoney(earned)}`, earned < m ? '' : 'good');
    } else if (m < 0) {
      if (!this.econ.add(m)) this.say('Not enough money', 'bad');
      else this.say(`${d.use.label.replace(/ \(.*\)$/, '')} ✓ · −${fmtMoney(-m)}`, 'good');
    } else this.say(`${d.use.label} ✓`, 'good');
    for (let i = 0; i < 4; i++) if (this.needs.v[i] > 35) this.needWarned[i] = false;
  }

  // ---------- panels ----------

  private takeInput(): void {
    this.repeating = null;
    this.input.exitLock();
    this.touch?.reset();
  }

  openCatalog(tab?: CatTab): void {
    if (this.state !== 'playing' || this.ui === 'report') return;
    this.matPop.hide();
    this.townPanel.hide();
    this.ui = 'catalog';
    this.takeInput();
    const it = this.hotbar[this.sel];
    if (!tab && !this.catalog.visible && it) {
      const want: CatTab =
        it.kind === 'block' ? 'blocks' : it.kind === 'prop' ? PROP_BY_ID.get(it.id)!.tab : it.kind === 'kit' ? 'kits' : this.catalog.tab;
      if (this.catalog.tab !== want && (this.catalog.tab === 'kits' || this.catalog.tab === 'blocks' || it.kind === 'prop')) tab = want;
    }
    this.catalog.open(tab);
  }

  openTown(tab?: TownTab): void {
    if (this.state !== 'playing' || this.ui === 'report') return;
    this.catalog.hide();
    this.matPop.hide();
    this.ui = 'town';
    this.takeInput();
    this.panelVersion = this.town.version;
    this.townPanel.open(tab);
  }

  private openMat(): void {
    const it = this.hotbar[this.sel];
    if (this.state !== 'playing' || !it || it.kind !== 'kit' || this.ui === 'report') return;
    this.catalog.hide();
    this.townPanel.hide();
    this.ui = 'mat';
    this.takeInput();
    this.matPop.show(this.materialEntries(), it.mat);
  }

  private showReport(r: DayReport): void {
    this.catalog.hide();
    this.matPop.hide();
    this.townPanel.hide();
    this.ui = 'report';
    this.takeInput();
    this.report.show(r, this.econ.creative ? 'Creative' : fmtMoney(this.econ.money), this.town.population, this.town.avgHappy);
  }

  closeUi(): void {
    const was = this.ui;
    this.catalog.hide();
    this.matPop.hide();
    this.townPanel.hide();
    this.report.hide();
    this.ui = 'none';
    if (was !== 'none' && this.state === 'playing' && !isTouch && !this.pendingReports.length) this.input.requestLock();
  }

  private catalogEntries(tab: CatTab): CatEntry[] {
    const cur = this.hotbar[this.sel];
    const out: CatEntry[] = [];
    const add = (item: Item, name: string, desc: string, icon: string) => {
      const tier = itemTier(item);
      const free = this.isFreebie(item);
      out.push({
        item,
        name,
        desc,
        price: free ? 'Free' : fmtMoney(itemPrice(item)),
        tierName: TIER_NAMES[tier],
        locked: !this.econ.unlocked(tier),
        icon,
        sel: sameItem(item, cur),
      });
    };
    if (tab === 'kits') {
      for (const k of KITS) add(kitItem(k.id, this.kitMat), k.name, k.desc, this.thumbs.get(k.id, this.kitMat) ?? '');
    } else if (tab === 'blocks') {
      for (const d of BLOCKS) if (d && !d.hidden) add(blockItem(d.id), d.name, d.name, blockIcon(d.id, 96));
    } else {
      for (const d of PROPS) {
        if (d.tab !== tab) continue;
        const bits: string[] = [d.desc];
        if (d.power) bits.push(d.power > 0 ? `makes ${d.power} ⚡` : `uses ${-d.power} ⚡`);
        add(propItem(d.id), d.name, bits.join(' · '), this.thumbs.getProp(d.id) ?? '');
      }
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
      this.say(`${BLOCKS[m].name} unlocks when your town is a ${TIER_NAMES[BLOCKS[m].tier]}`, 'bad');
      return;
    }
    this.kitMat = m;
    const it = this.hotbar[this.sel];
    if (it && it.kind === 'kit') it.mat = m;
    this.hotbarDirty = true;
  }

  private tierInfo(): TierInfo {
    const next = this.econ.tier + 1 < TIER_NAMES.length ? { name: TIER_NAMES[this.econ.tier + 1], pop: LEVELS[this.econ.tier + 1].pop } : null;
    return {
      current: TIER_NAMES[this.econ.tier],
      next,
      pop: this.town.population,
      money: fmtMoney(this.econ.money),
      creative: this.econ.creative,
    };
  }

  /** A few names of what a tier unlocks (for the Town panel). */
  private unlocksOf(tier: number): string {
    const names = [...PROPS.filter((p) => p.tier === tier).map((p) => p.name), ...KITS.filter((k) => k.tier === tier).map((k) => k.name)];
    const mats = MATERIALS.filter((m) => BLOCKS[m].tier === tier).length;
    if (mats) names.push(`${mats} new material${mats > 1 ? 's' : ''}`);
    if (!names.length) return 'a big bonus';
    return names.length > 4 ? `${names.slice(0, 4).join(', ')} and more` : names.join(', ');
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

  // ---------- town view ----------

  private dueText(due: number | null): string | null {
    if (due === null) return null;
    const left = due - this.absHours;
    if (left <= 0) return 'now';
    return left >= 24 ? `${Math.floor(left / 24)}d ${Math.floor(left % 24)}h` : `${Math.ceil(left)}h`;
  }

  private unitTitle(u: Unit): string {
    return `${UNIT_NAME[u.type]}${u.mine ? ' (yours)' : ''}`;
  }

  private townView(): TownView {
    const t = this.town;
    const lvl = t.level;
    const nx = t.nextLevel;
    const units = t.units.filter((u) => u.props.length);
    const living = new Map<number, number>();
    for (const r of t.residents) {
      const h = t.homeOf(r);
      if (h) living.set(h.id, (living.get(h.id) ?? 0) + 1);
    }
    const working = new Map<number, number>();
    for (const r of t.residents) {
      const j = t.jobOf(r);
      if (j) working.set(j.id, (working.get(j.id) ?? 0) + 1);
    }
    const fc = t.dailyForecast;
    return {
      levelName: LEVELS[lvl - 1].name,
      pop: t.population,
      next: nx ? { ...nx, unlocks: this.unlocksOf(lvl) } : null,
      happy: t.avgHappy,
      money: fmtMoney(this.econ.money),
      forecast: `${fc < 0 ? '−' : '+'}${fmtMoney(Math.abs(fc))}`,
      creative: this.econ.creative,
      goals: t.goals.map((g) => ({ text: g.text, reward: g.reward, due: this.dueText(g.due), story: !!g.story })),
      demand: t.demand,
      power: { made: t.made, used: t.used, nightShort: t.nightShort, outage: t.outage, base: GRID_BASE },
      residents: t.residents.map((r) => {
        const h = t.homeOf(r);
        const j = t.jobOf(r);
        return {
          name: r.name,
          happy: r.happy,
          home: h ? (h.valid ? 'Has a home' : 'Home is broken') : 'No home',
          job: j ? `works at the ${UNIT_NAME[j.type].toLowerCase()}` : 'no job',
          note: r.note,
          shirt: r.shirt,
        };
      }),
      units: units.map((u) => {
        let detail = '';
        if (u.type === 'home') {
          detail = u.mine
            ? `Your home · comfort ${u.quality}/10`
            : `${living.get(u.id) ?? 0}/${u.beds} beds taken · comfort ${u.quality}/10`;
        } else if (u.type === 'room') detail = `${u.props.length} item${u.props.length > 1 ? 's' : ''} · not a building type yet`;
        else detail = `${working.get(u.id) ?? 0}/${u.jobs} jobs filled`;
        return {
          icon: UNIT_ICON[u.type],
          title: this.unitTitle(u),
          detail,
          ok: u.valid,
          missing: u.missing.join(', '),
        };
      }),
    };
  }

  private goalsHtml(): string | null {
    const t = this.town;
    const max = isTouch ? 2 : 3;
    const rows = t.goals.slice(0, max).map((g) => {
      const due = this.dueText(g.due);
      const soon = g.due !== null && g.due - this.absHours < 12;
      return `<div class="g${g.story ? '' : ' req'}"><span class="i">${g.story ? '★' : '!'}</span><span>${escapeHtml(g.text)}</span><span class="d${
        soon ? ' soon' : ''
      }">${due ?? ''}</span></div>`;
    });
    const more = t.goals.length > max ? `<div class="lv">+${t.goals.length - max} more · T for all</div>` : '';
    const nx = t.nextLevel;
    const lv = nx
      ? `<div class="lv">${escapeHtml(LEVELS[t.level - 1].name)} → ${escapeHtml(nx.name)}: ${t.population}/${nx.pop} residents<div class="bar"><i style="width:${Math.round(
          Math.min(1, t.population / nx.pop) * 100,
        )}%"></i></div></div>`
      : '';
    if (!rows.length && !lv) return null;
    return rows.join('') + more + lv;
  }

  // ---------- testing hooks ----------

  /** Jump the clock forward (used by the smoke test). */
  skipHours(n: number): void {
    this.town.rescan(this.absHours);
    this.absHours += n;
    this.town.update(0, this.absHours);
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
      if (r.total && r.ready >= r.total && this.placedSpawn) {
        if (!this.furnished) {
          this.furnished = true;
          this.furnishStarterHome();
        }
        this.finishLoading();
      }
      this.updateCamera(1);
      this.sky.setTime(this.hours);
      this.sky.update(dt, this.camera.position);
      this.renderShadows();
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
    const creative = this.econ.creative;
    const speedMul = creative ? 1 : this.needs.speedMul;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < 6) {
      p.tick(STEP, mi, w, speedMul);
      this.acc -= STEP;
      steps++;
    }
    if (steps === 6) this.acc = 0;
    p.smooth(dt);
    this.updateCamera(this.acc / STEP);

    // Clock, town and needs (the morning report stops the clock until it is closed)
    if (this.ui !== 'report') {
      const scale = this.doing && this.ui === 'none' ? (this.doing.use.timeScale ?? 1) : 1;
      this.absHours += dt * HOURS_PER_SEC * scale;
      this.town.update(dt, this.absHours);
      this.syncTier();
      if (!creative) this.needs.update(dt);
      this.updateDoing(dt, mi.fwd !== 0 || mi.right !== 0 || mi.jump);
      if (!creative) this.warnNeeds();
    }
    if (this.pendingReports.length && this.ui !== 'report') this.showReport(this.pendingReports.shift()!);
    this.hours = ((this.absHours % 24) + 24) % 24;
    this.day = Math.floor(this.absHours / 24) + 1;
    this.sky.setTime(this.hours);
    this.people.update(dt, this.town, w, this.absHours);
    if (this.ui === 'town' && this.panelVersion !== this.town.version) {
      this.panelVersion = this.town.version;
      this.townPanel.refresh();
    }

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
        if (this.hit.id < PROP_BASE) this.doBreak();
        this.repeatT = REPEAT_NEXT;
      }
    } else this.repeating = null;

    this.updateHud();
    this.sky.update(dt, this.camera.position);
    this.renderShadows();
    this.renderer.render(this.scene, this.camera);
    this.frameMs = performance.now() - t0;
    this.perf(dt);
  };

  private warnNeeds(): void {
    const v = this.needs.v;
    for (let i = 0; i < 4; i++) {
      if (v[i] < 20 && !this.needWarned[i]) {
        this.needWarned[i] = true;
        const name = NEED_NAMES[i];
        this.say(`Low ${name}! ${NEED_HINT[i]}${i < 2 ? ' (you move and earn less)' : ''}`, 'bad');
      } else if (v[i] > 35) this.needWarned[i] = false;
    }
  }

  private placeAtSurface(x: number, z: number): void {
    const w = this.world!;
    let y = WH - 1;
    while (y > 0 && !w.isSolid(Math.floor(x), y, Math.floor(z))) y--;
    this.player.setPos(x, y + 1.001, z);
  }

  private shadowFocus = new THREE.Vector3();
  /** Shadow map around the player, shifted a little the way they are looking. */
  private renderShadows(): void {
    const c = this.camera.position;
    const yaw = this.player.yaw;
    const ahead = this.profile.shadowRadius * 0.3;
    this.shadowFocus.set(c.x - Math.sin(yaw) * ahead, c.y - 4, c.z - Math.cos(yaw) * ahead);
    this.shadows.update(this.renderer, this.scene, this.shadowFocus, this.sky.shadowK);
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
    const w = this.world!;
    const b = w.getBlock(x, y, z);
    if (b !== B.AIR && b !== B.WATER) return b;
    if (w.propCells.size) {
      const id = w.propCells.get(cellKey(x, y, z));
      if (id !== undefined) return PROP_BASE + id;
    }
    return 0;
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
    this.highlight.visible = this.hit.hit && this.hit.id < PROP_BASE && (!it || it.kind === 'block' || it.kind === 'tool');
    if (this.highlight.visible) this.highlight.position.set(this.hit.x + 0.5, this.hit.y + 0.5, this.hit.z + 0.5);
  }

  /** What the crosshair is on, if it is furniture. */
  private promptHtml(): string | null {
    if (this.doing || this.ui !== 'none' || !this.hit.hit || this.hit.id < PROP_BASE) return null;
    const inst = this.props.list.get(this.hit.id - PROP_BASE);
    if (!inst) return null;
    const def = PROP_BY_ID.get(inst.type)!;
    const key = isTouch ? 'Use' : 'E';
    let h = def.use ? `<kbd>${key}</kbd>${escapeHtml(def.use.label)} · ${escapeHtml(def.name)}` : `${escapeHtml(def.name)}`;
    const u = this.town.unitOfProp.get(inst.id);
    if (u) {
      h += `<br><small>${UNIT_ICON[u.type]} ${escapeHtml(this.unitTitle(u))}${
        u.valid ? ' ✓' : u.missing.length ? ` · needs ${escapeHtml(u.missing.join(', '))}` : ''
      }</small>`;
    } else if (def.tab !== 'power' && def.role !== 'bench') h += `<br><small>Not inside a building yet</small>`;
    return h;
  }

  private updateHud(): void {
    const cur = this.hotbar[this.sel];
    if (this.hotbarDirty) {
      this.hotbarDirty = false;
      const items: HotbarItem[] = this.hotbar.map((it) => {
        if (!it) return { icon: '', name: 'Empty' };
        const icon =
          it.kind === 'kit'
            ? this.thumbs.get(it.id, it.mat) ?? blockIcon(it.mat)
            : it.kind === 'block'
              ? blockIcon(it.id)
              : it.kind === 'prop'
                ? this.thumbs.getProp(it.id) ?? ''
                : '';
        return { icon, name: itemName(it), locked: !this.econ.unlocked(itemTier(it)) };
      });
      this.hud.setHotbar(items, this.sel);
      const usesMat = cur?.kind === 'kit' && KITS.find((k) => k.id === cur.id)?.usesMaterial;
      if (usesMat && cur?.kind === 'kit') this.hud.setMatChip(blockIcon(cur.mat), BLOCKS[cur.mat].name);
      else this.hud.setMatChip(null);
      this.touch?.setRotate(cur?.kind === 'kit' || cur?.kind === 'prop');
    }
    const plan = this.builder.plan;
    if (plan.active && this.ui === 'none') {
      if (!plan.valid) this.hud.setPrice(plan.reason, false);
      else if (plan.locked) this.hud.setPrice(`🔒 Unlocks at ${TIER_NAMES[plan.tier]}`, false);
      else if (plan.kind === 'prop' && plan.price === 0 && !this.econ.creative) this.hud.setPrice('Free', true);
      else this.hud.setPrice(fmtMoney(plan.price) + (plan.stacked ? ' · stack' : ''), plan.afford);
    } else this.hud.setPrice(null);
    this.hud.setPrompt(this.promptHtml());
    this.hud.setMoney(this.econ.money, this.econ.creative);
    this.hud.setClock(this.hours, this.day);
    this.hud.setNeeds(this.needs.v, !this.econ.creative);
    const t = this.town;
    this.hud.setTown(t.population, t.population ? face(t.avgHappy) : '', true);
    const anyPower = t.used > 0 || t.made > GRID_BASE;
    this.hud.setPower(t.made, t.used, t.outage ? 'power cut!' : t.nightShort ? 'short at night' : '', anyPower);
    const gk = `${t.version}:${Math.floor(this.absHours)}:${isTouch}`;
    if (gk !== this.goalsKey) {
      this.goalsKey = gk;
      this.hud.setGoals(this.goalsHtml());
    }
    this.touch?.setFlyState(this.econ.creative || this.player.flying, this.player.flying);
  }

  /**
   * Dynamic resolution: render a little softer while frames are slow, and sharpen again once
   * there is headroom. Only if that is not enough does the quality step down (once).
   */
  private adaptResolution(span: number): void {
    if (this.state !== 'playing') return;
    this.resCool -= span;
    const fps = this.fps;
    if (this.settings.autoRes) {
      if (fps < 48 && this.resScale > 0.6 && this.resCool <= 0) {
        this.resScale = Math.max(0.6, this.resScale - 0.1);
        this.resCool = 1.5;
        this.fastTime = 0;
        this.resize();
      } else if (fps > 57 && this.resScale < 1) {
        this.fastTime += span;
        if (this.fastTime > 4 && this.resCool <= 0) {
          this.resScale = Math.min(1, this.resScale + 0.1);
          this.resCool = 3;
          this.fastTime = 0;
          this.resize();
        }
      } else this.fastTime = 0;
    }
    const atFloor = !this.settings.autoRes || this.resScale <= 0.6;
    if (fps < 40 && atFloor && this.settings.quality !== 'low' && !this.settings.autoLowered) {
      this.lowFpsTime += span;
      if (this.lowFpsTime > 6) {
        this.lowFpsTime = 0;
        this.settings.quality = this.settings.quality === 'high' ? 'med' : 'low';
        this.settings.autoLowered = true;
        saveSettings(this.settings);
        this.applyQuality();
        this.hud.toast(`Graphics set to ${this.settings.quality === 'med' ? 'Medium' : 'Low'} for smoother play (change in Settings)`, '', 4000);
      }
    } else this.lowFpsTime = 0;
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
            `cpu ${this.frameMs.toFixed(1)}ms  draws ${info.calls}  res ${Math.round(this.pixelRatio() * 100) / 100}x\n` +
            `tris ${(info.triangles / 1000).toFixed(0)}k  chunks ${mc?.visible}/${mc?.chunks}`,
        );
      } else this.hud.setFps(null);
      this.adaptResolution(this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
      this.fpsWorst = 0;
    }
  }
}
