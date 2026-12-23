// GLSL shared by the athletes and the first-person gloves: procedural tattoos for bare arms and
// the made-up apparel makers' marks (see BRANDS in data.js). Drawn in the shader, so they stay
// sharp at any distance and cost no textures.
export const GEAR_GLSL = `
  float gSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
  float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // Signed distance to a maker's mark in a [-1, 1] square; id 1..5.
  float brandDist(vec2 p, float id) {
    if (id < 1.5) return min(gSeg(p, vec2(-0.78, -0.42), vec2(0.0, 0.48)), gSeg(p, vec2(0.0, 0.48), vec2(0.78, -0.42))) - 0.17;   // chevron
    if (id < 2.5) return min(min(gSeg(p, vec2(0.28, 0.88), vec2(-0.22, 0.04)), gSeg(p, vec2(-0.22, 0.04), vec2(0.22, 0.04))), gSeg(p, vec2(0.22, 0.04), vec2(-0.28, -0.88))) - 0.13; // bolt
    if (id < 3.5) return min(abs(length(p) - 0.56) - 0.12, gSeg(p, vec2(-0.92, -0.36), vec2(0.92, 0.36)) - 0.08);   // ring with an orbit
    if (id < 4.5) {                                                                                                   // three claw marks
      float d = 9.0;
      for (int k = 0; k < 3; k++) { float o = float(k) * 0.42 - 0.42; d = min(d, gSeg(p, vec2(o - 0.18, -0.72), vec2(o + 0.18, 0.72)) - 0.1); }
      return d;
    }
    return (sqrt(abs(p.x)) + sqrt(abs(p.y)) - 0.96) * 0.5;                                                            // four-point star
  }
  float brandMark(vec2 p, float id) {
    if (id < 0.5 || abs(p.x) > 1.05 || abs(p.y) > 1.05) return 0.0;
    float d = brandDist(p, id);
    float aa = max(fwidth(d), 0.02);
    return 1.0 - smoothstep(-aa, aa, d);
  }
  // Ink on a bare arm. u: 0..1 around the arm; a: 0 at the wrist .. 1 at the top of the upper arm.
  float tattooInk(float u, float a, float style) {
    if (style < 0.5) return 0.0;
    if (style < 1.5) {                       // tribal band around the upper arm
      float t = (a - 0.62) / 0.17;
      if (t < 0.0 || t > 1.0) return 0.0;
      float tri = abs(fract(u * 9.0) - 0.5) * 2.0;
      float edge = step(t, 0.1) + step(0.9, t);
      float spike = step(abs(t - 0.1 - tri * 0.8), 0.13);
      return clamp(edge + spike, 0.0, 1.0);
    }
    if (style < 2.5) {                       // a few lines of script along the forearm
      float t = (a - 0.1) / 0.26;
      if (t < 0.0 || t > 1.0) return 0.0;
      float side = 1.0 - smoothstep(0.12, 0.2, abs(fract(u) - 0.5));
      float row = step(fract(t * 3.0), 0.5);
      float cell = floor(u * 64.0);
      float letters = step(0.3, gHash(vec2(cell, floor(t * 3.0)))) * step(fract(u * 64.0), 0.7);
      return side * row * letters;
    }
    if (a < 0.04) return 0.0;                // full sleeve: flowing shapes from wrist to shoulder
    float w = u * 6.2832;
    float n = sin(w * 2.0 + a * 22.0 + sin(a * 9.0 + w * 3.0) * 1.6) + 0.6 * sin(w * 5.0 - a * 31.0);
    return smoothstep(0.45, 0.75, n);
  }
  const vec3 INK = vec3(0.06, 0.07, 0.1);
`;
// Where a 3/4 sleeve ends, as a fraction of the arm from wrist (0) to shoulder (1): a hand
// below the elbow.
export const CUT34 = 0.33;
