// Athlete skeleton: 19 bones, a flat array of animation channels, and forward kinematics
// that turns a pose into per-bone skinning matrices for the GPU (see humanoid.js).
//
// Conventions: the player faces +Z, +X is the player's LEFT, +Y is up, metres.
// Every bone's bind frame is axis-aligned, so a bone's skin matrix is simply its world
// transform with the bind joint position subtracted. Angles in channels are radians and
// anatomical: positive flex = forward/up, positive abd = away from the body, etc.

export const NB = 19;
export const BONE = {
  pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, clavL: 5, clavR: 6, armL: 7, armR: 8,
  foreL: 9, foreR: 10, handL: 11, handR: 12, thighL: 13, thighR: 14, shinL: 15, shinR: 16, footL: 17, footR: 18,
};
export const PARENT = [-1, 0, 1, 2, 3, 2, 2, 5, 6, 7, 8, 9, 10, 0, 0, 13, 14, 15, 16];

// Bind-pose joint positions for a 1.0-scale player (about 1.90 m to the top of the helmet).
export const JOINT = new Float32Array([
  0, 0.98, 0,          // pelvis
  0, 1.09, -0.012,     // spine (lumbar)
  0, 1.27, -0.018,     // chest
  0, 1.5, -0.02,       // neck base
  0, 1.6, -0.005,      // head (skull pivot)
  0.035, 1.452, -0.012, -0.035, 1.452, -0.012,     // clavicles
  0.212, 1.435, -0.022, -0.212, 1.435, -0.022,     // shoulders
  0.212, 1.135, -0.022, -0.212, 1.135, -0.022,     // elbows
  0.212, 0.875, -0.012, -0.212, 0.875, -0.012,     // wrists
  0.098, 0.93, 0, -0.098, 0.93, 0,                 // hips
  0.098, 0.505, 0.008, -0.098, 0.505, 0.008,       // knees
  0.098, 0.088, -0.012, -0.098, 0.088, -0.012,     // ankles
]);
export const BODY = { hip: 0.93, pelvis: 0.98, shoulderY: 1.435, eye: 1.68, height: 1.9 };
const DEFAULT = { joints: Float32Array.from(JOINT), body: { ...BODY }, sole: null };

// Switch the skeleton's proportions (the master athlete model brings its own, see
// athleteModel.js). Poses are angles, so every animation carries over; feet stay planted.
// null restores the built-in skeleton of the procedural athlete.
export function setSkeleton(r) {
  JOINT.set(r ? r.joints : DEFAULT.joints);
  Object.assign(BODY, r ? r.body : DEFAULT.body);
  const sole = (r && r.sole) || DEFAULT.sole;
  for (let k = 0; k < 2; k++) for (let c = 0; c < 3; c++) SOLE[k][c] = sole[k][c];
}

// ---------- channels ----------
const SIDE_CH = ['clElev', 'clProt', 'shFlex', 'shAbd', 'shRot', 'elFlex', 'elPro', 'wrFlex', 'wrDev', 'hipFlex', 'hipAbd', 'hipRot', 'knee', 'ankle'];
export const CH_NAMES = [
  'px', 'py', 'pz', 'pitch', 'roll', 'twist',
  'spFlex', 'spSide', 'spTwist', 'chFlex', 'chSide', 'chTwist', 'nkFlex', 'nkTurn', 'hdFlex', 'hdTurn', 'hdTilt',
  ...SIDE_CH.map((n) => n + 'L'), ...SIDE_CH.map((n) => n + 'R'),
  'ground', 'center',
];
export const NCH = CH_NAMES.length;
export const CH = Object.fromEntries(CH_NAMES.map((n, i) => [n, i]));
export const L0 = CH.clElevL, R0 = CH.clElevR, NSIDE = SIDE_CH.length;
// Non-angle channels (metres or weights).
export const LINEAR = new Set([CH.px, CH.py, CH.pz, CH.ground, CH.center]);
// Channels that change sign when a pose is mirrored left <-> right.
const MIRROR_NEG = [CH.px, CH.roll, CH.twist, CH.spSide, CH.spTwist, CH.chSide, CH.chTwist, CH.nkTurn, CH.hdTurn, CH.hdTilt];

export function neutral(out = new Float32Array(NCH)) {
  out.fill(0);
  out[CH.py] = JOINT[1];
  out[CH.ground] = 1;
  return out;
}

