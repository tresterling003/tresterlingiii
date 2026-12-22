// One live play from scrimmage (you at QB) or a kick/punt return (you as returner).
// Owns the 21 AI athletes for the down, runs their AI, resolves catches and tackles,
// and reports a result to the Match.
import * as THREE from 'three';
import { Athlete, roleRatings, randomName } from '../actors/athlete.js';
import { GRAVITY } from '../actors/ball.js';
import { FORMATIONS, OL_SLOTS, ROUTES } from './data.js';
import { YD, FIELD, zOfYard, yardOfZ, clamp, rand, chance, launchAngle, shade } from '../core/util.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

const ZONES = {
  deepHalfL: [-12, 18, true], deepHalfR: [12, 18, true],
  deepThirdL: [-17, 17, true], deepMid: [0, 18, true], deepThirdR: [17, 17, true],
  quarterLL: [-18, 15, true], quarterL: [-6, 17, true], quarterR: [6, 17, true], quarterRR: [18, 15, true],
  flatL: [-15, 4, false], flatR: [15, 4, false],
  hookL: [-6, 7, false], hookM: [0, 8, false], hookR: [6, 7, false],
  curlFlatL: [-12, 7, false], curlFlatR: [12, 7, false],
};

export class Play {
  constructor(ctx) {
    this.ctx = ctx;
    this.kind = ctx.kind || 'scrimmage';
    this.athletes = [];
    this.offense = []; // your team
    this.defense = []; // opponent
    this.phase = 'presnap';
    this.t = 0; this.liveT = 0;
    this.result = null;
    this.done = false;
    this.carrier = null;        // Athlete carrying (AI) or 'user'
    this.passThrown = false;
    this.crossedLOS = false;
    this.handedOff = false;
    this.deadTimer = 0;
    this.stats = { att: 0, comp: 0, passYds: 0, passTD: 0, ints: 0, rushYds: 0, rushTD: 0, sacks: 0 };
    this.events = [];           // messages for the match (toasts / audio cues)
    this.lastCatcher = null;
    if (this.kind === 'scrimmage') this.setupScrimmage();
    else this.setupReturn();
  }

  // ---------- helpers ----------
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  get user() { return this.ctx.user; }
  get ball() { return this.ctx.ball; }

  spawn(side, role, slot, x, z, yaw, extra = {}) {
    const team = side === 0 ? this.ctx.offTeam : this.ctx.defTeam;
    const teamRating = side === 0 ? team.off : team.def;
    const speedMul = side === 1 ? this.ctx.diff.defSpeed : 1;
    const ratings = roleRatings(role === 'NB' ? 'CB' : role, teamRating, speedMul);
    const a = new Athlete({
      side, role, slot, ratings, scale: ratings.scale, width: ratings.width, name: randomName(), number: Math.floor(rand(1, 99)),
      colors: {
        jersey: team.primary, helmet: team.helmet, pants: team.pants,
        socks: side === 0 ? team.secondary : 0xf0f0f0, trim: team.secondary,
        skin: this.ctx.skins[Math.floor(Math.random() * this.ctx.skins.length)],
        gloves: chance(0.5) ? 0xf2f2f2 : shade(team.secondary, 0.9),
        cleats: chance(0.55) ? 0x16171a : 0xf2f2f2,
        sleeve: chance(0.3) ? (chance(0.5) ? 0x15171c : 0xf0f0f0) : undefined,
        visor: chance(0.35),
        towel: (role === 'RB' || role === 'WR' || role === 'CB' || role === 'S') && chance(0.35),
      },
    });
    Object.assign(a, extra);
    a.react = side === 1 ? this.ctx.diff.react * rand(0.8, 1.25) : 0.15;
    a.place(x, z, yaw);
    a.slotIdx = this.ctx.renderer.alloc(a);
    if (a.slotIdx >= 0) this.ctx.renderer.setColors(a.slotIdx, { ...a.colors, number: a.number });
    this.athletes.push(a);
    (side === 0 ? this.offense : this.defense).push(a);
    return a;
  }

  toWorld(xYd, dYd) { return { x: clamp(this.ballX + xYd * YD * this.mir, -FIELD.halfWidth + 0.8, FIELD.halfWidth - 0.8), z: this.losZ - dYd * YD }; }
  // Same, without the play flip (defense aligns to where receivers actually are).
  toWorldRaw(xYd, dYd) { return { x: clamp(this.ballX + xYd * YD, -FIELD.halfWidth + 0.8, FIELD.halfWidth - 0.8), z: this.losZ - dYd * YD }; }

  userPos() { return this.user.body; }

  dispose() {
    for (const a of this.athletes) this.ctx.renderer.free(a.slotIdx);
    this.athletes.length = 0;
  }

  // ---------- setup: scrimmage ----------
  setupScrimmage() {
    const c = this.ctx;
    this.play = c.play;
    this.losYard = c.losYard;
    this.losZ = zOfYard(c.losYard);
    this.ballX = c.ballX;
    this.mir = c.flip ? -1 : 1;
    this.coverage = c.coverage;
    const F = FORMATIONS[this.play.form];
    // offense (facing -Z => yaw = PI)
    for (const s of OL_SLOTS) {
      const p = this.toWorld(s.x, s.d);
      const a = this.spawn(0, 'OL', s.id, p.x, p.z, Math.PI);
      a.mode = 'threepoint';
      a.homeX = p.x;
    }
    for (const [slot, spot] of Object.entries(F.skill)) {
      const role = slot === 'RB' ? 'RB' : slot.startsWith('Y') ? 'TE' : 'WR';
      const p = this.toWorld(spot.x, spot.d);
      const a = this.spawn(0, role, slot, p.x, p.z, Math.PI);
      a.routeName = (this.play.routes && this.play.routes[slot]) || (role === 'RB' ? 'block' : 'go');
      if (this.play.type === 'run' || this.play.type === 'option') { if (slot !== 'RB') a.routeName = 'block'; }
      if ((this.play.type === 'run' || this.play.type === 'option') && slot === 'RB') a.routeName = 'runpath';
      a.mode = role === 'TE' ? 'threepoint' : 'stance';
      this.buildRoute(a);
    }
    const qb = this.toWorld(F.qb.x, F.qb.d);
    this.qbSpot = { x: qb.x, z: qb.z };
    this.firstDownZ = zOfYard(c.fdYard);
    this.setupDefense();
  }

  buildRoute(a) {
    if (a.routeName === 'runpath') {
      const path = (this.play.run && this.play.run.path) || [[1, 0], [1, 40]];
      a.route = path.map(([x, d]) => this.toWorld(x, d));
      a.routeSettle = false;
      return;
    }
    const R = ROUTES[a.routeName];
    if (!R || R.block) { a.route = null; a.blocker = true; return; }
    let outSign = Math.sign(a.pos.x - this.ballX);
    if (Math.abs(a.pos.x - this.ballX) < 1) outSign = a.slot === 'RB' ? (this.play.routes.RB === 'wheel' || this.play.routes.RB === 'screen' ? this.mir : this.mir) : this.mir;
    a.route = R.pts.map(([xo, d]) => ({
      x: clamp(a.pos.x + xo * YD * outSign, -FIELD.halfWidth + 1.2, FIELD.halfWidth - 1.2),
      z: this.losZ - d * YD,
    }));
    a.routeSettle = !!R.settle;
    a.screen = !!R.screen;
  }

