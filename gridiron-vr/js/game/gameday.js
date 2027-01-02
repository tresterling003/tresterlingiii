// Game day in Road to Glory: before kickoff you walk through it. The locker room (suit up at
// your locker, study the game plan, hydrate, break it down with the team), then the tunnel
// (or the high-school inflatable and paper banner) and out onto the field. An OBJECTIVE list,
// a player card and a kickoff countdown run along the top. Skippable at any time.
import * as THREE from 'three';
import { animPose } from '../actors/humanoid.js';
import { uniformColors, PASTE_MODEL_LOOK, modelLook, cpuGear, teamName, SKIN_TONES } from './data.js';
import { posInfo, overall, nextGame } from './rtg.js';
import { randomName } from '../core/names.js';
import { FIELD } from '../core/util.js';
import { buildLockerRoom, ROOM } from '../world/lockerroom.js';
import { buildWalkout } from '../world/walkout.js';
import { Waypoint, disposeTree, css } from '../world/gdkit.js';
import { JourneyHUD } from '../ui/journeyhud.js';
import { teamMark, disp, FONT } from '../ui/panel.js';
import { BASE } from '../world/stadium.js';

const SLOGANS = ['EARN IT.', 'NO DAYS OFF', 'FINISH.', 'ONE MORE REP', 'OUTWORK EVERYONE'];
const GOLD = '#ffc629';
const _f = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();

// Keys to the game on the locker-room TV: honest tips from the opponent's ratings and your job.
export function gamePlanKeys(opp, posId) {
  const P = posInfo(posId), D = opp.def || 80, O = opp.off || 80;
  const k = [];
  if (P.role === 'QB') {
    k.push(D >= 85 ? 'Fast defense: get the ball out on time' : 'Their coverage is soft: take the open man');
    k.push('Read the safeties before the snap');
  } else if (P.role === 'DEF') {
    k.push(O >= 85 ? 'They score fast: keep it all in front of you' : 'They grind it out: fill your gap, wrap up');
    k.push(P.id === 'CB' ? 'Swat the ball at the catch point' : 'Read the QB\u2019s eyes, then break');
  } else {
    k.push(D >= 85 ? 'They press: jab, then swim off the line' : 'They play off: sell the stem, then cut');
    k.push(P.role === 'RB' ? 'Hit the hole hard, juke the first man' : 'Call for the ball when you\u2019re open');
  }
  k.push(O >= 85 ? 'Every drive counts: protect the ball' : 'Wear them down in the second half');
  return k;
}

export class GameDay {
  constructor(app, o) {
    this.app = app;
    this.o = o; // { team, opp, rtg, venue: 'town' | 'stadium', onDone(buffs) }
    this.group = new THREE.Group();
    app.scene.add(this.group);
    this.buffs = {};
    this.t = 0;
    this.kick = 9 * 60 + 45;
    this.jhud = new JourneyHUD(app);
    this.mates = [];
    this.extra = [];
    this.anim = 0;
    this.skipT = 0;
    this.saved = null;
    const r = o.rtg, pr = r.profile;
    this.pos = posInfo(r.pos);
    const g = nextGame(r);
    this.week = g ? r.schedule.indexOf(g) + 1 : 1;
    this.card = {
      name: `${pr.first[0]}. ${pr.last}`, number: pr.number, pos: r.pos, ovr: overall(r), team: o.team,
      teamName: teamName(o.team), sub: `${r.record.w}-${r.record.l}  \u00b7  WEEK ${this.week}`,
    };
    // teammates: 7 at their lockers and the head coach
    const used = new Set([pr.number]);
    const num = () => { let n; do n = 1 + Math.floor(Math.random() * 98); while (used.has(n)); used.add(n); return n; };
    this.roster = Array.from({ length: 12 }, (_, i) => (i === 3 ? { last: pr.last, number: pr.number } : { last: randomName().split(' ').slice(-1)[0], number: num() }));
    for (let i = 0; i < 9; i++) {
      const slot = app.humanoids.alloc(this);
      if (slot < 0) break;
      const coach = i === 8, skin = SKIN_TONES[(i * 5 + 1) % SKIN_TONES.length];
      const t = o.team;
      app.humanoids.setColors(slot, coach
        ? { jersey: t.primary, trim: t.secondary, helmet: 0x222222, pants: 0x2b2b2b, socks: 0x111111, cleats: 0x111111, skin, gloves: skin, sleeve: t.primary, number: -1, coach: true }
        : { ...uniformColors(t), skin, gloves: 0xf0f0f0, number: this.roster[i < 3 ? i : i + 1].number, ...(PASTE_MODEL_LOOK ? modelLook(t, skin) : {}), ...cpuGear(`${t.id}-mate-${i}`, i % 2 ? 'WR' : 'LB', t) });
      this.mates.push({ slot, coach, x: 0, z: 0, yaw: 0, speed: 0, vx: 0, vz: 0, mode: 'idle', pose: {}, id: 11 + i * 7, tx: null, tz: null, run: 0, then: 'idle', faceYaw: 0 });
    }
    this.jhud.show(true);
    app.hud.showBoard(false);
    this.enterLocker();
  }

