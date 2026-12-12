/**
 * Procedural + keyframed animation for the rigged anime characters.
 *
 * Conventions (character faces +Z, left side is +X):
 *  - limbs hang along -Y: rot.x < 0 swings them forward, rot.x > 0 backward
 *  - armL rot.z > 0 raises it sideways; armR rot.z < 0 raises it sideways
 *  - forearm rot.x < 0 bends the elbow; shin rot.x > 0 bends the knee
 *  - spine/chest/head rot.x > 0 leans/nods forward
 */
import { clamp, damp, easeInCubic, easeInOut, easeOutCubic, lerp, TAU } from '../core/math';

export const BONES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
  'scarf0', 'scarf1', 'scarf2', 'scarf3',
  'coatB', 'coatL', 'coatR', 'hair0', 'hair1',
] as const;
export type BoneName = (typeof BONES)[number];
export const NB = BONES.length;
export const BI: Record<BoneName, number> = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;
const ROOT = NB * 3; // root offsets: px py pz rx ry rz
export const POSE_LEN = NB * 3 + 6;
const UPPER = new Set<BoneName>(['spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR']);

type V3 = [number, number, number];
export type PoseSpec = Partial<Record<BoneName, V3>> & { y?: number; z?: number; rx?: number; ry?: number; rz?: number };

export function pose(spec: PoseSpec): Float32Array {
  const p = new Float32Array(POSE_LEN);
  for (const b of BONES) {
    const v = spec[b];
    if (v) {
      p[BI[b] * 3] = v[0];
      p[BI[b] * 3 + 1] = v[1];
      p[BI[b] * 3 + 2] = v[2];
    }
  }
  p[ROOT + 1] = spec.y ?? 0;
  p[ROOT + 2] = spec.z ?? 0;
  p[ROOT + 3] = spec.rx ?? 0;
  p[ROOT + 4] = spec.ry ?? 0;
  p[ROOT + 5] = spec.rz ?? 0;
  return p;
}

const SWAP: Partial<Record<BoneName, BoneName>> = {
  armL: 'armR', armR: 'armL', foreL: 'foreR', foreR: 'foreL', handL: 'handR', handR: 'handL',
  thighL: 'thighR', thighR: 'thighL', shinL: 'shinR', shinR: 'shinL', footL: 'footR', footR: 'footL', coatL: 'coatR', coatR: 'coatL',
};
export function mirror(spec: PoseSpec): PoseSpec {
  const out: PoseSpec = { y: spec.y, z: spec.z, rx: spec.rx, ry: spec.ry !== undefined ? -spec.ry : undefined, rz: spec.rz !== undefined ? -spec.rz : undefined };
  for (const b of BONES) {
    const v = spec[b];
    if (!v) continue;
    const to = SWAP[b] ?? b;
    out[to] = [v[0], -v[1], -v[2]];
  }
  return out;
}

function lerpPose(out: Float32Array, a: Float32Array, b: Float32Array, t: number) {
  for (let i = 0; i < POSE_LEN; i++) out[i] = a[i] + (b[i] - a[i]) * t;
}

type Ease = 'linear' | 'out' | 'in' | 'inout';
const EASE: Record<Ease, (t: number) => number> = { linear: (t) => t, out: easeOutCubic, in: easeInCubic, inout: easeInOut };

export interface Key { t: number; p: Float32Array; ease?: Ease }
export interface Clip {
  name: string;
  dur: number;
  keys: Key[];
  upper?: boolean; // only drive the upper body
  hold?: boolean; // hold the last frame until stopped
  fadeIn?: number;
  fadeOut?: number;
}

export function clip(name: string, dur: number, keys: [number, PoseSpec, Ease?][], opts: Partial<Clip> = {}): Clip {
  return { name, dur, keys: keys.map(([t, s, e]) => ({ t, p: pose(s), ease: e ?? 'out' })), ...opts };
}

function sampleClip(c: Clip, time: number, out: Float32Array) {
  const keys = c.keys;
  if (time <= keys[0].t) { out.set(keys[0].p); return; }
  for (let i = 1; i < keys.length; i++) {
    if (time <= keys[i].t) {
      const a = keys[i - 1], b = keys[i];
      const t = (time - a.t) / Math.max(1e-5, b.t - a.t);
      lerpPose(out, a.p, b.p, EASE[b.ease ?? 'out'](t));
      return;
    }
  }
  out.set(keys[keys.length - 1].p);
}

