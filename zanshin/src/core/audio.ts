/**
 * Procedural Web Audio: every sound effect and the music are synthesised at runtime,
 * so the game ships no audio files.
 */
type Mood = 'village' | 'desert' | 'falls' | 'rain' | 'night' | 'title';

// In-sen / hirajoshi style scales (semitones from the root)
const SCALES: Record<Mood, number[]> = {
  village: [0, 2, 3, 7, 8, 12, 14, 15],
  desert: [0, 1, 4, 5, 7, 8, 11, 12],
  falls: [0, 2, 5, 7, 9, 12, 14, 17],
  rain: [0, 1, 5, 7, 10, 12, 13, 17],
  night: [0, 1, 5, 7, 8, 12, 13, 17],
  title: [0, 2, 3, 7, 8, 12, 15, 19],
};
const ROOTS: Record<Mood, number> = { village: 57, desert: 52, falls: 59, rain: 50, night: 50, title: 55 };

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private verb!: ConvolverNode;
  private verbSend!: GainNode;
  musicVolume = 0.55;
  sfxVolume = 0.8;
  private mood: Mood = 'title';
  private combat = 0; // 0..1 combat intensity
  private nextBeat = 0;
  private step = 0;
  private enabled = true;

  /** Must be called from a user gesture (browsers block audio before one). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume * 0.5;
    this.musicBus.connect(this.master);
    // noise buffer
    const len = ctx.sampleRate * 1.5;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // tiny procedural reverb
    this.verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.2, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 3);
    }
    this.verb.buffer = ir;
    this.verbSend = ctx.createGain();
    this.verbSend.gain.value = 0.35;
    this.verbSend.connect(this.verb).connect(this.master);
    this.nextBeat = ctx.currentTime + 0.2;
  }

  setVolumes(music: number, sfx: number) {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    if (!this.ctx) return;
    this.musicBus.gain.value = music * 0.5;
    this.sfxBus.gain.value = sfx;
  }

  setMood(m: Mood) { this.mood = m; }
  setCombat(v: number) { this.combat = v; }

  // ---------- primitives ----------
  private env(g: GainNode, t: number, a: number, peak: number, d: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, opts: { slide?: number; when?: number; bus?: AudioNode; verb?: number; attack?: number } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = opts.when ?? ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * opts.slide), t + dur);
    const g = ctx.createGain();
    this.env(g, t, opts.attack ?? 0.005, vol, dur);
    o.connect(g).connect(opts.bus ?? this.sfxBus);
    if (opts.verb) {
      const s = ctx.createGain();
      s.gain.value = opts.verb;
      g.connect(s).connect(this.verbSend);
    }
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noiseHit(dur: number, vol: number, filter: BiquadFilterType, freq: number, opts: { q?: number; sweep?: number; when?: number; bus?: AudioNode; verb?: number; attack?: number } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = opts.when ?? ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (opts.sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, freq * opts.sweep), t + dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    this.env(g, t, opts.attack ?? 0.004, vol, dur);
    src.connect(f).connect(g).connect(opts.bus ?? this.sfxBus);
    if (opts.verb) {
      const s = ctx.createGain();
      s.gain.value = opts.verb;
      g.connect(s).connect(this.verbSend);
    }
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  // ---------- sound effects ----------
  swish(pitch = 1) {
    this.noiseHit(0.16, 0.35, 'bandpass', 1800 * pitch, { q: 2.5, sweep: 2.4, attack: 0.02 });
  }
  heavySwish() {
    this.noiseHit(0.3, 0.45, 'bandpass', 700, { q: 1.5, sweep: 3, attack: 0.05 });
  }
  hit(power = 1) {
    this.noiseHit(0.12, 0.5 * power, 'lowpass', 2600, { sweep: 0.3 });
    this.tone(160 * (1 + Math.random() * 0.2), 0.14, 'triangle', 0.5 * power, { slide: 0.4 });
    if (power > 1.2) this.tone(70, 0.3, 'sine', 0.6, { slide: 0.5 });
  }
  slashHit() {
    this.noiseHit(0.08, 0.4, 'highpass', 3000, {});
    this.hit(0.8);
  }
  block() {
    this.tone(1800, 0.25, 'square', 0.08, { slide: 0.98, verb: 0.4 });
    this.tone(2700, 0.2, 'sine', 0.12, { verb: 0.4 });
    this.noiseHit(0.05, 0.3, 'highpass', 4000);
  }
  parry() {
    this.tone(2400, 0.6, 'sine', 0.22, { verb: 0.8 });
    this.tone(3600, 0.4, 'sine', 0.12, { verb: 0.8 });
  }
  jump() {
    this.noiseHit(0.12, 0.18, 'bandpass', 900, { sweep: 2.2, attack: 0.02 });
  }
  land() {
    this.noiseHit(0.1, 0.22, 'lowpass', 500);
  }
  dash() {
    this.noiseHit(0.25, 0.35, 'bandpass', 1200, { sweep: 0.3, q: 0.8, attack: 0.01 });
  }
  throwKnife() {
    this.noiseHit(0.1, 0.25, 'bandpass', 3200, { sweep: 0.6, q: 4 });
  }
  seal() {
    this.tone(880, 0.08, 'triangle', 0.12);
  }
  smoke() {
    this.noiseHit(0.35, 0.35, 'lowpass', 1400, { sweep: 0.3, verb: 0.3 });
  }
  element(el: string, big = false) {
    const v = big ? 1.4 : 1;
    switch (el) {
      case 'fire':
        this.noiseHit(0.6 * v, 0.55, 'lowpass', 900, { sweep: 0.6, attack: 0.05, verb: 0.3 });
        this.tone(90, 0.5 * v, 'sawtooth', 0.12, { slide: 0.5 });
        break;
      case 'water':
        this.noiseHit(0.5 * v, 0.45, 'bandpass', 600, { sweep: 2.5, q: 3, attack: 0.03, verb: 0.4 });
        this.tone(300, 0.3, 'sine', 0.15, { slide: 2 });
        break;
      case 'lightning':
        this.noiseHit(0.35 * v, 0.6, 'highpass', 2000, { verb: 0.6 });
        this.tone(60, 0.5 * v, 'square', 0.18, { slide: 0.5 });
        break;
      case 'wind':
        this.noiseHit(0.7 * v, 0.45, 'bandpass', 500, { sweep: 4, q: 1.5, attack: 0.08, verb: 0.3 });
        break;
      case 'earth':
        this.noiseHit(0.5 * v, 0.6, 'lowpass', 300, { sweep: 0.5 });
        this.tone(55, 0.6 * v, 'sine', 0.5, { slide: 0.6 });
        break;
    }
  }
  explosion(size = 1) {
    this.noiseHit(0.9 * size, 0.7, 'lowpass', 1200, { sweep: 0.15, verb: 0.5 });
    this.tone(48, 0.8 * size, 'sine', 0.7, { slide: 0.5 });
  }
  thunder() {
    this.noiseHit(1.8, 0.5, 'lowpass', 800, { sweep: 0.2, verb: 0.8, attack: 0.02 });
  }
  ui(kind: 'click' | 'back' | 'open' | 'error' | 'buy' = 'click') {
    switch (kind) {
      case 'click': this.tone(1200, 0.05, 'triangle', 0.08); break;
      case 'back': this.tone(700, 0.06, 'triangle', 0.08, { slide: 0.7 }); break;
      case 'open': this.tone(600, 0.12, 'triangle', 0.08, { slide: 1.6 }); break;
      case 'error': this.tone(180, 0.18, 'square', 0.06); break;
      case 'buy':
        this.tone(1320, 0.12, 'sine', 0.12, { verb: 0.3 });
        this.tone(1760, 0.2, 'sine', 0.1, { when: (this.ctx?.currentTime ?? 0) + 0.08, verb: 0.3 });
        break;
    }
  }
  pickup() {
    this.tone(1046, 0.1, 'sine', 0.12);
    this.tone(1568, 0.16, 'sine', 0.1, { when: (this.ctx?.currentTime ?? 0) + 0.06 });
  }
  levelUp() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [0, 4, 7, 12, 16].forEach((s, i) => this.tone(mtof(72 + s), 0.5, 'triangle', 0.15, { when: t + i * 0.08, verb: 0.6 }));
    this.noiseHit(1.2, 0.15, 'highpass', 6000, { attack: 0.3, verb: 0.5 });
  }
  ultimate() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(110, 1.4, 'sawtooth', 0.12, { slide: 4, attack: 0.3, verb: 0.5 });
    this.noiseHit(1.4, 0.4, 'bandpass', 400, { sweep: 8, attack: 0.6, verb: 0.6 });
    this.tone(mtof(62), 0.9, 'square', 0.06, { when: t + 0.9, verb: 0.7 });
  }
  hurt() {
    this.tone(220, 0.15, 'sawtooth', 0.1, { slide: 0.6 });
    this.noiseHit(0.1, 0.3, 'lowpass', 1500);
  }
  bossRoar() {
    this.tone(70, 1.4, 'sawtooth', 0.3, { slide: 0.7, attack: 0.1, verb: 0.6 });
    this.noiseHit(1.3, 0.4, 'lowpass', 500, { attack: 0.1, verb: 0.5 });
  }

  // ---------- music ----------
  /** Schedules music a little ahead of time. Call every frame. */
  tick() {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || this.musicVolume <= 0) return;
    const bpm = this.mood === 'title' ? 78 : 84 + this.combat * 30;
    const sixteenth = 60 / bpm / 4;
    while (this.nextBeat < ctx.currentTime + 0.15) {
      this.playStep(this.step, this.nextBeat, sixteenth);
      this.nextBeat += sixteenth;
      this.step = (this.step + 1) % 128;
    }
  }

  private playStep(step: number, t: number, len: number) {
    const scale = SCALES[this.mood];
    const root = ROOTS[this.mood];
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chordShift = [0, 0, -2, -4, 0, 0, 3, -2][bar % 8];
    // drone pad every 2 bars
    if (s === 0 && bar % 2 === 0) {
      for (const n of [0, 7, 12]) this.tone(mtof(root - 24 + chordShift + n), len * 32, 'triangle', 0.05, { when: t, bus: this.musicBus, attack: 1.2, verb: 0.5 });
    }
    // koto-like plucked melody
    const pattern = [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0];
    const seed = Math.sin(step * 12.9898 + bar * 78.233) * 43758.5453;
    const r = seed - Math.floor(seed);
    if (pattern[s] && r > 0.25) {
      const idx = Math.floor(r * scale.length);
      const f = mtof(root + chordShift + scale[idx]);
      this.tone(f, len * 6, 'triangle', 0.09, { when: t, bus: this.musicBus, verb: 0.6 });
      this.tone(f * 2, len * 2, 'sine', 0.03, { when: t, bus: this.musicBus });
    }
    // shakuhachi-ish breathy long note
    if (s === 8 && bar % 4 === 1) {
      const f = mtof(root + 12 + scale[(bar * 3) % scale.length]);
      this.tone(f, len * 12, 'sine', 0.05, { when: t, bus: this.musicBus, attack: 0.3, verb: 0.8 });
      this.noiseHit(len * 10, 0.015, 'bandpass', f, { q: 8, when: t, bus: this.musicBus, attack: 0.3 });
    }
    // taiko drums scale with combat intensity
    const c = this.combat;
    if (c > 0.05 || this.mood === 'rain' || this.mood === 'night') {
      const kick = s === 0 || s === 10 || (c > 0.5 && (s === 6 || s === 14));
      if (kick) {
        this.tone(75, 0.35, 'sine', 0.35 * Math.max(0.3, c), { slide: 0.5, when: t, bus: this.musicBus });
        this.noiseHit(0.08, 0.12 * Math.max(0.3, c), 'lowpass', 400, { when: t, bus: this.musicBus });
      }
      if (c > 0.3 && (s === 4 || s === 12)) this.noiseHit(0.06, 0.12 * c, 'highpass', 2500, { when: t, bus: this.musicBus });
      if (c > 0.6 && s % 2 === 1) this.noiseHit(0.03, 0.05 * c, 'highpass', 7000, { when: t, bus: this.musicBus });
    }
  }
}

export const audio = new Audio();
