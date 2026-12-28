// Athlete animation: hand-keyed gait cycles (walk, jog, sprint, backpedal, shuffle) blended
// by speed and direction, football stances, blocking, carrying, catching, tackle dives,
// falls with get-ups, celebrations and sideline idles. Modes cross-fade into each other,
// and procedural layers add lean into acceleration and turns, breathing and head tracking.
//
// animPose(a, out) is called once per frame per player. `out` is the player's persistent
// pose object: it holds the animation state between frames and the result for the renderer.
import { NCH, CH, L0, R0, neutral, mirrorPose, LINEAR } from './rig.js';

const D = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);
const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

// ---------- pose authoring ----------
// pose({ shFlex: 20, kneeL: 30, py: 0.9 }): side-less names set both sides. Angles in degrees.
function pose(spec, base) {
  const o = base ? Float32Array.from(base) : neutral();
  for (const k in spec) {
    const v = spec[k];
    const set = (i) => { o[i] = LINEAR.has(i) ? v : v * D; };
    if (k in CH) set(CH[k]);
    else if ((k + 'L') in CH) { set(CH[k + 'L']); set(CH[k + 'R']); }
    else throw new Error('unknown channel ' + k);
  }
  return o;
}
// add a spec to an existing pose (angles in degrees), scaled by w
function addSpec(o, spec, w = 1) {
  for (const k in spec) {
    const v = spec[k] * w;
    const add = (i) => { o[i] += LINEAR.has(i) ? v : v * D; };
    if (k in CH) add(CH[k]); else { add(CH[k + 'L']); add(CH[k + 'R']); }
  }
  return o;
}
function blendInto(o, a, b, t) { for (let i = 0; i < NCH; i++) o[i] = a[i] + (b[i] - a[i]) * t; return o; }
// channel masks
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const ARM_L = range(L0, L0 + 8), ARM_R = range(R0, R0 + 8);
const ARMS = [...ARM_L, ...ARM_R];
function overlay(o, src, mask, w) { for (const i of mask) o[i] += (src[i] - o[i]) * w; }

// Crouch: hips back and down, knees bent, feet flat (c = 0 standing .. 1 deep).
function crouch(o, c) {
  o[CH.pitch] += 30 * D * c;
  o[CH.spFlex] += 5 * D * c;
  for (const b of [L0, R0]) { o[b + 9] += 72 * D * c; o[b + 12] += 82 * D * c; o[b + 13] += 32 * D * c; }
  o[CH.nkFlex] -= 12 * D * c; o[CH.hdFlex] -= 18 * D * c;
}

// ---------- periodic curves (Catmull-Rom through keys [phase, value]) ----------
function curve(keys) {
  const n = keys.length, P = keys.map((k) => k[0]), V = keys.map((k) => k[1]);
  let sum = 0; for (const v of V) sum += v;
  const f = (p) => {
    p -= Math.floor(p);
    let i = n - 1;
    for (let k = 0; k < n; k++) { if (P[k] > p) { i = k - 1; break; } }
    if (i < 0) i = n - 1;
    const j = (i + 1) % n;
    let span = P[j] - P[i]; if (span <= 0) span += 1;
    let t = p - P[i]; if (t < 0) t += 1;
    t /= span;
    const v0 = V[(i - 1 + n) % n], v1 = V[i], v2 = V[j], v3 = V[(j + 1) % n];
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * (2 * v1 + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 + (-v0 + 3 * v1 - 3 * v2 + v3) * t3);
  };
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 64; i++) { const v = f(i / 64); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  f.mid = (lo + hi) / 2; f.half = Math.max(1, (hi - lo) / 2); f.mean = sum / n;
  return f;
}

// Gaits: keys for the RIGHT leg over one stride (phase 0 = right foot strikes the ground);
// the left leg runs half a stride behind. Arms swing opposite the leg on the same side.
function gait(g) {
  g.hip = curve(g.hip); g.knee = curve(g.knee); g.ankle = curve(g.ankle);
  return g;
}
const WALK = gait({
  hip: [[0, 24], [0.15, 14], [0.35, 0], [0.5, -12], [0.62, -8], [0.75, 12], [0.88, 25]],
  knee: [[0, 4], [0.12, 16], [0.3, 8], [0.48, 6], [0.62, 38], [0.72, 60], [0.85, 30], [0.95, 6]],
  ankle: [[0, -2], [0.1, -6], [0.35, 8], [0.52, 10], [0.62, -14], [0.75, 2], [0.9, 0]],
  armAmp: 16, armBias: 2, elBase: 20, elAmp: 8, armAbd: 9, shRot: 8, hipAbd: 3, hipRot: 4,
  pitch: 4, lean: 2, chest: 0, head: -4, twistK: 0.14,
});
const JOG = gait({
  hip: [[0, 28], [0.12, 12], [0.28, -14], [0.42, -4], [0.58, 24], [0.75, 38], [0.9, 32]],
  knee: [[0, 20], [0.12, 38], [0.28, 20], [0.42, 72], [0.55, 96], [0.7, 62], [0.85, 26]],
  ankle: [[0, 2], [0.12, 18], [0.28, -28], [0.42, -18], [0.6, 0], [0.85, 6]],
  armAmp: 36, armBias: 6, elBase: 86, elAmp: 12, armAbd: 13, shRot: 14, hipAbd: 3, hipRot: 3,
  pitch: 7, lean: 4, chest: 1, head: -8, twistK: 0.12,
});
const SPRINT = gait({
  hip: [[0, 38], [0.1, 18], [0.22, -18], [0.32, -26], [0.45, 8], [0.6, 58], [0.72, 72], [0.85, 56], [0.95, 42]],
  knee: [[0, 26], [0.1, 44], [0.22, 22], [0.35, 82], [0.47, 122], [0.6, 120], [0.72, 82], [0.85, 36], [0.95, 25]],
  ankle: [[0, 4], [0.1, 18], [0.22, -38], [0.35, -28], [0.5, -8], [0.72, 6], [0.9, 10]],
  armAmp: 62, armBias: 10, elBase: 88, elAmp: 14, armAbd: 15, shRot: 18, hipAbd: 2, hipRot: 2,
  pitch: 10, lean: 7, chest: 2, head: -14, twistK: 0.1,
});

