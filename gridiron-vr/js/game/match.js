// A full game: coin toss, kickoffs, your drives play-by-play in first person,
// simulated opponent drives, scoring, clock, quarters, halftime, overtime, final.
import * as THREE from 'three';
import { Play } from './play.js';
import { AssignmentView } from './assign.js';
import { simDrive, simPunt, fgChance } from './sim.js';
import { goalMet } from './rtg.js';
import { gradeSnap, filmScore, letter as gradeLetter } from './grade.js';
import { Scout } from './scout.js';
import { DIFFICULTY, COVERAGES, COVERAGE_LABEL, PLAYS, WEATHER_LABEL, DEF_SLOTS, teamName } from './data.js';
import { YD, FIELD, zOfYard, clamp, rand, chance, downText, spotText } from '../core/util.js';

const MOVE_LABEL = { juke: 'JUKE!', spin: 'SPIN MOVE!', truck: 'TRUCKED HIM!', stiff: 'STIFF ARM!', hurdle: 'HURDLE!' };

export class Match {
  constructor(app, cfg) {
    this.app = app;
    this.cfg = cfg;
    this.mode = cfg.mode; // exhibition | season | practice
    this.userTeam = cfg.user; this.oppTeam = cfg.opp;
    this.diffKey = cfg.difficulty || 'pro';
    this.diff = DIFFICULTY[this.diffKey];
    this.score = { user: 0, opp: 0 };
    this.quarter = 1;
    this.clock = 900;
    this.scale = 900 / ((cfg.quarterMin || 3) * 60);
    this.los = 25; this.ballX = 0; this.down = 1; this.fd = 35;
    this.state = 'intro';
    this.timers = [];
    this.play = null;
    this.paused = false;
    this.scout = new Scout(); // the other team watching your habits
    this.grades = [];         // every snap's grade (grade.js)
    this.gstats = { att: 0, comp: 0, passYds: 0, passTD: 0, ints: 0, rushYds: 0, rushTD: 0, sacks: 0, longPass: 0, longRun: 0, jukes: 0, spins: 0, trucks: 0, stiffArms: 0, brokenSacks: 0 };
    this.twoPoint = false;
    this.assign = new AssignmentView(app.scene);
    this.message = null;
    this.practice = this.mode === 'practice';
    // Play Now / season: play defense too when they have the ball (Settings → game setup)
    this.defSlot = DEF_SLOTS.includes(app.settings.playDefense) ? app.settings.playDefense : null;
    this.bothSides = !!this.defSlot && !this.practice && !cfg.rtg;
    this.practiceSpot = 25;
    this.practiceCov = 'random';
    this.lastPlay = null;
    this.otPossession = 0;
    this.finished = false;
    this.playLog = [];
    // Road to Glory: { pos, role: QB | RB | WR | DEF, slot }. Your own stat line lives in rstats.
    this.rtg = cfg.rtg || null;
    this.role = this.rtg ? this.rtg.role : 'QB';
    this.onDefense = false;
    this.rstats = { att: 0, comp: 0, passYds: 0, passTD: 0, ints: 0, car: 0, rushYds: 0, rushTD: 0, rec: 0, recYds: 0, recTD: 0, tkl: 0, sacks: 0, defInt: 0, pbu: 0, long: 0 };
    // Road to Glory: this week's goals ({ stat|final, n, text }), checked off as you play
    this.goals = cfg.rtg && cfg.rtg.goals ? cfg.rtg.goals.map((G) => ({ ...G, done: false })) : null;
  }

  // ---------- utilities ----------
  after(t, fn) { this.timers.push({ t, fn }); }
  // Road to Glory backups watch from the sideline until the coach puts them in.
  benched() { return !!(this.rtg && this.rtg.enterQ > 1 && this.quarter < this.rtg.enterQ && !this.practice); }
  // A simulated drive's summary panel. Skipping on the bench runs the drives straight through.
  driveSummary(d) {
    const bench = this.benched();
    if (bench && this.fastBench) {
      this.hud.toast(`${d.team.name.toUpperCase()}: ${({ td: 'TOUCHDOWN', fg: 'FIELD GOAL', punt: 'PUNT', int: 'INTERCEPTION', fumble: 'FUMBLE', downs: 'DOWNS', missfg: 'MISSED FG', safety: 'SAFETY', half: 'END OF HALF' })[d.res.result] || d.res.result.toUpperCase()}`,
        `${this.userTeam.id} ${this.score.user} - ${this.oppTeam.id} ${this.score.opp}`, '#9aa3b2', 0.9);
      this.after(0.5, d.onContinue);
      return;
    }
    this.app.screens.open('oppDrive', {
      ...d, bench: this.benchNote(),
      scoreLine: () => `${this.userTeam.id} ${this.score.user}  -  ${this.oppTeam.id} ${this.score.opp}`,
      onSkip: bench ? () => { this.fastBench = true; d.onContinue(); } : null,
    });
  }

  benchNote() {
    if (!this.benched()) return null;
    return `${this.rtg.depth || 'Backup'}: you're on the sideline. Coach puts you in for the ${this.rtg.enterQ >= 4 ? '4th quarter' : 'second half'}.`;
  }
  // the first snap you're cleared to play: tell you
  checkSubIn() {
    if (!this.rtg || !(this.rtg.enterQ > 1) || this.subbedIn || this.benched()) return;
    this.subbedIn = true;
    this.hud.toast("YOU'RE IN!", 'Coach is putting you in. Make it count.', '#38d996', 3);
    this.audio.cheer(0.5, 2);
  }
  get user() { return this.app.user; }
  get hud() { return this.app.hud; }
  get audio() { return this.app.audio; }
  get crowd() { return this.app.stadium.crowd; }
  isHomeUser() { return this.cfg.userHome !== false; }

  // ---- stadium sound between plays: the band, chants, people talking, players talking ----
  betweenPlays(onOffense) {
    const m = this.audio.music;
    if (!m || this.practice) return;
    m.setChatter(0.6);
    m.setFieldChatter(onOffense ? 'offense' : 'defense');
    if (this.audio.vol.music > 0 && !m.playing) m.play(!onOffense && chance(0.35) ? 'stand' : 'cadence');
    const home = this.isHomeUser();
    // the home crowd gets loud when the visitors have the ball, and quiet for its own offense
    if (onOffense && !home && chance(0.55)) this.after(rand(0.5, 2), () => m.startChant('defense', 4, 0.5));
    else if (!onOffense && home && chance(0.75)) this.after(rand(0.5, 2), () => m.startChant('defense', 5, 0.55));
    else if (!onOffense && !home && chance(0.3)) this.after(rand(1, 3), () => m.startChant('letsgo', 3, 0.35));
  }

  atSnap() {
    const m = this.audio.music;
    if (!m) return;
    m.stop(0.6); m.stopChant(0.4);
    m.setFieldChatter(null); m.setChatter(0.25);
  }

  transition(fn, hold = 0.35) {
    this.hud.fadeTo(1);
    this.after(0.3, () => { fn(); this.after(hold, () => this.hud.fadeTo(0)); });
  }

  board(extra = {}) {
    const home = this.isHomeUser() ? this.userTeam : this.oppTeam;
    const away = this.isHomeUser() ? this.oppTeam : this.userTeam;
    const s = {
      home, away,
      homeScore: this.isHomeUser() ? this.score.user : this.score.opp,
      awayScore: this.isHomeUser() ? this.score.opp : this.score.user,
      quarter: this.quarter, clock: this.clock,
      quarterLabel: this.practice ? 'PRACTICE' : this.quarter > 4 ? 'OVERTIME' : undefined,
      clockText: this.practice ? '--:--' : undefined,
      poss: this.state === 'opp' || this.onDefense ? (this.isHomeUser() ? 'away' : 'home') : (this.isHomeUser() ? 'home' : 'away'),
      down: this.state === 'call' || this.state === 'presnap' ? this.down : 0,
      downText: downText(this.down, this.fd - this.los, this.los),
      yardLine: this.los,
      possName: (this.onDefense ? this.oppTeam : this.userTeam).name.toUpperCase(),
      message: this.message && this.message.until > this.app.time ? this.message : null,
      attendance: this.app.stadium.fanCount,
      noise: this.state === 'opp',
      ...extra,
    };
    this.app.setBoard(s);
  }

  flashBoard(text, sub = '', color = '#ff5a1f', dur = 4) {
    this.message = { text, sub, color, until: this.app.time + dur };
    this.board();
  }

  wrist() {
    if (this.practice) {
      this.hud.setWrist({ practice: true, title: 'PRACTICE', line1: `${downText(this.down, this.fd - this.los, this.los)} · ${spotText(this.los)}`, line2: `${this.gstats.comp}/${this.gstats.att}  ${Math.round(this.gstats.passYds)} YDS` });
      return;
    }
    this.hud.setWrist({
      userAbbr: this.userTeam.id, oppAbbr: this.oppTeam.id, userScore: this.score.user, oppScore: this.score.opp,
      userColor: this.userTeam.primary, oppColor: this.oppTeam.primary, userTeam: this.userTeam, oppTeam: this.oppTeam,
      quarter: this.quarter, clock: Math.ceil(this.clock),
      downText: this.state === 'opp' ? `${this.oppTeam.id} BALL` : `${this.onDefense ? this.oppTeam.id + ' · ' : ''}${downText(this.down, this.fd - this.los, this.los)}`,
    });
  }

  // ---------- flow ----------
  start() {
    const app = this.app;
    this.user.placeAt(0, 0, 0);
    this.board({ idleText: `${this.oppTeam.name.toUpperCase()} @ ${this.isHomeUser() ? this.userTeam.name.toUpperCase() : this.oppTeam.name.toUpperCase()}`, idleSub: (this.isHomeUser() ? this.userTeam : this.oppTeam).stadium.toUpperCase() });
    if (this.practice) {
      this.hud.toast('PRACTICE', 'No clock. Run any play, any time.', '#38d996', 2.5);
      this.after(0.6, () => this.setupDrive(this.practiceSpot, 'call'));
      return;
    }
    // Intro: fireworks, horn, crowd
    app.fx.fireworks([this.userTeam.primary, this.userTeam.secondary, 0xffffff], 5);
    this.crowd.cheer(1, 0.3, 5);
    this.audio.cheer(1, 5);
    this.audio.horn();
    if (this.audio.music && this.audio.vol.music > 0) this.after(1.2, () => this.audio.music.play('fight', { once: true, vol: 0.9 }));
    this.hud.toast('GAME DAY', `${teamName(this.userTeam)} vs ${teamName(this.oppTeam)}`, '#ff5a1f', 3.5);
    this.flashBoard('GAME DAY', `${this.app.stadium.fanCount.toLocaleString('en-US')} FANS IN THE HOUSE`, '#ff5a1f', 4);
    const entry = this.tradition('entry', 3.6);
    if (this.benched()) this.after(entry ? 7.2 : 4, () => this.hud.toast('ON THE SIDELINE', this.benchNote(), '#9aa3b2', 3.5));
    this.after(entry ? 7 : 3.8, () => this.coinToss());
  }