  setupDefense() {
    const c = this.ctx;
    const off = this.offense;
    const recv = off.filter((a) => a.role === 'WR' || a.role === 'TE').sort((p, q) => p.pos.x - q.pos.x);
    const wrCount = off.filter((a) => a.role === 'WR').length;
    const rb = off.find((a) => a.role === 'RB');
    const left = recv[0], right = recv[recv.length - 1];
    const inside = recv.slice(1, -1);
    const nickel = wrCount >= 3;
    const D = (role, slot, xYd, dYd) => { const p = this.toWorldRaw(xYd, dYd); return this.spawn(1, role, slot, p.x, p.z, 0); };
    // Defensive linemen's feet ~1.25 yd off the ball, so their hands and helmets stay out of the neutral zone.
    const dl = [D('DL', 'LE', -3.5, 1.3), D('DL', 'DT', -1.15, 1.25), D('DL', 'DT', 1.15, 1.25), D('DL', 'RE', 3.5, 1.3)];
    for (const a of dl) { a.mode = 'threepoint'; a.job = { type: 'rush' }; }
    const wlb = D('LB', 'WLB', -3.6, 5), mlb = D('LB', 'MLB', 0, 5.5);
    const slb = nickel ? D('NB', 'NB', 0, 5) : D('LB', 'SLB', 3.6, 5);
    const cb1 = D('CB', 'CB1', -14, 6), cb2 = D('CB', 'CB2', 14, 6);
    const fs = D('S', 'FS', -7, 13), ss = D('S', 'SS', 7, 12);
    for (const a of [wlb, mlb, slb, cb1, cb2, fs, ss]) a.mode = 'stance';
    this.dl = dl;

    const zone = (name) => {
      const [x, d, deep] = ZONES[name];
      const p = this.toWorldRaw(x, d);
      return { type: 'zone', x: p.x, z: p.z, deep, r: deep ? 13 : 8 };
    };
    const man = (t) => (t ? { type: 'man', target: t } : zone('hookM'));
    const tight = inside.find((a) => a.role === 'TE') || inside[0] || null;
    const slotWR = inside.find((a) => a.role === 'WR') || inside[0] || null;
    // which side is "strong" (more receivers)
    const strongRight = recv.filter((a) => a.pos.x > this.ballX).length >= recv.filter((a) => a.pos.x < this.ballX).length;
    const S = strongRight ? 'R' : 'L', W = strongRight ? 'L' : 'R';

    switch (this.coverage) {
      case 'cover1':
        cb1.job = man(left); cb2.job = man(right);
        slb.job = man(slotWR || tight); ss.job = man(tight && tight !== slotWR ? tight : (inside[1] || rb));
        wlb.job = man(rb); mlb.job = zone('hookM'); fs.job = zone('deepMid');
        break;
      case 'cover2':
        cb1.job = zone('flatL'); cb2.job = zone('flatR');
        fs.job = zone('deepHalfL'); ss.job = zone('deepHalfR');
        wlb.job = zone('hookL'); mlb.job = zone('hookM'); slb.job = nickel ? zone('curlFlat' + S) : zone('hookR');
        break;
      case 'cover3':
        cb1.job = zone('deepThirdL'); cb2.job = zone('deepThirdR'); fs.job = zone('deepMid');
        ss.job = zone('curlFlat' + S); wlb.job = zone('curlFlat' + W); mlb.job = zone('hookM'); slb.job = zone('hook' + S);
        break;
      case 'cover4':
        cb1.job = zone('quarterLL'); cb2.job = zone('quarterRR'); fs.job = zone('quarterL'); ss.job = zone('quarterR');
        wlb.job = zone('curlFlatL'); mlb.job = zone('hookM'); slb.job = zone('curlFlatR');
        break;
      case 'blitz':
      default:
        cb1.job = man(left); cb2.job = man(right);
        slb.job = nickel ? man(slotWR) : { type: 'rush' };
        ss.job = man(tight && tight !== slotWR ? tight : (inside[1] || null)) ;
        fs.job = rb ? man(rb) : zone('deepMid');
        mlb.job = { type: 'rush' }; wlb.job = { type: 'rush' };
        if (ss.job.type === 'zone') ss.job = { type: 'rush' };
        break;
    }
    // Pre-snap alignment from jobs
    for (const a of [wlb, mlb, slb, cb1, cb2, fs, ss]) {
      const j = a.job;
      if (j.type === 'man' && j.target) {
        const t = j.target;
        const press = (a.role === 'CB' && (this.coverage === 'blitz' || chance(0.35)));
        const depth = a.role === 'CB' ? (press ? 1.4 : 6) : a.role === 'S' ? 7 : 4.5;
        const inSh = Math.sign(this.ballX - t.pos.x) * 0.6;
        a.place(t.pos.x + inSh, this.losZ - depth * YD, 0);
      } else if (j.type === 'zone') {
        const showD = j.deep ? clamp((this.losZ - j.z) / YD * 0.7, 8, 14) : 5;
        a.place(clamp(j.x * 0.85 + this.ballX * 0.15, -FIELD.halfWidth + 1, FIELD.halfWidth - 1), this.losZ - showD * YD, 0);
        if (a.role === 'CB' && (a === cb1 || a === cb2)) {
          const t = a === cb1 ? left : right;
          if (t) a.pos.x = t.pos.x + Math.sign(this.ballX - t.pos.x) * 0.8;
        }
      } else if (j.type === 'rush') {
        // blitzers creep up
        a.pos.z = this.losZ - rand(2.5, 4) * YD;
      }
      a.yaw = 0; a.mode = 'stance';
    }
    // Rusher shed times from difficulty
    for (const a of this.defense) {
      if (a.job && a.job.type === 'rush') a.shedTime = c.diff.shed * rand(0.75, 1.35) * (85 / a.strength);
    }
  }

  // ---------- setup: returns ----------
  setupReturn() {
    const c = this.ctx;
    const punt = this.kind === 'puntReturn';
    this.losYard = punt ? c.puntLos : 65; // kicking spot in your yard coords
    this.losZ = zOfYard(this.losYard);
    this.ballX = 0; this.mir = 1;
    // Kicking/punting team (opponent) faces +Z toward you
    const xs = [-21, -17, -13, -9, -4.5, 4.5, 9, 13, 17, 21];
    if (punt) {
      // punt formation: line at LOS, gunners wide, punter 14 yds deep (further +Z? no: they kick toward -Z? )
      // Opponent punts toward YOUR goal (+Z). Their LOS is losZ; punter stands behind it (more -Z).
      for (let i = 0; i < 10; i++) {
        const gunner = i === 0 || i === 9;
        const a = this.spawn(1, 'ST', gunner ? 'G' : 'PC', xs[i] * (gunner ? 1.05 : 0.35), this.losZ - (gunner ? 0.8 : 1.15), 0);
        a.mode = gunner ? 'stance' : 'threepoint';
        a.job = { type: 'cover', lane: a.pos.x, release: gunner ? 0 : rand(1.0, 1.6) };
        if (gunner) a.maxSpeed *= 1.05;
      }
      this.kicker = this.spawn(1, 'K', 'P', 0, this.losZ - 13 * YD, 0);
      this.kicker.mode = 'idle';
      // your return team: 6 rushers/blockers at the line, 4 deeper
      for (let i = 0; i < 10; i++) {
        const deep = i >= 6;
        const x = deep ? [-10, -4, 4, 10][i - 6] : [-6, -3.5, -1.2, 1.2, 3.5, 6][i];
        const a = this.spawn(0, 'ST', 'RT', x, this.losZ + (deep ? rand(12, 18) * YD : 1.2), Math.PI);
        a.mode = 'stance';
        a.job = { type: 'retblock' };
      }
      const distYd = clamp(rand(38, 52), 10, 100);
      const landYard = clamp(this.losYard - distYd, -5, 100);
      this.kickLand = { x: rand(-6, 6), z: zOfYard(landYard) };
      this.hang = rand(3.9, 4.6);
      this.returnerStart = { x: this.kickLand.x * 0.6, z: zOfYard(Math.max(landYard - 3, 2)) };
    } else {
      for (let i = 0; i < 10; i++) {
        const a = this.spawn(1, 'ST', 'KC', xs[i], this.losZ - 1.5 * YD, 0);
        a.mode = 'stance';
        a.job = { type: 'cover', lane: xs[i], release: 0 };
      }
      this.kicker = this.spawn(1, 'K', 'K', 0, this.losZ - 6 * YD, 0);
      this.kicker.mode = 'idle';
      // Return team: front line, middle, wedge
      const spots = [[-18, 55], [-9, 55], [0, 55], [9, 55], [18, 55], [-11, 38], [11, 38], [-4, 25], [4, 25], [0, 15]];
      for (const [x, y] of spots) {
        const a = this.spawn(0, 'ST', 'KR', x, zOfYard(y), Math.PI);
        a.mode = 'stance';
        a.job = { type: 'retblock' };
      }
      const landYard = rand(-3, 7);
      this.kickLand = { x: rand(-7, 7), z: zOfYard(landYard) };
      this.hang = rand(3.7, 4.3);
      this.returnerStart = { x: 0, z: zOfYard(3) };
    }
    this.kickT = 1.4; // run-up before the kick
  }