// Write one gait into o, weighted by w (angles accumulate). rev = time-reversed (backpedal).
function addGait(o, G, p, w, amp = 1, rev = false) {
  let hipR = 0, hipL = 0;
  for (let s = 0; s < 2; s++) {
    const b = s === 0 ? R0 : L0;
    let ps = p + (s === 0 ? 0 : 0.5);
    if (rev) ps = 1 - ps;
    const hip = G.hip.mid + (G.hip(ps) - G.hip.mid) * amp;
    const knee = G.knee.mid + (G.knee(ps) - G.knee.mid) * amp;
    const ank = G.ankle(ps) * amp;
    if (s === 0) hipR = hip; else hipL = hip;
    o[b + 9] += w * hip * D; o[b + 12] += w * knee * D; o[b + 13] += w * ank * D;
    o[b + 10] += w * G.hipAbd * D; o[b + 11] += w * G.hipRot * D;
    const sw = -(G.hip(ps) - G.hip.mid) / G.hip.half * amp; // -1..1, + = arm forward
    const arm = G.armBias + G.armAmp * sw;
    o[b + 2] += w * arm * D; o[b + 3] += w * G.armAbd * D; o[b + 4] += w * G.shRot * D;
    o[b + 5] += w * (G.elBase + G.elAmp * sw) * D;
    o[b + 1] += w * sw * 5 * D; // clavicle follows the arm swing
  }
  const tw = G.twistK * (hipR - hipL) * (rev ? -1 : 1);
  o[CH.twist] += w * tw * D; o[CH.spTwist] -= w * tw * 0.3 * D; o[CH.chTwist] -= w * tw * 1.3 * D;
  o[CH.pitch] += w * G.pitch * D; o[CH.spFlex] += w * G.lean * D; o[CH.chFlex] += w * G.chest * D;
  o[CH.hdFlex] += w * G.head * D;
  // bob of the head with the stride
  o[CH.nkFlex] += w * Math.sin((p * 2) * TAU) * 2 * D * amp;
}

// Lateral shuffle (defensive slide / pass set). dir = +1 moving to the player's left.
const SH_LEAD = curve([[0, 8], [0.35, 26], [0.7, 10]]);
const SH_TRAIL = curve([[0, 18], [0.35, 14], [0.55, 4], [0.8, 12]]);
const SH_LEADK = curve([[0, 0], [0.15, 18], [0.35, 4], [0.7, 0]]);
const SH_TRAILK = curve([[0.3, 0], [0.6, 18], [0.85, 0]]);
function addShuffle(o, p, w, dir) {
  const lead = dir > 0 ? L0 : R0, trail = dir > 0 ? R0 : L0;
  o[lead + 10] += w * SH_LEAD(p) * D; o[trail + 10] += w * SH_TRAIL(p) * D;
  o[lead + 12] += w * SH_LEADK(p) * D; o[trail + 12] += w * SH_TRAILK(p) * D;
  o[lead + 9] += w * SH_LEADK(p) * 0.5 * D; o[trail + 9] += w * SH_TRAILK(p) * 0.5 * D;
  o[CH.roll] += w * dir * 3 * D;
  for (const b of [L0, R0]) { o[b + 2] += w * 30 * D; o[b + 3] += w * 16 * D; o[b + 5] += w * 80 * D; o[b + 4] += w * 10 * D; }
  crouch(o, 0.62 * w);
}

// ---------- static poses ----------
const READY = (() => { const o = pose({ hipAbd: 9, hipRot: 8, shFlex: 22, shAbd: 15, shRot: 12, elFlex: 72, wrFlex: 8, center: 1 }); crouch(o, 0.5); return o; })();
const IDLE = pose({ hipAbd: 6, hipRot: 7, shAbd: 9, shRot: 8, elFlex: 16, wrFlex: 5, kneeL: 4, kneeR: 4, center: 1 });
// a referee's touchdown signal: both arms straight up
const ARMS_UP = pose({ shFlex: 172, shAbd: 8, shRot: 10, elFlex: 4, wrFlex: 0 });
// a referee's flag / penalty signal: one arm up, the other at the side
const ARM_UP_R = pose({ shFlexR: 165, shAbdR: 10, elFlexR: 6, shAbdL: 8 });
const HANDS_HIPS = pose({ shAbd: 44, shFlex: -9, shRot: 74, elFlex: 88, elPro: 40, wrFlex: -8, wrDev: 10 });
const ARMS_CROSSED = pose({ shFlexL: 19, shAbdL: 1, shRotL: 66, elFlexL: 91, shFlexR: 24, shAbdR: 2, shRotR: 62, elFlexR: 88, clProt: 6 });
const CLAP_OPEN = pose({ shFlex: 52, shAbd: 26, shRot: 30, elFlex: 70, elPro: 60 });
const CLAP_SHUT = pose({ shFlex: 54, shAbd: 10, shRot: 48, elFlex: 72, elPro: 60 });
// carrying the ball high and tight in the left arm
const CARRY = pose({ shFlexL: -5, shAbdL: 5, shRotL: 22, elFlexL: 108, elProL: -10, wrFlexL: 22, clProtL: 6 });
// pass protection / drive block / rush: hands up and out, ready to punch
const BLOCK = pose({ shFlex: 52, shAbd: 24, shRot: 20, elFlex: 92, wrFlex: -42, clProt: 10 });
const REACH = pose({ shFlex: 84, shAbd: 30, shRot: 4, elFlex: 26, wrFlex: -12, clProt: 8 });
const CATCH = pose({ shFlex: 158, shAbd: 16, shRot: -6, elFlex: 22, wrFlex: -20, clElev: 14, chFlex: -8 });
// catching at chest height (thumbs together, hands out in front) and low (a basket at the belt)
const CATCH_CHEST = pose({ shFlex: 92, shAbd: 14, shRot: -10, elFlex: 58, wrFlex: -34, clProt: 12 });
const CATCH_LOW = pose({ shFlex: 30, shAbd: 18, shRot: -30, elFlex: 40, elPro: 70, wrFlex: -20, clProt: 10 });
// locked in a block: hands inside on the other man's chest, elbows tight, arms locked out
const LOCK = pose({ shFlex: 76, shAbd: 12, shRot: 10, elFlex: 34, wrFlex: -62, clProt: 16 });
// ball carrier's free (right) arm: a stiff arm, tucked for a spin, forearm up to lower the boom
const STIFF = pose({ shFlexR: 96, shAbdR: 8, elFlexR: 6, wrFlexR: -64, clProtR: 14 });
const TUCK = pose({ shFlexR: 30, shAbdR: 20, shRotR: 50, elFlexR: 120 });
const FOREARM = pose({ shFlexR: 70, shAbdR: 30, shRotR: 40, elFlexR: 100, clProtR: 12 });