  // Game-day traditions from the home team's card: the crowd's entry, 3rd-down and touchdown rituals.
  // homeUser: whose crowd it is (true = the user's team is home); only that crowd does it.
  tradition(kind, delay = 0, homeUser = null) {
    if (this.practice || (homeUser !== null && homeUser !== this.isHomeUser())) return false;
    const home = this.isHomeUser() ? this.userTeam : this.oppTeam;
    const t = home.traditions && home.traditions[kind];
    if (!t) return false;
    const label = { entry: 'GAME DAY TRADITION', third: '3RD DOWN TRADITION', td: 'TOUCHDOWN TRADITION' }[kind];
    this.after(delay, () => {
      this.hud.toast(label, t, '#' + (home.secondary >>> 0).toString(16).padStart(6, '0'), 3.2);
      this.crowd.cheer(kind === 'third' ? 0.7 : 1, null, 3);
      if (kind === 'third') this.audio.claps(3); else this.audio.cheer(0.8, 2.5);
    });
    return true;
  }

  coinToss() {
    this.state = 'coin';
    this.app.screens.open('coin', {
      user: this.userTeam, opp: this.oppTeam, home: this.isHomeUser(), weather: WEATHER_LABEL[this.app.settings.weather] || '',
      onCall: (call) => {
        const flip = chance(0.5) ? 'heads' : 'tails';
        const won = flip === call;
        this.audio.tone(900, 0.08, 'triangle', 0.2);
        this.app.screens.open('coinResult', {
          flip, won,
          onChoose: (choice) => {
            this.app.ui.hideAll();
            this.openingReceiver = (won && choice === 'defer') ? 'opp' : 'user';
            if (!won) this.openingReceiver = 'user'; // opponent defers
            this.hud.toast(this.openingReceiver === 'user' ? 'YOU RECEIVE' : 'YOU KICK OFF', '', '#ffb38a', 2);
            this.after(1.6, () => (this.openingReceiver === 'user' ? this.kickReturn() : this.kickoffToOpp()));
          },
        });
      },
    });
  }

  // ---------- kick / punt returns ----------
  kickReturn(punt = false, puntLos = 40) {
    // on the bench the starters return it: the drive just starts where they bring it back
    if (this.benched()) return this.setupDrive(punt ? simPunt(100 - puntLos).oppStart : clamp(Math.round(rand(20, 32)), 1, 99));
    this.state = 'kickret';
    this.transition(() => {
      this.disposePlay();
      this.app.ball.hide();
      this.play = new Play(this.playCtx({ kind: punt ? 'puntReturn' : 'kickReturn', puntLos }));
      this.app.ball.onGround = () => this.play && this.play.ballGrounded();
      const p = this.play.returnerStart;
      this.user.placeAt(p.x, p.z, 0);
      this.user.takeBall();
      this.hud.hint(punt ? 'PUNT RETURN' : 'KICKOFF RETURN', this.app.input.xr ? 'Catch it with your hands, then run! Hand above head = fair catch' : 'Stand under the ball to catch it, then run! (C = fair catch)');
      this.crowd.cheer(0.55, null, 3);
      this.board({ idleText: punt ? 'PUNT RETURN' : 'KICKOFF', idleSub: 'BRING IT BACK!' });
    });
  }

  kickoffToOpp() {
    // You kick off: simulate the return
    const tb = chance(0.6);
    let start = tb ? 30 : clamp(Math.round(rand(18, 38)), 10, 50);
    // a flag on the score: you kick off from 15 yards further back
    const foul = this.foulQueued; this.foulQueued = null;
    if (foul) start = Math.min(55, start + 15);
    this.hud.toast('KICKOFF', `${tb ? 'Touchback' : `Returned to the ${start}`}${foul ? ' · 15 yards tacked on' : ''}`, '#ffb38a', 2.2);
    this.audio.tone(70, 0.3, 'sine', 0.6);
    this.after(1.8, () => this.oppDrive(start));
  }

  // ---------- your drives ----------
  setupDrive(yard, next = 'call') {
    this.onDefense = false;
    this.los = clamp(yard, 1, 99);
    this.down = 1;
    this.fd = Math.min(100, this.los + 10);
    this.ballX = 0;
    if (next === 'call') this.playCall();
  }

  playCall() {
    if (this.finished) return;
    if ((this.role === 'DEF' || this.benched()) && !this.practice) return this.userSimDrive();
    this.checkSubIn();
    this.state = 'call';
    this.board();
    this.wrist();
    this.applyQueuedFoul();
    this.disposePlay();
    this.app.field.setLines(this.los, this.fd, this.app.settings.yellowLine);
    // Put you in the huddle spot behind the line, facing downfield
    this.transition(() => {
      this.user.placeAt(this.ballX, zOfYard(this.los) + 7 * YD, 0);
      this.user.takeBall();
      this.app.ball.hide();
      this.app.screens.open('playcall', {
        situation: `${downText(this.down, this.fd - this.los, this.los)} · Ball on ${spotText(this.los)}`,
        fourth: this.down === 4 && !this.practice,
        fgDist: 100 - this.los + 17,
        twoPoint: this.twoPoint,
        practice: this.practice,
        last: this.lastPlay,
        onPick: (play, flip) => { this.lastPlay = play.id; this.app.ui.hideAll(); this.callPlay(play, flip); },
      });
      this.betweenPlays(true);
    }, 0.2);
  }

  pickCoverage() {
    if (this.practice && this.practiceCov !== 'random') return this.practiceCov;
    const toGo = this.fd - this.los;
    const w = { cover1: 1, cover2: 1, cover3: 1.3, blitz: 0.6, cover4: 0.8 };
    if (this.down === 3 && toGo > 7) { w.cover2 += 1; w.cover4 += 1; w.blitz += 0.6; }
    if (toGo <= 2) { w.cover1 += 1; w.blitz += 0.8; }
    if (this.los > 80) { w.cover1 += 0.8; w.blitz += 0.4; w.cover4 -= 0.5; }
    if (this.diffKey === 'legend') w.blitz += 0.4;
    // the defense's own style from its team card (4-2-5 Quarters plays more cover 4, ...)
    const pb = this.oppTeam.playbook;
    if (pb && pb.cov) for (const [k, v] of Object.entries(pb.cov)) if (k in w) w[k] *= v;
    const tot = Object.values(w).reduce((a, b) => a + Math.max(0, b), 0);
    let r = Math.random() * tot;
    for (const c of COVERAGES) { r -= Math.max(0, w[c]); if (r <= 0) return c; }
    return 'cover3';
  }

  playCtx(extra) {
    const app = this.app;
    return {
      renderer: app.humanoids, ball: app.ball, user: this.user, settings: app.settings, diff: this.diff,
      offTeam: this.userTeam, defTeam: this.oppTeam, profile: app.profile,
      userRole: this.role === 'DEF' ? 'QB' : this.role, userSlot: this.rtg && this.rtg.slot,
      qbAccuracy: clamp(this.userTeam.off + 2, 70, 95),
      skins: [0xf1c8a5, 0xd9a47a, 0xb57b52, 0x8a5634, 0x5e3a22, 0x3d2516],
      ...extra,
    };
  }

  callPlay(play, flip) {
    if (play.type === 'punt') return this.doPunt();
    if (play.type === 'fg') return this.doFieldGoal();
    this.state = 'presnap';
    this.presnapT = -99;
    this.transition(() => {
      this.disposePlay();
      this.app.ball.hide();
      const coverage = this.pickCoverage();
      const read = this.role === 'QB' ? {} : this.scout.defenseRead();
      this.play = new Play(this.playCtx({ kind: 'scrimmage', play, losYard: this.los, ballX: this.ballX, fdYard: this.fd, coverage, flip, rollTo: read.rollTo, stackBox: read.stackBox, pressAdj: read.pressAdj || 0 }));
      this.scoutNote(read);
      this.app.ball.onGround = () => this.play && this.play.ballGrounded();
      const q = this.play.userSpot || this.play.qbSpot;
      this.user.placeAt(q.x, q.z, q.yaw || 0);
      // ball sits at the centre
      const c = this.play.offense.find((a) => a.slot === 'C');
      this.app.ball.mesh.visible = true;
      this.app.ball.state = 'snap';
      this.app.ball.mesh.position.set(c.pos.x, 0.12, c.pos.z - 0.35);
      this.app.ball.mesh.rotation.set(0, 0, 0);
      this.drawRoutes();
      const hh = this.hotHint();
      if (this.role === 'QB') this.hud.hint(this.app.input.xr ? 'Press A to hike' : this.app.input.touchMode ? 'Tap HIKE' : 'Press SPACE to hike', `${play.name} vs ${this.practice ? this.coverageName(coverage) : 'defense'}${hh ? ' · ' + hh : ''}`);
      else this.hud.hint(this.roleHint(play), `${play.name} · snap coming up${hh ? ' · ' + hh.replace('hot route', 'change your route') : ''}`);
      this.crowd.cheer(this.isHomeUser() ? 0.08 : 0.7, null, 30); // home crowd hushes for its offense
      this.audio.setExcitement(this.isHomeUser() ? 0.12 : 0.7);
      this.presnapT = 0;
    }, 0.15);
  }

  // Hot route: change a receiver's route (yours, if you're not the QB) before the snap.
  // Unsportsmanlike conduct (taunting the other bench, see trashtalk.js): 15 yards, or half the
  // distance to the goal; against the defense it's also an automatic first down.
  // 15 yards on your team. Between plays it is walked off at once; after the whistle (or a
  // score) it's enforced on the next play or the kickoff. kind: 'taunting' | 'celebration'
  taunting(kind = 'taunting') {
    const what = kind === 'celebration' ? 'excessive celebration' : 'taunting';
    if (this.finished || this.practice) {
      this.app.hud.toast('FLAG: UNSPORTSMANLIKE', 'offsetting fouls, no yards this time', '#f5d21c', 2.6);
      return;
    }
    if (this.state !== 'call') {
      this.foulQueued = what;
      this.app.hud.toast('FLAG: UNSPORTSMANLIKE CONDUCT', `${what} · 15 yards on the next play`, '#f5d21c', 3.2);
      return;
    }
    this.walkOff(what);
  }

  // a foul from after the last play, now that the next one is being called
  applyQueuedFoul() {
    if (!this.foulQueued || this.state !== 'call') return;
    const what = this.foulQueued;
    this.foulQueued = null;
    this.walkOff(what);
  }

  walkOff(what) {
    if (this.onDefense) {
      this.los = Math.min(99, this.los + Math.min(15, (100 - this.los) / 2));
      this.down = 1; this.fd = Math.min(100, this.los + 10);
    } else this.los = Math.max(1, this.los - Math.min(15, this.los / 2));
    this.app.field.setLines(this.los, this.fd, this.app.settings.yellowLine);
    this.board(); this.wrist();
    this.app.hud.toast('FLAG: UNSPORTSMANLIKE CONDUCT', `${what} · 15 yards${this.onDefense ? ', automatic first down' : ''}`, '#f5d21c', 3.2);
  }

  canHotRoute() { return !!(this.state === 'presnap' && this.play && this.presnapT > 0 && this.play.hotTargets().length); }

  openHotRoute() {
    if (!this.canHotRoute()) return false;
    const play = this.play;
    this.app.screens.open('hot', {
      play,
      targets: play.hotTargets(),
      onPick: (a, name) => {
        if (!play.setHotRoute(a, name)) return;
        this.drawRoutes();
        this.audio.click();
        this.app.input.pulse('right', 0.3, 30);
      },
      onReset: () => { for (const a of play.hotTargets()) { const orig = (play.play.routes && play.play.routes[a.slot]) || (a.role === 'RB' ? 'block' : 'go'); if (a.routeName !== orig) play.setHotRoute(a, orig); } play.hot = {}; this.drawRoutes(); },
      onClose: () => { this.app.ui.hideAll(); this.hikeBlock = 0.4; this.presnapT = Math.max(this.presnapT, 0.3); },
    });
    return true;
  }

