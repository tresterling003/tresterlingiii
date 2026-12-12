import * as THREE from 'three';
import { Input } from '../core/input';
import { audio } from '../core/audio';
import { CameraRig } from '../three/camera';
import { VFX } from '../three/vfx';
import { CharacterModel } from '../three/character';
import { Sky, WeatherFx } from '../world/sky';
import { ZONE_BUILDERS, ZONE_INFO } from '../world/zones';
import type { Zone, Interactable, Camp } from '../world/zone';
import type { CharacterDef, SaveData, Settings, ZoneId, Slot } from '../types';
import { loadSettings, writeSettings, writeSave, newSave } from '../core/save';
import { derive, grantXp, type Derived, SLOTS } from '../systems/stats';
import { handleQuestEvent, applyQuestReward, currentStep, activeQuest, type QEvent } from '../systems/quests';
import { checkFeats } from '../systems/feats';
import { addStack, generateGear, rollRarity, capacity, totalWeight } from '../systems/inventory';
import { ITEMS, RARITY } from '../data/items';
import { ENEMIES, BOSSES } from '../data/enemies';
import { ELEMENTS } from '../data/jutsu';
import { Player } from '../entities/player';
import { Enemy } from '../entities/enemy';
import { Boss } from '../entities/boss';
import { Npc } from '../entities/npc';
import { Loot, type Drop } from '../entities/loot';
import { Projectiles } from '../entities/projectile';
import type { Actor } from '../entities/actor';
import { JutsuSystem } from './jutsu';
import type { Ctx, HitInfo } from './ctx';
import { ScreenFX } from '../ui/screenfx';
import { Hud } from '../ui/hud';
import { TouchControls } from '../ui/touch';
import { Menus } from '../ui/menus';
import { Rng } from '../core/rng';
import { tex } from '../three/toon';
import { CLIPS } from '../three/anim';
import { questById } from '../data/quests';

export type GameState = 'boot' | 'title' | 'creator' | 'loading' | 'play' | 'menu' | 'dead';

interface CampState {
  camp: Camp;
  members: Set<Enemy>;
  pending: number[];
}

const ZONE_MATERIAL: Record<ZoneId, string> = { village: 'iron_ore', desert: 'sand_glass', falls: 'river_pearl', rain: 'storm_shard' };

const NPC_CHATTER: Record<string, string[]> = {
  merchant: ['Fresh rations, ki pills and the finest masks this side of the river!', 'Ryo? Mon? I take anything shiny.'],
  villager: ['Have you seen the view from the Guardian Overlook? Breathtaking.', 'The Lantern Order keeps us safe. Mostly.', 'They say a serpent sleeps beneath the Mirror Falls.', 'Psst. Try climbing the pagoda. Something glitters up there.'],
  smith: ['Bring me ore and silk and I will make you armour fit for a jonin.', 'A blade is only as good as the hand that holds it.'],
  captain: ['The gate holds. Thanks to you.', 'Stay sharp out there.'],
  mentor: ['Remember: zanshin. Stay aware, even after victory.', 'Your form is improving. Keep training.'],
  scout: ['The dunes hide more than sand.', 'Watch out for the golems near the keep.'],
  hermit: ['The water remembers everything.', 'Breathe. Listen to the falls.'],
  informant: ['Keep your voice down. The Syndicate has ears everywhere.', 'Rain hides footsteps. Use it.'],
};

