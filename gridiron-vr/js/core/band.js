// Stadium music and voices, all synthesized with the Web Audio API (no audio files):
//  - a marching band in the stands: drumline (snares, tenors, tuned bass drums, cymbals) and
//    brass sections (trumpets, mellophones, trombones, sousaphones) playing original fight songs,
//    stand tunes and drum cadences, scheduled bar by bar so it can stop cleanly at the snap;
//  - crowd chants ("DE-FENSE!", "LET'S GO!") from a choir of formant-filtered voices with claps;
//  - crowd chatter: a murmur of many people talking;
//  - player chatter on the field, through the browser's speech synthesis.
// All the tunes here are original.

const BPM_MARCH = 132;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- original tunes ----------
// Melody notes: [midi, beats] (0 = rest). Chords per bar: [root midi, 'M' | '7' | 'm'].
// Tunes are in 2/4 march time (2 beats a bar) unless `beats` says otherwise.
const TUNES = {
  // "Blaze Away": the fight song, after touchdowns and at halftime
  fight: {
    bpm: 136, beats: 2,
    mel: [
      [65, 0.5], [70, 0.5], [74, 0.5], [77, 0.5], [74, 1], [70, 1],
      [72, 0.5], [74, 0.5], [75, 0.5], [72, 0.5], [77, 2],
      [79, 0.5], [77, 0.5], [75, 0.5], [74, 0.5], [72, 0.5], [70, 0.5], [69, 0.5], [70, 0.5],
      [72, 1], [65, 1], [70, 1.5], [0, 0.5],
      [74, 0.5], [74, 0.5], [74, 0.5], [75, 0.5], [77, 1], [74, 1],
      [75, 0.5], [75, 0.5], [75, 0.5], [77, 0.5], [79, 2],
      [81, 0.5], [79, 0.5], [77, 0.5], [75, 0.5], [74, 0.5], [72, 0.5], [70, 0.5], [74, 0.5],
      [72, 1], [77, 1], [82, 1.5], [0, 0.5],
    ],
    chords: [[58, 'M'], [58, 'M'], [53, '7'], [53, 'M'], [51, 'M'], [58, 'M'], [53, '7'], [58, 'M'],
      [58, 'M'], [51, 'M'], [53, '7'], [53, '7'], [51, 'M'], [58, 'M'], [53, '7'], [58, 'M']],
  },
  // "Fourth Quarter": a swaggering minor stand tune for timeouts and the other team's ball
  stand: {
    bpm: 108, beats: 4,
    mel: [
      [67, 0.75], [67, 0.25], [70, 0.5], [72, 0.5], [74, 1], [0, 1],
      [72, 0.5], [70, 0.5], [67, 0.5], [70, 0.5], [67, 1.5], [0, 0.5],
      [67, 0.75], [67, 0.25], [70, 0.5], [72, 0.5], [74, 0.5], [77, 0.5], [74, 1],
      [72, 0.5], [74, 0.5], [70, 0.5], [69, 0.5], [67, 2],
    ],
    chords: [[55, 'm'], [55, 'm'], [55, 'm'], [50, '7']],
  },
  // "Charge Up": a short rising fanfare to get the crowd going
  charge: {
    bpm: 150, beats: 2,
    mel: [[65, 1 / 3], [70, 1 / 3], [74, 1 / 3], [77, 1], [74, 0.5], [77, 2.5], [0, 1]],
    chords: [[58, 'M'], [58, 'M'], [58, 'M']],
  },
};

const CHORD = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10] };

// Drum cadences: 16 sixteenths a bar. s = snare (2 accent, 1 tap, 3 flam), t = tenors (drum 1-4),
// b = bass drums (1-5 high to low), c = cymbal.
const CADENCES = [
  { s: '2.1.2.1.2.1.2112', t: '1...2...3.4.1...', b: '1...2...3...4.5.', c: 'x...............' },
  { s: '2.112.112.112.33', t: '..1...2...3...4.', b: '1..2..3..4..5...', c: '........x.......' },
  { s: '3...2.1.3...2121', t: '1.2.3.4.4.3.2.1.', b: '1.....5.1.....5.', c: 'x.......x.......' },
  { s: '2111211121112121', t: '1...........4321', b: '1...1...1...1...', c: '................' },
];

