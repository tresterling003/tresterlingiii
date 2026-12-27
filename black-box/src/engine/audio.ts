import * as THREE from 'three';

type Gen = (t: number, i: number) => number;
const N = () => Math.random() * 2 - 1;

/** Everything except the two voices is synthesised at start-up, so there are no sample licences and no downloads. */
export class Audio3D {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private verb!: ConvolverNode;
  private buf = new Map<string, AudioBuffer>();
  private voices = new Map<string, AudioBuffer>();
  private volume = 0.8;
  gentle = false;
  async start(base: string) {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = this.ctx = new AudioContext({ latencyHint: 'interactive' });
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8;
    this.master = c.createGain(); this.master.gain.value = this.volume; this.master.connect(lim).connect(c.destination);
    this.verb = c.createConvolver(); const ir = c.createBuffer(2, c.sampleRate * 0.7, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = N() * Math.pow(1 - i / d.length, 5) * 0.5; }
    this.verb.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.22; this.verb.connect(wet).connect(this.master);
    this.synth(); this.base = base; await this.fetchVoices();
  }
  private base = ''; private wanted: string[] = []; private live = new Set<Sound>();
  /** Recorded lines a room needs. Fetched once sound is allowed to start. */
  async use(names: string[]) { this.wanted = names; await this.fetchVoices(); }
  private async fetchVoices() {
    const c = this.ctx; if (!c) return;
    await Promise.all(this.wanted.filter(n => !this.voices.has(n)).map(async n => { try { const r = await fetch(`${this.base}voice/${n}.mp3`); if (!r.ok) throw new Error(`HTTP ${r.status}`); this.voices.set(n, await c.decodeAudioData(await r.arrayBuffer())); } catch (e) { console.warn('[black box] voice missing', n, e); } }));
  }
  /** Length of a recorded line in seconds, or a fallback before it has loaded. */
  length(name: string, or = 3) { return this.voices.get(name)?.duration ?? or; }
  stopAll() { for (const s of this.live) s.stop(); this.live.clear(); }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }

  /** Sounds are only worked out the first time they are played. */
  private recipes = new Map<string, () => AudioBuffer>();
  private make(name: string, sec: number, g: Gen, rate = this.ctx!.sampleRate) {
    this.recipes.set(name, () => { const b = this.ctx!.createBuffer(1, Math.ceil(sec * rate), rate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = g(i / rate, i); return b; });
  }
  private sound(name: string) { let b = this.buf.get(name); const r = this.recipes.get(name); if (!b && r) this.buf.set(name, b = r()); return b; }
  private synth() {
    const lp = (k: number) => { let y = 0; return (x: number) => (y += k * (x - y)); }, S = Math.sin, P = Math.PI * 2, E = Math.exp;
    // Loops cross-fade into themselves so they never click.
    const loop = (name: string, sec: number, g: () => Gen) => { const c = this.ctx!, n = Math.floor(sec * c.sampleRate), x = Math.floor(0.4 * c.sampleRate); let raw: Float32Array | null = null; this.make(name, sec, (_, i) => { if (!raw) { const f = g(); raw = new Float32Array(n + x); for (let k = 0; k < raw.length; k++) raw[k] = f(k / c.sampleRate, k); } return i < x ? raw[i] * (i / x) + raw[n + i] * (1 - i / x) : raw[i] ?? 0; }); };
    loop('rain', 6, () => { const a = lp(0.25), b = lp(0.03); let tick = 0; return () => { if (Math.random() < 0.0016) tick = Math.random() * 0.5; tick *= 0.985; return (a(N()) - b(N()) * 0.8) * 0.32 + tick * N() * 0.7; }; });
    loop('air', 4, () => { const a = lp(0.02), b = lp(0.3); return t => a(N()) * 1.6 + b(N()) * 0.03 + S(P * 118 * t) * 0.012 + S(P * 59 * t) * 0.02; });
    loop('hiss', 2, () => { const a = lp(0.5); return t => a(N()) * 0.1 + S(P * 50 * t) * 0.01; });
    loop('static', 2, () => () => N() * 0.25);
    loop('water', 3, () => { const a = lp(0.35), b = lp(0.06); return () => (a(N()) - b(N())) * 0.5; });
    this.make('ring', 2, t => { const w = t < 1.9 ? Math.min(1, t * 40) * Math.min(1, (1.9 - t) * 8) : 0, tr = 0.5 + 0.5 * Math.sign(S(P * 21 * t)); return w * (0.25 + 0.75 * tr) * (S(P * 1180 * t) * 0.3 + S(P * 1480 * t) * 0.26 + S(P * 2960 * t) * 0.1 + S(P * 4210 * t) * 0.05); });
    this.make('thunder', 6, (() => { const a = lp(0.012), b = lp(0.05); return (t: number) => (a(N()) * 5 * (1 + 0.6 * S(t * 7) * S(t * 2.3)) + b(N()) * E(-t * 3)) * Math.min(1, t * 3) * E(-t * 0.75); })());
    const click = (name: string, f: number, d: number, n = 0.5) => this.make(name, 0.15, t => (S(P * f * t) * (1 - n) + N() * n) * E(-t * d) * 0.7);
    click('click', 1900, 110); click('clack', 520, 60, 0.6); click('tick', 3200, 200, 0.3); click('latch', 900, 45, 0.5);
    this.make('beep', 0.09, t => S(P * 1760 * t) * 0.35 * Math.min(1, (0.09 - t) * 90));
    this.make('good', 0.5, t => (S(P * 988 * t) * (t < 0.14 ? 1 : 0) + S(P * 1318 * t) * (t > 0.15 ? E(-(t - 0.15) * 7) : 0)) * 0.3);
    this.make('bad', 0.45, t => Math.sign(S(P * 196 * t)) * 0.16 * (t % 0.2 < 0.13 ? 1 : 0));
    const wood = lp(0.12), w2 = lp(0.4); this.make('slide', 0.5, t => (wood(N()) * 1.6 + w2(N()) * 0.12) * S(Math.PI * Math.min(1, t / 0.5)) * (0.8 + 0.2 * S(t * 90)));
    this.make('thud', 0.35, t => (S(P * (92 - t * 90) * t) * 0.9 + N() * 0.25 * E(-t * 60)) * E(-t * 16));
    this.make('creak', 1.1, t => { const f = 210 + 60 * S(t * 5) + 30 * S(t * 17); return (((t * f) % 1) - 0.5) * 0.16 * S(Math.PI * t / 1.1) * (0.5 + 0.5 * S(t * 43)); });
    const st = lp(0.05); this.make('step', 0.22, t => st(N()) * 3 * E(-t * 24) + S(P * 70 * t) * E(-t * 32) * 0.35);
    this.make('paper', 0.35, t => N() * 0.22 * (S(t * 60) * S(t * 33) > 0.1 ? 1 : 0.2) * S(Math.PI * t / 0.35));
    this.make('rattle', 0.4, t => (N() * 0.4 + S(P * 310 * t) * 0.4) * E(-((t * 1000) % 110) / 14) * E(-t * 4));
    this.make('metal', 0.6, t => (S(P * 1320 * t) + S(P * 2087 * t) * 0.6 + S(P * 3331 * t) * 0.3) * 0.2 * E(-t * 9));
    this.make('bolt', 0.5, t => (S(P * 130 * t) * E(-t * 18) + (t > 0.12 ? S(P * 240 * (t - 0.12)) * E(-(t - 0.12) * 28) + N() * 0.3 * E(-(t - 0.12) * 70) : 0)) * 0.8);
    this.make('egg', 1.4, t => [784, 988, 1175, 1568].reduce((s, f, i) => s + (t > i * 0.09 ? S(P * f * (t - i * 0.09)) * E(-(t - i * 0.09) * 4) : 0), 0) * 0.16);
    this.make('win', 2.6, t => [392, 494, 587, 784].reduce((s, f, i) => s + (t > i * 0.16 ? (S(P * f * t) + 0.3 * S(P * f * 2 * t)) * E(-(t - i * 0.16) * 1.7) : 0), 0) * 0.13);
    this.make('shot', 1.2, (() => { const a = lp(0.3), b = lp(0.04); return (t: number) => a(N()) * 2.2 * E(-t * 26) + b(N()) * 2.4 * E(-t * 6) + S(P * 58 * t) * E(-t * 18); })());
    this.make('bell', 5, t => ([[1, 1], [2.02, 0.6], [2.98, 0.45], [4.1, 0.3], [5.4, 0.2]] as const).reduce((s, [k, g]) => s + S(P * 196 * k * t) * g * E(-t * (0.7 + k * 0.35)), 0) * 0.28 * Math.min(1, t * 200));
    this.make('glass', 0.9, t => (N() * 0.6 * E(-t * 30) + [2100, 3170, 4650, 6100].reduce((s, f, i) => s + S(P * f * t) * E(-Math.max(0, t - i * 0.05) * 14) * (t > i * 0.05 ? 0.16 : 0), 0)));
    this.make('crank', 0.9, t => { const k = (t * 9) % 1; return (N() * 0.5 * E(-k * 14) + S(P * 420 * t) * 0.12 * E(-k * 9)) * Math.min(1, (0.9 - t) * 8); });
    this.make('chime', 1.8, t => [659, 523].reduce((s, f, i) => s + (t > i * 0.45 ? (S(P * f * t) + 0.35 * S(P * f * 2 * t)) * E(-(t - i * 0.45) * 2.6) : 0), 0) * 0.2);
    this.make('knock', 0.8, t => [0, 0.2, 0.4].reduce((s, a) => s + (t > a ? (S(P * 145 * (t - a)) * 0.8 + N() * 0.2) * E(-(t - a) * 42) : 0), 0));
    this.make('zap', 0.4, t => Math.sign(S(P * (90 + 1400 * E(-t * 9)) * t)) * 0.2 * E(-t * 7) + N() * 0.25 * E(-t * 14));
    this.make('horn', 0.9, t => (((t * (240 - 60 * t)) % 1) + ((t * (302 - 70 * t)) % 1) - 1) * 0.28 * Math.min(1, t * 30) * Math.min(1, (0.9 - t) * 6));
    this.make('raspberry', 1.1, t => Math.sign(S(P * (74 + 22 * S(t * 19) + 14 * N()) * t)) * 0.3 * Math.min(1, t * 20) * (1 - t / 1.1));
    this.make('boing', 0.8, t => S(P * (170 + 120 * S(t * 38) * E(-t * 4)) * t) * 0.4 * E(-t * 4));
    this.make('splat', 0.6, (() => { const a = lp(0.12); return (t: number) => a(N()) * 3 * E(-t * 12) * (0.6 + 0.4 * S(t * 120)); })());
    this.make('typewriter', 0.08, t => (N() * 0.6 + S(P * 2400 * t) * 0.3) * E(-t * 70) * 0.6);
    this.make('morse', 0.5, t => S(P * 640 * t) * 0.25 * Math.min(1, t * 200));
    for (let i = 0; i < 5; i++) { const f = [262, 330, 392, 440, 523][i]; this.make('pipe' + i, 0.9, t => ([1, 2, 3, 4] as const).reduce((s, k) => s + S(P * f * k * t) / (k * k), 0) * 0.22 * Math.min(1, t * 25) * Math.min(1, (0.9 - t) * 7)); }
    this.make('whisper', 2.2, (() => { const a = lp(0.55), b = lp(0.2); return (t: number) => { const x = N(); return (a(x) - b(x)) * 0.9 * (0.4 + 0.6 * Math.abs(S(t * 13) * S(t * 5.3))) * S(Math.PI * t / 2.2); }; })());
    this.make('scare', 2.4, t => ([311, 329, 466, 494, 698, 740] as const).reduce((s, f) => s + (((t * f * (1 + 0.004 * S(t * 40))) % 1) - 0.5), 0) * 0.13 * E(-t * 1.6) * Math.min(1, t * 90) + S(P * 46 * t) * 0.5 * E(-t * 2));
    this.make('heart', 1.1, t => (S(P * 48 * t) * E(-t * 16) + (t > 0.26 ? S(P * 42 * (t - 0.26)) * E(-(t - 0.26) * 14) * 0.8 : 0)) * 0.9);
    this.make('crash', 3, (() => { const a = lp(0.1), b = lp(0.02); return (t: number) => (a(N()) * 1.6 + b(N()) * 4) * E(-t * 1.4) + S(P * 700 * t + S(t * 60) * 4) * 0.12 * E(-t * 2); })());
    this.make('screech', 4, t => (S(P * 2300 * t + S(t * 31) * 6) * 0.1 + S(P * 3120 * t + S(t * 47) * 5) * 0.08 + N() * 0.07) * Math.min(1, t * 6) * Math.min(1, (4 - t) * 0.8));
    loop('train', 4, () => { const a = lp(0.03), b = lp(0.25); return t => { const k = (t * 1.5) % 1, c = E(-k * 26) + 0.7 * E(-Math.abs(k - 0.16) * 60) * (k > 0.16 ? 1 : 0); return a(N()) * 1.7 + (b(N()) * 0.9 + S(P * 95 * t) * 0.3) * c * 0.5; }; });
    loop('hum', 3, () => { const a = lp(0.08); return t => S(P * 60 * t) * 0.07 + S(P * 120 * t) * 0.06 + S(P * 180 * t) * 0.025 + S(P * 1021 * t) * 0.004 + a(N()) * 0.16; });
    loop('wind', 6, () => { const a = lp(0.05), b = lp(0.012); return t => (a(N()) - b(N())) * (1 + 0.6 * S(t * P / 6) + 0.3 * S(t * P / 2)) * 0.9; });
    loop('hissing', 2, () => { const a = lp(0.7), b = lp(0.2); return () => (a(N()) - b(N())) * 0.5; });
    this.music(); this.stage();
    this.make('drone', 7, t => (S(P * 41 * t) + S(P * 43.7 * t) * 0.8 + S(P * 61.5 * t + S(t) * 2) * 0.4) * 0.22 * Math.sin(Math.PI * t / 7) ** 2);
  }
  /** What the rooms do to frighten, hurry and congratulate people. */
  private stage() {
    const S = Math.sin, P = Math.PI * 2, E = Math.exp, hz = (n: number) => 440 * 2 ** ((n - 69) / 12), lp = (k: number) => { let y = 0; return (x: number) => (y += k * (x - y)); };
    this.make('slam', 1.6, (() => { const a = lp(0.09), b = lp(0.5); return (t: number) => a(N()) * 3 * E(-t * 13) + b(N()) * 0.45 * E(-t * 40) + S(P * (70 - t * 22) * t) * 0.7 * E(-t * 7); })());
    this.make('giggle', 1.5, t => { const k = (t * 7) % 1, f = 620 + 240 * S(t * 9) - t * 130; return t > 1.4 ? 0 : ((((t * f) % 1) - 0.5) * 0.5 * E(-k * 5) + S(P * f * 2 * t) * 0.25 * E(-k * 6)) * Math.min(1, k * 14) * Math.min(1, (1.4 - t) * 20); });
    this.make('rimshot', 1.4, (() => { const hit = (t: number, f: number, d: number) => (t < 0 ? 0 : (S(P * f * t) * 0.7 + N() * 0.5) * E(-t * d)); return (t: number) => (hit(t, 190, 26) + hit(t - 0.16, 150, 24)) * 0.7 + (t > 0.42 ? N() * 0.4 * E(-(t - 0.42) * 6) + S(P * 60 * (t - 0.42)) * E(-(t - 0.42) * 18) : 0); })());
    this.make('cheer', 4, (() => { const a = lp(0.35), b = lp(0.08), claps = Array.from({ length: 150 }, () => Math.random() ** 1.3 * 3.6); return (t: number) => { let c = 0; for (const q of claps) if (t > q && t < q + 0.03) c += E(-(t - q) * 170); const x = N(); return (x * c * 0.16 + (a(x) - b(x)) * 0.35 * (0.6 + 0.4 * S(t * 11))) * Math.min(1, t * 5) * Math.min(1, (4 - t) * 0.7); }; })());
    this.make('alarm', 1.2, t => Math.sign(S(P * (t % 0.6 < 0.3 ? 620 : 470) * t)) * 0.13 * Math.min(1, (1.2 - t) * 12));
    this.make('rush', 5, (() => { const a = lp(0.06), b = lp(0.3); return (t: number) => { const w = E(-((t - 2.4) ** 2) * 1.1), k = (t * 6) % 1; return (a(N()) * 3 + b(N()) * 0.6 * E(-k * 9) + S(P * (92 - t * 6) * t) * 0.3) * w; }; })());
    // A car at the kerb, rain on a roof, a sign that has not been switched on for years, and what it sounds like to be pulled through a screen.
    this.make('car', 4, (() => { const a = lp(0.04), b = lp(0.3); return (t: number) => { const w = 0.8 + 0.2 * S(P * 6 * t), c = Math.min(1, t * 5, (4 - t) * 5); return ((((t * 34) % 1) - 0.5) * 0.12 + S(P * 68 * t) * 0.16 * w + a(N()) * 1.1 + b(N()) * 0.07) * c; }; })());
    this.make('splash', 1.8, (() => { const a = lp(0.5), b = lp(0.12); return (t: number) => (a(N()) - b(N()) * 0.6) * Math.min(1, t * 5) * E(-t * 2.4) * 0.8; })());
    this.make('buzz', 1.6, t => { const k = [0.02, 0.1, 0.34, 0.4, 0.8].reduce((s, q, i) => (t > q ? i + 1 : s), 0) % 2 || t > 0.9; return k ? (Math.sign(S(P * 100 * t)) * 0.08 + S(P * 200 * t) * 0.1 + N() * 0.05) * (t > 0.9 ? E(-(t - 0.9) * 3) : 1) : N() * 0.004; });
    this.make('suck', 4.4, (() => { const a = lp(0.12); let ph = 0; return (t: number, i: number) => { void i; const f = 40 * E(t * 0.72); ph += f / 48000; const v = Math.min(1, t / 3.2) ** 2 * Math.min(1, (4.4 - t) * 6); return ((((ph * 1.0) % 1) - 0.5) * 0.3 + S(P * ph * 1.5) * 0.3 + a(N()) * 1.8) * v; }; })());
    this.make('hammer', 0.6, t => (S(P * 230 * t) * E(-t * 30) + N() * 0.5 * E(-t * 90) + S(P * 1900 * t) * 0.14 * E(-t * 22)) * 0.8);
    // Three beds of tension, each a whole number of bars so that they loop without a seam.
    const st = 0.25, bars = 8, len = st * 8 * bars;
    this.make('m.drive', len, t => { const k = Math.floor(t / st), u = t - k * st, root = [33, 33, 36, 31, 33, 33, 29, 32][k >> 3], n = root + [0, 0, 12, 0, 7, 0, 12, 10][k % 8], v = E(-u * 9), h = hz(n + 12); return ((((h * u) % 1) - 0.5) * 0.2 + S(P * hz(n) * u) * 0.3) * v * Math.min(1, u * 200) + (k % 2 ? N() * 0.05 * E(-u * 70) : 0) + (k % 4 === 0 ? S(P * (48 + 70 * E(-u * 45)) * u) * 0.5 * E(-u * 13) : 0); }, 22050);
    this.make('m.twang', len, t => { const pl = (n: number, u: number) => (u < 0 ? 0 : [1, 2, 3, 5].reduce((s, h) => s + S(P * hz(n) * h * u * (1 + 0.0015 * S(u * 34))) / h, 0) * E(-u * 2.3) * Math.min(1, u * 300)), w = st * 4, m = [52, 55, 59, 58, 52, 50, 47, 51, 52, 59, 62, 61, 55, 54, 47, 51]; let s = 0; for (let i = 0; i < 4; i++) { const k = Math.floor(t / w) - i; s += pl(m[(k + 16) % 16], t - k * w); } const b = t % (st * 8), tick = t % (st * 2); return s * 0.07 + S(P * 55 * b) * 0.4 * E(-b * 9) + N() * 0.045 * E(-tick * 80); }, 22050);
    const L = 16; this.make('m.dread', L, (() => { const a = lp(0.02), whole = (f: number) => Math.round(f * L) / L; const V = [36.7, 38.9, 55, 58.3, 73.4, 116.5, 123.5].map(whole); return (t: number) => { const e = Math.min(1, t * 3) * Math.min(1, (L - t) * 3), b = t % 2; return V.reduce((s, f, i) => s + S(P * f * t) * (0.5 + 0.5 * S(P * (i + 1) * t / L + i * 2)) * (i < 2 ? 0.17 : i < 5 ? 0.07 : 0.028), 0) + a(N()) * 0.5 * e + (S(P * 44 * b) * E(-b * 15) + (b > 0.3 ? S(P * 40 * (b - 0.3)) * E(-(b - 0.3) * 13) * 0.7 : 0)) * 0.4; }; })(), 22050);
  }
  /** Two short pieces played by nobody: an arcade loop and a fairground waltz. */
  private music() {
    const S = Math.sin, P = Math.PI * 2, E = Math.exp, hz = (n: number) => 440 * 2 ** ((n - 69) / 12), sq = (x: number) => Math.sign(S(P * x));
    const bars = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]], lead = [76, 0, 74, 72, 0, 72, 74, 0, 72, 0, 69, 67, 0, 69, 72, 0, 76, 0, 79, 76, 0, 74, 72, 0, 74, 0, 71, 67, 0, 71, 74, 0];
    const st = 0.16, len = st * 64; this.make('arcade', len, t => { const k = Math.floor(t / st), u = t - k * st, b = bars[Math.floor(k / 16) % 4], a = b[k % 4] + 12, l = lead[(k >> 1) % 32], v = (t - (k >> 1) * 2 * st), bs = b[0] - 12, bu = t % (st * 4); return sq(hz(a) * t) * 0.03 * E(-u * 14) + (l ? (S(P * hz(l) * t) + 0.3 * sq(hz(l) * t)) * 0.05 * E(-v * 5) : 0) + S(P * hz(bs) * t) * 0.16 * E(-bu * 4) + (k % 8 === 4 ? N() * 0.05 * E(-u * 30) : 0) + (k % 4 === 0 ? S(P * (50 + 60 * E(-u * 40)) * u) * 0.22 * E(-u * 18) : 0); }, 22050);
    const w = 0.24, ch = [[60, 64, 67], [59, 62, 67], [60, 64, 67], [57, 60, 65], [60, 64, 67], [62, 65, 71], [59, 62, 67], [60, 64, 67]], mel = [79, 0, 76, 79, 0, 76, 74, 0, 71, 67, 0, 0, 72, 74, 76, 77, 76, 74, 76, 0, 72, 67, 0, 0, 69, 0, 72, 77, 0, 81, 79, 0, 76, 72, 0, 0, 74, 77, 74, 71, 74, 71, 72, 0, 67, 72, 0, 0];
    this.make('waltz', w * 48, t => { const k = Math.floor(t / w), u = t - k * w, c = ch[Math.floor(k / 6) % 8], m = mel[k % 48], org = (n: number) => S(P * hz(n) * t) + 0.5 * S(P * hz(n) * 2 * t) + 0.3 * S(P * hz(n) * 3 * t); return (k % 3 ? (org(c[1]) + org(c[2])) * 0.03 : org(c[0] - 12) * 0.08) * E(-u * 7) + (m ? org(m) * 0.05 * E(-u * 3) * Math.min(1, u * 60) : 0); }, 22050);
  }
  listener(pos: THREE.Vector3, quat: THREE.Quaternion) {
    if (!this.ctx) return; const l = this.ctx.listener, f = new THREE.Vector3(0, 0, -1).applyQuaternion(quat), u = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
    if (l.positionX) { const s = (p: AudioParam, v: number) => { p.value = v; }; s(l.positionX, pos.x); s(l.positionY, pos.y); s(l.positionZ, pos.z); s(l.forwardX, f.x); s(l.forwardY, f.y); s(l.forwardZ, f.z); s(l.upX, u.x); s(l.upY, u.y); s(l.upZ, u.z); }
    else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  }
  /** Plays a sound, in place if given a position. Returns a handle, or null before audio has started. */
  play(name: string, at?: THREE.Vector3 | number[] | null, o: { gain?: number; rate?: number; loop?: boolean; voice?: boolean; muffle?: number; delay?: number } = {}): Sound | null {
    const c = this.ctx, b = o.voice ? this.voices.get(name) : this.sound(name); if (!c || !b) return null;
    const s = c.createBufferSource(); s.buffer = b; s.loop = !!o.loop; s.playbackRate.value = o.rate ?? 1;
    const g = c.createGain(); g.gain.value = o.gain ?? 1; let n: AudioNode = s;
    if (o.muffle) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.muffle; n.connect(f); n = f; }
    n.connect(g); let pan: PannerNode | null = null;
    if (at) {
      pan = c.createPanner(); pan.panningModel = 'HRTF'; pan.refDistance = 1; pan.rolloffFactor = 1.1; pan.distanceModel = 'inverse'; const p = Array.isArray(at) ? at : at.toArray();
      pan.positionX.value = p[0]; pan.positionY.value = p[1]; pan.positionZ.value = p[2]; g.connect(pan); pan.connect(this.master); pan.connect(this.verb);
    } else g.connect(this.master);
    s.start(c.currentTime + (o.delay ?? 0));
    const h: Sound = { duration: b.duration / (o.rate ?? 1), ended: false, stop: () => { if (!h.ended) { g.gain.setTargetAtTime(0, c.currentTime, 0.03); s.stop(c.currentTime + 0.15); } }, fade: t => { if (!h.ended) { g.gain.setTargetAtTime(0, c.currentTime, t / 4); s.stop(c.currentTime + t * 1.3); } }, gain: v => g.gain.setTargetAtTime(v, c.currentTime, 0.1), rate: v => s.playbackRate.setTargetAtTime(v, c.currentTime, 0.4), move: p => { if (pan) { pan.positionX.value = p.x; pan.positionY.value = p.y; pan.positionZ.value = p.z; } } };
    this.live.add(h); s.onended = () => { h.ended = true; this.live.delete(h); };
    return h;
  }
}
export interface Sound { duration: number; ended: boolean; stop(): void; fade(t: number): void; gain(v: number): void; move(p: THREE.Vector3): void; rate(v: number): void }
