/**
 * Movement library for the animated mannequin. Every exercise maps to one motion: a short loop of
 * poses (joint angles) plus props. All demos share one figure and style.
 *
 * Angles are in degrees, side view, figure facing right: 0 = pointing down, 90 = forward,
 * 180 = up, -90 = back. Each segment's angle is absolute (not relative to its parent).
 */

export type Pose = {
  torso: number; // hip → shoulder
  head?: number; // defaults to torso
  ua1: number; fa1: number; ua2: number; fa2: number; // near/far upper arm, forearm
  th1: number; sh1: number; th2: number; sh2: number; // near/far thigh, shin
  ft1?: number; ft2?: number; // foot direction (default 90 = flat, pointing forward)
  dx?: number; dy?: number; // extra translation (jumps, travel)
  lift?: number; // shoulder elevation (shrugs)
};

export type Prop =
  | { t: "barbell"; at: "hands" | "back" } | { t: "dumbbells" } | { t: "kettlebell" } | { t: "db1" }
  | { t: "bench"; x1: number; x2: number; y: number } | { t: "box"; x: number; w: number; h: number }
  | { t: "bar"; y: number } | { t: "sled"; x: number } | { t: "rope"; x: number } | { t: "ball" } | { t: "target" }
  | { t: "rower" } | { t: "ski" } | { t: "bike" } | { t: "cable"; to: [number, number] } | { t: "reformer"; y: number }
  | { t: "plate"; x: number; y: number } | { t: "jumprope" } | { t: "wall" } | { t: "sandbag" };

export type Motion = {
  keys: Pose[];
  dur: number; // seconds per loop
  anchor: "ground" | "hands" | "hip";
  anchorAt?: [number, number]; // world point for hands/hip anchors (ground is y = 0, up is negative)
  props?: Prop[];
  cycle?: boolean; // true: A→B→C→A; false (default): A→B→A
};

const S: Pose = { torso: 180, ua1: 0, fa1: 0, ua2: 0, fa2: 0, th1: 0, sh1: 0, th2: 0, sh2: 0 };
const p = (o: Partial<Pose>): Pose => ({ ...S, ...o });
const arms = (ua: number, fa: number, ua2 = ua, fa2 = fa) => ({ ua1: ua, fa1: fa, ua2, fa2 });
const legs = (th: number, sh: number, th2 = th, sh2 = sh) => ({ th1: th, sh1: sh, th2, sh2 });

const RACK = arms(20, 170, 16, 168);
const BACKBAR = arms(-45, 160, -40, 158);
const OVER = arms(178, 180, 176, 180);
const GOBLET = arms(10, 160, 8, 158);
const SQUAT_LEGS = legs(85, -25, 82, -22);

// Run cycle (4 frames)
const run = (lean = 170, amp = 1): Pose[] => [
  p({ torso: lean, ...arms(-40 * amp, 50, 40 * amp, 140), th1: 45 * amp, sh1: 10, th2: -30 * amp, sh2: -100 * amp }),
  p({ torso: lean, ...arms(0, 90, 0, 90), th1: 10, sh1: -20, th2: 50 * amp, sh2: -40 * amp, dy: -0.06 }),
  p({ torso: lean, ...arms(40 * amp, 140, -40 * amp, 50), th2: 45 * amp, sh2: 10, th1: -30 * amp, sh1: -100 * amp }),
  p({ torso: lean, ...arms(0, 90, 0, 90), th2: 10, sh2: -20, th1: 50 * amp, sh1: -40 * amp, dy: -0.06 }),
];
const walk = (armsDown = false): Pose[] => [
  p({ ...(armsDown ? arms(5, 5, -5, -5) : arms(-20, -10, 20, 40)), th1: 22, sh1: 10, th2: -18, sh2: -30 }),
  p({ ...(armsDown ? arms(0, 0) : arms(0, 0)), th1: 0, sh1: 0, th2: 20, sh2: -25 }),
  p({ ...(armsDown ? arms(-5, -5, 5, 5) : arms(20, 40, -20, -10)), th2: 22, sh2: 10, th1: -18, sh1: -30 }),
  p({ ...(armsDown ? arms(0, 0) : arms(0, 0)), th2: 0, sh2: 0, th1: 20, sh1: -25 }),
];