  // how to open the hot route menu, for the presnap hint
  hotHint() {
    if (!this.play || !this.play.hotTargets().length) return '';
    const inp = this.app.input;
    return inp.xr ? 'X: hot route' : inp.touchMode ? 'tap HOT for a hot route' : 'H: hot route';
  }

  coverageName(c) { return { cover1: 'Cover 1', cover2: 'Cover 2', cover3: 'Cover 3', blitz: 'Blitz', cover4: 'Quarters' }[c]; }

  // What you do this play, when you're not the quarterback.
  roleHint(play) {
    const P = this.play;
    if (this.role === 'RB') {
      if (play.type === 'run' || play.type === 'option') return 'Run to the QB for the handoff, then hit the hole';
      return P.userAth && P.userAth.route ? 'Run the yellow route: you\'re a target' : 'Stay in and block, then slip out';
    }
    if (this.role === 'WR') {
      if (play.type === 'run' || play.type === 'option' || play.type === 'qbrun') return 'Run play: block downfield for the runner';
      return 'Run the yellow route and get open';
    }
    const j = P.userAth && P.userAth.job;
    if (!j) return 'Stop them!';
    if (j.type === 'man') return `MAN: stick with #${j.target ? j.target.number : '?'}, follow the red line to the ringed player`;
    if (j.type === 'zone') return `ZONE: guard the red ${j.deep ? 'deep' : 'short'} area; take whoever runs into it`;
    return 'BLITZ! Follow the red arrow to the quarterback';
  }

  // Your job this play: route ribbons on offense; on defense the ribbon, ring and marker
  // on your man, your zone shaded on the turf, or an arrow to the QB on a blitz.
  drawRoutes() {
    this.assign.setup(this.play, this.play && this.play.userDef ? 'DEF' : this.role, this.app.settings.routeLines);
  }

  snap() {
    this.state = 'live';
    this.atSnap();
    this.hud.clearHint();
    this.audio.cadence();
    this.play.snap();
    this.crowd.cheer(0.55, null, 2);
    this.audio.setExcitement(0.5);
  }

  // ---------- per-frame ----------
  update(dt) {
    // the toe-tap moment runs on real time; everything else crawls in slow motion
    if (this.qte) { this.updateQTE(dt); dt *= this.qte && this.qte.done == null ? 0.12 : 0.35; }
    // timers (they wait while an instant replay is on)
    if (!this.app.replay.active) for (const t of this.timers) t.t -= dt;
    const due = this.timers.filter((t) => t.t <= 0);
    this.timers = this.timers.filter((t) => t.t > 0);
    for (const t of due) t.fn();

    const input = this.app.input;
    const xr = input.xr;
    const live = this.state === 'live' || this.state === 'kickret';
    const play = this.play;

    // user controls
    const ctx = {
      live: live && play && play.phase === 'live',
      canMove: live && !(play && play.phase === 'dead') || this.state === 'call' || this.state === 'opp' || this.state === 'intro' || this.state === 'coin',
      canThrow: this.role === 'QB' || this.state === 'kickret',
      canJump: live && play && play.phase === 'live',
    };
    // on offense without the ball (receiver or back), A / Space calls for it
    ctx.canCall = !!(ctx.live && this.state === 'live' && play.kind === 'scrimmage' && !play.userQB && !play.userDef && !this.user.hasBall && !play.passThrown);
    // running a route (receiver or back without the ball): cuts, jab steps, swim releases
    ctx.route = !!(ctx.live && play.kind === 'scrimmage' && !play.userQB && !play.userDef && !this.user.hasBall);
    // tackling someone (on defense, or chasing down a pick): dive, swat, big hit, wrap up
    ctx.tackler = !!(ctx.live && play.kind === 'scrimmage' && !this.user.hasBall && (play.userDef || (play.carrier && play.carrier !== 'user' && play.carrier.side === 1)));
    ctx.engaged = !!(play && play.userAth && play.userAth.engaged);
    if (this.state === 'presnap') ctx.canMove = false;
    if (this.qte) { ctx.live = false; ctx.canMove = false; ctx.canThrow = false; ctx.canJump = false; ctx.canCall = false; ctx.tackler = false; }
    this.user.update(dt, ctx, this.user.hasBall ? this.app.ball.mesh : null);
    for (const e of this.user.events) this.onUserEvent(e);
    this.user.events.length = 0;

    if (this.state === 'presnap' && play) {
      // the hot route menu holds the snap count while it's up
      const menu = this.app.ui.any;
      if (!menu) {
        // chatter at the line: now and then a defender in the box lets you hear it
        if (this.presnapT < 1.1 && this.presnapT + dt >= 1.1 && play.kind === 'scrimmage' && chance(0.45)) {
          const box = play.foesOfUser().filter((d) => Math.abs(d.pos.z - play.losZ) < 6 && Math.abs(d.pos.x - this.ballX) < 8);
          if (box.length) this.fieldVoice(box[Math.floor(Math.random() * box.length)], 'line');
        }
        this.presnapT += dt;
      }
      play.update(dt);
      if (!menu && this.presnapT > 0.2 && (xr ? input.hands.left.pressed('a') : input.keyPressed('KeyH'))) this.openHotRoute();
      this.hikeBlock = Math.max(0, (this.hikeBlock || 0) - dt);
      const hike = !menu && !(this.hikeBlock > 0) && (xr ? (input.hands.right.pressed('a') || input.hands.right.pressed('trigger')) : input.keyPressed('Space'));
      if (play.userQB && hike && this.presnapT > 0.4) this.snap();
      // someone else takes the snap: the ball's hiked on a count (or now, if you're ready on offense)
      else if (!play.userQB && (this.presnapT > (play.userDef ? 3.2 : 3.6) || (hike && !play.userDef && this.presnapT > 0.8))) this.snap();
    } else if (play && (this.state === 'live' || this.state === 'kickret')) {
      play.update(dt);
      for (const ev of play.events) this.onPlayEvent(ev);
      play.events.length = 0;
      if (!this.practice && play.phase !== 'presnap' && play.phase !== 'dead' && this.state === 'live') this.tickClock(dt * this.scale);
      if (play.done && !play.handled) { play.handled = true; this.handleResult(play.result); }
    } else if (play) {
      play.update(dt);
      play.events.length = 0;
    }
    this.assign.update(dt, this.play, this.app.time);
    if (this.message && this.message.until < this.app.time) { this.message = null; this.board(); }
    if (!this._wristT || this.app.time - this._wristT > 0.25) { this._wristT = this.app.time; this.wrist(); }
  }

  tickClock(sec) {
    const before = this.clock;
    this.clock = Math.max(0, this.clock - sec);
    if ((this.quarter === 2 || this.quarter === 4) && before > 120 && this.clock <= 120) {
      this.clock = 120;
      this.twoMinute = true;
    }
    if (Math.floor(before) !== Math.floor(this.clock)) this.board();
  }

  onUserEvent(e) {
    const a = this.audio;
    if (e === 'callBall' && this.play) {
      const r = this.play.callForBall();
      a.tone(r === 'ok' ? 1250 : 700, 0.07, 'square', 0.12);
      const txt = r === 'run' ? 'Run play: no pass coming' : r === 'ok' ? 'BALL! BALL!' : 'Already calling...';
      this.hud.hint(txt, r === 'ok' ? 'The QB is looking your way' : '');
      this.after(1.4, () => { if (this.hud.hintText === txt) this.hud.hint(''); });
    }
    if (e === 'juke' || e === 'spin' || e === 'truck' || e === 'stiff') a.moveSound(e);
    if (e === 'swim') a.moveSound('juke');
    if (e === 'cut') a.whoosh();
    if (e === 'wrap') { this.hud.flash(0xff2020, 0.35); }
    if (e === 'held') this.hud.toast('HE HELD ON', 'Wrapped up', '#ff5a4a', 1.1);
  }