  // ---------- the snap ----------
  snap() {
    if (this.phase !== 'presnap') return;
    this.phase = 'snap';
    this.t = 0;
    for (const a of this.athletes) { if (a.mode === 'threepoint' || a.mode === 'stance') a.mode = 'run'; }
    this.assignBlocks();
    this.emit('snap');
  }

  assignBlocks() {
    const rushers = this.defense.filter((d) => d.job && d.job.type === 'rush').sort((a, b) => a.pos.x - b.pos.x);
    const ol = this.offense.filter((a) => a.role === 'OL').sort((a, b) => a.pos.x - b.pos.x);
    const taken = new Set();
    for (const o of ol) {
      let best = null, bd = 1e9;
      for (const r of rushers) {
        if (taken.has(r)) continue;
        const d = Math.abs(r.pos.x - o.pos.x) + (r.role === 'DL' ? 0 : 1.5);
        if (d < bd) { bd = d; best = r; }
      }
      if (best && bd < 5) { taken.add(best); o.blockTarget = best; } else o.blockTarget = null;
    }
    this.freeRushers = rushers.filter((r) => !taken.has(r));
    for (const a of this.offense) {
      if (a.role !== 'OL' && a.blocker) {
        const r = this.freeRushers.shift();
        a.blockTarget = r || null;
      }
    }
  }

  // ---------- main update ----------
  update(dt) {
    this.t += dt;
    const user = this.user;
    if (this.phase === 'presnap') {
      if (this.kind !== 'scrimmage') this.updateKickoffPre(dt);
      else for (const a of this.athletes) { a.stop(dt); a.update(dt); }
    } else if (this.phase === 'snap') {
      // ball flies from centre to your hands
      const c = this.offense.find((a) => a.slot === 'C');
      const frac = Math.min(1, this.t / 0.38);
      user.ballHandPos(v1);
      v2.set(c ? c.pos.x : this.ballX, 0.35, c ? c.pos.z : this.losZ);
      this.ball.pos.lerpVectors(v2, v1, frac);
      this.ball.pos.y += Math.sin(frac * Math.PI) * 0.4;
      this.ball.mesh.visible = true;
      this.ball.mesh.position.copy(this.ball.pos);
      this.ball.state = 'snap';
      this.liveAI(dt);
      if (frac >= 1) {
        this.phase = 'live'; this.liveT = 0;
        user.giveBall();
        this.ball.hold();
        this.emit('ballSecured');
        if (this.play.type === 'pa') this.paFake = true;
      }
    } else if (this.phase === 'live') {
      this.liveT += dt;
      this.liveAI(dt);
      this.checkUser(dt);
      this.updateBall(dt);
    } else if (this.phase === 'dead') {
      this.deadTimer += dt;
      for (const a of this.athletes) {
        if (a.celebrate > 0) { a.celebrate += dt; a.stop(dt); }
        else a.stop(dt);
        a.update(dt);
      }
      if (this.ball.state === 'air' || this.ball.state === 'ground') this.ball.update(dt);
      if (this.deadTimer > 2.6) this.done = true;
    }
    // everyone tracks the ball with their eyes
    for (const a of this.athletes) { a.look = this.ball.pos; a.render(this.ctx.renderer); }
  }

  updateKickoffPre(dt) {
    this.kickT -= dt;
    const k = this.kicker;
    for (const a of this.athletes) {
      if (a !== k) { a.stop(dt); a.update(dt); }
    }
    if (this.kind === 'kickReturn') {
      k.steer(k.pos.x, this.losZ - 0.5, 0.7, dt, false);
    }
    k.update(dt);
    if (this.kickT <= 0) {
      // Kick!
      const from = v1.set(k.pos.x, 0.3, this.kind === 'kickReturn' ? this.losZ : k.pos.z);
      const T = this.hang;
      const land = this.kickLand;
      const h = 1.3 - from.y;
      const vy = (h + 0.5 * GRAVITY * T * T) / T;
      this.ball.launch(from, v2.set((land.x - from.x) / T, vy, (land.z - from.z) / T), 'kicker', 0.4);
      this.ball.spin = 0;
      k.mode = 'kick'; k.t = 0;
      this.phase = 'live'; this.liveT = 0;
      for (const a of this.athletes) a.mode = 'run';
      this.emit('kick');
    }
  }

  // ---------- AI ----------
  liveAI(dt) {
    const user = this.user;
    const up = this.userPos();
    const isReturn = this.kind !== 'scrimmage';
    const qbMoved = !isReturn && (Math.abs(up.x - this.qbSpot.x) > 4.5 || up.z < this.losZ);
    if (!isReturn && !this.crossedLOS && up.z < this.losZ - 0.3 && user.hasBall) { this.crossedLOS = true; this.carrier = 'user'; this.emit('crossed'); }
    const ballAir = this.ball.state === 'air';
    const runPlay = !isReturn && (this.play.type === 'run' || this.play.type === 'option' || this.play.type === 'qbrun');
    const runBlock = runPlay || this.crossedLOS || (this.carrier && this.carrier !== 'user' && this.carrier.side === 0) || isReturn;

    // --- offense / your team ---
    for (const a of this.offense) {
      if (a.down) { a.update(dt); continue; }
      if (a === this.carrier) { this.runCarrier(a, dt, -1); a.update(dt); continue; }
      if (this.carrier && this.carrier !== 'user' && this.carrier.side === 1) {
        // interception return: chase the ball carrier
        this.pursue(a, this.carrier, dt, 1.0);
        a.update(dt); continue;
      }
      if (isReturn) { this.returnBlocker(a, dt); a.update(dt); continue; }
      if (a.role === 'OL') this.olAI(a, dt, runBlock);
      else if (a.blocker || (runBlock && a.route === null)) this.backBlock(a, dt, runBlock);
      else this.routeAI(a, dt, qbMoved, ballAir);
      a.update(dt);
    }
    // --- defense ---
    for (const d of this.defense) {
      if (d.down) { d.update(dt); continue; }
      if (d === this.wrapper && user.isWrapped()) {
        // hang on to the ball carrier
        const dx = d.pos.x - up.x, dz = d.pos.z - up.z, dist = Math.hypot(dx, dz) || 1;
        d.pos.x = up.x + (dx / dist) * 0.62; d.pos.z = up.z + (dz / dist) * 0.62;
        d.vel.set(0, 0, 0); d.mode = 'reach'; d.face(up.x, up.z);
        d.update(dt); continue;
      }
      if (d === this.carrier) { this.runCarrier(d, dt, +1); d.update(dt); continue; }
      if (d.engaged) { this.engagedRusher(d, dt); d.update(dt); continue; }
      if (isReturn) { this.coverAI(d, dt); d.update(dt); continue; }
      if (ballAir && this.ballTarget && d.canReach) {
        d.steer(this.ballTarget.x, this.ballTarget.z, 1, dt, false);
        d.mode = 'run';
        d.update(dt); continue;
      }
      if (this.carrier) {
        // pursue whoever has the ball (react delay before reading it)
        if (this.carrierT === undefined) this.carrierT = this.liveT;
        if (this.liveT - this.carrierT > d.react || (d.job && d.job.type === 'rush')) { this.pursue(d, this.carrier, dt, 1); d.update(dt); continue; }
      }
      const j = d.job || { type: 'rush' };
      if (j.type === 'rush') this.rushAI(d, dt);
      else if (j.type === 'man') this.manAI(d, dt, qbMoved);
      else if (j.type === 'zone') this.zoneAI(d, dt, qbMoved);
      d.update(dt);
    }
    this.resolveSpacing();
    if (this.carrier && this.carrier !== 'user') this.checkAICarrier(dt);
    if (this.kicker && this.kicker.mode === 'kick' && this.kicker.t > 0.6) this.kicker.mode = 'run';
  }

  carrierPos(out) {
    if (this.carrier === 'user') return out.set(this.userPos().x, 0, this.userPos().z);
    if (this.carrier) return out.copy(this.carrier.pos);
    return out.set(this.userPos().x, 0, this.userPos().z);
  }

