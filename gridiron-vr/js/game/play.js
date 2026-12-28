// One live play from scrimmage or a kick/punt return (you as returner). From scrimmage you
// play quarterback, or (Road to Glory) a running back, receiver or defender while a
// computer quarterback runs the offense. Owns the AI athletes for the down, runs their AI,
// resolves catches and tackles, and reports a result to the Match.
import * as THREE from 'three';
import { Athlete, roleRatings, randomName } from '../actors/athlete.js';

// card position -> the spot that player takes on the field (slot, role)
const CARD_POS = {
  QB: (s) => s === 'QB', RB: (s) => s === 'RB', FB: (s) => s === 'FB' || s === 'RB',
  WR: (s, r) => r === 'WR', TE: (s, r) => r === 'TE', G: (s) => s === 'LG' || s === 'RG',
  CB: (s) => s === 'CB1', S: (s) => s === 'FS', LB: (s) => s === 'MLB', DE: (s) => s === 'LE' || s === 'RE',
};
import { GRAVITY } from '../actors/ball.js';
import { THROW_RELEASE } from '../actors/anim.js';
import { FORMATIONS, OL_SLOTS, ROUTES, teamBrand, uniformColors, PASTE_MODEL_LOOK, modelLook, cpuGear } from './data.js';
import { YD, FIELD, zOfYard, yardOfZ, clamp, rand, chance, launchAngle, shade } from '../core/util.js';
const END_ROOM = 1.6;
const tmpV = new THREE.Vector3();

// distance from point p to the segment (ax,ay,az)-(bx,by,bz)
function segDist(p, ax, ay, az, bx, by, bz) {
  const sx = bx - ax, sy = by - ay, sz = bz - az, L = sx * sx + sy * sy + sz * sz;
  let t = L > 1e-9 ? ((p.x - ax) * sx + (p.y - ay) * sy + (p.z - az) * sz) / L : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(p.x - (ax + sx * t), p.y - (ay + sy * t), p.z - (az + sz * t));
} // metres inside the end line where routes and throws stop

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