  onPlayEvent(ev) {
    const a = this.audio, c = this.crowd, hud = this.hud, input = this.app.input;
    switch (ev.type) {
      case 'callCovered': {
        const txt = 'COVERED';
        hud.hint(txt, 'Get open and call again');
        this.after(1.4, () => { if (hud.hintText === txt) hud.hint(''); });
        break;
      }
      case 'windup':
        if (ev.toUser) {
          const txt = 'QB LOOKING YOUR WAY';
          hud.hint(txt, 'Get your head around');
          input.pulseBoth(0.3, 60);
          this.after(1.3, () => { if (hud.hintText === txt) hud.hint(''); });
        }
        break;
      case 'throw':
        a.whoosh(); c.cheer(0.5, null, 2); a.setExcitement(0.6);
        if (ev.toUser) { hud.toast('BALL\'S COMING!', 'Look back and catch it', '#ffd400', 1.2); input.pulseBoth(0.5, 80); }
        else if (ev.jumpBall) { hud.toast('JUMP BALL!', 'He threw it up on you: go get it', '#ffd400', 1.2); input.pulseBoth(0.5, 80); }
        break;
      case 'catch':
        a.catchSound();
        if (ev.overYou) { hud.toast('OVER THE TOP', 'He went up and got it', '#ff5d5d', 1.4); c.cheer(0.9, null, 2.5); a.groan('ooh'); if (ev.by && chance(0.7)) this.fieldVoice(ev.by, 'tackle', 0.6); break; }
        if (this.onDefense) { c.cheer(-0.3, null, 1.5); break; }
        c.cheer(0.75, null, 2.5); a.cheer(0.6, 2);
        if (ev.user) { hud.toast('CAUGHT IT!', 'Now run!', '#38d996', 1.2); input.pulseBoth(0.8, 120); }
        break;
      case 'userBlocked':
        // the first few times a game: how to get off a block
        if ((this.blockTips = (this.blockTips || 0) + 1) <= 3) {
          hud.hint('PICKED UP!', input.xr ? 'A: swim  ·  B: spin  ·  stick: bull rush' : input.touchMode ? 'SWIM, SPIN or BULL to beat the block' : 'Q: swim  ·  E: spin  ·  F: bull rush');
          this.after(1.6, () => { if (hud.hintText === 'PICKED UP!') hud.clearHint(); });
        }
        break;
      case 'shed': hud.toast({ swim: 'SWIM MOVE!', spin: 'SPIN MOVE!', bull: 'BULL RUSH!' }[ev.move] || 'SHED!', 'Off the block', '#38d996', 1.1); a.moveSound(ev.move === 'swim' ? 'juke' : ev.move === 'bull' ? 'truck' : 'spin'); input.pulseBoth(0.6, 80); break;
      case 'swatMiss': a.whoosh(); break;
      case 'press':
        // the first few times a game: how to beat press
        if ((this.pressTips = (this.pressTips || 0) + 1) <= 3) {
          const txt = 'PRESS COVERAGE';
          hud.hint(txt, input.xr ? 'At the snap: lean or jab one way, go the other  ·  or swing an arm up and over him' : input.touchMode ? 'At the snap: JUKE one way, then go the other way' : 'At the snap: Q + A/D to jab, then go the other way  ·  R: swim');
          this.after(3.2, () => { if (hud.hintText === txt) hud.clearHint(); });
        }
        break;
      case 'jammed': hud.toast('JAMMED', input.xr ? 'Swim over him: an arm up and over' : 'Swim (R) or jab to get off him', '#ff5a4a', 1.0); input.pulseBoth(0.7, 120); break;
      case 'release':
        if (ev.won) {
          hud.toast('CLEAN RELEASE', { swim: 'Swim move', spin: 'Spin release', jab: ev.sold ? 'Jab and go: he bit' : 'Jab step' }[ev.move] || '', '#38d996', 1.0);
          a.moveSound(ev.move === 'spin' ? 'spin' : 'juke'); input.pulseBoth(0.5, 60);
        } else hud.toast('JAMMED', 'He read it', '#ff5a4a', 0.9);
        break;
      case 'bite': hud.toast(ev.slip ? 'HE SLIPPED!' : 'HE BIT!', 'Sold the route', '#38d996', 0.9); break;
      case 'toeTap': this.startQTE(ev); break;
      case 'aiMove': if (ev.by && Math.hypot(ev.by.pos.x - this.user.body.x, ev.by.pos.z - this.user.body.z) < 12) a.whoosh(); break;
      case 'fumble':
        hud.toast('FUMBLE!', 'Ball\'s loose!', '#ffd400', 1.6); a.hit(true); c.cheer(1, null, 3); a.cheer(1, 2.5); input.pulseBoth(1, 220);
        if (this.onDefense) this.gstats.ff = (this.gstats.ff || 0) + 1;
        break;
      case 'pbu': hud.toast(ev.swat ? 'SWATTED!' : 'PASS BROKEN UP!', ev.swat ? 'Pass broken up' : '', '#38d996', 1.4); c.cheer(0.9, null, 2); a.cheer(0.8, 2); a.hit(false); input.pulseBoth(0.7, 100); break;
      case 'qbRun': if (this.onDefense) hud.toast('QB SCRAMBLE!', 'Go get him', '#ffb38a', 1.2); break;
      case 'drop': a.groan('ooh'); c.cheer(-0.3, null, 1.5); break;
      case 'tip': a.groan('ooh'); a.hit(false); break;
      case 'int':
        if (ev.user) { hud.toast('PICKED OFF!', 'Take it to the house!', '#38d996', 2); a.cheer(1, 3); c.cheer(1, null, 3); input.pulseBoth(1, 200); }
        else if (this.onDefense) { hud.toast('INTERCEPTION!', '', '#38d996', 2); a.cheer(1, 3); c.cheer(1, null, 3); }
        else { a.groan('aww'); c.cheer(-0.5, 0.95, 3); hud.toast('INTERCEPTED!', 'Chase him down!', '#ff5d5d', 2); input.pulseBoth(0.6, 200); }
        break;
      case 'rushMove': {
        // pads popping in the trenches; louder when it's coming at you
        const near = this.play && ev.by && Math.hypot(ev.by.pos.x - this.user.body.x, ev.by.pos.z - this.user.body.z) < 7;
        a.noiseBurst(0.07, 'bandpass', ev.move === 'bull' ? 420 : 700, near ? 0.5 : 0.2);
        if (near && this.play.userQB) { a.moveSound(ev.move === 'bull' ? 'truck' : ev.move === 'spin' ? 'spin' : 'juke'); input.pulseBoth(0.25, 40); }
        break;
      }
      case 'hit':
        a.hit(ev.big);
        if (ev.wrap) { input.pulseBoth(1, 160); hud.flash(0xff1a1a, 0.4); }
        if (ev.user) { input.pulseBoth(1, 160); c.cheer(0.9, null, 2.5); a.cheer(0.9, 2.5); }
        if (ev.user && ev.sack) hud.toast('SACK!', 'You got him!', '#38d996', 1.6);
        else if (ev.user && ev.tackle) {
          hud.toast(ev.bigHit ? 'BIG HIT!' : ev.style === 'dive' ? 'DIVING TACKLE!' : ev.style === 'wrap' ? 'WRAPPED UP!' : ev.style === 'gang' ? 'GANG TACKLE!' : ev.style === 'hold' ? 'BROUGHT HIM DOWN!' : ev.big ? 'BIG HIT!' : 'TACKLE!', ev.bigHit ? 'Lowered the boom' : '', '#38d996', 1.2);
          if (ev.bigHit) { hud.flash(0xffffff, 0.25); a.hit(true); c.cheer(1, null, 3); this.gstats.bigHits = (this.gstats.bigHits || 0) + 1; }
        }
        else if (ev.sack && this.onDefense) { hud.toast('SACK!', '', '#38d996', 1.4); c.cheer(1, null, 2.5); }
        else if (ev.onUser && ev.bigHit) { hud.toast('BLOWN UP!', 'Big hit: no breaking that one', '#ff5a4a', 1.3); hud.flash(0xff1a1a, 0.5); input.pulseBoth(1, 260); a.hit(true); }
        break;
      case 'evade': {
        const label = MOVE_LABEL[ev.move] || 'MISSED!';
        hud.toast(label, '', '#38d996', 1.2);
        a.moveSound(ev.move === 'hurdle' ? 'spin' : ev.move);
        c.cheer(0.85, null, 2); a.cheer(0.7, 1.8);
        const key = { juke: 'jukes', spin: 'spins', truck: 'trucks', stiff: 'stiffArms' }[ev.move];
        if (key) this.gstats[key]++;
        input.pulseBoth(0.7, 90);
        break;
      }
      case 'brokeSack': hud.toast('BROKE FREE!', ev.sack ? 'Sack avoided' : '', '#38d996', 1.4); c.cheer(1, null, 2.5); a.cheer(1, 2.5); this.gstats.brokenSacks++; break;
      case 'brokenTackle':
        a.groan('ooh'); c.cheer(0.8, null, 1.5);
        if (ev.onUser && ev.style === 'wrap') hud.toast(ev.shook ? 'HE SHOOK YOU' : 'HE GOT LOOSE', ev.shook ? 'Get back after him!' : 'You let go', '#ffb38a', 1.1);
        break;
      case 'wrapUp': hud.toast('WRAPPED UP!', ev.qb ? 'Hold on: bring him down!' : 'Hold on and drive him down!', '#ffd400', 1.0); a.hit(false); input.pulseBoth(0.8, 90); break;
      case 'crossed': if (ev.qb) hud.hint('PAST THE LINE: RUN!', 'You can only pitch it backward now'); else hud.hint('RUN!', 'Juke, spin and truck your way upfield'); this.after(1.5, () => hud.clearHint()); break;
      case 'handoff': a.catchSound(); if (ev.user) { hud.toast('HANDOFF!', 'Find the hole', '#38d996', 1); input.pulseBoth(0.6, 100); } break;
      case 'kick': a.tone(75, 0.3, 'sine', 0.8); a.noiseBurst(0.08, 'lowpass', 900, 0.6); c.cheer(0.6, null, 3); break;
      case 'returnCatch': a.catchSound(); input.pulseBoth(0.7, 120); hud.clearHint(); if (ev.fair) hud.toast('FAIR CATCH', '', '#ffb38a', 1.5); break;
      case 'toast': hud.toast(ev.text, '', '#ffb38a', 1.5); break;
      case 'dead': a.whistle(); break;
      // the single trash talkers on the field (the user's recordings)
      case 'tackledUser': if (ev.by && chance(ev.big ? 0.75 : 0.5)) this.fieldVoice(ev.by, 'tackle', 0.7); break;
    }
    if ((ev.type === 'evade' || ev.type === 'brokeSack') && ev.by && chance(0.45)) this.fieldVoice(ev.by, 'beat', 0.5);
  }

  // one player on the field talks, from where he is (if the user recorded field voices)
  fieldVoice(p, moment, delay = 0) {
    this.after(delay, () => { if (p && p.pos) this.app.voices.field(p.id, moment, p.pos.x, p.pos.z); });
  }

  // A sideline reacts to a big play with the user's recorded voices: the bench that got the play
  // celebrates, the other one groans. good: for the user's team.
  benchReact(r) {
    const v = this.app.voices, u = r.ustats || {};
    let good = null;
    if (this.onDefense) {
      if (['int', 'pick6', 'safety'].includes(r.type) || r.fumble || r.bigHit || (r.type === 'sack' && u.sacks > 0)) good = true;
      else if (r.type === 'td' || (r.big && r.gained >= 15)) good = false;
    } else {
      if (r.type === 'td' || r.toeTap || (r.big && r.gained >= 15)) good = true;
      else if (['int', 'fumble', 'safety'].includes(r.type) || r.type === 'sack' || (this.play && this.play.bigHit && r.carrier === 'user')) good = false;
    }
    if (good === null) return;
    const big = r.type === 'td' || r.type === 'pick6' || r.type === 'int';
    this.after(0.15, () => v.sideline(good ? 0 : 1, 'hype', big ? 1 : 0.85));
    this.after(0.55, () => v.sideline(good ? 1 : 0, 'groan', 0.6));
  }

  // ---------- slow-motion toe tap ----------
  // A catch right on the sideline (or the back of the end zone): the game drops into slow
  // motion and shows a random button. Hit it in time to get your feet down in bounds. The window
  // is shorter on harder levels, in the end zone, and late in a close game.
  startQTE(ev) {
    const xr = this.app.input.xr, touch = this.app.input.touchMode;
    let win = { rookie: 2.0, pro: 1.6, allpro: 1.3, legend: 1.05 }[this.diffKey] || 1.6;
    if (ev.endZone) win -= 0.12;
    if (this.quarter >= 4 && this.clock < 150 && Math.abs(this.score.user - this.score.opp) <= 8) win -= 0.15;
    const opts = xr
      ? [{ hand: 'right', btn: 'a', label: 'A' }, { hand: 'right', btn: 'b', label: 'B' }, { hand: 'left', btn: 'a', label: 'X' }, { hand: 'right', btn: 'trigger', label: 'R TRIG' }, { hand: 'left', btn: 'trigger', label: 'L TRIG' }]
      : touch
        ? [{ key: 'KeyQ', label: 'TAP', btn: 'juke' }, { key: 'KeyE', label: 'TAP', btn: 'spin' }, { key: 'KeyF', label: 'TAP', btn: 'truck' }, { key: 'KeyR', label: 'TAP', btn: 'stiff' }]
        : [{ key: 'KeyQ', label: 'Q' }, { key: 'KeyE', label: 'E' }, { key: 'KeyF', label: 'F' }, { key: 'KeyR', label: 'R' }, { key: 'Space', label: 'SPACE' }];
    const pick = opts[Math.floor(Math.random() * opts.length)];
    this.qte = { t: 0, win: Math.max(0.8, win), pick, opts, done: null, hold: 0 };
    this.hud.qte(pick.label, 1);
    this.audio.tone(55, 0.5, 'sine', 0.7); this.audio.whoosh();
    this.app.input.pulseBoth(0.6, 120);
  }

  updateQTE(dt) {
    const q = this.qte, input = this.app.input, hud = this.hud;
    if (q.done != null) {
      // show how it went for a moment, then back to full speed
      q.hold += dt;
      if (q.hold > 0.7) { this.qte = null; hud.qte(null); }
      return;
    }
    q.t += dt;
    const hit = (o) => (o.hand ? input.hands[o.hand].pressed(o.btn) : input.keyPressed(o.key));
    let ok = null;
    if (hit(q.pick)) ok = true;
    else if (q.opts.some((o) => o !== q.pick && hit(o))) ok = false; // wrong button
    else if (q.t >= q.win) ok = false;
    if (ok === null) { hud.qte(q.pick.label, 1 - q.t / q.win); return; }
    q.done = ok;
    hud.qte(q.pick.label, 0, ok);
    if (ok) { this.audio.catchSound(); input.pulseBoth(0.9, 140); this.gstats.toeTaps = (this.gstats.toeTaps || 0) + 1; }
    else { this.audio.groan('aww'); input.pulseBoth(0.4, 200); }
    if (this.play) this.play.finishToeTap(ok);
  }

  disposePlay() {
    if (this.play) { this.play.dispose(); this.play = null; }
    this.assign.clear();
    this.app.ball.onGround = null;
  }

