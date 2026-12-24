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
  play(name: 'door' | 'click' | 'coin' | 'pour' | 'eat' | 'pop' | 'chime' | 'step' | 'no' | 'thunder'): void {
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
      case 'no': this.tone(190, 150, 0.14, 0.12, 0, 'triangle'); break;
      case 'thunder': { const d = 0.3 + Math.random() * 1.2; setTimeout(() => { this.grit(90, 2.4, 0.9); this.tone(62, 34, 1.8, 0.35); }, d * 1000); }
    }
  }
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