export const MOTIONS: Record<string, Motion> = {
  // ---------- squats ----------
  "back-squat": { dur: 2.6, anchor: "ground", props: [{ t: "barbell", at: "back" }], keys: [p({ ...BACKBAR }), p({ torso: 140, ...BACKBAR, ...SQUAT_LEGS })] },
  "goblet-squat": { dur: 2.6, anchor: "ground", props: [{ t: "kettlebell" }], keys: [p({ ...GOBLET }), p({ torso: 155, ...GOBLET, ...SQUAT_LEGS })] },
  "front-squat": { dur: 2.6, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ ...RACK }), p({ torso: 152, ...RACK, ...SQUAT_LEGS })] },
  thruster: { dur: 2.2, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ torso: 150, ...RACK, ...SQUAT_LEGS }), p({ ...RACK }), p({ ...OVER })], cycle: true },
  "wall-ball": { dur: 2.2, anchor: "ground", props: [{ t: "ball" }, { t: "target" }], keys: [p({ torso: 152, ...GOBLET, ...SQUAT_LEGS }), p({ ...arms(60, 150) }), p({ ...arms(160, 172), dy: -0.05 })], cycle: true },
  "air-squat": { dur: 2.2, anchor: "ground", keys: [p({}), p({ torso: 145, ...arms(90, 90), ...SQUAT_LEGS })] },
  "leg-press": { dur: 2.6, anchor: "hip", anchorAt: [0, -0.9], props: [{ t: "bench", x1: -0.9, x2: 0.2, y: -0.8 }, { t: "plate", x: 1.0, y: -1.9 }], keys: [p({ torso: 235, ...arms(55, 95), ...legs(150, 55) }), p({ torso: 235, ...arms(55, 95), ...legs(125, 125) })] },
  "leg-extension": { dur: 2.2, anchor: "hip", anchorAt: [0, -1.05], props: [{ t: "bench", x1: -0.5, x2: 0.6, y: -0.95 }], keys: [p({ torso: 185, ...arms(-10, 10), ...legs(90, 5) }), p({ torso: 185, ...arms(-10, 10), ...legs(90, 85) })] },
  "leg-curl": { dur: 2.2, anchor: "hip", anchorAt: [0, -1.05], props: [{ t: "bench", x1: -0.5, x2: 0.6, y: -0.95 }], keys: [p({ torso: 185, ...arms(-10, 10), ...legs(90, 80) }), p({ torso: 185, ...arms(-10, 10), ...legs(90, -15) })] },
  "calf-raise": { dur: 1.6, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({}), p({ ft1: 30, ft2: 30 })] },
  "step-up": { dur: 3, anchor: "ground", props: [{ t: "box", x: 0.45, w: 0.9, h: 0.5 }, { t: "dumbbells" }], cycle: true, keys: [p({}), p({ torso: 170, th1: 75, sh1: 0 }), p({ dy: -0.5, th2: 30, sh2: -60 }), p({ dy: -0.5 }), p({ th2: 0, sh2: 0, th1: 75, sh1: 0, torso: 172 })] },
  // ---------- hinges ----------
  deadlift: { dur: 2.8, anchor: "ground", props: [{ t: "barbell", at: "hands" }], keys: [p({ torso: 115, ...legs(70, -20, 68, -18) }), p({})] },
  "romanian-deadlift": { dur: 2.8, anchor: "ground", props: [{ t: "barbell", at: "hands" }], keys: [p({}), p({ torso: 102, ...legs(18, 2) })] },
  "kb-deadlift": { dur: 2.6, anchor: "ground", props: [{ t: "kettlebell" }], keys: [p({ torso: 120, ...legs(60, -20) }), p({})] },
  "kb-swing": { dur: 1.6, anchor: "ground", props: [{ t: "kettlebell" }], keys: [p({ torso: 112, ...arms(-15, -20), ...legs(22, 0) }), p({ ...arms(92, 92) })] },
  "hip-thrust": { dur: 2.4, anchor: "hip", anchorAt: [0, -0.35], props: [{ t: "bench", x1: -1.6, x2: -0.7, y: -0.5 }, { t: "barbell", at: "hands" }], keys: [p({ torso: -112, ...arms(68, 68), ...legs(45, -5) }), p({ torso: -95, dy: -0.35, ...arms(85, 85), ...legs(80, 0) })] },
  "db-hang-clean": { dur: 1.8, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ torso: 138, ...legs(28, -10) }), p({ ...RACK, ...legs(10, -10) })] },
  "db-snatch": { dur: 2, anchor: "ground", props: [{ t: "db1" }], keys: [p({ torso: 125, ...arms(0, 0, 40, 60), ...legs(60, -20) }), p({ ...arms(178, 180, 60, 60) })] },
  // ---------- lunges ----------
  "walking-lunge": { dur: 2.6, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ ...legs(15, 10, -15, -15) }), p({ torso: 178, th1: 90, sh1: 0, th2: -25, sh2: -100, ft2: -10 })] },
  "sandbag-lunge": { dur: 2.6, anchor: "ground", props: [{ t: "sandbag" }], keys: [p({ ...BACKBAR, ...legs(15, 10, -15, -15) }), p({ ...BACKBAR, th1: 90, sh1: 0, th2: -25, sh2: -100, ft2: -10 })] },
  "db-overhead-lunge": { dur: 2.6, anchor: "ground", props: [{ t: "db1" }], keys: [p({ ...arms(178, 180, 0, 0), ...legs(15, 10, -15, -15) }), p({ ...arms(178, 180, 0, 0), th1: 90, sh1: 0, th2: -25, sh2: -100, ft2: -10 })] },
  "bulgarian-split-squat": { dur: 2.6, anchor: "ground", props: [{ t: "box", x: -1.15, w: 0.6, h: 0.45 }, { t: "dumbbells" }], keys: [p({ th1: 20, sh1: 5, th2: -40, sh2: -95, ft2: -90 }), p({ th1: 88, sh1: -5, th2: -10, sh2: -100, ft2: -90 })] },
  // ---------- pushing ----------
  "bench-press": { dur: 2.4, anchor: "hip", anchorAt: [0, -0.95], props: [{ t: "bench", x1: -1.35, x2: 0.3, y: -0.83 }, { t: "barbell", at: "hands" }], keys: [p({ torso: -90, ...arms(180, 180), ...legs(75, 0) }), p({ torso: -90, ...arms(12, 180), ...legs(75, 0) })] },
  "incline-press": { dur: 2.4, anchor: "hip", anchorAt: [0, -0.95], props: [{ t: "bench", x1: -0.9, x2: 0.3, y: -0.83 }, { t: "dumbbells" }], keys: [p({ torso: -125, ...arms(150, 150), ...legs(75, 0) }), p({ torso: -125, ...arms(10, 150), ...legs(75, 0) })] },
  "push-up": { dur: 1.8, anchor: "ground", keys: [p({ torso: 102, ...arms(0, 0), ...legs(-78, -78), ft1: 10, ft2: 10 }), p({ torso: 94, ...arms(-55, 20), ...legs(-86, -86), ft1: 10, ft2: 10 })] },
  "overhead-press": { dur: 2.2, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ ...RACK }), p({ ...OVER })] },
  "push-press": { dur: 1.8, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ ...RACK }), p({ ...RACK, ...legs(25, -20) }), p({ ...OVER })], cycle: true },
  dip: { dur: 2.2, anchor: "hands", anchorAt: [0.05, -1.55], props: [{ t: "bar", y: -1.55 }], keys: [p({ torso: 172, ...arms(2, 2), ...legs(-10, -60) }), p({ torso: 160, ...arms(-70, 15), ...legs(-10, -60) })] },
  hspu: { dur: 2.4, anchor: "ground", props: [{ t: "wall" }], keys: [p({ torso: 2, head: 0, ...arms(2, 0), ...legs(178, 178), ft1: 180, ft2: 180 }), p({ torso: 2, head: 0, ...arms(-50, 30), ...legs(178, 178), ft1: 180, ft2: 180 })] },
  fly: { dur: 2.4, anchor: "ground", props: [{ t: "cable", to: [-0.6, -2.2] }], keys: [p({ torso: 168, ...arms(-40, -10) }), p({ torso: 168, ...arms(80, 95) })] },
  // ---------- pulling ----------
  "pull-up": { dur: 2.4, anchor: "hands", anchorAt: [0.1, -3.9], props: [{ t: "bar", y: -3.9 }], keys: [p({ ...arms(178, 180), ...legs(8, -20) }), p({ ...arms(-30, 172), ...legs(8, -20) })] },
  "muscle-up": { dur: 2.6, anchor: "hands", anchorAt: [0.1, -3.9], props: [{ t: "bar", y: -3.9 }], cycle: true, keys: [p({ ...arms(178, 180), ...legs(8, -20) }), p({ ...arms(-30, 172), ...legs(30, -10) }), p({ ...arms(2, 2), ...legs(0, -10) })] },
  "rope-climb": { dur: 2.6, anchor: "hands", anchorAt: [0.25, -3.6], props: [{ t: "rope", x: 0.25 }], keys: [p({ ...arms(175, 180, 140, 150), ...legs(60, -10, 0, 0) }), p({ ...arms(140, 150, 175, 180), ...legs(0, 0, 60, -10), dy: -0.15 })] },
  "lat-pulldown": { dur: 2.4, anchor: "hip", anchorAt: [0, -1.0], props: [{ t: "bench", x1: -0.4, x2: 0.4, y: -0.9 }, { t: "cable", to: [0.25, -3.2] }], keys: [p({ torso: 172, ...arms(172, 176), ...legs(90, 0) }), p({ torso: 165, ...arms(-25, 172), ...legs(90, 0) })] },
  "bent-row": { dur: 2.2, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ torso: 105, ...legs(22, -8) }), p({ torso: 105, ...arms(-65, 168, 0, 0), ...legs(22, -8) })] },
  "seated-row": { dur: 2.4, anchor: "hip", anchorAt: [0, -0.55], props: [{ t: "bench", x1: -0.4, x2: 0.4, y: -0.45 }, { t: "cable", to: [2.1, -0.95] }], keys: [p({ torso: 150, ...arms(95, 95), ...legs(95, 70) }), p({ torso: 178, ...arms(-35, 95), ...legs(95, 70) })] },
  curl: { dur: 2, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ ...arms(2, 2) }), p({ ...arms(-2, 150) })] },
  pushdown: { dur: 2, anchor: "ground", props: [{ t: "cable", to: [0.35, -2.7] }], keys: [p({ torso: 172, ...arms(-5, 160) }), p({ torso: 172, ...arms(-5, 5) })] },
  "oh-extension": { dur: 2.2, anchor: "ground", props: [{ t: "db1" }], keys: [p({ ...arms(170, 175) }), p({ ...arms(170, 20) })] },
  "skull-crusher": { dur: 2.2, anchor: "hip", anchorAt: [0, -0.95], props: [{ t: "bench", x1: -1.35, x2: 0.3, y: -0.83 }, { t: "barbell", at: "hands" }], keys: [p({ torso: -90, ...arms(170, 170), ...legs(75, 0) }), p({ torso: -90, ...arms(170, -60), ...legs(75, 0) })] },
  raise: { dur: 2, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ ...arms(5, 5) }), p({ ...arms(85, 88) })] },
  "rear-fly": { dur: 2, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({ torso: 105, ...legs(20, -5) }), p({ torso: 105, ...arms(-70, -60), ...legs(20, -5) })] },
  "face-pull": { dur: 2, anchor: "ground", props: [{ t: "cable", to: [2.0, -1.7] }], keys: [p({ ...arms(95, 95) }), p({ ...arms(110, 200) })] },
  shrug: { dur: 1.6, anchor: "ground", props: [{ t: "dumbbells" }], keys: [p({}), p({ lift: 0.1 })] },
  pallof: { dur: 2.2, anchor: "ground", props: [{ t: "cable", to: [-1.4, -1.25] }], keys: [p({ ...arms(25, 140), ...legs(5, 0, -5, 0) }), p({ ...arms(90, 90), ...legs(5, 0, -5, 0) })] },
  // ---------- core ----------
  plank: { dur: 3, anchor: "ground", keys: [p({ torso: 97, ...arms(0, 90), ...legs(-83, -83), ft1: 10, ft2: 10 }), p({ torso: 98, ...arms(0, 90), ...legs(-82, -82), ft1: 10, ft2: 10, dy: -0.02 })] },
  "dead-bug": { dur: 2.6, anchor: "ground", keys: [p({ torso: -90, ...arms(180, 180), ...legs(180, 90) }), p({ torso: -90, ...arms(-95, -95, 180, 180), ...legs(180, 90, 100, 95) })] },
  "hanging-raise": { dur: 2.2, anchor: "hands", anchorAt: [0.1, -3.9], props: [{ t: "bar", y: -3.9 }], keys: [p({ ...arms(178, 180) }), p({ ...arms(178, 180), ...legs(100, 5) })] },
  "knee-raise": { dur: 2.2, anchor: "hands", anchorAt: [0.1, -3.9], props: [{ t: "bar", y: -3.9 }], keys: [p({ ...arms(178, 180) }), p({ ...arms(178, 180), ...legs(110, -10) })] },
  "toes-to-bar": { dur: 1.8, anchor: "hands", anchorAt: [0.1, -3.9], props: [{ t: "bar", y: -3.9 }], keys: [p({ torso: 190, ...arms(178, 180), ...legs(-10, -10) }), p({ torso: 170, ...arms(165, 170), ...legs(160, 165) })] },
  "cable-crunch": { dur: 2.2, anchor: "ground", props: [{ t: "cable", to: [-0.2, -2.9] }], keys: [p({ torso: 170, ...arms(170, 200), ...legs(0, -90), ft1: -90, ft2: -90 }), p({ torso: 110, ...arms(110, 160), ...legs(0, -90), ft1: -90, ft2: -90 })] },
  "ab-wheel": { dur: 2.6, anchor: "ground", keys: [p({ torso: 160, ...arms(0, 0), ...legs(-5, -90), ft1: -90, ft2: -90 }), p({ torso: 98, ...arms(95, 95), ...legs(-60, -90), ft1: -90, ft2: -90 })] },
  "dead-hang": { dur: 3, anchor: "hands", anchorAt: [0.1, -3.9], props: [{ t: "bar", y: -3.9 }], keys: [p({ ...arms(178, 180) }), p({ ...arms(178, 180), ...legs(4, -4) })] },
  // ---------- engine ----------
  run: { dur: 0.75, anchor: "ground", keys: run(), cycle: true },
  sprint: { dur: 0.55, anchor: "ground", keys: run(160, 1.25), cycle: true },
  walk: { dur: 1.3, anchor: "ground", keys: walk(), cycle: true },
  carry: { dur: 1.2, anchor: "ground", props: [{ t: "kettlebell" }], keys: walk(true), cycle: true },
  row: { dur: 1.9, anchor: "hip", anchorAt: [0, -0.42], props: [{ t: "rower" }], cycle: true,
    keys: [p({ torso: 145, ...arms(100, 95), ...legs(140, 25), dx: 0.55 }), p({ torso: 175, ...arms(95, 95), ...legs(95, 85), dx: 0 }), p({ torso: 205, ...arms(-40, 95), ...legs(93, 88), dx: 0 })] },
  ski: { dur: 1.6, anchor: "ground", props: [{ t: "ski" }], keys: [p({ torso: 176, ...arms(160, 170) }), p({ torso: 128, ...arms(20, 10), ...legs(28, -18) })] },
  bike: { dur: 1, anchor: "hip", anchorAt: [0, -1.25], props: [{ t: "bike" }], cycle: true,
    keys: [p({ torso: 150, ...arms(75, 60, 60, 50), ...legs(120, 20, 40, -30) }), p({ torso: 150, ...arms(68, 55), ...legs(85, -20, 85, 40) }), p({ torso: 150, ...arms(60, 50, 75, 60), ...legs(40, -30, 120, 20) }), p({ torso: 150, ...arms(68, 55), ...legs(85, 40, 85, -20) })] },
  "jump-rope": { dur: 0.5, anchor: "ground", props: [{ t: "jumprope" }], keys: [p({ ...arms(15, 70), ft1: 40, ft2: 40 }), p({ ...arms(15, 70), dy: -0.14, ft1: 30, ft2: 30 })] },
  "sled-push": { dur: 0.9, anchor: "ground", props: [{ t: "sled", x: 1.25 }], cycle: true,
    keys: [p({ torso: 122, ...arms(100, 95), th1: 75, sh1: -10, th2: -40, sh2: -60 }), p({ torso: 122, ...arms(100, 95), th2: 75, sh2: -10, th1: -40, sh1: -60 })] },
  "sled-pull": { dur: 1.4, anchor: "ground", props: [{ t: "rope", x: 3.0 }, { t: "sled", x: 3.2 }], keys: [p({ torso: 155, ...arms(95, 92, -20, 75), ...legs(35, -25, 25, -15) }), p({ torso: 155, ...arms(-20, 75, 95, 92), ...legs(35, -25, 25, -15) })] },
  "box-jump": { dur: 2.2, anchor: "ground", props: [{ t: "box", x: 1.1, w: 0.9, h: 0.6 }], cycle: true,
    keys: [p({}), p({ torso: 135, ...arms(-60, -40), ...legs(75, -25) }), p({ torso: 150, ...arms(150, 160), ...legs(100, -40), dy: -1.1, dx: 0.6 }), p({ torso: 150, ...arms(90, 90), ...legs(80, -25), dy: -0.6, dx: 1.1 }), p({ dy: -0.6, dx: 1.1 })] },
  "broad-jump": { dur: 1.8, anchor: "ground", cycle: true,
    keys: [p({}), p({ torso: 130, ...arms(-60, -40), ...legs(75, -25) }), p({ torso: 150, ...arms(160, 170), ...legs(40, -40), dy: -0.6, dx: 0.8 }), p({ torso: 140, ...arms(90, 90), ...legs(80, -25), dx: 1.6 })] },
  burpee: { dur: 2.4, anchor: "ground", cycle: true,
    keys: [p({}), p({ torso: 115, ...arms(0, 0), ...legs(95, -45) }), p({ torso: 102, ...arms(0, 0), ...legs(-78, -78), ft1: 10, ft2: 10 }), p({ torso: 115, ...arms(0, 0), ...legs(95, -45) }), p({ ...arms(175, 180), dy: -0.3 })] },
  "mobility": { dur: 4, anchor: "ground", keys: [p({ ...arms(178, 180) }), p({ torso: 30, head: 20, ...arms(10, 10), ...legs(5, 0) })] },
  // ---------- reformer ----------
  "ref-footwork": { dur: 2.4, anchor: "hip", anchorAt: [0, -0.68], props: [{ t: "reformer", y: -0.55 }], keys: [p({ torso: -90, ...arms(92, 92), ...legs(140, 60), ft1: 150, ft2: 150 }), p({ torso: -90, ...arms(92, 92), ...legs(100, 100), ft1: 160, ft2: 160, dx: -0.55 })] },
  "ref-bridge": { dur: 2.6, anchor: "hip", anchorAt: [0, -0.7], props: [{ t: "reformer", y: -0.55 }], keys: [p({ torso: -90, ...arms(92, 92), ...legs(130, 50) }), p({ torso: -112, ...arms(80, 80), ...legs(110, 40), dy: -0.3 })] },
  "ref-straps": { dur: 2.4, anchor: "hip", anchorAt: [0, -0.68], props: [{ t: "reformer", y: -0.55 }], keys: [p({ torso: -90, ...arms(92, 92), ...legs(175, 95) }), p({ torso: -90, ...arms(92, 92), ...legs(125, 125) })] },
  "ref-hundred": { dur: 1.2, anchor: "hip", anchorAt: [0, -0.68], props: [{ t: "reformer", y: -0.55 }], keys: [p({ torso: -104, head: -120, ...arms(75, 85), ...legs(135, 135) }), p({ torso: -104, head: -120, ...arms(88, 95), ...legs(135, 135) })] },
  "ref-teaser": { dur: 3, anchor: "hip", anchorAt: [0, -0.68], props: [{ t: "reformer", y: -0.55 }], keys: [p({ torso: -100, ...arms(170, 170), ...legs(110, 110) }), p({ torso: -148, ...arms(125, 125), ...legs(140, 140) })] },
  "ref-seated-arms": { dur: 2.2, anchor: "hip", anchorAt: [0, -0.68], props: [{ t: "reformer", y: -0.55 }], keys: [p({ ...arms(95, 95), ...legs(92, 90) }), p({ ...arms(-30, 95), ...legs(92, 90) })] },
  "ref-kneel-arms": { dur: 2.2, anchor: "ground", props: [{ t: "reformer", y: -0.55 }], keys: [p({ ...arms(30, 30), ...legs(0, -90), ft1: -90, ft2: -90, dy: -0.55 }), p({ ...arms(-45, -45), ...legs(0, -90), ft1: -90, ft2: -90, dy: -0.55 })] },
  "ref-prone-pull": { dur: 2.4, anchor: "hip", anchorAt: [0, -1.05], props: [{ t: "reformer", y: -0.55 }, { t: "box", x: 0.1, w: 1.4, h: 0.9 }], keys: [p({ torso: 88, ...arms(95, 95), ...legs(-92, -92), ft1: 0, ft2: 0 }), p({ torso: 75, ...arms(-80, -80), ...legs(-92, -92), ft1: 0, ft2: 0 })] },
  "ref-short-box": { dur: 3, anchor: "hip", anchorAt: [0, -0.95], props: [{ t: "reformer", y: -0.55 }, { t: "box", x: 0.1, w: 0.8, h: 0.3 }], keys: [p({ ...arms(110, 110), ...legs(85, 60) }), p({ torso: 215, head: 200, ...arms(120, 120), ...legs(85, 60) })] },
  "ref-long-stretch": { dur: 2.4, anchor: "ground", props: [{ t: "reformer", y: -0.55 }], keys: [p({ torso: 80, ...arms(5, 5), ...legs(-88, -88), ft1: 0, ft2: 0, dy: -0.55 }), p({ torso: 70, ...arms(30, 30), ...legs(-80, -80), ft1: 0, ft2: 0, dy: -0.55, dx: -0.4 })] },
  "ref-knee-stretch": { dur: 1.6, anchor: "ground", props: [{ t: "reformer", y: -0.55 }], keys: [p({ torso: 95, ...arms(5, 5), ...legs(20, -90), ft1: -90, ft2: -90, dy: -0.55 }), p({ torso: 95, ...arms(10, 10), ...legs(-25, -110), ft1: -90, ft2: -90, dy: -0.55 })] },
  "ref-standing": { dur: 2.4, anchor: "ground", props: [{ t: "reformer", y: -0.55 }], keys: [p({ torso: 160, ...arms(60, 60), th1: 30, sh1: -10, th2: -10, sh2: -60, dy: -0.55 }), p({ torso: 150, ...arms(60, 60), th1: 40, sh1: -20, th2: -55, sh2: -70, dy: -0.55 })] },
  "ref-mermaid": { dur: 4, anchor: "hip", anchorAt: [0, -0.68], props: [{ t: "reformer", y: -0.55 }], keys: [p({ ...arms(178, 180, 60, 60), ...legs(90, 0) }), p({ torso: 150, head: 145, ...arms(130, 130, 80, 80), ...legs(90, 0) })] },
};