  // ---------- scenes ----------
  outdoors(on) {
    const a = this.app, env = a.env;
    if (!on) {
      if (this.saved) return;
      this.saved = { sky: env.sky.visible, photo: env.photoSky.visible, stars: env.stars.visible, weather: env.weather ? env.weather.visible : false, fog: a.scene.fog,
        sun: a.humanoids.sunK ? env.sunDir.clone() : null };
      for (const h of [a.humanoids, a.sideHumanoids]) h.setSun(null); // no sunlight indoors
      a.scene.fog = null;
      env.sky.visible = false; env.photoSky.visible = false; env.stars.visible = false; if (env.weather) env.weather.visible = false;
    } else if (this.saved) {
      env.sky.visible = this.saved.sky; env.photoSky.visible = this.saved.photo; env.stars.visible = this.saved.stars;
      if (env.preset && (this.saved.sky || this.saved.photo)) env.showPhoto(env.preset.photo); // (it may have loaded meanwhile)
      if (env.weather) env.weather.visible = this.saved.weather;
      a.scene.fog = this.saved.fog;
    }
    a.field.group.visible = on; a.stadium.group.visible = on;
    if (a.stadium.crowd && a.stadium.crowd.mesh) a.stadium.crowd.mesh.visible = on;
    const sh = a.sideHumanoids;
    for (const m of [sh.mesh, sh.near, sh.shadows, sh.spread]) if (m) m.visible = on;
    if (on && this.saved) {
      for (const h of [a.humanoids, a.sideHumanoids]) h.setSun(this.saved.sun); // back in the sun
      this.saved = null;
    }
  }

  enterLocker() {
    const a = this.app, o = this.o;
    this.stage = 'locker';
    this.outdoors(false);
    this.keys = gamePlanKeys(o.opp, o.rtg.pos);
    this.room = buildLockerRoom({
      team: o.team, opp: o.opp, me: this.roster[3], names: this.roster.map((r) => r.last), numbers: this.roster.map((r) => r.number),
      slogan: SLOGANS[(o.team.id.charCodeAt(0) + this.week) % SLOGANS.length],
      trophyText: o.venue === 'town' ? 'STATE CHAMPIONS' : 'CONFERENCE CHAMPIONS',
      drawTV: (g, w, h) => this.drawTV(g, w, h),
    });
    this.group.add(this.room.group);
    this.wp = new Waypoint(this.room.group);
    const S = this.room.spots;
    a.user.placeAt(S.start.x, S.start.z, S.start.yaw);
    // teammates at their lockers, the coach by the TV
    const spots = this.room.lockers.filter((L) => !L.mine);
    this.mates.forEach((m, i) => {
      if (m.coach) { m.x = S.tv.x - 0.2; m.z = S.tv.z + 1.9; m.yaw = Math.atan2(-1, -0.4); m.mode = 'coach'; m.home = { x: m.x, z: m.z, yaw: m.yaw, mode: 'coach' }; return; }
      const L = spots[i];
      m.x = L.x + (Math.random() - 0.5) * 0.2; m.z = L.z; m.yaw = L.yaw + (Math.random() - 0.5) * 0.5;
      m.mode = ['idle', 'handsOnHips', 'idle', 'clap'][i % 4];
      m.home = { x: m.x, z: m.z, yaw: m.yaw, mode: m.mode };
    });
    this.obj = [
      { id: 'gear', text: 'Suit up at your locker' },
      { id: 'film', text: 'Study the game plan' },
      { id: 'water', text: 'Hydrate at the water station' },
      { id: 'huddle', text: 'Break it down with the team' },
      { id: 'tunnel', text: 'Head out to the tunnel' },
    ];
    this.prog = { gear: 0, film: 0, water: 0 };
    this.huddle = null;
    a.hud.toast('GAME DAY', `${o.team.name.toUpperCase()} vs ${o.opp.name.toUpperCase()}  \u00b7  WEEK ${this.week}`, GOLD, 3);
    a.audio.setExcitement && a.audio.setExcitement(0.1);
  }

