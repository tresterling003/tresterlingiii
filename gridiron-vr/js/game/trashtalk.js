// Sideline trash talk. Between plays, walk over to the other team's bench and talk some trash
// (B on the right controller, T on a computer, TALK on a phone). The whole bench answers: they turn
// to you, get loud and wave you off, speech bubbles fly, the bench roars and the crowd goes "ooh".
// Wander close without saying anything and they chirp at you anyway. Overdo it and the referee
// has a word, and then a flag (15 yards, unsportsmanlike conduct).
//
// On the field: after the whistle, get in the face of the guy you just beat (or who just hit you)
// and talk. He talks back. The officials are on the field now (officials.js): with one within ten
// yards it's a real chance of a flag, more each time you do it; out of their sight you'll usually
// get away with it. A flag after the play is walked off on the next play (or the kickoff).
//
// After your team scores: TALK celebrates. Your teammates run over and mob you and your bench
// goes wild. Do it in front of their bench, or keep going with an official watching, and it's
// excessive celebration: 15 yards on the kickoff.
//
// Voices: the user's own recordings (audio/voices/, see SCRIPT.md there): 10 to 15 different
// people on the bench at once. Without recordings the bench is a wordless group roar (no
// computer voices).
import * as THREE from 'three';
import { FIELD } from '../core/util.js';
import { VOICES_ON } from '../core/voices.js';
let voiceTipShown = false; // the 'record your voices' tip shows once per visit

const BENCH_X = -(FIELD.halfWidth + 9.5); // the other team's bench (sideline.js)
const NEAR = 8, CHIRP = 4.5;
const IN_FACE = 3.6;      // metres: close enough to talk to a player after the whistle
const REF_SEES = 9.2;     // metres (10 yards): an official this close hears it

// what the other guy says back (speech bubble; his voice is the user's recording, see voices.js)
const BACK_LINES = [
  'GET OUT MY FACE!', 'LUCKY!', 'DO IT AGAIN!', 'WHO ARE YOU?', 'SCOREBOARD!', 'NEXT PLAY!',
  'I\'LL BE HERE ALL DAY!', 'RUN THAT BACK!', 'NOT ON MY WATCH!', 'TALK IS CHEAP!',
];
const CELEBRATIONS = ['THE BOW', 'SPIKE IT!', 'THE SALUTE', 'BIRD WINGS', 'THE SHIMMY', 'BALL ON THE PYLON', 'THE STATUE', 'MOB TIME!'];
const FIELD_LINES = [
  'TOO SLOW!', 'YOU CAN\'T GUARD ME!', 'GET USED TO IT!', 'ALL DAY!', 'SIT DOWN!', 'MY HOUSE!',
  'TELL YOUR COACH!', 'THAT\'S A REP FOR ME!', 'SEE YOU NEXT PLAY!',
];