  olAI(a, dt, runBlock) {
    const up = this.userPos();
    if (this.play.screen && this.liveT > 1.3 && !this.passThrown) {
      // release downfield toward the screen side
      if (a.engaged) { a.engaged.engaged = null; a.engaged = null; }
      a.steer(a.homeX + 4 * this.mir, this.losZ - 5 * YD, 0.7, dt);
      a.mode = 'run'; return;
    }
    if (a.engaged) {
      const r = a.engaged;
      // stay between rusher and the ball carrier
      const cp = this.carrierPos(v1);
      const dx = cp.x - r.pos.x, dz = cp.z - r.pos.z, d = Math.hypot(dx, dz) || 1;
      const tx = r.pos.x + (dx / d) * 0.95, tz = r.pos.z + (dz / d) * 0.95;
      a.steer(tx, tz, 1, dt, false);
      a.face(r.pos.x, r.pos.z);
      a.mode = 'block';
      return;
    }
    if (runBlock) {
      const t = this.nearestFree(a, this.defense, 7, true);
      if (t) { this.approachBlock(a, t, dt); return; }
      a.steer(a.pos.x, a.pos.z - 3, 0.6, dt); a.mode = 'run'; return;
    }
    // pass set
    let t = a.blockTarget;
    if (t && (t.down || (t.engaged && t.engaged !== a))) t = null;
    if (!t && a.beaten <= 0) t = this.nearestFree(a, this.defense.filter((d) => d.job && d.job.type === 'rush'), 4.5, true);
    if (t && a.beaten <= 0) { this.approachBlock(a, t, dt, up); return; }
    // hold the pocket spot
    const setZ = this.losZ + 1.6 * YD;
    a.steer(a.homeX + (up.x - this.qbSpot.x) * 0.3, setZ, 0.6, dt);
    a.face(a.pos.x, a.pos.z - 5);
    a.mode = 'block';
  }

  approachBlock(a, t, dt, protect) {
    const cp = protect || this.carrierPos(v1);
    // intercept point a bit in front of the defender, on his path to the ball
    const dx = cp.x - t.pos.x, dz = cp.z - t.pos.z, d = Math.hypot(dx, dz) || 1;
    const tx = t.pos.x + (dx / d) * 0.9, tz = t.pos.z + (dz / d) * 0.9;
    a.steer(tx, tz, 1, dt, false);
    a.mode = 'block';
    a.face(t.pos.x, t.pos.z);
    if (a.pos.distanceTo(t.pos) < 1.1 && !t.engaged && a.beaten <= 0) this.engage(a, t);
  }

  engage(blocker, def) {
    blocker.engaged = def; def.engaged = blocker;
    def.shed = 0;
    if (!def.shedTime || !def.job || def.job.type !== 'rush') def.shedTime = rand(1.2, 2.6) * (85 / def.strength) * (this.ctx.diff.shed / 3.7);
    if (blocker.role !== 'OL') def.shedTime *= 0.6; // receivers and backs can't hold blocks as long
    blocker.blockTarget = def;
  }

  engagedRusher(d, dt) {
    const o = d.engaged;
    if (!o || o.down) { d.engaged = null; return; }
    d.shed += dt * (d.strength / Math.max(40, o.strength)) * rand(0.8, 1.2);
    const cp = this.carrierPos(v1);
    const dx = cp.x - d.pos.x, dz = cp.z - d.pos.z, dist = Math.hypot(dx, dz) || 1;
    const push = clamp(0.35 + (d.strength - o.strength) / 60, 0.1, 1.1);
    d.vel.x = (dx / dist) * push + (Math.random() - 0.5) * 0.6;
    d.vel.z = (dz / dist) * push;
    d.mode = 'block';
    d.face(cp.x, cp.z);
    // a ball carrier running right past a blocked defender lets him peel off and tackle
    if (this.carrier && dist < 1.7) d.shed += dt * (this.carrier === 'user' ? 1.2 : 3.5) * d.shedTime;
    if (d.shed >= d.shedTime) {
      // beat the block
      o.engaged = null; d.engaged = null; o.beaten = 1.2;
      d.vel.x += (dx / dist) * 2 + (Math.random() - 0.5) * 3; d.vel.z += (dz / dist) * 2;
      if (chance(0.15)) o.knockDown(-1, 1.5);
    }
  }

  backBlock(a, dt, runBlock) {
    if (a.engaged) { this.olAI(a, dt, runBlock); return; }
    let t = a.blockTarget;
    if (!t || t.down || (t.engaged && t.engaged !== a)) t = this.nearestFree(a, this.defense, runBlock ? 9 : 7, true);
    if (t) this.approachBlock(a, t, dt, runBlock ? null : this.userPos());
    else {
      const up = this.userPos();
      a.steer(up.x + (a.pos.x > up.x ? 1.5 : -1.5), up.z - 1.5, 0.7, dt);
      a.mode = 'run';
    }
  }

  nearestFree(a, list, maxD) {
    let best = null, bd = maxD;
    for (const d of list) {
      if (d.down || (d.engaged && d.engaged !== a)) continue;
      const dist = a.pos.distanceTo(d.pos);
      if (dist < bd) { bd = dist; best = d; }
    }
    return best;
  }

  routeAI(a, dt, qbMoved, ballAir) {
    // Ball in the air and I can get there: go get it
    if (ballAir && this.ballTarget && a.canReach) {
      // stay in bounds (toe-tap at the sideline)
      const lim = FIELD.halfWidth - 0.4;
      a.steer(clamp(this.ballTarget.x, -lim, lim), this.ballTarget.z, 1, dt, false);
      a.mode = this.ball.pos.distanceTo(a.pos) < 6 ? 'reach' : 'run';
      return;
    }
    // Run play: the RB runs his path to the mesh point / hole
    if (a.routeName === 'runpath') {
      if (this.handedOff) return; // he's the carrier
      if (this.liveT > (this.play.type === 'option' ? 1.6 : 1.4)) { a.blocker = true; a.routeName = 'block'; a.route = null; return; }
      const up = this.userPos();
      const meshT = 0.75;
      if (this.liveT < meshT) {
        // aim at a point just beside you
        a.steer(up.x + 0.7 * this.mir, up.z - 0.4, 1, dt, false);
      } else this.followRoute(a, dt, 1);
      a.mode = 'run';
      return;
    }
    if (!a.route) { a.stop(dt); return; }
    if (this.paFake && a.slot === 'RB' && this.liveT < 0.9) { a.steer(this.userPos().x + 0.8, this.userPos().z - 0.5, 0.8, dt); return; }
    this.followRoute(a, dt, a.role === 'TE' ? 0.92 : 1);
    // scramble drill: settled receivers slide with you to stay open
    if (qbMoved && a.settled) {
      const up = this.userPos();
      const tx = clamp(up.x + (a.pos.x - up.x) * 0.9, -FIELD.halfWidth + 2, FIELD.halfWidth - 2);
      a.steer(tx, a.pos.z - 0.5, 0.65, dt);
      a.face(up.x, up.z);
    }
  }

  followRoute(a, dt, frac) {
    const pts = a.route;
    if (!pts || !pts.length) return;
    if (a.routeIdx >= pts.length) {
      if (a.routeSettle) { a.stop(dt); a.settled = true; const up = this.userPos(); a.face(up.x, up.z); a.mode = 'run'; return; }
      // keep running in the last direction, but stay in bounds
      const p = pts[pts.length - 1], q = pts.length > 1 ? pts[pts.length - 2] : { x: a.pos.x, z: a.pos.z + 5 };
      let dx = p.x - q.x, dz = p.z - q.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      let tx = a.pos.x + dx * 6, tz = a.pos.z + dz * 6;
      if (Math.abs(tx) > FIELD.halfWidth - 2) { tx = Math.sign(tx) * (FIELD.halfWidth - 2); tz = a.pos.z - 5; }
      if (tz < -FIELD.backZ + 2) tz = -FIELD.backZ + 2;
      a.steer(tx, tz, frac, dt, false);
      a.mode = 'run';
      return;
    }
    const p = pts[a.routeIdx];
    a.steer(p.x, p.z, frac, dt, false);
    a.mode = 'run';
    const dist = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
    if (dist < 1.0) a.routeIdx++;
  }

  rushAI(d, dt) {
    const up = this.userPos();
    // contain lanes: ends stay outside a bit
    let tx = up.x, tz = up.z;
    if (d.slot === 'LE' || d.slot === 'RE') {
      const side = d.slot === 'LE' ? -1 : 1;
      if (this.liveT < 1.6) tx = up.x + side * 1.2 * this.mir;
    }
    d.steer(tx, tz, 1, dt, false);
    d.mode = d.pos.distanceTo(v1.set(up.x, 0, up.z)) < 3 ? 'reach' : 'run';
  }

