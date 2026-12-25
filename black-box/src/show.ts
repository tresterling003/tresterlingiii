import type { Sound } from './engine/audio';
import type { Shell } from './shell';

/** Something the room does by itself, to scare, tease or hurry the player. Each one happens once per visit. */
export interface Beat { id: string; run: () => void; /** Only when this is true. */ when?: () => boolean; /** Left out when "soften scares" is on. */ scare?: boolean }
export type Mood = 'dread' | 'drive' | 'twang' | '';

/** The unseen person running the room. Watches how the player is doing, keeps the pressure up, and picks its moments:
 *  never while somebody is talking, never on top of a puzzle that has just been solved. */
export class Show {
  /** 0 calm, 1 as tense as it gets. */
  tension = 0;
  readonly fired = new Set<string>(); private since = 0; private lull = 0; private gap = 20; private solved = -1; private music: Sound | null = null; private shakeT = 0; private shakeK = 0; private beatT = 0;
  constructor(private s: Shell) {}
  /** The next beat, chosen at random from those that fit. */
  pick(): Beat | undefined { const l = this.s.beats().filter(b => !this.fired.has(b.id) && !(b.scare && this.s.settings.reduceSudden) && (b.when?.() ?? true)); return l[Math.floor(Math.random() * l.length)]; }
  fire(b: Beat) { this.fired.add(b.id); this.since = 0; this.gap = (28 + Math.random() * 20) * (1 - 0.35 * this.tension); b.run(); }
  /** Rattles the view on a screen and the hands in a headset. Never moves the view in a headset. */
  shake(k = 1, dur = 0.6) { this.shakeT = dur; this.shakeK = k; for (const h of this.s.xr.hands) if (h.active) h.pulse(Math.min(1, 0.4 + k * 0.5), dur * 700); }
  update(dt: number) {
    const s = this.s, want = Math.min(1, Math.max(0, s.stress())); this.tension += (want - this.tension) * (1 - Math.exp(-dt * 0.6));
    if (s.phase !== 'play') { this.music?.gain(0); return; }
    // Progress must not hold it back, or a player who keeps solving things would never meet it. It only waits for a breath.
    this.since += dt; if (s.busy || this.solved !== s.engine.done.size) { this.solved = s.engine.done.size; this.lull = 0; } else this.lull += dt;
    if (this.since > this.gap && this.lull > 2.5) { const b = this.pick(); if (b) this.fire(b); else this.since = this.gap - 5; }
    const on = s.score && s.settings.music; if (on && (!this.music || this.music.ended)) this.music = s.audio.play('m.' + s.score, null, { loop: true, gain: 0 });
    // The tune comes up and quickens with the tension. It drops away for a moment after something is solved.
    this.beatT -= dt; if (this.music && this.beatT < 0) { this.beatT = 0.5; const t = this.tension; this.music.gain(on ? (0.1 + 0.42 * t) * (s.busy ? 0.6 : 1) : 0); this.music.rate(0.94 + 0.2 * t); }
  }
  /** After the camera has been placed for this frame. */
  late(dt: number) {
    if (this.shakeT <= 0) return; this.shakeT -= dt; const s = this.s; if (s.inXR || s.settings.reduceSudden) return; const k = this.shakeK * Math.min(1, this.shakeT * 2.5) * 0.011, r = () => (Math.random() - 0.5) * k; s.cam.position.x += r(); s.cam.position.y += r(); s.cam.rotation.z += r() * 0.9; s.cam.updateMatrixWorld();
  }
}