  // ---------- results ----------
  addStats(s) {
    const g = this.gstats;
    for (const k of ['att', 'comp', 'passYds', 'passTD', 'ints', 'rushYds', 'rushTD', 'sacks']) g[k] += s[k] || 0;
  }

  // Your own numbers for Road to Glory.
  addRtgStats(play, r) {
    const R = this.rstats, u = play.ustats || {};
    if (this.role === 'QB') {
      for (const k of ['att', 'comp', 'passYds', 'passTD', 'ints']) R[k] += play.stats[k] || 0;
      if (play.carrier === 'user' && !play.passThrown && r.kind === 'scrimmage') { R.car++; R.rushYds += play.stats.rushYds || 0; R.rushTD += play.stats.rushTD || 0; }
    }
    R.rec += u.rec || 0; R.recYds += u.recYds || 0; R.recTD += u.recTD || 0;
    if (u.rec && (u.recYds || 0) > R.long) R.long = Math.round(u.recYds);
    R.car += u.car || 0; R.rushYds += u.rushYds || 0; R.rushTD += u.rushTD || 0;
    R.tkl += u.tkl || 0; R.sacks += u.sacks || 0; R.defInt += u.ints || 0; R.pbu += u.pbu || 0;
  }

  // A goal you just hit gets its own banner once the play's result has had its moment.
  checkGoals() {
    if (!this.goals) return;
    for (const G of this.goals) {
      if (G.done || !goalMet(G, this.rstats, this.score, false)) continue;
      G.done = true;
      this.after(2.3, () => {
        this.hud.toast('GOAL COMPLETE \u2605', G.text, '#ffd400', 2.6);
        const a = this.audio;
        a.tone(880, 0.12, 'triangle', 0.22); a.tone(1320, 0.2, 'triangle', 0.22, 0.1);
      });
    }
  }

  // Big plays get an instant replay (Settings: Instant replays), and so do the ones that got away:
  // drops, passes broken up, a catch just out of bounds.
  highlight(r) {
    if (this.app.settings.replays === false || this.benched()) return null;
    const u = r.ustats || {};
    if (r.kind === 'scrimmage' && r.type === 'incomplete') {
      if (r.drop) return { label: r.drop === 'you' ? 'IT WAS RIGHT THERE' : 'DROPPED' };
      if (r.pbu) return { label: this.onDefense && u.pbu > 0 ? 'PASS BREAKUP' : 'BROKEN UP' };
      if (/OUT OF BOUNDS/.test(r.text || '')) return { label: 'JUST OUT OF BOUNDS' };
      return null;
    }
    if (this.onDefense && r.kind === 'scrimmage') {
      if (r.type === 'pick6') return { label: 'PICK SIX', double: true };
      if (r.type === 'int') return { label: r.fumble ? 'FUMBLE' : 'INTERCEPTION', double: r.carrier === 'user' || r.fumble };
      if (r.type === 'safety') return { label: 'SAFETY' };
      if (r.type === 'sack' && u.sacks > 0) return { label: r.bigHit ? 'BIG HIT' : 'SACK' };
      if (r.bigHit) return { label: 'BIG HIT' };
      return null;
    }
    if (r.type === 'td') return { label: r.toeTap ? 'TOE-TAP TOUCHDOWN' : 'TOUCHDOWN', double: true };
    if (r.kind !== 'scrimmage') return r.big ? { label: 'BIG RETURN' } : null;
    if (r.toeTap) return { label: 'TOE TAP' };
    if (r.big && r.gained >= 20 && (r.type === 'tackle' || r.type === 'oob')) return { label: r.text || 'BIG PLAY' };
    return null;
  }

  // Close calls on your drives go to the replay booth: the goal line, the spot of the ball at the
  // line to gain, a fumble, a toe-tap catch on the sideline.
  reviewCase(r) {
    if (r.reviewed || this.twoPoint || this.practice || this.onDefense || r.kind !== 'scrimmage' || this.finished) return null;
    if ((r.type === 'tackle' || r.type === 'oob') && r.endYard >= 99 && r.endYard < 100) return { kind: 'goal', label: 'GOAL LINE' };
    if (r.fumble && r.type === 'int' && r.fumbleYard !== undefined && chance(0.7)) return { kind: 'fumble', label: 'FUMBLE' };
    if (r.toeTap && r.type !== 'td' && chance(0.5)) return { kind: 'toe', label: 'SIDELINE CATCH' };
    if ((r.type === 'tackle' || r.type === 'oob') && this.fd < 100 && Math.abs(r.endYard - this.fd) < 0.4 && chance(0.6)) return { kind: 'spot', label: 'SPOT OF THE BALL' };
    return null;
  }

  boothReview(r, rv) {
    const app = this.app;
    r.reviewed = true;
    this.state = 'post';
    this.reviewing = true;
    this.hud.toast('UNDER REVIEW', `${rv.label.toLowerCase()} · the replay official is taking a look`, '#ffd400', 3);
    this.flashBoard('UNDER REVIEW', rv.label, '#ffd400', 9);
    this.audio.whistle();
    app.replay.queue({ label: rv.label, double: true, review: true }, 0.9);
    const t0 = app.time;
    const wait = () => {
      if (app.match !== this || this.finished) return;
      const busy = app.replay.active || app.replay.pending;
      if ((busy && app.time - t0 < 16) || app.time - t0 < 4.5) return this.after(0.25, wait);
      this.ruling(r, rv);
    };
    this.after(1, wait);
  }

  // the referee comes back on his microphone
  ruling(r, rv) {
    const app = this.app;
    let over = false, why = '';
    switch (rv.kind) {
      case 'goal':
        over = chance(r.endYard >= 99.55 ? 0.55 : 0.2);
        if (over) { r.type = 'td'; r.endYard = 100; r.text = 'TOUCHDOWN!'; }
        why = over ? 'the ball broke the plane. touchdown' : 'he was down short of the goal line';
        break;
      case 'spot': {
        over = chance(0.35);
        const made = r.endYard >= this.fd;
        if (over) r.endYard = made ? this.fd - 0.2 : this.fd + 0.05;
        why = over ? (made ? 'short of the line to gain' : 'he got there. first down') : 'the spot stands';
        break;
      }
      case 'fumble':
        over = chance(0.4);
        if (over) { r.type = 'tackle'; r.fumble = false; r.endYard = clamp(r.fumbleYard, 0.5, 99.5); r.text = 'DOWN BY CONTACT'; }
        why = over ? 'the runner was down by contact. your ball' : 'it\'s a fumble';
        break;
      case 'toe':
        over = chance(0.15);
        if (over) { r.type = 'incomplete'; r.endYard = this.los; r.text = 'INCOMPLETE · ONE FOOT DOWN'; r.toeTap = false; r.clockStops = true; }
        why = over ? 'he did not get both feet down. incomplete' : 'both feet were in. catch';
        break;
    }
    // good news for your team?
    const good = rv.kind === 'spot' ? r.endYard >= this.fd : rv.kind === 'toe' ? !over : over;
    this.hud.toast(over ? 'CALL REVERSED' : 'RULING STANDS', `after review: ${why}`, over ? '#38d996' : '#f2f2f2', 3.2);
    this.flashBoard(over ? 'CALL REVERSED' : 'RULING STANDS', rv.label, '#ffd400', 3.5);
    const ref = app.officials.crew.find((o) => o.id === 'R');
    if (ref) app.voices.one('review', ref.x, ref.z);
    if (good) { this.crowd.cheer(1, null, 2.5); this.audio.cheer(0.8, 2); } else this.audio.boo(1.5);
    if (r.type === 'td' && ref) app.officials.signalTD(ref.x, ref.z);
    this.reviewing = false;
    this.after(2.8, () => { if (app.match === this && !this.finished) { this.handling = false; this.handleResult(r); } });
  }

  // a short scouting note before the snap when the other team has adjusted to you
  scoutNote(read) {
    if (this.benched() || this.practice) return;
    const n = this.scout.noteFor(read);
    if (n) this.after(0.35, () => { if (this.state === 'presnap') this.hud.toast(n.title, n.sub, '#3d8bff', 2.4); });
  }

  // grade the snap you just played (grade.js) and let the other team's scouts write it down
  gradePlay(r) {
    if (r.graded || !r.facts || r.kind !== 'scrimmage' || this.twoPoint || this.benched()) return;
    r.graded = true;
    const G = gradeSnap(r.facts);
    this.grades.push(G.score);
    this.scout.note(r.facts);
    if (this.rstats) { this.rstats.snaps = (this.rstats.snaps || 0) + 1; this.rstats.gradeSum = (this.rstats.gradeSum || 0) + G.score; }
    if (this.app.settings.playGrades !== false) this.after(0.6, () => this.hud.grade(G));
  }

  // the game so far: { avg, letter, n } (null before any graded snaps)
  gameGrade() {
    const n = this.grades.length;
    if (!n) return null;
    const avg = filmScore(this.grades.reduce((s, x) => s + x, 0), n);
    return { avg, letter: gradeLetter(avg), n };
  }

  handleResult(r) {
    const rv = this.reviewCase(r);
    if (rv) return this.boothReview(r, rv);
    if (this.handling) return;
    this.handling = true;
    this.after(0.01, () => { this.handling = false; });
    this.gradePlay(r);
    const play = this.play;
    const hl = !this.twoPoint && !r.reviewed && this.highlight(r);
    if (hl) this.app.replay.queue(hl, 1.5);
    if (!this.twoPoint) this.benchReact(r);
    if (r.kind === 'scrimmage') { this.addRtgStats(play, r); this.checkGoals(); }
    if (this.onDefense && r.kind === 'scrimmage') { this.state = 'post'; return this.handleDefResult(r); }
    this.addStats(play.stats);
    this.state = 'post';
    const hud = this.hud, c = this.crowd, a = this.audio;
    const passYdsThisPlay = play.stats.passYds;
    if (passYdsThisPlay > this.gstats.longPass) this.gstats.longPass = Math.round(passYdsThisPlay);
    if (play.stats.rushYds > this.gstats.longRun) this.gstats.longRun = Math.round(play.stats.rushYds);

    if (r.kind !== 'scrimmage') return this.handleReturn(r);

    if (this.twoPoint) {
      this.twoPoint = false;
      if (r.type === 'td') { this.score.user += 2; hud.toast('TWO-POINT GOOD!', '', '#38d996', 2.2); c.cheer(1, null, 3); a.cheer(1, 3); }
      else { hud.toast('NO GOOD', 'Two-point try fails', '#ff5d5d', 2.2); a.groan('aww'); }
      this.board();
      return this.after(2.4, () => this.afterUserScore());
    }

    let next;
    switch (r.type) {
      case 'td':
        return this.userTD(r);
      case 'safety':
        hud.toast('SAFETY', 'Two points for the defense', '#ff5d5d', 2.5);
        this.score.opp += 2; a.boo(); c.cheer(-0.6, 1, 3);
        if (this.practice) return this.after(2.5, () => this.setupDrive(this.practiceSpot));
        return this.after(2.8, () => this.afterSafetyAgainst());
      case 'int':
        hud.toast('INTERCEPTION', `${this.oppTeam.name} ball at the ${spotText(r.endYard)}`, '#ff5d5d', 2.5);
        this.playLog.push('INT');
        if (this.practice) return this.after(2.5, () => this.setupDrive(this.practiceSpot));
        return this.after(2.8, () => this.oppDrive(clamp(100 - Math.round(r.endYard), 1, 99)));
      case 'pick6':
        hud.toast('PICK SIX', 'Returned for a touchdown', '#ff5d5d', 2.5);
        this.score.opp += chance(0.95) ? 7 : 6; a.boo(2.5); c.cheer(-0.7, 1, 4);
        this.flashBoard('PICK SIX', this.oppTeam.name.toUpperCase(), '#ff5d5d');
        if (this.practice) return this.after(2.5, () => this.setupDrive(this.practiceSpot));
        return this.after(3, () => this.kickReturn());
      default: {
        // tackle / sack / out of bounds / incomplete
        const newLos = clamp(r.type === 'incomplete' ? this.los : r.endYard, 0.5, 99.5);
        const gained = newLos - this.los;
        this.ballX = clamp(r.carrier === 'user' ? this.user.body.x : (r.carrier && r.carrier.pos ? r.carrier.pos.x : this.ballX), -5.6, 5.6);
        let sub = '';
        if (r.type === 'sack') { c.cheer(-0.4, 0.9, 2); a.groan('aww'); }
        else if (gained >= 15) { c.cheer(1, null, 3); a.cheer(1, 3); }
        else if (r.type === 'incomplete') { a.groan('aww'); }
        if (newLos >= this.fd) {
          this.los = newLos; this.down = 1; this.fd = Math.min(100, newLos + 10);
          sub = 'FIRST DOWN!';
          if (!this.practice) this.flashBoard('FIRST DOWN', '', '#ffd400', 2.5);
          c.cheer(0.9, null, 2.5); a.cheer(0.7, 2);
          if (chance(0.15)) this.crowd.startWave();
        } else {
          this.los = newLos; this.down++;
          if (this.down === 3) this.tradition('third', 2.6, false); // their crowd, while we face 3rd down
          if (this.down > 4) {
            hud.toast('TURNOVER ON DOWNS', '', '#ff5d5d', 2.5);
            a.boo(1.5);
            if (this.practice) return this.after(2.5, () => this.setupDrive(this.practiceSpot));
            return this.after(2.8, () => this.oppDrive(clamp(100 - Math.round(this.los), 1, 99)));
          }
        }
        hud.toast(r.text, sub || downText(this.down, this.fd - this.los, this.los), sub ? '#ffd400' : '#ffb38a', 2.2);
        // clock runoff between plays
        if (!this.practice && !r.clockStops) this.tickClock(Math.min(this.clock, this.quarter % 2 === 0 && this.clock < 120 ? 12 : 24));
        next = () => (this.checkQuarterEnd() ? null : this.playCall());
        return this.after(2.4, next);
      }
    }
  }