  manAI(d, dt, qbMoved) {
    const t = d.job.target;
    if (!t || t.down) { this.zoneAI(d, dt, qbMoved, { x: d.pos.x, z: this.losZ - 8 * YD, deep: false, r: 8 }); return; }
    t.delayed(d.react, v1);
    // lead a little, stay on the inside, over the top on deep routes
    const depth = this.losZ - t.pos.z;
    const overTop = depth > 12 ? -1.2 : depth > 6 ? -0.6 : 0.3;
    const inSh = Math.sign(this.ballX - t.pos.x) * 0.5;
    const tx = v1.x + t.vel.x * 0.25 + inSh;
    const tz = v1.z + t.vel.z * 0.25 + overTop;
    d.steer(tx, tz, 1, dt, false);
    d.mode = 'run';
    if (d.speed() < 2.5) d.face(t.pos.x, t.pos.z);
    // spy the scrambling QB if he leaves the pocket and my man is far
    if (qbMoved && this.userPos().z < this.losZ + 1 && d.role === 'LB') this.pursue(d, 'user', dt, 0.9);
  }

  zoneAI(d, dt, qbMoved, zoneOverride) {
    const z = zoneOverride || d.job;
    const up = this.userPos();
    if (this.paFake && this.liveT < 0.8 && d.role === 'LB') { d.steer(d.pos.x, this.losZ - 2, 0.8, dt); d.mode = 'run'; return; }
    // find the most dangerous receiver in my area
    let threat = null, best = -1e9;
    for (const r of this.offense) {
      if (r.role === 'OL' || r.blocker || r.down || !r.route) continue;
      const dist = Math.hypot(r.pos.x - z.x, r.pos.z - z.z);
      if (dist > z.r) continue;
      const score = (z.deep ? (this.losZ - r.pos.z) * 0.6 : 0) - dist;
      if (score > best) { best = score; threat = r; }
    }
    let tx = z.x, tz = z.z;
    if (threat) {
      threat.delayed(d.react, v1);
      if (z.deep) { tx = v1.x * 0.7 + z.x * 0.3; tz = Math.min(v1.z - 2.5, z.z + 3); }
      else {
        // sit between receiver and QB
        tx = v1.x * 0.75 + up.x * 0.25; tz = v1.z * 0.8 + up.z * 0.2;
      }
    }
    if (qbMoved && !z.deep && up.z < this.losZ + 2) { this.pursue(d, 'user', dt, 0.95); return; }
    d.steer(tx, tz, threat ? 1 : 0.8, dt);
    d.face(up.x, up.z);
    d.mode = 'run';
  }

