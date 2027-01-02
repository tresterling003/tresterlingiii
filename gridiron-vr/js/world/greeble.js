// Greebling: the small structural clutter that gives big surfaces their scale (trusses under
// the canopy, catwalks, speaker clusters, cable trays, rooftop units, railings, tower bracing),
// laid out from a seed so it is the same every game, and merged into one mesh per material so
// it costs a draw call or two. Density follows the graphics profile (none on Low).
import * as THREE from 'three';

// Small, fast, seeded random numbers (mulberry32).
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Collects pieces (geometry + where it goes) and merges them into one indexed geometry with
// position, normal and uv. (three's BufferGeometryUtils is not vendored; this is all we need.)
export class Merger {
  constructor() { this.parts = []; }
  add(geo, matrix) { this.parts.push([geo, matrix.clone()]); return this; }
  // a box of size (w, h, d) at p, turned by q (a Quaternion) or a yaw angle
  box(w, h, d, p, q = 0) {
    const m = new THREE.Matrix4();
    const quat = typeof q === 'number' ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), q) : q;
    m.compose(p, quat, new THREE.Vector3(w, h, d));
    return this.add(UNIT_BOX, m);
  }
  // a beam (square tube of thickness t) from a to b
  beam(a, b, t) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    if (len < 1e-4) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len));
    const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(t, len, t));
    return this.add(UNIT_BOX, m);
  }
  // a round tube (6 sides) from a to b
  tube(a, b, r) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    if (len < 1e-4) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len));
    const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(r, len, r));
    return this.add(UNIT_TUBE, m);
  }
  get count() { return this.parts.length; }
  build() {
    let nv = 0, ni = 0;
    for (const [g] of this.parts) { nv += g.attributes.position.count; ni += g.index.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2);
    const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let ov = 0, oi = 0;
    for (const [g, m] of this.parts) {
      const gp = g.attributes.position, gn = g.attributes.normal, gu = g.attributes.uv, gi = g.index;
      nm.getNormalMatrix(m);
      for (let i = 0; i < gp.count; i++) {
        v.fromBufferAttribute(gp, i).applyMatrix4(m); v.toArray(P, (ov + i) * 3);
        v.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize(); v.toArray(N, (ov + i) * 3);
        U[(ov + i) * 2] = gu.getX(i); U[(ov + i) * 2 + 1] = gu.getY(i);
      }
      for (let i = 0; i < gi.count; i++) I[oi + i] = gi.getX(i) + ov;
      ov += gp.count; oi += gi.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(P, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    out.setIndex(new THREE.BufferAttribute(I, 1));
    out.computeBoundingSphere();
    return out;
  }
}
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_TUBE = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);

// Brushed aluminium (benches, railings, catwalks): on High a physical material whose highlight
// is stretched across the brushing (anisotropic reflection); plain metal on the Quest; Lambert
// on Low.
export function brushedMetal(gfx, color = 0xc3c8cf) {
  // weathered aluminium: dimmer than a mirror, so the bright sky's reflection stays under the
  // bloom threshold (it glowed like a neon tube at full strength)
  const c = new THREE.Color(color).multiplyScalar(0.78);
  if (gfx.name === 'high') return new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.56, anisotropy: 0.6, anisotropyRotation: 0, envMapIntensity: 0.5 });
  if (gfx.name === 'quest') return new THREE.MeshStandardMaterial({ color: c, metalness: 0.8, roughness: 0.46, envMapIntensity: 0.6 });
  return new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(0.7) });
}

// A sideline team bench along Z (length len, centred on the origin, players face +X): two
// tiers of aluminium seat planks on A-frame legs, foot planks, a back rail. Brushed along its
// length. Returns one geometry.
export function benchGeometry(len) {
  const M = new Merger(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  // seat and foot planks (3 boards each tier), running the whole length
  for (const [x0, y, n] of [[0.25, 0.46, 3], [-0.32, 0.78, 3], [0.62, 0.16, 2]]) {
    for (let k = 0; k < n; k++) M.box(0.11, 0.035, len, V(x0 - k * 0.125, y, 0));
  }
  // back rail behind the top tier
  M.tube(V(-0.62, 1.12, -len / 2), V(-0.62, 1.12, len / 2), 0.025);
  // A-frame legs every 2.5 m
  const nLeg = Math.max(2, Math.round(len / 2.5) + 1);
  for (let i = 0; i < nLeg; i++) {
    const z = -len / 2 + 0.2 + (len - 0.4) * i / (nLeg - 1);
    M.beam(V(0.75, 0.0, z), V(-0.1, 0.8, z), 0.05);    // front strut
    M.beam(V(-0.55, 0.0, z), V(-0.45, 0.8, z), 0.05);  // back post
    M.beam(V(-0.62, 0.78, z), V(-0.62, 1.12, z), 0.04); // rail post
    M.beam(V(0.75, 0.44, z), V(-0.55, 0.76, z), 0.04); // seat bearers
    M.beam(V(0.75, 0.14, z), V(-0.55, 0.14, z), 0.04); // foot bearer
    M.box(0.18, 0.02, 0.12, V(0.75, 0.01, z));          // feet
    M.box(0.18, 0.02, 0.12, V(-0.55, 0.01, z));
  }
  // the planks' UVs run across them (u) and along them (v): brushed along the length
  return M.build();
}