  handleReturn(r) {
    const hud = this.hud;
    if (r.type === 'td') return this.userTD(r, true);
    hud.toast(r.text, `Ball on the ${spotText(r.endYard)}`, '#ffb38a', 2.2);
    if (r.big) { this.crowd.cheer(1, null, 3); this.audio.cheer(1, 3); }
    this.after(2.4, () => { this.setupDrive(r.endYard, 'none'); if (!this.checkQuarterEnd()) this.playCall(); });
  }

  userTD(r, isReturn = false) {
    const app = this.app, hud = this.hud, a = this.audio, c = this.crowd;
    this.score.user += 6;
    const p = app.profile;
    const scorer = r.carrier === 'user' ? `${p.first} ${p.last}` : (this.play && this.play.lastCatcher ? this.play.lastCatcher.name : r.carrier && r.carrier.name ? r.carrier.name : 'your running back');
    hud.toast('TOUCHDOWN!', r.carrier === 'user' ? `${p.first} ${p.last}!` : this.role === 'QB' ? `Pass to ${scorer}` : scorer, '#ffd400', 3.5);
    { const at = r.carrier === 'user' ? this.user.head : app.ball.pos; app.officials.signalTD(at.x, at.z); }
    this.tradition('td', 3.8, true);
    this.flashBoard('TOUCHDOWN', scorer.toUpperCase(), '#ffd400', 5);
    c.cheer(1, 0, 7); a.cheer(1, 5); a.horn();
    if (a.music) this.after(0.3, () => a.music.cheer(0.7));
    if (a.music) { a.music.stop(0.3); this.after(2.4, () => a.music && a.music.play('fight', { once: true })); }
    app.fx.fireworks([this.userTeam.primary, this.userTeam.secondary, 0xffffff], 7);
    app.fx.flames(-1);
    app.fx.confettiAt(this.user.head);
    app.sideline.celebrate(0, 6);
    this.app.input.pulseBoth(1, 300);
    if (chance(0.5)) this.after(4, () => this.crowd.startWave());
    if (isReturn) this.gstats.rushTD += 0; // return TDs counted in play stats
    if (this.practice) return this.after(4, () => this.setupDrive(this.practiceSpot));
    if (this.quarter > 4) return this.after(4, () => this.gameOver());
    if (this.role === 'DEF') return this.after(4.2, () => { if (chance(0.96)) this.score.user += 1; this.board(); this.afterUserScore(); });
    this.after(4.2, () => this.patChoice());
  }

  patChoice() {
    this.state = 'pat';
    this.transition(() => {
      this.user.placeAt(0, zOfYard(85), 0);
      this.app.screens.open('pat', {
        onKick: () => {
          this.app.ui.hideAll();
          const good = chance(0.96);
          this.kickCinematic(zOfYard(98) + 7 * YD, good, 20, () => {
            if (good) { this.score.user += 1; this.hud.toast('EXTRA POINT GOOD', '', '#38d996', 1.8); }
            else { this.hud.toast('NO GOOD!', 'Extra point missed', '#ff5d5d', 1.8); this.audio.groan('aww'); }
            this.board();
            this.after(2, () => this.afterUserScore());
          });
        },
        onTwo: () => {
          this.app.ui.hideAll();
          this.twoPoint = true;
          this.los = 98; this.down = 1; this.fd = 100; this.ballX = 0;
          this.playCall();
        },
      });
    });
  }

  afterUserScore() {
    if (this.checkQuarterEnd(true)) return;
    this.kickoffToOpp();
  }

  afterSafetyAgainst() {
    // free kick from your 20: opponent starts around their 40
    if (this.checkQuarterEnd(true)) return;
    this.oppDrive(clamp(Math.round(rand(30, 45)), 20, 60));
  }

  // Ball through (or past) the uprights at the -Z end
  kickCinematic(fromZ, good, distYd, done) {
    const ball = this.app.ball;
    const fromX = this.ballX;
    const from = new THREE.Vector3(fromX, 0.25, fromZ);
    const tx = good ? rand(-1.6, 1.6) : (chance(0.5) ? -1 : 1) * rand(3.5, 5.5);
    const tz = -FIELD.backZ - 3;
    const T = clamp(distYd / 24, 1.4, 2.6);
    const h = good ? rand(6, 9) : rand(4, 8);
    const vy = (h - 0.25 + 0.5 * 9.81 * T * T) / T;
    ball.launch(from, new THREE.Vector3((tx - fromX) / T, vy, (tz - fromZ) / T), 'kicker', 0.2);
    ball.onGround = null;
    this.audio.tone(80, 0.25, 'sine', 0.8);
    this.crowd.cheer(0.6, null, 2);
    this.kicking = true;
    this.after(T + 0.2, () => {
      this.kicking = false;
      if (good) { this.crowd.cheer(0.95, null, 3); this.audio.cheer(0.8, 2.5); } else { this.audio.groan('aww'); this.crowd.cheer(-0.4, null, 2); }
      done();
    });
  }

  doFieldGoal() {
    const dist = 100 - this.los + 17;
    const good = chance(fgChance(dist));
    this.state = 'special';
    this.hud.toast(`${dist}-YARD FIELD GOAL`, 'Here is the kick...', '#ffb38a', 2);
    this.transition(() => {
      this.user.placeAt(this.ballX + 1.5, zOfYard(this.los) + 10 * YD, 0);
      this.after(0.8, () => this.kickCinematic(zOfYard(this.los) + 7 * YD, good, dist, () => {
        if (good) {
          this.score.user += 3;
          this.hud.toast('IT\'S GOOD!', `${dist}-yard field goal`, '#38d996', 2.5);
          this.flashBoard('FIELD GOAL', `${dist} YARDS`, '#38d996', 3);
          this.board();
          if (this.practice) return this.after(2.5, () => this.setupDrive(this.practiceSpot));
          this.after(2.8, () => this.afterUserScore());
        } else {
          this.hud.toast('NO GOOD!', `${dist}-yard try misses`, '#ff5d5d', 2.5);
          if (this.practice) return this.after(2.5, () => this.setupDrive(this.practiceSpot));
          this.after(2.8, () => this.oppDrive(clamp(Math.max(20, 100 - (this.los - 7)), 1, 99)));
        }
      }));
    });
  }

  doPunt() {
    this.state = 'special';
    const res = simPunt(this.los);
    this.transition(() => {
      this.user.placeAt(this.ballX + 2, zOfYard(this.los) + 16 * YD, 0);
      this.after(0.7, () => {
        const ball = this.app.ball;
        const from = new THREE.Vector3(this.ballX, 1.0, zOfYard(this.los) + 14 * YD);
        const land = zOfYard(Math.min(this.los + res.gross, 108));
        const T = 4.3;
        ball.launch(from, new THREE.Vector3(rand(-1, 1), (0 - 1 + 0.5 * 9.81 * T * T) / T, (land - from.z) / T), 'kicker', 0.6);
        ball.onGround = null;
        this.audio.tone(70, 0.3, 'sine', 0.8);
        this.hud.toast('PUNT', `${res.gross} yards${res.touchback ? ', touchback' : res.ret ? `, returned ${res.ret}` : ''}`, '#ffb38a', 3);
        this.after(3.4, () => {
          if (this.practice) return this.setupDrive(this.practiceSpot);
          this.oppDrive(res.oppStart);
        });
      });
    });
  }

  // ---------- Road to Glory on defense: their drives, played on the field ----------
  defDrive(startYard) {
    this.onDefense = true;
    this.los = clamp(startYard, 1, 99);
    this.down = 1; this.fd = Math.min(100, this.los + 10); this.ballX = 0;
    this.hud.toast(`${this.oppTeam.name.toUpperCase()} BALL`, `At their ${spotText(this.los).replace('OWN ', '')} · defense, take the field!`, '#ffb38a', 2.2);
    this.after(0.4, () => this.defPlayCall());
  }

  defPlayCall() {
    if (this.finished) return;
    // 4th down: they punt, kick or go for it
    if (this.down === 4) {
      const toGo = this.fd - this.los, dist = 100 - this.los + 17;
      const goForIt = (toGo <= 1 && this.los > 45) || (toGo <= 3 && this.los > 60 && dist > 52) || (this.quarter >= 4 && this.score.opp < this.score.user && this.clock < 240);
      if (!goForIt) return dist <= 55 ? this.oppFieldGoal(dist) : this.oppPunt();
    }
    this.state = 'call';
    this.board(); this.wrist();
    this.applyQueuedFoul();
    this.disposePlay();
    this.app.field.setLines(this.los, this.fd, this.app.settings.yellowLine);
    this.transition(() => {
      this.user.placeAt(this.ballX, zOfYard(this.los) - 7 * YD, Math.PI);
      this.user.takeBall();
      this.app.ball.hide();
      this.app.screens.open('defcall', {
        situation: `${this.oppTeam.name} · ${downText(this.down, this.fd - this.los, this.los)} · Ball on their ${spotText(this.los).replace('OWN ', '')}`,
        pos: this.rtg ? this.rtg.pos : ({ CB1: 'CB', FS: 'S' })[this.defSlot] || 'LB',
        onPick: (cov) => { this.app.ui.hideAll(); this.callDefPlay(cov); },
      });
      this.betweenPlays(false);
    }, 0.2);
  }