// ------------------------------------------------------------------
// Pose library
// ------------------------------------------------------------------
export const P = {
  idle: pose({ armL: [0.05, 0, 0.14], armR: [0.05, 0, -0.14], foreL: [-0.25, 0, 0], foreR: [-0.25, 0, 0], thighL: [-0.04, 0, 0.05], thighR: [0.06, 0, -0.05], shinL: [0.08, 0, 0], shinR: [0.1, 0, 0] }),
  stance: pose({
    y: -0.08, ry: 0.25, spine: [0.08, -0.12, 0], chest: [0.1, -0.15, 0], head: [-0.05, -0.12, 0],
    armL: [-0.55, 0.2, 0.35], foreL: [-1.25, 0, 0], handL: [0, 0, 0],
    armR: [-0.35, -0.2, -0.3], foreR: [-0.9, 0, 0], handR: [-0.2, 0, 0],
    thighL: [-0.55, 0, 0.18], shinL: [0.65, 0, 0], footL: [-0.1, 0, 0],
    thighR: [0.25, 0, -0.2], shinR: [0.55, 0, 0], footR: [-0.3, 0, 0],
  }),
  block: pose({
    y: -0.12, spine: [0.15, 0, 0], chest: [0.1, 0, 0], head: [0.1, 0, 0],
    armL: [-1.25, 0.2, -0.45], foreL: [-1.7, 0, 0], handL: [-0.3, 0, 0],
    armR: [-1.15, -0.2, 0.45], foreR: [-1.6, 0, 0], handR: [-1.3, 0, 0],
    thighL: [-0.5, 0, 0.2], shinL: [0.8, 0, 0], footL: [-0.3, 0, 0], thighR: [0.2, 0, -0.2], shinR: [0.7, 0, 0], footR: [-0.4, 0, 0],
  }),
  jumpUp: pose({ chest: [-0.1, 0, 0], armL: [-0.9, 0, 0.6], armR: [0.6, 0, -0.5], foreL: [-0.6, 0, 0], foreR: [-0.4, 0, 0], thighL: [-1.2, 0, 0.05], shinL: [1.6, 0, 0], thighR: [-0.25, 0, -0.05], shinR: [0.5, 0, 0], footL: [0.4, 0, 0], footR: [0.4, 0, 0] }),
  fall: pose({ chest: [0.05, 0, 0], armL: [-0.3, 0, 1.1], armR: [-0.3, 0, -1.1], foreL: [-0.5, 0, 0], foreR: [-0.5, 0, 0], thighL: [-0.5, 0, 0.12], shinL: [0.7, 0, 0], thighR: [0.15, 0, -0.12], shinR: [0.4, 0, 0], footL: [0.3, 0, 0], footR: [0.3, 0, 0] }),
  tuck: pose({ y: 0.25, chest: [0.6, 0, 0], head: [0.4, 0, 0], armL: [-1.1, 0, 0.3], armR: [-1.1, 0, -0.3], foreL: [-1.8, 0, 0], foreR: [-1.8, 0, 0], thighL: [-2.0, 0, 0.1], shinL: [2.3, 0, 0], thighR: [-2.0, 0, -0.1], shinR: [2.3, 0, 0] }),
  glide: pose({ rx: 1.1, y: 0.2, chest: [-0.25, 0, 0], head: [-0.9, 0, 0], armL: [-0.2, 0.3, 1.45], armR: [-0.2, -0.3, -1.45], foreL: [-0.1, 0, 0], foreR: [-0.1, 0, 0], thighL: [0.15, 0, 0.08], thighR: [0.25, 0, -0.08], shinL: [0.3, 0, 0], shinR: [0.4, 0, 0], footL: [0.5, 0, 0], footR: [0.5, 0, 0] }),
  land: pose({ y: -0.32, spine: [0.35, 0, 0], chest: [0.25, 0, 0], head: [-0.3, 0, 0], armL: [-0.4, 0, 0.7], armR: [0.3, 0, -0.9], foreL: [-0.5, 0, 0], foreR: [-0.3, 0, 0], thighL: [-1.0, 0, 0.25], shinL: [1.6, 0, 0], footL: [-0.5, 0, 0], thighR: [-0.2, 0, -0.3], shinR: [1.3, 0, 0], footR: [0.4, 0, 0] }),
  meditate: pose({ y: -0.72, spine: [-0.05, 0, 0], head: [0.15, 0, 0], armL: [-0.45, 0, 0.35], armR: [-0.45, 0, -0.35], foreL: [-0.95, 0, 0], foreR: [-0.95, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0], thighL: [-1.45, 0.3, 1.1], shinL: [2.5, 0, 0], thighR: [-1.45, -0.3, -1.1], shinR: [2.5, 0, 0] }),
  down: pose({ y: -0.78, rx: -1.45, chest: [-0.1, 0, 0], head: [0.3, 0.2, 0], armL: [0.2, 0, 1.0], armR: [0.2, 0, -1.3], foreL: [-0.4, 0, 0], foreR: [-0.2, 0, 0], thighL: [-0.3, 0, 0.2], shinL: [0.5, 0, 0], thighR: [0.1, 0, -0.1], shinR: [0.2, 0, 0] }),
  seal: pose({ y: -0.05, chest: [0.08, 0, 0], head: [0.12, 0, 0], armL: [-0.75, 0, -0.32], armR: [-0.75, 0, 0.32], foreL: [-1.45, -0.6, 0], foreR: [-1.45, 0.6, 0], handL: [-0.4, 0, -0.5], handR: [-0.4, 0, 0.5], thighL: [-0.25, 0, 0.15], shinL: [0.3, 0, 0], thighR: [0.1, 0, -0.15], shinR: [0.25, 0, 0] }),
};

// --- generic keyframe helpers ---------------------------------------------------
const legsLunge: PoseSpec = { y: -0.18, thighL: [-0.85, 0, 0.12], shinL: [0.9, 0, 0], footL: [-0.1, 0, 0], thighR: [0.45, 0, -0.12], shinR: [0.55, 0, 0], footR: [-0.2, 0, 0] };
const legsWide: PoseSpec = { y: -0.2, thighL: [-0.4, 0, 0.45], shinL: [0.7, 0, 0], thighR: [0.1, 0, -0.45], shinR: [0.7, 0, 0] };

function merge(...specs: PoseSpec[]): PoseSpec {
  return Object.assign({}, ...specs);
}