// Quarterback throw, right-handed: k = 0..1 through the motion. Ball at the chest, arm cocked
// back with the off hand pointing at the target, release over the top, follow through across.
// THROW_RELEASE is where the ball leaves the hand.
export const THROW_RELEASE = 0.6;
const THROW_KEYS = [
  [0.0, pose({ shFlex: 26, shAbd: 12, shRot: 44, elFlex: 104, wrFlex: 10, spFlex: 8 })],
  // cocked: elbow up level with the shoulder, ball behind the ear, off hand aimed at the target
  [0.42, pose({ shFlexR: 0, shAbdR: 88, shRotR: -88, elFlexR: 100, wrFlexR: -30, clElevR: 10,
    shFlexL: 80, shAbdL: 15, shRotL: 0, elFlexL: 25, chTwist: -30, spTwist: -12, spSide: -6, spFlex: 2, nkTurn: 22, hdTurn: 16 })],
  // release: over the top, hand high and out in front
  [THROW_RELEASE, pose({ shFlexR: 125, shAbdR: 40, shRotR: 10, elFlexR: 22, wrFlexR: 15, clElevR: 8,
    shFlexL: 20, shAbdL: 15, shRotL: 45, elFlexL: 100, chTwist: 18, spTwist: 8, spSide: 4, spFlex: 14 })],
  // follow through across the body
  [1.0, pose({ shFlexR: 60, shAbdR: 10, shRotR: 70, elFlexR: 40, wrFlexR: 20,
    shFlexL: 10, shAbdL: 12, shRotL: 30, elFlexL: 70, chTwist: 26, spTwist: 10, spFlex: 24, nkTurn: -14 })],
];
const TORSO = [CH.spFlex, CH.spSide, CH.spTwist, CH.chFlex, CH.chSide, CH.chTwist, CH.nkTurn, CH.hdTurn];
function throwPose(o, k, tmp) {
  let i = 0;
  while (i < THROW_KEYS.length - 2 && k > THROW_KEYS[i + 1][0]) i++;
  const [k0, a] = THROW_KEYS[i], [k1, b] = THROW_KEYS[i + 1];
  blendInto(tmp, a, b, smooth(clamp((k - k0) / (k1 - k0), 0, 1)));
  overlay(o, tmp, ARMS, 1);
  for (const c of TORSO) o[c] += tmp[c];
  // step into it: weight goes to the front (left) foot through the release
  const step = Math.sin(clamp(k / 0.75, 0, 1) * Math.PI * 0.5);
  o[CH.hipFlexL] += 18 * D * step; o[CH.kneeL] += 10 * D * step; o[CH.pz] += 0.06 * step;
}