const ZONES = {
  deepHalfL: [-12, 18, true], deepHalfR: [12, 18, true],
  deepThirdL: [-17, 17, true], deepMid: [0, 18, true], deepThirdR: [17, 17, true],
  quarterLL: [-18, 15, true], quarterL: [-6, 17, true], quarterR: [6, 17, true], quarterRR: [18, 15, true],
  flatL: [-15, 4, false], flatR: [15, 4, false],
  hookL: [-6, 7, false], hookM: [0, 8, false], hookR: [6, 7, false],
  curlFlatL: [-12, 7, false], curlFlatR: [12, 7, false],
};
// How far to each side (metres) a deep defender owns: anyone vertical in that band is his.
const DEEP_W = { deepHalfL: 13, deepHalfR: 13, deepThirdL: 10, deepMid: 9, deepThirdR: 10, quarterLL: 8, quarterL: 7, quarterR: 7, quarterRR: 8 };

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
    this.qbThrow = null;        // computer QB's windup / follow-through: { r, pressured, t, dur, released }
    this.crossedLOS = false;
    this.handedOff = false;
    this.deadTimer = 0;
    this.stats = { att: 0, comp: 0, passYds: 0, passTD: 0, ints: 0, rushYds: 0, rushTD: 0, sacks: 0 };
    this.events = [];           // messages for the match (toasts / audio cues)
    this.lastCatcher = null;
    // your position this down: QB (default), RB, WR or DEF (Road to Glory)
    this.role = this.kind === 'scrimmage' ? (ctx.userRole || 'QB') : 'QB';
    this.userQB = this.role === 'QB';
    this.userDef = this.role === 'DEF';
    this.ustats = { rec: 0, recYds: 0, recTD: 0, car: 0, rushYds: 0, rushTD: 0, tkl: 0, sacks: 0, ints: 0, pbu: 0, ff: 0, fr: 0, targets: 0 };
    this.userTackleCD = 0;
    this.hold = null; // you've wrapped someone up (startHold)
    this.uw = null;   // the ball on its way past you (userReach)
    // what you did this snap, for the play grade (grade.js) and the other team's scouting (scout.js)
    this.g = { missed: 0, wrapShook: false, evades: 0, shed: false, crossed: false, early: false, pressure: false, thrown: false, sepAtThrow: null, manSep: null, bd: 99, arrSep: null, userNearest: false, carrierMin: 99, startZ: null };
    // difficulty always favours your side: when you're on defense, the opponent is the offense
    const D = ctx.diff;
    this.foeSide = this.userDef ? 0 : 1;
    this.dmul = this.userDef
      ? { catch: 2 - D.catchMul, int: clamp(1.7 - D.intMul, 0.4, 1.4), tackle: 2 - D.tackleMul }
      : { catch: D.catchMul, int: D.intMul, tackle: D.tackleMul };
    this.shedBase = this.userDef ? 7.4 - D.shed : D.shed; // on defense your rushers get the difficulty's help
    if (this.kind === 'scrimmage') this.setupScrimmage();
    else this.setupReturn();
  }

  // ---------- helpers ----------
  emit(type, data = {}) {
    // close calls the replay booth may want to see again
    if (type === 'drop') this.closeDrop = data.user ? 'you' : 'them';
    else if (type === 'pbu') this.closePbu = true;
    const g = this.g;
    if (g) {
      if (type === 'brokenTackle' && data.onUser) { g.missed++; if (data.shook) g.wrapShook = true; }
      else if (type === 'evade' || type === 'brokeSack') g.evades++;
      else if (type === 'shed') g.shed = true;
    }
    this.events.push({ type, ...data });
  }
  get user() { return this.ctx.user; }
  get ball() { return this.ctx.ball; }

  // Sleeves (one arm or both), the odd turtleneck, tattoos, and the team's apparel maker.
  randomGear(team) {
    const r = Math.random(), sc = chance(0.55) ? 0x15171c : chance(0.5) ? 0xf0f0f0 : team.primary;
    return {
      sleeveL: r < 0.1 || r > 0.88 ? sc : undefined,
      sleeveR: r > 0.78 ? sc : undefined,
      sleeve34: chance(0.3),
      neck: chance(0.12) ? (chance(0.6) ? 0x15171c : team.secondary) : undefined,
      tattoo: chance(0.3) ? 1 + Math.floor(Math.random() * 3) : 0,
      brand: teamBrand(team),
    };
  }

  // The impact players on a team's card play their own position in their own number, every snap.
  cardPlayer(team, role, slot) {
    if (!team.players) return null;
    const used = (this.cardUsed ||= new Set());
    for (const p of team.players) {
      if (used.has(p) || !(CARD_POS[p.pos] || (() => false))(slot, role)) continue;
      used.add(p);
      return p;
    }
    return null;
  }

  spawn(side, role, slot, x, z, yaw, extra = {}) {
    const team = side === 0 ? this.ctx.offTeam : this.ctx.defTeam;
    const teamRating = side === 0 ? team.off : team.def;
    const speedMul = side === this.foeSide ? this.ctx.diff.defSpeed : 1;
    const ratings = roleRatings(role === 'NB' ? 'CB' : role, teamRating, speedMul);
    const cp = this.cardPlayer(team, role, slot);
    const a = new Athlete({
      side, role, slot, ratings, scale: ratings.scale, width: ratings.width,
      name: cp ? `${cp.first} ${cp.last}` : randomName(), number: cp ? cp.num : Math.floor(rand(1, 99)),
      colors: {
        ...uniformColors(team, side),
        skin: this.ctx.skins[Math.floor(Math.random() * this.ctx.skins.length)],
        gloves: chance(0.5) ? 0xf2f2f2 : shade(team.secondary, 0.9),
        cleats: chance(0.55) ? 0x16171a : 0xf2f2f2,
        ...this.randomGear(team),
        visor: chance(0.35),
        build: ratings.build,
        towel: (role === 'RB' || role === 'WR' || role === 'CB' || role === 'S') && chance(0.35),
      },
    });
    if (a.colors.visor && team.uniform && team.uniform.visorTint) a.colors.visorHex = team.uniform.visorTint;
    if (PASTE_MODEL_LOOK) Object.assign(a.colors, modelLook(team, a.colors.skin), cpuGear(`${team.id}-${role}-${slot}`, role, team));
    Object.assign(a, extra);
    a.react = side === 1 ? (this.userDef ? 0.22 : this.ctx.diff.react) * rand(0.8, 1.25) : 0.15;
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
  // Where the quarterback is: you, or the computer QB when you play another position.
  qbPos() { return this.userQB || !this.qb ? this.user.body : this.qb.pos; }
  qbTarget() { return this.userQB || !this.qb ? 'user' : this.qb; }
  foesOfUser() { return this.userDef ? this.offense : this.defense; }
  // You're on defense and coming after the quarterback: past the line before the ball is out.
  // Blockers treat you like any other rusher from then on (whatever your assignment said).
  userComing() {
    if (!this.userDef || !this.userAth || this.kind !== 'scrimmage' || this.passThrown || this.crossedLOS || this.handedOff || this.phase !== 'live') return false;
    return this.userPos().z > this.losZ + 0.4; // the offense's backfield is behind the line, at +z
  }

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
      const role = slot === 'RB' || slot === 'FB' ? 'RB' : slot.startsWith('Y') ? 'TE' : 'WR';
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
    if (!this.userQB) this.setupUserRole();
    this.applyScouting();
  }

  // The other team's scouting report on you (scout.js) changes how they line up against you.
  applyScouting() {
    const c = this.ctx, A = this.userAth;
    if (!A || this.userDef) return;
    if (c.rollTo && (A.role === 'WR' || A.role === 'TE')) {
      // the safety on your side rolls over the top of you, and the man on you gets up in your face
      const s = this.defense.filter((d) => d.slot === 'FS' || d.slot === 'SS').sort((p, q) => Math.abs(p.pos.x - A.pos.x) - Math.abs(q.pos.x - A.pos.x))[0];
      if (s) { s.job = { type: 'man', target: A, over: true }; s.place(A.pos.x + Math.sign(this.ballX - A.pos.x) * 1.5, this.losZ - 11 * YD, 0); s.mode = 'stance'; }
      const cb = this.defense.find((d) => d !== s && d.job && d.job.type === 'man' && d.job.target === A);
      if (cb && cb.role === 'CB') { cb.pos.z = this.losZ - 1.4 * YD; cb.press = true; }
    }
    // the corner on you presses a bit more often than on anyone else (so you get to beat it), and
    // more or less as they see you win or lose at the line
    const mc = this.defense.find((d) => d.role === 'CB' && d.job && d.job.type === 'man' && d.job.target === A);
    if (mc && (A.role === 'WR' || A.role === 'TE') && !mc.press && chance(clamp(0.25 + (c.pressAdj || 0), 0, 0.6))) {
      mc.press = true; mc.pos.z = this.losZ - 1.4 * YD;
    }
    if (mc && mc.press) this.emit('press');
    if (c.stackBox && A.role === 'RB') {
      // a safety walks down into the box
      const s = this.defense.find((d) => d.slot === 'SS') || this.defense.find((d) => d.slot === 'FS');
      if (s) { s.job = { type: 'rush' }; s.place(clamp(s.pos.x * 0.4 + this.ballX * 0.6, -FIELD.halfWidth + 2, FIELD.halfWidth - 2), this.losZ - 4 * YD, 0); s.mode = 'stance'; s.shedTime = this.shedBase * (85 / s.strength); }
    }
  }

  // Road to Glory: you take one player's spot, a computer QB takes the snap.
  setupUserRole() {
    const off = this.offense, def = this.defense;
    let me = null;
    if (this.role === 'RB') me = off.find((a) => a.slot === 'RB') || off.find((a) => a.role === 'TE');
    else if (this.role === 'WR') me = ['Z', 'X', 'S', 'H'].map((s) => off.find((a) => a.slot === s)).find(Boolean) || off.find((a) => a.role === 'TE');
    else {
      const want = this.ctx.userSlot || 'MLB';
      const alt = { MLB: ['MLB', 'WLB', 'SLB', 'NB'], CB2: ['CB2', 'CB1'], CB1: ['CB1', 'CB2'], FS: ['FS', 'SS'], SS: ['SS', 'FS'] }[want] || [want];
      me = alt.map((s) => def.find((a) => a.slot === s)).find(Boolean) || def.find((a) => a.role === 'LB');
    }
    if (me) {
      me.isUser = true;
      this.ctx.renderer.free(me.slotIdx); me.slotIdx = -1; // you are the camera
      this.userAth = me;
      this.userSpot = { x: me.pos.x, z: me.pos.z, yaw: this.userDef ? Math.PI : 0 };
      if (this.userDef) me.shedTime = 1.6;
    }
    const q = this.qbSpot;
    this.qb = this.spawn(0, 'QB', 'QB', q.x, q.z, Math.PI);
    this.qb.mode = 'stance';
    this.qbRead = rand(1.5, 2.2) + (this.play.cat === 'Deep' ? 0.5 : this.play.cat === 'Quick' ? -0.3 : 0);
  }

  // Your stand-in athlete: where you are, so blockers, coverage and the QB can read you.
  syncUser(a, dt) {
    const up = this.userPos(), u = this.user;
    a.cooldown = Math.max(0, a.cooldown - dt);
    a.beaten = Math.max(0, a.beaten - dt);
    a.stumble = 0; a.down = false;
    a.pos.set(up.x, 0, up.z);
    a.vel.set(u.vel.x, 0, u.vel.z);
    a.yaw = u.runYaw; // the way your body faces (a look over your shoulder doesn't turn it)
    a.recordPos(dt);
    a.hasBall = u.hasBall;
    u.releaseNear = false; // (pressAI sets it while a press corner is on you)
    if (u.cutN !== this.seenCut) { this.seenCut = u.cutN; if (!u.hasBall && !this.userDef) this.cutBite(a, u.lastCut); }
    // a blocker on you: you're slowed until you shed him. Swim (juke) or spin to get off fast.
    if (a.engaged) {
      const o = a.engaged;
      if (o.down) { a.engaged = null; o.engaged = null; return; }
      u.stumble(0.12);
      a.shed += dt;
      const move = u.moveActive('juke') ? 'swim' : u.moveActive('spin') ? 'spin' : u.moveActive('truck') ? 'bull' : null;
      if ((move && !a.moveTried && chance(0.75 + (this.ctx.profile.stats.agility - 70) / 150)) || a.shed > a.shedTime) {
        o.engaged = null; a.engaged = null; o.beaten = 1.4;
        if (move === 'bull' || (move && chance(0.25))) o.knockDown(-1, 1.4);
        if (move) this.emit('shed', { move });
      }
      if (move) a.moveTried = true;
    } else a.moveTried = false;
  }

  // You broke off your route: whoever's on you reads it late. Sell the stem and he's a step
  // behind; fake him the other way first and he bites hard, maybe slipping.
  cutBite(a, cut) {
    if (!cut.stem && !cut.sold) return;
    for (const d of this.defense) {
      if (d.isUser || d.down || !d.job) continue;
      const mine = d.job.type === 'man' && d.job.target === a;
      const dist = Math.hypot(d.pos.x - a.pos.x, d.pos.z - a.pos.z);
      if (dist > (mine ? 5.5 : 3.5) || (d.press && !d.jamDone)) continue;
      // the quicker he reads (lower react), the less he bites
      const k = clamp(d.react / 0.25, 0.5, 1.6);
      if (!chance(cut.sold ? clamp(0.55 + 0.35 * k, 0, 1) : mine ? 0.85 : 0.5)) continue;
      // he keeps driving the way he was going, or (sold) toward your fake
      const av = Math.hypot(a.vel.x, a.vel.z) || 1;
      const wx = cut.dir * a.vel.z / av, wz = -cut.dir * a.vel.x / av; // away from your break
      const sp = d.speed();
      let bx = sp > 1 ? d.vel.x / sp : 0, bz = sp > 1 ? d.vel.z / sp : 0;
      if (cut.sold || sp <= 1) { bx += wx; bz += wz; }
      const bl = Math.hypot(bx, bz) || 1;
      d.biteX = bx / bl; d.biteZ = bz / bl;
      d.biteT = ((cut.stem ? 0.18 : 0.08) + (cut.sold ? 0.3 : 0)) * k * rand(0.8, 1.2);
      const slip = cut.sold && dist < 3 && chance(0.2 * k);
      if (slip) d.stumble = 0.5;
      if (mine && cut.sold) { this.g.bit = true; this.emit('bite', { slip }); }
    }
  }

  // ---------- hot routes (before the snap) ----------
  // Who you can change: every receiver and back when you're the QB, otherwise just yourself.
  hotTargets() {
    if (this.kind !== 'scrimmage' || this.userDef || this.phase !== 'presnap') return [];
    const t = this.play.type;
    if (t !== 'pass' && t !== 'pa') return [];
    if (!this.userQB) return this.userAth && this.userAth.role !== 'OL' ? [this.userAth] : [];
    return this.offense.filter((a) => a.role !== 'OL' && a.role !== 'QB' && !a.isUser);
  }

  setHotRoute(a, name) {
    if (this.phase !== 'presnap' || !ROUTES[name]) return false;
    a.routeName = name; a.blocker = false; a.route = null; a._ri = 0;
    this.buildRoute(a);
    (this.hot || (this.hot = {}))[a.slot] = name;
    return true;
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
    // Near the goal line there's only so much field: squeeze the route (like a real red-zone
    // route tree: the go becomes a fade to the back pylon) so it ends inside the end zone.
    const room = (this.losZ - (-FIELD.backZ + END_ROOM)) / YD;
    const deepest = Math.max(...R.pts.map((q) => q[1]));
    const k = deepest > room ? Math.max(0.15, room / deepest) : 1;
    a.route = R.pts.map(([xo, d]) => ({
      x: clamp(a.pos.x + xo * YD * outSign, -FIELD.halfWidth + 1.2, FIELD.halfWidth - 1.2),
      z: Math.max(-FIELD.backZ + END_ROOM, this.losZ - d * k * YD),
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
      return { type: 'zone', name, x: p.x, z: p.z, deep, r: deep ? 13 : 8, w: DEEP_W[name] || 9 };
    };
    const man = (t) => (t ? { type: 'man', target: t } : zone('hookM'));
    // man assignments go to whoever isn't covered yet (Empty has no back; Bunch stacks three)
    const taken = new Set([left, right]);
    const pick = (...cands) => { for (const c of cands) if (c && !taken.has(c)) { taken.add(c); return c; } return null; };
    const tight = inside.find((a) => a.role === 'TE') || inside[0] || null;
    const slotWR = inside.find((a) => a.role === 'WR') || inside[0] || null;
    // which side is "strong" (more receivers)
    const strongRight = recv.filter((a) => a.pos.x > this.ballX).length >= recv.filter((a) => a.pos.x < this.ballX).length;
    const S = strongRight ? 'R' : 'L', W = strongRight ? 'L' : 'R';

    switch (this.coverage) {
      case 'cover1':
        cb1.job = man(left); cb2.job = man(right);
        slb.job = man(pick(slotWR, tight, ...inside)); ss.job = man(pick(tight, ...inside, rb));
        wlb.job = man(pick(rb, ...inside)); mlb.job = zone('hookM'); fs.job = zone('deepMid');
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
        slb.job = nickel ? man(pick(slotWR, ...inside)) : { type: 'rush' };
        ss.job = man(pick(tight, ...inside));
        { const t = pick(rb, ...inside); fs.job = t ? man(t) : zone('deepMid'); }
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
        a.press = press; // up in his face to jam him at the snap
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
      if (a.job && a.job.type === 'rush') a.shedTime = this.shedBase * rand(0.75, 1.35) * (85 / a.strength);
    }
    // most snaps one lineman wins his matchup early and shows a move
    if (chance(0.6)) { const w = dl[Math.floor(Math.random() * dl.length)]; w.shedTime = this.shedBase * rand(0.35, 0.5); }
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
      if (this.userQB) user.ballHandPos(v1); else this.qb.handPos(v1);
      v2.set(c ? c.pos.x : this.ballX, 0.35, c ? c.pos.z : this.losZ);
      this.ball.pos.lerpVectors(v2, v1, frac);
      this.ball.pos.y += Math.sin(frac * Math.PI) * 0.4;
      this.ball.mesh.visible = true;
      this.ball.mesh.position.copy(this.ball.pos);
      this.ball.state = 'snap';
      this.liveAI(dt);
      if (frac >= 1) {
        this.phase = 'live'; this.liveT = 0;
        if (this.userQB) { user.giveBall(); this.ball.hold(); } else { this.qbHolding = true; this.qb.hasBall = true; this.ball.carry(this.qb); }
        this.emit('ballSecured');
        if (this.play.type === 'pa') this.paFake = true;
      }
    } else if (this.phase === 'live') {
      this.liveT += dt;
      this.liveAI(dt);
      this.trackGrade();
      this.checkUser(dt);
      this.updateBall(dt);
      if (this.loose && this.phase === 'live') this.updateLoose(dt);
    } else if (this.phase === 'dead') {
      this.deadTimer += dt;
      let mi = 0;
      for (const a of this.athletes) {
        const mob = this.mob && a.side !== this.foeSide && !a.down ? this.mob : null;
        if (mob) {
          // you celebrated: your teammates run over and mob you
          const ang = mi * 2.4, rad = 1.15 + (mi % 3) * 0.45; mi++;
          const d = Math.hypot(mob.x - a.pos.x, mob.z - a.pos.z);
          if (d < 30) { a.steer(mob.x + Math.sin(ang) * rad, mob.z + Math.cos(ang) * rad, 0.8, dt); a.face(mob.x, mob.z); if (d < 3.2) a.celebrate = Math.max(a.celebrate, 0.01); }
          else a.stop(dt);
          if (a.celebrate > 0) a.celebrate += dt;
        } else if (a.celebrate > 0) { a.celebrate += dt; a.stop(dt); }
        else a.stop(dt);
        a.update(dt);
      }
      if (this.ball.state === 'air' || this.ball.state === 'ground') this.ball.update(dt);
      if (this.deadTimer > 2.6) this.done = true;
    }
    // everyone tracks the ball with their eyes
    for (const a of this.athletes) { a.look = a.eyes || this.ball.pos; a.render(this.ctx.renderer); a.lookBall = false; }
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
    const qp = this.qbPos();
    const qbMoved = !isReturn && (Math.abs(qp.x - this.qbSpot.x) > 4.5 || qp.z < this.losZ);
    if (!isReturn && !this.userDef && !this.crossedLOS && up.z < this.losZ - 0.3 && user.hasBall) { this.crossedLOS = true; this.carrier = 'user'; this.emit('crossed', { qb: this.userQB }); }
    this.userTackleCD = Math.max(0, this.userTackleCD - dt);
    const ballAir = this.ball.state === 'air';
    const runPlay = !isReturn && (this.play.type === 'run' || this.play.type === 'option' || this.play.type === 'qbrun');
    const runBlock = runPlay || this.crossedLOS || (this.carrier && this.carrier !== 'user' && this.carrier.side === 0) || isReturn;

    // --- offense / your team ---
    for (const a of this.offense) {
      if (a.isUser) { this.syncUser(a, dt); continue; }
      if (a.down) { a.update(dt); continue; }
      if (this.loose) { a.steer(this.ball.pos.x, this.ball.pos.z, 1, dt, false); a.mode = 'run'; a.update(dt); continue; }
      if (a === this.qb && this.qbHolding) { this.qbAI(a, dt); a.update(dt); continue; }
      if (a === this.qb && this.qbThrow && this.qbThrow.released) { this.qbFollow(a, dt); a.update(dt); continue; }
      if (a === this.carrier) { this.runCarrier(a, dt, -1); a.update(dt); continue; }
      if (this.carrier === 'user' && this.userDef) { this.pursue(a, 'user', dt, 1.0); a.update(dt); continue; }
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
      if (d.isUser) { this.syncUser(d, dt); continue; }
      if (d.down) { d.update(dt); continue; }
      if (this.loose) { d.steer(this.ball.pos.x, this.ball.pos.z, 1, dt, false); d.mode = 'run'; d.update(dt); continue; }
      if (this.carrier === 'user' && this.userDef) { d.steer(d.pos.x * 0.9 + up.x * 0.1, d.pos.z + 4, 0.55, dt); d.mode = 'run'; d.update(dt); continue; }
      if (d === this.wrapper && user.isWrapped()) {
        // hang on to the ball carrier
        const dx = d.pos.x - up.x, dz = d.pos.z - up.z, dist = Math.hypot(dx, dz) || 1;
        d.pos.x = up.x + (dx / dist) * 0.62; d.pos.z = up.z + (dz / dist) * 0.62;
        d.vel.set(0, 0, 0); d.mode = 'reach'; d.face(up.x, up.z);
        d.update(dt); continue;
      }
      if (d === this.carrier) { this.runCarrier(d, dt, +1); d.update(dt); continue; }
      if (d.rushMove) { this.rushMoveStep(d, dt); d.update(dt); continue; }
      if (d.engaged) { this.engagedRusher(d, dt); d.update(dt); continue; }
      if (isReturn) { this.coverAI(d, dt); d.update(dt); continue; }
      if (ballAir && this.ballTarget && d.canReach) {
        d.steer(this.ballTarget.x, this.ballTarget.z, 1, dt, false);
        this.lookItIn(d);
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
    if (this.hold) { this.updateHold(dt); if (this.phase !== 'live') return; }
    if (this.carrier && this.carrier !== 'user') this.checkAICarrier(dt);
    if (this.qbHolding && this.phase === 'live') this.checkQBSack();
    if (this.kicker && this.kicker.mode === 'kick' && this.kicker.t > 0.6) this.kicker.mode = 'run';
  }

  carrierPos(out) {
    if (this.carrier === 'user') return out.set(this.userPos().x, 0, this.userPos().z);
    if (this.carrier) return out.copy(this.carrier.pos);
    return out.set(this.qbPos().x, 0, this.qbPos().z);
  }

  olAI(a, dt, runBlock) {
    const up = this.qbPos();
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
    const coming = this.userComing();
    if (!t && a.beaten <= 0) t = this.nearestFree(a, this.defense.filter((d) => (d.job && d.job.type === 'rush') || (coming && d.isUser)), 4.5, true);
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
    if (a.pos.distanceTo(t.pos) < 1.1 && !t.engaged && !(t.isUser && this.hold) && !t.rushMove && this.liveT > (t.freeUntil || 0) && a.beaten <= 0) this.engage(a, t);
  }

  engage(blocker, def) {
    blocker.engaged = def; def.engaged = blocker;
    def.shed = 0;
    if (!def.shedTime || !def.job || def.job.type !== 'rush') def.shedTime = rand(1.2, 2.6) * (85 / def.strength) * (this.shedBase / 3.7);
    if (blocker.role !== 'OL') def.shedTime *= 0.6; // receivers and backs can't hold blocks as long
    blocker.blockTarget = def;
    if (def.isUser) this.emit('userBlocked', { by: blocker });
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
      // beat the block with a move: linemen and blitzers swim, spin, rip or bull-rush
      o.engaged = null; d.engaged = null; o.beaten = 1.4;
      const pass = !this.crossedLOS && !(this.carrier && this.carrier !== 'user' && this.carrier !== this.qb) && this.kind === 'scrimmage';
      if (!pass || dist < 2) {
        d.vel.x += (dx / dist) * 2 + (Math.random() - 0.5) * 3; d.vel.z += (dz / dist) * 2;
        if (chance(0.15)) o.knockDown(-1, 1.5);
        return;
      }
      const strong = d.strength - o.strength;
      const type = strong > 4 && chance(0.55) ? 'bull' : d.role === 'DL' && chance(0.3) ? 'spin' : chance(0.55) ? 'swim' : 'rip';
      d.rushMove = { type, t: 0, dur: type === 'bull' ? 0.7 : type === 'spin' ? 0.5 : 0.42, dir: chance(0.5) ? 1 : -1, ol: o, yaw0: d.yaw };
      this.emit('rushMove', { by: d, move: type });
    }
  }

  // A rusher's move to get past his blocker (swim, spin, rip, bull rush), then a burst at the ball.
  rushMoveStep(d, dt) {
    const m = d.rushMove, o = m.ol;
    m.t += dt;
    const k = Math.min(1, m.t / m.dur);
    const cp = this.carrierPos(v1);
    const dx = cp.x - d.pos.x, dz = cp.z - d.pos.z, dist = Math.hypot(dx, dz) || 1;
    const fx = dx / dist, fz = dz / dist, sx = -fz * m.dir, sz = fx * m.dir;
    if (m.type === 'bull') {
      // walk the blocker straight back into the pocket
      const sp = 2.4 * (0.5 + 0.5 * Math.sin(k * Math.PI));
      d.vel.x = fx * sp; d.vel.z = fz * sp;
      if (o && !o.down) {
        o.pos.x += fx * sp * dt; o.pos.z += fz * sp * dt;
        o.vel.x = fx * sp * 0.5; o.vel.z = fz * sp * 0.5;
        o.mode = 'block'; o.face(d.pos.x, d.pos.z);
      }
      d.face(cp.x, cp.z);
    } else {
      // arc around the blocker's shoulder
      const lat = (m.type === 'rip' ? 2.6 : 3.4) * Math.sin(k * Math.PI);
      const fwd = m.type === 'spin' ? 2.2 : 3.2;
      d.vel.x = fx * fwd + sx * lat; d.vel.z = fz * fwd + sz * lat;
      if (m.type === 'spin') d.yaw = m.yaw0 + m.dir * Math.PI * 2 * (k * k * (3 - 2 * k));
      else d.face(cp.x, cp.z);
      if (o && !o.down) o.stumble = Math.max(o.stumble, 0.3); // turned around
    }
    d.mode = 'rushmove';
    if (k >= 1) {
      d.rushMove = null;
      d.freeUntil = this.liveT + 0.9; // clean through: no one picks him up right away
      d.vel.x = fx * 4.5; d.vel.z = fz * 4.5;
      if (o && !o.down) {
        if (m.type === 'bull' && chance(0.4)) o.knockDown(-1, 1.6);
        else if (m.type !== 'bull' && chance(0.18)) o.knockDown(m.dir, 1.2);
      }
    }
  }

  backBlock(a, dt, runBlock) {
    if (a.engaged) { this.olAI(a, dt, runBlock); return; }
    let t = a.blockTarget;
    if (!t || t.down || (t.engaged && t.engaged !== a)) t = this.nearestFree(a, this.defense, runBlock ? 9 : 7, true);
    if (t) this.approachBlock(a, t, dt, runBlock ? null : this.qbPos());
    else {
      const up = this.qbPos();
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
    // a back with a check-release (or one told to watch for you) stays in and picks up your blitz
    if (a.role === 'RB' && !a.pickedUp && this.liveT < 1.8 && this.userComing() && a.routeName !== 'runpath' && !this.play.screen) {
      const up = this.userPos();
      const alert = a.alert ?? (a.alert = Math.random() < (a.routeName === 'check' ? 0.8 : 0.3) + (this.ctx.blitzWatch ? 0.5 : 0));
      if (alert && Math.hypot(up.x - a.pos.x, up.z - a.pos.z) < 8) {
        a.pickedUp = true; a.blocker = true; a.route = null; a.blockTarget = this.userAth;
        this.emit('pickup', { by: a });
        return this.backBlock(a, dt, false);
      }
    }
    // Ball in the air and I can get there: go get it
    if (ballAir && this.ballTarget && a.canReach) {
      // stay in bounds (toe-tap at the sideline), eyes on the ball all the way in
      const lim = FIELD.halfWidth - 0.4;
      // a jump ball hangs up there: get under it and wait for it instead of running past the spot
      a.steer(clamp(this.ballTarget.x, -lim, lim), this.ballTarget.z, 1, dt, this.jumpBall === a);
      this.lookItIn(a);
      return;
    }
    // Run play: the RB runs his path to the mesh point / hole
    if (a.routeName === 'runpath') {
      if (this.handedOff) return; // he's the carrier
      if (this.liveT > (this.play.type === 'option' ? 1.6 : 1.4) + (this.userQB ? 0 : 0.6)) { a.blocker = true; a.routeName = 'block'; a.route = null; return; }
      const up = this.qbPos();
      const meshT = 0.75;
      if (this.liveT < meshT) {
        // aim at a point just beside you
        a.steer(up.x + 0.7 * this.mir, up.z - 0.4, 1, dt, false);
      } else this.followRoute(a, dt, 1);
      a.mode = 'run';
      return;
    }
    if (!a.route) { a.stop(dt); return; }
    if (this.paFake && a.slot === 'RB' && this.liveT < 0.9) { a.steer(this.qbPos().x + 0.8, this.qbPos().z - 0.5, 0.8, dt); return; }
    this.followRoute(a, dt, a.role === 'TE' ? 0.92 : 1);
    // scramble drill: settled receivers slide with you to stay open
    if (qbMoved && a.settled) {
      const up = this.qbPos();
      const tx = clamp(up.x + (a.pos.x - up.x) * 0.9, -FIELD.halfWidth + 2, FIELD.halfWidth - 2);
      a.steer(tx, a.pos.z - 0.5, 0.65, dt);
      a.face(up.x, up.z);
    }
  }

  // Track the ball over the shoulder, then get the hands up late, at the height it's coming in:
  // thumbs together above the chest, a basket below the belt, full extension when it's high.
  lookItIn(a) {
    const b = this.ball;
    a.lookBall = true;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dh = Math.hypot(dx, dz);
    const vh = Math.max(4, Math.hypot(b.vel.x, b.vel.z));
    const tArrive = dh / vh;
    a.catchH = b.pos.y + b.vel.y * tArrive - 4.9 * tArrive * tArrive; // height when it gets here
    a.mode = tArrive < 0.42 ? 'catch' : dh < 7 ? 'reach' : 'run';
  }

  followRoute(a, dt, frac) {
    const pts = a.route;
    if (!pts || !pts.length) return;
    if (a.routeIdx >= pts.length) {
      // out of room at the back of the end zone: sit down there, facing the QB
      if (a.pos.z < -FIELD.backZ + END_ROOM + 1.2) {
        // drifted past the end line: step back in
        if (a.pos.z < -FIELD.backZ + 0.6) a.steer(a.pos.x, -FIELD.backZ + END_ROOM, 0.35, dt); else a.stop(dt);
        a.settled = true; const up = this.qbPos(); a.face(up.x, up.z); a.mode = 'run'; return;
      }
      if (a.routeSettle) { a.stop(dt); a.settled = true; const up = this.qbPos(); a.face(up.x, up.z); a.mode = 'run'; return; }
      // keep running in the last direction, but stay in bounds
      const p = pts[pts.length - 1], q = pts.length > 1 ? pts[pts.length - 2] : { x: a.pos.x, z: a.pos.z + 5 };
      let dx = p.x - q.x, dz = p.z - q.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      let tx = a.pos.x + dx * 6, tz = a.pos.z + dz * 6;
      if (Math.abs(tx) > FIELD.halfWidth - 2) { tx = Math.sign(tx) * (FIELD.halfWidth - 2); tz = a.pos.z - 5; }
      if (tz < -FIELD.backZ + END_ROOM) tz = -FIELD.backZ + END_ROOM;
      a.steer(tx, tz, frac, dt, false);
      a.mode = 'run';
      return;
    }
    const p = pts[a.routeIdx];
    // the last cut at the back of the end zone: throttle down into it instead of sailing past
    const back = a.routeIdx === pts.length - 1 && p.z < -FIELD.backZ + END_ROOM + 1.5;
    a.steer(p.x, p.z, frac, dt, back);
    a.mode = 'run';
    const dist = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
    if (dist < 1.0) a.routeIdx++;
  }

  rushAI(d, dt) {
    const up = this.qbPos();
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
    if (d.press && !d.jamDone && this.pressAI(d, t, dt)) return;
    // bit on your fake or your break: still driving the wrong way
    if (d.biteT > 0) {
      d.biteT -= dt;
      d.steer(d.pos.x + d.biteX * 4, d.pos.z + d.biteZ * 4, 1, dt, false);
      d.mode = 'run';
      return;
    }
    // lost at the line: turned around, a step behind and reading late
    t.delayed(d.react * 0.6 + (d.beaten > 0 ? 0.4 : 0), v1);
    // Mirror where he's going, not where he is: aim at his spot half a second from now, a step on
    // top of anyone running vertically (so a receiver running at me pushes me back, not past me),
    // and underneath anyone settling or coming back to the ball.
    const depth = this.losZ - t.pos.z;
    const vertical = t.vel.z < -2;
    const overTop = d.job.over && !this.passThrown ? -4 * YD : vertical ? (depth > 10 ? -1.3 : -0.8) : 0.5;
    const inSh = Math.sign(this.ballX - t.pos.x) * 0.5;
    const tx = v1.x + t.vel.x * 0.45 + inSh;
    let tz = v1.z + t.vel.z * 0.45 + overTop;
    // off coverage: keep a cushion and let it shrink as he comes (about 5 m off the line, 1.3 m
    // by 12 m downfield), instead of charging his starting spot at the snap
    if ((d.role === 'CB' || d.role === 'S') && !d.press && !d.job.over && !this.passThrown) {
      const cushion = clamp(5.5 - 0.35 * (this.losZ - t.pos.z), 1.3, 5.5);
      tz = Math.min(tz, t.pos.z - cushion);
    }
    // beaten over the top: open up and close the gap with everything he has
    const trail = d.pos.z - t.pos.z;
    d.steer(tx, tz, d.beaten > 0 ? 0.82 : trail > 1.5 ? 1.06 : 1, dt, false);
    d.mode = 'run';
    if (d.speed() < 2.5) d.face(t.pos.x, t.pos.z);
    // spy the scrambling QB if he leaves the pocket and my man is far
    if (qbMoved && this.qbPos().z < this.losZ + 1 && d.role === 'LB') this.pursue(d, this.qbTarget(), dt, 0.9);
  }

  // Press corner on you at the snap: he steps up and gets his hands on you. Beat him with a
  // release move (a jab step, sold the other way, a swim or a spin) before or while he's on you;
  // run straight into him and he jams you, slowing you and pushing you off your line.
  // Returns true while he's busy pressing.
  pressAI(d, t, dt) {
    const u = this.user;
    const dist = Math.hypot(t.pos.x - d.pos.x, t.pos.z - d.pos.z);
    if (!t.isUser || this.passThrown || this.liveT > 1.8 || (d.jamT <= 0 && this.liveT > 0.5 && dist > 2.8)) {
      d.jamDone = true; d.jamT = 0; return false; // a free release
    }
    u.releaseNear = dist < 3;
    if (d.relCut === undefined) { d.relCut = u.cutN; d.jabT = -1; d.relCool = 0; }
    d.relCool = Math.max(0, d.relCool - dt);
    let move = null, sold = false;
    if (u.moveActive('swim')) move = 'swim';
    else if (u.moveActive('spin')) move = 'spin';
    else if (u.cutN !== d.relCut && u.lastCut.sold) { move = 'jab'; sold = true; d.relCut = u.cutN; }
    // a jab step: give him a beat to see if you go the other way off it (sold) or not
    if (!move && d.jabT < 0 && d.relCool <= 0 && u.moveActive('juke')) { d.jabT = 0; d.jabX = u.fakeWX || 0; }
    if (d.jabT >= 0) {
      d.jabT += dt;
      if (!move && u.vel.x * d.jabX < -1.2) { move = 'jab'; sold = true; } // broke off it the other way
      else if (!move && d.jabT > 0.35) move = 'jab';
      if (move) d.jabT = -1;
    }
    if (move && d.relCool <= 0 && dist < 2.6) {
      d.relCool = 0.6;
      const ag = (this.ctx.profile.stats.agility - 80) / 200;
      // the best corners (quick to react) are harder to beat
      let p = { swim: 0.72, jab: sold ? 0.9 : 0.6, spin: 0.55 }[move] + ag + (d.react - 0.25) * 0.6;
      if (move === 'swim' && d.jamT > 0) p += 0.08; // swimming over hands already on you
      if (chance(clamp(p, 0.15, 0.95))) {
        d.jamDone = true; d.jamT = 0; d.beaten = 1.0 + (sold ? 0.4 : 0);
        if (move === 'swim' || (sold && chance(0.4))) d.stumble = 0.35;
        u.jamT = 0;
        this.g.release = 'won';
        this.emit('release', { won: true, move, sold });
        return false;
      }
      d.jamT = Math.max(d.jamT, 0.55);
      this.g.release = 'jammed';
      this.emit('release', { won: false, move });
    }
    if (d.jamT > 0) {
      // hands on: stay square in front of him and ride him toward the sideline
      d.jamT -= dt;
      const out = Math.sign(t.pos.x - this.ballX) || 1;
      d.steer(t.pos.x + out * 0.2, t.pos.z - 0.75, 1, dt, false);
      d.face(t.pos.x, t.pos.z); d.mode = 'block';
      u.jam(0.08, out * 1.3, 0.5);
      if (d.jamT <= 0) { d.jamDone = true; d.jamT = 0; }
      return true;
    }
    // he's patient: lets you take your first step before he punches (unless you run right into
    // him), and a jab step freezes him while he reads it
    if (dist < 1.15 && d.jabT < 0 && (this.liveT > 0.3 || dist < 0.7)) {
      // he got his hands on you clean
      d.jamT = 0.45 + clamp((90 - d.react * 100) / 200, 0, 0.35);
      if (!this.g.release) { this.g.release = 'jammed'; this.emit('jammed'); }
      return true;
    }
    if (d.jabT >= 0) { d.steer(t.pos.x, t.pos.z - 1.0, 0.7, dt, false); d.face(t.pos.x, t.pos.z); d.mode = 'reach'; return true; } // mirroring, hands back
    // square up, then step into him
    d.steer(t.pos.x, t.pos.z - 0.6, this.liveT < 0.3 ? 0.4 : 0.9, dt, false);
    d.face(t.pos.x, t.pos.z); d.mode = 'reach';
    return true;
  }

  zoneAI(d, dt, qbMoved, zoneOverride) {
    const z = zoneOverride || d.job;
    const up = this.qbPos();
    if (this.paFake && this.liveT < 0.8 && d.role === 'LB') { d.steer(d.pos.x, this.losZ - 2, 0.8, dt); d.mode = 'run'; return; }
    // find the most dangerous receiver in my area
    let threat = null, best = -1e9;
    for (const r of this.offense) {
      if (r.role === 'OL' || r.blocker || r.down || !r.route || r === this.carrier) continue;
      if (z.deep) {
        // deep defenders own a vertical band: the deepest receiver in it is the threat, however deep
        const lat = Math.abs(r.pos.x - z.x), depth = (this.losZ - r.pos.z) / YD;
        if (lat > (z.w || 9) || depth < 6) continue;
        const score = depth - lat * 0.6;
        if (score > best) { best = score; threat = r; }
        continue;
      }
      const dist = Math.hypot(r.pos.x - z.x, r.pos.z - z.z);
      if (dist > z.r) continue;
      const score = -dist;
      if (score > best) { best = score; threat = r; }
    }
    let tx = z.x, tz = z.z;
    if (threat) {
      threat.delayed(d.react * (z.deep ? 0.5 : 1), v1);
      if (z.deep) {
        // stay on top: a cushion deeper than the receiver, more when he's running at me
        const closing = clamp(-threat.vel.z / 9, 0, 1);
        tx = v1.x * 0.75 + z.x * 0.25;
        tz = Math.min(z.z + 2, v1.z + threat.vel.z * 0.35 - (2 + 2.5 * closing));
      } else {
        // sit between receiver and QB
        tx = v1.x * 0.75 + up.x * 0.25; tz = v1.z * 0.8 + up.z * 0.2;
      }
    }
    if (qbMoved && !z.deep && up.z < this.losZ + 2) { this.pursue(d, this.qbTarget(), dt, 0.95); return; }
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
    const slow = d.side === this.foeSide ? this.ctx.diff.defSpeed : 1;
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
    // closing burst: a defender right on an AI ball carrier's heels runs him down
    const burst = !isUser && dist < 4.5 && target.hasBall ? 1.1 : 1;
    d.steer(tp.x + tv.x * t, tp.z + tv.z * t, f * burst, dt, false);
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
    if (a.catchT > 0) {
      // secure it first: hands on the ball, then tuck it away
      a.catchT -= dt; a.mode = 'catch'; a.catchH = 1.35 * a.scale;
      if (a.toeTap > 0) { a.toeTap = Math.max(0, a.toeTap - dt); a.stop(dt); return; }
    } else a.toeTap = 0;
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
    this.carrierMove(a, dt, dir, foes);
  }

  // Backs and receivers with the ball make a move on the next tackler: a jump cut, a spin,
  // a stiff arm or lowering the shoulder. Timed right, the tackler bites and grabs air.
  carrierMove(a, dt, dir, foes) {
    a.cmoveCD = Math.max(0, (a.cmoveCD || 0) - dt);
    const m = a.cmove;
    if (m) {
      m.t += dt;
      const k = Math.min(1, m.t / m.dur);
      if (m.type === 'juke') {
        // plant and cut: hard sideways for the first half, then back upfield
        const lat = 6.5 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (k < 0.6 ? 1 : 0.4);
        a.vel.x += (m.dir * lat - a.vel.x) * Math.min(1, dt * 14);
      } else if (m.type === 'spin') {
        a.spinYaw = m.yaw0 + m.dir * Math.PI * 2 * (k * k * (3 - 2 * k));
        a.vel.x += m.dir * 1.8 * Math.sin(k * Math.PI) * dt * 6;
      } else if (m.type === 'truck') {
        a.vel.multiplyScalar(1 - dt * 0.6); // drop the pad level, brace for contact
      }
      if (k >= 1) { a.cmove = null; a.spinYaw = NaN; }
      return;
    }
    if (a.cmoveCD > 0 || a.stumble > 0 || a.held > 0 || this.liveT - (this.carrierT || 0) < 0.4) return;
    // the closest tackler coming at you from in front
    let foe = null, fd = 3.4;
    for (const f of foes) {
      if (f.down || f.engaged) continue;
      const dx = f.pos.x - a.pos.x, dz = f.pos.z - a.pos.z, d = Math.hypot(dx, dz);
      if (d > fd || d < 1.1 || dz * dir < -0.4) continue;
      const closing = -((f.vel.x - a.vel.x) * dx + (f.vel.z - a.vel.z) * dz) / (d || 1);
      if (closing < 1.5) continue;
      foe = f; fd = d;
    }
    if (!foe) return;
    a.cmoveCD = rand(1.2, 2.2);
    const ag = (a.agility - 60) / 40, str = (a.strength - 60) / 40;
    if (!chance(0.45 + ag * 0.3)) return; // not every time
    const r = Math.random() * (ag + str + 0.6);
    const type = r < ag * 0.6 ? 'juke' : r < ag ? 'spin' : r < ag + str * 0.55 ? 'stiff' : 'truck';
    const side = Math.sign(a.pos.x - foe.pos.x) || (chance(0.5) ? 1 : -1);
    a.cmove = { type, t: 0, dur: { juke: 0.42, spin: 0.55, stiff: 0.65, truck: 0.5 }[type], dir: side, yaw0: a.yaw, foe, bite: fd > 1.6 };
    this.emit('aiMove', { by: a, move: type });
  }

  checkAICarrier() {
    const c = this.carrier;
    if (!c || c === 'user' || c.down) return;
    // scoring / out of bounds
    if (Math.abs(c.pos.x) > FIELD.halfWidth) return this.endPlay('oob', c);
    if (c.side === 0 && c.pos.z <= -FIELD.goalZ) return this.endPlay('td', c);
    if (c.side === 1 && c.pos.z >= FIELD.goalZ) return this.endPlay('pick6', c);
    const tacklers = c.side === 0 ? this.defense : this.offense;
    for (const d of tacklers) {
      if (d.down || d.engaged || d.cooldown > 0 || d.isUser) continue;
      const dist = d.pos.distanceTo(c.pos);
      if (dist > 1.6) continue;
      let diveMul = 1;
      if (dist > 0.95) {
        // just out of reach: lay out for him if he's coming at you (or you're right behind him)
        const tx = (c.pos.x - d.pos.x) / dist, tz = (c.pos.z - d.pos.z) / dist;
        const toward = (d.vel.x * tx + d.vel.z * tz) / Math.max(1, d.speed());
        if (toward < 0.55 || d.speed() < 3 || !chance(0.12)) continue;
        diveMul = 0.72;
      }
      d.cooldown = 1.5;
      const mv = c.cmove ? c.cmove.type : null;
      const moveK = mv === 'juke' ? (c.cmove.bite ? 0.4 : 0.7) : mv === 'spin' ? 0.55 : mv === 'stiff' ? 0.62 : mv === 'truck' ? 0.72 : 1;
      const p = clamp(diveMul * 0.9 * (d.tackle / 80) * (c.side === 0 ? this.dmul.tackle : 0.95) * (90 / (c.agility + 10)) * moveK + (c.stumble > 0 ? 0.25 : 0), 0.12, 0.95);
      if (chance(p)) {
        d.dive = 0.5;
        c.knockDown(Math.sign(c.pos.z - d.pos.z) * (c.side === 0 ? -1 : 1) || 1, 9);
        this.emit('hit', { big: d.speed() > 6 });
        return this.endPlay('tackle', c);
      }
      if (mv === 'stiff' || mv === 'truck') { d.vel.set((d.pos.x - c.pos.x) * 3, 0, (d.pos.z - c.pos.z) * 3); d.knockDown(mv === 'truck' ? -1 : 1, 1.6); }
      else if (mv === 'juke' || mv === 'spin') { d.dive = 0.5; d.stumble = 0.9; if (chance(0.6)) d.knockDown(1, 1.3); }
      else { d.dive = 0.5; if (chance(diveMul < 1 ? 0.8 : 0.45)) d.knockDown(1, 1.4); else d.stumble = 0.6; } // whiffed: on the ground, or just off balance
      if (!mv) c.stumble = 0.45; // slowed by the hit: help is coming
      this.emit('brokenTackle', { by: c, move: mv });
    }
    // you make the tackle: on an interception return, or as a defender
    if (c.side !== (this.userDef ? 1 : 0) && this.userTackleCD <= 0 && !this.user.isDown() && !this.hold) {
      const up = this.userPos(), u = this.user;
      const dist = Math.hypot(up.x - c.pos.x, up.z - c.pos.z);
      const style = u.tackleStyle();
      // grab him (grips / right click / R / WRAP UP) and you've got him wrapped up: see startHold
      if (this.userDef && style === 'wrap' && (dist < 1.35 || this.userHandsOn(c))) return this.startHold(c, false);
      const reach = style === 'dive' ? 2.1 : 1.2;
      if (dist < reach && (u.speedNow() > 1.2 || style !== 'form')) {
        this.userTackleCD = 0.7;
        const tk = this.ctx.profile.stats.tackle || 80;
        // wrap-ups are sure, big hits and dives are boom-or-bust
        const adj = { wrap: 0.22, big: -0.1, dive: dist > 1.2 ? -0.12 : 0, form: 0 }[style];
        const mv = c.cmove ? c.cmove.type : null;
        const moveAdj = !mv ? 0 : mv === 'juke' ? (style === 'wrap' ? -0.1 : -0.25) : mv === 'spin' ? -0.2 : mv === 'stiff' ? (style === 'big' ? -0.05 : -0.15) : (style === 'big' ? 0 : -0.1);
        const p = clamp(0.55 + (tk - 60) / 90 + adj + moveAdj + (u.speedNow() > 5 && style !== 'wrap' ? 0.1 : 0) - (c.agility - 75) / 200, 0.25, 0.97);
        if (!this.userDef || chance(p)) {
          const dir = Math.sign(c.pos.z - up.z) || 1;
          if (style === 'big') {
            // he gets put on his back, a yard short of where he was hit
            c.vel.x = (c.pos.x - up.x) / (dist || 1) * 3; c.vel.z = (c.pos.z - up.z) / (dist || 1) * 3;
            c.knockDown(dir, 9);
            const strip = clamp(0.1 + (u.speedNow() - 4) * 0.03 + (tk - 70) / 300 - (c.strength - 70) / 400, 0.06, 0.3);
            this.bigHit = true;
            this.emit('hit', { big: true, bigHit: true, user: true, tackle: true });
            if (this.userDef) this.ustats.tkl++;
            if (c.side === 0 && this.userDef && chance(strip)) return this.fumble(c, up);
            return this.endPlay('tackle', c);
          }
          if (style === 'wrap') { c.pos.x += u.fwd.x * 0.3; c.pos.z += u.fwd.z * 0.3; } // he falls forward for a little extra
          c.knockDown(dir, 9);
          this.emit('hit', { big: style !== 'wrap' && u.speedNow() > 4, user: true, tackle: true, style });
          if (this.userDef) this.ustats.tkl++;
          return this.endPlay('tackle', c);
        }
        c.stumble = 0.4;
        u.stumble(style === 'big' ? 1.1 : style === 'dive' ? 1.2 : 0.5);
        this.emit('brokenTackle', { by: c, onUser: true, style });
      }
    }
  }

  // VR: one of your gripping hands is on him (arm's length counts, not just bodies touching)
  userHandsOn(c) {
    const inp = this.user.input;
    if (!inp.xr) return false;
    for (const k of ['left', 'right']) {
      const h = inp.hands[k];
      if (!h.connected || !h.held('grip')) continue;
      if (Math.hypot(h.pos.x - c.pos.x, h.pos.z - c.pos.z) < 0.55 && h.pos.y > 0.25 && h.pos.y < 2.1) return true;
    }
    return false;
  }

  // ---------- what you did, for the play grade and the scouting report ----------
  trackGrade() {
    const g = this.g, A = this.userAth;
    if (!A || this.kind !== 'scrimmage') return;
    const up = this.userPos();
    if (this.userDef) {
      if (g.startZ === null) g.startZ = up.z;
      if (this.userComing()) g.crossed = true;
      // came downhill hard right away (crashing the line, biting on the run fake)
      if (this.liveT < 1.2 && up.z - g.startZ > 3 * YD) g.early = true;
      const c = this.carrier;
      if (c && c !== 'user' && c.side === 0 && this.handedOff) g.carrierMin = Math.min(g.carrierMin, Math.hypot(c.pos.x - up.x, c.pos.z - up.z));
      // a pass on its way: who's covering the man it's going to when it gets there
      const r = this.intended;
      if (this.ball.state === 'air' && r && !r.isUser) {
        const bd = Math.hypot(this.ball.pos.x - r.pos.x, this.ball.pos.z - r.pos.z);
        if (bd < g.bd) {
          g.bd = bd; g.arrSep = Math.hypot(up.x - r.pos.x, up.z - r.pos.z);
          let near = true;
          for (const d of this.defense) if (!d.isUser && !d.down && Math.hypot(d.pos.x - r.pos.x, d.pos.z - r.pos.z) < g.arrSep) { near = false; break; }
          g.userNearest = near;
        }
      }
    }
  }

  // the computer QB let it go: how open you were (offense), or how tight on your man you were and
  // whether you were in his face (defense)
  noteThrow(q, r) {
    const g = this.g, A = this.userAth;
    g.thrown = true;
    if (!A) return;
    const up = this.userPos();
    if (this.userDef) {
      g.pressure = Math.hypot(up.x - q.pos.x, up.z - q.pos.z) < 3;
      const j = A.job;
      if (j && j.type === 'man' && j.target) g.manSep = Math.hypot(up.x - j.target.pos.x, up.z - j.target.pos.z);
    } else g.sepAtThrow = this.receiverLook(q, A).sep;
  }

  // The facts for this snap's grade (grade.js gradeSnap) and the other team's scouting (scout.js).
  gradeFacts(r) {
    const u = this.ustats, g = this.g, A = this.userAth;
    const f = {
      role: this.userDef ? 'DEF' : this.userQB ? 'QB' : this.role, def: this.userDef, type: r.type, gained: r.gained || 0,
      tkl: u.tkl, sacks: u.sacks, ints: u.ints, pbu: u.pbu, ff: u.ff || 0, fr: u.fr || 0,
      missed: g.missed, wrapShook: g.wrapShook, evades: g.evades, shed: g.shed, pressure: g.pressure, thrown: g.thrown || this.passThrown,
      manSep: g.manSep, blitz: g.crossed, early: g.early, pass: this.play.type === 'pass' || this.play.type === 'pa',
      release: g.release || null, bit: !!g.bit,
      runPlay: this.play.type === 'run' || this.play.type === 'option' || this.play.type === 'qbrun',
    };
    if (this.userDef) {
      const it = this.intended;
      if (this.passThrown && it && !it.isUser && A) {
        const j = A.job;
        const man = j && j.type === 'man' && j.target === it;
        if (man || (g.userNearest && g.arrSep != null && g.arrSep < 5)) {
          const caught = this.lastCatcher === it && r.type !== 'incomplete' && r.type !== 'int' && r.type !== 'pick6';
          f.cover = { caught, sep: g.arrSep ?? 9, td: caught && r.type === 'td', zone: !man, blitzed: man && g.crossed };
        } else if (j && j.type === 'zone' && g.crossed && this.lastCatcher === it && g.catchZ !== undefined && Math.hypot(g.catchX - j.x, g.catchZ - j.z) < (j.r || 8) + 2) {
          // you left your zone to go after the quarterback and they threw it right where you should have been
          f.cover = { caught: true, sep: 9, td: r.type === 'td', zone: true, blitzed: true };
        }
      }
      f.runPast = this.handedOff && !u.tkl && !g.missed && g.carrierMin < 1.8 && (r.gained || 0) > 5;
    } else if (this.userQB) {
      f.att = this.stats.att; f.comp = this.stats.comp; f.ints = this.stats.ints;
      f.carried = !this.passThrown && this.carrier === 'user';
    } else {
      f.targeted = !!(A && this.intended === A);
      f.caught = !!this.userCaught;
      f.drop = this.closeDrop === 'you';
      f.int = f.targeted && (r.type === 'int' || r.type === 'pick6');
      f.carried = !!(this.userRushing && !this.userCaught);
      f.sepAtThrow = g.sepAtThrow;
    }
    f.fumbleLost = !!(r.fumble && r.type === 'int' && (f.carried || f.caught || (this.userQB && this.carrier === 'user')));
    return f;
  }

  // ---------- wrap-ups: you grabbed the ball carrier (or the quarterback) ----------
  // He's locked up with you: barely moving, twisting and fighting to get loose. Hold on (keep a grip
  // in VR), run your feet into him or yank him down, and he goes down when the struggle ends; a
  // teammate arriving finishes it at once. A strong, shifty back can still shake you, but grabbing
  // someone always does something.
  startHold(c, qb) {
    const str = c.strength || 70;
    this.hold = { c, qb, t: 0, dur: qb ? rand(0.5, 0.75) : clamp(0.75 + (str - 70) / 90 + rand(0, 0.35), 0.65, 1.45), drive: 0, pk: -1, x0: c.pos.x, z0: c.pos.z };
    c.held = 0.3; c.cmove = null; c.spinYaw = NaN;
    this.userTackleCD = 0.7;
    this.user.input.pulseBoth(0.9, 110);
    this.emit('wrapUp', { qb, by: c });
  }

  updateHold(dt) {
    const H = this.hold, c = H.c, u = this.user, up = this.userPos();
    if (this.phase !== 'live' || c.down || (H.qb ? !this.qbHolding : this.carrier !== c)) { this.hold = null; c.held = 0; return; }
    H.t += dt;
    c.held = 0.3;
    // he twists and fights it
    c.yaw += Math.sin(H.t * 16) * dt * 3.2;
    const dx = c.pos.x - up.x, dz = c.pos.z - up.z, dist = Math.hypot(dx, dz) || 1;
    // you hang on to him: he can't get more than an arm's length away while you hold
    if (dist > 0.8) { const k = Math.min(1, dt * 5) * (dist - 0.8) / dist; c.pos.x -= dx * k; c.pos.z -= dz * k; }
    // locked together you both go nowhere fast: a few yards of push, either way, at most
    u.stumble(0.1);
    const ox = c.pos.x - H.x0, oz = c.pos.z - H.z0, od = Math.hypot(ox, oz);
    if (od > 2.7) {
      // you drove him back three yards: he's going down
      if (oz * (c.side === 0 ? 1 : -1) > 2) return this.finishHold(false);
      c.pos.x = H.x0 + ox / od * 2.7; c.pos.z = H.z0 + oz / od * 2.7;
    }
    const holding = u.input.xr ? u.gripping() : true;
    if (!holding || dist > 2.2 || u.isDown()) return this.breakHold(false);
    // drive your legs into him; in VR, yank him down with a gripping hand
    if ((u.vel.x * dx + u.vel.z * dz) / dist > 0.8) H.drive += dt * 0.9;
    if (u.input.xr) {
      for (const k of ['left', 'right']) {
        const h = u.input.hands[k], n = h.hist ? h.hist.length : 0;
        if (!h.connected || !h.held('grip') || n < 2) continue;
        const a = h.hist[n - 1], b = h.hist[n - 2], vy = (a.y - b.y) / Math.max(1e-3, a.t - b.t);
        if (vy < -1.4) H.drive += dt * 2;
      }
    }
    const pk = Math.floor(H.t * 6);
    if (pk !== H.pk) { H.pk = pk; u.input.pulseBoth(0.35, 40); }
    // help arrives: gang tackle
    for (const d of (c.side === 0 ? this.defense : this.offense)) {
      if (d.isUser || d.down || d.engaged) continue;
      if (Math.hypot(d.pos.x - c.pos.x, d.pos.z - c.pos.z) < 1.3) { d.dive = 0.5; return this.finishHold(true); }
    }
    if (H.t < H.dur) return;
    const tk = this.ctx.profile.stats.tackle || 80;
    const p = clamp((H.qb ? 0.82 : 0.64) + (tk - 70) / 120 - ((c.strength || 70) - 70) / 220 - ((c.agility || 75) - 75) / 320 + Math.min(1, H.drive) * 0.22, 0.45, 0.97);
    return chance(p) ? this.finishHold(false) : this.breakHold(true);
  }

  finishHold(gang) {
    const H = this.hold, c = H.c, up = this.userPos();
    this.hold = null; c.held = 0;
    c.knockDown(Math.sign(c.pos.z - up.z) || 1, 9);
    this.user.input.pulseBoth(1, 170);
    this.ustats.tkl++;
    if (H.qb) {
      this.ustats.sacks++;
      this.emit('hit', { big: true, user: true, sack: true, style: gang ? 'gang' : 'hold', gang });
      return this.endPlay('sack', c);
    }
    this.emit('hit', { big: false, user: true, tackle: true, style: gang ? 'gang' : 'hold', gang });
    return this.endPlay('tackle', c);
  }

  // he got loose: shook you off at the end of the struggle, or you let go
  breakHold(shook) {
    const H = this.hold, c = H.c, up = this.userPos();
    this.hold = null; c.held = 0;
    c.stumble = 0.5;
    const dx = c.pos.x - up.x, dz = c.pos.z - up.z, d = Math.hypot(dx, dz) || 1;
    c.vel.x += dx / d * 2.5; c.vel.z += dz / d * 2.5; // he spins away from you
    this.user.stumble(shook ? 0.7 : 0.3);
    this.userTackleCD = 0.9;
    if (this.userAth) this.userAth.cooldown = 1.0; // a beat before you can grab the quarterback again
    this.emit('brokenTackle', { by: c, onUser: true, style: 'wrap', shook, qb: H.qb });
  }

  // A big hit knocks the ball loose: it squirts free and everyone goes for it.
  fumble(c, from) {
    c.hasBall = false;
    if (c === this.qb) { this.qbHolding = false; this.qbThrow = null; c.throwK = 0; }
    this.carrier = null;
    c.handPos(v1);
    const dx = c.pos.x - from.x, dz = c.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
    this.ball.launch(v1, v2.set(dx / d * rand(1.5, 3.5) + rand(-1.5, 1.5), rand(1.6, 3), dz / d * rand(1.5, 3.5) + rand(-1.5, 1.5)), null);
    this.loose = { t: 0 };
    this.fumbled = true;
    this.fumbleYard = yardOfZ(c.pos.z);
    this.ustats.ff = (this.ustats.ff || 0) + 1;
    this.emit('fumble', { by: c });
  }

  // Loose ball: the first one to get on it once it's down near the turf has it.
  updateLoose(dt) {
    const L = this.loose, b = this.ball;
    L.t += dt;
    if (Math.abs(b.pos.x) > FIELD.halfWidth) { this.loose = null; return this.endPlay('oob', { pos: { x: b.pos.x, z: b.pos.z } }); }
    if (L.t < 0.45 || (b.pos.y > 0.8 && L.t < 2.5)) return;
    const up = this.userPos();
    let best = null, bd = L.t > 2.5 ? 1e9 : 0.95;
    const du = Math.hypot(b.pos.x - up.x, b.pos.z - up.z);
    if (du < Math.max(1.1, bd === 1e9 ? 0 : 1.1) && !this.user.isDown()) { best = 'user'; bd = du; }
    for (const a of this.athletes) {
      if (a.down || a.isUser) continue;
      const d = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
      if (d < bd) { bd = d; best = a; }
    }
    if (!best) return;
    this.loose = null;
    if (best === 'user') { this.user.giveBall(); b.hold(); if (this.userDef) this.ustats.fr = (this.ustats.fr || 0) + 1; return this.endPlay('tackle', 'user'); }
    best.dive = 0.4; best.knockDown(1, 3);
    b.carry(best);
    return this.endPlay('tackle', best);
  }

  // ---------- the computer quarterback (Road to Glory) ----------
  qbAI(q, dt) {
    // wrapped up by you: no throw (one already leaving his hand still goes)
    if (this.hold && this.hold.c === q) {
      if (this.qbThrow && !this.qbThrow.released) { this.qbThrow = null; q.throwK = 0; }
      q.mode = 'run'; q.eyes = null;
      q.steer(q.pos.x, q.pos.z + 1, 0.5, dt);
      return;
    }
    if (this.qbThrow) return this.qbWindup(q, dt);
    const t = this.liveT, P = this.play, type = P.type;
    q.mode = 'carry'; q.eyes = null;
    if (type === 'run' || type === 'option') {
      q.steer(this.qbSpot.x - 0.4 * this.mir, this.qbSpot.z + 0.5, 0.35, dt);
      const rb = this.offense.find((a) => a.routeName === 'runpath');
      if (rb && !rb.down) {
        const rp = rb.isUser ? this.userPos() : rb.pos;
        const d = Math.hypot(rp.x - q.pos.x, rp.z - q.pos.z);
        if (t > 0.3 && d < (rb.isUser ? 1.8 : 1.3)) return this.aiHandoff(q, rb);
        if (t > (rb.isUser ? 2.4 : 1.7)) return this.qbRun(q);
      } else if (t > 1) return this.qbRun(q);
      return;
    }
    if (type === 'qbrun') { q.steer(this.qbSpot.x, this.qbSpot.z, 0.3, dt); if (t > 0.45) this.qbRun(q); return; }
    // pass: drop back, read, throw
    const gun = this.losZ - this.qbSpot.z < -4 * YD;
    const dropZ = this.qbSpot.z + (gun ? 1.2 : 2.6) * YD;
    if (this.paFake && t < 0.7) q.steer(this.qbSpot.x + 0.8 * this.mir, this.qbSpot.z, 0.4, dt);
    else q.steer(this.qbSpot.x, dropZ, 0.6, dt, true);
    q.face(q.pos.x, q.pos.z - 10);
    // eyes go through the progression, one receiver at a time, until they pick one
    if (t > 0.55) {
      const rs = this.offense.filter((a) => a !== q && a.route && !a.blocker && a.role !== 'OL' && !a.down);
      if (rs.length) { const r = rs[Math.floor((t - 0.55) / 0.55) % rs.length]; q.eyes = r.isUser ? this.userPos() : r.pos; }
    }
    let press = 99;
    for (const d of this.defense) {
      if (d.down || d.engaged) continue;
      press = Math.min(press, Math.hypot(d.pos.x - q.pos.x, d.pos.z - q.pos.z));
    }
    const read = this.qbRead + (P.screen ? -0.6 : 0);
    // you called for it: once they're set (or right away if you call late), they check you first.
    // Open enough and they let it go; blanketed and they go back to their read.
    if (this.callT != null && t > 0.6 && t - this.callT < 1.6) {
      const me = this.offense.find((a) => a.isUser);
      if (me && !me.down) {
        const { sep } = this.receiverLook(q, me);
        this.callT = null;
        // open (a step and a half clear) he throws; tight coverage, he only sometimes forces it
        if (sep > 1.7 || (sep > 1.1 && chance(0.4))) return this.startThrow(q, me, press < 2.2);
        this.emit('callCovered');
      } else this.callT = null;
    }
    // you're coming free off the edge: a QB who saw it coming (or reads it) gets it out hot
    const up = this.userPos();
    if (this.qbHot === undefined) this.qbHot = Math.random() < (this.ctx.blitzWatch ? 0.85 : 0.45);
    const hot = this.qbHot && t > 0.6 && this.userComing() && Math.hypot(up.x - q.pos.x, up.z - q.pos.z) < 6.5 && !(this.userAth && this.userAth.engaged);
    if (t > read || (press < 2.6 && t > 0.75) || hot) {
      const late = t > read + 1.2 || press < 2.0 || hot;
      const tgt = this.qbPickTarget(q, late);
      if (tgt) return this.startThrow(q, tgt, press < 2.2);
      if (press < 1.6 || t > read + 2.4) return chance(0.55) ? this.qbRun(q) : this.startThrow(q, null, true);
    }
  }

  // The computer QB sets, turns to the target and winds up; the ball leaves their hand at the
  // release point of the motion (anim THROW_RELEASE). They can still be sacked until then.
  startThrow(q, r, pressured) {
    this.qbThrow = { r, pressured, t: 0, dur: pressured ? 0.5 : 0.64, released: false };
    q.mode = 'throw'; q.throwK = 0;
    this.emit('windup', { toUser: !!(r && r.isUser), target: r });
  }

  qbAimPoint(q, r) {
    if (!r) return v1.set(q.pos.x >= this.ballX ? FIELD.halfWidth + 5 : -FIELD.halfWidth - 5, 0, q.pos.z - 12 * YD);
    const rp = r.isUser ? this.userPos() : r.pos;
    const T = Math.hypot(rp.x - q.pos.x, rp.z - q.pos.z) / 19 + 0.2;
    return v1.set(rp.x + r.vel.x * T, 0, rp.z + r.vel.z * T);
  }

  qbWindup(q, dt) {
    const T = this.qbThrow;
    T.t += dt;
    const k = T.t / T.dur;
    q.mode = 'throw'; q.throwK = Math.min(1, k);
    if (T.released) return;
    if (this.phase !== 'live') { this.qbThrow = null; q.throwK = 0; return; }
    q.stop(dt);
    const aim = this.qbAimPoint(q, T.r);
    q.face(aim.x, aim.z);
    q.eyes = T.r ? (T.r.isUser ? this.userPos() : T.r.pos) : null;
    if (k < THROW_RELEASE) return;
    // release: from the throwing hand
    T.released = true;
    const pos = q.handPos(new THREE.Vector3());
    pos.y = Math.max(pos.y, 1.7 * q.scale);
    if (T.r) this.aiThrow(q, T.r, T.pressured, pos); else this.aiThrowAway(q, pos);
  }

  // after the release: let the arm follow through, then get back to normal
  qbFollow(q, dt) {
    const T = this.qbThrow;
    T.t += dt;
    q.throwK = Math.min(1, T.t / T.dur);
    q.mode = 'throw';
    q.stop(dt);
    if (T.t >= T.dur + 0.15) { this.qbThrow = null; q.throwK = 0; q.mode = 'run'; q.eyes = null; }
  }

  // You called for the ball (A / Space). The computer QB looks to you on his next read.
  callForBall() {
    const P = this.play;
    if (!P || P.type === 'run' || P.type === 'qbrun' || P.type === 'option') return 'run';
    if (this.callT != null && this.liveT - this.callT < 1.2) return 'again';
    this.callT = this.liveT;
    return 'ok';
  }

  // Where a receiver will be when a throw gets there, and how open he'll be.
  receiverLook(q, r) {
    const dist = Math.hypot(r.pos.x - q.pos.x, r.pos.z - q.pos.z);
    const T = dist / 19 + 0.15;
    const px = r.pos.x + r.vel.x * T, pz = r.pos.z + r.vel.z * T;
    let sep = 99;
    for (const d of this.defense) {
      if (d.down || d.engaged) continue;
      sep = Math.min(sep, Math.hypot(d.pos.x + d.vel.x * T * 0.6 - px, d.pos.z + d.vel.z * T * 0.6 - pz));
    }
    return { dist, pz, sep };
  }

  // The most open receiver, and the computer QB looks your way first.
  qbPickTarget(q, late) {
    let best = null, bestS = -1e9;
    for (const r of this.offense) {
      if (r === q || r.role === 'OL' || r.down || (r.blocker && !r.isUser) || (!r.route && !r.isUser)) continue;
      const { dist, pz, sep } = this.receiverLook(q, r);
      const gain = (this.losZ - pz) / YD;
      if (gain < -3 && !late) continue;
      const need = (r.isUser ? 1.5 : 2.2) - (late ? 0.6 : 0);
      if (sep < need) continue;
      const s = Math.min(sep, 6) + clamp(gain, -5, 30) * 0.12 + (r.isUser ? 2.2 : 0) - (dist > 40 ? 2 : 0);
      if (s > bestS) { bestS = s; best = r; }
    }
    // you're covering him and he likes the matchup (or his man has you beat): throw it up anyway
    if (this.userDef && this.userAth) {
      const jb = this.jumpBallPick(q, late, !!best);
      if (jb) { this.jumpBall = jb; return jb; }
    }
    return best;
  }

  // The receiver you're on, one on one. Once a read (and once more when nobody's open), the QB
  // decides whether to give his guy a shot over you: more likely when he's got you beat deep or
  // he's the better (bigger, surer-handed) player. Then it's a jump ball: whoever makes the play.
  jumpBallPick(q, late, haveOpen) {
    const key = haveOpen ? 'jbRolled' : 'jbRolledLate';
    if (this[key]) return null;
    const up = this.userPos(), st = this.ctx.profile.stats || {};
    let pick = null, ps = -1;
    for (const r of this.offense) {
      if (r === q || r.role === 'OL' || r.down || r.blocker || !r.route) continue;
      if (Math.hypot(r.pos.x - up.x, r.pos.z - up.z) > 3.2) continue; // you're on him
      let other = 99;
      for (const d of this.defense) if (!d.isUser && !d.down) other = Math.min(other, Math.hypot(d.pos.x - r.pos.x, d.pos.z - r.pos.z));
      if (other < 2.2) continue; // it's you and him, nobody else
      const { dist, pz } = this.receiverLook(q, r);
      const gain = (this.losZ - pz) / YD;
      if (gain < 4 || dist > 46) continue;
      const beat = up.z - r.pos.z > 0.6 ? 1 : 0; // he's past you (the offense heads toward -z)
      const mism = clamp(((r.hands || 75) - (st.hands || 75)) / 40 + ((r.scale || 1) - 1) * 4, -0.5, 1);
      const s = beat + mism + (gain > 15 ? 0.3 : 0);
      if (s > ps) { ps = s; pick = { r, beat, mism }; }
    }
    if (!pick) return null;
    this[key] = true;
    const p = haveOpen ? 0.15 + pick.beat * 0.25 + pick.mism * 0.12 : 0.45 + pick.beat * 0.3 + pick.mism * 0.1;
    return chance(clamp(p, 0.05, 0.85)) ? pick.r : null;
  }

  aiThrow(q, r, pressured, from) {
    const pos = from || new THREE.Vector3(q.pos.x, 2.0, q.pos.z - 0.2);
    const dist = Math.hypot(r.pos.x - pos.x, r.pos.z - pos.z);
    const speed = clamp(14 + dist * 0.28, 15, 24);
    const jb = r === this.jumpBall;
    const raw = v2.set(0, Math.sin(jb ? (dist > 18 ? 0.8 : 0.55) : dist > 30 ? 0.5 : 0.22), -1);
    // throw to your stand-in by where you're actually running; a jump ball goes up high and a
    // touch short, so both of them have to go get it
    const aimAt = jb ? { pos: r.pos, vel: v1.copy(r.vel).multiplyScalar(0.72) } : r;
    const vel = this.solveThrow(pos, aimAt, jb ? speed * 0.92 : speed, 26, raw, jb ? 1.05 : 0.75);
    if (!vel) return this.aiThrowAway(q);
    const acc = this.ctx.qbAccuracy || 84;
    const err = ((100 - acc) / 100) * 0.07 + (pressured ? 0.05 : 0);
    vel.applyAxisAngle(v1.set(0, 1, 0), (Math.random() - 0.5) * 2 * err);
    vel.y *= 1 + (Math.random() - 0.5) * err * 1.2;
    this.qbHolding = false; q.hasBall = false;
    this.ball.launch(pos, vel, 'qb', pressured ? 0.4 : 0.06);
    this.passThrown = true; this.throwT = this.liveT; this.throwZ = pos.z; this.forward = true;
    this.stats.att++;
    this.intended = r;
    if (r.isUser) this.ustats.targets++;
    this.noteThrow(q, r);
    this.computeBallTargets();
    this.emit('throw', { speed, ai: true, toUser: !!r.isUser, jumpBall: jb && this.userDef });
  }

  aiThrowAway(q, from) {
    const side = q.pos.x >= this.ballX ? 1 : -1;
    const pos = from || new THREE.Vector3(q.pos.x, 2.0, q.pos.z);
    const T = 1.6, tx = side * (FIELD.halfWidth + 5), tz = q.pos.z - 12 * YD;
    this.qbHolding = false; q.hasBall = false;
    this.ball.launch(pos, new THREE.Vector3((tx - pos.x) / T, (0.5 - pos.y + 0.5 * GRAVITY * T * T) / T, (tz - pos.z) / T), 'qb', 0.1);
    this.passThrown = true; this.throwT = this.liveT; this.forward = true; this.intended = null;
    this.stats.att++;
    this.computeBallTargets();
    this.emit('throw', { ai: true, away: true });
  }

  qbRun(q) {
    this.qbHolding = false; q.eyes = null;
    this.carrier = q; this.carrierT = this.liveT; q.hasBall = true;
    this.ball.carry(q);
    this.emit('qbRun');
  }

  aiHandoff(q, rb) {
    this.qbHolding = false; q.hasBall = false; q.eyes = null;
    this.handedOff = true;
    if (rb.isUser) {
      this.carrier = 'user'; this.carrierT = this.liveT;
      this.user.giveBall(); this.ball.hold();
      this.userRushing = true;
    } else {
      this.carrier = rb; this.carrierT = this.liveT; rb.hasBall = true;
      this.ball.carry(rb);
    }
    this.carrierStartZ = rb.pos.z;
    this.emit('handoff', { user: !!rb.isUser });
  }

  // Defenders (or you) getting to the computer QB in the pocket.
  checkQBSack() {
    const q = this.qb;
    for (const d of this.defense) {
      if (d.down || d.engaged || d.cooldown > 0) continue;
      const dist = Math.hypot(d.pos.x - q.pos.x, d.pos.z - q.pos.z);
      const u = this.user;
      if (d.isUser && this.hold) continue;
      if (dist > (d.isUser ? 1.25 : 0.95) && !(d.isUser && u.tackleStyle() === 'wrap' && this.userHandsOn(q))) continue;
      d.cooldown = 1.2;
      const style = d.isUser ? u.tackleStyle() : 'form';
      // you grabbed him: wrapped up, he can't throw, and he's going down unless he spins out
      if (d.isUser && style === 'wrap') return this.startHold(q, true);
      const p = d.isUser ? (u.speedNow() > 1.2 || u.gripping() ? (style === 'big' ? 0.82 : 0.9) : 0.5) : clamp(0.72 * (d.tackle / 80) * this.dmul.tackle, 0.3, 0.92);
      if (chance(p)) {
        q.knockDown(1, 9);
        d.dive = 0.5;
        if (d.isUser) { this.ustats.sacks++; this.ustats.tkl++; }
        this.emit('hit', { big: true, bigHit: style === 'big', user: !!d.isUser, sack: true });
        // a blindside shot can knock the ball loose
        if (style === 'big' && chance(0.22)) { this.qbHolding = false; return this.fumble(q, this.userPos()); }
        return this.endPlay('sack', q);
      }
      q.stumble = 0.4;
      this.emit('brokenTackle', { by: q });
    }
  }

  // The ball reaches you: catch it on offense; pick it off or knock it away on defense.
  // info (from userReach): { hands: a hand met the ball, minHand: closest a hand got (m) }
  userBallContact(a, dh, high, info = null) {
    const u = this.user, ball = this.ball, st = this.ctx.profile.stats;
    const hands = st.hands || 75;
    const xr = u.input.xr;
    const handCatch = info ? info.hands : xr && u.tryCatch(ball);
    // VR without a hand on it: a body catch, likelier the closer your hands got
    const reachK = !xr ? 1 : !info ? 0.55 : info.minHand < 0.6 ? 0.75 : info.minHand < 1.0 ? 0.35 : 0.1;
    if (a.side === 0) {
      let contest = 1;
      for (const d of this.defense) if (!d.down && !d.isUser && d.pos.distanceTo(a.pos) < 1.3) contest = 0.7;
      const p = clamp((0.35 + hands / 100 * 0.6 - dh * 0.25) * contest * (high ? 0.85 : 1), 0.15, 0.96);
      if ((handCatch && chance(0.5 + p * 0.5)) || chance(p * reachK)) { this.userCatch(a); return true; }
      if (contest < 1 && chance(0.3)) { this.tip(a); return true; }
      // only your drop if it got to you
      if (handCatch || !info || (xr ? info.minHand < 0.6 : dh < 0.8)) this.emit('drop', { by: a, user: true });
      return false;
    }
    const pInt = clamp(0.18 + hands / 100 * 0.35 - dh * 0.2, 0.08, 0.6) * (xr && info && !info.hands ? Math.min(1, reachK + 0.05) : 1);
    if ((handCatch && chance(0.75)) || chance(pInt)) {
      this.intercept(a);
      this.carrier = 'user'; u.giveBall(); this.ball.hold();
      this.userInt = true; this.ustats.ints++;
      return true;
    }
    if (dh < 1.05 && chance(0.6)) { this.ustats.pbu++; this.tip(a); this.emit('pbu'); return true; }
    return false;
  }

  // The ball's flight past you, followed every frame. Your hands get the whole pass through your
  // reach to find it, not one look when it first comes near: an over-the-shoulder ball comes from
  // behind you and only gets to your hands at the very end. Returns a contact to resolve, or null.
  userReach(ball) {
    const a = this.userAth, u = this.user;
    if (!a || a.down || a.triedCatch || a === this.lastTipper || u.hasBall) { this.uw = null; return null; }
    const xr = u.input.xr, b = ball.pos;
    const dh = Math.hypot(b.x - a.pos.x, b.z - a.pos.z);
    const top = 2.25 * a.scale + (a.side === 0 ? 0.55 : 0.45) + (u.jumpY || 0);
    let w = this.uw;
    if (w && ball.airTime < w.at) w = this.uw = null; // a new flight (tipped, rethrown)
    if (!(dh <= 1.6 && b.y >= 0.2 && b.y <= top)) {
      if (!w) return null;
      this.uw = null; // it went by
      if (w.minDh > 1.15) return null;
      a.triedCatch = true;
      return { dh: w.minDh, high: w.high, hands: false, minHand: w.minHand };
    }
    if (!w) w = this.uw = { minDh: 9, minHand: 9, high: false, px: b.x, py: b.y, pz: b.z, at: 0 };
    w.at = ball.airTime;
    if (dh < w.minDh) { w.minDh = dh; w.high = b.y > 2.2 * a.scale; }
    if (xr) {
      // either hand anywhere along the ball's path since last frame (a fast ball can't skip past)
      for (const k of ['left', 'right']) {
        const h = u.input.hands[k];
        if (!h.connected) continue;
        const d = segDist(h.pos, w.px, w.py, w.pz, b.x, b.y, b.z);
        if (d < w.minHand) w.minHand = d;
        if (d < (h.held('grip') || h.held('trigger') ? 0.44 : 0.34)) {
          this.uw = null; a.triedCatch = true;
          u.ballHand = k; u.input.pulse(k, 0.8, 90);
          return { dh: Math.min(dh, 0.6), high: b.y > 2.2 * a.scale, hands: true, minHand: d };
        }
      }
      // Over the shoulder: a ball dropping in from behind while your hands are up (above your chin,
      // or grip / trigger held) comes down past your helmet into them. Reaching up behind your head
      // is where headset cameras lose the controllers, so it's your upper body (helmet to chest)
      // the ball has to find.
      const L = u.input.hands.left, R = u.input.hands.right;
      const up = [L, R].some((h) => h.connected && (h.pos.y > u.head.y - 0.25 || h.held('grip') || h.held('trigger')));
      const v = ball.vel, vl = Math.hypot(v.x, v.z) || 1;
      const behind = (v.x * Math.sin(u.runYaw) + v.z * Math.cos(u.runYaw)) / vl > 0.35 && v.y < 0;
      if (up && behind) {
        let hd = 9;
        for (let dy = 0; dy <= 0.66; dy += 0.22) { // helmet, chin, shoulders, chest
          tmpV.set(u.head.x, u.head.y - dy, u.head.z);
          hd = Math.min(hd, segDist(tmpV, w.px, w.py, w.pz, b.x, b.y, b.z));
        }
        if (hd < 0.5) {
          const k = [L, R].reduce((p, h) => (h.connected && (!p || h.pos.y > p.pos.y) ? h : p), null);
          const kn = k === L ? 'left' : 'right';
          this.uw = null; a.triedCatch = true;
          u.ballHand = kn; u.input.pulse(kn, 0.8, 90);
          return { dh: Math.min(dh, 0.6), high: b.y > 2.2 * a.scale, hands: true, minHand: hd, shoulder: true };
        }
      }
      // well past you and moving away: it's gone
      if (dh > w.minDh + 0.7 && w.minDh <= 1.15) { this.uw = null; a.triedCatch = true; return { dh: w.minDh, high: w.high, hands: false, minHand: w.minHand }; }
    } else if ((dh > w.minDh + 0.05 || dh < 0.3) && w.minDh <= 1.15) {
      // no hands to track: it's as close as it gets
      this.uw = null; a.triedCatch = true;
      return { dh: w.minDh, high: w.high, hands: false, minHand: w.minDh };
    }
    w.px = b.x; w.py = b.y; w.pz = b.z;
    return null;
  }

  // A defender trailing the man the ball is going to, running the same way it's flying: his back
  // is to the ball.
  trailing(d) {
    const it = this.intended, v = this.ball.vel;
    if (!it || it === d || it.side !== 0 || it.down) return false;
    const bl = Math.hypot(v.x, v.z) || 1, bx = v.x / bl, bz = v.z / bl;
    const ahead = (it.pos.x - d.pos.x) * bx + (it.pos.z - d.pos.z) * bz;
    const gap = Math.hypot(it.pos.x - d.pos.x, it.pos.z - d.pos.z);
    return ahead > 0.4 && gap < 3.5 && d.vel.x * bx + d.vel.z * bz > 2;
  }

  // In bounds? A catch needs a foot down inside the sideline and in front of the end line.
  inBounds(x, z) { return Math.abs(x) <= FIELD.halfWidth && z >= -FIELD.backZ && z <= FIELD.backZ; }

  // How far inside the nearest boundary you are (sideline or the back of the end zone). < 0 = out.
  edgeIn(x, z) { return Math.min(FIELD.halfWidth - Math.abs(x), z + FIELD.backZ); }

  userCatch(a) {
    const u = this.user;
    const up = this.userPos();
    // a catch right on the boundary: the match runs a slow-motion toe-tap moment
    const edge = this.edgeIn(up.x, up.z);
    if (this.ctx.settings.toeTap !== false && !this.toeTapUsed && edge > -1.0 && edge < 0.9) {
      this.toeTapUsed = true;
      this.ball.hold(); u.giveBall();
      this.toeTap = { a, edge, endZone: up.z <= -FIELD.goalZ };
      this.emit('toeTap', this.toeTap);
      return;
    }
    if (!this.inBounds(up.x, up.z)) {
      this.emit('drop', { by: a, user: true, oob: true });
      return this.endPlay('incomplete', null, 'OUT OF BOUNDS \u00b7 INCOMPLETE');
    }
    this.completeUserCatch(a);
  }

  // The toe-tap moment is over: feet in (the catch counts) or not (incomplete).
  finishToeTap(ok) {
    const tt = this.toeTap; if (!tt || this.phase !== 'live') return;
    this.toeTap = null;
    const u = this.user, up = this.userPos();
    if (!ok) {
      u.takeBall(); this.ball.launch(v1.set(up.x, 0.9, up.z), v2.set(u.fwd.x * 2, 1.5, u.fwd.z * 2), null);
      this.emit('drop', { by: tt.a, user: true, oob: true });
      return this.endPlay('incomplete', null, 'OUT OF BOUNDS \u00b7 INCOMPLETE');
    }
    this.ball.hold(); u.giveBall();
    this.completeUserCatch(tt.a, true);
    // feet down in, then the momentum takes you out: the play is over right there
    if (tt.edge < 0.45) return this.endPlay(tt.endZone ? 'td' : 'oob', 'user');
  }

  completeUserCatch(a, toe = false) {
    const u = this.user;
    this.ball.hold();
    u.giveBall();
    this.carrier = 'user'; this.carrierT = this.liveT;
    this.lastCatcher = a; this.userCaught = true; this.toeTapCatch = toe;
    this.catchZ = this.userPos().z;
    this.stats.comp++;
    this.ustats.rec++;
    this.emit('catch', { by: a, user: true, air: yardOfZ(this.catchZ) - this.losYard });
  }

  resolveSpacing() {
    // Bodies are solid: shoulder pads stop at shoulder pads. Each player is a circle sized to
    // their frame (linemen are wide), heavier players give less ground, and closing speed into
    // someone is soaked up so they lean on each other instead of sliding through.
    const A = this.athletes;
    const up = this.userPos();
    const rad = (a) => 0.31 * (a.width || 1) * (a.scale || 1);
    for (const a of A) {
      if (a.down || a === this.wrapper || a.isUser) continue;
      const dx = a.pos.x - up.x, dz = a.pos.z - up.z, d2 = dx * dx + dz * dz, min = rad(a) + 0.3;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
        a.pos.x = up.x + nx * min; a.pos.z = up.z + nz * min;
        const vn = a.vel.x * nx + a.vel.z * nz;
        if (vn < 0) { a.vel.x -= vn * nx; a.vel.z -= vn * nz; }
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < A.length; i++) {
        const a = A[i]; if (a.down) continue;
        const ra = rad(a), ma = a.isUser ? 1e6 : ra * ra * (a.strength || 75);
        for (let j = i + 1; j < A.length; j++) {
          const b = A[j]; if (b.down) continue;
          const rb = rad(b);
          // locked in a block: hands on each other's chests, pads close but never through
          const min = a.engaged === b ? (ra + rb) * 0.86 : ra + rb;
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 >= min * min || d2 < 1e-6) continue;
          const mb = b.isUser ? 1e6 : rb * rb * (b.strength || 75);
          const wa = a.isUser ? 0 : b.isUser ? 1 : mb / (ma + mb), wb = b.isUser ? 0 : a.isUser ? 1 : ma / (ma + mb);
          const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, over = min - d;
          a.pos.x -= nx * over * wa; a.pos.z -= nz * over * wa;
          b.pos.x += nx * over * wb; b.pos.z += nz * over * wb;
          const rvn = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
          if (rvn < 0) {
            a.vel.x += nx * rvn * wa; a.vel.z += nz * rvn * wa;
            b.vel.x -= nx * rvn * wb; b.vel.z -= nz * rvn * wb;
          }
        }
      }
    }
  }

  checkUser(dt) {
    const user = this.user;
    const up = this.userPos();
    const isReturn = this.kind !== 'scrimmage';
    if (this.toeTap) return; // frozen in the toe-tap moment

    // Handoffs on run plays
    if (!isReturn && this.userQB && user.hasBall && !this.handedOff && !this.passThrown && (this.play.type === 'run' || this.play.type === 'option')) {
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
      if (th && !isReturn && !this.userQB) {
        if (this.carrier === 'user') user.giveBall(); // runners don't pass here
      } else if (th && !isReturn) {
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
    if (user.hasBall && this.userDef) {
      // your interception return runs the other way
      if (up.z >= FIELD.goalZ) return this.endPlay('pick6', 'user');
      if (Math.abs(up.x) > FIELD.halfWidth + 0.2) return this.endPlay('int', 'user');
    } else if (user.hasBall) {
      if (Math.abs(up.x) > FIELD.halfWidth + 0.2 || up.z < -FIELD.backZ) return this.endPlay(up.z <= -FIELD.goalZ && Math.abs(up.x) <= FIELD.halfWidth + 0.2 ? 'td' : 'oob', 'user');
      if (up.z <= -FIELD.goalZ && (this.crossedLOS || isReturn)) return this.endPlay('td', 'user');
      if (up.z > FIELD.backZ + 0.3 && !isReturn) return this.endPlay('safety', 'user');
    }

    // Defenders reaching you
    if (user.hasBall && !user.isDown()) {
      for (const d of this.foesOfUser()) {
        if (d.down || d.engaged || d.cooldown > 0 || d.isUser) continue;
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
      this.userBreaks = (this.userBreaks || 0) + 1;
      this.emit('brokeSack', { sack: !this.crossedLOS && !isReturn && up.z > this.losZ, by: d });
    } else if (w === 'down') {
      const behind = !isReturn && this.userQB && !this.crossedLOS && up.z > this.losZ;
      if (this.wrapper) this.emit('tackledUser', { by: this.wrapper });
      this.wrapper = null;
      return this.endPlay(behind ? 'sack' : 'tackle', 'user');
    }
    // carry a slowed wrap: other defenders piling on make it harder
    if (user.isWrapped()) {
      for (const d of this.foesOfUser()) {
        if (d.isUser || d === this.wrapper || d.down || d.engaged || d.cooldown > 0) continue;
        if (Math.hypot(d.pos.x - up.x, d.pos.z - up.z) < 1.1) { d.cooldown = 3; user.addWrapLoad(0.5); this.emit('hit', { big: false }); }
      }
    }
    // stats
    if (this.carrier === 'user' && !isReturn && !this.userDef) this.maxRunYards = Math.max(this.maxRunYards || 0, yardOfZ(up.z) - this.losYard);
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
      return this.emit('evade', { move: 'spin', by: d });
    }
    // Juke: he bites on the fake
    if (user.moveActive('juke') && chance(0.4 + ag * 0.5 - (diffMul - 1) * 0.5)) {
      d.dive = 0.6; d.vel.multiplyScalar(1.4); d.knockDown(1, 1.4);
      return this.emit('evade', { move: 'juke', by: d });
    }
    // Hurdle: he went low, you went high
    if (user.airborne() && chance(0.55 + ag * 0.3)) {
      d.dive = 0.6; d.knockDown(1, 1.6);
      return this.emit('evade', { move: 'hurdle', by: d });
    }
    // Stiff arm
    const sa = user.stiffArmAt();
    if (sa && Math.hypot(sa.x - d.pos.x, sa.z - d.pos.z) < 1.4 && chance(0.4 + str * 0.45 - (d.strength - 75) / 200)) {
      d.vel.x += nx * 3; d.vel.z += nz * 3; d.knockDown(1, 2.0);
      return this.emit('evade', { move: 'stiff', by: d });
    }
    // Truck: lower your shoulder into him
    if (user.moveActive('truck') && inFront) {
      const win = chance(0.25 + str * 0.6 + user.speedNow() * 0.02 - (d.strength - 70) / 160 - (diffMul - 1) * 0.5);
      if (win) {
        d.vel.x = nx * 4; d.vel.z = nz * 4; d.knockDown(-1, 2.5);
        user.stumble(0.35);
        return this.emit('evade', { move: 'truck', by: d });
      }
    }
    const behind = (nx * user.fwd.x + nz * user.fwd.z) < -0.4; // blindside
    const isReturn = this.kind !== 'scrimmage';
    const sackSpot = !isReturn && this.userQB && !this.crossedLOS && this.userPos().z > this.losZ;
    // A big hit: a tackler arriving at full speed (worst from the blind side) puts you down on
    // the spot. No shaking out of that one.
    const closing = d.speed() + Math.max(0, -(nx * user.locoVel.x + nz * user.locoVel.z)) * 0.5;
    const pBig = clamp((closing - 4.2) * 0.2 + (d.tackle - 70) / 120 + (behind ? 0.35 : 0) - str * 0.3 + (diffMul - 1) * 0.6, 0, 0.85);
    if (closing > 4.8 && chance(pBig)) {
      d.vel.multiplyScalar(0.3);
      user.goDown();
      this.bigHit = true;
      this.emit('hit', { big: true, bigHit: true, onUser: true });
      this.emit('tackledUser', { by: d, big: true });
      return this.endPlay(sackSpot ? 'sack' : 'tackle', 'user');
    }
    // Otherwise he wraps you up. Shaking gives you a chance, never a sure thing: your strength
    // against his tackling, worse from behind, and each tackle you already broke on this play
    // makes the next one harder (pile-ons cut it further, see addWrapLoad).
    this.userBreaks = this.userBreaks || 0;
    const odds = clamp((0.12 + str * 0.4 - (d.tackle - 70) / 90 - (diffMul - 1) * 0.8 - (behind ? 0.15 : 0)) * Math.pow(0.55, this.userBreaks), 0.04, 0.6);
    const need = clamp(1.4 + (d.tackle - 70) / 50 + (diffMul - 1) * 1.2 - str * 0.5 + (behind ? 0.5 : 0) + this.userBreaks * 0.4, 0.8, 3);
    const window = clamp(0.8 + str * 0.5 - (behind ? 0.3 : 0), 0.55, 1.3);
    this.wrapper = d;
    d.vel.set(0, 0, 0);
    user.beginWrap(need, window, nx, nz, odds);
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
  solveThrow(pos, r, speed, maxSpeed, raw, maxHigh = 1.1) {
    let t = Math.hypot(r.pos.x - pos.x, r.pos.z - pos.z) / speed;
    let aim = null;
    const rawPitch = Math.atan2(raw.y, Math.hypot(raw.x, raw.z));
    for (let it = 0; it < 4; it++) {
      // receivers turn upfield at the sideline, so never lead them out of bounds
      // ...nor past the back of the end zone
      const px = clamp(r.pos.x + r.vel.x * t, -FIELD.halfWidth + 1.5, FIELD.halfWidth - 1.5), pz = Math.max(-FIELD.backZ + END_ROOM, r.pos.z + r.vel.z * t);
      const dx = px - pos.x, dz = pz - pos.z, D = Math.hypot(dx, dz);
      const h = 1.45 - pos.y;
      let s = speed;
      let low = launchAngle(s, D, h, GRAVITY, true), high = launchAngle(s, D, h, GRAVITY, false);
      while (low === null && s < maxSpeed) { s += 1; low = launchAngle(s, D, h, GRAVITY, true); high = launchAngle(s, D, h, GRAVITY, false); }
      if (low === null) return null;
      const ang = (high !== null && Math.abs(rawPitch - high) < Math.abs(rawPitch - low) && high < maxHigh) ? high : low;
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
      a.canReach = false; if (!(this.tipN >= 3)) a.triedCatch = false;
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
      if (this.kind !== 'scrimmage' || this.loose) return;
      // catches / interceptions / deflections
      if (ball.airTime < 0.12) return;
      if (this.userDef && this.user.swatting() && this.userSwat()) return;
      // you: the ball is followed all the way through your reach (userReach)
      const ur = this.userReach(ball);
      if (ur && this.userBallContact(this.userAth, ur.dh, ur.high, ur)) return;
      const cand = [];
      for (const a of this.athletes) {
        if (a.isUser || a.down || a.triedCatch || a.role === 'OL' || a === this.lastTipper) continue;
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
        if (a === this.qb && !this.qbHolding) continue;
        if (a.side === 0) {
          let contest = 1;
          for (const d of this.defense) if (!d.down && d.pos.distanceTo(a.pos) < (d.isUser ? 1.5 : 1.3)) contest = Math.min(contest, d.isUser ? 0.45 : 0.55);
          const p = clamp((a.hands / 100) * this.dmul.catch * (1.05 - dh * 0.25) * (sp > 25 ? 0.85 : 1) * (high ? 0.85 : 1) * contest + 0.08, 0.05, 0.98);
          if (chance(p)) return this.completeCatch(a, high);
          if (contest < 1 && chance(0.35)) return this.tip(a);
          this.emit('drop', { by: a });
        } else {
          // trailing the receiver with his back to the ball, he never sees it coming over his shoulder
          const blind = this.trailing(a) ? 0.35 : 1;
          const p = clamp((a.hands / 100) * 0.4 * this.dmul.int * (1 - dh * 0.4) * (a === this.closestDef() ? 1 : 0.8) * blind, 0.02, 0.7);
          if (chance(p)) return this.intercept(a);
          if (chance(blind < 1 ? 0.2 : 0.45)) return this.tip(a);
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

  // You swing at the ball (B / E, or a hard hand swipe in VR): knock it down, never pick it.
  userSwat() {
    const u = this.user, b = this.ball, up = this.userPos();
    const sw = u.swipe.t > 0;
    const hx = sw ? u.swipe.x : up.x, hz = sw ? u.swipe.z : up.z;
    const dh = Math.hypot(b.pos.x - hx, b.pos.z - hz);
    const top = u.head.y + 0.8 + (u.jumpY || 0);
    if (this.swatted || dh > (sw ? 0.6 : 1.55) || b.pos.y < 0.3 || b.pos.y > top || (sw && Math.abs(b.pos.y - u.swipe.y) > 0.65)) { this.swatDh = 99; return false; }
    // wait for the ball to get as close as it's going to (or right on you) before the hand meets it
    const prev = this.swatDh ?? 99; this.swatDh = dh;
    if (!sw && dh > 0.75 && dh <= prev) return false;
    u.moves.swat = 0; u.swipe.t = 0; // one swing, one chance
    const p = sw ? 0.92 : clamp(0.97 - dh * 0.3, 0.5, 0.92);
    if (!chance(p)) { this.emit('swatMiss'); return false; }
    this.ustats.pbu++; this.swatted = true;
    this.tip(this.userAth, true);
    this.emit('pbu', { swat: true });
    return true;
  }

  tip(a, swat = false) {
    const b = this.ball;
    b.vel.x = b.vel.x * 0.25 + (Math.random() - 0.5) * 3;
    b.vel.z = b.vel.z * 0.25 + (Math.random() - 0.5) * 3;
    b.vel.y = swat ? rand(-2, 0.8) : Math.abs(b.vel.y) * 0.3 + rand(2, 4.5); // a swat drives it into the turf
    this.lastTipper = a;
    // a ball batted around three times just falls: nobody gets another try at it
    this.tipN = (this.tipN || 0) + 1;
    if (this.tipN < 3) for (const x of this.athletes) x.triedCatch = false;
    this.computeBallTargets();
    this.emit('tip', { by: a });
  }

  completeCatch(a, high) {
    if (!this.inBounds(a.pos.x, a.pos.z)) return this.endPlay('incomplete', null, 'OUT OF BOUNDS \u00b7 INCOMPLETE');
    this.ball.carry(a);
    a.hasBall = true;
    this.carrier = a; this.carrierT = this.liveT;
    this.lastCatcher = a;
    this.catchZ = a.pos.z;
    if (this.g) { this.g.catchX = a.pos.x; this.g.catchZ = a.pos.z; }
    a.mode = 'catch'; a.catchT = 0.32;
    // a catch on the sideline: drag the toes to stay in
    a.toeTap = Math.abs(a.pos.x) > FIELD.halfWidth - 1.4 ? 0.5 : 0;
    if (high) a.pos.y = 0;
    this.stats.comp++;
    const up = this.userPos();
    const overYou = this.userDef && this.jumpBall === a && Math.hypot(up.x - a.pos.x, up.z - a.pos.z) < 2;
    this.emit('catch', { by: a, air: yardOfZ(a.pos.z) - this.losYard, overYou });
  }

  intercept(d) {
    this.ball.carry(d);
    d.hasBall = true;
    this.carrier = d; this.carrierT = this.liveT;
    this.stats.ints++;
    d.mode = 'carry';
    this.emit('int', { by: d, user: !!d.isUser });
  }

  // Ball landed (wired by the match through ball.onGround)
  ballGrounded() {
    if (this.phase !== 'live' || this.loose) return;
    if (this.kind !== 'scrimmage') return;
    if (this.passThrown && !this.carrier) this.endPlay('incomplete', null);
  }

  // ---------- end of play ----------
  endPlay(type, who, note = null) {
    if (this.qbThrow && !this.qbThrow.released) { this.qbThrow = null; if (this.qb) { this.qb.throwK = 0; this.qb.eyes = null; } }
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
          r.endYard = this.losYard; r.clockStops = true; r.text = note || 'INCOMPLETE'; break;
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
      if (((who && who.side === 1) || (who === 'user' && this.userDef)) && type !== 'pick6') { r.type = 'int'; r.text = 'INTERCEPTED'; r.endYard = clamp(endYard, 0.5, 99.5); r.clockStops = true; }
      // brought down in your own end zone = safety
      if ((r.type === 'sack' || r.type === 'tackle' || r.type === 'oob') && ((who === 'user' && !this.userDef) || (who && who === this.qb)) && endYard <= 0) { r.type = 'safety'; r.endYard = 0; r.text = 'SAFETY'; r.clockStops = true; }
      if (r.type === 'tackle' || r.type === 'oob' || r.type === 'sack' || r.type === 'td') {
        r.gained = r.endYard - this.losYard;
        if (this.passThrown && this.userCaught && this.carrier === 'user') {
          this.stats.passYds += r.gained; this.ustats.recYds += r.gained;
          if (r.type === 'td') { this.stats.passTD++; this.ustats.recTD++; }
          r.text = r.type === 'td' ? 'TOUCHDOWN!' : `${Math.round(r.gained)} YD CATCH`;
        } else if (this.userRushing && this.carrier === 'user') {
          this.stats.rushYds += r.gained; this.ustats.rushYds += r.gained; this.ustats.car++;
          if (r.type === 'td') { this.stats.rushTD++; this.ustats.rushTD++; }
          if (r.type === 'tackle') r.text = r.gained >= 0 ? `${Math.round(r.gained)} YD RUN` : `LOSS OF ${Math.round(-r.gained)}`;
        } else if (this.passThrown && this.lastCatcher && this.carrier === this.lastCatcher) {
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
    if (this.fumbled && !isReturn && r.type !== 'incomplete') {
      r.fumble = true; r.big = true;
      if (r.type === 'int') r.text = 'FUMBLE RECOVERED';
      else if (r.type !== 'td' && r.type !== 'safety' && r.type !== 'pick6') r.text = 'FUMBLE \u00b7 OFFENSE KEEPS IT';
    }
    if (r.type === 'safety' || r.type === 'pick6') r.big = true;
    if (this.toeTapCatch && (r.type === 'oob' || r.type === 'td' || r.type === 'tackle')) {
      r.toeTap = true; r.big = true;
      if (r.type === 'oob') r.text = `${Math.round(r.gained)} YD CATCH \u00b7 TOE TAP`;
    }
    r.bigHit = !!this.bigHit;
    r.drop = this.closeDrop || null; r.pbu = !!this.closePbu;
    if (this.fumbled) r.fumbleYard = this.fumbleYard;
    r.ustats = this.ustats;
    r.userRole = this.role;
    if (!isReturn) r.facts = this.gradeFacts(r);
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