// Wind-up and follow-through for a horizontal slash from the right to the left.
const slashR_wind: PoseSpec = merge(legsWide, { ry: -0.5, chest: [0.05, -0.55, 0], armR: [-0.3, 0.6, -1.4], foreR: [-0.9, 0, 0], handR: [-1.0, 0, 0.3], armL: [-0.3, 0, 0.6], foreL: [-0.8, 0, 0] });
const slashR_hit: PoseSpec = merge(legsLunge, { ry: 0.55, chest: [0.15, 0.6, 0], head: [0, -0.4, 0], armR: [-1.45, -0.6, 0.35], foreR: [-0.15, 0, 0], handR: [-1.0, 0, -0.4], armL: [0.4, 0, 0.7], foreL: [-0.6, 0, 0] });
const slashL_wind: PoseSpec = merge(legsWide, { ry: 0.6, chest: [0.05, 0.6, 0], armR: [-1.3, 0.2, 0.7], foreR: [-1.6, 0, 0], handR: [-1.1, 0, -0.4], armL: [0.2, 0, 0.5] });
const slashL_hit: PoseSpec = merge(legsLunge, { ry: -0.5, chest: [0.15, -0.5, 0], head: [0, 0.4, 0], armR: [-1.0, 0.3, -1.25], foreR: [-0.1, 0, 0], handR: [-1.2, 0, 0.5], armL: [-0.3, 0, 0.4], foreL: [-1.0, 0, 0] });
const upper_wind: PoseSpec = merge(legsWide, { y: -0.3, chest: [0.45, 0, 0], armR: [0.6, 0, -0.35], foreR: [-0.4, 0, 0], handR: [1.2, 0, 0], armL: [-0.5, 0, 0.5] });
const upper_hit: PoseSpec = { y: 0.05, chest: [-0.35, 0, 0], head: [-0.2, 0, 0], armR: [-2.6, 0, -0.2], foreR: [-0.2, 0, 0], handR: [-1.4, 0, 0], armL: [0.6, 0, 0.6], thighL: [-0.8, 0, 0], shinL: [1.2, 0, 0], thighR: [0.2, 0, 0], shinR: [0.3, 0, 0] };
const down_wind: PoseSpec = { chest: [-0.4, 0, 0], armR: [-2.8, 0, -0.2], foreR: [-0.6, 0, 0], handR: [-1.5, 0, 0], armL: [-2.6, 0, 0.2], foreL: [-0.6, 0, 0], thighL: [-0.7, 0, 0], shinL: [1.3, 0, 0], thighR: [-0.4, 0, 0], shinR: [1.0, 0, 0] };
const down_hit: PoseSpec = merge(legsLunge, { y: -0.35, chest: [0.7, 0, 0], head: [-0.3, 0, 0], armR: [-1.2, 0, -0.1], foreR: [-0.1, 0, 0], handR: [0.6, 0, 0], armL: [-1.1, 0, 0.1], foreL: [-0.1, 0, 0] });
const thrust_wind: PoseSpec = merge(legsWide, { ry: -0.4, chest: [0, -0.5, 0], armR: [0.5, 0, -0.4], foreR: [-1.6, 0, 0], handR: [0, 0, 0], armL: [-1.2, 0, 0.3], foreL: [-0.2, 0, 0] });
const thrust_hit: PoseSpec = merge(legsLunge, { y: -0.3, ry: 0.15, chest: [0.3, 0.2, 0], armR: [-1.55, 0, 0.05], foreR: [0, 0, 0], handR: [0, 0, 0], armL: [0.6, 0, 0.6], foreL: [-0.5, 0, 0] });
const spin_hit: PoseSpec = merge(legsWide, { ry: 0, chest: [0.1, 0, 0], armR: [-0.2, 0, -1.5], foreR: [0, 0, 0], handR: [-1.5, 0, 0], armL: [-0.2, 0, 1.5], foreL: [0, 0, 0] });
// Punches & kicks
const punchR: PoseSpec = merge(legsLunge, { ry: 0.35, chest: [0.15, 0.4, 0], armR: [-1.55, 0, 0.15], foreR: [-0.05, 0, 0], armL: [-0.4, 0, 0.3], foreL: [-1.9, 0, 0] });
const punchL: PoseSpec = merge(legsLunge, { ry: -0.35, chest: [0.15, -0.4, 0], armL: [-1.55, 0, -0.15], foreL: [-0.05, 0, 0], armR: [-0.4, 0, -0.3], foreR: [-1.9, 0, 0] });
const guardFists: PoseSpec = { y: -0.1, armL: [-0.6, 0, 0.3], foreL: [-1.9, 0, 0], armR: [-0.5, 0, -0.3], foreR: [-1.9, 0, 0], thighL: [-0.4, 0, 0.1], shinL: [0.6, 0, 0], thighR: [0.2, 0, -0.1], shinR: [0.5, 0, 0] };
const kickR: PoseSpec = { y: 0.02, rz: 0.25, ry: 0.3, chest: [-0.25, 0.2, 0.2], armL: [-0.4, 0, 1.0], foreL: [-1.2, 0, 0], armR: [0.4, 0, -0.9], foreR: [-1.0, 0, 0], thighR: [-1.6, 0, -0.5], shinR: [0.1, 0, 0], footR: [-0.5, 0, 0], thighL: [0.1, 0, 0.1], shinL: [0.3, 0, 0] };

export interface AttackDef {
  clip: Clip;
  hit: number[]; // hit times (seconds)
  range: number;
  arc: number; // half-angle in radians
  dmg: number;
  knock: number; // horizontal knockback
  lift: number; // vertical launch
  lunge: number; // forward step
  cancel: number; // time after which the next input can chain
  slash: 'h' | 'hl' | 'v' | 'up' | 'thrust' | 'spin' | 'punch' | 'kick' | 'slam' | 'wave';
  stagger?: boolean;
  aoe?: boolean;
}

function A(name: string, dur: number, keys: [number, PoseSpec, Ease?][], o: Omit<AttackDef, 'clip'>): AttackDef {
  return { clip: clip(name, dur, keys, { fadeIn: 0.04, fadeOut: 0.12 }), ...o };
}

const STANCE: PoseSpec = { y: -0.08, armR: [-0.35, -0.2, -0.3], foreR: [-0.9, 0, 0], armL: [-0.55, 0.2, 0.35], foreL: [-1.25, 0, 0], thighL: [-0.55, 0, 0.18], shinL: [0.65, 0, 0], thighR: [0.25, 0, -0.2], shinR: [0.55, 0, 0] };