/** Which motion each exercise uses. Exercises not listed (conditioning pieces, sports) have no demo. */
export const EXERCISE_MOTION: Record<string, string> = {
  "back-squat": "back-squat", "safety-bar-squat": "back-squat", "goblet-squat": "goblet-squat", "db-thruster": "thruster", "wall-ball": "wall-ball",
  "leg-press": "leg-press", "hack-squat": "back-squat", "leg-extension": "leg-extension", "leg-curl": "leg-curl", "calf-raise": "calf-raise", "step-up": "step-up",
  deadlift: "deadlift", "romanian-deadlift": "romanian-deadlift", "kb-deadlift": "kb-deadlift", "kb-swing": "kb-swing", "hip-thrust": "hip-thrust",
  "db-hang-clean": "db-hang-clean", "db-snatch": "db-snatch",
  "walking-lunge": "walking-lunge", "reverse-lunge": "walking-lunge", "sandbag-lunge": "sandbag-lunge", "db-overhead-lunge": "db-overhead-lunge", "bulgarian-split-squat": "bulgarian-split-squat",
  "bench-press": "bench-press", "db-bench-press": "bench-press", "machine-chest-press": "bench-press", "incline-db-press": "incline-press",
  "push-up": "push-up", "db-shoulder-press": "overhead-press", "arnold-press": "overhead-press", "machine-shoulder-press": "overhead-press", "landmine-press": "overhead-press",
  "db-push-press": "push-press", dip: "dip", "handstand-push-up": "hspu", "cable-fly": "fly", "pec-deck": "fly",
  "pull-up": "pull-up", "weighted-pull-up": "pull-up", "chin-up": "pull-up", "chest-to-bar": "pull-up", "bar-muscle-up": "muscle-up", "rope-climb": "rope-climb",
  "lat-pulldown": "lat-pulldown", "db-row": "bent-row", "chest-supported-row": "bent-row", "seated-cable-row": "seated-row",
  "ez-curl": "curl", "db-curl": "curl", "incline-db-curl": "curl", "hammer-curl": "curl", "cable-curl": "curl", "preacher-curl": "curl",
  "triceps-pushdown": "pushdown", "overhead-triceps-extension": "oh-extension", "skull-crusher": "skull-crusher",
  "lateral-raise": "raise", "cable-lateral-raise": "raise", "rear-delt-fly": "rear-fly", "face-pull": "face-pull", shrug: "shrug",
  "pallof-press": "pallof", "cable-chop": "pallof",
  plank: "plank", "side-plank": "plank", "dead-bug": "dead-bug", "hanging-leg-raise": "hanging-raise", "hanging-knee-raise": "knee-raise", "toes-to-bar": "toes-to-bar",
  "cable-crunch": "cable-crunch", "ab-wheel": "ab-wheel", "dead-hang": "dead-hang",
  "easy-run": "run", "run-walk": "run", "long-run": "run", "tempo-run": "run", "run-interval": "run", "strides": "sprint", "mile-time-trial": "run", "5k-time-trial": "run",
  "sprint-40": "sprint", "pro-agility": "sprint", "incline-walk": "walk", basketball: "run",
  skierg: "ski", row: "row", "bike-erg": "bike", "jump-rope": "jump-rope", "double-under": "jump-rope",
  "sled-push": "sled-push", "sled-pull": "sled-pull", "burpee-broad-jump": "burpee", burpee: "burpee", "farmers-carry": "carry", "suitcase-carry": "carry",
  "box-jump": "box-jump", "broad-jump": "broad-jump", "mobility-flow": "mobility",
  "reformer-footwork": "ref-footwork", "reformer-bridge": "ref-bridge", "reformer-feet-in-straps": "ref-straps", "reformer-hundred": "ref-hundred",
  "reformer-teaser": "ref-teaser", "reformer-rowing": "ref-seated-arms", "reformer-chest-expansion": "ref-kneel-arms", "reformer-pulling-straps": "ref-prone-pull",
  "reformer-short-box": "ref-short-box", "reformer-long-stretch": "ref-long-stretch", "reformer-knee-stretch": "ref-knee-stretch",
  "reformer-scooter": "ref-standing", "reformer-side-split": "ref-standing", "reformer-mermaid": "ref-mermaid",
};

