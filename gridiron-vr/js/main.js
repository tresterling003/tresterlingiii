// Gridiron VR: Stadium Legends. App bootstrap: renderer, XR session, world, menus,
// game modes (exhibition, season, practice, target range) and the main loop.
import * as THREE from 'three';
import { Field } from './world/field.js';
import { Stadium } from './world/stadium.js';
import { TownStadium } from './world/town.js';
import { Camp } from './game/camp.js';
import { GameDay } from './game/gameday.js';
import { HelmetCam } from './ui/helmetcam.js';
import { Environment } from './world/env.js';
import { FX } from './world/fx.js';
import { PostFX } from './world/post.js';
import { drawBoard } from './world/jumbotron.js';
import { Sideline } from './world/sideline.js';
import { TrashTalk } from './game/trashtalk.js';
import { Voices, VOICES_ON } from './core/voices.js';
import { Officials } from './world/officials.js';
import { HumanoidRenderer, animPose, useAthleteModel, setViewer } from './actors/humanoid.js';
import { PerfGovernor } from './core/perf.js';
import { bodyFromSize, profileBody, SHOWCASE, fmtHeight } from './game/body.js';
import { Ball } from './actors/ball.js';
import { BallMarker, TargetCue } from './world/landmark.js';
import { UserPlayer } from './actors/user.js';
import { Input } from './core/input.js';
import { GameAudio } from './core/audio.js';
import { loadSave, writeSave, defaultSeason } from './core/save.js';
import { zOfYard, isQuestBrowser } from './core/util.js';
import { GFX, questModel, pickProfile } from './core/gfx.js';
import { UI, loadFonts, THEME } from './ui/panel.js';
import { preloadLogos } from './core/logos.js';
import { HUD } from './ui/hud.js';
import { Screens, nextSeasonGame } from './ui/screens.js';
import { TouchControls, isTouchDevice } from './ui/touch.js';
import { Match } from './game/match.js';
import { Replay } from './game/replay.js';
import { setupVoiceBooth } from './ui/voicebooth.js';
import { TargetRange } from './game/targets.js';
import { fgChance, simGame } from './game/sim.js';
import { TEAMS, HS_TEAMS, teamById, teamName, SKIN_TONES, GEAR_COLORS, GEAR_KEYS, gearColors, uniformColors, modelLook, setRoadTeam } from './game/data.js';
import { newCareer, nextGame, recordGame, startNextSeason, upgrade, posInfo, enterQuarter, depthInfo, finishHighSchool, recordCamp, signOffer, makeGoals } from './game/rtg.js';

const $ = (id) => document.getElementById(id);

function disposeGroup(scene, group) {
  scene.remove(group);
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      for (const k of ['map', 'alphaMap', 'emissiveMap']) if (m[k]) m[k].dispose();
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value && u.value.isTexture) u.value.dispose();
      m.dispose();
    }
  });
}

class App {
  constructor() {
    this.save = loadSave();
    this.profile = this.save.profile;
    this.settings = this.save.settings;
    if (!this.save.records) this.save.records = {};
    this.time = 0;
    this.paused = false;
    this.mode = 'boot'; // boot | menu | match | targets
    this.match = null; this.targets = null;
    this.timers = [];
    this.fgChance = fgChance;
    this.quest = isQuestBrowser();
    this.questModel = questModel();
    this.mobile = isTouchDevice();
    this.gfx = GFX[this.quality()];
    this.perf = new PerfGovernor(this);

    // ---------- renderer ----------
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' }); // stencil: players' sun shadows
    r.setPixelRatio(this.pixelRatio(this.gfx));
    r.setSize(innerWidth, innerHeight);
    // ACES film curve: rich mid-tones and rolled-off highlights, like a broadcast camera; it
    // tames the over-saturated greens and oranges a neutral curve leaves in full sun
    r.toneMapping = THREE.ACESFilmicToneMapping;
    // (testing: ?tm=neutral|agx compares other film looks)
    { const tm = new URLSearchParams(location.search).get('tm'); if (tm === 'neutral') r.toneMapping = THREE.NeutralToneMapping; else if (tm === 'agx') r.toneMapping = THREE.AgXToneMapping; }
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = this.gfx.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local-floor');
    document.body.appendChild(r.domElement);
    addEventListener('resize', () => {
      if (r.xr.isPresenting) return;
      r.setSize(innerWidth, innerHeight);
      if (this.post) this.post.setSize(innerWidth, innerHeight, r.getPixelRatio());
      this.fitView();
    });

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 1500);
    this.rig = new THREE.Group();
    this.rig.add(this.camera);
    this.scene.add(this.rig);

    // ---------- systems ----------
    this.input = new Input(r, this.rig, r.domElement);
    this.audio = new GameAudio();
    this.env = new Environment(this.scene, r);
    this.fx = new FX(this.scene);
    this.humanoids = new HumanoidRenderer(this.scene, 48, this.gfx.playerDetail);
    this.humanoids.setRealShadows(this.gfx.shadows);
    this.ball = new Ball(this.scene, this.gfx);
    this.ballMarker = new BallMarker(this.scene);
    this.targetCue = new TargetCue(this.scene);
    this.replay = new Replay(this);
    this.ball.hide();
    this.user = new UserPlayer({ scene: this.scene, camera: this.camera, rig: this.rig, input: this.input, renderer: r, humanoids: this.humanoids, audio: this.audio, app: this });
    this.ui = new UI(this.scene, this.camera, this.input, this.audio);
    this.hud = new HUD(this.scene, this.camera, this.input, this.user, this);
    this.helmetCam = new HelmetCam(this); // Settings: Helmet cam
    this.hud.attachWrist();
    // phones and tablets: on-screen joystick and buttons
    if (this.mobile) this.touch = new TouchControls(this);
    this.fitView();
    // sideline people are far away: their own low-detail renderer
    this.sideHumanoids = new HumanoidRenderer(this.scene, 46, Math.max(0, this.gfx.playerDetail - 1));
    this.sideHumanoids.setRealShadows(this.gfx.shadows);
    this.sideline = new Sideline(this.sideHumanoids);
    this.officials = new Officials(this, this.sideHumanoids); // the crew in stripes (games only)
    this.voices = new Voices(this); // the user's own recordings (audio/voices/)
    this.trash = new TrashTalk(this);
    // the master athlete model (local files); ?athlete=classic keeps the built-in procedural one
    if (new URLSearchParams(location.search).get('athlete') !== 'classic') this.modelReady = useAthleteModel({ texLevel: this.gfx.playerDetail });