/** Light-attack strings, heavy finishers, launchers and aerial attacks for each weapon. */
export function weaponMoves(weapon: string) {
  const blade = weapon === 'katana' || weapon === 'staff' || weapon === 'club';
  const k = weapon === 'kunai';
  const fists = weapon === 'fists' || weapon === 'none';
  const sp = k ? 0.8 : weapon === 'staff' ? 1.05 : weapon === 'club' ? 1.3 : 1;
  const rng = weapon === 'staff' ? 3.3 : weapon === 'club' ? 3.2 : k ? 2.4 : fists ? 2.3 : 2.8;
  const t = (x: number) => x * sp;

  const light: AttackDef[] = fists
    ? [
        A('p1', t(0.3), [[0, guardFists], [t(0.07), punchL, 'out'], [t(0.3), guardFists, 'inout']], { hit: [t(0.07)], range: rng, arc: 0.9, dmg: 0.8, knock: 1, lift: 0, lunge: 1.4, cancel: t(0.14), slash: 'punch' }),
        A('p2', t(0.3), [[0, guardFists], [t(0.07), punchR, 'out'], [t(0.3), guardFists, 'inout']], { hit: [t(0.07)], range: rng, arc: 0.9, dmg: 0.85, knock: 1, lift: 0, lunge: 1.4, cancel: t(0.14), slash: 'punch' }),
        A('p3', t(0.42), [[0, guardFists], [t(0.12), kickR, 'out'], [t(0.42), guardFists, 'inout']], { hit: [t(0.12)], range: rng + 0.4, arc: 1.2, dmg: 1.1, knock: 2.5, lift: 0, lunge: 1.8, cancel: t(0.22), slash: 'kick' }),
        A('p4', t(0.55), [[0, mirror(kickR)], [t(0.12), merge(mirror(kickR), { ry: -2.6, y: 0.3 }), 'out'], [t(0.3), merge(kickR, { ry: -6.0, y: 0.25 }), 'out'], [t(0.55), guardFists, 'inout']], { hit: [t(0.15), t(0.3)], range: rng + 0.5, arc: 3.14, dmg: 0.9, knock: 5, lift: 2, lunge: 1.2, cancel: t(0.4), slash: 'spin', aoe: true }),
      ]
    : [
        A('l1', t(0.34), [[0, STANCE], [t(0.07), slashR_wind, 'out'], [t(0.15), slashR_hit, 'out'], [t(0.34), STANCE, 'inout']], { hit: [t(0.13)], range: rng, arc: 1.2, dmg: 0.9, knock: 1, lift: 0, lunge: 1.6, cancel: t(0.18), slash: 'h' }),
        A('l2', t(0.34), [[0, slashR_hit], [t(0.07), slashL_wind, 'out'], [t(0.15), slashL_hit, 'out'], [t(0.34), STANCE, 'inout']], { hit: [t(0.13)], range: rng, arc: 1.2, dmg: 0.95, knock: 1, lift: 0, lunge: 1.6, cancel: t(0.18), slash: 'hl' }),
        A('l3', t(0.4), [[0, slashL_hit], [t(0.09), down_wind, 'out'], [t(0.18), down_hit, 'in'], [t(0.4), STANCE, 'inout']], { hit: [t(0.17)], range: rng, arc: 0.8, dmg: 1.05, knock: 1.5, lift: 0, lunge: 1.8, cancel: t(0.24), slash: 'v' }),
        k
          ? A('l4', t(0.6), [[0, STANCE], [t(0.1), merge(spin_hit, { ry: -2.2, y: 0.2 }), 'linear'], [t(0.22), merge(spin_hit, { ry: -4.4, y: 0.3 }), 'linear'], [t(0.34), merge(spin_hit, { ry: -6.28, y: 0.1 }), 'out'], [t(0.6), STANCE, 'inout']], { hit: [t(0.1), t(0.22), t(0.34)], range: rng + 0.4, arc: 3.14, dmg: 0.7, knock: 4, lift: 1, lunge: 1, cancel: t(0.45), slash: 'spin', aoe: true })
          : A('l4', t(0.62), [[0, slashR_wind], [t(0.12), merge(spin_hit, { ry: -3.1 }), 'linear'], [t(0.24), merge(spin_hit, { ry: -6.28 }), 'out'], [t(0.62), STANCE, 'inout']], { hit: [t(0.16)], range: rng + 0.6, arc: 3.14, dmg: 1.5, knock: 6, lift: 1.5, lunge: 1.2, cancel: t(0.45), slash: 'spin', aoe: true }),
      ];
  if (k) {
    // Kunai: a fifth, extra-fast flurry
    light.splice(3, 0, A('l3b', t(0.3), [[0, STANCE], [t(0.06), mirror(slashR_wind), 'out'], [t(0.13), mirror(slashR_hit), 'out'], [t(0.3), STANCE, 'inout']], { hit: [t(0.12)], range: rng, arc: 1.2, dmg: 0.9, knock: 1, lift: 0, lunge: 1.5, cancel: t(0.16), slash: 'hl' }));
  }

  const heavy: AttackDef = fists
    ? A('h1', 0.6, [[0, guardFists], [0.18, merge(guardFists, { chest: [-0.2, -0.6, 0], armR: [0.6, 0, -0.4], foreR: [-1.8, 0, 0], y: -0.2 }), 'out'], [0.28, merge(punchR, { y: -0.25, chest: [0.4, 0.6, 0] }), 'in'], [0.6, guardFists, 'inout']], { hit: [0.27], range: rng + 0.4, arc: 0.9, dmg: 2.0, knock: 9, lift: 1.5, lunge: 3, cancel: 0.42, slash: 'punch', stagger: true })
    : A('h1', 0.62, [[0, STANCE], [0.2, thrust_wind, 'out'], [0.3, thrust_hit, 'in'], [0.62, STANCE, 'inout']], { hit: [0.29], range: rng + 1.2, arc: 0.55, dmg: 2.0, knock: 8, lift: 0.5, lunge: 4, cancel: 0.44, slash: 'thrust', stagger: true });
  const launcher: AttackDef = fists
    ? A('up', 0.5, [[0, guardFists], [0.12, upper_wind, 'out'], [0.22, merge(upper_hit, { armR: [-2.9, 0, -0.1], foreR: [-0.3, 0, 0] }), 'in'], [0.5, guardFists, 'inout']], { hit: [0.2], range: rng, arc: 0.9, dmg: 1.4, knock: 0.5, lift: 11, lunge: 1.5, cancel: 0.3, slash: 'up' })
    : A('up', 0.5, [[0, STANCE], [0.12, upper_wind, 'out'], [0.22, upper_hit, 'in'], [0.5, STANCE, 'inout']], { hit: [0.2], range: rng, arc: 0.9, dmg: 1.4, knock: 0.5, lift: 11, lunge: 1.5, cancel: 0.3, slash: 'up' });
  const slam: AttackDef = A('slam', 0.7, [[0, STANCE], [0.22, merge(down_wind, { y: 0.2 }), 'out'], [0.34, merge(down_hit, { y: -0.45 }), 'in'], [0.7, STANCE, 'inout']], { hit: [0.33], range: rng + 1.5, arc: 3.14, dmg: 2.4, knock: 7, lift: 4, lunge: 1, cancel: 0.5, slash: 'slam', aoe: true, stagger: true });
  const charged: AttackDef = A('charged', 0.7, [[0, merge(thrust_wind, { y: -0.3, ry: -0.8, chest: [0.3, -0.8, 0] })], [0.1, merge(slashR_hit, { y: -0.35, ry: 0.9 }), 'in'], [0.7, STANCE, 'inout']], { hit: [0.09], range: 9, arc: 0.6, dmg: 3.2, knock: 10, lift: 2, lunge: 6, cancel: 0.5, slash: 'wave', stagger: true });
  const air: AttackDef[] = [
    A('a1', t(0.3), [[0, P_AIR], [t(0.07), merge(slashR_wind, { y: 0 }), 'out'], [t(0.14), merge(fists ? punchR : slashR_hit, { y: 0, thighL: [-0.6, 0, 0], shinL: [1.0, 0, 0], thighR: [-0.2, 0, 0], shinR: [0.8, 0, 0] }), 'out'], [t(0.3), P_AIR, 'inout']], { hit: [t(0.12)], range: rng + 0.3, arc: 1.3, dmg: 0.9, knock: 0.6, lift: 3.6, lunge: 0.6, cancel: t(0.16), slash: fists ? 'punch' : 'h' }),
    A('a2', t(0.3), [[0, P_AIR], [t(0.07), merge(slashL_wind, { y: 0 }), 'out'], [t(0.14), merge(fists ? punchL : slashL_hit, { y: 0, thighL: [-0.2, 0, 0], shinL: [0.8, 0, 0], thighR: [-0.7, 0, 0], shinR: [1.1, 0, 0] }), 'out'], [t(0.3), P_AIR, 'inout']], { hit: [t(0.12)], range: rng + 0.3, arc: 1.3, dmg: 0.95, knock: 0.6, lift: 3.6, lunge: 0.6, cancel: t(0.16), slash: fists ? 'punch' : 'hl' }),
    A('a3', t(0.46), [[0, P_AIR], [t(0.1), merge(down_wind, { rx: -0.6 }), 'out'], [t(0.2), merge(down_hit, { rx: 0.6, y: 0 }), 'in'], [t(0.46), P_AIR, 'inout']], { hit: [t(0.18)], range: rng + 0.5, arc: 1.4, dmg: 1.5, knock: 3, lift: -14, lunge: 0.8, cancel: t(0.3), slash: 'v', stagger: true }),
  ];
  return { light, heavy, launcher, slam, charged, air };
}
const P_AIR: PoseSpec = { thighL: [-0.6, 0, 0.1], shinL: [1.0, 0, 0], thighR: [-0.1, 0, -0.1], shinR: [0.6, 0, 0], armL: [-0.4, 0, 0.6], armR: [-0.4, 0, -0.6], foreL: [-0.8, 0, 0], foreR: [-0.8, 0, 0] };