// Player chatter (all generic calls)
const CHATTER = {
  offense: ['Mike is fifty-four!', 'Watch the blitz!', 'Check! Check!', 'Blue eighty! Blue eighty!', 'Here we go, here we go!', 'Easy, easy!', 'Let\'s eat!', 'Set! Set!', 'Same thing, same thing!', 'Kill, kill!'],
  defense: ['Watch the run!', 'Pass! Pass!', 'Strong right!', 'Shift! Shift!', 'Eyes on the quarterback!', 'Let\'s go D!', 'Motion left!', 'Run it, run it!', 'Stay home!', 'Green dog!'],
  big: ['Let\'s go!', 'Woo!', 'That\'s what I\'m talking about!', 'Big time!', 'Let\'s go baby!'],
  stop: ['Good stick!', 'Get up, get up!', 'That\'s us!', 'Way to fly!', 'Rally! Rally!'],
};

export class StadiumMusic {
  constructor(audio) {
    this.a = audio;
    const ctx = this.ctx = audio.ctx;
    // the band sits in a corner of the stands: panned, a little dull, lots of room
    this.out = ctx.createGain(); this.out.gain.value = 0.55;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
    this.out.connect(lp);
    if (pan) { pan.pan.value = -0.35; lp.connect(pan); pan.connect(audio.musicBus); } else lp.connect(audio.musicBus);
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(2.6, 2.2);
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    lp.connect(this.verb); this.verb.connect(wet); wet.connect(audio.musicBus);
    // crowd voices share the room
    this.crowdOut = ctx.createGain(); this.crowdOut.gain.value = 0.9;
    this.crowdOut.connect(audio.crowdBus);
    const cw = ctx.createGain(); cw.gain.value = 0.35;
    this.crowdOut.connect(this.verb); this.verb.connect(cw); cw.connect(audio.crowdBus);

    this.perf = null;      // what the band is playing now
    this.chant = null;     // crowd chant in progress
    this.chatT = 3;
    this.chatMode = null;
    this.buildBabble();
  }

