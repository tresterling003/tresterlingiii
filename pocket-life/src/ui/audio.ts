import type { Tool } from '../input/tools';

/** Small synthesised sound set: sea, birds by day, crickets by night, and earthy tool noises. */
export class Sound {
  on = localStorageGet('pocket-life-sound') !== 'off';
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private next = 0;
  private lastUse = 0;

  /** Browsers only allow audio after a touch or click. */
  wake(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    this.out = c.createGain();
    this.out.gain.value = this.on ? 0.5 : 0;
    this.out.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const sea = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain(), swell = c.createOscillator(), depth = c.createGain();
    sea.buffer = this.noise; sea.loop = true; low.type = 'lowpass'; low.frequency.value = 480; g.gain.value = 0.05; swell.frequency.value = 0.11; depth.gain.value = 0.028;
    sea.connect(low).connect(g).connect(this.out); swell.connect(depth).connect(g.gain);
    sea.start(); swell.start();
  }
  toggle(): boolean {
    this.on = !this.on;
    try { localStorage.setItem('pocket-life-sound', this.on ? 'on' : 'off'); } catch { /* private browsing */ }
    if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 0.5 : 0, this.ctx.currentTime, 0.1);
    return this.on;
  }
  private tone(f0: number, f1: number, len: number, vol: number, at = 0, type: OscillatorType = 'sine'): void {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }
  private grit(freq: number, len: number, vol: number): void {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2, len);
  }
  use(tool: Tool): void {
    const now = performance.now();
    if (!this.ctx || now - this.lastUse < (tool === 'plant' || tool === 'stone' ? 60 : 110)) return;
    this.lastUse = now;
    if (tool === 'plant' || tool === 'person') this.tone(320 + Math.random() * 260, 760, 0.12, 0.13);
    else if (tool === 'stone') { this.tone(150 + Math.random() * 50, 60, 0.14, 0.3); this.grit(900, 0.06, 0.2); }
    else if (tool === 'build' || tool === 'road') { this.play('click'); this.tone(140, 80, 0.2, 0.25); }
    else if (tool === 'animal' || tool === 'weather') this.play('pop');
    else if (tool === 'paint' || tool === 'smooth') this.grit(2400, 0.16, 0.05);
    else this.grit(180 + Math.random() * 120, 0.2, 0.3);
  }
  /** Everyday noises while living in the world. */
  play(name: 'door' | 'click' | 'coin' | 'pour' | 'eat' | 'pop' | 'chime' | 'step' | 'no' | 'thunder' | 'splash' | 'bite' | 'reel' | 'ring' | 'count' | 'go' | 'bell' | 'burner' | 'piano' | 'gramophone' | 'band' | 'hello' | 'win' | 'fanfare' | 'bang'): void {
    if (!this.ctx) return;
    switch (name) {
      case 'door': this.tone(160, 90, 0.16, 0.16, 0, 'triangle'); this.grit(500, 0.12, 0.12); this.tone(220, 180, 0.06, 0.1, 0.2, 'triangle'); break;
      case 'click': this.grit(1800, 0.04, 0.25); this.tone(300, 200, 0.05, 0.08); break;
      case 'coin': this.tone(1250, 1260, 0.12, 0.09); this.tone(1870, 1880, 0.25, 0.09, 0.08); break;
      case 'pour': this.grit(1100, 0.5, 0.12); this.tone(300, 620, 0.45, 0.03); break;
      case 'eat': for (let i = 0; i < 3; i++) setTimeout(() => this.grit(1500, 0.07, 0.18), i * 170); break;
      case 'pop': this.tone(380, 720, 0.08, 0.12); break;
      case 'chime': this.tone(660, 662, 0.3, 0.07); this.tone(880, 882, 0.4, 0.07, 0.12); break;
      case 'step': this.grit(260 + Math.random() * 120, 0.08, 0.13); break;
      case 'splash': this.grit(900, 0.35, 0.3); this.tone(420, 160, 0.18, 0.1); break;
      case 'bite': this.tone(520, 980, 0.09, 0.2); this.tone(520, 980, 0.09, 0.2, 0.15); this.grit(1300, 0.2, 0.2); break;
      case 'reel': for (let i = 0; i < 4; i++) this.tone(1500, 1100, 0.016, 0.06, i * 0.028, 'square'); break;
      case 'ring': this.tone(880, 890, 0.16, 0.12); this.tone(1320, 1330, 0.22, 0.1, 0.06); break;
      case 'count': this.tone(440, 442, 0.16, 0.15, 0, 'triangle'); break;
      case 'go': this.tone(880, 884, 0.45, 0.17, 0, 'triangle'); break;
      case 'bell': this.tone(2100, 2110, 0.2, 0.08); this.tone(2100, 2110, 0.3, 0.08, 0.14); break;
      case 'burner': this.grit(240, 1.1, 0.35); break;
      case 'bang': this.tone(95, 38, 0.5, 0.3); this.grit(700, 0.9, 0.16); break;
      case 'win': [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.3, 0.1, i * 0.09, 'triangle')); break;
      case 'fanfare': [523, 523, 523, 698, 880, 784, 880, 1047].forEach((f, i) => { const at = [0, 0.13, 0.26, 0.39, 0.62, 0.85, 1.0, 1.15][i]!; this.tone(f, f, i === 7 ? 0.9 : 0.22, 0.11, at, 'triangle'); this.tone(f / 2, f / 2, i === 7 ? 0.9 : 0.22, 0.06, at); }); break;
      // An original little waltz: melody, then a bass note under each bar.
      case 'piano': case 'gramophone': {
        const old = name === 'gramophone', beat = 0.36, tune = [67, 72, 76, 74, 72, 69, 67, 0, 64, 65, 69, 72, 71, 67, 69, 0, 67, 72, 76, 79, 77, 74, 72, 0, 76, 74, 71, 74, 72, 0, 72], all = old ? tune.length : 16, hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12), from = old ? 0 : this.part++ % 2 ? 15 : 0;
        tune.slice(from, from + all).forEach((m, i) => { if (m) this.tone(hz(m), hz(m), old ? 0.5 : 0.7, old ? 0.045 : 0.11, i * beat, 'triangle'); if (i % 3 === 0) this.tone(hz([48, 53, 55, 48][(i / 3) % 4]!), hz([48, 53, 55, 48][(i / 3) % 4]!), 0.9, old ? 0.035 : 0.08, i * beat, 'triangle'); });
        break;
      }
      // An original jig, one bar at a time: tune, oom-pah bass and a brush drum.
      case 'band': {
        const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12), bars = [[74, 71, 67, 71, 74, 79, 78, 76], [76, 72, 69, 72, 76, 74, 72, 71], [74, 71, 67, 71, 74, 76, 78, 79], [78, 74, 69, 74, 67, 0, 67, 0], [79, 83, 79, 76, 79, 76, 74, 71], [72, 76, 72, 69, 72, 71, 69, 67], [71, 74, 79, 74, 76, 72, 69, 72], [71, 67, 66, 69, 67, 0, 74, 0]], roots = [43, 45, 43, 50, 40, 45, 48, 43], b = this.bar++ % 8, q = 0.6;
        bars[b]!.forEach((m, i) => { if (m) { this.tone(hz(m), hz(m), 0.3, 0.05, i * q * 0.5, 'triangle'); this.tone(hz(m) * 1.004, hz(m) * 1.004, 0.24, 0.012, i * q * 0.5, 'sawtooth'); } });
        for (let i = 0; i < 4; i++) { this.tone(hz(roots[b]! + (i % 2 ? 7 : 0)), hz(roots[b]! + (i % 2 ? 7 : 0)), 0.3, 0.1, i * q, 'triangle'); this.tone(i % 2 ? 190 : 110, i % 2 ? 120 : 50, 0.1, 0.12, i * q); }
        break;
      }
      case 'hello': { const f = 240 + Math.random() * 140; this.tone(f, f * 1.25, 0.09, 0.05, 0, 'triangle'); this.tone(f * 1.15, f * 0.95, 0.13, 0.05, 0.11, 'triangle'); break; }
      case 'no': this.tone(190, 150, 0.14, 0.12, 0, 'triangle'); break;
      case 'thunder': { const d = 0.3 + Math.random() * 1.2; setTimeout(() => { this.grit(90, 2.4, 0.9); this.tone(62, 34, 1.8, 0.35); }, d * 1000); }
    }
  }
  private part = 0;
  private bar = 0;
  private rainGain: GainNode | null = null;
  /** 0 dry to 1 downpour. Softer with a roof over you. */
  rain(amount: number): void {
    const c = this.ctx;
    if (!c) return;
    if (!this.rainGain) {
      if (!amount) return;
      const s = c.createBufferSource(), f = c.createBiquadFilter();
      s.buffer = this.noise; s.loop = true; f.type = 'highpass'; f.frequency.value = 1400;
      this.rainGain = c.createGain(); this.rainGain.gain.value = 0;
      s.connect(f).connect(this.rainGain).connect(this.out); s.start();
    }
    this.rainGain.gain.setTargetAtTime(amount * 0.09, c.currentTime, 0.6);
  }
  tick(night: number, paused: boolean): void {
    const c = this.ctx;
    if (!c || !this.on || paused || c.currentTime < this.next) return;
    if (night > 0.6) { for (let i = 0; i < 4; i++) this.tone(4200, 4300, 0.035, 0.012, i * 0.06); this.next = c.currentTime + 0.9 + Math.random() * 1.6; }
    else { const f = 1900 + Math.random() * 1500; for (let i = 0; i < 2 + Math.random() * 3; i++) this.tone(f * (1 + Math.random() * 0.2), f * 1.35, 0.09, 0.02, i * 0.13); this.next = c.currentTime + 2.5 + Math.random() * 6; }
  }
}
function localStorageGet(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