// --- non-attack clips ---------------------------------------------------------
export const CLIPS = {
  hit: clip('hit', 0.32, [[0, { chest: [-0.45, 0.2, 0], head: [-0.4, 0, 0], spine: [-0.15, 0, 0], armL: [0.3, 0, 0.8], armR: [0.4, 0, -0.7], z: -0.12 }], [0.32, {}, 'inout']], { upper: true, fadeIn: 0.02, fadeOut: 0.1 }),
  hitBig: clip('hitBig', 0.5, [[0, { y: -0.1, rx: -0.4, chest: [-0.6, 0, 0], head: [-0.5, 0, 0], armL: [0.6, 0, 1.2], armR: [0.6, 0, -1.2], thighL: [-0.6, 0, 0], shinL: [0.6, 0, 0] }], [0.5, {}, 'inout']], { fadeIn: 0.02 }),
  knockdown: clip('knockdown', 1.5, [
    [0, { rx: -0.6, y: 0.2, chest: [-0.5, 0, 0], armL: [0.4, 0, 1.4], armR: [0.4, 0, -1.4], thighL: [-0.8, 0, 0], shinL: [0.8, 0, 0], thighR: [-0.4, 0, 0], shinR: [0.6, 0, 0] }],
    [0.35, { ...SPEC_DOWN() }, 'in'],
    [0.95, { ...SPEC_DOWN() }, 'linear'],
    [1.2, { y: -0.45, rx: -0.2, chest: [0.6, 0, 0], armL: [0.2, 0, 0.5], armR: [-0.6, 0, -0.4], thighL: [-1.3, 0, 0.2], shinL: [2.2, 0, 0], thighR: [-0.3, 0, -0.2], shinR: [2.0, 0, 0] }, 'out'],
    [1.5, {}, 'inout'],
  ], { fadeIn: 0.03 }),
  getUp: clip('getUp', 0.5, [[0, SPEC_DOWN()], [0.25, { y: -0.45, chest: [0.6, 0, 0], thighL: [-1.3, 0, 0.2], shinL: [2.2, 0, 0], thighR: [-0.3, 0, -0.2], shinR: [2.0, 0, 0] }], [0.5, {}, 'inout']]),
  death: clip('death', 1.0, [[0, { rx: -0.4, chest: [-0.5, 0, 0], armL: [0.4, 0, 1.2], armR: [0.4, 0, -1.2] }], [0.45, SPEC_DOWN(), 'in'], [1.0, SPEC_DOWN()]], { hold: true, fadeIn: 0.03 }),
  dodge: clip('dodge', 0.42, [
    [0, { y: -0.2, rx: 0.4, chest: [0.4, 0, 0] }],
    [0.08, { y: -0.35, rx: 1.6, ...TUCK() }, 'linear'],
    [0.2, { y: -0.35, rx: 3.8, ...TUCK() }, 'linear'],
    [0.32, { y: -0.3, rx: 6.0, ...TUCK() }, 'linear'],
    [0.42, { y: -0.15, rx: 6.283, chest: [0.3, 0, 0] }, 'out'],
  ], { fadeIn: 0.02, fadeOut: 0.08 }),
  dash: clip('dash', 0.32, [[0, { y: -0.25, chest: [0.7, 0, 0], spine: [0.3, 0, 0], head: [-0.5, 0, 0], armL: [1.2, 0, 0.3], armR: [1.2, 0, -0.3], foreL: [-0.2, 0, 0], thighL: [-1.0, 0, 0], shinL: [1.2, 0, 0], thighR: [0.6, 0, 0], shinR: [0.8, 0, 0] }], [0.32, { y: -0.25, chest: [0.7, 0, 0], spine: [0.3, 0, 0], head: [-0.5, 0, 0], armL: [1.2, 0, 0.3], armR: [1.2, 0, -0.3], thighL: [-0.8, 0, 0], shinL: [1.0, 0, 0], thighR: [0.5, 0, 0], shinR: [0.6, 0, 0] }]], { fadeIn: 0.03, fadeOut: 0.1 }),
  airDash: clip('airDash', 0.3, [[0, { rx: 0.9, chest: [0.3, 0, 0], head: [-0.8, 0, 0], armL: [1.3, 0, 0.2], armR: [1.3, 0, -0.2], thighL: [0.3, 0, 0], thighR: [0.4, 0, 0], shinL: [0.4, 0, 0], shinR: [0.4, 0, 0] }], [0.3, { rx: 0.7, armL: [1.2, 0, 0.3], armR: [1.2, 0, -0.3] }]], { fadeIn: 0.03 }),
  flip: clip('flip', 0.48, [[0, { rx: 0, ...TUCK() }], [0.4, { rx: TAU, ...TUCK() }, 'out'], [0.48, { rx: TAU, ...SPEC_FALL() }, 'linear']], { fadeIn: 0.04, fadeOut: 0.12 }),
  backflip: clip('backflip', 0.55, [[0, { rx: 0, ...TUCK() }], [0.45, { rx: -TAU, ...TUCK() }, 'out'], [0.55, { rx: -TAU, ...SPEC_FALL() }, 'linear']], { fadeIn: 0.04, fadeOut: 0.12 }),
  seal: clip('seal', 0.36, [
    [0, specOf(P.seal)],
    [0.1, { ...specOf(P.seal), handL: [-0.2, 0.6, -0.9], handR: [-0.2, -0.6, 0.9] }, 'out'],
    [0.2, { ...specOf(P.seal), handL: [-0.9, 0, -0.2], handR: [-0.9, 0, 0.2], foreL: [-1.6, -0.3, 0], foreR: [-1.6, 0.3, 0] }, 'out'],
    [0.36, specOf(P.seal), 'out'],
  ], { fadeIn: 0.05, fadeOut: 0.1 }),
  sealLong: clip('sealLong', 1.1, [
    [0, specOf(P.seal)],
    [0.18, { ...specOf(P.seal), handL: [-0.2, 0.6, -0.9], handR: [-0.2, -0.6, 0.9] }, 'out'],
    [0.36, { ...specOf(P.seal), handL: [-0.9, 0, -0.2], handR: [-0.9, 0, 0.2] }, 'out'],
    [0.54, { ...specOf(P.seal), handL: [0.3, 0.4, -0.6], handR: [0.3, -0.4, 0.6] }, 'out'],
    [0.75, { ...specOf(P.seal), y: -0.15, head: [0.3, 0, 0] }, 'out'],
    [1.1, { y: 0.05, chest: [-0.3, 0, 0], head: [-0.3, 0, 0], armL: [-0.3, 0, 1.5], armR: [-0.3, 0, -1.5], foreL: [-0.2, 0, 0], foreR: [-0.2, 0, 0] }, 'out'],
  ], { fadeIn: 0.05, fadeOut: 0.2 }),
  cast: clip('cast', 0.45, [
    [0, { ry: -0.3, chest: [0, -0.4, 0], armR: [0.4, 0, -0.3], foreR: [-1.6, 0, 0], armL: [-0.6, 0, 0.3], foreL: [-1.2, 0, 0] }],
    [0.1, merge(legsLunge, { ry: 0.25, chest: [0.25, 0.3, 0], armR: [-1.55, 0, 0.05], foreR: [-0.05, 0, 0], handR: [-1.4, 0, 0], armL: [0.5, 0, 0.5], foreL: [-0.6, 0, 0] }), 'out'],
    [0.45, {}, 'inout'],
  ], { fadeIn: 0.03, fadeOut: 0.15 }),
  castBoth: clip('castBoth', 0.55, [
    [0, { y: -0.1, chest: [-0.2, 0, 0], armR: [0.5, 0, -0.3], foreR: [-1.6, 0, 0], armL: [0.5, 0, 0.3], foreL: [-1.6, 0, 0] }],
    [0.12, merge(legsLunge, { y: -0.25, chest: [0.3, 0, 0], armR: [-1.5, 0, 0.25], foreR: [0, 0, 0], handR: [-1.4, 0, 0], armL: [-1.5, 0, -0.25], foreL: [0, 0, 0], handL: [-1.4, 0, 0] }), 'out'],
    [0.55, {}, 'inout'],
  ], { fadeIn: 0.03, fadeOut: 0.15 }),
  stomp: clip('stomp', 0.6, [
    [0, {}],
    [0.2, { y: 0.1, chest: [-0.2, 0, 0], armL: [-0.3, 0, 1.2], armR: [-0.3, 0, -1.2], thighR: [-1.7, 0, -0.2], shinR: [1.6, 0, 0] }, 'out'],
    [0.3, merge(legsWide, { y: -0.35, chest: [0.4, 0, 0], armL: [0.3, 0, 0.9], armR: [0.3, 0, -0.9] }), 'in'],
    [0.6, {}, 'inout'],
  ]),
  throw: clip('throw', 0.32, [
    [0, { ry: -0.5, chest: [0, -0.6, 0], armR: [-0.4, 0.5, -1.4], foreR: [-1.4, 0, 0] }],
    [0.09, { ry: 0.4, chest: [0.15, 0.5, 0], armR: [-1.5, -0.3, 0.3], foreR: [-0.1, 0, 0], handR: [0.4, 0, 0] }, 'out'],
    [0.32, {}, 'inout'],
  ], { upper: true, fadeIn: 0.03, fadeOut: 0.12 }),
  victory: clip('victory', 1.6, [
    [0, {}],
    [0.3, { armR: [-2.9, 0, -0.3], foreR: [-0.3, 0, 0], armL: [0.2, 0, 0.3], foreL: [-1.6, 0, 0], chest: [-0.15, 0, 0], head: [-0.2, 0, 0] }, 'out'],
    [1.3, { armR: [-2.9, 0, -0.3], foreR: [-0.3, 0, 0], armL: [0.2, 0, 0.3], foreL: [-1.6, 0, 0], chest: [-0.15, 0, 0], head: [-0.2, 0, 0] }, 'linear'],
    [1.6, {}, 'inout'],
  ]),
  talk: clip('talk', 1.2, [[0, {}], [0.3, { armL: [-0.6, -0.4, 0.3], foreL: [-1.2, 0, 0], head: [0.05, 0.1, 0] }, 'inout'], [0.8, { armL: [-0.5, -0.2, 0.5], foreL: [-1.0, 0, 0], head: [-0.05, -0.1, 0] }, 'inout'], [1.2, {}, 'inout']], { upper: true }),
  bossRoar: clip('bossRoar', 1.3, [[0, {}], [0.3, { y: -0.2, chest: [0.4, 0, 0], armL: [0.2, 0, 0.4], armR: [0.2, 0, -0.4] }, 'out'], [0.55, { chest: [-0.5, 0, 0], head: [-0.5, 0, 0], armL: [-0.3, 0, 1.4], armR: [-0.3, 0, -1.4], foreL: [-0.8, 0, 0], foreR: [-0.8, 0, 0] }, 'out'], [1.1, { chest: [-0.45, 0, 0], head: [-0.45, 0, 0], armL: [-0.3, 0, 1.5], armR: [-0.3, 0, -1.5], foreL: [-0.9, 0, 0], foreR: [-0.9, 0, 0] }, 'linear'], [1.3, {}, 'inout']]),
  telegraph: clip('telegraph', 0.5, [[0, {}], [0.5, merge(slashR_wind, { y: -0.2, chest: [-0.15, -0.7, 0], armR: [-0.3, 0.6, -1.6] }), 'out']], { hold: true, fadeIn: 0.05 }),
  overhead: clip('overhead', 0.55, [[0, {}], [0.45, merge(down_wind, { y: 0.05 }), 'out'], [0.55, merge(down_wind, { y: 0.05 })]], { hold: true, fadeIn: 0.05 }),
};