  pursue(d, target, dt, frac) {
    const isUser = target === 'user';
    const tp = isUser ? v1.set(this.userPos().x, 0, this.userPos().z) : v1.copy(target.pos);
    const tv = isUser ? this.user.vel : target.vel;
    const dist = d.pos.distanceTo(tp);
    // The difficulty slowdown only applies when chasing you; AI ball carriers face full-speed pursuit.
    const slow = d.side === 1 ? this.ctx.diff.defSpeed : 1;
    const f = isUser ? frac : frac / slow;
    const sp = Math.max(3, d.maxSpeed * f);
    // Intercept course: smallest t with |target + v t - me| = sp t
    const rx = tp.x - d.pos.x, rz = tp.z - d.pos.z;
    const a = tv.x * tv.x + tv.z * tv.z - sp * sp, b = 2 * (rx * tv.x + rz * tv.z), c = rx * rx + rz * rz;
    let t = dist / sp;
    if (Math.abs(a) > 1e-3) {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const s = Math.sqrt(disc), t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a);
        const best = Math.min(t1 > 0 ? t1 : Infinity, t2 > 0 ? t2 : Infinity);
        if (best < Infinity) t = best;
      }
    }
    t = clamp(t, 0, isUser ? 1.4 : 2.5);
    d.steer(tp.x + tv.x * t, tp.z + tv.z * t, f, dt, false);
    d.mode = dist < 3.5 ? 'reach' : 'run';
  }

  coverAI(d, dt) {
    if (d === this.kicker && this.liveT < 0.8) { d.stop(dt); return; }
    const up = this.userPos();
    if (this.kind === 'puntReturn' && d.job && d.job.release > this.liveT) { d.stop(dt); d.mode = 'block'; return; }
    const ballDown = this.user.hasBall;
    const distToUser = Math.hypot(up.x - d.pos.x, up.z - d.pos.z);
    if (ballDown || distToUser < 14) this.pursue(d, 'user', dt, 1);
    else {
      // run your lane toward the landing spot
      const lane = d.job ? d.job.lane : d.pos.x;
      const tx = lane * 0.6 + this.kickLand.x * 0.4;
      d.steer(tx, this.kickLand.z, 1, dt, false);
      d.mode = 'run';
    }
  }

  returnBlocker(a, dt) {
    if (a.engaged) {
      const r = a.engaged;
      const up = this.userPos();
      const dx = up.x - r.pos.x, dz = up.z - r.pos.z, d = Math.hypot(dx, dz) || 1;
      a.steer(r.pos.x + (dx / d) * 0.95, r.pos.z + (dz / d) * 0.95, 1, dt, false);
      a.mode = 'block'; a.face(r.pos.x, r.pos.z);
      return;
    }
    const t = this.nearestFree(a, this.defense.filter((d) => d !== this.kicker || this.liveT > 2), 18, true);
    if (t && (this.liveT > 1.8 || a.pos.distanceTo(t.pos) < 6)) { this.approachBlock(a, t, dt, this.userPos()); return; }
    // set up the wall in front of the returner
    const up = this.userPos();
    a.steer(a.pos.x * 0.8 + up.x * 0.2, Math.min(a.pos.z + 3, up.z - 12), 0.75, dt);
    a.face(a.pos.x, a.pos.z - 10);
    a.mode = 'run';
  }

  // AI ball carrier: run to daylight. dir = -1 runs toward -Z (your team), +1 toward +Z.
  runCarrier(a, dt, dir) {
    a.mode = 'carry';
    if (a.route && a.routeName === 'runpath' && a.routeIdx < a.route.length && this.liveT < 2.6) {
      this.followRoute(a, dt, 1);
      a.mode = 'carry';
      return;
    }
    let fx = 0, fz = dir;
    const foes = a.side === 0 ? this.defense : [...this.offense];
    for (const f of foes) {
      if (f.down || f.engaged) continue;
      const dx = a.pos.x - f.pos.x, dz = a.pos.z - f.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 64) continue;
      const ahead = (dz * -dir) > 0 ? 1.6 : 0.6; // defenders in front matter more
      const w = ahead * 2.5 / (d2 + 0.5);
      fx += dx * w; fz += dz * w * 0.4;
    }
    if (a.side === 1) {
      // INT return: also avoid the user
      const up = this.userPos();
      const dx = a.pos.x - up.x, dz = a.pos.z - up.z, d2 = dx * dx + dz * dz;
      if (d2 < 64) { fx += dx * 3 / (d2 + 0.5); }
    }
    // stay inbounds
    if (a.pos.x > FIELD.halfWidth - 4) fx -= (a.pos.x - (FIELD.halfWidth - 4)) * 0.6;
    if (a.pos.x < -FIELD.halfWidth + 4) fx += (-FIELD.halfWidth + 4 - a.pos.x) * 0.6;
    const len = Math.hypot(fx, fz) || 1;
    a.steer(a.pos.x + (fx / len) * 5, a.pos.z + (fz / len) * 5, 1, dt, false);
  }

  checkAICarrier() {
    const c = this.carrier;
    if (!c || c === 'user' || c.down) return;
    // scoring / out of bounds
    if (c.side === 0 && c.pos.z <= -FIELD.goalZ) return this.endPlay('td', c);
    if (c.side === 1 && c.pos.z >= FIELD.goalZ) return this.endPlay('pick6', c);
    if (Math.abs(c.pos.x) > FIELD.halfWidth) return this.endPlay('oob', c);
    const tacklers = c.side === 0 ? this.defense : this.offense;
    for (const d of tacklers) {
      if (d.down || d.engaged || d.cooldown > 0) continue;
      const dist = d.pos.distanceTo(c.pos);
      if (dist > 0.95) continue;
      d.cooldown = 1.5;
      const p = clamp(0.8 * (d.tackle / 80) * (c.side === 0 ? this.ctx.diff.tackleMul : 0.95) * (90 / (c.agility + 10)) + (c.stumble > 0 ? 0.25 : 0), 0.25, 0.95);
      if (chance(p)) {
        d.dive = 0.5;
        c.knockDown(Math.sign(c.pos.z - d.pos.z) * (c.side === 0 ? -1 : 1) || 1, 9);
        this.emit('hit', { big: d.speed() > 6 });
        return this.endPlay('tackle', c);
      }
      d.dive = 0.5;
      if (chance(0.45)) d.knockDown(1, 1.4); else d.stumble = 0.6; // whiffed: on the ground, or just off balance
      c.stumble = 0.35;
      this.emit('brokenTackle', { by: c });
    }
    // the user can make the tackle on an INT return
    if (c.side === 1) {
      const up = this.userPos();
      const dist = Math.hypot(up.x - c.pos.x, up.z - c.pos.z);
      if (dist < 1.15 && (this.user.speedNow() > 1.5 || this.user.gripping())) {
        c.knockDown(1, 9);
        this.emit('hit', { big: true, user: true });
        this.endPlay('tackle', c);
      }
    }
  }

  resolveSpacing() {
    // keep bodies from overlapping (cheap pairwise for 22 players), and out of your body
    const A = this.athletes;
    const up = this.userPos();
    for (const a of A) {
      if (a.down || a === this.wrapper) continue;
      const dx = a.pos.x - up.x, dz = a.pos.z - up.z, d2 = dx * dx + dz * dz;
      if (d2 < 0.36 && d2 > 1e-6) { const d = Math.sqrt(d2); a.pos.x = up.x + (dx / d) * 0.6; a.pos.z = up.z + (dz / d) * 0.6; }
    }
    for (let i = 0; i < A.length; i++) {
      const a = A[i]; if (a.down) continue;
      for (let j = i + 1; j < A.length; j++) {
        const b = A[j]; if (b.down) continue;
        if (a.engaged === b) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 0.49 && d2 > 1e-6) {
          const d = Math.sqrt(d2), push = (0.7 - d) * 0.5;
          a.pos.x -= (dx / d) * push; a.pos.z -= (dz / d) * push;
          b.pos.x += (dx / d) * push; b.pos.z += (dz / d) * push;
        }
      }
    }
  }

  // ---------- user interactions ----------
  checkUser(dt) {
    const user = this.user;
    const up = this.userPos();
    const isReturn = this.kind !== 'scrimmage';

    // Handoffs on run plays
    if (!isReturn && user.hasBall && !this.handedOff && !this.passThrown && (this.play.type === 'run' || this.play.type === 'option')) {
      const rb = this.offense.find((a) => a.routeName === 'runpath');
      if (rb && !rb.down) {
        user.ballHandPos(v1);
        const dHand = Math.hypot(rb.pos.x - v1.x, rb.pos.z - v1.z);
        const dBody = Math.hypot(rb.pos.x - up.x, rb.pos.z - up.z);
        const wantsGive = user.consumeHandoff();
        const auto = this.play.type === 'run' && Math.hypot(up.x - this.qbSpot.x, up.z - this.qbSpot.z) < 2.5;
        const give = (auto && dBody < 1.3) || (wantsGive && (dHand < 1.6 || dBody < 1.8)) || (this.play.type === 'option' && user.ballExtended() && dHand < 1.0);
        if (give && this.liveT > 0.3) {
          user.takeBall();
          this.handedOff = true;
          this.carrier = rb; this.carrierT = this.liveT; rb.hasBall = true;
          this.ball.carry(rb);
          this.carrierStartZ = rb.pos.z;
          this.emit('handoff');
        }
      }
    }

    // Throws
    if (user.hasBall || this.kind === 'scrimmage') {
      const th = user.consumeThrow();
      if (th && !isReturn) {
        if (this.crossedLOS && th.vel.z < 0) {
          // can't throw forward past the line: keep the ball
          user.giveBall();
          this.emit('toast', { text: 'PAST THE LINE: RUN IT!' });
        } else if (!this.passThrown) {
          this.throwBall(th);
        }
      } else if (th && isReturn) {
        user.giveBall();
      }
    }

    // Kick/punt return: catch the ball
    if (isReturn && !user.hasBall && (this.ball.state === 'air' || this.ball.state === 'ground') && !this.returnCaught) {
      const caught = user.tryCatch(this.ball);
      const onGround = this.ball.state === 'ground';
      const near = Math.hypot(this.ball.pos.x - up.x, this.ball.pos.z - up.z);
      if (caught || (onGround && near < 2.5)) {
        this.returnCaught = true;
        this.carrier = 'user'; this.carrierT = this.liveT;
        user.giveBall(); this.ball.hold();
        this.catchZ = up.z;
        this.emit('returnCatch', { fair: user.fairCatch });
        if (this.kind === 'puntReturn' && user.fairCatch && !onGround) return this.endPlay('fair', null);
      } else if (onGround && this.ball.groundT === undefined) this.ball.groundT = this.liveT;
      if (onGround && this.ball.groundT !== undefined && this.liveT - this.ball.groundT > 2.2 && !this.returnCaught) {
        // nobody picked it up
        if (this.ball.pos.z > FIELD.goalZ) return this.endPlay('touchback', null);
        return this.endPlay('downed', null);
      }
    }
    if (isReturn && this.returnCaught && user.hasBall) {
      // touchback by staying in the end zone or taking a knee there
      if (up.z > FIELD.goalZ) {
        this.ezT = (this.ezT || 0) + dt;
        if (user.kneeling() || this.ezT > 3.5) return this.endPlay('touchback', null);
      } else this.ezT = -99;
    }

    // User ball carrier: touchdown / out of bounds
    if (user.hasBall) {
      if (up.z <= -FIELD.goalZ && (this.crossedLOS || isReturn)) return this.endPlay('td', 'user');
      if (Math.abs(up.x) > FIELD.halfWidth + 0.2) return this.endPlay('oob', 'user');
      if (up.z > FIELD.backZ + 0.3 && !isReturn) return this.endPlay('safety', 'user');
    }

    // Defenders reaching you
    if (user.hasBall && !user.isDown()) {
      for (const d of this.defense) {
        if (d.down || d.engaged || d.cooldown > 0) continue;
        if (this.kind === 'puntReturn' && user.fairCatch) continue;
        const dx = d.pos.x - up.x, dz = d.pos.z - up.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.05) continue;
        this.userContact(d, dx / (dist || 1), dz / (dist || 1));
        if (this.phase !== 'live') return;
      }
    }
    // wrap-up outcome
    const w = user.consumeWrapResult();
    if (w === 'free') {
      const d = this.wrapper; if (d) { d.knockDown(1, 2.0); d.cooldown = 2.5; }
      this.wrapper = null;
      this.emit('brokeSack', { sack: !this.crossedLOS && !isReturn && up.z > this.losZ });
    } else if (w === 'down') {
      const behind = !isReturn && !this.crossedLOS && up.z > this.losZ;
      this.wrapper = null;
      return this.endPlay(behind ? 'sack' : 'tackle', 'user');
    }
    // carry a slowed wrap: other defenders piling on make it harder
    if (user.isWrapped()) {
      for (const d of this.defense) {
        if (d === this.wrapper || d.down || d.engaged || d.cooldown > 0) continue;
        if (Math.hypot(d.pos.x - up.x, d.pos.z - up.z) < 1.1) { d.cooldown = 3; user.addWrapLoad(0.5); this.emit('hit', { big: false }); }
      }
    }
    // stats
    if (this.carrier === 'user' && !isReturn) this.maxRunYards = Math.max(this.maxRunYards || 0, yardOfZ(up.z) - this.losYard);
  }

  // A defender meets you: your move vs his tackle.
  userContact(d, nx, nz) {
    const user = this.user;
    const st = this.ctx.profile.stats;
    const diffMul = this.ctx.diff.tackleMul;
    d.cooldown = 1.6;
    const inFront = (nx * user.fwd.x + nz * user.fwd.z) > 0.25;
    const ag = st.agility / 100, str = st.strength / 100;
    // Spin: arm tackles slide off
    if (user.moveActive('spin') && chance(0.45 + ag * 0.45 - (diffMul - 1) * 0.5)) {
      d.dive = 0.5; d.knockDown(1, 1.8);
      return this.emit('evade', { move: 'spin' });
    }
    // Juke: he bites on the fake
    if (user.moveActive('juke') && chance(0.4 + ag * 0.5 - (diffMul - 1) * 0.5)) {
      d.dive = 0.6; d.vel.multiplyScalar(1.4); d.knockDown(1, 1.4);
      return this.emit('evade', { move: 'juke' });
    }
    // Hurdle: he went low, you went high
    if (user.airborne() && chance(0.55 + ag * 0.3)) {
      d.dive = 0.6; d.knockDown(1, 1.6);
      return this.emit('evade', { move: 'hurdle' });
    }
    // Stiff arm
    const sa = user.stiffArmAt();
    if (sa && Math.hypot(sa.x - d.pos.x, sa.z - d.pos.z) < 1.4 && chance(0.4 + str * 0.45 - (d.strength - 75) / 200)) {
      d.vel.x += nx * 3; d.vel.z += nz * 3; d.knockDown(1, 2.0);
      return this.emit('evade', { move: 'stiff' });
    }
    // Truck: lower your shoulder into him
    if (user.moveActive('truck') && inFront) {
      const win = chance(0.25 + str * 0.6 + user.speedNow() * 0.02 - (d.strength - 70) / 160 - (diffMul - 1) * 0.5);
      if (win) {
        d.vel.x = nx * 4; d.vel.z = nz * 4; d.knockDown(-1, 2.5);
        user.stumble(0.35);
        return this.emit('evade', { move: 'truck' });
      }
    }
    // Otherwise he wraps you up: break-the-sack minigame
    const behind = (nx * user.fwd.x + nz * user.fwd.z) < -0.4; // blindside
    const need = clamp(1.0 + (d.tackle - 70) / 60 + (diffMul - 1) * 1.2 - str * 0.6 + (behind ? 0.5 : 0), 0.4, 2.2);
    const window = clamp(0.9 + str * 0.6 - (behind ? 0.3 : 0), 0.6, 1.6);
    this.wrapper = d;
    d.vel.set(0, 0, 0);
    user.beginWrap(need, window, nx, nz);
    this.emit('hit', { big: d.speed() > 5, wrap: true });
  }

  // ---------- passing ----------
  throwBall(th) {
    const user = this.user;
    const st = this.ctx.profile.stats;
    const level = this.ctx.settings.aimAssist;
    const assist = { off: 0, low: 0.6, medium: 0.85, high: 0.95 }[level] || 0;
    const cone = { off: 0, low: 0.2, medium: 0.32, high: 0.45 }[level] || 0;
    const gaze = { off: 0, low: 0.3, medium: 0.5, high: 0.65 }[level] || 0;
    const maxSpeed = 17 + 10 * (st.power - 50) / 49;
    let vel = th.vel.clone();
    if (!th.preScaled) {
      const k = 2.0 + 0.6 * (st.power - 50) / 49;
      vel.multiplyScalar(k);
    }
    if (vel.length() > maxSpeed) vel.setLength(maxSpeed);
    if (vel.length() < 4) { user.giveBall(); return; } // too soft: treat as a pump fake
    if (th.addVel) vel.add(th.addVel); // the ball carries your running speed
    const pos = th.pos;
    // VR: swing arcs pull throws off line; you look at your target, so lean toward your gaze
    if (th.gazeYaw !== undefined && gaze > 0) {
      const hy = Math.atan2(vel.x, vel.z);
      const dy = Math.atan2(Math.sin(th.gazeYaw - hy), Math.cos(th.gazeYaw - hy));
      if (Math.abs(dy) < 0.6) vel.applyAxisAngle(v1.set(0, 1, 0), dy * gaze);
    }
    // aim assist toward the best receiver in the cone
    let best = null, bestS = Infinity;
    const hdir = Math.atan2(vel.x, vel.z);
    const speed = vel.length();
    // where the raw throw would come down (catch height): your arm strength says how deep you meant it
    const vh = Math.hypot(vel.x, vel.z), vy = vel.y;
    const tDown = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAVITY * (pos.y - 1.45)))) / GRAVITY;
    const dLand = vh * tDown;
    for (const r of this.offense) {
      if (r.role === 'OL' || r.down || r.blocker || r === this.carrier) continue;
      const dist = Math.hypot(r.pos.x - pos.x, r.pos.z - pos.z);
      const tEst = dist / (speed * 0.85);
      const px = clamp(r.pos.x + r.vel.x * tEst, -FIELD.halfWidth + 1.5, FIELD.halfWidth - 1.5), pz = r.pos.z + r.vel.z * tEst;
      const a = Math.abs(((Math.atan2(px - pos.x, pz - pos.z) - hdir + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (a >= cone) continue;
      const dAim = Math.hypot(px - pos.x, pz - pos.z);
      const s = a / cone + 0.7 * Math.abs(dAim - dLand) / Math.max(8, dLand);
      if (s < bestS) { bestS = s; best = r; }
    }
    if (best && assist > 0) {
      const ideal = this.solveThrow(pos, best, speed, maxSpeed, vel);
      if (ideal) vel.lerp(ideal, assist);
    }
    // accuracy + pressure error
    const err = ((100 - st.accuracy) / 100) * 0.06 + (th.duress ? 0.07 : 0) + (speed > maxSpeed * 0.97 ? 0.02 : 0);
    const yawE = (Math.random() - 0.5) * 2 * err, pitE = (Math.random() - 0.5) * 2 * err * 0.6;
    vel.applyAxisAngle(v1.set(0, 1, 0), yawE);
    const hz = Math.hypot(vel.x, vel.z);
    const pitch = Math.atan2(vel.y, hz) + pitE;
    const sp = vel.length(), yawA = Math.atan2(vel.x, vel.z);
    vel.set(Math.sin(yawA) * Math.cos(pitch) * sp, Math.sin(pitch) * sp, Math.cos(yawA) * Math.cos(pitch) * sp);

    this.ball.launch(pos, vel, 'user', th.duress ? 0.5 : 0.06);
    this.passThrown = true;
    this.throwT = this.liveT;
    this.throwZ = pos.z;
    this.forward = vel.z < 0 || pos.z > this.losZ;
    this.stats.att++;
    this.intended = best;
    this.computeBallTargets();
    this.emit('throw', { speed: sp });
  }

  // Velocity that lands on receiver r's predicted catch point at about `speed`.
  solveThrow(pos, r, speed, maxSpeed, raw) {
    let t = Math.hypot(r.pos.x - pos.x, r.pos.z - pos.z) / speed;
    let aim = null;
    const rawPitch = Math.atan2(raw.y, Math.hypot(raw.x, raw.z));
    for (let it = 0; it < 4; it++) {
      // receivers turn upfield at the sideline, so never lead them out of bounds
      const px = clamp(r.pos.x + r.vel.x * t, -FIELD.halfWidth + 1.5, FIELD.halfWidth - 1.5), pz = r.pos.z + r.vel.z * t;
      const dx = px - pos.x, dz = pz - pos.z, D = Math.hypot(dx, dz);
      const h = 1.45 - pos.y;
      let s = speed;
      let low = launchAngle(s, D, h, GRAVITY, true), high = launchAngle(s, D, h, GRAVITY, false);
      while (low === null && s < maxSpeed) { s += 1; low = launchAngle(s, D, h, GRAVITY, true); high = launchAngle(s, D, h, GRAVITY, false); }
      if (low === null) return null;
      const ang = (high !== null && Math.abs(rawPitch - high) < Math.abs(rawPitch - low) && high < 1.1) ? high : low;
      t = D / (s * Math.cos(ang));
      aim = new THREE.Vector3((dx / D) * Math.cos(ang) * s, Math.sin(ang) * s, (dz / D) * Math.cos(ang) * s);
    }
    return aim;
  }

  computeBallTargets() {
    const pred = this.ball.predictAt(1.4);
    this.ballTarget = pred;
    if (!pred) return;
    for (const a of this.athletes) {
      a.canReach = false; a.triedCatch = false;
      if (a.role === 'OL' || a.down || a.engaged) continue;
      if (a.side === 1 && a.job && a.job.type === 'rush' && a.pos.distanceTo(v1.set(pred.x, 0, pred.z)) > 6) continue;
      const d = Math.hypot(pred.x - a.pos.x, pred.z - a.pos.z);
      const react = a.side === 1 ? a.react + 0.15 : 0.05;
      a.canReach = d / a.maxSpeed < pred.t - react + 0.35 && d < 22;
    }
  }

  updateBall(dt) {
    const ball = this.ball;
    if (ball.state === 'air') {
      ball.update(dt);
      if (this.kind !== 'scrimmage') return;
      // catches / interceptions / deflections
      if (ball.airTime < 0.12) return;
      const cand = [];
      for (const a of this.athletes) {
        if (a.down || a.triedCatch || a.role === 'OL' || a === this.lastTipper) continue;
        const dh = Math.hypot(ball.pos.x - a.pos.x, ball.pos.z - a.pos.z);
        if (dh > 1.15) continue;
        const reachTop = 2.25 * a.scale + (a.side === 0 ? 0.55 : 0.45);
        if (ball.pos.y < 0.25 || ball.pos.y > reachTop) continue;
        cand.push({ a, dh });
      }
      cand.sort((p, q) => p.dh - q.dh);
      for (const { a, dh } of cand) {
        a.triedCatch = true;
        const sp = ball.vel.length();
        const high = ball.pos.y > 2.2 * a.scale;
        if (a.side === 0) {
          let contest = 1;
          for (const d of this.defense) if (!d.down && d.pos.distanceTo(a.pos) < 1.3) contest = Math.min(contest, 0.55);
          const p = clamp((a.hands / 100) * this.ctx.diff.catchMul * (1.05 - dh * 0.25) * (sp > 25 ? 0.85 : 1) * (high ? 0.85 : 1) * contest + 0.08, 0.05, 0.98);
          if (chance(p)) return this.completeCatch(a, high);
          if (contest < 1 && chance(0.35)) return this.tip(a);
          this.emit('drop', { by: a });
        } else {
          const p = clamp((a.hands / 100) * 0.4 * this.ctx.diff.intMul * (1 - dh * 0.4) * (a === this.closestDef() ? 1 : 0.8), 0.02, 0.7);
          if (chance(p)) return this.intercept(a);
          if (chance(0.45)) return this.tip(a);
        }
      }
    } else if (ball.state === 'ground' || ball.state === 'held' || ball.state === 'carried') {
      ball.update(dt);
    }
  }

  closestDef() {
    let best = null, bd = 1e9;
    for (const d of this.defense) { const dist = d.pos.distanceTo(this.ball.pos); if (dist < bd) { bd = dist; best = d; } }
    return best;
  }

  tip(a) {
    const b = this.ball;
    b.vel.x = b.vel.x * 0.25 + (Math.random() - 0.5) * 3;
    b.vel.z = b.vel.z * 0.25 + (Math.random() - 0.5) * 3;
    b.vel.y = Math.abs(b.vel.y) * 0.3 + rand(2, 4.5);
    this.lastTipper = a;
    for (const x of this.athletes) x.triedCatch = false;
    this.computeBallTargets();
    this.emit('tip', { by: a });
  }

  completeCatch(a, high) {
    this.ball.carry(a);
    a.hasBall = true;
    this.carrier = a; this.carrierT = this.liveT;
    this.lastCatcher = a;
    this.catchZ = a.pos.z;
    a.mode = 'carry';
    if (high) a.pos.y = 0;
    this.stats.comp++;
    this.emit('catch', { by: a, air: yardOfZ(a.pos.z) - this.losYard });
  }

  intercept(d) {
    this.ball.carry(d);
    d.hasBall = true;
    this.carrier = d; this.carrierT = this.liveT;
    this.stats.ints++;
    d.mode = 'carry';
    this.emit('int', { by: d });
  }

  // Ball landed (wired by the match through ball.onGround)
  ballGrounded() {
    if (this.phase !== 'live') return;
    if (this.kind !== 'scrimmage') return;
    if (this.passThrown && !this.carrier) this.endPlay('incomplete', null);
  }

  // ---------- end of play ----------
  endPlay(type, who) {
    if (this.phase === 'dead') return;
    this.phase = 'dead';
    this.deadTimer = 0;
    const user = this.user;
    const up = this.userPos();
    let endZ;
    if (who === 'user') endZ = up.z;
    else if (who && who.pos) endZ = who.pos.z;
    else endZ = this.losZ;
    let endYard = yardOfZ(endZ);
    const r = { type, kind: this.kind, endYard, gained: 0, stats: this.stats, text: '', big: false, clockStops: false, carrier: who };
    const isReturn = this.kind !== 'scrimmage';

    if (isReturn) {
      if (type === 'touchback') r.endYard = this.kind === 'kickReturn' ? 30 : 20;
      else if (type === 'fair') r.endYard = yardOfZ(this.catchZ !== undefined ? this.catchZ : up.z);
      else if (type === 'downed') r.endYard = clamp(yardOfZ(this.ball.pos.z), 1, 99);
      else if (type === 'td') r.endYard = 100;
      else r.endYard = clamp(endYard, 0.5, 99.5);
      if (type === 'tackle' && endYard < 0) r.endYard = this.kind === 'kickReturn' ? 30 : 20; // tackled in the end zone
      r.returnYds = this.catchZ !== undefined ? Math.round(yardOfZ(up.z) - yardOfZ(this.catchZ)) : 0;
      r.clockStops = true;
      r.text = type === 'td' ? 'TOUCHDOWN!' : type === 'touchback' ? 'TOUCHBACK' : type === 'fair' ? 'FAIR CATCH' : `${Math.max(0, r.returnYds)} YARD RETURN`;
      r.big = type === 'td' || r.returnYds > 35;
    } else {
      switch (type) {
        case 'incomplete':
          r.endYard = this.losYard; r.clockStops = true; r.text = 'INCOMPLETE'; break;
        case 'int':
        case 'pick6':
          r.text = type === 'pick6' ? 'PICK SIX' : 'INTERCEPTED';
          r.endYard = type === 'pick6' ? 0 : clamp(endYard, 0.5, 99.5);
          r.clockStops = true; break;
        case 'td':
          r.endYard = 100; r.text = 'TOUCHDOWN!'; r.big = true; r.clockStops = true; break;
        case 'safety':
          r.endYard = 0; r.text = 'SAFETY'; r.clockStops = true; break;
        case 'sack':
          r.text = 'SACKED'; this.stats.sacks++; break;
        case 'oob':
          r.clockStops = true; r.text = 'OUT OF BOUNDS'; break;
        default:
          r.text = 'TACKLED';
      }
      // a defender carrying the ball when the whistle blows = interception
      if (who && who.side === 1 && type !== 'pick6') { r.type = 'int'; r.text = 'INTERCEPTED'; r.endYard = clamp(endYard, 0.5, 99.5); r.clockStops = true; }
      // brought down in your own end zone = safety
      if ((r.type === 'sack' || r.type === 'tackle' || r.type === 'oob') && who === 'user' && endYard <= 0) { r.type = 'safety'; r.endYard = 0; r.text = 'SAFETY'; r.clockStops = true; }
      if (r.type === 'tackle' || r.type === 'oob' || r.type === 'sack' || r.type === 'td') {
        r.gained = r.endYard - this.losYard;
        if (this.passThrown && this.lastCatcher && this.carrier === this.lastCatcher) {
          this.stats.passYds += r.gained;
          if (r.type === 'td') this.stats.passTD++;
          r.text = r.type === 'td' ? 'TOUCHDOWN!' : `${Math.round(r.gained)} YD CATCH`;
        } else if (this.carrier === 'user' || (!this.passThrown && !this.handedOff)) {
          this.stats.rushYds += r.gained;
          if (r.type === 'td') this.stats.rushTD++;
          if (r.type === 'tackle') r.text = r.gained >= 0 ? `${Math.round(r.gained)} YD RUN` : `LOSS OF ${Math.round(-r.gained)}`;
        } else if (this.handedOff && r.type === 'tackle') r.text = `${Math.round(r.gained)} YD RUN`;
        if (r.type === 'sack') r.text = `SACKED (${Math.round(r.gained)})`;
        if (r.gained >= 20) r.big = true;
      }
    }
    if (r.type === 'safety' || r.type === 'pick6') r.big = true;
    this.result = r;
    // celebrations
    for (const a of this.athletes) {
      a.vel.multiplyScalar(0.6);
      if (r.type === 'td' && a.side === 0 && chance(0.7)) a.celebrate = 0.01;
      if ((r.type === 'int' || r.type === 'pick6' || r.type === 'sack' || r.type === 'safety') && a.side === 1 && chance(0.6)) a.celebrate = 0.01;
    }
    if (user.hasBall && r.type !== 'td') { /* keep holding it, the match takes it */ }
    this.emit('dead', { result: r });
  }
}