// Stances (center = 1 keeps the feet on the athlete's spot).
const STANCE = {
  // receiver: staggered two-point stance, inside foot up
  WR: (() => { const o = pose({ hipFlexL: 30, kneeL: 24, ankleL: 8, hipFlexR: -8, kneeR: 26, ankleR: 16, hipAbd: 5, shFlexL: -16, elFlexL: 82, shFlexR: 34, elFlexR: 84, shAbd: 12, spFlex: 22, chFlex: 8, center: 1 }); crouch(o, 0.45); return o; })(),
  // corner: balanced, slightly staggered, weight on the balls of the feet
  CB: (() => { const o = pose({ hipFlexL: 12, hipFlexR: -4, hipAbd: 8, shFlex: 18, shAbd: 16, elFlex: 84, spFlex: 14, center: 1 }); crouch(o, 0.7); return o; })(),
  // linebacker / safety: square, hands up at the thighs, eyes on the backfield
  LB: (() => { const o = pose({ hipAbd: 12, hipRot: 8, shFlex: 22, shAbd: 10, shRot: 10, elFlex: 80, wrFlex: -10, spFlex: 12, chFlex: 4, center: 1 }); crouch(o, 0.85); return o; })(),
  // running back: hands on thighs
  RB: (() => { const o = pose({ hipAbd: 9, pitch: 18, shFlex: 55, shAbd: 2, shRot: 18, elFlex: 8, wrFlex: -20, spFlex: 26, chFlex: 8, nkFlex: -22, hdFlex: -16, hipFlex: 18, center: 1 }); crouch(o, 0.55); return o; })(),
};
// Linemen: three-point stance (right hand down) and a four-point for some defensive linemen.
// (solved so the down hand rests on the turf and both feet are flat)
const THREE_PT = pose({
  pitch: 78, spFlex: 10, chFlex: 6, nkFlex: -36, hdFlex: -42,
  hipFlexL: 132, kneeL: 88, ankleL: 33, hipFlexR: 112, kneeR: 87, ankleR: 50,
  hipAbd: 13, hipRot: 6,
  shFlexR: 105, shAbdR: 1, elFlexR: 2, wrFlexR: -60,
  shFlexL: 10, shAbdL: 14, shRotL: 20, elFlexL: 95, wrFlexL: 10,
  center: 1,
});
const FOUR_PT = pose({
  pitch: 84, spFlex: 10, chFlex: 6, nkFlex: -36, hdFlex: -44,
  hipFlexL: 126, kneeL: 81, ankleL: 38, hipFlexR: 116, kneeR: 80, ankleR: 47,
  hipAbd: 14, hipRot: 6,
  shFlex: 110, shAbd: 3, elFlex: 4, wrFlex: -60, center: 1,
});

// Tackle dive: body flat out, arms reaching to wrap. Interpolated by progress 0..1.
const DIVE0 = pose({ pitch: 40, spFlex: 10, shFlex: 120, shAbd: 26, elFlex: 40, hipFlexL: 40, kneeL: 60, hipFlexR: -10, kneeR: 30, nkFlex: -30, hdFlex: -20 });
const DIVE1 = pose({ pitch: 82, spFlex: 4, shFlex: 168, shAbd: 22, elFlex: 34, hipFlex: -6, kneeL: 22, kneeR: 12, ankle: -34, nkFlex: -40, hdFlex: -26, py: 0.5, ground: 0 });

// Falling forward to lying face down, and the get-up.
const FALL_F = [
  pose({}),
  pose({ pitch: 34, spFlex: 12, shFlex: 70, shAbd: 24, elFlex: 30, hipFlexL: 20, kneeL: 50, kneeR: 40, py: 0.82, pz: 0.12, ground: 0 }),
  pose({ pitch: 70, spFlex: 6, shFlex: 110, shAbd: 30, elFlex: 40, hipFlex: 10, kneeL: 40, kneeR: 25, nkFlex: -30, py: 0.45, pz: 0.32, ground: 0 }),
  pose({ pitch: 90, roll: 6, nkFlex: -20, hdTurn: 55, hdTilt: -10, shFlexL: 150, shAbdL: 40, elFlexL: 70, shFlexR: -8, shAbdR: 30, elFlexR: 20, hipFlex: -4, hipAbd: 8, kneeL: 32, kneeR: 6, ankle: -40, py: 0.18, pz: 0.5, ground: 0 }),
];
// Falling backward onto the back.
const FALL_B = [
  pose({}),
  pose({ pitch: -24, spFlex: -6, shFlex: 50, shAbd: 40, elFlex: 40, hipFlex: 30, kneeL: 40, kneeR: 30, py: 0.78, pz: -0.12, ground: 0, hdFlex: 20 }),
  pose({ pitch: -62, shFlex: 40, shAbd: 55, elFlex: 50, hipFlexL: 60, kneeL: 70, hipFlexR: 40, kneeR: 40, py: 0.35, pz: -0.3, ground: 0, hdFlex: 30 }),
  pose({ pitch: -88, nkFlex: 20, hdFlex: 10, shFlex: -4, shAbd: 64, elFlex: 50, shRot: -20, hipFlexL: 44, kneeL: 84, hipFlexR: 4, kneeR: 8, hipAbd: 10, ankle: -20, py: 0.16, pz: -0.5, ground: 0 }),
];
// Get up from face down: push up, knee up, stand (f runs 1 -> 0).
const RISE_F = [
  FALL_F[3],
  pose({ pitch: 72, spFlex: 8, nkFlex: -30, shFlex: 92, shAbd: 10, elFlex: 4, hipFlex: 104, kneeL: 118, kneeR: 118, ankle: -30, py: 0.5, pz: 0.12, ground: 0 }),
  pose({ pitch: 30, spFlex: 16, shFlexR: 50, elFlexR: 40, shFlexL: 30, elFlexL: 60, hipFlexL: 96, kneeL: 96, ankleL: 16, hipFlexR: 10, kneeR: 104, ankleR: -40, py: 0.62, ground: 0 }),
  pose({ pitch: 10, spFlex: 6, hipFlexL: 30, kneeL: 30, hipFlexR: 8, kneeR: 20, shAbd: 14, elFlex: 30, center: 0.4 }),
  READY,
];
const RISE_B = [
  FALL_B[3],
  pose({ pitch: -10, spFlex: 20, chFlex: 8, shFlex: -30, shAbd: 20, elFlex: 10, hipFlex: 86, kneeL: 110, kneeR: 70, py: 0.2, pz: -0.25, ground: 0 }),
  pose({ pitch: 30, spFlex: 16, shFlexR: 50, elFlexR: 40, shFlexL: 30, elFlexL: 60, hipFlexL: 96, kneeL: 96, ankleL: 16, hipFlexR: 10, kneeR: 104, ankleR: -40, py: 0.62, ground: 0 }),
  pose({ pitch: 10, spFlex: 6, hipFlexL: 30, kneeL: 30, hipFlexR: 8, kneeR: 20, shAbd: 14, elFlex: 30, center: 0.4 }),
  READY,
];