function SPEC_DOWN(): PoseSpec { return specOf(P.down); }
function SPEC_FALL(): PoseSpec { return specOf(P.fall); }
function TUCK(): PoseSpec {
  const s = specOf(P.tuck);
  delete s.y;
  return s;
}

/** Converts a pose array back to a spec (used to derive clips from library poses). */
export function specOf(p: Float32Array): PoseSpec {
  const s: PoseSpec = {};
  for (const b of BONES) {
    const i = BI[b] * 3;
    if (p[i] || p[i + 1] || p[i + 2]) s[b] = [p[i], p[i + 1], p[i + 2]];
  }
  if (p[ROOT + 1]) s.y = p[ROOT + 1];
  if (p[ROOT + 2]) s.z = p[ROOT + 2];
  if (p[ROOT + 3]) s.rx = p[ROOT + 3];
  if (p[ROOT + 4]) s.ry = p[ROOT + 4];
  if (p[ROOT + 5]) s.rz = p[ROOT + 5];
  return s;
}

// ------------------------------------------------------------------
// Animator
// ------------------------------------------------------------------
export interface LocoParams {
  speed: number; // horizontal speed m/s
  grounded: boolean;
  vy: number;
  airTime: number;
  glide: boolean;
  wall: 'none' | 'up';
  block: boolean;
  combat: boolean;
  sprint: boolean;
  meditate: boolean;
  turn: number; // yaw rate rad/s
  localVel: { x: number; z: number }; // velocity in character space (for cloth)
  heavy?: boolean; // heavier, slower gait (brutes)
  weapon: string;
}