const THEIR_LINES = [
  'WRONG SIDELINE, BUDDY!', 'SCOREBOARD!', 'YOU LOST?', 'WHO INVITED THIS GUY?', 'NICE VISOR. CUTE.',
  'WE GOT FILM ON YOU!', 'GO BACK TO YOUR BENCH!', 'WAIT TILL THE 4TH!', 'SEE YOU ON 3RD DOWN!',
  'THAT A FAST JOG?', 'HYDRATE AND GO HOME!', 'NICE TRY, ROOKIE!', 'TELL YOUR LINE WE SAID HI!',
  'YOU\'RE ON OUR GRASS!', 'NOT TODAY!', 'BACKUP ENERGY!', 'WE\'RE NOT SCARED!', 'BOOOO!',
  'CHECK THE SCOREBOARD!', 'WHO\'S YOUR TAILOR?', 'SIT DOWN!', 'ALL TALK!',
];
const MY_LINES = [
  'YOU GUYS ARE COOKED!', 'CAN\'T GUARD ME!', 'WARM UP THE BUS!', 'I\'M EATING TONIGHT!', 'ALL DAY!',
  'TOO SMALL!', 'SEE YOU IN THE END ZONE!', 'GET YOUR CORNER SOME HELP!', 'IT\'S MY HOUSE!',
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class TrashTalk {
  constructor(app) {
    this.app = app;
    this.bubbles = [];
    this.cool = 0; this.chirpCool = 0;
    this.count = 0; this.matchRef = null;
    this.near = false;
    this.target = null;     // the opposing player in front of you after the whistle
    this.fieldCount = 0; this.fieldPlay = null;
    this.celCount = 0; this.celPlay = null;
  }

  // your team just scored and the play is still on the screen
  canCelebrate() {
    const m = this.app.match, play = m && m.play;
    if (!m || m.finished || this.app.paused || this.app.replay.active || !play || play.phase !== 'dead' || m.state === 'pat') return false;
    const r = play.result;
    if (!r) return false;
    return (r.type === 'td' && !play.userDef) || (r.type === 'pick6' && play.userDef);
  }

  // between plays and close enough to their bench?
  eligible() {
    const m = this.app.match;
    if (!m || m.finished || this.app.paused || this.app.replay.active) return false;
    const play = m.play;
    return m.state === 'call' || m.state === 'opp' || (play && play.phase === 'dead');
  }

  update(dt) {
    const app = this.app, u = app.user;
    this.cool = Math.max(0, this.cool - dt); this.chirpCool = Math.max(0, this.chirpCool - dt);
    if (app.match !== this.matchRef) { this.matchRef = app.match; this.count = 0; }
    const ok = this.eligible();
    const d = ok ? Math.abs(u.head.x - BENCH_X) : 99;
    const inZ = Math.abs(u.head.z) < 22;
    // during a play: run down their sideline and a few of them get on you as you go by
    const pl = app.match && app.match.play;
    if (!ok && pl && pl.phase === 'live' && !app.paused && !app.replay.active && inZ && this.chirpCool <= 0 && u.head.x < -(FIELD.halfWidth - 3.5)) {
      this.chirpCool = 16;
      if (!app.voices.sideline(1, 'chirp', 0.85) && app.audio.benchRoar) app.audio.benchRoar(0.4);
    }
    const wasNear = this.near;
    const cel = this.canCelebrate();
    const bench = !cel && ok && inZ && d < NEAR;
    this.target = ok && !bench && !cel ? this.inFace() : null;
    this.near = cel || bench || !!this.target;
    if (cel) {
      const xr = app.input.xr;
      if (this.cool <= 0) app.hud.hint(xr ? 'B: CELEBRATE' : app.input.touchMode ? 'CELEBRATE' : 'T: CELEBRATE', 'your team mobs you. not in front of their bench!');
      const press = xr ? app.input.hands.right.pressed('b') : app.input.keyPressed('KeyT');
      if (press && this.cool <= 0) this.celebrate();
    } else if (this.target) {
      const xr = app.input.xr;
      if (this.cool <= 0) app.hud.hint(xr ? 'B: TALK TRASH' : app.input.touchMode ? 'TALK TRASH' : 'T: TALK TRASH', 'in his face. the refs are watching');
      const press = xr ? app.input.hands.right.pressed('b') : app.input.keyPressed('KeyT');
      if (press && this.cool <= 0) this.fieldTaunt(this.target);
    } else if (this.near) {
      const xr = app.input.xr;
      if (this.cool <= 0) app.hud.hint(xr ? 'B: TALK TRASH' : app.input.touchMode ? 'TALK TRASH' : 'T: TALK TRASH', 'their whole bench will hear it');
      const press = xr ? app.input.hands.right.pressed('b') : app.input.keyPressed('KeyT');
      if (press && this.cool <= 0) this.taunt();
      else if (d < CHIRP && this.chirpCool <= 0 && this.cool <= 0) this.chirp();
    } else if (wasNear) app.hud.clearHint();
    this.tickBubbles(dt);
  }

  // you said something: the whole bench answers
  taunt() {
    const app = this.app, u = app.user;
    this.cool = 3.5; this.chirpCool = 12; this.count++;
    app.hud.clearHint();
    app.hud.toast(pick(MY_LINES), 'you, to their sideline', '#f5d21c', 1.8);
    app.sideline.react(1, 4, u.head.x, u.head.z);
    const people = app.sideline.people.filter((p) => p.side === 1 && !p.coach);
    for (let k = 0; k < 4 && people.length; k++) {
      const p = people.splice(Math.floor(Math.random() * people.length), 1)[0];
      app.after(0.35 + k * 0.45, () => this.bubble(p, this.line()));
    }
    this.voice('trash', 1);
    app.audio.groan('ooh');
    // the officials keep count, sooner with one of them standing right there (the line judge
    // works this sideline)
    const n = app.officials.nearest(u.head.x, u.head.z);
    const close = n.o && n.d < REF_SEES * 1.4;
    const refAt = () => (n.o ? app.voices.one('ref', n.o.x, n.o.z) : app.voices.one('ref', BENCH_X + 7, u.head.z + 4));
    const warnAt = close ? 2 : 3;
    if (this.count === warnAt) app.after(1.6, () => { app.audio.whistle(); refAt(); app.hud.toast('REF: KNOCK IT OFF', 'one more and it\'s a flag', '#f2f2f2', 2.4); });
    if (this.count > warnAt && app.match && app.match.taunting) {
      app.after(1.6, () => { app.audio.whistle(); app.officials.throwFlag(u.head.x, u.head.z); refAt(); app.match.taunting(); });
      this.count = 1;
    }
  }

  // touchdown celebration
  celebrate() {
    const app = this.app, u = app.user, m = app.match, play = m.play;
    if (play !== this.celPlay) { this.celPlay = play; this.celCount = 0; }
    this.cool = 2.2; this.celCount++;
    app.hud.clearHint();
    app.hud.toast(pick(CELEBRATIONS), this.celCount === 1 ? 'your team mobs you' : 'still going...', '#ffd400', 1.8);
    play.mob = { x: u.head.x, z: u.head.z };
    app.sideline.celebrate(0, 5);
    app.voices.sideline(0, 'hype', 1);
    app.audio.cheer(0.8, 2.5);
    app.input.pulseBoth(0.6, 160);
    // in front of their bench, or overdoing it with an official watching: a flag
    const n = app.officials.nearest(u.head.x, u.head.z);
    const atBench = Math.abs(u.head.x - BENCH_X) < 12 && Math.abs(u.head.z) < 26;
    const sees = n.o && n.d < REF_SEES * 1.6;
    const pFlag = atBench ? 0.7 : this.celCount >= 2 ? (sees ? 0.55 : 0.2) : 0;
    if (atBench) { app.sideline.react(1, 3, u.head.x, u.head.z); this.voice('trash', 1); }
    if (Math.random() < pFlag) {
      app.after(1.2, () => {
        app.audio.whistle();
        const o = app.officials.throwFlag(u.head.x, u.head.z) || n.o;
        if (o) app.voices.one('ref', o.x, o.z);
        m.taunting('celebration');
      });
    }
  }

  // after the whistle: the nearest opposing player within reach
  inFace() {
    const m = this.app.match, play = m && m.play, h = this.app.user.head;
    if (!play || play.phase !== 'dead') return null;
    let best = null, bd = IN_FACE;
    for (const a of play.athletes) {
      if (a.side !== (play.foeSide ?? 1) || !a.pos) continue;
      const d = Math.hypot(a.pos.x - h.x, a.pos.z - h.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  // you said something to him: he says something back, and maybe an official saw it
  fieldTaunt(p) {
    const app = this.app, u = app.user, m = app.match;
    if (m.play !== this.fieldPlay) { this.fieldPlay = m.play; this.fieldCount = 0; }
    this.cool = 2.8; this.fieldCount++;
    app.hud.clearHint();
    app.hud.toast(pick(FIELD_LINES), 'you, in his face', '#f5d21c', 1.6);
    app.after(0.5, () => {
      this.bubble({ x: p.pos.x, z: p.pos.z }, pick(BACK_LINES));
      app.voices.field(p, 'beat', p.pos.x, p.pos.z);
    });
    app.audio.groan('ooh');
    const n = app.officials.nearest(u.head.x, u.head.z);
    const sees = n.o && n.d < REF_SEES;
    const pFlag = sees ? Math.min(0.85, 0.4 + 0.22 * (this.fieldCount - 1)) : 0.05;
    if (Math.random() < pFlag) {
      app.after(1.1, () => {
        app.audio.whistle();
        const o = app.officials.throwFlag(u.head.x, u.head.z) || n.o;
        if (o) app.voices.one('ref', o.x, o.z);
        m.taunting();
      });
    } else if (sees && this.fieldCount === 1) {
      app.after(1.2, () => { app.voices.one('ref', n.o.x, n.o.z); app.hud.toast('REF: BREAK IT UP', 'he\'s watching you', '#f2f2f2', 2); });
    }
  }

  // you wandered too close: a couple of them let you hear it
  chirp() {
    const app = this.app;
    this.chirpCool = 14;
    app.sideline.react(1, 2.2, app.user.head.x, app.user.head.z, 0.4);
    const people = app.sideline.people.filter((p) => p.side === 1 && !p.coach);
    for (let k = 0; k < 2 && people.length; k++) {
      const p = people.splice(Math.floor(Math.random() * people.length), 1)[0];
      app.after(0.2 + k * 0.6, () => this.bubble(p, this.line()));
    }
    this.voice('chirp', 0.55);
  }

  line() {
    const m = this.app.match, t = m && m.oppTeam;
    return pick((t && t.trash_talk && t.trash_talk.length ? t.trash_talk.map((s) => String(s).toUpperCase()) : THEIR_LINES));
  }

  // the whole bench in the user's recorded voices, else a wordless roar
  voice(mood, level) {
    if (this.app.voices.sideline(1, mood, mood === 'chirp' ? 0.9 : 1)) return;
    if (this.app.audio.benchRoar) this.app.audio.benchRoar(level);
    // no recordings yet: say once where to make them
    if (VOICES_ON && !this.app.voices.recorded && !voiceTipShown && mood !== 'chirp') {
      voiceTipShown = true;
      this.app.hud.toast('NO VOICES YET', 'record yours in the VOICE BOOTH on the start screen', '#ffd400', 4);
    }
  }

  bubble(p, text) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 150;
    const g = cv.getContext('2d');
    g.font = '900 46px "Teko", "Arial Black", Impact, sans-serif';
    const w = Math.min(492, g.measureText(text).width + 56);
    const x0 = (512 - w) / 2;
    g.fillStyle = '#ffffff'; g.strokeStyle = '#15171c'; g.lineWidth = 6;
    g.beginPath(); g.roundRect(x0, 8, w, 96, 26); g.moveTo(236, 102); g.lineTo(256, 140); g.lineTo(276, 102); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(238, 96, 36, 10);
    g.fillStyle = '#15171c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(256, 58); g.scale(Math.min(1, 460 / Math.max(1, w - 50)), 1); g.fillText(text, 0, 0); g.restore();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
    spr.renderOrder = 20;
    spr.scale.set(1.9, 0.56, 1);
    spr.position.set(p.x, 2.55, p.z);
    this.app.scene.add(spr);
    this.bubbles.push({ spr, t: 0, life: 2.6 });
  }

  tickBubbles(dt) {
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.t += dt;
      b.spr.position.y += dt * 0.25;
      const k = Math.min(1, b.t / 0.15);
      b.spr.material.opacity = b.t > b.life - 0.4 ? Math.max(0, (b.life - b.t) / 0.4) : 1;
      b.spr.scale.set(1.9 * (0.7 + 0.3 * k), 0.56 * (0.7 + 0.3 * k), 1);
      if (b.t >= b.life) { this.app.scene.remove(b.spr); b.spr.material.map.dispose(); b.spr.material.dispose(); this.bubbles.splice(i, 1); }
    }
  }

  clear() { for (const b of this.bubbles) { this.app.scene.remove(b.spr); b.spr.material.map.dispose(); b.spr.material.dispose(); } this.bubbles = []; }
}