// Kick: plant the left foot, swing through with the right (t in seconds from the kick).
const KICK = [
  [0, pose({ hipFlexR: -30, kneeR: 70, hipFlexL: 16, kneeL: 22, shAbdL: 40, shAbdR: 20, shFlexR: 30, spFlex: 6, center: 0.5 })],
  [0.18, pose({ hipFlexR: -44, kneeR: 96, hipFlexL: 22, kneeL: 30, shAbdL: 70, shFlexL: 20, shAbdR: 30, shFlexR: -20, spFlex: -4, chTwist: -10, center: 0.5 })],
  [0.34, pose({ hipFlexR: 40, kneeR: 40, hipFlexL: 18, kneeL: 24, ankleR: -40, shAbdL: 80, shFlexL: 30, shAbdR: 40, shFlexR: -30, spFlex: 2, center: 0.5 })],
  [0.5, pose({ hipFlexR: 96, kneeR: 6, ankleR: -40, hipFlexL: 6, kneeL: 14, shAbdL: 70, shFlexL: 60, shAbdR: 50, shFlexR: -40, spFlex: -10, chFlex: -6, center: 0.3 })],
  [0.9, pose({ hipFlexR: 40, kneeR: 30, hipFlexL: 6, kneeL: 12, shAbd: 30, elFlex: 30, center: 0.6 })],
  [1.4, IDLE],
];

// Celebrations: chosen per player.
const CEL = [
  // jump with both fists pumping
  (o, t) => {
    const ph = (t * 1.3) % 1, up = Math.max(0, Math.sin(ph * TAU));
    o.set(pose({ shFlex: 150 + 20 * Math.sin(t * 9), shAbd: 34, elFlex: 40 + 30 * Math.sin(t * 9), hipFlex: 20 * up, knee: 40 * up + 10, ankle: -20 * up, spFlex: -6, hdFlex: -18 }));
    return up * 0.42;
  },
  // arms raised wide, waving to the crowd
  (o, t) => { o.set(pose({ shFlex: 140 + 10 * Math.sin(t * 3), shAbd: 52 + 10 * Math.sin(t * 6), elFlex: 18, chFlex: -10, hdFlex: -22, hipAbd: 8, center: 1 })); return 0; },
  // flex: double biceps
  (o, t) => {
    o.set(pose({ shAbd: 86, shFlex: 4, shRot: -88, elFlex: 112 + 8 * Math.sin(t * 5), chFlex: -6, hipAbd: 10, knee: 10, center: 1 }));
    crouch(o, 0.25 + 0.08 * Math.sin(t * 5)); return 0;
  },
  // point to the sky and hop
  (o, t) => {
    const up = Math.max(0, Math.sin(t * 5.5));
    o.set(pose({ shFlexR: 170, shAbdR: 8, elFlexR: 4, shAbdL: 30, shFlexL: 20, elFlexL: 60, hdFlex: -30, hipFlex: 14 * up, knee: 30 * up + 6, center: 1 }));
    return up * 0.18;
  },
];

// ---------- the animator ----------
function fadeTime(from, to) {
  if (to === 'throw') return 0.1;
  if (from === 'throw') return 0.25;
  if (to === 'fallen' || from === 'fallen' || to === 'dive') return 0.1;
  if (from === 'threepoint' || from === 'stance') return 0.12;
  if (to === 'celebrate' || from === 'celebrate') return 0.3;
  if ((from === 'idle' && to === 'handsOnHips') || (to === 'idle' && from === 'handsOnHips')) return 0.6;
  return 0.18;
}

// Pass-rush moves. k = 0..1 through the move; dir picks the side it goes to.
function rushMove(T, type, k, dir) {
  const s = Math.sin(k * Math.PI);
  const mv = dir > 0 ? L0 : R0, off = dir > 0 ? R0 : L0; // the arm that does the work, and the other one
  const set = (b, shF, shA, elF, w) => { T[b + 2] += (shF * D - T[b + 2]) * w; T[b + 3] += (shA * D - T[b + 3]) * w; T[b + 5] += (elF * D - T[b + 5]) * w; };
  if (type === 'swim') {
    set(off, 55, 20, 35, 1);                       // club the blocker's arm down
    set(mv, 40 + 125 * s, 25 + 20 * s, 95 - 35 * s, 1); // and swim over the top
    T[CH.chTwist] += -dir * 24 * D * s; T[CH.spFlex] += 18 * D;
  } else if (type === 'rip') {
    set(off, 60, 25, 40, 1);
    set(mv, -35 + 185 * smooth(k), 15, 100, 1);   // uppercut under the blocker's arm
    T[CH.chTwist] += -dir * 20 * D * s; T[CH.spFlex] += (22 + 12 * s) * D;
  } else if (type === 'spin') {
    set(L0, 45, 55, 115, 1); set(R0, 45, 55, 115, 1); // arms tucked through the spin
    T[CH.spFlex] += 14 * D;
  } else { // bull rush: long arms into the chest, low and driving
    const p = 0.5 + 0.5 * Math.sin(k * Math.PI * 3);
    set(L0, 78, 14, 20 + 30 * p, 1); set(R0, 78, 14, 20 + 30 * (1 - p), 1);
    T[CH.spFlex] += 30 * D;
  }
}