export class Animator {
  readonly out = new Float32Array(POSE_LEN);
  private loco = new Float32Array(POSE_LEN);
  private locoTarget = new Float32Array(POSE_LEN);
  private tmp = new Float32Array(POSE_LEN);
  private clipPose = new Float32Array(POSE_LEN);
  private phase = 0;
  private time = Math.random() * 10;
  current: Clip | null = null;
  clipTime = 0;
  speedScale = 1;
  private fadeOutFrom: Float32Array | null = null;
  private fadeOutT = 0;
  private landT = 0;
  private wasGrounded = true;

  play(c: Clip, speed = 1) {
    if (this.current && !this.current.upper) {
      // snapshot so we can fade from it if the new clip ends early
    }
    this.current = c;
    this.clipTime = 0;
    this.speedScale = speed;
  }
  stop() {
    if (this.current) {
      this.fadeOutFrom = new Float32Array(this.out);
      this.fadeOutT = 0.12;
    }
    this.current = null;
  }
  get playing() {
    return this.current?.name ?? null;
  }
  get clipProgress() {
    return this.current ? this.clipTime / this.current.dur : 1;
  }

  update(dt: number, p: LocoParams) {
    this.time += dt;
    this.buildLocomotion(dt, p);
    // smooth locomotion transitions
    const k = 1 - Math.exp(-16 * dt);
    for (let i = 0; i < POSE_LEN; i++) this.loco[i] += (this.locoTarget[i] - this.loco[i]) * k;
    this.out.set(this.loco);

    if (this.current) {
      const c = this.current;
      this.clipTime += dt * this.speedScale;
      if (this.clipTime >= c.dur && !c.hold) {
        this.fadeOutFrom = null;
        this.current = null;
      } else {
        sampleClip(c, Math.min(this.clipTime, c.dur), this.clipPose);
        const fi = c.fadeIn ?? 0.06;
        const fo = c.fadeOut ?? 0.1;
        let w = 1;
        if (fi > 0) w = Math.min(w, this.clipTime / fi);
        if (!c.hold && fo > 0) w = Math.min(w, (c.dur - this.clipTime) / fo);
        w = clamp(w, 0, 1);
        if (c.upper) {
          for (const b of UPPER) {
            const i = BI[b] * 3;
            for (let j = 0; j < 3; j++) this.out[i + j] = lerp(this.out[i + j], this.clipPose[i + j], w);
          }
        } else {
          for (let i = 0; i < NB * 3; i++) {
            const bone = BONES[Math.floor(i / 3)];
            if (bone.startsWith('scarf') || bone.startsWith('coat') || bone.startsWith('hair')) continue;
            this.out[i] = lerp(this.out[i], this.clipPose[i], w);
          }
          for (let i = ROOT; i < POSE_LEN; i++) this.out[i] = lerp(this.out[i], this.clipPose[i], w);
        }
      }
    } else if (this.fadeOutFrom && this.fadeOutT > 0) {
      this.fadeOutT -= dt;
      lerpPose(this.tmp, this.out, this.fadeOutFrom, clamp(this.fadeOutT / 0.12, 0, 1));
      this.out.set(this.tmp);
    }
    this.secondary(dt, p);
  }