  enterTunnel() {
    const a = this.app, o = this.o;
    a.transitionTo(() => {
      if (this.disposed) return;
      if (a.ui.any) a.ui.hideAll();
      a.showPreview(false);
      if (this.room) { disposeTree(this.room.group); this.room = null; }
      this.outdoors(true);
      this.stage = 'tunnel';
      this.suited = true; this.touchMain = ''; this.touchGear = false;
      const town = o.venue === 'town';
      this.walk = buildWalkout({ team: o.team, opp: o.opp, town, mouthZ: BASE.a, stadiumName: o.team.stadium, quest: a.gfx && a.gfx.name !== 'high' });
      this.group.add(this.walk.group);
      if (a.stadium.tunnelMouth) a.stadium.tunnelMouth.visible = false;
      this.wp = new Waypoint(this.walk.group);
      const W = this.walk;
      a.user.placeAt(W.start.x, W.start.z, W.start.yaw);
      this.kick = Math.min(this.kick, 150);
      // the team bunched up in the tunnel, bouncing; the coach at the front
      this.mates.forEach((m, i) => {
        if (m.coach) { m.x = W.ox + (town ? 2.6 : 1.2); m.z = W.mouthZ + (town ? -1.2 : 1.2); m.yaw = 0; m.mode = 'coach'; m.tx = null; return; }
        const row = Math.floor(i / 2), side = i % 2 ? 1 : -1;
        m.x = side * (0.6 + Math.random() * 0.9); m.z = W.mouthZ + 1.6 + row * 1.25 + Math.random() * 0.4;
        if (town) { m.x = W.ox + side * (0.45 + Math.random() * 0.7); m.z = W.mouthZ + 0.3 + row * 0.72; }
        m.yaw = Math.PI + (Math.random() - 0.5) * 0.5; m.mode = i % 3 ? 'celebrate' : 'idle'; m.tx = null; m.speed = 0;
      });
      // photographers by the mouth
      for (const [x, z] of W.photogs) {
        const slot = a.humanoids.alloc(this);
        if (slot < 0) break;
        const skin = SKIN_TONES[(Math.abs(x * 3 + z) | 0) % SKIN_TONES.length];
        a.humanoids.setColors(slot, { jersey: 0x1f2228, trim: 0x1f2228, helmet: 0x222222, pants: 0x2a2c31, socks: 0x111111, cleats: 0x111111, skin, gloves: skin, sleeve: 0x1f2228, number: -1, coach: true });
        this.extra.push({ slot, x, z, yaw: Math.atan2(-x * 0.4, 1), speed: 0, vx: 0, vz: 0, mode: 'idle', pose: {}, id: 90 + this.extra.length * 13, tx: null });
      }
      this.obj = town
        ? [{ id: 'mouth', text: 'Line up with the team' }, { id: 'banner', text: 'Bust through the banner' }, { id: 'field', text: 'Take the field' }]
        : [{ id: 'mouth', text: 'Walk up to the mouth of the tunnel' }, { id: 'field', text: 'Run out onto the field' }];
      this.out = false;
      a.audio.setExcitement && a.audio.setExcitement(0.35);
      if (a.audio.music) a.audio.music.play('cadence', { vol: 0.55 });
    });
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.o.onDone(this.buffs);
  }

  skip() {
    if (this.finished || this.skipping) return;
    this.skipping = true;
    this.app.hud.toast('KICKOFF', 'Skipping ahead to the game', GOLD, 1.4);
    this.finish();
  }

  // ---------- per frame ----------
  update(dt) {
    const a = this.app, u = a.user, inp = a.input;
    this.t += dt;
    const menu = a.ui.any;
    // (not 'live': no jukes or spins in the locker room; sprinting still works)
    u.update(dt, { live: false, canMove: !menu && !this.frozen && !this.finished, canThrow: false, canJump: false }, null);
    u.events.length = 0;
    u.consumeThrow();
    if (this.disposed || this.finished) { this.jhud.layout(); return; }
    this.kick = Math.max(this.stage === 'tunnel' && this.out ? 0 : 45, this.kick - dt * 4.5);

    // skip: hold B in a headset, Enter on a keyboard, the SKIP button on a phone
    if (inp.xr) {
      this.skipT = inp.hands.right.held('b') && !menu ? this.skipT + dt : 0;
      if (this.skipT > 0.8) { this.skip(); return; }
    } else if (!menu && (inp.keyPressed('Enter') || inp.keyPressed('KeyV'))) { this.skip(); return; }

    if (this.stage === 'locker' && this.room) this.updateLocker(dt, menu);
    else if (this.stage === 'tunnel' && this.walk) this.updateTunnel(dt);
    this.animate(dt);
    if (this.wp) this.wp.update(dt);
    // the HUD text changes slowly: redraw it ten times a second
    this.hudT = (this.hudT || 0) - dt;
    if (this.hudT <= 0) { this.hudT = 0.1; this.drawHud(); }
    this.jhud.layout();
  }

  // keep the head inside the room or the tunnel
  bound(x0, x1, z0, z1) {
    const u = this.app.user, h = u.head, r = u.rig.position;
    if (h.x < x0) r.x += x0 - h.x; else if (h.x > x1) r.x -= h.x - x1;
    if (h.z < z0) r.z += z0 - h.z; else if (h.z > z1) r.z -= h.z - z1;
  }