  // The offense calls a play from the situation.
  pickOppPlay(read = {}) {
    const toGo = this.fd - this.los;
    const pool = PLAYS.filter((p) => p.type !== 'punt' && p.type !== 'fg' && p.id !== 'hail' && p.id !== 'sneak' && p.id !== 'draw');
    const any = (L) => L[Math.floor(Math.random() * L.length)];
    // they've scouted you: beat the blitz with quick throws and screens, punish a defender who
    // flies downhill with play action over his head
    if (read.blitzWatch && chance(0.5)) return any(pool.filter((p) => p.cat === 'Quick'));
    if (read.attackAggressive && toGo < 15 && chance(0.4)) return any(pool.filter((p) => p.type === 'pa' || (p.cat === 'Deep' && p.id !== 'everts')));
    let pRun = toGo <= 2 ? 0.6 : toGo >= 8 ? 0.2 : 0.45;
    if (this.los > 95) pRun = 0.55;
    const runs = pool.filter((p) => p.type === 'run' || p.type === 'option');
    const passes = pool.filter((p) => !(p.type === 'run' || p.type === 'option'));
    // teams with a playbook on their card lean on their own plays (Air Raid throws, Wing T runs...)
    const pb = this.oppTeam.playbook;
    if (pb && pb.plays && chance(0.6)) {
      const mine = pb.plays.map((id) => pool.find((p) => p.id === id)).filter(Boolean);
      const fit = toGo >= 8 ? mine.filter((p) => !(p.type === 'run' || p.type === 'option')) : mine;
      const L = fit.length ? fit : mine;
      if (L.length) return L[Math.floor(Math.random() * L.length)];
    }
    const list = chance(pRun) ? runs : passes;
    return list[Math.floor(Math.random() * list.length)];
  }

  callDefPlay(cov) {
    this.state = 'presnap';
    this.presnapT = -99; // no snap until the new play is on the field
    this.transition(() => {
      this.disposePlay();
      this.app.ball.hide();
      const read = this.scout.offenseRead();
      const play = this.pickOppPlay(read);
      this.defPlayName = play.name;
      this.scoutNote(read);
      this.play = new Play(this.playCtx({ kind: 'scrimmage', play, losYard: this.los, ballX: this.ballX, fdYard: this.fd, coverage: cov, blitzWatch: read.blitzWatch, flip: chance(0.5), offTeam: this.oppTeam, defTeam: this.userTeam, userRole: 'DEF', userSlot: this.rtg ? this.rtg.slot : this.defSlot || 'MLB', qbAccuracy: clamp(this.oppTeam.off + 2 + this.diff.sim * 0.6, 68, 95) }));
      this.app.ball.onGround = () => this.play && this.play.ballGrounded();
      const q = this.play.userSpot || { x: this.ballX, z: zOfYard(this.los) - 5 * YD, yaw: Math.PI };
      this.user.placeAt(q.x, q.z, q.yaw);
      this.user.takeBall(); // empty-handed on defense
      const c = this.play.offense.find((a) => a.slot === 'C');
      this.app.ball.mesh.visible = true;
      this.app.ball.state = 'snap';
      this.app.ball.mesh.position.set(c.pos.x, 0.12, c.pos.z - 0.35);
      this.app.ball.mesh.rotation.set(0, 0, 0);
      this.drawRoutes();
      this.hud.hint(this.roleHint(play), `${COVERAGE_LABEL[cov]} · tackle whoever has the ball`);
      this.crowd.cheer(this.isHomeUser() ? 0.85 : 0.1, null, 30); // home crowd gets loud on defense
      this.audio.setExcitement(this.isHomeUser() ? 0.8 : 0.15);
      this.presnapT = 0;
    }, 0.15);
  }

  // A defensive snap is over (the result is from their offense's side of the ball).
  handleDefResult(r) {
    const hud = this.hud, c = this.crowd, a = this.audio;
    const mine = r.carrier === 'user';
    switch (r.type) {
      case 'td':
        this.score.opp += 6 + (chance(0.95) ? 1 : 0);
        hud.toast('TOUCHDOWN', `${this.oppTeam.name} score`, '#ff5d5d', 2.5);
        this.app.officials.signalTD(this.app.ball.pos.x, this.app.ball.pos.z);
        this.flashBoard('TOUCHDOWN', this.oppTeam.name.toUpperCase(), '#888888', 3);
        this.tradition('td', 3, false);
        a.boo(2); c.cheer(-0.6, 1, 4);
        this.onDefense = false;
        if (this.quarter > 4) return this.after(3, () => this.gameOver());
        return this.after(3, () => this.afterOppScore());
      case 'safety':
        this.score.user += 2;
        hud.toast('SAFETY!', 'Two points for your defense', '#38d996', 2.5);
        a.cheer(1, 3); c.cheer(1, null, 3);
        this.onDefense = false;
        if (this.quarter > 4) return this.after(3, () => this.gameOver());
        return this.after(3, () => (this.checkQuarterEnd(true) ? null : this.kickReturn()));
      case 'pick6':
        this.onDefense = false;
        hud.toast('PICK SIX!', mine ? 'You took it all the way!' : 'Your defense scores!', '#ffd400', 3);
        return this.userTD({ carrier: mine ? 'user' : r.carrier, type: 'td' });
      case 'int': {
        this.onDefense = false;
        const start = clamp(100 - Math.round(r.endYard), 1, 99);
        hud.toast(r.fumble ? (mine ? 'YOU RECOVERED IT!' : 'FUMBLE RECOVERED!') : mine ? 'YOU PICKED IT OFF!' : 'INTERCEPTION!', `Your ball at the ${spotText(start)}`, '#38d996', 2.5);
        this.flashBoard('TURNOVER!', 'DEFENSE!', '#38d996', 3);
        a.cheer(1, 3); c.cheer(1, -0.4, 4);
        return this.after(2.8, () => { if (this.checkQuarterEnd(true)) return; this.setupDrive(start, 'none'); this.playCall(); });
      }
      default: {
        const newLos = clamp(r.type === 'incomplete' ? this.los : r.endYard, 0.5, 99.5);
        const gained = newLos - this.los;
        this.ballX = clamp(r.carrier && r.carrier.pos ? r.carrier.pos.x : this.ballX, -5.6, 5.6);
        let text, color = '#38d996';
        if (r.type === 'sack') { text = 'SACK!'; c.cheer(1, null, 2.5); a.cheer(0.9, 2); }
        else if (r.type === 'incomplete') { text = 'INCOMPLETE'; c.cheer(0.7, null, 2); a.cheer(0.5, 1.5); }
        else if (gained <= 0) { text = gained < 0 ? `STUFFED! LOSS OF ${Math.round(-gained)}` : 'NO GAIN!'; c.cheer(0.9, null, 2); a.cheer(0.7, 2); }
        else { text = `${Math.round(gained)} YD GAIN`; color = gained >= 10 ? '#ff5d5d' : '#ffb38a'; if (gained >= 15) { a.groan('aww'); c.cheer(-0.4, null, 2); } }
        let sub = '';
        this.los = newLos;
        if (newLos >= this.fd) {
          this.down = 1; this.fd = Math.min(100, newLos + 10);
          sub = `${this.oppTeam.name} first down`;
        } else {
          this.down++;
          if (this.down === 3) this.tradition('third', 2.6, true); // our crowd, while they face 3rd down
          if (this.down > 4) {
            this.onDefense = false;
            hud.toast('STOPPED ON DOWNS!', 'Your ball', '#38d996', 2.5);
            this.flashBoard('DEFENSE!', 'TURNOVER ON DOWNS', '#38d996', 3);
            a.cheer(1, 3); c.cheer(1, -0.4, 4);
            const start = clamp(100 - Math.round(this.los), 1, 99);
            return this.after(2.8, () => { if (this.checkQuarterEnd(true)) return; this.setupDrive(start, 'none'); this.playCall(); });
          }
        }
        hud.toast(text, sub || downText(this.down, this.fd - this.los, this.los), color, 2.2);
        if (!r.clockStops) this.tickClock(Math.min(this.clock, this.quarter % 2 === 0 && this.clock < 120 ? 12 : 26));
        return this.after(2.4, () => (this.checkQuarterEnd() ? null : this.defPlayCall()));
      }
    }
  }

  oppFieldGoal(dist) {
    const good = chance(fgChance(dist));
    this.state = 'special';
    this.hud.toast(`${this.oppTeam.name.toUpperCase()} FIELD GOAL`, `${dist} yards...`, '#ffb38a', 2);
    this.transition(() => {
      this.disposePlay();
      this.user.placeAt(this.ballX + 2, zOfYard(this.los) - 8 * YD, Math.PI);
      this.after(0.8, () => this.kickCinematic(zOfYard(this.los) + 7 * YD, good, dist, () => {
        this.onDefense = false;
        if (good) {
          this.score.opp += 3;
          this.hud.toast('IT\'S GOOD', `${this.oppTeam.name} +3`, '#ff5d5d', 2.2);
          this.board();
          if (this.quarter > 4) return this.after(2.5, () => this.gameOver());
          return this.after(2.5, () => this.afterOppScore());
        }
        this.hud.toast('NO GOOD!', 'They missed it', '#38d996', 2.2);
        this.audio.cheer(1, 2.5);
        this.after(2.5, () => { if (this.checkQuarterEnd(true)) return; this.setupDrive(clamp(Math.max(20, 100 - (this.los - 7)), 1, 99), 'none'); this.playCall(); });
      }));
    });
  }

  oppPunt() {
    this.onDefense = false;
    this.hud.toast(`${this.oppTeam.name.toUpperCase()} PUNT`, 'Defense held!', '#38d996', 2);
    this.audio.cheer(0.8, 2);
    this.after(1.6, () => (this.checkQuarterEnd(true) ? null : this.kickReturn(true, clamp(100 - Math.round(this.los), 5, 95))));
  }

  // You play defense: your team's offense is simulated.
  userSimDrive() {
    if (this.finished) return;
    this.state = 'opp';
    this.onDefense = false;
    this.disposePlay();
    this.app.ball.hide();
    const startYard = this.los;
    const clockLeft = this.quarter > 4 ? this.clock : this.clock + (this.quarter % 2 === 1 ? 900 : 0);
    const res = simDrive({ off: this.userTeam.off, def: this.oppTeam.def, bonus: -this.diff.sim * 0.4, startYard, clockLeft });
    this.transition(() => {
      this.user.placeAt(FIELD.halfWidth + 6, 0, Math.PI / 2);
      this.driveSummary({
        team: this.userTeam, start: startYard, res, mine: true,
        onContinue: () => { this.app.ui.hideAll(); this.applyUserDrive(res); },
      });
      this.board({ message: null });
      this.crowd.cheer(0.6, null, 6);
      this.after(2.2, () => {
        if (res.result === 'td') { this.audio.cheer(1, 3); this.crowd.cheer(1, 0, 4); this.flashBoard('TOUCHDOWN', this.userTeam.name.toUpperCase(), '#ffd400', 3); this.app.fx.fireworks([this.userTeam.primary, 0xffffff], 4); this.tradition('td', 3.4, true); }
        else if (res.result === 'fg') { this.audio.cheer(0.7, 2); }
        else if (res.result === 'int' || res.result === 'fumble' || res.result === 'downs') { this.audio.groan('aww'); this.crowd.cheer(-0.4, 0.9, 2); }
      });
      this.oppAuto = this.after(12, () => { if (this.state === 'opp' && this.app.ui.isOpen(this.app.screens.panels.oppDrive)) { this.app.ui.hideAll(); this.applyUserDrive(res); } });
    });
  }