    // world for your team
    const myTeam = teamById(this.profile.team);
    this.buildWorld(myTeam, TEAMS.find((t) => t.id !== myTeam.id));
    this.sideline.setTeams(myTeam, this.away, SKIN_TONES, { staffX: this.stadium.staffX });
    this.stadium.setBenches(myTeam, this.away);
    this.applyProfile();
    this.applySettings();
    this.screens = new Screens(this);

    // preview figure for the player creator
    this.preview = { on: false, slot: -1, pose: {}, pos: new THREE.Vector3(), yaw: 0 };

    this.setupButtons();
    this.toTitle(false);
    this.last = performance.now();
    r.setAnimationLoop((t, frame) => this.loop(t, frame));
  }

  // ---------- world ----------
  quality() {
    const forced = new URLSearchParams(location.search).get('q'); // testing override: ?q=low
    if (!forced && this.perfProfile && this.settings.quality === 'auto') return this.perfProfile; // lowered for smoothness (core/perf.js)
    return pickProfile(forced || this.settings.quality, this.questModel, this.mobile);
  }

  pixelRatio(gfx) { return Math.min(devicePixelRatio, this.mobile ? gfx.mobilePixelRatio : gfx.pixelRatio, this.settings.quality === 'auto' && this.perfPR ? this.perfPR : 9); }

  // Flat screens: fit the camera, HUD and gloves to the window. A phone held upright gets a
  // wider field of view so the field still fits across the screen.
  fitView() {
    if (this.renderer.xr.isPresenting) return;
    const cam = this.camera, aspect = innerWidth / innerHeight;
    cam.aspect = aspect;
    cam.fov = aspect < 1 ? Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(31)) / aspect))) : 72;
    cam.updateProjectionMatrix();
    if (this.hud) this.hud.layoutFlat();
    if (this.user) this.user.fitDeskHands();
  }

  // Apply a graphics profile to everything that outlives a world rebuild.
  applyGfx(gfx) {
    const changed = this.gfx !== gfx;
    this.gfx = gfx;
    this.env.setProfile(gfx);
    this.humanoids.setDetail(gfx.playerDetail); this.humanoids.setRealShadows(gfx.shadows);
    this.sideHumanoids.setDetail(Math.max(0, gfx.playerDetail - 1)); this.sideHumanoids.setRealShadows(gfx.shadows);
    if (this.renderer.shadowMap.enabled !== gfx.shadows || changed) {
      this.renderer.shadowMap.enabled = gfx.shadows;
      this.scene.traverse((o) => { const m = o.material; if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; });
    }
    if (!this.renderer.xr.isPresenting) this.renderer.setPixelRatio(this.pixelRatio(gfx));
    // bloom, MSAA and a colour grade on flat screens (High profile)
    if (gfx.post && !this.post && !(this.perfNoPost && this.settings.quality === 'auto')) {
      try { this.post = new PostFX(this.renderer, this.scene, this.camera); } catch (e) { console.warn('post-processing unavailable', e); this.post = null; }
    } else if (!gfx.post && this.post) { this.post.dispose(); this.post = null; }
    if (this.post) this.post.setSize(innerWidth, innerHeight, this.renderer.getPixelRatio());
  }

  buildWorld(home, away) {
    const q = this.quality();
    // day and sunset games are played in the open bowl (upper decks on the sidelines only, sky
    // and trees over the end zones); night, rain and snow under the big canopy
    const open = this.settings.weather === 'day' || this.settings.weather === 'sunset';
    const key = `${home.id}|${away.id}|${q}|${open}`;
    if (key !== this.worldKey) {
      this.worldKey = key;
      if (this.field) disposeGroup(this.scene, this.field.group);
      if (this.stadium) disposeGroup(this.scene, this.stadium.group);
      const gfx = GFX[q];
      this.field = new Field(this.scene, home, away, gfx, this.renderer);
      // high schools play in a small-town stadium
      this.stadium = new (home.hs ? TownStadium : Stadium)(this.scene, home, away, gfx, { open });
      this.hdrOn = undefined;  // (the new stadium takes the HDR lamps on the next frame)
      this.home = home; this.away = away;
      this.applyGfx(gfx);
      this.perf.reset(4);
      this.stadium.setRibbonText(home.hs ? [`WELCOME TO ${home.stadium.toUpperCase()}`, '', `GO ${home.name.toUpperCase()}!`]
        : [`WELCOME TO ${home.stadium.toUpperCase()}`, `${teamName(away).toUpperCase()} AT ${teamName(home).toUpperCase()}`, 'MAKE SOME NOISE!', 'PRO GRIDIRON LEAGUE']);
      this.audio.crowdScale = home.hs ? 0.5 : 1;
      this.audio.applyVolumes();
      this.boardT = 0;
      this.weatherKey = null;
    }
    // weather can change between games without rebuilding the stadium
    if (this.weatherKey !== this.settings.weather) {
      this.weatherKey = this.settings.weather;
      this.env.apply(this.settings.weather, this.stadium, home);
      this.field.setWeather(this.settings.weather);
      const sunny = this.settings.weather === 'day' || this.settings.weather === 'sunset';
      // open-air stadiums: sun and shade baked into the stands, the crowd and the field
      let fieldSun = 1;
      if (this.stadium.setSun) {
        this.stadium.setSun(sunny ? this.env.sunDir : null);
        const mask = sunny ? this.stadium.sunMask(this.env.sunDir) : null;
        if (this.field.sunMaskData) this.field.sunMaskData.tex.dispose();
        this.field.setSunMask(mask && mask.litShare < 0.995 ? mask : null);
        if (mask) fieldSun = mask.litShare;
      } else this.field.setSunMask(null);
      this.env.setFieldSun(sunny ? fieldSun : 1);
      this.field.setLightBalance(sunny && this.gfx.shadows ? 1.35 : 1, sunny && this.gfx.shadows ? 0.62 : 1);
      const fm = this.field.sunMaskData || null;
      for (const h of [this.humanoids, this.sideHumanoids]) if (h && h.setSun) {
        h.setSun(sunny && fieldSun > 0.4 ? this.env.sunDir : null); h.setSunMask(fm);
        h.setLightBalance(...(sunny ? [1.1, 0.6] : [1, 1]));
      }
    }
  }

  setBoard(s) { this.boardState = s; this.drawBoardNow(); }
  drawBoardNow() {
    if (!this.boardState || !this.stadium) return;
    drawBoard(this.stadium.boardCanvas, this.boardState, this.time);
    this.stadium.boardTex.needsUpdate = true;
  }

  // ---------- profile & settings ----------
  applyProfile(team) {
    const t = team || (this.match ? this.match.userTeam : teamById(this.profile.team));
    this.user.setAppearance(this.profile, t, SKIN_TONES[this.profile.skin] ?? SKIN_TONES[2], GEAR_COLORS[this.profile.gloves] ?? 0xffffff);
    this.hud.attachWrist();
    THEME.team = teamById(this.profile.team).primary; // menus wear your team's colour
  }

  applySettings() {
    const s = this.settings, a = this.audio;
    a.vol.crowd = s.crowdVol; a.vol.sfx = s.sfxVol; a.vol.music = s.musicVol;
    a.applyVolumes();
  }

  persist() { writeSave(this.save); }

  // ---------- preview (player creator) ----------
  // Your player standing next to a menu (My Player, the locker room). opts: { profile, dist, side }
  showPreview(on, panel, opts = {}) {
    const P = this.preview;
    P.on = on;
    if (on) {
      if (P.slot < 0) P.slot = this.humanoids.alloc(P);
      P.profile = opts.profile || null;
      P.turn = 0;
      const m = panel.mesh;
      const head = this.user.head;
      const toPanel = new THREE.Vector3().subVectors(m.position, head); toPanel.y = 0; toPanel.normalize();
      if (opts.view) {
        // in front of you, right of a left-hand menu (locker room)
        const q = this.camera.getWorldQuaternion(new THREE.Quaternion());
        toPanel.set(0, 0, -1).applyQuaternion(q); toPanel.y = 0;
        if (toPanel.lengthSq() < 1e-4) toPanel.set(0, 0, -1);
        toPanel.normalize();
      }
      const right = new THREE.Vector3(-toPanel.z, 0, toPanel.x);
      let side = opts.side ?? 2.3, dist = opts.dist ?? 3.4;
      if (opts.view && !this.input.xr) {
        const tx = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * this.camera.aspect;
        dist = opts.flatDist ?? dist; side = dist * tx * 0.52;
      }
      P.pos.copy(head).addScaledVector(toPanel, dist).addScaledVector(right, side); P.pos.y = 0;
      P.yaw = Math.atan2(head.x - P.pos.x, head.z - P.pos.z);
      if (opts.at) { P.pos.set(opts.at.x, 0, opts.at.z); P.yaw = opts.at.yaw; } // a set spot (game day: in front of your locker)
      P.base = P.pos.clone(); P.eye = head.clone(); P.zoom = 0; P.zf = 1;
      P.sway = opts.sway ?? 0.5;
      this.updatePreview();
    } else if (P.slot >= 0) this.humanoids.hideSlot(P.slot);
  }

  // Body types: eight athletes of different frames lined up in front of you (one master model).
  showShowcase(on) {
    const S = this.showcase || (this.showcase = { items: [], labels: [] });
    if (!on) {
      for (const it of S.items) this.humanoids.free(it.slot);
      for (const l of S.labels) { this.scene.remove(l); l.material.map.dispose(); l.material.dispose(); }
      S.items = []; S.labels = [];
      return;
    }
    if (S.items.length) return;
    const head = this.user.head;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion())); f.y = 0;
    if (f.lengthSq() < 1e-4) f.set(0, 0, -1);
    f.normalize();
    const right = new THREE.Vector3(-f.z, 0, f.x);
    const team = teamById(this.profile.team);
    const nums = [12, 22, 81, 72, 95, 54, 24, 31];
    SHOWCASE.forEach((c, k) => {
      const slot = this.humanoids.alloc(S);
      if (slot < 0) return;
      const bd = bodyFromSize(c.h, c.w, c.role);
      const pos = head.clone().addScaledVector(f, 6.2).addScaledVector(right, (k - 3.5) * 1.25);
      const yaw = Math.atan2(head.x - pos.x, head.z - pos.z);
      this.humanoids.setColors(slot, {
        ...uniformColors(team),
        skin: SKIN_TONES[(k * 5 + 1) % SKIN_TONES.length], gloves: k % 2 ? 0xf2f2f2 : team.secondary, cleats: k % 3 ? 0x16171a : 0xf2f2f2,
        number: nums[k], build: bd.build, visor: k === 2 || k === 6, sleeveL: k === 3 || k === 4 ? team.secondary : null,
        ...modelLook(team, SKIN_TONES[(k * 5 + 1) % SKIN_TONES.length]),
      });
      S.items.push({ slot, x: pos.x, z: pos.z, yaw, bd, pose: {}, k });
      // label above the head: position, height, weight
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 112;
      const g = cv.getContext('2d');
      g.fillStyle = 'rgba(8,12,20,0.78)'; g.fillRect(0, 0, 256, 112);
      g.fillStyle = '#f5d21c'; g.fillRect(0, 0, 256, 6);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '800 46px sans-serif'; g.fillText(c.pos, 128, 54);
      g.font = '600 28px sans-serif'; g.fillStyle = '#cfd6e4'; g.fillText(`${fmtHeight(c.h)} · ${c.w} lb`, 128, 96);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, toneMapped: false }));
      spr.scale.set(0.8, 0.35, 1); spr.position.set(pos.x, 1.9 * bd.scale + 0.35, pos.z);
      this.scene.add(spr); S.labels.push(spr);
    });
  }

  tickShowcase() {
    const S = this.showcase;
    if (!S || !S.items.length) return;
    for (const it of S.items) {
      animPose({ x: it.x, z: it.z, yaw: it.yaw, speed: 0, mode: 'idle', t: this.time + it.k * 0.7, scale: it.bd.scale, width: it.bd.width }, it.pose);
      this.humanoids.setPose(it.slot, it.pose);
    }
  }

  updatePreview() {
    const P = this.preview, pr = P.profile || this.profile;
    if (!P.on || P.slot < 0) return;
    const team = teamById(pr.team);
    const bd = profileBody(pr, P.role || null);
    this.humanoids.setColors(P.slot, { ...uniformColors(team), cleats: GEAR_COLORS[pr.cleats] ?? 0x16171a, skin: SKIN_TONES[pr.skin], gloves: GEAR_COLORS[pr.gloves], number: pr.number, build: bd.build, ...gearColors(pr, team) });
  }

  // turn the preview player around (locker room: see the back and the sleeves)
  turnPreview(k) { this.preview.turn = (this.preview.turn || 0) + k * Math.PI / 4; }
  // step the preview player closer to you and back (full body, closer, close-up)
  zoomPreview() { this.preview.zoom = ((this.preview.zoom | 0) + 1) % 3; }

  tickPreview() {
    const P = this.preview;
    if (!P.on || P.slot < 0) return;
    const pr = P.profile || this.profile;
    const bd = profileBody(pr);
    const s = bd.scale;
    P.turnS = (P.turnS || 0) + ((P.turn || 0) - (P.turnS || 0)) * 0.12;
    if (P.base) {
      P.zf += ([1, 0.6, 0.4][P.zoom | 0] - P.zf) * 0.12;
      P.pos.set(P.eye.x + (P.base.x - P.eye.x) * P.zf, 0, P.eye.z + (P.base.z - P.eye.z) * P.zf);
    }
    animPose({ x: P.pos.x, z: P.pos.z, yaw: P.yaw + P.turnS + Math.sin(this.time * 0.6) * (P.sway ?? 0.5), speed: 0, mode: 'idle', t: this.time, scale: s, width: bd.width }, P.pose);
    this.humanoids.setPose(P.slot, P.pose);
  }

  // ---------- timers / transitions ----------
  after(t, fn) { this.timers.push({ t, fn }); }
  transitionTo(fn) {
    this.hud.fadeTo(1);
    this.after(0.35, () => { fn(); this.after(0.25, () => this.hud.fadeTo(0)); });
  }

  endActivity() {
    if (this.match) { this.replay.reset(); this.match.dispose(); this.match = null; }
    if (this.trash) { this.trash.clear(); this.trash.near = false; }
    if (this.officials) this.officials.clear();
    setRoadTeam(null);
    if (this.rtgActive) { this.rtgActive = false; this.profile = this.save.profile; }
    if (this.targets) { this.targets.dispose(); this.targets = null; }
    if (this.camp) { this.camp.dispose(); this.camp = null; }
    if (this.gameday) { this.gameday.dispose(); this.gameday = null; }
    this.user.staminaMul = 1;
    if (this.stadium && this.stadium.crowd) this.stadium.crowd.mesh.visible = true;
    this.paused = false;
    this.ui.hideAll();
    this.ball.hide(); this.ball.onGround = null;
    this.user.takeBall();
    this.hud.clearHint();
    if (this.field) this.field.setLines(25, 35, false);
  }

  toTitle(fade = true, panel = 'title') {
    const go = () => {
      this.endActivity();
      this.mode = 'menu';
      this.user.placeAt(0, zOfYard(38), 0);
      this.applyProfile(teamById(this.profile.team));
      this.setBoard({ home: this.home, away: this.away, homeScore: 0, awayScore: 0, quarter: 1, clock: 900, quarterLabel: 'PREGAME', clockText: 'LIVE', idleText: 'GRIDIRON VR', idleSub: 'STADIUM LEGENDS', attendance: this.stadium.fanCount });
      this.hud.setWrist({ practice: true, title: 'GRIDIRON VR', line1: `${this.profile.first} ${this.profile.last}`, line2: `#${this.profile.number} · ${teamById(this.profile.team).name}` });
      // before you press start, the splash screen is the menu: keep the 3D one out of view
      this.after(0.05, () => { if (this.started) this.screens.open(panel); });
      const mu = this.audio.music;
      if (mu) { mu.stopChant(0.3); mu.setFieldChatter(null); mu.setChatter(0.5); if (this.audio.vol.music > 0) { mu.stop(0.4); this.after(1.5, () => this.mode === 'menu' && mu.play('stand', { once: true, vol: 0.75 })); } }
    };
    if (fade) this.transitionTo(go); else go();
  }

  quitToMenu() { const rtg = (this.match && this.match.rtg) || this.camp; this.ui.hideAll(); this.toTitle(true, rtg ? 'rtg' : 'title'); }

  // ---------- Road to Glory ----------
  newRtgCareer(pos, team) {
    this.save.rtg = newCareer(this.save.profile, pos, team);
    this.persist();
  }

  copyLookToRtg() {
    const r = this.save.rtg, m = this.save.profile;
    if (!r) return;
    for (const k of ['first', 'last', 'number', 'skin', 'gloves', 'cleats', 'visor', 'hand', 'heightCm', 'weightLb', ...GEAR_KEYS]) if (m[k] !== undefined) r.profile[k] = m[k];
    this.persist();
    this.hud.toast('LOOK COPIED', `${m.first} ${m.last} #${m.number}`, '#38d996', 1.5);
  }

  rtgUpgrade(key) { if (this.save.rtg && upgrade(this.save.rtg, key)) { this.persist(); this.audio.tone(990, 0.08, 'triangle', 0.25); } }

  nextRtgSeason() { if (this.save.rtg) { startNextSeason(this.save.rtg); this.persist(); } }

  playRtgGame() {
    const r = this.save.rtg;
    if (!r) return;
    const g = nextGame(r);
    if (!g) return;
    // this week's goals: set once, so quitting and coming back doesn't reroll them
    if (!g.goals || g.goalsQ !== this.settings.quarterMin) { g.goals = makeGoals(r, this.settings.quarterMin); g.goalsQ = this.settings.quarterMin; this.persist(); }
    this.screens.open('rtgGoals', { game: g, onKickoff: () => this.kickoffRtgGame() });
  }

  kickoffRtgGame() {
    const r = this.save.rtg;
    const g = r && nextGame(r);
    if (!g) return;
    const P = posInfo(r.pos);
    // you play as your career player for this game
    this.profile = r.profile;
    this.rtgActive = true;
    const cfg = { mode: 'rtg', user: r.profile.team, opp: g.opp, userHome: g.home, rtg: { pos: r.pos, role: P.role, slot: P.slot, enterQ: enterQuarter(r), depth: r.stage === 'college' ? depthInfo(r).label : null, goals: g.goals } };
    // game day: walk through the locker room and out of the tunnel first (Settings: Game day walk)
    if (this.settings.gameDay !== false && g.home) this.startGame(cfg, { gameDay: true });
    else this.startGame(cfg);
  }

  // High school season done: off to the showcase camp, held in an empty college stadium.
  startCamp() {
    const r = this.save.rtg;
    if (!r) return;
    if (r.stage === 'hs') { finishHighSchool(r); this.persist(); }
    const host = TEAMS[Math.floor(Math.random() * TEAMS.length)];
    this.ui.hideAll();
    this.audio.init();
    this.voices.ready.then(() => this.voices.preload());
    this.transitionTo(() => {
      this.endActivity();
      this.profile = r.profile;
      this.rtgActive = true;
      this.buildWorld(host, TEAMS.find((t) => t.id !== host.id));
      this.stadium.crowd.mesh.visible = false;
      this.applyProfile(teamById(r.profile.team));
      this.mode = 'camp';
      this.setBoard({ home: host, away: host, homeScore: 0, awayScore: 0, quarter: 1, clock: 900, quarterLabel: 'CAMP', clockText: '', idleText: 'SHOWCASE CAMP', idleSub: host.stadium.toUpperCase(), attendance: 0 });
      this.camp = new Camp(this, { qb: r.pos === 'QB', onDone: (res) => this.finishCamp(res) });
    });
  }

  finishCamp(res) {
    const r = this.save.rtg;
    const c = recordCamp(r, res);
    this.persist();
    this.audio.cheer(0.5, 2);
    this.screens.open('campDone', { camp: c, onContinue: () => this.toTitle(true, 'rtgOffers') }, { dist: 1.6 });
  }

  signRtgOffer(i) {
    const r = this.save.rtg;
    if (!r || !r.offers || !r.offers[i]) return;
    signOffer(r, r.offers[i]);
    this.persist();
    this.hud.toast('SIGNED!', `${teamName(teamById(r.profile.team))} · ${depthInfo(r).label}`, '#38d996', 2.5);
  }

  // ---------- modes ----------
  startGame(cfg, opts = {}) {
    this.lastCfg = cfg;
    const user = teamById(cfg.user), opp = teamById(cfg.opp);
    const userHome = cfg.userHome !== false;
    this.ui.hideAll();
    this.audio.init();
    this.voices.ready.then(() => this.voices.preload());
    this.transitionTo(() => {
      const rtg = this.rtgActive, prof = this.profile;
      this.endActivity();
      if (rtg) { this.rtgActive = true; this.profile = prof; } // (endActivity resets the career player)
      const home = userHome ? user : opp, away = userHome ? opp : user;
      setRoadTeam(away.id); // the visitors wear their road uniform, where they have one
      this.buildWorld(home, away);
      this.stadium.setBenches(user, opp);
      this.sideline.setTeams(user, opp, SKIN_TONES, { staffX: this.stadium.staffX });
      this.officials.build(SKIN_TONES);
      this.applyProfile(user);
      if (opts.gameDay && this.save.rtg) {
        this.mode = 'gameday';
        this.gameday = new GameDay(this, { team: user, opp, rtg: this.save.rtg, venue: home.hs ? 'town' : 'stadium', onDone: (buffs) => {
          this.transitionTo(() => {
            if (!this.gameday) return;
            this.gameday.dispose(); this.gameday = null;
            this.beginMatch(cfg, user, opp, userHome, buffs);
          });
        } });
        return;
      }
      this.beginMatch(cfg, user, opp, userHome);
    });
  }

  beginMatch(cfg, user, opp, userHome, buffs = {}) {
    this.hud.clearHint();
    // game-day prep that carries into the game: water before kickoff
    this.user.staminaMul = buffs.hydrate ? 0.85 : 1;
    this.match = new Match(this, { mode: cfg.mode, user, opp, userHome, difficulty: this.settings.difficulty, quarterMin: this.settings.quarterMin, rtg: cfg.rtg });
    this.mode = 'match';
    this.match.start();
  }

  startPractice() {
    const me = this.profile.team;
    const opp = TEAMS.filter((t) => t.id !== me)[Math.floor(Math.random() * (TEAMS.length - 1))].id;
    this.startGame({ mode: 'practice', user: me, opp, userHome: true });
  }

  startTargets() {
    this.ui.hideAll();
    this.audio.init();
    this.voices.ready.then(() => this.voices.preload());
    this.transitionTo(() => {
      this.endActivity();
      this.mode = 'targets';
      this.applyProfile(teamById(this.profile.team));
      this.targets = new TargetRange(this);
      this.targets.reset(1);
    });
  }

  pause() {
    if (this.paused || !(this.match || this.targets || this.camp || this.gameday)) return;
    if (this.match && this.match.finished) return;
    this.paused = true;
    this.replay.stop();
    this.pausedPanels = this.ui.open.filter((p) => p !== this.screens.panels.pause);
    this.screens.open('pause');
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.ui.hideAll();
    for (const p of this.pausedPanels || []) this.ui.show(p);
    this.pausedPanels = null;
  }

  // ---------- season ----------
  newSeason() {
    this.save.season = defaultSeason(this.profile.team);
    this.persist();
    this.screens.open('season');
  }

  playSeasonGame() {
    const S = this.save.season;
    const next = S && nextSeasonGame(S);
    if (!next) return;
    this.startGame({ mode: 'season', user: S.team, opp: next.opp, userHome: next.home });
  }

  simSeasonGame() {
    const S = this.save.season;
    const next = S && nextSeasonGame(S);
    if (!next) return;
    // Your player gives your team a small edge when simulated.
    const [us, them] = simGame(teamById(S.team), teamById(next.opp));
    this.recordSeasonResult(us, them);
    this.persist();
    this.screens.open('season');
  }

  recordSeasonResult(us, them) {
    const S = this.save.season;
    const st = S.standings;
    const credit = (id, pf, pa) => {
      const r = st[id]; r.pf += pf; r.pa += pa;
      if (pf > pa) r.w++; else if (pf < pa) r.l++; else r.t = (r.t || 0) + 1;
    };
    if (S.week < S.schedule.length) {
      const gm = S.schedule[S.week];
      gm.result = { us, them };
      credit(S.team, us, them); credit(gm.opp, them, us);
      // the rest of the league plays this week too
      const rest = TEAMS.map((t) => t.id).filter((id) => id !== S.team && id !== gm.opp).sort(() => Math.random() - 0.5);
      for (let i = 0; i + 1 < rest.length; i += 2) {
        const [a, b] = simGame(teamById(rest[i]), teamById(rest[i + 1]));
        credit(rest[i], a, b); credit(rest[i + 1], b, a);
      }
      S.week++;
      const me = st[S.team];
      let note = `Week ${gm.week} ${us > them ? 'win' : us < them ? 'loss' : 'tie'} · record ${me.w}-${me.l}`;
      if (S.week >= S.schedule.length) note = this.startPlayoffs(S);
      return note;
    }
    if (S.playoff && S.playoff.opp) {
      let won = us > them;
      if (us === them) won = Math.random() < 0.5; // decided in a second overtime
      const round = S.playoff.round;
      S.playoff.results = S.playoff.results || [];
      S.playoff.results.push({ round, opp: S.playoff.opp, us, them });
      if (!won) { S.playoff.round = 'done'; S.playoff.opp = null; return `Eliminated in the ${round === 'final' ? 'Gridiron Bowl' : 'semifinal'}.`; }
      if (round === 'semi') {
        const [a, b] = S.playoff.others;
        const [sa, sb] = simGame(teamById(a), teamById(b));
        S.playoff.round = 'final'; S.playoff.opp = sa >= sb ? a : b;
        return `Semifinal won! The ${teamName(teamById(S.playoff.opp))} wait in the Gridiron Bowl.`;
      }
      S.playoff.round = 'done'; S.playoff.opp = null; S.champion = true;
      return 'GRIDIRON BOWL CHAMPIONS!';
    }
    return '';
  }

  startPlayoffs(S) {
    const table = Object.entries(S.standings).sort((a, b) => (b[1].w - a[1].w) || ((b[1].pf - b[1].pa) - (a[1].pf - a[1].pa)));
    const seeds = table.slice(0, 4).map((e) => e[0]);
    const seed = seeds.indexOf(S.team);
    if (seed < 0) { S.playoff = { round: 'done', opp: null, seeds, missed: true }; return `Season over: missed the playoffs (${S.standings[S.team].w}-${S.standings[S.team].l}).`; }
    const opp = seeds[3 - seed];
    S.playoff = { round: 'semi', opp, others: seeds.filter((id) => id !== S.team && id !== opp), seeds, results: [] };
    return `Playoffs! You are the #${seed + 1} seed. Semifinal vs the ${teamName(teamById(opp))}.`;
  }

  onGameOver(match, { won, tie }) {
    if (match.rtg && this.save.rtg) {
      const r = this.save.rtg;
      const last = recordGame(r, match.rstats, won, tie, match.oppTeam.id, { ...match.score }, match.goals);
      this.persist();
      this.screens.open('gameover', {
        won, tie, score: match.score, user: match.userTeam, opp: match.oppTeam, stats: match.gstats,
        rtg: last, rtgPos: `YOUR GAME · ${posInfo(r.pos).label.toUpperCase()}`, rtgPosId: r.pos,
        onContinue: () => this.toTitle(true, 'rtg'),
      }, { dist: 1.6 });
      return;
    }
    const g = match.gstats, c = this.profile.career, rec = this.save.records;
    c.games++; if (won) c.wins++; else if (!tie) c.losses++;
    for (const k of ['att', 'comp', 'passYds', 'passTD', 'ints', 'rushYds', 'rushTD', 'sacks', 'jukes', 'spins', 'trucks', 'stiffArms', 'brokenSacks']) c[k] = Math.round((c[k] || 0) + (g[k] || 0));
    rec.longestPass = Math.max(rec.longestPass || 0, g.longPass || 0);
    rec.longestRun = Math.max(rec.longestRun || 0, g.longRun || 0);
    rec.mostPassYds = Math.max(rec.mostPassYds || 0, Math.round(g.passYds || 0));
    let note = '';
    const season = match.mode === 'season';
    if (season && this.save.season) note = this.recordSeasonResult(match.score.user, match.score.opp);
    this.persist();
    this.screens.open('gameover', {
      won, tie, score: match.score, user: match.userTeam, opp: match.oppTeam, stats: g, season, seasonNote: note, grade: match.gameGrade(),
      onContinue: () => this.toTitle(true, season ? 'season' : 'title'),
      onRematch: () => this.startGame(this.lastCfg),
    }, { dist: 1.6 });
  }

  // ---------- buttons / XR session ----------
  setupButtons() {
    const vrBtn = $('enterVR'), deskBtn = $('enterDesktop'), status = $('status');
    const setStatus = (t) => { if (status) status.textContent = t; };
    const ready = `Stadium ready: ${this.stadium.fanCount.toLocaleString('en-US')} fans in the stands.`;
    setStatus(ready);
    document.body.classList.add('ready');
    if (deskBtn) {
      deskBtn.disabled = false;
      if (this.mobile) { deskBtn.textContent = 'Play on this phone'; deskBtn.classList.add('primary'); }
      deskBtn.addEventListener('click', () => this.startDesktop());
    }
    if (navigator.xr && navigator.xr.isSessionSupported) {
      navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
        if (!vrBtn) return;
        vrBtn.disabled = !ok;
        vrBtn.textContent = ok ? 'Enter VR' : 'VR headset not found';
        // no headset: the screen button is the one to press
        if (!ok && deskBtn) { vrBtn.classList.remove('primary'); deskBtn.classList.add('primary'); }
        if (this.mobile) { if (!ok) vrBtn.style.display = 'none'; setStatus(ready + ' Turn your phone sideways for the best view.'); return; }
        if (!ok) setStatus(window.isSecureContext ? 'Open this page in the Meta Quest Browser to play in VR, or play on this screen.' : 'VR needs an https:// address. Play on this screen, or open the https link.');
      }).catch(() => { if (vrBtn) { vrBtn.textContent = 'VR unavailable'; vrBtn.disabled = true; } });
    } else if (vrBtn) {
      vrBtn.textContent = 'VR unavailable'; vrBtn.disabled = true;
      vrBtn.classList.remove('primary'); if (deskBtn) deskBtn.classList.add('primary');
      if (this.mobile) vrBtn.style.display = 'none';
      setStatus(window.isSecureContext ? 'This browser has no WebXR. Use the Meta Quest Browser for VR.' : 'VR needs an https:// address.');
    }
    if (vrBtn) vrBtn.addEventListener('click', () => this.startVR().catch((e) => setStatus('Could not start VR: ' + e.message)));
    // pointer lock for desktop play
    this.renderer.domElement.addEventListener('click', () => {
      if (!this.started || this.input.xr || this.ui.any || this.mobile) return;
      if (document.pointerLockElement !== this.renderer.domElement) this.renderer.domElement.requestPointerLock();
    });
    // phones: switching apps or locking the screen pauses the game and lets go of every touch
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      if (this.touch) this.touch.releaseAll();
      if (this.started && !this.input.xr && !this.paused && (this.match || this.targets || this.camp)) this.pause();
    });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.renderer.domElement;
      const ch = $('crosshair'); if (ch) ch.style.display = locked ? 'block' : 'none';
      // Losing pointer lock mid-game (Esc) opens the pause menu.
      if (!locked && this.started && !this.input.xr && !this.ui.any && (this.match || this.targets || this.camp)) this.pause();
    });
  }

  hideOverlay() { const o = $('overlay'); if (o) o.classList.add('hidden'); }
  showOverlay() { const o = $('overlay'); if (o) o.classList.remove('hidden'); }

  startDesktop() {
    this.audio.init();
    this.voices.ready.then(() => this.voices.preload());
    this.started = true;
    this.hideOverlay();
    if (this.touch) {
      // full screen and sideways where the browser allows it (Android); iPhones ignore this
      const el = document.documentElement;
      const fs = el.requestFullscreen || el.webkitRequestFullscreen;
      if (fs && !document.fullscreenElement) {
        Promise.resolve(fs.call(el, { navigationUI: 'hide' })).then(() => {
          if (screen.orientation && screen.orientation.lock) return screen.orientation.lock('landscape');
        }).catch(() => {});
      }
      this.touch.show(true);
      this.touch.tip(innerWidth < innerHeight ? 'Tip: turn your phone sideways' : 'Left thumb runs · drag on the right to look', 5);
    }
    this.toTitle(false);
    this.audio.cheer(0.6, 3);
  }

  async startVR() {
    this.audio.init();
    this.voices.ready.then(() => this.voices.preload());
    const g = GFX[this.quality()];
    this.renderer.xr.setFramebufferScaleFactor(g.fbScale);
    this.renderer.xr.setFoveation(g.foveation);
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    session.addEventListener('end', () => this.onXREnd());
    await this.renderer.xr.setSession(session);
    this.started = true;
    this.hideOverlay();
    if (this.mode === 'menu' && !this.ui.any) this.after(0.3, () => { if (!this.ui.any) this.screens.open('title'); });
  }

  // VR: make the way you're facing "forward" again (hold Y, pause menu, or headset recenter).
  recenterView() {
    if (!this.input.xr) return;
    this.user.recenter();
    this.camera.updateMatrixWorld(true);
    this.ui.replaceAll();
    this.hud.toast('VIEW CENTERED', 'Forward is where you look', '#2bb673', 1.4);
    this.input.pulseBoth(0.3, 60);
  }

  onXRStart() {
    // the headset's own recenter (hold the Oculus button) resets the floor space: follow it
    const rs = this.renderer.xr.getReferenceSpace();
    if (rs && !rs.gvReset) { rs.gvReset = true; rs.addEventListener('reset', () => { this.recenterIn = 3; }); }
    this.user.attachGloves();
    this.hud.attachWrist();
    this.camera.rotation.set(0, 0, 0);
    if (this.mode === 'menu') this.toTitle(false, this.screens.current || 'title');
    else this.user.placeAt(this.user.head.x, this.user.head.z, 0);
    this.audio.cheer(0.8, 3);
  }

  onXREnd() {
    this.user.attachGloves();
    this.hud.attachWrist();
    this.camera.position.set(0, 1.7, 0);
    this.fitView();
    this.showOverlay();
    if (this.match || this.targets || this.camp) this.pause();
  }

  // ---------- main loop ----------
  loop(t, frame) {
    // Step the game by the display's frame timestamps, not by when this callback happened to
    // start: those wobble by a few ms, which in a headset reads as micro-stutter on everything
    // that moves. Small jitter is smoothed out; a real dropped frame still counts in full.
    const now = typeof t === 'number' && t > 0 ? t : performance.now();
    let raw = (now - this.last) / 1000;
    this.perf.tick(raw, this.renderer.xr.isPresenting);
    this.last = now;
    if (!(raw > 0) || raw > 0.25) raw = this.dtS || 1 / 72; // first frame, or back from a pause / tab switch
    raw = Math.min(raw, 0.05);
    this.dtS = this.dtS ? this.dtS + (raw - this.dtS) * 0.2 : raw;
    const dt = Math.abs(raw - this.dtS) > 0.006 ? raw : this.dtS;
    this.time += dt;
    const input = this.input;
    input.update(dt);
    if (input.xr !== this.wasXR) {
      this.wasXR = input.xr;
      if (input.xr) this.xrStartFrames = 4; // wait for real head and controller poses
    }
    if (this.xrStartFrames > 0 && --this.xrStartFrames === 0 && input.xr) this.onXRStart();

    // timers
    if (this.timers.length) {
      let any = false;
      for (const tm of this.timers) { tm.t -= dt; if (tm.t <= 0) any = true; }
      if (any) { // (only build new lists on a frame where something is due)
        const due = this.timers.filter((tm) => tm.t <= 0);
        this.timers = this.timers.filter((tm) => tm.t > 0);
        for (const tm of due) tm.fn();
      }
    }

    // pause: tap Y (left controller) in VR, P or Esc on the keyboard. Holding Y recenters.
    let pausePressed = false;
    if (input.xr) {
      const Lh = input.hands.left;
      if (Lh.pressed('b')) this.yHold = 0;
      if (Lh.held('b') && this.yHold >= 0) { this.yHold += dt; if (this.yHold > 0.6) { this.yHold = -1; this.recenterView(); } }
      if (Lh.released('b') && this.yHold >= 0) { pausePressed = true; this.yHold = -1; }
    } else pausePressed = input.keyPressed('KeyP') || input.keyPressed('Escape');
    if (pausePressed && this.started) { if (this.paused) this.resume(); else this.pause(); }
    if (this.recenterIn > 0 && --this.recenterIn === 0) this.recenterView();

    this.ui.update();

    if (this.paused) {
      this.user.update(dt, { live: false, canMove: false, canThrow: false, canJump: false }, this.user.hasBall ? this.ball.mesh : null);
      this.user.events.length = 0;
      this.user.consumeThrow();
    } else if (this.match) {
      this.match.update(dt);
      this.trash.update(dt);
    } else if (this.targets) {
      this.targets.update(dt);
    } else if (this.camp) {
      this.camp.update(dt);
    } else if (this.gameday) {
      this.gameday.update(dt);
      this.tickPreview(); // the gear menu at your locker
    } else {
      this.user.update(dt, { live: false, canMove: this.started, canThrow: false, canJump: true }, null);
      this.user.events.length = 0;
      this.user.consumeThrow(); this.user.consumeHandoff();
      this.tickPreview();
      this.tickShowcase();
      if (!this.started) {
        // slow orbit behind the start overlay
        this.user.desk.yaw = Math.sin(this.time * 0.05) * 0.6;
      }
    }

    // world
    this.sideline.update(dt, this.ball && this.ball.mesh.visible ? this.ball.pos : null);
    if (this.match) this.officials.update(dt);
    this.stadium.crowd.update(dt, this.match ? 0.25 : 0.32);
    this.stadium.update(dt);
    this.env.update(dt, this.user.head);
    this.fx.update(dt);
    // where the ball comes down, during games (not the range or the camp's throwing test)
    this.ballMarker.update(dt, this.ball, !!this.match && !this.paused && this.settings.landMarker !== false, this.user.head);
    // who your team's pass is meant for: from the windup until the ball comes down
    const pl = this.match && !this.paused && this.match.play;
    let cue = null;
    if (pl && !pl.userDef && pl.phase === 'live') {
      cue = pl.qbThrow && !pl.qbThrow.released ? pl.qbThrow.r : this.ball.state === 'air' ? pl.intended : null;
      if (cue && cue.isUser) cue = null;
    }
    this.targetCue.update(dt, cue, this.user.head);
    this.audio.update(dt);
    this.boardT += dt;
    if (this.boardT > (this.quest ? 0.2 : 0.12)) { this.boardT = 0; this.drawBoardNow(); }
    this.replay.update(dt);
    this.replay.capture(dt);
    setViewer(this.camera.getWorldPosition(this.tmpEye || (this.tmpEye = new THREE.Vector3())));
    this.humanoids.commit();
    this.sideHumanoids.commit();
    this.hud.update(dt);
    // helmet cam: in games (and on game day once you've suited up), not over menus or replays
    const gd = this.gameday;
    const hcTeam = this.settings.helmetView && !this.ui.any && !this.paused && !(this.replay && this.replay.active)
      ? (this.match && !this.match.finished ? this.match.userTeam : gd && gd.suited ? gd.o.team : null) : null;
    if (hcTeam) { const U = uniformColors(hcTeam); this.helmetCam.build(U.helmet ?? hcTeam.helmet, U.facemask); this.helmetCam.layout(); }
    this.helmetCam.setVisible(!!hcTeam);
    if (this.touch) this.touch.update();
    // on a flat screen the wrist board sits in the corner; hide it while a menu is up
    this.hud.showBoard(!this.gameday && (input.xr || !this.ui.any)); // game day has its own HUD

    // an instant replay takes over a flat screen; in a headset it plays on a screen in the world
    const xrOn = this.renderer.xr.isPresenting;
    // HDR light sources only where there is a bloom to catch them (post-processing, flat screen)
    const hdr = !!(this.post && !xrOn && this.post.bloom.enabled);
    if (hdr !== this.hdrOn) { this.hdrOn = hdr; this.env.setHDR(hdr); if (this.stadium && this.stadium.setHDR) this.stadium.setHDR(hdr); }
    if (this.post) {
      const rs = this.env.raySun(), rp = this.env.preset && this.env.preset.rays;
      if (rs && rp) { this._rayCol = this._rayCol || new THREE.Color(); this.post.setSun(rs, rp.amt, this._rayCol.set(rp.col)); } else this.post.setSun(null);
    }
    if (this.replay.active && xrOn) this.replay.renderTarget(this.renderer, this.scene);
    const draw = (cam) => {
      if (this.post && !xrOn) {
        this.renderer.info.autoReset = false; this.renderer.info.reset();
        this.post.render(this.scene, cam, dt);
      } else {
        this.renderer.info.autoReset = true;
        this.renderer.render(this.scene, cam);
      }
    };
    if (this.replay.active && !xrOn) this.replay.renderFlat(draw);
    else draw(this.camera);
    input.endFrame();

    const info = this.renderer.info.render;
    this.fpsAcc = (this.fpsAcc || 0) + dt; this.fpsN = (this.fpsN || 0) + 1;
    if (this.fpsAcc > 1) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    window.__info = {
      fans: this.stadium.fanCount, calls: info.calls, tris: info.triangles, fps: this.fps, mode: this.mode,
      state: this.match ? this.match.state : null, phase: this.match && this.match.play ? this.match.play.phase : null,
      panels: this.ui.open.map((p) => p.name), paused: this.paused,
      score: this.match ? { ...this.match.score } : null,
    };
  }
}

// the Voice Booth works while the stadium is still loading (hidden while recorded voices are off)
if (VOICES_ON) setupVoiceBooth(document.getElementById('voiceBooth'));
else document.getElementById('voiceBooth')?.closest('.booth-row')?.remove();

// the menus are drawn on canvases: give the game's fonts (and the team logos) a moment to arrive first
await Promise.all([loadFonts(), Promise.race([preloadLogos([...TEAMS, ...HS_TEAMS]), new Promise((r) => setTimeout(r, 4000))])]);

try {
  const app = new App();
  window.__app = app;
} catch (e) {
  const el = document.getElementById('err');
  if (el) { el.style.display = 'block'; el.textContent += `Startup error: ${e.message}\n${e.stack || ''}\n`; }
  throw e;
}