export function mirrorPose(src, out = new Float32Array(NCH)) {
  out.set(src);
  for (let k = 0; k < NSIDE; k++) { out[L0 + k] = src[R0 + k]; out[R0 + k] = src[L0 + k]; }
  for (const i of MIRROR_NEG) out[i] = -src[i];
  return out;
}

// ---------- tiny 3x4 matrix helpers (row-major 3x3 + translation) ----------
function rotX(a, o) { const c = Math.cos(a), s = Math.sin(a); o[0] = 1; o[1] = 0; o[2] = 0; o[3] = 0; o[4] = c; o[5] = -s; o[6] = 0; o[7] = s; o[8] = c; return o; }
function rotY(a, o) { const c = Math.cos(a), s = Math.sin(a); o[0] = c; o[1] = 0; o[2] = s; o[3] = 0; o[4] = 1; o[5] = 0; o[6] = -s; o[7] = 0; o[8] = c; return o; }
function rotZ(a, o) { const c = Math.cos(a), s = Math.sin(a); o[0] = c; o[1] = -s; o[2] = 0; o[3] = s; o[4] = c; o[5] = 0; o[6] = 0; o[7] = 0; o[8] = 1; return o; }
function mul3(a, b, o) { // o = a * b (o may not alias a or b)
  for (let r = 0; r < 3; r++) {
    const a0 = a[r * 3], a1 = a[r * 3 + 1], a2 = a[r * 3 + 2];
    o[r * 3] = a0 * b[0] + a1 * b[3] + a2 * b[6];
    o[r * 3 + 1] = a0 * b[1] + a1 * b[4] + a2 * b[7];
    o[r * 3 + 2] = a0 * b[2] + a1 * b[5] + a2 * b[8];
  }
  return o;
}
const TA = new Float32Array(9), TB = new Float32Array(9), TC = new Float32Array(9), TD = new Float32Array(9), TP = new Float32Array(9);
// R = rot1(a) * rot2(b) * rot3(c), spelled out per axis order. The bone versions take the channel
// array, channel indices and ±1 signs rather than the angles themselves: whole numbers pass
// between functions for free, while a fractional angle passed to a function that isn't inlined
// gets boxed into a new heap object, per bone, per player, per frame.
function eYXZ(a, b, c, o) { rotY(a, TA); rotX(b, TB); mul3(TA, TB, TC); rotZ(c, TA); return mul3(TC, TA, o); }
function cYXZ(ch, i, si, j, sj, k, sk, o) { rotY(si * ch[i], TA); rotX(sj * ch[j], TB); mul3(TA, TB, TC); rotZ(sk * ch[k], TA); return mul3(TC, TA, o); }
function cXZY(ch, i, si, j, sj, k, sk, o) { rotX(si * ch[i], TA); rotZ(sj * ch[j], TB); mul3(TA, TB, TC); rotY(sk * ch[k], TA); return mul3(TC, TA, o); }
function cYX(ch, i, si, j, sj, o) { rotY(si * ch[i], TA); rotX(sj * ch[j], TB); return mul3(TA, TB, o); }
function cYZ(ch, i, si, j, sj, o) { rotY(si * ch[i], TA); rotZ(sj * ch[j], TB); return mul3(TA, TB, o); }
function cXY(ch, i, si, j, sj, o) { rotX(si * ch[i], TA); rotY(sj * ch[j], TB); return mul3(TA, TB, o); }
function cXZ(ch, i, si, j, sj, o) { rotX(si * ch[i], TA); rotZ(sj * ch[j], TB); return mul3(TA, TB, o); }
function cX(ch, i, si, o) { const a = si * ch[i]; return rotX(a, o); }

