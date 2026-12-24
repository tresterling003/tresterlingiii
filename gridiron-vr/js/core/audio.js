// Procedural stadium audio with the Web Audio API: a living crowd bed, roars, groans,
// boos, claps, whistles, hits, air horn, and (band.js) the marching band from real
// recordings, crowd chants and crowd chatter. No synthetic speech: it sounded robotic.
import { StadiumMusic } from './band.js';

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.vol = { crowd: 0.9, sfx: 0.9, music: 0.6 };
    this.excite = 0.25;
    this.musicOn = false;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(ctx.destination);
    // the crowd and the band go through `bed`, which dips while one person talks (duck)
    this.bed = ctx.createGain(); this.bed.connect(this.master);
    this.crowdBus = ctx.createGain(); this.crowdBus.connect(this.bed);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.connect(this.bed);
    this.voiceBus = ctx.createGain(); this.voiceBus.connect(this.master); // recorded voices (js/core/voices.js)
    this.applyVolumes();
    // noise buffers
    this.white = this.makeNoise('white', 4);
    this.pink = this.makeNoise('pink', 6);
    this.brown = this.makeNoise('brown', 6);
    // Crowd bed: two layers + slow random murmur
    this.bed1 = this.loopNoise(this.pink, 'bandpass', 650, 0.45, 0.0);
    this.bed2 = this.loopNoise(this.brown, 'lowpass', 420, 0.7, 0.0);
    this.roar = this.loopNoise(this.white, 'bandpass', 1300, 0.6, 0.0);
    this.murmurT = 0;
    this.setExcitement(0.25);
    try { this.music = new StadiumMusic(this); } catch (e) { this.music = null; }
  }

  applyVolumes() {
    if (!this.ctx) return;
    this.crowdBus.gain.value = this.vol.crowd * (this.crowdScale ?? 1); // a small-town crowd is quieter
    this.sfxBus.gain.value = this.vol.sfx;
    this.voiceBus.gain.value = Math.min(1.2, this.vol.sfx * 1.15);
    this.musicBus.gain.value = this.vol.music * 0.5;
  }

  // dip the crowd and the band to `depth` for `dur` seconds (starting `when` from now), so one
  // voice can be understood over a packed stadium
  duck(dur, when = 0, depth = 0.5) {
    const ctx = this.ctx; if (!ctx || !this.bed) return;
    const g = this.bed.gain, t = ctx.currentTime + when, end = t + dur;
    this.duckEnd = Math.max(this.duckEnd || 0, end);
    g.cancelScheduledValues(t);
    g.setTargetAtTime(depth, t, 0.05);
    g.setTargetAtTime(1, this.duckEnd, 0.25);
  }

  makeNoise(kind, seconds) {
    const ctx = this.ctx, n = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w * 0.5;
        else if (kind === 'pink') {
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09; b6 = w * 0.115926;
        } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      }
    }
    return buf;
  }

  loopNoise(buf, type, freq, q, gain) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    src.loopStart = Math.random(); // decorrelate
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.crowdBus);
    src.start(0, Math.random() * 2);
    return { src, f, g };
  }

  // 0..1 baseline crowd energy
  setExcitement(level) {
    this.excite = level;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.bed1.g.gain.setTargetAtTime(0.25 + level * 0.55, t, 0.6);
    this.bed2.g.gain.setTargetAtTime(0.35 + level * 0.5, t, 0.6);
    this.bed1.f.frequency.setTargetAtTime(550 + level * 500, t, 0.8);
  }

  update(dt) {
    if (!this.ctx) return;
    if (this.music) this.music.update(dt);
    this.murmurT -= dt;
    if (this.murmurT <= 0) {
      this.murmurT = 0.25 + Math.random() * 0.5;
      const t = this.ctx.currentTime;
      const wob = (Math.random() - 0.5) * 0.18;
      this.bed1.g.gain.setTargetAtTime(Math.max(0.05, 0.25 + this.excite * 0.55 + wob), t, 0.3);
    }
  }

  // Big roar that swells and decays.
  cheer(intensity = 1, dur = 3) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = this.roar.g.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.5 + intensity * 1.1, t + 0.35);
    g.setTargetAtTime(0.0, t + dur * 0.5, dur * 0.35);
    this.roar.f.frequency.setValueAtTime(900, t);
    this.roar.f.frequency.linearRampToValueAtTime(1500 + intensity * 500, t + 0.4);
    this.roar.f.frequency.setTargetAtTime(1000, t + dur * 0.5, dur * 0.3);
  }

  // "Ooooh" (near miss) or "awww" (letdown)
  groan(kind = 'ooh') {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.pink; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 4;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); src.connect(f2); f.connect(g); f2.connect(g); g.connect(this.crowdBus);
    const up = kind === 'ooh';
    f.frequency.setValueAtTime(up ? 380 : 520, t); f.frequency.linearRampToValueAtTime(up ? 520 : 300, t + 1.2);
    f2.frequency.setValueAtTime(up ? 800 : 900, t); f2.frequency.linearRampToValueAtTime(up ? 950 : 600, t + 1.2);
    g.gain.linearRampToValueAtTime(1.6, t + 0.25); g.gain.linearRampToValueAtTime(0, t + 1.6);
    src.start(t, Math.random()); src.stop(t + 1.7);
  }

  // A bench full of players yelling back at you (sideline trash talk): a short group roar on an
  // "oh" to "ay" vowel, many rough voices, no words.
  benchRoar(level = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, dur = 1.1 + level * 0.9;
    const out = ctx.createGain(); out.gain.value = 0; out.connect(this.sfxBus);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 5;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 6;
    f1.frequency.setValueAtTime(480, t); f1.frequency.linearRampToValueAtTime(700, t + dur);
    f2.frequency.setValueAtTime(900, t); f2.frequency.linearRampToValueAtTime(1650, t + dur);
    f1.connect(out); f2.connect(out);
    const n = Math.round(8 + level * 8);
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const st = t + Math.random() * 0.25, f0 = 120 + Math.random() * 110;
      o.frequency.setValueAtTime(f0, st); o.frequency.linearRampToValueAtTime(f0 * (1.15 + Math.random() * 0.25), st + 0.25);
      o.frequency.linearRampToValueAtTime(f0 * (0.9 + Math.random() * 0.1), st + dur);
      const vib = ctx.createOscillator(); vib.frequency.value = 5 + Math.random() * 3;
      const vg = ctx.createGain(); vg.gain.value = 6 + Math.random() * 8; vib.connect(vg); vg.connect(o.frequency);
      const og = ctx.createGain(); og.gain.value = 0.06;
      o.connect(og); og.connect(f1); og.connect(f2);
      o.start(st); o.stop(t + dur + 0.3); vib.start(st); vib.stop(t + dur + 0.3);
    }
    // breath and shouting noise on top
    const src = ctx.createBufferSource(); src.buffer = this.pink; src.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1400; nf.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0.35; src.connect(nf); nf.connect(ng); ng.connect(out);
    src.start(t, Math.random()); src.stop(t + dur + 0.3);
    out.gain.linearRampToValueAtTime(0.55 + 0.35 * level, t + 0.18);
    out.gain.setTargetAtTime(0, t + dur * 0.65, dur * 0.2);
  }

  boo(dur = 2.2) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const g = ctx.createGain(); g.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    lp.connect(g); g.connect(this.crowdBus);
    for (let i = 0; i < 14; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = 105 + Math.random() * 70;
      o.detune.setValueAtTime(0, t); o.detune.linearRampToValueAtTime(-120, t + dur);
      const og = ctx.createGain(); og.gain.value = 0.05;
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.2);
    }
    g.gain.linearRampToValueAtTime(0.9, t + 0.4); g.gain.setTargetAtTime(0, t + dur * 0.6, 0.35);
  }

  claps(seconds = 3, bpm = 140) {
    if (!this.ctx) return;
    const beat = 60 / bpm, t0 = this.ctx.currentTime;
    for (let b = 0; b < seconds / beat; b++) if (b % 4 !== 3) this.clap(t0 + b * beat);
  }

  clap(when) {
    const ctx = this.ctx;
    for (let k = 0; k < 6; k++) {
      const src = ctx.createBufferSource(); src.buffer = this.white;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100 + Math.random() * 900; f.Q.value = 1.2;
      const g = ctx.createGain();
      const t = when + Math.random() * 0.03;
      g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(f); f.connect(g); g.connect(this.crowdBus);
      src.start(t, Math.random() * 3); src.stop(t + 0.12);
    }
  }

  // ---------- SFX ----------
  tone(freq, dur, type = 'sine', vol = 0.3, when = 0, bus = this.sfxBus) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  noiseBurst(dur, type, freq, vol, when = 0, q = 0.8) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = this.white;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
  }

  click() { this.tone(1200, 0.05, 'triangle', 0.15); }
  hover() { this.tone(1800, 0.03, 'sine', 0.05); }

  whistle() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(); o.frequency.value = 2900; o2.frequency.value = 3080;
    const trem = ctx.createOscillator(); trem.frequency.value = 38;
    const tg = ctx.createGain(); tg.gain.value = 0.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.setValueAtTime(0.18, t + 0.45); g.gain.linearRampToValueAtTime(0, t + 0.55);
    trem.connect(tg); tg.connect(g.gain);
    o.connect(g); o2.connect(g); g.connect(this.sfxBus);
    for (const x of [o, o2, trem]) { x.start(t); x.stop(t + 0.6); }
  }

  hit(big = false) {
    this.tone(big ? 62 : 85, big ? 0.35 : 0.2, 'sine', big ? 0.9 : 0.5);
    this.noiseBurst(big ? 0.18 : 0.1, 'lowpass', 1400, big ? 0.9 : 0.5);
    this.noiseBurst(0.04, 'highpass', 3000, big ? 0.5 : 0.25); // pads crack
  }

  catchSound() { this.tone(140, 0.12, 'sine', 0.6); this.noiseBurst(0.06, 'lowpass', 900, 0.4); }
  whoosh() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.white;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(1800, t + 0.25);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    src.connect(f); f.connect(g); g.connect(this.sfxBus); src.start(t); src.stop(t + 0.35);
  }
  moveSound(kind) {
    if (kind === 'spin') this.whoosh();
    else if (kind === 'juke') { this.noiseBurst(0.08, 'bandpass', 2400, 0.4, 0, 2); this.tone(300, 0.08, 'triangle', 0.2); }
    else if (kind === 'truck') this.hit(true);
    else if (kind === 'stiff') { this.tone(110, 0.15, 'sine', 0.6); this.noiseBurst(0.05, 'highpass', 2500, 0.3); }
  }

  horn() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.05);
    g.gain.setValueAtTime(0.35, t + 1.2); g.gain.linearRampToValueAtTime(0, t + 1.5);
    lp.connect(g); g.connect(this.sfxBus);
    for (const f of [233, 294, 349, 466]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      o.connect(lp); o.start(t); o.stop(t + 1.6);
    }
  }

  // The band's rising fanfare (or the old organ call if the band isn't up)
  charge() {
    if (this.music && this.vol.music > 0) { this.music.play('charge', { once: true }); setTimeout(() => this.cheer(0.6, 2), 1900); return; }
    const notes = [[392, 0, 0.18], [523, 0.2, 0.18], [659, 0.4, 0.18], [784, 0.6, 0.35], [659, 1.0, 0.16], [784, 1.2, 0.6]];
    for (const [f, w, d] of notes) {
      this.tone(f, d + 0.1, 'square', 0.07, w, this.musicBus);
      this.tone(f * 2, d + 0.1, 'sine', 0.05, w, this.musicBus);
    }
    setTimeout(() => this.cheer(0.6, 2), 1900);
  }

  // Drumline between plays
  drumline(bars = 2) {
    if (!this.ctx) return;
    if (this.music) { if (!this.music.playing) this.music.play('cadence'); return; }
    const bpm = 120, beat = 60 / bpm;
    for (let b = 0; b < bars * 4; b++) {
      this.tone(60, 0.2, 'sine', 0.45, b * beat, this.musicBus);           // bass drum
      if (b % 2 === 1) this.snare(b * beat);
      this.snare(b * beat + beat * 0.5, 0.15);
      if (b % 4 === 3) { this.snare(b * beat + beat * 0.75, 0.2); this.snare(b * beat + beat * 0.875, 0.25); }
    }
  }
  snare(when, vol = 0.35) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = this.white;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(f); f.connect(g); g.connect(this.musicBus);
    src.start(t, Math.random() * 2); src.stop(t + 0.15);
  }

  // The snap: the ball smacking into the QB's hands and the line firing off
  cadence() {
    this.noiseBurst(0.06, 'bandpass', 700, 0.3);
    this.noiseBurst(0.12, 'lowpass', 300, 0.35, 0.05);
  }
}