  // Stadium reverb: decaying stereo noise
  impulse(seconds, decay) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < ctx.sampleRate * 0.02 ? i / (ctx.sampleRate * 0.02) : 1);
    }
    return buf;
  }

  // ---------- band ----------
  get playing() { return !!this.perf; }

  // kind: 'fight' | 'stand' | 'charge' | 'cadence'. Loops until stop() unless once.
  play(kind = 'cadence', { once = false, vol = 1 } = {}) {
    if (this.a.vol.music <= 0) return;
    if (this.perf && this.perf.kind === kind) return;
    this.stop(0.25);
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = vol; g.connect(this.out);
    const tune = TUNES[kind];
    const bpm = tune ? tune.bpm : BPM_MARCH;
    this.perf = {
      kind, g, once, tune, bpm, beat: 60 / bpm, bar: 0,
      next: ctx.currentTime + 0.08, // when the next bar starts
      melIdx: 0, melT: 0, cad: CADENCES[Math.floor(Math.random() * CADENCES.length)],
      bars: tune ? tune.chords.length : 4,
    };
  }

  stop(fade = 0.5) {
    const p = this.perf;
    if (!p) return;
    this.perf = null;
    const t = this.ctx.currentTime;
    p.g.gain.cancelScheduledValues(t);
    p.g.gain.setValueAtTime(p.g.gain.value, t);
    p.g.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { try { p.g.disconnect(); } catch (e) { /* gone */ } }, (fade + 0.6) * 1000);
  }

  update(dt) {
    const p = this.perf, ctx = this.ctx;
    if (p) {
      // schedule a bar just before it's due
      while (p && this.perf === p && ctx.currentTime > p.next - 0.3) {
        if (p.bar >= p.bars) {
          if (p.once) { const end = p.next; this.perf = null; setTimeout(() => { try { p.g.disconnect(); } catch (e) { /* gone */ } }, Math.max(0, end - ctx.currentTime + 2.5) * 1000); break; }
          p.bar = 0; p.melIdx = 0; p.melT = 0;
          if (!p.tune) p.cad = CADENCES[Math.floor(Math.random() * CADENCES.length)];
        }
        this.scheduleBar(p, p.next, p.bar);
        const beats = p.tune ? p.tune.beats : 4;
        p.next += beats * p.beat;
        p.bar++;
      }
    }
    this.updateBabble(dt);
    this.updateChatter(dt);
  }

  scheduleBar(p, t0, bar) {
    const beat = p.beat;
    if (!p.tune) { this.drumBar(p, t0, beat, p.cad, bar); return; }
    const tune = p.tune, beats = tune.beats;
    // drums under the band: march beat, a fill at the end of each phrase
    const last = bar === tune.chords.length - 1;
    this.drumBar(p, t0, beat * beats / 4, last ? CADENCES[0] : { s: '2...1.1.2...1.1.', t: '................', b: '1.......3.......', c: bar % 4 === 0 ? 'x...............' : '................' }, bar);
    // brass: melody (trumpets an octave pair), harmony afterbeats (mellophones), bass (sousaphones)
    const [root, q] = tune.chords[bar % tune.chords.length];
    const chord = CHORD[q].map((i) => root + i);
    // melody notes that start inside this bar
    const barEnd = (bar + 1) * beats;
    while (p.melIdx < tune.mel.length && p.melT < barEnd - 1e-6) {
      const [m, len] = tune.mel[p.melIdx];
      const when = t0 + (p.melT - bar * beats) * beat;
      if (m) {
        this.horn(mtof(m), when, len * beat * 0.92, 0.16, 'trumpet', p.g);
        this.horn(mtof(m - 12), when, len * beat * 0.92, 0.09, 'mello', p.g);
      }
      p.melT += len; p.melIdx++;
    }
    // oom-pah: bass on the beat, chord on the off-beats
    for (let b = 0; b < beats; b++) {
      const bassNote = b % 2 === 0 ? root - 12 : root - 5;
      this.horn(mtof(bassNote), t0 + b * beat, beat * 0.55, 0.2, 'tuba', p.g);
      for (const n of chord.slice(0, 3)) this.horn(mtof(n), t0 + (b + 0.5) * beat, beat * 0.32, 0.05, 'bone', p.g);
    }
  }

  // one bar of drumline over 16 sixteenths
  drumBar(p, t0, beat, pat, bar) {
    const s16 = beat / 4;
    for (let i = 0; i < 16; i++) {
      const t = t0 + i * s16 + (Math.random() - 0.5) * 0.006;
      const s = pat.s[i], tn = pat.t[i], b = pat.b[i], c = pat.c[i];
      if (s === '2') this.snare(t, 0.32, p.g);
      else if (s === '1') this.snare(t, 0.13, p.g);
      else if (s === '3') { this.snare(t - 0.018, 0.1, p.g); this.snare(t, 0.3, p.g); }
      if (tn && tn !== '.') this.tenor(+tn, t, p.g);
      if (b && b !== '.') this.bass(+b, t, p.g);
      if (c === 'x') this.cymbal(t, p.g);
    }
    void bar;
  }

  // ---------- instruments ----------
  horn(freq, t, dur, vol, kind, dest) {
    const ctx = this.ctx;
    const voices = kind === 'tuba' ? 1 : 2;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = kind === 'trumpet' ? 3 : 1.5;
    const bright = kind === 'trumpet' ? 7 : kind === 'mello' ? 5 : kind === 'bone' ? 4.5 : 3;
    // brassy "blat": the filter opens fast, then settles
    f.frequency.setValueAtTime(freq * 1.2, t);
    f.frequency.linearRampToValueAtTime(Math.min(9000, freq * bright * 1.5), t + 0.05);
    f.frequency.setTargetAtTime(Math.min(7000, freq * bright), t + 0.06, 0.12);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.025);
    g.gain.setTargetAtTime(vol * 0.75, t + 0.04, 0.1);
    g.gain.setValueAtTime(vol * 0.75, t + Math.max(0.05, dur - 0.05));
    g.gain.linearRampToValueAtTime(0, t + dur + 0.06);
    f.connect(g); g.connect(dest);
    for (let v = 0; v < voices; v++) {
      const o = ctx.createOscillator(); o.type = kind === 'tuba' ? 'triangle' : 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = (v - (voices - 1) / 2) * 9 + (Math.random() - 0.5) * 6;
      if (dur > 0.5) { // vibrato on long notes
        const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2 + Math.random();
        const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(7, t + dur);
        lfo.connect(lg); lg.connect(o.detune); lfo.start(t); lfo.stop(t + dur + 0.1);
      }
      o.connect(f);
      const st = t + Math.random() * 0.012; // a section never starts perfectly together
      o.start(st); o.stop(t + dur + 0.1);
    }
    if (kind === 'tuba') { // a little buzz on the low brass
      const o2 = this.ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = freq;
      const g2 = this.ctx.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(f); o2.start(t); o2.stop(t + dur + 0.1);
    }
  }

  snare(t, vol, dest) {
    const ctx = this.ctx, a = this.a;
    const src = ctx.createBufferSource(); src.buffer = a.white;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3200; hp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(hp); hp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 3); src.stop(t + 0.16);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.05);
    const og = ctx.createGain(); og.gain.setValueAtTime(vol * 0.9, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(og); og.connect(dest); o.start(t); o.stop(t + 0.08);
  }

  tenor(n, t, dest) {
    const ctx = this.ctx, f0 = [0, 392, 330, 262, 220][n] || 262;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f0 * 1.4, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.03);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.24);
  }

  bass(n, t, dest) {
    const ctx = this.ctx, f0 = [0, 110, 92, 78, 65, 55][n] || 70;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f0 * 1.6, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.04);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.42);
  }

  cymbal(t, dest) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.a.white;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    src.connect(hp); hp.connect(g); g.connect(dest); src.start(t, Math.random() * 2); src.stop(t + 1.2);
  }

  // ---------- crowd chants ----------
  // A choir of rough voices shaped into vowels by formant filters, plus consonant noise.
  shout(t, dur, vowel, vol, cons, dest = this.crowdOut) {
    const ctx = this.ctx, a = this.a;
    const F = { ee: [290, 2250, 2900], eh: [560, 1800, 2550], oh: [470, 820, 2500], ah: [720, 1150, 2600], uh: [600, 1200, 2500] }[vowel] || [560, 1800, 2550];
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.05);
    g.gain.setTargetAtTime(vol * 0.6, t + 0.08, dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(dest);
    const bank = F.map((fr, i) => {
      const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = 6 + i * 2;
      const bg = ctx.createGain(); bg.gain.value = [1, 0.6, 0.3][i];
      b.connect(bg); bg.connect(g); return b;
    });
    for (let v = 0; v < 10; v++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const f0 = v < 7 ? 95 + Math.random() * 60 : 190 + Math.random() * 80; // mostly low voices
      o.frequency.setValueAtTime(f0 * 1.05, t); o.frequency.linearRampToValueAtTime(f0 * 0.93, t + dur);
      const og = ctx.createGain(); og.gain.value = 0.12;
      o.connect(og); for (const b of bank) og.connect(b);
      const st = t + Math.random() * 0.06;
      o.start(st); o.stop(t + dur + 0.05);
    }
    // breath noise through the same vowel
    const n = ctx.createBufferSource(); n.buffer = a.pink;
    const ng = ctx.createGain(); ng.gain.value = 0.5; n.connect(ng); for (const b of bank) ng.connect(b);
    n.start(t, Math.random() * 3); n.stop(t + dur + 0.05);
    // consonants: d/g = a thump at the start, f = hiss at the start, s/ts = hiss at the end
    if (cons) {
      const hiss = (when, len, freq, vv) => {
        const s = ctx.createBufferSource(); s.buffer = a.white;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = freq;
        const sg = ctx.createGain(); sg.gain.setValueAtTime(0, when); sg.gain.linearRampToValueAtTime(vv, when + 0.02); sg.gain.linearRampToValueAtTime(0, when + len);
        s.connect(hp); hp.connect(sg); sg.connect(dest); s.start(when, Math.random() * 3); s.stop(when + len + 0.02);
      };
      if (cons.includes('f')) hiss(t - 0.08, 0.12, 2500, vol * 0.5);
      if (cons.includes('s')) hiss(t + dur - 0.06, 0.16, 4500, vol * 0.6);
      if (cons.includes('d')) { const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.06); const og = ctx.createGain(); og.gain.setValueAtTime(vol * 0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.08); o.connect(og); og.connect(dest); o.start(t); o.stop(t + 0.1); }
    }
  }

  // "DE-FENSE! (clap clap)" or "LET'S GO! (clap clap clap)", repeated
  startChant(kind = 'defense', reps = 4, vol = 0.5) {
    if (!this.ctx || this.chanting) return;
    const ctx = this.ctx, beat = 60 / 104;
    const cg = ctx.createGain(); cg.gain.value = 1; cg.connect(this.crowdOut);
    let t = ctx.currentTime + 0.1;
    for (let r = 0; r < reps; r++) {
      const v = vol * (0.75 + 0.25 * Math.min(1, r / 2)); // builds as more people join
      if (kind === 'defense') {
        this.shout(t, beat * 0.45, 'ee', v, 'd', cg);
        this.shout(t + beat, beat * 0.6, 'eh', v * 1.1, 'fs', cg);
        this.clap(t + beat * 2, cg); this.clap(t + beat * 3, cg);
      } else {
        this.shout(t, beat * 0.42, 'eh', v, 's', cg);
        this.shout(t + beat, beat * 0.7, 'oh', v * 1.1, 'd', cg);
        this.clap(t + beat * 2, cg); this.clap(t + beat * 2.5, cg); this.clap(t + beat * 3, cg);
      }
      t += beat * 4;
    }
    this.chant = { kind, until: t, g: cg };
  }

  // thousands of hands at once
  clap(when, dest) {
    const ctx = this.ctx;
    for (let k = 0; k < 6; k++) {
      const src = ctx.createBufferSource(); src.buffer = this.a.white;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100 + Math.random() * 900; f.Q.value = 1.2;
      const g = ctx.createGain();
      const t = when + Math.random() * 0.03;
      g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.45, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(f); f.connect(g); g.connect(dest);
      src.start(t, Math.random() * 3); src.stop(t + 0.12);
    }
  }

  stopChant(fade = 0.3) {
    const c = this.chant;
    if (!c) return;
    this.chant = null;
    const t = this.ctx.currentTime;
    c.g.gain.cancelScheduledValues(t); c.g.gain.setValueAtTime(c.g.gain.value, t); c.g.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { try { c.g.disconnect(); } catch (e) { /* gone */ } }, (fade + 0.3) * 1000);
  }
  get chanting() { return !!this.chant && this.ctx.currentTime < this.chant.until; }

  // ---------- crowd chatter (people talking) ----------
  buildBabble() {
    const ctx = this.ctx, a = this.a;
    this.babble = [];
    this.babbleLevel = 0.3;
    for (let i = 0; i < 5; i++) {
      const src = ctx.createBufferSource(); src.buffer = a.pink; src.loop = true;
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 5; f1.frequency.value = 500;
      const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 7; f2.frequency.value = 1500;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f1); src.connect(f2); f1.connect(g); f2.connect(g);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = (i / 4) * 1.6 - 0.8; g.connect(pan); pan.connect(this.crowdOut); } else g.connect(this.crowdOut);
      src.start(0, Math.random() * 5);
      this.babble.push({ f1, f2, g, t: Math.random() * 0.2 });
    }
  }

  // 0..1: how much talking there is (more between plays, less when the crowd is roaring)
  setChatter(level) { this.babbleLevel = level; }

  updateBabble(dt) {
    const t = this.ctx.currentTime;
    for (const b of this.babble) {
      b.t -= dt;
      if (b.t > 0) continue;
      // a new "syllable": jump the formants to a random vowel and pulse the level
      b.t = 0.09 + Math.random() * 0.16;
      const vow = [[300, 2200], [550, 1800], [700, 1200], [450, 850], [400, 1900], [650, 1000]][Math.floor(Math.random() * 6)];
      b.f1.frequency.setTargetAtTime(vow[0] * (0.9 + Math.random() * 0.25), t, 0.03);
      b.f2.frequency.setTargetAtTime(vow[1] * (0.9 + Math.random() * 0.2), t, 0.03);
      const on = Math.random() < 0.8 ? 1 : 0.2;
      b.g.gain.setTargetAtTime(this.babbleLevel * 0.22 * on * (0.6 + Math.random() * 0.6), t, 0.03);
    }
  }

  // ---------- player chatter ----------
  // mode: 'offense' | 'defense' | null (quiet)
  setFieldChatter(mode) { this.chatMode = mode; this.chatT = Math.min(this.chatT, 0.8 + Math.random()); }

  playerLine(kind) {
    const lines = CHATTER[kind];
    if (!lines) return false;
    return this.speak(lines[Math.floor(Math.random() * lines.length)]);
  }

  speak(text) {
    if (!this.a.announcer) return false;
    try {
      if (!('speechSynthesis' in window) || speechSynthesis.speaking || speechSynthesis.pending) return false; // never talk over the PA
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.05 + Math.random() * 0.25; u.pitch = 0.5 + Math.random() * 0.6;
      u.volume = Math.min(1, this.a.vol.sfx * 0.45);
      const voices = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
      if (voices.length) u.voice = voices[Math.floor(Math.random() * voices.length)];
      speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }

  updateChatter(dt) {
    if (!this.chatMode) return;
    this.chatT -= dt;
    if (this.chatT > 0) return;
    this.chatT = 2.2 + Math.random() * 3;
    this.playerLine(this.chatMode);
  }
}