export class Game {
  readonly canvas: HTMLCanvasElement;
  readonly ui: HTMLElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam: CameraRig;
  readonly input: Input;
  readonly audio = audio;
  vfx: VFX;
  readonly sky = new Sky();
  weather: WeatherFx | null = null;
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  readonly sun = new THREE.DirectionalLight(0xffffff, 2);
  settings: Settings;
  save!: SaveData;
  derived!: Derived;
  zone: Zone | null = null;
  zoneId: ZoneId = 'village';
  night = false;
  player: Player | null = null;
  enemies: Enemy[] = [];
  npcs: Npc[] = [];
  projectiles: Projectiles;
  jutsu: JutsuSystem;
  loot: Loot;
  screen: ScreenFX;
  hud: Hud;
  touch: TouchControls;
  menus: Menus;
  ctx!: Ctx;
  state: GameState = 'boot';
  time = 0;
  timeScale = 1;
  private slowT = 0;
  private camps: CampState[] = [];
  boss: Boss | null = null;
  private bossDefeated = new Set<string>();
  interact: { label: string; kind: string; npc?: Npc; it?: Interactable } | null = null;
  private interactObjs = new Map<string, THREE.Object3D>();
  private oreCd = new Map<string, number>();
  private autosaveT = 30;
  private featT = 2;
  private last = performance.now();
  fps = 60;
  private fpsAcc = 0;
  private fpsN = 0;
  private preview: CharacterModel | null = null;
  private previewYaw = 0;
  private titleT = 0;
  readonly attackTokens = new Set<Actor>();
  private allies: Enemy[] = [];
  private starfallT = 0;
  private reachDone = new Set<string>();
  rng = new Rng(Date.now() & 0xffffff);
  private comboReported = 0;
  private dialogNpc: Npc | null = null;
  private deathShown = false;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.canvas = canvas;
    this.ui = ui;
    this.settings = loadSettings();
    const q = this.settings.quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== 'low', powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.cam = new CameraRig(innerWidth / innerHeight);
    this.input = new Input(canvas);
    this.vfx = new VFX(this.scene, q);
    this.projectiles = new Projectiles(this.scene);
    this.loot = new Loot(this.scene);
    this.jutsu = new JutsuSystem(() => this.ctx);
    this.scene.add(this.sky.group, this.hemi, this.sun, this.sun.target);
    this.sun.castShadow = q !== 'low';
    this.sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -32;
    sc.right = sc.top = 32;
    sc.near = 1;
    sc.far = 220;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.screen = new ScreenFX(ui);
    this.hud = new Hud(ui, this);
    this.touch = new TouchControls(ui, this.input, this);
    this.menus = new Menus(ui, this);
    this.applySettings();
    addEventListener('resize', () => this.resize());
    this.resize();
    // unlock audio on the first gesture
    const unlock = () => {
      audio.unlock();
      audio.setVolumes(this.settings.music, this.settings.sfx);
    };
    addEventListener('pointerdown', unlock, { once: false, passive: true });
    addEventListener('keydown', unlock, { once: false });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'play') this.openMenu('hub');
      if (document.hidden && this.save && this.state !== 'title') this.persist();
    });
  }

  // ---------------------------------------------------------------------------------
  resize() {
    const w = innerWidth, h = innerHeight;
    const q = this.settings.quality;
    const pr = Math.min(devicePixelRatio || 1, q === 'low' ? 1 : q === 'medium' ? 1.5 : 2);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.cam.cam.aspect = w / h;
    // wider field of view in portrait so the action stays visible
    this.cam.baseFov = w < h ? 74 : 62;
    this.cam.cam.updateProjectionMatrix();
    this.vfx.setViewport(h * pr, this.cam.baseFov);
  }

  applySettings() {
    const s = this.settings;
    this.input.sensitivity = s.sensitivity;
    this.input.invertY = s.invertY;
    this.input.rumbleEnabled = s.rumble;
    audio.setVolumes(s.music, s.sfx);
    this.cam.baseDist = 6.2 * s.camDistance;
    this.touch.applySettings(s);
    writeSettings(s);
  }

  setQuality(q: Settings['quality']) {
    if (q === this.settings.quality) return;
    this.settings.quality = q;
    writeSettings(this.settings);
    // rebuild what depends on quality
    this.renderer.shadowMap.enabled = q !== 'low';
    this.sun.castShadow = q !== 'low';
    this.vfx.clear();
    this.vfx = new VFX(this.scene, q);
    this.resize();
    if (this.zone && this.save) this.travel(this.zoneId, { night: this.night, keepPos: true });
  }

  // ---------------------------------------------------------------------------------
  // Boot / title / creator
  boot() {
    this.loadZone('village', false);
    this.state = 'title';
    this.menus.showTitle();
    this.hud.setVisible(false);
    this.touch.setVisible(false);
    audio.setMood('title');
    requestAnimationFrame((t) => this.frame(t));
  }

  startCreator() {
    this.state = 'creator';
    this.menus.showCreator();
  }

  /** Character preview used by the creator (and the character screen). */
  setPreview(char: CharacterDef | null) {
    if (this.preview) {
      this.preview.dispose();
      this.preview = null;
    }
    if (!char) return;
    this.preview = new CharacterModel(char.look, { weapon: char.weapon, outline: true, shadow: false });
    this.scene.add(this.preview.root);
  }

  newGame(char: CharacterDef) {
    this.setPreview(null);
    this.save = newSave(char);
    writeSave(this.save);
    this.startPlay(true);
  }

  continueGame(save: SaveData) {
    this.save = save;
    this.startPlay(false);
  }

  private startPlay(fresh: boolean) {
    this.derived = derive(this.save);
    if (this.player) {
      this.player.dispose();
      for (const t of this.player.trails) t.mesh.removeFromParent();
    }
    this.player = new Player(this.save.char, this.scene, this.settings.quality);
    this.player.hp = this.derived.maxHp;
    this.player.ki = this.derived.maxKi;
    this.scene.add(this.player.model.root);
    this.buildCtx();
    const night = this.save.zone === 'village' && this.wantsNight();
    this.travel(this.save.zone, { night, keepPos: !fresh && !!this.save.pos });
    if (fresh) {
      setTimeout(() => this.screen.banner('ZANSHIN', 'Shinobi Universe Online', 'zone', 3.5), 400);
      setTimeout(() => this.toast(this.input.device === 'touch' ? 'Left stick: move · drag right side: camera · buttons: attack, jump and jutsu' : this.input.device === 'pad' ? 'X / Y attack · A jump · B dodge · hold RB + face button for jutsu' : 'WASD move · mouse look · LMB/RMB attack · Space jump · Shift dodge · 1-4 jutsu', 'info'), 4200);
    }
  }

  private buildCtx() {
    const g = this;
    this.ctx = {
      scene: this.scene,
      get vfx() { return g.vfx; },
      audio,
      input: this.input,
      cam: this.cam,
      get col() { return g.zone!.collision; },
      get zone() { return g.zone!; },
      get time() { return g.time; },
      get player() { return g.player!; },
      get enemies() { return g.enemies; },
      projectiles: this.projectiles,
      jutsu: this.jutsu,
      screen: this.screen,
      get save() { return g.save; },
      get derived() { return g.derived; },
      get settings() { return g.settings; },
      hit: (t, h) => this.resolveHit(t, h),
      slowmo: (s, d) => this.slowmo(s, d),
      quest: (ev) => this.questEvent(ev),
      toast: (t, k) => this.toast(t, k),
      floatText: (p, t, c) => this.hud.floatText(p, t, c),
      spawnEnemy: (type, pos, level, opts) => this.spawnEnemy(type, pos, level, opts),
      attackTokens: this.attackTokens,
    } as Ctx;
  }

  wantsNight() {
    const step = currentStep(this.save);
    const q = activeQuest(this.save);
    return !!q && q.id === 'q7' && !!step && (step.t === 'travel' || step.t === 'goto' || step.t === 'boss');
  }

  // ---------------------------------------------------------------------------------
  // Zones
  private loadZone(id: ZoneId, night: boolean) {
    this.unloadZone();
    const q = this.settings.quality;
    const zone = ZONE_BUILDERS[id]({ quality: q, night, shadows: q !== 'low' });
    this.zone = zone;
    this.zoneId = id;
    this.night = night;
    this.scene.add(zone.group);
    this.sky.apply(zone.sky);
    const far = q === 'low' ? zone.sky.fogFar * 0.7 : zone.sky.fogFar;
    this.scene.fog = new THREE.Fog(zone.sky.fog, zone.sky.fogNear * (q === 'low' ? 0.7 : 1), far);
    this.cam.cam.far = far + 200;
    this.cam.cam.updateProjectionMatrix();
    this.hemi.color.set(zone.sky.hemiSky);
    this.hemi.groundColor.set(zone.sky.hemiGround);
    this.hemi.intensity = zone.sky.hemiIntensity;
    this.sun.color.set(zone.sky.sun);
    this.sun.intensity = zone.sky.sunIntensity;
    this.weather = zone.weather !== 'none' ? new WeatherFx(zone.weather, q) : null;
    if (this.weather) this.scene.add(this.weather.obj);
    this.buildInteractObjs();
  }

  private unloadZone() {
    for (const e of this.enemies) e.dispose();
    this.enemies = [];
    this.allies = [];
    for (const n of this.npcs) n.dispose();
    this.npcs = [];
    this.camps = [];
    this.boss = null;
    this.attackTokens.clear();
    this.projectiles.clear();
    this.loot.clear();
    this.jutsu.clear();
    this.vfx.clear();
    for (const o of this.interactObjs.values()) o.removeFromParent();
    this.interactObjs.clear();
    if (this.weather) {
      this.weather.obj.removeFromParent();
      this.weather.dispose();
      this.weather = null;
    }
    if (this.zone) {
      this.zone.group.removeFromParent();
      this.zone.dispose();
      this.zone = null;
    }
  }

  private buildInteractObjs() {
    const z = this.zone!;
    const crystalGeo = new THREE.OctahedronGeometry(0.5, 0);
    for (const it of z.interactables) {
      if (it.kind === 'shard') {
        if (this.save?.shards.includes(it.id)) continue;
        const g = new THREE.Group();
        const m = new THREE.Mesh(crystalGeo, new THREE.MeshBasicMaterial({ color: 0xbff4ff }));
        m.scale.set(0.7, 1.3, 0.7);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow(), color: 0x7fd8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        s.scale.setScalar(2.6);
        g.add(m, s);
        g.position.copy(it.pos).setY(it.pos.y + 1);
        this.scene.add(g);
        this.interactObjs.set(it.id, g);
      } else if (it.kind === 'ore') {
        const g = new THREE.Group();
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), new THREE.MeshToonMaterial({ color: 0x6a6670 }));
        rock.scale.set(1.2, 0.8, 1);
        rock.position.y = 0.4;
        g.add(rock);
        const col = { village: 0xff9a3a, desert: 0xffd36a, falls: 0x9be8ff, rain: 0xa98bff }[z.id];
        for (let i = 0; i < 4; i++) {
          const c = new THREE.Mesh(crystalGeo, new THREE.MeshBasicMaterial({ color: col }));
          const a = i * 1.7;
          c.position.set(Math.cos(a) * 0.5, 0.9 + (i % 2) * 0.2, Math.sin(a) * 0.5);
          c.scale.set(0.3, 0.7, 0.3);
          c.rotation.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
          g.add(c);
        }
        g.position.copy(it.pos);
        this.scene.add(g);
        this.interactObjs.set(it.id, g);
      } else if (it.kind === 'meditate' || it.kind === 'travel' || it.kind === 'forge' || it.kind === 'market' || it.kind === 'board') {
        // floating glyph marker so the spot is easy to find
        const glyph = { meditate: '瞑', travel: '旅', forge: '鍛', market: '市', board: '札' }[it.kind];
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.sigil(glyph, it.kind === 'travel' ? '#9b7bff' : it.kind === 'meditate' ? '#7fd8ff' : '#ffd23f'), transparent: true, depthWrite: false, opacity: 0.9 }));
        s.scale.setScalar(1.4);
        s.position.copy(it.pos).setY(it.pos.y + 3.2);
        this.scene.add(s);
        this.interactObjs.set(it.id, s);
      }
    }
  }

  /** Travel to a zone (loading screen, rebuild, place player). */
  travel(id: ZoneId, o: { night?: boolean; keepPos?: boolean; at?: THREE.Vector3; yaw?: number } = {}) {
    this.state = 'loading';
    this.menus.loading(true, ZONE_INFO[id].name);
    this.hud.setVisible(false);
    this.touch.setVisible(false);
    // let the loading screen paint before the heavy rebuild
    setTimeout(() => {
      const night = id === 'village' && !!o.night;
      this.loadZone(id, night);
      const z = this.zone!;
      const p = this.player!;
      this.scene.add(p.model.root);
      let pos = z.spawn.clone();
      let yaw = z.spawnYaw;
      if (o.keepPos && this.save.pos && this.save.zone === id) pos = new THREE.Vector3(...this.save.pos);
      if (o.at) pos = o.at.clone();
      if (o.yaw !== undefined) yaw = o.yaw;
      pos.y = z.collision.groundAt(pos.x, pos.z, pos.y + 2, 4);
      p.resetForSpawn(pos, yaw);
      p.hp = this.derived.maxHp;
      p.ki = this.derived.maxKi;
      this.cam.snapBehind(yaw);
      this.cam.focus.copy(pos);
      this.save.zone = id;
      this.spawnNpcs();
      this.spawnCamps();
      this.checkBoss();
      this.state = 'play';
      this.menus.loading(false);
      this.menus.close();
      this.hud.setVisible(true);
      this.touch.setVisible(true);
      this.input.gameplayActive = true;
      audio.setMood(night ? 'night' : z.mood);
      this.screen.banner(z.name + (night ? ' · Night' : ''), z.subtitle, 'zone');
      this.questEvent({ type: 'zone', zone: id, night });
      this.refreshNpcMarkers();
      this.persist();
    }, 60);
  }

  private spawnNpcs() {
    const z = this.zone!;
    for (const d of z.npcs) {
      const n = new Npc(d, z.collision, this.settings.quality);
      this.scene.add(n.model.root);
      this.npcs.push(n);
    }
  }

  private campActive(c: Camp) {
    if (!c.event) return !this.night || this.zoneId !== 'village' || c.id.startsWith('tg');
    const step = currentStep(this.save);
    return !!step && step.t === 'kill' && step.event === c.event;
  }

  /** Event camps (a siege, a sparring match) appear the moment their quest step starts. */
  private syncCamps() {
    if (!this.zone || !this.player) return;
    for (const cs of this.camps) {
      if (!cs.camp.event || !this.campActive(cs.camp)) continue;
      const missing = cs.camp.count - cs.members.size - cs.pending.length;
      for (let i = 0; i < missing; i++) this.spawnCampMember(cs);
    }
  }

  private spawnCamps() {
    const z = this.zone!;
    for (const c of z.camps) {
      const cs: CampState = { camp: c, members: new Set(), pending: [] };
      this.camps.push(cs);
      if (!this.campActive(c)) continue;
      for (let i = 0; i < c.count; i++) this.spawnCampMember(cs);
    }
    // the night siege of the finale: Hollow agents roam the village
    if (this.night && this.zoneId === 'village') {
      const pts = [new THREE.Vector3(0, 0, 40), new THREE.Vector3(-40, 0, 0), new THREE.Vector3(40, 0, -10), new THREE.Vector3(-60, 0, -120), new THREE.Vector3(10, 0, 90)];
      pts.forEach((p, i) => {
        const camp: Camp = { id: 'night_' + i, pos: p, radius: 10, types: ['agent', 'agent', 'enforcer'], count: 3, level: [24, 28], respawn: 40 };
        const cs: CampState = { camp, members: new Set(), pending: [] };
        this.camps.push(cs);
        for (let k = 0; k < camp.count; k++) this.spawnCampMember(cs);
      });
    }
    this.updateAllies();
  }

  private spawnCampMember(cs: CampState) {
    const c = cs.camp;
    const type = c.types[Math.floor(Math.random() * c.types.length)];
    const col = this.zone!.collision;
    const pos = new THREE.Vector3();
    // pick open ground near the camp's own level: not a rooftop and not inside a building
    for (let tries = 0; ; tries++) {
      const a = Math.random() * Math.PI * 2, r = tries < 8 ? Math.random() * c.radius : 0;
      pos.set(c.pos.x + Math.cos(a) * r, 0, c.pos.z + Math.sin(a) * r);
      if (type === 'dummy') pos.set(c.pos.x + Math.cos(cs.members.size * 1.6) * c.radius * 0.6, 0, c.pos.z + Math.sin(cs.members.size * 1.6) * c.radius * 0.6);
      const base = c.pos.y > 0.5 ? c.pos.y : col.terrain(pos.x, pos.z);
      pos.y = col.groundAt(pos.x, pos.z, base + 1.5, 0);
      if (r === 0 || type === 'dummy' || col.groundAt(pos.x, pos.z, 300, 0) - pos.y < 2.5) break;
    }
    const lvl = c.level[0] + Math.floor(Math.random() * (c.level[1] - c.level[0] + 1));
    const e = this.spawnEnemy(type, pos, lvl, { campId: c.id });
    cs.members.add(e);
    return e;
  }

  spawnEnemy(type: string, pos: THREE.Vector3, level: number, opts: { boss?: string; aggro?: boolean; campId?: string } = {}): Enemy {
    let e: Enemy;
    if (opts.boss) {
      const b = new Boss(opts.boss, this.settings.quality);
      b.attachTo(this.scene);
      e = b;
    } else {
      e = new Enemy(type, level, { quality: this.settings.quality });
      this.scene.add(e.model.root);
    }
    e.pos.copy(pos);
    e.home.copy(pos);
    e.campId = opts.campId ?? null;
    e.yaw = Math.random() * Math.PI * 2;
    if (e instanceof Boss) {
      e.anchor.copy(pos);
      e.yaw = Math.atan2(this.player!.pos.x - pos.x, this.player!.pos.z - pos.z);
    }
    this.enemies.push(e);
    if (opts.aggro && this.ctx) e.setAggro(this.ctx, true);
    return e;
  }

  private updateAllies() {
    // Lantern guards help hold the gate during the siege
    const siege = this.camps.some((c) => c.camp.event === 'siege' && this.campActive(c.camp));
    if (siege && this.allies.length === 0 && this.zone?.pois.gate) {
      for (let i = 0; i < 3; i++) {
        const g = this.zone.pois.gate.clone().add(new THREE.Vector3(-6 + i * 6, 0, -12));
        g.y = this.zone.collision.groundAt(g.x, g.z, 100, 0);
        const a = this.spawnEnemy('guard', g, 6);
        a.respawnable = false;
        this.allies.push(a);
      }
    }
  }

  private checkBoss() {
    const step = currentStep(this.save);
    if (!step || step.t !== 'boss' || step.zone !== this.zoneId || this.boss) return;
    if (this.bossDefeated.has(step.boss)) return;
    const poi = this.zone!.pois[step.poi];
    if (!poi) return;
    const pos = poi.clone();
    pos.y = this.zone!.collision.groundAt(pos.x, pos.z, pos.y + 30, 0);
    if (step.boss === 'mizuchi') pos.y = 0;
    this.boss = this.spawnEnemy('boss', pos, BOSSES[step.boss].level, { boss: step.boss }) as Boss;
    this.boss.respawnable = false;
  }

  // ---------------------------------------------------------------------------------
  // Main loop
  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    const rawDt = Math.min(0.05, Math.max(0.0001, (now - this.last) / 1000));
    this.last = now;
    this.fpsAcc += rawDt;
    this.fpsN++;
    if (this.fpsAcc > 0.5) {
      this.fps = Math.round(this.fpsN / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsN = 0;
    }
    this.input.update(rawDt);
    this.input.gameplayActive = this.state === 'play';
    if (this.state === 'play') {
      this.handleGlobalInput();
      if (this.slowT > 0) {
        this.slowT -= rawDt;
        if (this.slowT <= 0) this.timeScale = 1;
      }
      this.simulate(rawDt * this.timeScale, rawDt);
    } else if (this.state === 'dead') {
      this.simulate(rawDt * 0.5, rawDt);
    } else if (this.state === 'title' || this.state === 'creator' || this.state === 'loading') {
      this.ambient(rawDt);
    } else if (this.state === 'menu') {
      // keep the world rendered but frozen; let cloth settle
      this.vfx.update(0);
    }
    this.menus.update(rawDt);
    if (this.player && this.save) this.hud.update(rawDt);
    this.touch.update();
    this.screen.update(rawDt, {
      hpFrac: this.player && this.state === 'play' ? this.player.hp / this.player.maxHp : 1,
      speed: this.player && this.state === 'play' ? Math.hypot(this.player.vel.x, this.player.vel.z) : 0,
      slowmo: this.timeScale < 0.9 && this.state === 'play',
      dead: this.state === 'dead',
    });
    this.renderer.render(this.scene, this.cam.cam);
    audio.tick();
    if (this.save && this.state === 'play') this.save.playTime += rawDt;
  }

  /** Title / creator background: slow cinematic camera over the zone. */
  private ambient(dt: number) {
    this.titleT += dt;
    const z = this.zone;
    if (!z) return;
    const c = this.cam.cam;
    if (this.state === 'creator' && this.preview) {
      // preview on the overlook terrace, facing the camera, with the village below behind them
      const base = z.pois.overlook ?? z.spawn;
      const p = new THREE.Vector3(base.x, 0, base.z + 7.5);
      p.y = z.collision.groundAt(p.x, p.z, base.y + 6, 0);
      this.preview.root.position.copy(p);
      this.previewYaw += dt * 0.45;
      this.preview.root.rotation.y = Math.PI + Math.sin(this.previewYaw) * 0.55;
      this.preview.update(dt, { speed: 0, grounded: true, vy: 0, airTime: 0, glide: false, wall: 'none', block: false, combat: false, sprint: false, meditate: false, turn: 0, localVel: { x: 0, z: 0 }, weapon: this.preview.weaponKind });
      const portrait = innerWidth < innerHeight;
      const side = portrait ? 0 : 0.85;
      // in portrait the creator panel covers the lower half, so frame the character in the top part
      const camPos = p.clone().add(new THREE.Vector3(side, portrait ? 1.3 : 1.5, portrait ? -6.2 : -3.5));
      c.position.lerp(camPos, 1 - Math.exp(-6 * dt));
      c.lookAt(p.x + side, p.y + (portrait ? -0.75 : 1.05), p.z);
    } else {
      // orbit above the village like the trailer's opening shot
      const t = this.titleT * 0.04;
      const ov = z.pois.overlook ?? new THREE.Vector3(0, 40, -140);
      c.position.set(ov.x + Math.sin(t) * 30, ov.y + 14 + Math.sin(t * 0.7) * 3, ov.z + 8 + Math.cos(t) * 6);
      c.lookAt(0, 6, 20);
    }
    if (c.fov !== 55) {
      c.fov = 55;
      c.updateProjectionMatrix();
    }
    this.sky.update(dt, c.position);
    this.weather?.update(dt, c.position, this.titleT);
    z.update(dt, this.titleT);
    this.vfx.update(dt);
    this.updateFireFx(dt);
  }

  private handleGlobalInput() {
    const inp = this.input;
    if (inp.pressed('pause')) return this.openMenu('hub');
    if (inp.pressed('map')) return this.openMenu('map');
    if (inp.pressed('inventory')) return this.openMenu('inventory');
    if (inp.pressed('skills')) return this.openMenu('jutsu');
    if (inp.pressed('quests')) return this.openMenu('quests');
    if (inp.pressed('character')) return this.openMenu('character');
    if (inp.pressed('camReset') && this.player) this.cam.snapBehind(this.player.yaw);
  }

  openMenu(tab: string) {
    if (this.state !== 'play') return;
    this.state = 'menu';
    this.input.consumeAll();
    this.input.releasePointer();
    this.touch.setVisible(false);
    this.persist();
    audio.ui('open');
    if (tab === 'forge') this.menus.openForge();
    else if (tab === 'market') this.menus.openMarket();
    else if (tab === 'board') this.menus.openBoard();
    else if (tab === 'travel') this.menus.openHub('map');
    else this.menus.openHub(tab);
  }

  /** Called by menus when they close. */
  resume() {
    if (this.state !== 'menu') return;
    this.state = 'play';
    this.input.consumeAll();
    this.touch.setVisible(true);
    this.hud.setVisible(true);
    this.derived = derive(this.save);
    this.refreshNpcMarkers();
  }

  private simulate(dt: number, rawDt: number) {
    const p = this.player!;
    const z = this.zone!;
    this.time += dt;
    // camera look (uses real time so slow-mo doesn't slow the camera)
    if (this.state === 'play') this.cam.addLook(this.input.look.x, this.input.look.y, this.time);
    p.update(dt, this.ctx);
    // enemies
    for (const e of this.enemies) {
      const far = e.pos.distanceToSquared(p.pos) > 130 * 130 && !e.boss;
      if (far !== e.culled) {
        e.culled = far;
        e.model.root.visible = !far;
      }
      if (far && !e.dead) continue;
      e.update(dt, this.ctx);
    }
    this.cleanupEnemies(dt);
    for (const n of this.npcs) {
      if (n.pos.distanceToSquared(p.pos) < 90 * 90) {
        n.model.root.visible = true;
        n.update(dt, p.pos, z.collision);
      } else n.model.root.visible = false;
    }
    this.projectiles.update(dt, this.ctx);
    this.jutsu.update(dt);
    this.vfx.update(dt);
    this.loot.update(dt, z.collision, p.pos, (d) => this.collect(d));
    this.updateInteractables(dt);
    // camera
    const hs = Math.hypot(p.vel.x, p.vel.z);
    const moveYaw = hs > 1 ? Math.atan2(p.vel.x, p.vel.z) : null;
    this.cam.distMul = this.boss && this.boss.aggro ? 1.35 : 1;
    this.cam.update(rawDt, this.time, p.pos, moveYaw, hs, z.collision, this.input.wheel);
    this.input.wheel = 0;
    this.sky.update(dt, this.cam.cam.position);
    this.weather?.update(dt, this.cam.cam.position, this.time);
    z.update(dt, this.time);
    this.updateFireFx(dt);
    // shadow follows the player
    this.sun.position.copy(p.pos).addScaledVector(z.sky.sunDir, 90);
    this.sun.target.position.copy(p.pos);
    // music intensity
    const engaged = this.enemies.some((e) => e.aggro && e.team === 'enemy' && !e.dead && e.def.ai !== 'dummy');
    audio.setCombat(this.boss && this.boss.aggro && !this.boss.dead ? 1 : engaged ? 0.7 : 0);
    if (this.state !== 'play') return;
    this.checkInteract();
    this.checkReach();
    this.checkCombo();
    this.updateStarfall(dt);
    // death
    if (p.dead && p.deathT > 1.6 && !this.deathShown) {
      this.deathShown = true;
      this.state = 'dead';
      this.touch.setVisible(false);
      this.menus.showDeath();
    }
    this.featT -= rawDt;
    if (this.featT <= 0) {
      this.featT = 2;
      this.checkFeats();
      this.checkBoss();
      this.syncCamps();
    }
    this.autosaveT -= rawDt;
    if (this.autosaveT <= 0) {
      this.autosaveT = 30;
      this.persist();
    }
  }

  private cleanupEnemies(dt: number) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.removed) continue;
      e.dispose();
      this.enemies.splice(i, 1);
      this.attackTokens.delete(e);
      if (this.boss === e) this.boss = null;
      for (const cs of this.camps) {
        if (cs.members.delete(e) && e.respawnable && this.campActive(cs.camp)) cs.pending.push(e.def.ai === 'dummy' ? 2.5 : cs.camp.respawn);
      }
    }
    // respawn camp members while the player is away (dummies respawn right away)
    const p = this.player!;
    for (const cs of this.camps) {
      for (let k = cs.pending.length - 1; k >= 0; k--) {
        cs.pending[k] -= dt;
        // dummies and quest-event waves come back even while the player is nearby
        const far = !!cs.camp.event || cs.camp.types.includes('dummy') || p.pos.distanceTo(cs.camp.pos) > 35;
        if (cs.pending[k] <= 0 && far) {
          cs.pending.splice(k, 1);
          if (this.campActive(cs.camp)) this.spawnCampMember(cs);
        }
      }
    }
  }

  private fireT = 0;
  private updateFireFx(dt: number) {
    const fires = this.zone?.fires;
    if (!fires?.length) return;
    this.fireT -= dt;
    if (this.fireT > 0) return;
    this.fireT = this.settings.quality === 'low' ? 0.12 : 0.05;
    const cp = this.cam.cam.position;
    for (const f of fires) {
      if (f.distanceToSquared(cp) > 80 * 80) continue;
      this.vfx.burst(f, { count: 1, color: 0xff7a2a, color2: 0xffd23f, speed: 0.6, up: 2.5, life: 0.7, size: 0.6, sizeEnd: 0.1, radius: 0.3 });
    }
  }

  /** Fireballs raining over the village during the night finale. */
  private updateStarfall(dt: number) {
    if (!this.night || this.zoneId !== 'village' || this.bossDefeated.has('hollow_final')) return;
    this.starfallT -= dt;
    if (this.starfallT > 0) return;
    this.starfallT = 1.2 + Math.random() * 1.5;
    const p = this.player!.pos;
    const a = Math.random() * Math.PI * 2, r = 25 + Math.random() * 60;
    const to = new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
    to.y = this.zone!.collision.groundAt(to.x, to.z, 300, 0);
    const from = to.clone().add(new THREE.Vector3(-30, 70, 20));
    this.projectiles.spawn({
      team: 'enemy', owner: null, kind: 'fireball', pos: from, vel: to.clone().sub(from).multiplyScalar(1 / 1.6), dmg: 0, radius: 0.5, life: 1.62, color: 0xff5a1f, color2: 0xffd23f, size: 3.2, explode: 0.01,
      onExplode: (pt) => {
        this.vfx.impact(pt, 0xff5a1f, 3);
        this.vfx.burst(pt, { count: 30, color: 0xff7a2a, color2: 0xffd23f, speed: 8, up: 5, life: 1, size: 1 });
        this.vfx.puff(pt, { count: 6, color: 0x333333, speed: 2, up: 3, life: 2, size: 3, sizeEnd: 6, radius: 2 });
        this.vfx.light(pt, 0xff5a1f, 80, 0.5);
        if (pt.distanceTo(p) < 40) this.cam.shake(0.15);
        audio.explosion(0.6);
      },
    });
  }

  // ---------------------------------------------------------------------------------
  // Combat resolution
  resolveHit(target: Actor, h: HitInfo): boolean {
    if (target.dead) return false;
    const p = this.player!;
    if (target === p) return this.hitPlayer(h);
    const e = target as Enemy;
    if (!e.hittable) return false;
    if (h.attacker && h.attacker.team === e.team) return false;
    let dmg = h.dmg;
    if (h.raw) dmg *= 1 - e.reduction;
    dmg = Math.max(1, Math.round(dmg * e.vulnMul));
    if (e.def.ai === 'ally') dmg = Math.round(dmg * 0.3);
    e.hp -= dmg;
    e.lastHitBy = h.attacker;
    if (h.hitstop) e.hitstop = Math.max(e.hitstop, h.hitstop);
    const point = h.point ?? e.center(new THREE.Vector3());
    const elc = h.element && h.element !== 'none' ? ELEMENTS[h.element].color : 0xffffff;
    const big = h.crit || h.stagger || h.lift > 6;
    this.vfx.impact(point, elc, big ? 1.3 : 0.8, h.dir);
    this.vfx.sparks(point, h.dir, h.kind === 'melee' ? 0xfff2c0 : elc, big ? 14 : 7);
    if (h.kind === 'melee') audio.slashHit();
    else audio.hit(big ? 1.2 : 0.8);
    if (h.attacker === p || (h.attacker && h.attacker.team === 'player' && e.team === 'enemy')) {
      const cls = h.crit ? 'dmg crit' : h.kind === 'jutsu' || h.kind === 'ult' ? `dmg el-${h.element}` : 'dmg';
      this.hud.floatText(point.clone().setY(point.y + 0.6), h.crit ? `${dmg}!` : String(dmg), cls);
    }
    if (h.attacker === p) p.onDealtHit(this.ctx, dmg, h.kind);
    if (e.team === 'player') e.hp = Math.max(1, e.hp); // allies can't die
    if (e.hp <= 0) {
      this.killEnemy(e, h);
      return true;
    }
    e.react(h, this.ctx);
    return true;
  }

  private perfectCd = 0;
  private hitPlayer(h: HitInfo): boolean {
    const p = this.player!;
    if (p.dead || this.state !== 'play') return false;
    const a = h.attacker;
    const dw = p.dodgeWindow();
    if (dw.inv) {
      if (dw.perfect && this.time > this.perfectCd) {
        this.perfectCd = this.time + 1.2;
        this.slowmo(0.3, 0.6);
        p.ki = Math.min(p.maxKi, p.ki + 20);
        if (this.save.ultUnlocked) p.ult = Math.min(100, p.ult + 8);
        this.hud.floatText(p.center(new THREE.Vector3()).setY(p.pos.y + 2.3), 'PERFECT DODGE', 'perfect');
        this.screen.flash('#bfe8ff', 0.15);
        audio.parry();
        p.spawnGhost(this.ctx, 0x9fdcff);
        this.save.counters.perfect = (this.save.counters.perfect ?? 0) + 1;
      }
      return false;
    }
    if (p.invuln > 0) return false;
    if (a && h.kind !== 'projectile') {
      const res = p.tryBlock(a.pos.x, a.pos.z, h.unblockable);
      if (res === 'parry') {
        audio.parry();
        this.slowmo(0.35, 0.35);
        p.ki = Math.min(p.maxKi, p.ki + 15);
        if (this.save.ultUnlocked) p.ult = Math.min(100, p.ult + 6);
        const pt = p.center(new THREE.Vector3()).lerp(a.center(new THREE.Vector3()), 0.5);
        this.vfx.impact(pt, 0xffe680, 1.4);
        this.vfx.sparks(pt, h.dir.clone().negate(), 0xffe680, 20);
        this.hud.floatText(pt.clone().setY(pt.y + 0.8), 'PARRY!', 'perfect');
        this.cam.shake(0.2);
        this.input.rumble(0.6, 90);
        if (!(a as Enemy).boss || Math.random() < 0.5) a.react({ ...h, attacker: p, dmg: 0, knock: 5, lift: 0, stagger: true, dir: h.dir.clone().negate() }, this.ctx);
        a.hitstop = 0.15;
        this.save.counters.parries = (this.save.counters.parries ?? 0) + 1;
        return false;
      }
      if (res === 'block') {
        const chip = Math.max(1, Math.round(h.dmg * 0.15 * (1 - this.derived.reduction)));
        p.hp = Math.max(1, p.hp - chip);
        audio.block();
        const pt = p.center(new THREE.Vector3()).addScaledVector(h.dir, -0.6);
        this.vfx.sparks(pt, h.dir.clone().negate(), 0xbfe0ff, 10);
        this.vfx.vring(pt, p.yaw, 0x9fd0ff, 0.9, 0.2);
        p.vel.addScaledVector(h.dir, 3);
        this.input.rumble(0.3, 50);
        return false;
      }
    } else if (h.kind === 'projectile' && p.blocking && !h.unblockable) {
      // blocking also stops thrown weapons from the front
      const res = a ? p.tryBlock(a.pos.x, a.pos.z) : 'block';
      if (res) {
        audio.block();
        this.vfx.sparks(p.center(new THREE.Vector3()), h.dir.clone().negate(), 0xbfe0ff, 8);
        return false;
      }
    }
    let dmg = h.dmg * (1 - this.derived.reduction) * (1 - p.guard);
    dmg = Math.max(1, Math.round(dmg));
    p.hp -= dmg;
    p.inCombatT = 6;
    p.lastHitBy = a;
    p.combo = 0;
    if (h.hitstop) p.hitstop = Math.max(p.hitstop, h.hitstop * 0.7);
    this.hud.floatText(p.center(new THREE.Vector3()).setY(p.pos.y + 2), String(dmg), 'dmg hurt');
    this.screen.hurt(dmg / p.maxHp * 3);
    this.cam.shake(0.18 + Math.min(0.4, dmg / p.maxHp * 2));
    this.input.rumble(0.5 + Math.min(0.5, dmg / p.maxHp * 3), 100);
    audio.hurt();
    this.vfx.impact(h.point ?? p.center(new THREE.Vector3()), 0xff4a4a, 0.9, h.dir);
    if (h.burn) p.burn = Math.max(p.burn, h.burn * 0.6);
    if (this.save.ultUnlocked) p.ult = Math.min(100, p.ult + 1.5 * this.derived.ultGain);
    if (p.hp <= 0) {
      p.die(this.ctx);
      p.vel.addScaledVector(h.dir, 4);
      this.save.counters.deaths = (this.save.counters.deaths ?? 0) + 1;
      return true;
    }
    // guard (granite skin) gives super armour against light hits
    if (p.guard > 0 && !h.stagger && h.lift < 5) {
      p.model.flash(0xd8a45a, 0.1);
      return true;
    }
    if (p.state === 'cast' && p.castControl) return true;
    p.react(h, this.ctx);
    p.atk = null;
    return true;
  }

  private killEnemy(e: Enemy, h: HitInfo) {
    e.die(this.ctx);
    e.releaseToken(this.ctx);
    // death launch
    e.vel.addScaledVector(h.dir, 5);
    e.vel.y = Math.max(e.vel.y, 5);
    e.grounded = false;
    const p = this.player!;
    if (p.lock === e) p.lock = null;
    if (e.team === 'player' || e.rewarded) return;
    e.rewarded = true;
    const c = this.save.counters;
    c.kills = (c.kills ?? 0) + 1;
    c['kill_' + e.kind] = (c['kill_' + e.kind] ?? 0) + 1;
    // rewards
    const at = e.center(new THREE.Vector3());
    if (e.boss) {
      this.onBossDefeated(e as Boss);
      return;
    }
    const def = ENEMIES[e.kind] ?? e.def;
    const lvlGap = e.level - this.save.level;
    const xp = Math.round(def.xp * (1 + 0.3 * (e.level - 1)) * (lvlGap < -5 ? 0.3 : 1));
    this.giveXp(xp, at);
    if (def.mon[1] > 0) {
      const mon = Math.round((def.mon[0] + Math.random() * (def.mon[1] - def.mon[0])) * (1 + 0.15 * (e.level - 1)));
      const n = Math.min(4, 1 + Math.floor(mon / 20));
      for (let i = 0; i < n; i++) this.loot.spawn(at, { kind: 'mon', amount: Math.round(mon / n) });
    }
    for (const d of def.drops) if (Math.random() < d.chance) this.loot.spawn(at, { kind: 'item', id: d.id, amount: d.qty[0] + Math.floor(Math.random() * (d.qty[1] - d.qty[0] + 1)) });
    if (Math.random() < def.gearChance) {
      const slot = e.kind === 'sparring' ? 'head' : SLOTS[Math.floor(Math.random() * SLOTS.length)];
      const g = generateGear(slot as Slot, e.kind === 'sparring' ? 1 : rollRarity(this.rng, 0), Math.max(1, e.level), this.rng);
      this.loot.spawn(at, { kind: 'gear', amount: 1, gear: g });
    }
    if (Math.random() < 0.18) this.loot.spawn(at, { kind: 'health', amount: 0.15 });
    if (Math.random() < 0.18) this.loot.spawn(at, { kind: 'ki', amount: 0.25 });
    this.questEvent({ type: 'kill', what: e.kind, zone: this.zoneId });
    // bounty
    const b = this.save.bounty;
    if (b && b.zone === this.zoneId && (b.target === 'any' || b.target === e.kind) && b.progress < b.n) {
      b.progress++;
      if (b.progress >= b.n) {
        this.save.mon += b.reward;
        this.giveXp(Math.round(b.reward * 0.8), p.center(new THREE.Vector3()));
        this.toast(`Bounty complete! +${b.reward} Mon`, 'good');
        audio.levelUp();
        this.save.counters.bounties = (c.bounties ?? 0) + 1;
        this.save.bounty = null;
      }
    }
  }

  private onBossDefeated(b: Boss) {
    const def = b.boss!;
    this.bossDefeated.add(def.id);
    this.save.counters.bosses = (this.save.counters.bosses ?? 0) + 1;
    this.save.counters['boss_' + def.id] = 1;
    this.slowmo(0.2, 1.6);
    this.screen.flash('#ffffff', 0.4);
    this.cam.shake(0.6);
    audio.explosion(2);
    const at = b.center(new THREE.Vector3());
    this.vfx.pillar(b.pos, ELEMENTS[def.element].color, 3, 20, 2, false, 5);
    this.vfx.burst(at, { count: 80, color: ELEMENTS[def.element].color, color2: 0xffffff, speed: 14, up: 6, life: 1.4, size: 1 });
    setTimeout(() => this.screen.banner('VICTORY', `${def.name}, ${def.title}, defeated`, 'boss', 4), 900);
    this.giveXp(def.xp, at);
    for (let i = 0; i < 8; i++) this.loot.spawn(at, { kind: 'mon', amount: Math.round(def.mon / 8) });
    for (const l of def.loot) this.loot.spawn(at, { kind: 'gear', amount: 1, gear: generateGear(l.slot, l.rarity, def.level, this.rng) });
    this.loot.spawn(at, { kind: 'item', id: 'spirit_crystal', amount: 2 });
    // clear the remaining summons
    for (const e of this.enemies) if (!e.campId && !e.dead && e !== b && e.team === 'enemy') e.hp = 0, e.die(this.ctx), (e.rewarded = true);
    setTimeout(() => {
      const pl = this.player;
      if (pl && pl.state === 'free' && pl.grounded) pl.model.anim.play(CLIPS.victory);
    }, 1800);
    this.questEvent({ type: 'boss', id: def.id });
    if (def.id === 'zaruk' && !this.save.ultUnlocked) this.unlockUlt();
  }

  unlockUlt() {
    this.save.ultUnlocked = true;
    this.player!.ult = 100;
    const u = this.player!.jutsu[4];
    setTimeout(() => {
      this.screen.banner('ULTIMATE UNLOCKED', `${u.name}: fill the meter by fighting, then press ${this.input.device === 'pad' ? 'RB + LB' : this.input.device === 'touch' ? 'the ULT button' : 'R'}`, 'level', 5);
      audio.ultimate();
    }, 4500);
  }

  giveXp(xp: number, at: THREE.Vector3) {
    const before = this.save.level;
    const gained = grantXp(this.save, xp);
    this.hud.floatText(at.clone().setY(at.y + 1.2), `+${xp} XP`, 'xp');
    if (gained > 0) this.onLevelUp(before);
  }

  private onLevelUp(before: number) {
    const s = this.save;
    const p = this.player!;
    this.derived = derive(s);
    p.maxHp = this.derived.maxHp;
    p.hp = p.maxHp;
    p.ki = this.derived.maxKi;
    audio.levelUp();
    this.screen.banner(`LEVEL ${s.level}`, `+${s.level - before} Skill Point${s.level - before > 1 ? 's' : ''} · open Jutsu & Skills to spend`, 'level');
    this.vfx.pillar(p.pos, 0xffd23f, 1.6, 10, 1.4, false, 5);
    this.vfx.ring(p.pos, 0xffd23f, 4, 0.8, 0.05, true);
    this.vfx.burst(p.center(new THREE.Vector3()), { count: 50, color: 0xffd23f, color2: 0xffffff, speed: 6, up: 6, life: 1.2, size: 0.5 });
    for (const j of p.jutsu) if (j.slot < 4 && j.unlock > before && j.unlock <= s.level) setTimeout(() => this.toast(`New jutsu unlocked: ${j.name}!`, 'good'), 1200);
    if (s.level >= 12 && !s.ultUnlocked) this.unlockUlt();
    this.persist();
  }

  private collect(d: Drop) {
    const s = this.save;
    const p = this.player!;
    switch (d.kind) {
      case 'mon':
        s.mon += d.amount;
        audio.pickup();
        break;
      case 'health':
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * d.amount);
        audio.pickup();
        break;
      case 'ki':
        p.ki = Math.min(p.maxKi, p.ki + p.maxKi * d.amount);
        audio.pickup();
        break;
      case 'item': {
        const it = ITEMS[d.id!];
        addStack(s.inventory, d.id!, d.amount);
        this.toast(`${it.icon} ${it.name} ×${d.amount}`, 'loot');
        audio.pickup();
        this.questEvent({ type: 'inventory' });
        break;
      }
      case 'gear':
        if (d.gear) {
          s.inventory.push(d.gear);
          this.toast(`${RARITY[d.gear.rarity].name}: ${d.gear.name}`, 'loot');
          audio.pickup();
          s.counters.gear = (s.counters.gear ?? 0) + 1;
        }
        break;
    }
    if (totalWeight(s.inventory) > capacity(s) && this.time > this.weightWarn) {
      this.weightWarn = this.time + 20;
      this.toast('Your bag is over its weight limit! You move slower. Sell or salvage items.', 'warn');
    }
  }
  private weightWarn = 0;

  // ---------------------------------------------------------------------------------
  // Interactions, quests
  private updateInteractables(dt: number) {
    for (const [id, o] of this.interactObjs) {
      if (id.startsWith('shard')) {
        o.rotation.y += dt * 1.5;
        o.position.y += Math.sin(this.time * 2 + o.position.x) * 0.004;
      }
    }
    for (const [id, t] of this.oreCd) {
      const nt = t - dt;
      if (nt <= 0) {
        this.oreCd.delete(id);
        const o = this.interactObjs.get(id);
        if (o) o.visible = true;
      } else this.oreCd.set(id, nt);
    }
  }

  private checkInteract() {
    const p = this.player!;
    const z = this.zone!;
    this.interact = null;
    if (p.state !== 'free' && p.state !== 'meditate') return;
    let best = Infinity;
    for (const n of this.npcs) {
      const d = n.pos.distanceTo(p.pos);
      if (d < 3.2 && d < best) {
        best = d;
        this.interact = { label: `Talk to ${n.def.name}`, kind: 'npc', npc: n };
      }
    }
    for (const it of z.interactables) {
      if (it.kind === 'shard' && this.save.shards.includes(it.id)) continue;
      if (it.kind === 'ore' && this.oreCd.has(it.id)) continue;
      const d = Math.hypot(it.pos.x - p.pos.x, it.pos.z - p.pos.z);
      if (d < it.radius && Math.abs(it.pos.y - p.pos.y) < 3 && d < best) {
        best = d;
        this.interact = { label: it.label, kind: it.kind, it };
      }
    }
    // shards are collected by touching them
    if (this.interact?.kind === 'shard') {
      this.doInteract();
      return;
    }
    if (this.interact && this.input.pressed('interact')) {
      this.input.consume('interact');
      this.doInteract();
    }
  }

  doInteract() {
    const i = this.interact;
    if (!i) return;
    const p = this.player!;
    if (i.npc) {
      this.talkTo(i.npc);
      return;
    }
    const it = i.it!;
    switch (it.kind) {
      case 'forge':
        this.openMenu('forge');
        break;
      case 'market':
        this.openMenu('market');
        break;
      case 'board':
        this.openMenu('board');
        break;
      case 'travel':
        this.openMenu('travel');
        break;
      case 'ore': {
        const mat = ZONE_MATERIAL[this.zoneId];
        const n = 1 + Math.floor(Math.random() * 2);
        addStack(this.save.inventory, mat, n);
        this.toast(`${ITEMS[mat].icon} ${ITEMS[mat].name} ×${n}`, 'loot');
        audio.hit(0.7);
        this.vfx.sparks(it.pos.clone().setY(it.pos.y + 0.8), new THREE.Vector3(0, 1, 0), 0xffc070, 16);
        p.model.anim.play(p.moves.light[2].clip);
        this.oreCd.set(it.id, 60);
        const o = this.interactObjs.get(it.id);
        if (o) o.visible = false;
        this.save.counters.mined = (this.save.counters.mined ?? 0) + 1;
        this.questEvent({ type: 'inventory' });
        break;
      }
      case 'meditate':
        p.startMeditate();
        p.yaw = Math.PI;
        audio.ui('open');
        this.toast('Meditating… health and ki restore quickly. Move to stand up.', 'info');
        this.questEvent({ type: 'meditate', zone: this.zoneId, poi: 'meditate' });
        this.save.counters.meditate = (this.save.counters.meditate ?? 0) + 1;
        break;
      case 'shard': {
        this.save.shards.push(it.id);
        const o = this.interactObjs.get(it.id);
        if (o) {
          o.removeFromParent();
          this.interactObjs.delete(it.id);
        }
        this.vfx.burst(it.pos.clone().setY(it.pos.y + 1), { count: 40, color: 0x7fd8ff, color2: 0xffffff, speed: 6, up: 3, life: 1, size: 0.5 });
        this.vfx.pillar(it.pos, 0x7fd8ff, 0.8, 6, 1, false, 4);
        audio.levelUp();
        this.giveXp(60 + this.save.level * 10, it.pos.clone().setY(it.pos.y + 1));
        this.toast(`✨ Spirit Shard found (${this.save.shards.length}/20)`, 'good');
        this.interact = null;
        break;
      }
      default:
        break;
    }
  }

  private talkTo(n: Npc) {
    const step = currentStep(this.save);
    n.talk();
    const name = this.save.char.name;
    const fmt = (s: string) => s.replace(/\{name\}/g, name);
    if (step && step.t === 'talk' && step.npc === n.id) {
      const lines = step.lines.map((l) => fmt(typeof l === 'string' ? l : l[this.save.char.path]));
      this.state = 'menu';
      this.input.releasePointer();
      this.touch.setVisible(false);
      this.dialogNpc = n;
      this.menus.openDialog(n.def.name, n.def.title, lines, () => {
        this.dialogNpc = null;
        this.questEvent({ type: 'talk', npc: n.id });
      });
      return;
    }
    // shops
    if (n.id.startsWith('merchant')) return this.openMenu('market');
    if (n.id === 'smith') return this.openMenu('forge');
    const key = n.id.startsWith('villager') ? 'villager' : n.id;
    const pool = NPC_CHATTER[key] ?? NPC_CHATTER.villager;
    this.state = 'menu';
    this.input.releasePointer();
    this.touch.setVisible(false);
    this.menus.openDialog(n.def.name, n.def.title, [pool[Math.floor(Math.random() * pool.length)]], () => {});
  }

  questEvent(ev: QEvent) {
    if (!this.save) return;
    const before = this.save.quest.active;
    const res = handleQuestEvent(this.save, ev);
    if (!res.progressed) return;
    if (ev.type === 'craft' || ev.type === 'buy' || ev.type === 'inventory' || ev.type === 'jutsu' || ev.type === 'kill') {
      // light feedback only
    }
    if (res.stepDone) this.syncCamps();
    if (res.stepDone && !res.questDone) {
      audio.ui('buy');
      const st = currentStep(this.save);
      if (st) this.toast(`New objective: ${st.text}`, 'info');
    }
    if (res.questDone) {
      const q = res.questDone;
      const r = applyQuestReward(this.save, q, this.rng);
      if (r.levels > 0) this.onLevelUp(this.save.level - r.levels);
      this.screen.banner('QUEST COMPLETE', `${q.name}  ·  +${r.xp} XP  ·  +${r.mon} Mon${r.gear.length ? '  ·  ' + r.gear.join(', ') : ''}`, 'quest', 4.5);
      audio.levelUp();
      if (q.id === 'q6') this.save.nightUnlocked = true;
      const next = this.save.quest.active ? questById(this.save.quest.active) : null;
      if (next) setTimeout(() => this.toast(`New quest: ${next.name}. ${next.summary}`, 'info'), 4800);
      else setTimeout(() => this.screen.banner('THE END… FOR NOW', 'Thanks for playing. Keep exploring, hunting shards and bounties.', 'quest', 6), 5000);
      void before;
    }
    // events that change the world
    this.refreshNpcMarkers();
    this.checkBoss();
    for (const cs of this.camps) {
      if (cs.camp.event && this.campActive(cs.camp) && cs.members.size === 0 && cs.pending.length === 0) for (let i = 0; i < cs.camp.count; i++) this.spawnCampMember(cs);
    }
    this.updateAllies();
    this.persist();
  }

  private checkReach() {
    const step = currentStep(this.save);
    if (!step || step.t !== 'goto' || step.zone !== this.zoneId) return;
    const poi = this.zone!.pois[step.poi];
    if (!poi) return;
    const p = this.player!.pos;
    if (Math.hypot(p.x - poi.x, p.z - poi.z) < step.r) this.questEvent({ type: 'reach', zone: this.zoneId, poi: step.poi });
    void this.reachDone;
  }

  private checkCombo() {
    const c = this.player!.combo;
    if (c > this.comboReported) {
      this.comboReported = c;
      if (c >= 3) this.questEvent({ type: 'combo', n: c });
      const best = this.save.counters.bestCombo ?? 0;
      if (c > best) this.save.counters.bestCombo = c;
    }
    if (c === 0) this.comboReported = 0;
  }

  private checkFeats() {
    const got = checkFeats(this.save);
    for (const f of got) {
      this.toast(`🏆 Feat unlocked: ${f.name}. ${f.desc}`, 'good');
      audio.levelUp();
    }
  }

  refreshNpcMarkers() {
    const step = currentStep(this.save);
    for (const n of this.npcs) {
      n.marker = '';
      if (n.id.startsWith('merchant')) n.marker = '$';
      if (n.id === 'smith') n.marker = '⚒';
      if (step && step.t === 'talk' && step.npc === n.id) n.marker = this.save.quest.step === 0 ? '!' : '?';
    }
  }

  /** World position the quest tracker points at (or null). */
  questTarget(): THREE.Vector3 | null {
    const step = currentStep(this.save);
    if (!step || !this.zone) return null;
    switch (step.t) {
      case 'talk': {
        const n = this.npcs.find((x) => x.id === step.npc);
        return n ? n.pos : null;
      }
      case 'goto':
      case 'boss':
      case 'meditate':
        if (step.zone !== this.zoneId) return this.travelPoint();
        if (step.t === 'boss' && this.boss && !this.boss.dead) return this.boss.pos;
        return this.zone.pois[step.poi] ?? null;
      case 'travel':
        return step.zone === this.zoneId ? null : this.travelPoint();
      case 'kill': {
        if (step.zone && step.zone !== this.zoneId) return this.travelPoint();
        if (step.what.includes('dummy') || step.what.includes('sparring')) return this.zone.pois.training ?? null;
        let best: THREE.Vector3 | null = null;
        let bd = Infinity;
        for (const e of this.enemies) {
          if (e.dead || !step.what.includes(e.kind)) continue;
          const d = e.pos.distanceToSquared(this.player!.pos);
          if (d < bd) {
            bd = d;
            best = e.pos;
          }
        }
        if (best) return best;
        const camp = this.zone.camps.find((c) => c.types.some((t) => step.what.includes(t)) && (!c.event || c.event === step.event));
        return camp ? camp.pos : null;
      }
      case 'combo':
      case 'jutsu':
        return this.zone.pois.training ?? null;
      case 'craft':
        return this.zone.interactables.find((i) => i.kind === 'forge')?.pos ?? null;
      case 'buy':
        return this.zone.interactables.find((i) => i.kind === 'market')?.pos ?? null;
      case 'collect': {
        const ore = this.zone.interactables.find((i) => i.kind === 'ore' && !this.oreCd.has(i.id));
        return ore?.pos ?? null;
      }
      default:
        return null;
    }
  }

  private travelPoint() {
    return this.zone!.interactables.find((i) => i.kind === 'travel')?.pos ?? null;
  }

  // ---------------------------------------------------------------------------------
  respawn() {
    this.deathShown = false;
    const z = this.zone!;
    const shrine = z.interactables.filter((i) => i.kind === 'travel').sort((a, b) => a.pos.distanceTo(this.player!.pos) - b.pos.distanceTo(this.player!.pos))[0];
    const at = shrine ? shrine.pos.clone().add(new THREE.Vector3(0, 0, 3)) : z.spawn.clone();
    at.y = z.collision.groundAt(at.x, at.z, at.y + 3, 6);
    this.player!.resetForSpawn(at, this.player!.yaw);
    this.player!.invuln = 3;
    this.cam.snapBehind(this.player!.yaw);
    // enemies forget about you
    for (const e of this.enemies) if (e.team === 'enemy') e.setAggro(this.ctx, false);
    if (this.boss && !this.boss.dead) {
      this.boss.hp = this.boss.maxHp;
      this.boss.setAggro(this.ctx, false);
      this.boss.pos.copy(this.boss.home);
    }
    this.state = 'play';
    this.menus.close();
    this.touch.setVisible(true);
    this.vfx.pillar(at, 0x9fdcff, 1.4, 6, 1, false, 4);
    audio.levelUp();
  }

  slowmo(scale: number, dur: number) {
    this.timeScale = Math.min(this.timeScale, scale);
    this.slowT = Math.max(this.slowT, dur);
  }

  toast(text: string, kind: 'info' | 'good' | 'warn' | 'loot' = 'info') {
    this.hud.toast(text, kind);
  }

  persist() {
    if (!this.save || !this.player || this.state === 'title' || this.state === 'creator') return;
    const p = this.player.pos;
    this.save.pos = [p.x, p.y, p.z];
    writeSave(this.save);
  }

  /** Re-applies appearance after the character screen changes it. */
  refreshCharacter() {
    this.player?.refreshLook(this.save.char, this.scene);
    this.derived = derive(this.save);
  }

  get dialogActive() {
    return !!this.dialogNpc;
  }
}