// ---------------------------------------------------------------- kinematics

const L = { torso: 0.95, neck: 0.32, ua: 0.55, fa: 0.5, th: 0.8, sh: 0.75, foot: 0.24 };
const v = (deg: number): [number, number] => [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
const add = (a: [number, number], b: [number, number], k: number): [number, number] => [a[0] + b[0] * k, a[1] + b[1] * k];

export type Joints = {
  hip: [number, number]; sh: [number, number]; head: [number, number];
  e1: [number, number]; w1: [number, number]; e2: [number, number]; w2: [number, number];
  k1: [number, number]; a1: [number, number]; t1: [number, number];
  k2: [number, number]; a2: [number, number]; t2: [number, number];
};

export function solve(pose: Pose, m: Motion): Joints {
  const hip: [number, number] = [0, 0];
  const sh0 = add(hip, v(pose.torso), L.torso);
  const sh: [number, number] = [sh0[0], sh0[1] - (pose.lift ?? 0)];
  const head = add(sh, v(pose.head ?? pose.torso), L.neck);
  const e1 = add(sh, v(pose.ua1), L.ua), w1 = add(e1, v(pose.fa1), L.fa);
  const e2 = add(sh, v(pose.ua2), L.ua), w2 = add(e2, v(pose.fa2), L.fa);
  const k1 = add(hip, v(pose.th1), L.th), a1 = add(k1, v(pose.sh1), L.sh), t1 = add(a1, v(pose.ft1 ?? 90), L.foot);
  const k2 = add(hip, v(pose.th2), L.th), a2 = add(k2, v(pose.sh2), L.sh), t2 = add(a2, v(pose.ft2 ?? 90), L.foot);
  const j: Joints = { hip, sh, head, e1, w1, e2, w2, k1, a1, t1, k2, a2, t2 };
  let ox = 0, oy = 0;
  if (m.anchor === "ground") {
    // Body surface, not joint centers: soles sit below the ankle, kneecaps and hands have thickness.
    const ys = [sh[1] + 0.15, e1[1], w1[1] + 0.05, e2[1], w2[1] + 0.05, k1[1] + 0.06, k2[1] + 0.06, a1[1] + 0.08, a2[1] + 0.08, t1[1] + 0.06, t2[1] + 0.06, hip[1] + 0.12];
    ys.push(head[1] + 0.17);
    oy = -Math.max(...ys);
  } else if (m.anchor === "hands") {
    ox = (m.anchorAt?.[0] ?? 0) - w1[0];
    oy = (m.anchorAt?.[1] ?? -2.5) - w1[1];
  } else {
    ox = m.anchorAt?.[0] ?? 0;
    oy = m.anchorAt?.[1] ?? -1;
  }
  ox += pose.dx ?? 0;
  oy += pose.dy ?? 0;
  for (const k of Object.keys(j) as (keyof Joints)[]) j[k] = [j[k][0] + ox, j[k][1] + oy];
  return j;
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Pose at time t (seconds). */
export function poseAt(m: Motion, t: number): Pose {
  const seq = m.cycle ? [...m.keys, m.keys[0]] : [...m.keys, ...m.keys.slice(0, -1).reverse()];
  const segs = seq.length - 1;
  const f = ((t % m.dur) / m.dur) * segs;
  const i = Math.min(segs - 1, Math.floor(f));
  const k = ease(f - i);
  const a = seq[i], b = seq[i + 1];
  const out: any = {};
  for (const key of Object.keys({ ...a, ...b }) as (keyof Pose)[]) {
    const x = (a[key] ?? (key === "ft1" || key === "ft2" ? 90 : 0)) as number;
    const y = (b[key] ?? (key === "ft1" || key === "ft2" ? 90 : 0)) as number;
    out[key] = x + (y - x) * k;
  }
  return out as Pose;
}

export function motionFor(exerciseId: string): Motion | null {
  const id = EXERCISE_MOTION[exerciseId];
  return id ? MOTIONS[id] ?? null : null;
}