  applyUserDrive(res) {
    if (this.state !== 'opp') return;
    this.state = 'post';
    if (this.quarter > 4) this.clock = Math.max(0, this.clock - res.timeUsed);
    else if (res.timeUsed >= this.clock && this.quarter % 2 === 1) {
      const spill = res.timeUsed - this.clock;
      this.quarter++; this.clock = Math.max(1, 900 - spill);
    } else this.clock = Math.max(0, this.clock - res.timeUsed);
    switch (res.result) {
      case 'td':
        this.score.user += 6 + (res.pat ? 1 : 0); this.board();
        if (this.quarter > 4) return this.gameOver();
        return this.afterUserScore();
      case 'fg':
        this.score.user += 3; this.board();
        if (this.quarter > 4) return this.gameOver();
        return this.afterUserScore();
      case 'safety':
        this.score.opp += 2; this.board();
        if (this.quarter > 4) return this.gameOver();
        if (this.checkQuarterEnd(true)) return;
        return this.oppDrive(clamp(Math.round(rand(30, 45)), 20, 60));
      case 'punt':
        if (this.checkQuarterEnd(true)) return;
        return this.oppDrive(simPunt(Math.round(res.endYard)).oppStart);
      case 'int': case 'fumble': case 'downs':
        if (this.checkQuarterEnd(true)) return;
        return this.oppDrive(clamp(100 - Math.round(res.endYard), 1, 99));
      case 'missfg':
        if (this.checkQuarterEnd(true)) return;
        return this.oppDrive(clamp(Math.max(20, 100 - (Math.round(res.endYard) - 7)), 1, 99));
      case 'half':
      default:
        this.clock = 0;
        return this.checkQuarterEnd(true);
    }
  }

  // ---------- opponent possessions (simulated) ----------
  oppDrive(startYard) {
    if (this.finished) return;
    if (this.practice) return this.setupDrive(this.practiceSpot);
    if ((this.role === 'DEF' && !this.benched()) || this.bothSides) { this.checkSubIn(); return this.defDrive(startYard); }
    if (this.foulQueued) { this.foulQueued = null; startYard = Math.min(80, startYard + 15); }
    this.state = 'opp';
    this.disposePlay();
    this.app.ball.hide();
    const clockLeft = this.quarter > 4 ? this.clock : this.clock + (this.quarter % 2 === 1 ? 900 : 0);
    const res = simDrive({ off: this.oppTeam.off, def: this.userTeam.def, bonus: this.diff.sim, startYard, clockLeft });
    this.lastOpp = res;
    // move you to the sideline to watch
    this.transition(() => {
      this.user.placeAt(FIELD.halfWidth + 6, 0, Math.PI / 2);
      const mu = this.audio.music;
      if (mu && !this.practice) {
        mu.setChatter(0.7); mu.setFieldChatter(null);
        if (this.audio.vol.music > 0) { mu.stop(0.3); mu.play('stand', { once: true }); }
        if (this.isHomeUser()) this.after(1.2, () => mu.startChant('defense', 5, 0.55));
      }
      this.driveSummary({
        team: this.oppTeam, start: startYard, res,
        onContinue: () => { this.app.ui.hideAll(); this.applyOppDrive(res); },
      });
      this.board({ message: null });
      this.crowd.cheer(0.75, 0.6, 6);
      this.audio.setExcitement(0.75);
      this.audio.claps(4);
      if (chance(0.35)) this.crowd.startWave();
      // reactions to the result after a beat
      this.after(2.2, () => {
        if (res.result === 'td') { this.audio.boo(2.5); this.crowd.cheer(-0.6, 1, 4); this.flashBoard('TOUCHDOWN', this.oppTeam.name.toUpperCase(), '#888888', 3); this.tradition('td', 3.4, false); }
        else if (res.result === 'fg') { this.audio.groan('aww'); this.crowd.cheer(-0.3, 0.9, 2); }
        else if (res.result === 'int' || res.result === 'fumble' || res.result === 'downs' || res.result === 'missfg') { this.audio.cheer(1, 3); this.crowd.cheer(1, -0.4, 4); this.flashBoard('TURNOVER!', 'DEFENSE!', '#38d996', 3); }
        else if (res.result === 'punt') { this.audio.cheer(0.7, 2); this.crowd.cheer(0.8, null, 3); this.flashBoard('DEFENSE!', 'THREE AND OUT', '#38d996', 3); }
      });
      this.oppAuto = this.after(12, () => { if (this.state === 'opp' && this.app.ui.isOpen(this.app.screens.panels.oppDrive)) { this.app.ui.hideAll(); this.applyOppDrive(res); } });
    });
  }

  applyOppDrive(res) {
    if (this.state !== 'opp') return;
    this.state = 'post';
    // clock
    if (this.quarter > 4) this.clock = Math.max(0, this.clock - res.timeUsed);
    else if (res.timeUsed >= this.clock && this.quarter % 2 === 1) {
      const spill = res.timeUsed - this.clock;
      this.quarter++; this.clock = Math.max(1, 900 - spill);
      this.hud.toast(`END OF ${this.quarter - 1 === 1 ? '1ST' : '3RD'} QUARTER`, '', '#ffb38a', 1.8);
    } else this.clock = Math.max(0, this.clock - res.timeUsed);
    switch (res.result) {
      case 'td':
        this.score.opp += 6 + (res.pat ? 1 : 0);
        if (this.quarter > 4) return this.gameOver();
        return this.afterOppScore();
      case 'fg':
        this.score.opp += 3;
        if (this.quarter > 4) return this.gameOver();
        return this.afterOppScore();
      case 'safety':
        this.score.user += 2;
        if (this.quarter > 4) return this.gameOver();
        if (this.checkQuarterEnd(true)) return;
        return this.kickReturn();
      case 'punt': {
        if (this.checkQuarterEnd(true)) return;
        return this.kickReturn(true, clamp(100 - Math.round(res.endYard), 5, 95));
      }
      case 'int': case 'fumble': case 'downs': {
        if (this.checkQuarterEnd(true)) return;
        let start = clamp(100 - Math.round(res.endYard), 1, 99);
        if (res.result === 'int' && start <= 3) { start = 20; this.hud.toast('TOUCHBACK', 'Picked off in the end zone', '#38d996', 2); }
        this.setupDrive(start, 'none');
        return this.playCall();
      }
      case 'missfg':
        if (this.checkQuarterEnd(true)) return;
        this.setupDrive(clamp(Math.max(20, 100 - (Math.round(res.endYard) - 7)), 1, 99), 'none');
        return this.playCall();
      case 'half':
      default:
        this.clock = 0;
        return this.checkQuarterEnd(true);
    }
  }

  afterOppScore() {
    this.board();
    if (this.checkQuarterEnd(true)) return;
    this.kickReturn();
  }

  // Returns true if the quarter/half/game ended (and the flow was taken over).
  checkQuarterEnd(possessionChange = false) {
    if (this.practice) return false;
    if (this.twoMinute) {
      this.twoMinute = false;
      this.hud.toast('TWO MINUTE WARNING', '', '#ffd400', 2);
      this.audio.horn();
    }
    if (this.clock > 0) return false;
    const q = this.quarter;
    if (q === 1 || q === 3) {
      this.quarter++; this.clock = 900;
      this.hud.toast(`END OF ${q === 1 ? '1ST' : '3RD'} QUARTER`, '', '#ffb38a', 2);
      this.board();
      return false; // keep playing the same possession
    }
    if (q === 2) { this.halftime(); return true; }
    if (q === 4 || q > 4) {
      if (this.score.user === this.score.opp && q === 4) { this.overtime(); return true; }
      this.gameOver();
      return true;
    }
    return false;
  }

  halftime() {
    this.state = 'half';
    this.disposePlay();
    this.app.ball.hide();
    this.flashBoard('HALFTIME', `${this.userTeam.id} ${this.score.user} - ${this.oppTeam.id} ${this.score.opp}`, '#ff5a1f', 8);
    this.app.fx.fireworks([0xffffff, this.userTeam.primary, 0xffd400], 6);
    if (this.audio.music && this.audio.vol.music > 0) { this.audio.music.stop(0.3); this.audio.music.play('fight', { once: true }); this.audio.music.setChatter(0.8); } else this.audio.charge();
    this.transition(() => {
      this.user.placeAt(0, 0, 0);
      if (this.fastBench && this.benched()) {
        // skipping to your snaps: no halftime stop
        this.quarter = 3; this.clock = 900;
        const receiver = this.openingReceiver === 'user' ? 'opp' : 'user';
        this.after(0.6, () => (receiver === 'user' ? this.kickReturn() : this.kickoffToOpp()));
        return;
      }
      this.app.screens.open('halftime', {
        stats: this.gstats, score: this.score, user: this.userTeam, opp: this.oppTeam,
        onContinue: () => {
          this.app.ui.hideAll();
          this.quarter = 3; this.clock = 900;
          const receiver = this.openingReceiver === 'user' ? 'opp' : 'user';
          this.hud.toast('SECOND HALF', receiver === 'user' ? 'You receive' : 'You kick off', '#ffb38a', 2);
          this.after(1.5, () => (receiver === 'user' ? this.kickReturn() : this.kickoffToOpp()));
        },
      });
    });
  }

  overtime() {
    this.quarter = 5; this.clock = 600;
    this.hud.toast('OVERTIME', 'Sudden death: next score wins', '#ffd400', 3);
    this.flashBoard('OVERTIME', 'SUDDEN DEATH', '#ffd400', 4);
    this.audio.horn();
    this.crowd.cheer(1, 0.8, 4);
    const userFirst = chance(0.5);
    this.after(3, () => (userFirst ? this.kickReturn() : this.kickoffToOpp()));
  }

  gameOver() {
    if (this.finished) return;
    this.finished = true;
    this.state = 'final';
    this.disposePlay();
    this.app.ball.hide();
    const won = this.score.user > this.score.opp, tie = this.score.user === this.score.opp;
    this.flashBoard(won ? 'VICTORY!' : tie ? 'TIE GAME' : 'FINAL', `${this.userTeam.id} ${this.score.user} - ${this.oppTeam.id} ${this.score.opp}`, won ? '#ffd400' : '#888888', 30);
    if (won) {
      this.app.fx.fireworks([this.userTeam.primary, this.userTeam.secondary, 0xffd400, 0xffffff], 12);
      this.crowd.cheer(1, -0.5, 12); this.audio.cheer(1, 6); this.audio.horn();
      if (this.audio.music) { this.audio.music.cheer(0.8); this.audio.music.play('fight', { once: true }); }
      this.app.sideline.celebrate(0, 10);
    } else { this.crowd.cheer(-0.6, 1, 8); this.audio.groan('aww'); }
    this.transition(() => {
      this.user.placeAt(0, zOfYard(50), 0);
      if (won) this.app.fx.confettiAt(this.user.head);
      this.app.onGameOver(this, { won, tie });
    });
  }

  // ---------- pause / practice options ----------
  setPracticeSpot(y) { this.practiceSpot = y; this.setupDrive(y, 'none'); this.app.ui.hideAll(); this.playCall(); }

  restartPlay() {
    // practice: re-run from the current spot
    this.app.ui.hideAll();
    this.playCall();
  }

  dispose() {
    this.disposePlay();
    this.assign.dispose(this.app.scene);
    this.timers = [];
  }
}