  dist(s) { const h = this.app.user.head; return Math.hypot(h.x - s.x, h.z - s.z); }
  done(id) { const o = this.obj.find((x) => x.id === id); return !o || o.done; }
  check(id, title, sub) {
    const o = this.obj.find((x) => x.id === id);
    if (!o || o.done) return;
    o.done = true;
    const a = this.app;
    a.audio.tone(880, 0.09, 'triangle', 0.22); a.audio.tone(1320, 0.12, 'triangle', 0.2, 0.09);
    a.input.pulseBoth(0.4, 60);
    if (title) a.hud.toast(title, sub || '', '#38d996', 2.4);
  }

  updateLocker(dt, menu) {
    const a = this.app, inp = a.input, S = this.room.spots;
    this.bound(-ROOM.hw + 0.95, ROOM.hw - 0.45, -ROOM.hd + 0.95, ROOM.hd - 0.35);
    if (menu) { a.hud.clearHint(); return; }
    const hold = inp.xr ? (inp.hands.right.held('trigger') || inp.hands.left.held('trigger')) : inp.key('Space');
    const tap = inp.xr ? inp.hands.right.pressed('a') : (inp.keyPressed('KeyG') || inp.keyPressed('KeyH'));
    let hint = null, sub = '';
    this.touchMain = '';
    this.touchGear = false;

    // suit up at your locker (or open the gear menu there)
    if (!this.done('gear') && this.dist(S.locker) < 1.2) {
      this.prog.gear = hold ? this.prog.gear + dt : Math.max(0, this.prog.gear - dt * 2);
      const bars = Math.round(Math.min(1, this.prog.gear / 1.1) * 10);
      hint = this.prog.gear > 0 ? `SUITING UP  ${'\u25AE'.repeat(bars)}${'\u25AF'.repeat(10 - bars)}` : (inp.xr ? 'Hold TRIGGER to suit up' : a.input.touchMode ? 'Hold SUIT UP' : 'Hold SPACE to suit up');
      sub = inp.xr ? 'Press A to change your gear first' : a.input.touchMode ? 'GEAR: change your gear first' : 'G: change your gear first';
      this.touchMain = 'SUIT UP'; this.touchGear = true;
      if (this.prog.gear > 0 && Math.random() < dt * 6) a.audio.noiseBurst(0.05, 'bandpass', 2200 + Math.random() * 1200, 0.12);
      if (tap) { this.openGear(); return; }
      if (this.prog.gear >= 1.1) {
        this.room.myJersey.visible = false; this.room.myHelmet.visible = false;
        a.audio.hit(false);
        this.check('gear', 'SUITED UP', `#${this.o.rtg.profile.number}. Let\u2019s go to work.`);
        this.suited = true;
      }
    } else if (!this.done('film') && this.dist(S.tv) < 2.7 && this.looking(S.tv.face, 0.86)) {
      this.prog.film += dt;
      hint = 'Studying the game plan...'; sub = this.keys[Math.min(2, Math.floor(this.prog.film / 0.8))];
      if (this.prog.film >= 2.4) { this.buffs.film = true; this.check('film', 'GAME PLAN: GOT IT', this.keys[0]); }
    } else if (!this.done('water') && this.dist(S.water) < 1.4) {
      this.prog.water += dt;
      hint = 'Grabbing a drink...';
      if (this.prog.water > 0.3 && Math.random() < dt * 3) a.audio.tone(180 + Math.random() * 60, 0.08, 'sine', 0.18);
      if (this.prog.water >= 1.2) { this.buffs.hydrate = true; this.check('water', 'HYDRATED', 'Your stamina drains slower this game'); }
    } else if (!this.done('huddle') && this.dist(S.huddle) < 1.2) {
      this.updateHuddle(dt);
      return;
    } else if (this.dist(S.door) < 1.1) {
      this.check('tunnel');
      this.enterTunnel();
      this.stage = 'leaving';
      return;
    }
    if (hint) a.hud.hint(hint, sub); else a.hud.clearHint();
    if (this.huddle && this.huddle.state !== 'done' && this.dist(S.huddle) > 2.5) this.endHuddle(false);
    // the waypoint over the next thing to do
    const next = this.obj.find((x) => !x.done);
    const sp = next && { gear: S.locker, film: S.tv, water: S.water, huddle: S.huddle, tunnel: S.door }[next.id];
    if (sp && this.dist(sp) > 1.6) this.wp.set(sp.wx, sp.wy, sp.wz); else this.wp.set(null);
    this.wpSpot = sp;
  }

  looking(p, cos) {
    const cam = this.app.camera, h = this.app.user.head;
    const f = _f.set(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(_q));
    const d = _d.set(p.x - h.x, p.y - h.y, p.z - h.z).normalize();
    return f.dot(d) > cos;
  }

