// Body types: height and weight -> how the shared athlete mesh is sized and shaped.
//   scale  = overall size (1.0 = 1.90 m to the top of the helmet, about a 6'0" player)
//   width  = frame (shoulders, hips, limbs), from body-mass index
//   build  = { belly, muscle, neck } 0..1, per-player shape morphs done in the vertex shader
// Heights 5'5"-6'10" and weights 150-400 lb are supported.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const HEIGHT_RANGE = [65, 82]; // inches
export const WEIGHT_RANGE = [150, 400]; // pounds

// How each position tends to carry its weight (muscle definition, neck), on top of size.
const ROLE_SHAPE = {
  QB: { muscle: 0.25, neck: 0.1 }, RB: { muscle: 0.65, neck: 0.35 }, FB: { muscle: 0.6, neck: 0.45 },
  WR: { muscle: 0.25, neck: 0.05 }, TE: { muscle: 0.55, neck: 0.35 }, OL: { muscle: 0.25, neck: 0.5 },
  DL: { muscle: 0.45, neck: 0.55 }, LB: { muscle: 0.65, neck: 0.45 }, CB: { muscle: 0.3, neck: 0.05 },
  S: { muscle: 0.4, neck: 0.2 }, K: { muscle: 0, neck: 0 }, P: { muscle: 0, neck: 0 }, ST: { muscle: 0.4, neck: 0.2 },
};

// Builds you can pick in the locker room: offsets on top of height, weight and position.
export const BUILD_SHAPE = {
  lean: { muscle: -0.3, neck: -0.2, belly: -0.4, width: -0.04 },
  athletic: { muscle: 0.05, neck: 0, belly: -0.2, width: 0 },
  muscular: { muscle: 0.4, neck: 0.25, belly: -0.2, width: 0.03 },
  power: { muscle: 0.55, neck: 0.5, belly: 0.1, width: 0.06 },
  heavy: { muscle: 0.05, neck: 0.35, belly: 0.45, width: 0.08 },
};

export function bodyFromSize(heightIn, weightLb, role = null, buildId = null) {
  const h = clamp(heightIn, ...HEIGHT_RANGE), w = clamp(weightLb, ...WEIGHT_RANGE);
  const bmi = 703 * w / (h * h);
  const shape = ROLE_SHAPE[role] || { muscle: 0.35, neck: 0.2 };
  const B = BUILD_SHAPE[buildId] || { muscle: 0, neck: 0, belly: 0, width: 0 };
  return {
    scale: (h * 0.0254 + 0.06) / 1.9,
    width: clamp(1 + (bmi - 26.5) * 0.03 + B.width, 0.86, 1.46),
    build: {
      belly: clamp((bmi - 32) / 8 + B.belly, 0, 1),
      muscle: clamp(shape.muscle + (bmi - 27) * 0.02 + B.muscle, 0, 1),
      neck: clamp(shape.neck + (bmi - 28) * 0.04 + B.neck, 0, 1),
    },
  };
}
// Your own player's body from a profile (height, weight, chosen build).
export function profileBody(pr, role = null) {
  return bodyFromSize((pr.heightCm || 188) / 2.54, pr.weightLb || 215, role, pr.build && pr.build !== 'auto' ? pr.build : null);
}

// Typical size by position (the 21 position labels map onto the game's roles), for generated
// players: [height in, weight lb] with a little spread.
export const ARCHETYPE_SIZE = {
  QB: [76, 225], RB: [69, 210], FB: [72, 245], WR: [75, 195], SWR: [71, 185], TE: [77, 255],
  LT: [78, 320], LG: [76, 315], C: [75, 305], RG: [76, 315], RT: [78, 320],
  DE: [76, 270], DT: [74, 305], NT: [74, 330], OLB: [74, 240], MLB: [73, 240], LB: [73, 235],
  CB: [71, 185], FS: [73, 200], SS: [74, 210], S: [74, 205], K: [72, 190], P: [74, 210],
};
const ROLE_ARCH = { OL: ['LT', 'LG', 'C', 'RG', 'RT'], DL: ['DE', 'DT', 'NT'], LB: ['OLB', 'MLB'], S: ['FS', 'SS'], WR: ['WR', 'SWR'] };

export function randomBody(role, rnd = Math.random) {
  const pick = ROLE_ARCH[role] ? ROLE_ARCH[role][Math.floor(rnd() * ROLE_ARCH[role].length)] : role;
  const [h0, w0] = ARCHETYPE_SIZE[pick] || [73, 215];
  const h = Math.round(h0 + (rnd() - 0.5) * 3), w = Math.round(w0 * (0.94 + rnd() * 0.12));
  return { heightIn: h, weightLb: w, ...bodyFromSize(h, w, role) };
}

export const fmtHeight = (inches) => `${Math.floor(inches / 12)}'${Math.round(inches % 12)}"`;

// The eight-athlete showcase (one of each frame).
export const SHOWCASE = [
  { pos: 'QB', role: 'QB', h: 76, w: 225 }, { pos: 'RB', role: 'RB', h: 69, w: 210 }, { pos: 'WR', role: 'WR', h: 75, w: 195 },
  { pos: 'OT', role: 'OL', h: 78, w: 320 }, { pos: 'DT', role: 'DL', h: 74, w: 305 }, { pos: 'LB', role: 'LB', h: 73, w: 235 },
  { pos: 'CB', role: 'CB', h: 71, w: 185 }, { pos: 'S', role: 'S', h: 74, w: 205 },
];