// Local rotation of each bone from the channels.
function localRot(j, c, o) {
  switch (j) {
    case 0: return cYXZ(c, CH.twist, 1, CH.pitch, 1, CH.roll, -1, o);
    case 1: return cYXZ(c, CH.spTwist, 1, CH.spFlex, 1, CH.spSide, -1, o);
    case 2: return cYXZ(c, CH.chTwist, 1, CH.chFlex, 1, CH.chSide, -1, o);
    case 3: return cYX(c, CH.nkTurn, 1, CH.nkFlex, 1, o);
    case 4: return cYXZ(c, CH.hdTurn, 1, CH.hdFlex, 1, CH.hdTilt, -1, o);
    default: {
      const left = (j & 1) === 1; // odd bones from 5 up are the left side
      const sd = left ? 1 : -1, b = left ? L0 : R0;
      switch (j) {
        case 5: case 6: return cYZ(c, b + 1, -sd, b, sd, o);                       // clavicle: protraction, elevation
        case 7: case 8: return cXZY(c, b + 2, -1, b + 3, sd, b + 4, -sd, o);       // shoulder: flex, abduction, internal rotation
        case 9: case 10: return cXY(c, b + 5, -1, b + 6, -sd, o);                  // elbow: flex, pronation
        case 11: case 12: return cXZ(c, b + 7, -1, b + 8, sd, o);                  // wrist
        case 13: case 14: return cXZY(c, b + 9, -1, b + 10, sd, b + 11, -sd, o);   // hip: flex, abduction, rotation
        case 15: case 16: return cX(c, b + 12, 1, o);                              // knee
        default: return cX(c, b + 13, -1, o);                                      // ankle (dorsiflex)
      }
    }
  }
}

// Per-bone bind-space scale for broad players: torso widens, limbs thicken, head stays.
function boneScale(j, w, out) {
  let sx = 1, sz = 1;
  if (j <= 2 || j === 5 || j === 6) { sx = w; sz = 1 + (w - 1) * 0.55; }
  else if (j === 3) { sx = sz = 1 + (w - 1) * 0.6; }
  else if (j === 4) { sx = sz = 1; }
  else if (j >= 11 && j <= 12) { sx = sz = 1 + (w - 1) * 0.25; }
  else if (j >= 17) { sx = 1 + (w - 1) * 0.3; sz = 1; }
  else { sx = sz = 1 + (w - 1) * 0.55; }
  out[0] = sx; out[1] = sz;
}

const WR = new Float32Array(NB * 9), WT = new Float32Array(NB * 3);
const LR = new Float32Array(9), RR = new Float32Array(9), SC = new Float32Array(2);
const OFF = new Float32Array(3);

// Solve a pose into skin rows. P: { ch, x, y, z, yaw, scale, width, leanF, leanS, hideHead, hideArms }.
// out: Float32Array receiving NB * 12 floats at `o`. info (optional) receives anchor points.
export function solvePose(P, out, o, info) {
  const c = P.ch, s = P.scale || 1, w = P.width || 1;
  // root: base point on the ground -> yaw -> whole-body lean -> scale
  eYXZ(P.yaw || 0, P.leanF || 0, -(P.leanS || 0), RR);
  for (let i = 0; i < 9; i++) RR[i] *= s;
  localRot(0, c, LR);
  mul3(RR, LR, TD); WR.set(TD, 0);
  const px = c[CH.px] * w, py = c[CH.py], pz = c[CH.pz];
  WT[0] = P.x + RR[0] * px + RR[1] * py + RR[2] * pz;
  WT[1] = (P.y || 0) + RR[3] * px + RR[4] * py + RR[5] * pz;
  WT[2] = P.z + RR[6] * px + RR[7] * py + RR[8] * pz;
  for (let j = 1; j < NB; j++) {
    const p = PARENT[j];
    // joint offset from the parent, widened for broad players (clavicles, shoulders, hips)
    const wx = j === 5 || j === 6 || j === 13 || j === 14 ? w : j === 7 || j === 8 ? 1 + (w - 1) * 0.9 : 1;
    OFF[0] = (JOINT[j * 3] - JOINT[p * 3]) * wx;
    OFF[1] = JOINT[j * 3 + 1] - JOINT[p * 3 + 1];
    OFF[2] = JOINT[j * 3 + 2] - JOINT[p * 3 + 2];
    const pr = p * 9, pt = p * 3;
    for (let r = 0; r < 3; r++) WT[j * 3 + r] = WT[pt + r] + WR[pr + r * 3] * OFF[0] + WR[pr + r * 3 + 1] * OFF[1] + WR[pr + r * 3 + 2] * OFF[2];
    localRot(j, c, LR);
    for (let i = 0; i < 9; i++) TP[i] = WR[pr + i]; // (a subarray view here was a new object per bone per frame)
    mul3(TP, LR, TD); WR.set(TD, j * 9);
  }
  // keep the lowest point of the feet on the ground, and/or centre the feet over the base point
  const G = c[CH.ground], CT = c[CH.center];
  if (G > 0.001 || CT > 0.001) {
    let minY = Infinity, mx = 0, mz = 0;
    for (let f = 17; f <= 18; f++) {
      const r = f * 9, t = f * 3;
      for (let q = 0; q < SOLE.length; q++) {
        const hx = SOLE[q][0], hy = SOLE[q][1], hz = SOLE[q][2];
        const y = WT[t + 1] + (WR[r + 3] * hx + WR[r + 4] * hy + WR[r + 5] * hz);
        if (y < minY) minY = y;
      }
      mx += WT[t] * 0.5; mz += WT[t + 2] * 0.5;
    }
    const dy = ((P.y || 0) - minY) * G;
    const dx = (P.x - mx) * CT, dz = (P.z - mz) * CT;
    for (let j = 0; j < NB; j++) { WT[j * 3] += dx; WT[j * 3 + 1] += dy; WT[j * 3 + 2] += dz; }
  }
  if (info) anchors(P, s, info);
  // skin rows: R * S, t - R * S * joint
  for (let j = 0; j < NB; j++) {
    const r = j * 9, t = j * 3, base = o + j * 12;
    boneScale(j, w, SC);
    let collapse = false;
    if (P.hideHead && j === 4) collapse = true;
    if (P.hideArms && j >= 7 && j <= 12) collapse = true;
    const jx = JOINT[j * 3], jy = JOINT[j * 3 + 1], jz = JOINT[j * 3 + 2];
    for (let k = 0; k < 3; k++) {
      const a = collapse ? 0 : WR[r + k * 3] * SC[0], b = collapse ? 0 : WR[r + k * 3 + 1], d = collapse ? 0 : WR[r + k * 3 + 2] * SC[1];
      out[base + k * 4] = a; out[base + k * 4 + 1] = b; out[base + k * 4 + 2] = d;
      out[base + k * 4 + 3] = WT[t + k] - (a * jx + b * jy + d * jz);
    }
  }
}
// World joint positions / rotations of the last solved pose (for tools and tests).
export function lastWorld() { return { WT, WR }; }