  // your gear menu, with you standing under a spotlight in front of your locker
  openGear() {
    const a = this.app, S = this.room.spots, r = this.o.rtg;
    const G = this.room.gearAt;
    a.user.placeAt(S.locker.x - 0.2, S.locker.z + 2.3, 0);
    this.room.spot.visible = false; this.room.stage.visible = true;
    a.screens.open('locker', {
      profile: r.profile,
      preview: { at: { x: G.x, z: G.z, yaw: G.yaw } },
      onDone: () => { a.ui.hideAll(); a.showPreview(false); a.applyProfile(); a.persist(); this.room.spot.visible = true; this.room.stage.visible = false; },
    }, { leftHalf: true });
    a.hud.clearHint();
  }

  updateHuddle(dt) {
    const a = this.app, inp = a.input, S = this.room.spots;
    const h = this.huddle || (this.huddle = { state: 'gather', t: 0 });
    h.t += dt;
    this.wp.set(null);
    if (h.state === 'gather' && h.t < 0.05) {
      // the team jogs over and rings up around you
      const me = Math.atan2(a.user.head.x - S.huddle.x, a.user.head.z - S.huddle.z);
      const n = this.mates.length;
      this.mates.forEach((m, i) => {
        const ang = me + (i + 1) * (Math.PI * 2) / (n + 1);
        m.tx = S.huddle.x + Math.sin(ang) * 1.15; m.tz = S.huddle.z + Math.cos(ang) * 1.15;
        m.then = 'idle'; m.faceYaw = Math.atan2(S.huddle.x - m.tx, S.huddle.z - m.tz); m.run = 3.2;
      });
      a.hud.toast('BRING IT IN!', '', GOLD, 1.4);
    }
    if (h.state === 'gather') {
      a.hud.hint(inp.xr ? 'Raise your hand to break it down!' : a.input.touchMode ? 'Tap BREAK IT DOWN' : 'Press SPACE to break it down', 'The team\u2019s waiting on you');
      this.touchMain = 'BREAK IT<br>DOWN';
      const up = inp.xr ? (inp.hands.right.pos.y > a.user.head.y + 0.08 || inp.hands.left.pos.y > a.user.head.y + 0.08) : inp.keyPressed('Space');
      if (up && h.t > 0.6) {
        h.state = 'break'; h.t = 0;
        for (const m of this.mates) { m.mode = 'signalTD'; m.then = 'signalTD'; }
        if (a.audio.ctx) { const t0 = a.audio.ctx.currentTime; a.audio.clap(t0); a.audio.clap(t0 + 0.42); a.audio.clap(t0 + 0.84); }
        a.hud.toast('1 \u00b7 2 \u00b7 3', '', '#ffffff', 1.0);
        a.after(1.25, () => {
          if (this.disposed || !this.huddle) return;
          a.hud.toast(`${this.o.team.name.toUpperCase()}!`, 'The team\u2019s fired up', GOLD, 2.2);
          a.audio.cheer(0.5, 2.2); a.audio.benchRoar && a.audio.benchRoar(1);
          a.input.pulseBoth(0.8, 120);
          for (const m of this.mates) { m.mode = 'celebrate'; m.then = 'celebrate'; }
          this.check('huddle');
          a.after(2.6, () => this.endHuddle(true));
        });
      }
    }
  }

  endHuddle(done) {
    if (!this.huddle) return;
    this.huddle.state = 'done';
    // everyone back to their lockers
    for (const m of this.mates) { if (!m.home) continue; m.tx = m.home.x; m.tz = m.home.z; m.then = m.home.mode; m.faceYaw = m.home.yaw; m.run = 2.4; }
    if (!done) this.huddle = null;
  }