// Ball carrier moves. k = 0..1 through the move; dir > 0 = toward the runner's left.
function carryMove(T, type, k, dir) {
  const s = Math.sin(k * Math.PI);
  if (type === 'juke') {
    // plant the outside foot, drop the hips and lean hard into the cut
    T[CH.spSide] += dir * 18 * D * s; T[CH.chTwist] -= dir * 10 * D * s; T[CH.roll] += dir * 7 * D * s;
    crouch(T, 0.4 * s);
  } else if (type === 'spin') {
    overlay(T, TUCK, ARM_R, s); T[CH.spFlex] += 12 * D * s; crouch(T, 0.25 * s);
  } else if (type === 'stiff') {
    const e = Math.min(1, k * 3.5) * (k > 0.8 ? (1 - k) / 0.2 : 1);
    overlay(T, STIFF, ARM_R, e); T[CH.chTwist] += 16 * D * e; T[CH.spSide] -= 6 * D * e;
  } else { // lower the shoulder
    overlay(T, FOREARM, ARM_R, s);
    T[CH.spFlex] += 28 * D * s; T[CH.chFlex] += 10 * D * s; T[CH.chTwist] += 16 * D * s; T[CH.nkFlex] -= 12 * D * s;
    crouch(T, 0.4 * s);
  }
}

function newState() {
  return {
    // numbers start as numbers (yaw with a flag, not null) so the engine updates them in place
    t: 0.5, mode: '', blend: 1, dur: 0.2, ph: Math.random(), vf: 1.5, vl: 0.5, sp: 0.5, acc: 0.5, yaw: 0.5, hasYaw: false,
    leanF: 0, leanS: 0, lkY: 0, lkP: 0, fromDive: false, swim: 0, seed: Math.random() * 100,
    tgt: neutral(), cur: neutral(), from: neutral(), tmp: neutral(), tmp2: neutral(),
  };
}

// smooth pseudo-random in [-1, 1]
function noise(t, seed) { return Math.sin(t * 1.13 + seed) * 0.6 + Math.sin(t * 2.31 + seed * 1.7) * 0.3 + Math.sin(t * 0.53 + seed * 2.3) * 0.4; }

// blend into o from an array of poses by f in 0..1, with eased segments
function seqInto(o, keys, f) {
  const n = keys.length - 1, x = clamp(f, 0, 1) * n, i = Math.min(n - 1, Math.floor(x));
  blendInto(o, keys[i], keys[i + 1], smooth(x - i));
}