// heel and toe of the cleat sole, relative to the ankle joint (foot bone frame)
const SOLE = [[0, -0.085, -0.07], [0, -0.082, 0.17]];
DEFAULT.sole = SOLE.map((p) => p.slice());

// World point of bone j at local offset (relative to the joint, bind axes).
function bonePoint(j, x, y, z, out, k) {
  const r = j * 9, t = j * 3;
  out[k] = WT[t] + WR[r] * x + WR[r + 1] * y + WR[r + 2] * z;
  out[k + 1] = WT[t + 1] + WR[r + 3] * x + WR[r + 4] * y + WR[r + 5] * z;
  out[k + 2] = WT[t + 2] + WR[r + 6] * x + WR[r + 7] * y + WR[r + 8] * z;
}

// Anchor points in body-local space (relative to the base point, un-yawed), so the game can
// attach the ball to a player's arm without a frame of lag.
const AP = new Float32Array(9);
function anchorLocal(P, cy, sy, k, dst) {
  const dx = AP[k] - P.x, dz = AP[k + 2] - P.z;
  dst[0] = dx * cy + dz * sy; dst[1] = AP[k + 1] - (P.y || 0); dst[2] = -dx * sy + dz * cy;
}
function anchors(P, s, info) {
  bonePoint(9, 0.012, -0.2, 0.03, AP, 0);     // left forearm, near the wrist: carried ball
  bonePoint(11, 0, -0.08, 0.03, AP, 3);       // left hand
  bonePoint(12, 0, -0.08, 0.03, AP, 6);       // right hand
  const cy = Math.cos(-(P.yaw || 0)), sy = Math.sin(-(P.yaw || 0));
  info.carry = info.carry || [0, 0, 0]; anchorLocal(P, cy, sy, 0, info.carry);
  info.handL = info.handL || [0, 0, 0]; anchorLocal(P, cy, sy, 3, info.handL);
  info.handR = info.handR || [0, 0, 0]; anchorLocal(P, cy, sy, 6, info.handR);
  info.pelvis = info.pelvis || [0, 0, 0];
  info.pelvis[0] = WT[0]; info.pelvis[1] = WT[1]; info.pelvis[2] = WT[2];
  info.headY = WT[4 * 3 + 1];
}