  updateTunnel(dt) {
    const a = this.app, W = this.walk, h = a.user.head, town = this.o.venue === 'town';
    const B = W.bounds;
    if (!this.out) this.bound(B.x0, B.x1, -1e9, B.z1);
    else this.bound(-FIELD.halfWidth, FIELD.halfWidth, -FIELD.goalZ, B.z1);
    // crowd builds as you walk up
    const near = THREE.MathUtils.clamp(1 - (h.z - W.mouthZ) / 14, 0, 1);
    if (a.audio.setExcitement) a.audio.setExcitement(0.3 + near * 0.5);
    W.flashes.rate = 0.4 + near * 1.6;
    W.flashes.update(dt);
    // the mouth: band strikes up, the team runs out with you
    if (!this.done('mouth')) {
      this.wp.set(0, 2.0, W.mouthZ + (town ? 0.4 : 1.0));
      a.hud.hint(town ? 'Line up with the team' : 'Walk up to the light', 'Hear that? They\u2019re waiting on you');
      if (h.z < W.crowd.z) {
        this.check('mouth');
        this.out = true;
        a.audio.cheer(1.2, 5); a.input.pulseBoth(0.6, 150);
        if (a.audio.music) a.audio.music.play('fight');
        if (W.smoke) this.smokeOn = true;
        // the team bursts out, spreading toward your sideline
        this.mates.forEach((m, i) => {
          if (m.coach) { m.tx = FIELD.halfWidth + 6; m.tz = FIELD.goalZ - 12; m.run = 3; m.then = 'coach'; m.faceYaw = -Math.PI / 2; return; }
          m.tx = W.ox * 0.6 + (i % 2 ? 1 : -1) * (2 + Math.random() * 7); m.tz = FIELD.goalZ - 4 - Math.random() * 14;
          m.run = 6.5 + Math.random() * 1.5; m.then = 'celebrate'; m.faceYaw = Math.PI; m.delay = 0.1 + Math.random() * 0.6;
        });
      }
    } else if (town && !this.done('banner')) {
      this.wp.set(0, 2.4, W.banner.z);
      a.hud.hint('RUN THROUGH THE BANNER!', '');
      if (h.z < W.banner.z + 0.2 && Math.abs(h.x - W.ox) < 3.2) {
        W.banner.ripped = true; W.banner.hitX = h.x - W.ox;
        a.audio.noiseBurst(0.35, 'highpass', 1800, 0.5); a.audio.cheer(1.3, 4); a.input.pulseBoth(1, 120);
        this.check('banner');
      }
    } else if (!this.done('field')) {
      // (local to the walkout, which may sit off centre); round the goalpost in a big stadium
      this.wp.set(town ? -W.ox * 0.6 : -5, 2.0, FIELD.goalZ - 6);
      a.hud.hint('TAKE THE FIELD!', '');
      if (h.z < FIELD.goalZ - 2) {
        this.check('field', `WELCOME TO ${(this.o.team.stadium || '').toUpperCase()}`, 'Kickoff is coming up');
        this.wp.set(null);
        a.hud.clearHint();
        this.kick = 0;
        a.after(3.0, () => { if (!this.disposed) this.finish(); });
      }
    }
    // paper banner halves swing open and fall
    if (W.banner && W.banner.ripped) for (const m of W.banner.halves) {
      const d = m.userData; d.fall = Math.min(1, d.fall + dt * 1.6);
      m.rotation.y = d.side * d.fall * 1.3;
      m.rotation.x = -d.fall * 0.5;
      m.position.y = 1.35 - d.fall * 0.9;
    }
    // the torn-out pieces: burst away from where you hit, then flutter down like paper
    // (strong air drag, a sideways sway, tumbling) and settle flat on the grass
    if (W.banner && W.banner.ripped && W.banner.shards) for (const m of W.banner.shards) {
      const d = m.userData;
      if (d.rest) continue;
      if (!d.vel) {
        const dx = d.cx - (W.banner.hitX || 0), push = 1 / (0.6 + Math.hypot(dx, d.cy) * 0.8);
        d.vel = new THREE.Vector3(dx * 1.6 + (Math.random() - 0.5), 1.2 + d.cy * 0.8 + Math.random(), -(2.5 + Math.random() * 2) * push * 1.6);
        d.spin = new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 11);
        d.ph = Math.random() * 6.28;
      }
      d.ph += dt * 5;
      d.vel.y -= 9.81 * dt;
      const drag = Math.exp(-(3 + 0.6 / Math.max(0.02, d.area)) * 0.5 * dt);
      d.vel.multiplyScalar(drag);
      m.position.addScaledVector(d.vel, dt);
      m.position.x += Math.sin(d.ph) * 0.5 * dt;
      m.rotation.x += d.spin.x * dt; m.rotation.y += d.spin.y * dt; m.rotation.z += d.spin.z * dt;
      d.spin.multiplyScalar(Math.exp(-0.8 * dt));
      if (m.position.y < 0.03) {
        m.position.y = 0.02 + Math.random() * 0.01;
        m.rotation.set(-Math.PI / 2, 0, m.rotation.z);
        d.rest = true;
      }
    }
    // smoke drifts out of the mouth
    if (this.smokeOn && W.smoke) for (const s of W.smoke) {
      const d = s.userData; d.t += dt;
      if (d.t < 0) continue;
      if (d.t > d.life) { d.t = 0; s.position.set((Math.random() - 0.5) * 4, 0.8, W.mouthZ - 0.5); }
      const f = d.t / d.life;
      s.position.x += d.vx * dt; s.position.y += d.vy * dt; s.position.z += d.vz * dt;
      s.scale.setScalar(1.5 + f * 5);
      s.material.opacity = Math.min(1, d.t * 2) * (1 - f) * 0.7;
    }
  }

  // teammates and photographers: walk to targets, then hold a pose (30 Hz)
  animate(dt) {
    const hum = this.app.humanoids;
    for (const m of this.mates) this.move(m, dt);
    this.anim += dt;
    if (this.anim < 1 / 30) return;
    const step = this.anim; this.anim = 0;
    const look = this.app.user.head;
    for (const m of this.mates.concat(this.extra)) {
      const p = m.a || (m.a = { x: 0.5, z: 0.5, yaw: 0.5, speed: 0, vx: 0, vz: 0, mode: '', t: 0.5, dt: 0.5, id: 0, look: null });
      p.x = m.x; p.z = m.z; p.yaw = m.yaw; p.speed = m.speed; p.vx = m.vx; p.vz = m.vz; p.mode = m.mode; p.t = this.t + m.id; p.dt = step; p.id = m.id; p.look = look;
      hum.setPose(m.slot, animPose(p, m.pose));
    }
  }

  move(m, dt) {
    if (m.tx == null) { m.speed = 0; m.vx = 0; m.vz = 0; return; }
    if (m.delay > 0) { m.delay -= dt; return; }
    const dx = m.tx - m.x, dz = m.tz - m.z, d = Math.hypot(dx, dz);
    if (d < 0.12) {
      m.tx = null; m.speed = 0; m.vx = m.vz = 0; m.mode = m.then; m.yaw = m.faceYaw;
      return;
    }
    const sp = Math.min(m.run, d * 3 + 0.5);
    m.vx = dx / d * sp; m.vz = dz / d * sp; m.speed = sp;
    m.x += m.vx * dt; m.z += m.vz * dt;
    m.mode = 'run';
    const want = Math.atan2(dx, dz);
    let dy = want - m.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    m.yaw += dy * Math.min(1, dt * 8);
  }

  drawHud() {
    const town = this.o.venue === 'town', o = this.o;
    const place = this.stage === 'tunnel' ? (town ? 'TEAM TUNNEL' : 'STADIUM TUNNEL') : 'LOCKER ROOM';
    const cur = this.obj.find((x) => !x.done);
    const step = cur ? cur.text.toUpperCase() : 'KICKOFF';
    const pr = o.rtg.profile;
    const sp = this.stage === 'locker' && this.wpSpot ? this.wpSpot : this.stage === 'tunnel' && this.wp && this.wp.mesh.visible ? { x: this.wp.mesh.position.x + this.walk.ox, z: this.wp.mesh.position.z } : null;
    this.jhud.set({
      card: this.card,
      crumb: [`${pr.first[0]}. ${pr.last.toUpperCase()} \u2014 ${o.team.name.toUpperCase()} #${pr.number}   //   ${place} \u2014 ${step}`,
        `${o.rtg.stage === 'hs' ? 'HIGH SCHOOL' : o.rtg.stage === 'college' ? 'COLLEGE' : 'PRO'} \u00b7 WEEK ${this.week} \u2014 ${o.team.name.toUpperCase()} vs ${o.opp.name.toUpperCase()} | ${(o.team.stadium || '').toUpperCase()}`],
      title: this.stage === 'tunnel' ? 'Take the field' : 'Get ready for kickoff',
      objectives: this.obj,
      kickoff: this.kick,
      dist: sp ? this.dist(sp) : null,
      distLabel: 'DISTANCE',
      skip: this.app.input.xr ? 'HOLD B: SKIP TO KICKOFF' : this.app.input.touchMode ? 'SKIP: STRAIGHT TO KICKOFF' : 'ENTER: SKIP TO KICKOFF',
    });
  }

  drawTV(g, w, h) {
    const o = this.o, team = o.team, opp = o.opp;
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#0d1626'); gr.addColorStop(1, '#060a12');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = css(team.primary, 0.9); g.fillRect(0, 0, w, 74);
    teamMark(g, team, 52, 37, 56); teamMark(g, opp, w - 52, 37, 56);
    g.fillStyle = '#fff'; g.font = disp(44, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`GAME PLAN  \u2014  vs ${opp.name.toUpperCase()}`, w / 2, 40, w - 160);
    // play diagram: a field with the line of scrimmage, O's, X's and routes
    const fx = 30, fy = 100, fw = 560, fh = 440;
    g.fillStyle = '#123a22'; g.fillRect(fx, fy, fw, fh);
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2;
    for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(fx, fy + k * fh / 5); g.lineTo(fx + fw, fy + k * fh / 5); g.stroke(); }
    const los = fy + fh * 0.66;
    g.strokeStyle = '#4fa3ff'; g.lineWidth = 4; g.beginPath(); g.moveTo(fx, los); g.lineTo(fx + fw, los); g.stroke();
    const P = this.pos, def = P.role === 'DEF';
    const O = [[0.5, 0], [0.42, 0], [0.58, 0], [0.34, 0], [0.66, 0], [0.5, 0.1], [0.08, 0], [0.92, 0], [0.8, 0.03], [0.5, 0.2], [0.2, 0.03]];
    const X = [[0.44, -0.08], [0.56, -0.08], [0.36, -0.08], [0.64, -0.08], [0.5, -0.22], [0.3, -0.24], [0.7, -0.24], [0.1, -0.16], [0.9, -0.16], [0.35, -0.5], [0.65, -0.5]];
    const youO = { QB: 5, RB: 9, WR: 7 }[P.id] ?? null, youX = { LB: 4, CB: 8, S: 10 }[P.id] ?? null;
    // routes
    const R = (pts, col) => {
      g.strokeStyle = col; g.lineWidth = 5; g.beginPath();
      pts.forEach(([x, y], i) => { const px = fx + x * fw, py = los - y * fh; if (i) g.lineTo(px, py); else g.moveTo(px, py); });
      g.stroke();
      const [x1, y1] = pts[pts.length - 1], [x0, y0] = pts[pts.length - 2];
      const ang = Math.atan2(-(y1 - y0) * fh, (x1 - x0) * fw), px = fx + x1 * fw, py = los - y1 * fh;
      g.fillStyle = col; g.beginPath(); g.moveTo(px + Math.cos(ang) * 14, py + Math.sin(ang) * 14);
      g.lineTo(px + Math.cos(ang + 2.5) * 14, py + Math.sin(ang + 2.5) * 14); g.lineTo(px + Math.cos(ang - 2.5) * 14, py + Math.sin(ang - 2.5) * 14); g.fill();
    };
    R([[0.08, 0], [0.08, 0.32], [0.24, 0.5]], '#ffd24a');
    R([[0.92, 0], [0.92, 0.55]], youO === 7 ? GOLD : '#ffd24a');
    R([[0.8, 0.03], [0.8, 0.22], [0.6, 0.3]], '#ffd24a');
    R([[0.5, 0.2], [0.6, 0.16], [0.74, 0.12]], youO === 9 ? GOLD : '#9fd0ff');
    g.font = `800 30px ${FONT}`;
    O.forEach(([x, y], i) => {
      const px = fx + x * fw, py = los + 16 + y * fh, you = i === youO;
      g.lineWidth = 4; g.strokeStyle = you ? GOLD : '#ffffff';
      g.beginPath(); g.arc(px, py, 13, 0, Math.PI * 2); g.stroke();
      if (you) { g.fillStyle = GOLD; g.fillText('YOU', px, py + 32); }
    });
    X.forEach(([x, y], i) => {
      const px = fx + x * fw, py = los - 4 + y * fh, you = i === youX;
      g.strokeStyle = you ? GOLD : '#ff6b6b'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(px - 11, py - 11); g.lineTo(px + 11, py + 11); g.moveTo(px + 11, py - 11); g.lineTo(px - 11, py + 11); g.stroke();
      if (you) { g.fillStyle = GOLD; g.fillText('YOU', px, py - 28); }
    });
    if (def) { g.strokeStyle = 'rgba(255,214,74,0.6)'; g.setLineDash([10, 8]); g.lineWidth = 3; g.strokeRect(fx + 0.6 * fw, fy + 30, 0.36 * fw, 0.38 * fh); g.setLineDash([]); }
    // keys to the game
    g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillStyle = GOLD; g.font = disp(38, 800); g.fillText('KEYS TO THE GAME', 620, 110);
    g.font = `600 27px ${FONT}`;
    let y = 172;
    this.keys.forEach((k, i) => {
      g.fillStyle = css(team.primary, 1.2); g.fillRect(620, y + 4, 34, 34);
      g.fillStyle = '#fff'; g.font = `800 24px ${FONT}`; g.textAlign = 'center'; g.fillText(String(i + 1), 637, y + 8); g.textAlign = 'left';
      g.font = `600 26px ${FONT}`;
      // wrap to two lines
      const words = k.split(' '); let line = '', ly = y;
      for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > 330 && line) { g.fillText(line, 668, ly); line = wd; ly += 32; } else line = t; }
      g.fillText(line, 668, ly);
      y = ly + 58;
    });
    g.fillStyle = '#7d8799'; g.font = `600 20px ${FONT}`;
    g.fillText(`${opp.name.toUpperCase()}  \u00b7  OFF ${opp.off || 80}  \u00b7  DEF ${opp.def || 80}`, 620, h - 44);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const a = this.app;
    for (const m of this.mates.concat(this.extra)) a.humanoids.free(m.slot);
    this.mates = []; this.extra = [];
    if (this.room) disposeTree(this.room.group);
    if (this.walk) disposeTree(this.walk.group);
    a.scene.remove(this.group);
    this.outdoors(true);
    if (a.stadium && a.stadium.tunnelMouth) a.stadium.tunnelMouth.visible = true;
    this.jhud.dispose();
    a.hud.clearHint();
    a.hud.showBoard(true);
    if (a.preview && a.preview.on) a.showPreview(false);
  }
}