  private buildLocomotion(dt: number, p: LocoParams) {
    const T = this.locoTarget;
    const t = this.time;
    if (p.meditate) {
      T.set(P.meditate);
      T[ROOT + 1] += Math.sin(t * 1.5) * 0.01;
      T[BI.chest * 3] = Math.sin(t * 1.5) * 0.03;
      return;
    }
    if (!p.grounded && this.wasGrounded) this.landT = 0;
    if (p.grounded && !this.wasGrounded) this.landT = 0.2;
    this.wasGrounded = p.grounded;

    if (p.wall === 'up') {
      this.phase += dt * 16;
      this.runCycle(T, 1, true);
      T[ROOT + 3] = -1.2;
      T[ROOT + 2] = -0.35;
      T[ROOT + 1] = 0.1;
      return;
    }
    if (!p.grounded) {
      if (p.glide) {
        T.set(P.glide);
        T[BI.armL * 3 + 2] += Math.sin(t * 7) * 0.06;
        T[BI.armR * 3 + 2] -= Math.sin(t * 7 + 1) * 0.06;
        T[ROOT + 5] = clamp(-p.turn * 0.35, -0.7, 0.7);
        return;
      }
      const up = clamp(p.vy / 8, -1, 1);
      lerpPose(T, P.fall, P.jumpUp, (up + 1) / 2);
      return;
    }
    // grounded
    const sp = p.speed;
    if (sp < 0.3) {
      T.set(p.block ? P.block : p.combat ? P.stance : P.idle);
      const br = Math.sin(t * 2.2);
      T[ROOT + 1] += br * 0.008;
      T[BI.chest * 3] += br * 0.02;
      T[BI.armL * 3 + 2] += br * 0.015;
      T[BI.armR * 3 + 2] -= br * 0.015;
      T[BI.head * 3 + 1] += Math.sin(t * 0.4) * 0.08;
      if (p.heavy) T[ROOT + 1] -= 0.04;
    } else {
      const ninja = p.sprint || sp > 8.5;
      const freq = ninja ? 1.05 : sp > 4 ? 1.25 : 1.6;
      this.phase += dt * sp * freq * (p.heavy ? 0.75 : 1);
      this.runCycle(T, clamp(sp / 7, 0.25, 1), ninja);
      if (p.block) {
        for (const b of ['armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'chest'] as BoneName[]) {
          const i = BI[b] * 3;
          T[i] = P.block[i]; T[i + 1] = P.block[i + 1]; T[i + 2] = P.block[i + 2];
        }
      }
      // lean into turns
      T[ROOT + 5] = clamp(-p.turn * 0.06 * clamp(sp / 6, 0, 1.6), -0.4, 0.4);
    }
    if (this.landT > 0) {
      this.landT -= dt;
      const w = clamp(this.landT / 0.2, 0, 1) * (sp < 2 ? 1 : 0.35);
      lerpPose(this.tmp, T, P.land, w * 0.8);
      T.set(this.tmp);
    }
  }

  private runCycle(T: Float32Array, amt: number, ninja: boolean) {
    const ph = this.phase;
    const s = Math.sin(ph), c = Math.cos(ph);
    T.fill(0);
    const A = 0.55 + 0.45 * amt;
    // legs
    T[BI.thighL * 3] = -s * A * 0.95 - 0.12 * amt;
    T[BI.thighR * 3] = s * A * 0.95 - 0.12 * amt;
    T[BI.shinL * 3] = (Math.max(0, -c) * 1.5 + 0.15) * A;
    T[BI.shinR * 3] = (Math.max(0, c) * 1.5 + 0.15) * A;
    T[BI.footL * 3] = -0.2 * s * A;
    T[BI.footR * 3] = 0.2 * s * A;
    T[ROOT + 1] = -0.05 * amt + Math.abs(c) * 0.06 * A - 0.03;
    if (ninja) {
      // classic ninja run: torso forward, arms trailing straight back
      T[BI.spine * 3] = 0.3;
      T[BI.chest * 3] = 0.42;
      T[BI.head * 3] = -0.55;
      T[BI.armL * 3] = 1.25 + s * 0.06;
      T[BI.armL * 3 + 2] = 0.22;
      T[BI.armR * 3] = 1.25 - s * 0.06;
      T[BI.armR * 3 + 2] = -0.22;
      T[BI.foreL * 3] = -0.15;
      T[BI.foreR * 3] = -0.15;
      T[BI.handL * 3] = 0.5;
      T[BI.handR * 3] = 0.5;
      T[BI.chest * 3 + 1] = s * 0.12;
      T[ROOT + 1] -= 0.06;
    } else {
      T[BI.spine * 3] = 0.08 * amt;
      T[BI.chest * 3] = 0.1 * amt;
      T[BI.chest * 3 + 1] = s * 0.18 * amt;
      T[BI.armL * 3] = s * 0.9 * A;
      T[BI.armR * 3] = -s * 0.9 * A;
      T[BI.armL * 3 + 2] = 0.12;
      T[BI.armR * 3 + 2] = -0.12;
      T[BI.foreL * 3] = -0.5 - Math.max(0, -s) * 0.6 * A;
      T[BI.foreR * 3] = -0.5 - Math.max(0, s) * 0.6 * A;
      T[BI.head * 3 + 1] = -s * 0.08 * amt;
    }
  }

  /** Scarf, coat tails and long hair react to speed and gravity. */
  private secondary(dt: number, p: LocoParams) {
    const t = this.time;
    const O = this.out;
    const fwd = clamp(p.localVel.z / 9, -1, 1.4);
    const air = p.grounded ? 0 : clamp(-p.vy / 15, -0.6, 1);
    const flutter = 0.12 + Math.abs(fwd) * 0.25;
    // scarf chain streams backwards with speed, hangs down when still
    const base = lerp(-1.35, -0.12, clamp(Math.abs(fwd) + Math.max(0, air), 0, 1));
    for (let i = 0; i < 4; i++) {
      const bi = BI[('scarf' + i) as BoneName] * 3;
      const wave = Math.sin(t * (9 + fwd * 6) - i * 1.1) * flutter * (0.5 + i * 0.35);
      O[bi] = (i === 0 ? base : 0.08 * (1 - Math.abs(fwd))) + wave * 0.6 + (i === 0 ? air * 0.6 : 0);
      O[bi + 1] = Math.sin(t * 5.3 - i * 0.9) * flutter * 0.7 - p.turn * 0.04 * i;
      O[bi + 2] = Math.sin(t * 7.1 - i) * flutter * 0.4;
    }
    // coat tails: follow thighs partially, flutter backwards
    const thL = O[BI.thighL * 3], thR = O[BI.thighR * 3];
    const lift = clamp(Math.abs(fwd) * 0.9 + Math.max(0, air) * 0.8, 0, 1.25);
    O[BI.coatB * 3] = lift * 0.9 + Math.sin(t * 11) * 0.06 * Math.abs(fwd);
    O[BI.coatL * 3] = Math.min(thL, 0) * 0.85 + lift * 0.3 + Math.sin(t * 10 + 1) * 0.05 * Math.abs(fwd);
    O[BI.coatR * 3] = Math.min(thR, 0) * 0.85 + lift * 0.3 + Math.sin(t * 10 + 2) * 0.05 * Math.abs(fwd);
    O[BI.coatL * 3 + 2] = 0.08;
    O[BI.coatR * 3 + 2] = -0.08;
    // hair (ponytail / long hair)
    O[BI.hair0 * 3] = 0.15 + clamp(Math.abs(fwd) * 0.9 + Math.max(0, air) * 0.6, 0, 1.2) + Math.sin(t * 6) * 0.05;
    O[BI.hair0 * 3 + 2] = Math.sin(t * 3.1) * 0.08 + p.turn * 0.03;
    O[BI.hair1 * 3] = 0.15 + Math.sin(t * 8 - 1) * 0.12 * (0.3 + Math.abs(fwd));
    // keep the head looking forward while the body flips through clips
    void damp;
  }
}
