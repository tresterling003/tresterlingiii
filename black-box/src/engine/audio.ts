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
    this.synth();
    await Promise.all(['call', 'tape', 'desk'].map(async n => {
      try { const r = await fetch(`${base}voice/${n}.mp3`); this.voices.set(n, await c.decodeAudioData(await r.arrayBuffer())); } catch (e) { console.warn('[black box] voice missing', n, e); }
    }));
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }

  private make(name: string, sec: number, g: Gen) {
    const c = this.ctx!, b = c.createBuffer(1, Math.ceil(sec * c.sampleRate), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = g(i / c.sampleRate, i);
    this.buf.set(name, b);
  }
  private synth() {
    const lp = (k: number) => { let y = 0; return (x: number) => (y += k * (x - y)); }, S = Math.sin, P = Math.PI * 2, E = Math.exp;
    // Loops cross-fade into themselves so they never click.
    const loop = (name: string, sec: number, g: () => Gen) => { const f = g(), c = this.ctx!, n = Math.floor(sec * c.sampleRate), x = Math.floor(0.4 * c.sampleRate), raw = new Float32Array(n + x); for (let i = 0; i < raw.length; i++) raw[i] = f(i / c.sampleRate, i); this.make(name, sec, (_, i) => (i < x ? raw[i] * (i / x) + raw[n + i] * (1 - i / x) : raw[i] ?? 0)); };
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
    this.make('drone', 7, t => (S(P * 41 * t) + S(P * 43.7 * t) * 0.8 + S(P * 61.5 * t + S(t) * 2) * 0.4) * 0.22 * Math.sin(Math.PI * t / 7) ** 2);
  }
  listener(pos: THREE.Vector3, quat: THREE.Quaternion) {
    if (!this.ctx) return; const l = this.ctx.listener, f = new THREE.Vector3(0, 0, -1).applyQuaternion(quat), u = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
    if (l.positionX) { const s = (p: AudioParam, v: number) => { p.value = v; }; s(l.positionX, pos.x); s(l.positionY, pos.y); s(l.positionZ, pos.z); s(l.forwardX, f.x); s(l.forwardY, f.y); s(l.forwardZ, f.z); s(l.upX, u.x); s(l.upY, u.y); s(l.upZ, u.z); }
    else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  }
  /** Plays a sound, in place if given a position. Returns a handle, or null before audio has started. */
  play(name: string, at?: THREE.Vector3 | number[] | null, o: { gain?: number; rate?: number; loop?: boolean; voice?: boolean; muffle?: number; delay?: number } = {}): Sound | null {
    const c = this.ctx, b = o.voice ? this.voices.get(name) : this.buf.get(name); if (!c || !b) return null;
    const s = c.createBufferSource(); s.buffer = b; s.loop = !!o.loop; s.playbackRate.value = o.rate ?? 1;
    const g = c.createGain(); g.gain.value = o.gain ?? 1; let n: AudioNode = s;
    if (o.muffle) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.muffle; n.connect(f); n = f; }
    n.connect(g); let pan: PannerNode | null = null;
    if (at) {
      pan = c.createPanner(); pan.panningModel = 'HRTF'; pan.refDistance = 1; pan.rolloffFactor = 1.1; pan.distanceModel = 'inverse'; const p = Array.isArray(at) ? at : at.toArray();
      pan.positionX.value = p[0]; pan.positionY.value = p[1]; pan.positionZ.value = p[2]; g.connect(pan); pan.connect(this.master); pan.connect(this.verb);
    } else g.connect(this.master);
    s.start(c.currentTime + (o.delay ?? 0));
    const h: Sound = { duration: b.duration / (o.rate ?? 1), ended: false, stop: () => { if (!h.ended) { g.gain.setTargetAtTime(0, c.currentTime, 0.03); s.stop(c.currentTime + 0.15); } }, gain: v => g.gain.setTargetAtTime(v, c.currentTime, 0.1), move: p => { if (pan) { pan.positionX.value = p.x; pan.positionY.value = p.y; pan.positionZ.value = p.z; } } };
    s.onended = () => { h.ended = true; };
    return h;
  }
}
export interface Sound { duration: number; ended: boolean; stop(): void; gain(v: number): void; move(p: THREE.Vector3): void }