// a: { x, y, z, yaw, speed, vx, vz, mode, t, dt?, fall, fallDir, down, dive, scale, width, role, id,
//      look: {x, y, z}?, hideHead, hideArms }
export function animPose(a, out = {}) {
  const st = out.st || (out.st = newState());
  const t = a.t || 0;
  let dt = a.dt !== undefined ? a.dt : t - st.t;
  st.t = t;
  if (!(dt > 0)) dt = 0; else if (dt > 0.1) dt = 0.1;
  const sp = a.speed || 0, yaw = a.yaw || 0;
  const id = a.id || 0, seed = st.seed;
  let mode = a.mode || 'idle';

  // local direction of travel (smoothed)
  let vf = 1, vl = 0;
  if (a.vx !== undefined && sp > 0.25) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    vf = (a.vx * s + a.vz * c) / sp; vl = (a.vx * c - a.vz * s) / sp;
  }
  const kv = 1 - Math.exp(-dt * 8);
  st.vf += (vf - st.vf) * kv; st.vl += (vl - st.vl) * kv;
  const bw = clamp(-st.vf, 0, 1) ** 2, lw = Math.min(1, st.vl * st.vl) * (sp < 6 ? 1 : 0.4), fw = Math.max(0, 1 - bw - lw);
  // stride phase advances with distance travelled
  const cyc = fw * (1.15 + 0.36 * sp) + bw * (0.9 + 0.22 * sp) + lw * (1.0 + 0.1 * sp) + 1e-3;
  st.ph = (st.ph + sp * dt / cyc) % 1;

  // mode change -> cross-fade from the current pose
  if (mode !== st.mode) {
    if (mode === 'fallen') st.fromDive = st.mode === 'dive';
    st.from.set(st.cur); st.blend = st.mode ? 0 : 1; st.dur = fadeTime(st.mode, mode); st.mode = mode;
  }

  const T = st.tgt;
  let lift = 0, lookW = 1, moving = false;
  switch (mode) {
    case 'run': case 'carry': case 'reach': case 'catch': case 'block': case 'rushmove': {
      moving = true;
      locomotion(T, st, sp, fw, bw, lw, mode === 'block' ? 0.75 : mode === 'rushmove' ? 0.5 : 0);
      if (mode === 'carry') { overlay(T, CARRY, ARM_L, 1); if (a.move) carryMove(T, a.move, a.moveK || 0, a.moveDir || 1); }
      else if (mode === 'reach') { overlay(T, REACH, ARMS, 0.9); T[CH.spFlex] += 8 * D; }
      else if (mode === 'catch') {
        // hands go where the ball is going to be
        const sc = a.scale || 1, h = (a.catchH || 1.9 * sc) / sc;
        let k;
        if (h >= 1.45) { k = clamp((h - 1.45) / 0.6, 0, 1); blendInto(st.tmp, CATCH_CHEST, CATCH, k); }
        else { k = clamp((h - 0.6) / 0.85, 0, 1); blendInto(st.tmp, CATCH_LOW, CATCH_CHEST, k); }
        overlay(T, st.tmp, ARMS, 1);
        if (h >= 1.45) { T[CH.chFlex] += CATCH[CH.chFlex] * k; T[CH.clElevL] += 14 * D * k; T[CH.clElevR] += 14 * D * k; }
        if (h < 0.95) crouch(T, clamp((0.95 - h) / 0.5, 0, 1) * 0.55); // get down and dig it out
        if (a.toeTap > 0) addSpec(T, { hipFlexL: 18, kneeL: 24, ankleL: -44, hipFlexR: -14, kneeR: 36, ankleR: -50, spFlex: 6 }, Math.min(1, a.toeTap * 4));
      }
      else if (mode === 'block') {
        overlay(T, a.lock ? LOCK : BLOCK, ARMS, 1);
        // hand fighting: alternate punches, and the occasional swim move by rushers. Locked up,
        // it's short jolts and a forward lean into each other.
        const f1 = Math.sin(t * 7.3 + seed), f2 = Math.sin(t * 6.1 + seed * 1.3), hf = a.lock ? 0.45 : 1;
        T[CH.shFlexL] += f1 * 9 * D * hf; T[CH.elFlexL] -= f1 * 14 * D * hf;
        T[CH.shFlexR] += f2 * 9 * D * hf; T[CH.elFlexR] -= f2 * 14 * D * hf;
        T[CH.spFlex] += (a.side === 1 ? 14 : 6) * D;
        if (a.lock) { T[CH.spFlex] += 10 * D; T[CH.pitch] += 6 * D; }
        if (a.side === 1) {
          st.swim -= dt;
          if (st.swim < -1.6 - (seed % 1)) st.swim = 0.45;
          if (st.swim > 0) { const k = Math.sin((1 - st.swim / 0.45) * Math.PI), b = (id & 1) ? L0 : R0; T[b + 2] += 85 * D * k; T[b + 5] -= 30 * D * k; T[CH.chTwist] += ((id & 1) ? -1 : 1) * 14 * D * k; }
        }
      }
      else if (mode === 'rushmove') rushMove(T, a.move, a.moveK || 0, a.moveDir || 1);
      lookW = a.lookBall ? 1 : mode === 'block' ? 0.4 : mode === 'rushmove' ? 0.2 : 0.8;
      break;
    }
    case 'throw': {
      moving = true;
      locomotion(T, st, sp, fw, bw, lw, 0);
      T[CH.pitch] *= 0.35; T[CH.spFlex] *= 0.5; // stand tall to throw
      throwPose(T, clamp(a.throwK || 0, 0, 1), st.tmp2 || (st.tmp2 = new Float32Array(NCH)));
      lookW = 0.6;
      break;
    }
    case 'stance': {
      const k = a.role === 'WR' || a.role === 'TE' ? 'WR' : a.role === 'CB' ? 'CB' : a.role === 'RB' ? 'RB' : a.role === 'K' ? null : 'LB';
      T.set(k ? STANCE[k] : IDLE);
      // receivers put the inside foot up (the side the ball is on)
      if (k === 'WR' && a.look) {
        const lx = (a.look.x - a.x) * Math.cos(yaw) - (a.look.z - a.z) * Math.sin(yaw);
        if (lx < 0) mirrorPose(STANCE.WR, T);
      }
      breathe(T, t, seed, 0.6);
      lookW = 1;
      break;
    }
    case 'threepoint': {
      T.set(a.role === 'DL' && (id % 3 === 0) ? FOUR_PT : THREE_PT);
      if (a.role === 'DL' && (id & 1)) { mirrorPose(T, st.tmp2); T.set(st.tmp2); }
      breathe(T, t, seed, 0.5);
      lookW = 0.25;
      break;
    }
    case 'idle': case 'handsOnHips': case 'coach': case 'clap': case 'signalTD': case 'signalFlag': {
      idle(T, t, seed);
      if (mode === 'handsOnHips') overlay(T, HANDS_HIPS, ARMS, 1);
      else if (mode === 'signalTD') overlay(T, ARMS_UP, ARMS, 1);
      else if (mode === 'signalFlag') overlay(T, ARM_UP_R, ARMS, 1);
      else if (mode === 'coach') overlay(T, ARMS_CROSSED, ARMS, 1);
      else if (mode === 'clap') { const k = 0.5 + 0.5 * Math.sin(t * 13); blendInto(st.tmp, CLAP_OPEN, CLAP_SHUT, k); overlay(T, st.tmp, ARMS, 1); }
      lookW = 0.7;
      break;
    }
    case 'celebrate': {
      lift = CEL[(id >>> 0) % CEL.length](T, t + seed);
      lookW = 0;
      break;
    }
    case 'kick': {
      let i = 0; while (i < KICK.length - 2 && KICK[i + 1][0] < t) i++;
      const t0 = KICK[i][0], t1 = KICK[i + 1][0];
      blendInto(T, KICK[i][1], KICK[i + 1][1], smooth(clamp((t - t0) / (t1 - t0), 0, 1)));
      lookW = 0.3;
      break;
    }
    case 'dive': {
      blendInto(T, DIVE0, DIVE1, smooth(clamp(1 - (a.dive || 0) / 0.5, 0, 1)));
      lookW = 0;
      break;
    }
    case 'fallen': {
      const f = clamp(a.fall || 0, 0, 1), fwd = (a.fallDir || 1) > 0;
      if (a.down) {
        if (st.fromDive && fwd) blendInto(T, DIVE1, FALL_F[3], smooth(f));
        else seqInto(T, fwd ? FALL_F : FALL_B, Math.sqrt(f));
        st.lastFwd = fwd;
      } else {
        seqInto(T, st.lastFwd === false ? RISE_B : RISE_F, 1 - f);
      }
      lookW = 0;
      break;
    }
    default: idle(T, t, seed);
  }

  // cross-fade
  const C = st.cur;
  if (st.blend < 1) {
    st.blend = Math.min(1, st.blend + (st.dur > 0 ? dt / st.dur : 1));
    blendInto(C, st.from, T, smooth(st.blend));
  } else C.set(T);

  // procedural layers on top: lean into acceleration and turns, head tracking
  const acc = dt > 0 ? (sp - st.sp) / dt : 0;
  st.sp = sp;
  st.acc += (clamp(acc, -20, 20) - st.acc) * (1 - Math.exp(-dt * 5));
  const yr = !st.hasYaw || dt <= 0 ? 0 : wrap(yaw - st.yaw) / dt;
  st.yaw = yaw; st.hasYaw = true;
  const kl = 1 - Math.exp(-dt * 6);
  const lf = moving ? clamp(st.acc * 0.03, -0.1, 0.28) * Math.min(1, sp / 2 + 0.3) : 0;
  const ls = moving ? clamp(yr * sp * 0.045, -0.32, 0.32) : 0;
  st.leanF += (lf - st.leanF) * kl; st.leanS += (ls - st.leanS) * kl;

  if (a.look && lookW > 0) {
    const dx = a.look.x - a.x, dz = a.look.z - a.z, h = Math.hypot(dx, dz);
    let ly = h > 0.3 ? wrap(Math.atan2(dx, dz) - yaw - C[CH.twist]) : 0;
    let w = lookW;
    // can't look straight behind (unless tracking the ball over the shoulder, turning the chest too)
    const far = a.lookBall ? 2.55 : 1.9;
    if (Math.abs(ly) > far) w *= clamp((far + 0.7 - Math.abs(ly)) / 0.7, 0, 1);
    ly = clamp(ly, a.lookBall ? -2.2 : -1.35, a.lookBall ? 2.2 : 1.35) * w;
    const lp = clamp(Math.atan2((a.look.y || 0) - (a.y || 0) - 1.65 * (a.scale || 1), Math.max(0.5, h)), -0.7, 0.9) * w;
    st.lkY += (ly - st.lkY) * (1 - Math.exp(-dt * 7)); st.lkP += (lp - st.lkP) * (1 - Math.exp(-dt * 7));
  } else { st.lkY *= Math.exp(-dt * 5); st.lkP *= Math.exp(-dt * 5); }
  const tw = a.lookBall ? 0.3 : 0.2;
  C[CH.chTwist] += st.lkY * tw; C[CH.nkTurn] += st.lkY * 0.35; C[CH.hdTurn] += st.lkY * 0.45;
  if (a.lookBall) C[CH.spTwist] += st.lkY * 0.1;
  C[CH.nkFlex] -= st.lkP * 0.35; C[CH.hdFlex] -= st.lkP * 0.55;

  out.ch = C;
  out.x = a.x; out.y = (a.y || 0) + lift; out.z = a.z; out.yaw = yaw;
  out.scale = a.scale || 1; out.width = a.width || 1;
  out.leanF = st.leanF; out.leanS = st.leanS;
  out.hideHead = !!a.hideHead; out.hideArms = !!a.hideArms;
  out.shadow = mode === 'fallen' ? 1.3 : 1;
  return out;
}

function breathe(o, t, seed, k) {
  const b = Math.sin(t * 1.9 + seed);
  o[CH.chFlex] -= b * 1.2 * D * k; o[CH.clElevL] += b * 2 * D * k; o[CH.clElevR] += b * 2 * D * k;
}

function idle(o, t, seed) {
  o.set(IDLE);
  // weight shifts slowly from one leg to the other
  const w = clamp(noise(t * 0.22, seed) * 1.4, -1, 1);
  const relax = w > 0 ? L0 : R0, aw = Math.abs(w);
  o[CH.px] = -w * 0.035; o[CH.roll] = w * 4 * D;
  o[relax + 12] += 14 * D * aw; o[relax + 9] += 6 * D * aw; o[relax + 13] -= 6 * D * aw;
  o[CH.spSide] -= w * 2.5 * D;
  // look around a little
  o[CH.nkTurn] = noise(t * 0.4, seed + 3) * 0.3; o[CH.hdTurn] = noise(t * 0.5, seed + 7) * 0.25;
  o[CH.hdFlex] = noise(t * 0.3, seed + 11) * 0.08;
  // arms sway
  o[CH.shFlexL] += noise(t * 0.7, seed + 2) * 4 * D; o[CH.shFlexR] += noise(t * 0.7, seed + 5) * 4 * D;
  breathe(o, t, seed, 1);
}

function locomotion(o, st, sp, fw, bw, lw, crouchK) {
  const p = st.ph;
  // standing still: athletic ready position
  const still = 1 - smooth(clamp((sp - 0.15) / 0.9, 0, 1));
  const tmp = st.tmp;
  tmp.set(READY);
  o.fill(0); o[CH.py] = READY[CH.py]; o[CH.ground] = 1;
  // forward gaits blended by speed
  if (fw > 0.001) {
    const ww = 1 - smooth(clamp((sp - 1.6) / 1.8, 0, 1));
    const ws = smooth(clamp((sp - 5) / 3, 0, 1));
    const wj = 1 - ww - ws;
    if (ww > 0) addGait(o, WALK, p, fw * ww);
    if (wj > 0) addGait(o, JOG, p, fw * wj);
    if (ws > 0) addGait(o, SPRINT, p, fw * ws);
  }
  if (bw > 0.001) { addGait(o, JOG, p, bw, 0.62, true); crouch(o, 0.55 * bw); o[CH.spFlex] += 12 * D * bw; }
  if (lw > 0.001) addShuffle(o, p, lw, st.vl > 0 ? 1 : -1);
  if (still > 0) blendInto(o, o, tmp, still);
  // blockers sit lower (READY already has a 0.5 crouch, the backpedal 0.55) and lean into the man
  if (crouchK > 0) {
    crouch(o, Math.max(0, crouchK - 0.5 * still - 0.55 * bw));
    o[CH.pitch] += 9 * D * (1 - bw);
  }
}

// For tools and tests: pose authoring helpers.
export const _dev = { pose, crouch, addSpec };
