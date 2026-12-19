// Instanced football players. Every body part type (torso, helmet, arms, legs, hands) is
// one InstancedMesh shared by all players, so ~70 animated players cost 8 draw calls.
// Poses are computed with simple forward kinematics each frame.
import * as THREE from 'three';

function withColor(geo, f) {
  const n = geo.attributes.position.count;
  const c = new Float32Array(n * 3).fill(f);
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
function tint(geo, r, g, b) {
  const n = geo.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
function merge(geos) {
  // minimal merge (non-indexed) for position/normal/color
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

// Body dimensions (metres) for a 1.88 m player; scaled per player.
export const BODY = { hip: 0.95, torso: 0.6, thigh: 0.45, shin: 0.45, upper: 0.3, fore: 0.27, shoulder: 0.25, hipW: 0.11 };

function buildGeometries() {
  const torso = merge([
    withColor(new THREE.BoxGeometry(0.38, 0.42, 0.25).translate(0, 0.21, 0), 1),
    withColor(new THREE.BoxGeometry(0.58, 0.2, 0.34).translate(0, 0.5, 0), 1),   // shoulder pads
    withColor(new THREE.BoxGeometry(0.4, 0.14, 0.27).translate(0, 0.0, 0), 0.85), // belt/hips
  ]);
  const helmet = merge([
    withColor(new THREE.SphereGeometry(0.14, 12, 9).scale(1, 1.05, 1.12).translate(0, 0.17, 0), 1),
    tint(new THREE.BoxGeometry(0.2, 0.02, 0.02).translate(0, 0.12, 0.16), 0.3, 0.3, 0.3),
    tint(new THREE.BoxGeometry(0.2, 0.02, 0.02).translate(0, 0.07, 0.15), 0.3, 0.3, 0.3),
    tint(new THREE.BoxGeometry(0.02, 0.09, 0.02).translate(0, 0.1, 0.165), 0.3, 0.3, 0.3),
    tint(new THREE.BoxGeometry(0.17, 0.04, 0.012).translate(0, 0.17, 0.152), 0.08, 0.08, 0.1), // visor
    withColor(new THREE.BoxGeometry(0.04, 0.03, 0.27).translate(0, 0.32, -0.01), 0.75),          // stripe
    withColor(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 8), 0.35),
  ]);
  const upper = merge([withColor(new THREE.CylinderGeometry(0.065, 0.055, BODY.upper, 7).translate(0, -BODY.upper / 2, 0), 1)]);
  const fore = merge([withColor(new THREE.CylinderGeometry(0.05, 0.042, BODY.fore, 7).translate(0, -BODY.fore / 2, 0), 1)]);
  const hand = merge([withColor(new THREE.BoxGeometry(0.08, 0.1, 0.05).translate(0, -0.05, 0), 1)]);
  const thigh = merge([withColor(new THREE.CylinderGeometry(0.09, 0.07, BODY.thigh, 8).translate(0, -BODY.thigh / 2, 0), 1)]);
  const shin = merge([
    withColor(new THREE.CylinderGeometry(0.065, 0.05, BODY.shin, 7).translate(0, -BODY.shin / 2, 0), 1),
    tint(new THREE.BoxGeometry(0.1, 0.08, 0.26).translate(0, -BODY.shin - 0.02, 0.05), 0.12, 0.12, 0.12),
  ]);
  return { torso, helmet, upper, fore, hand, thigh, shin };
}

const PARTS = ['torso', 'helmet', 'upper', 'fore', 'hand', 'thigh', 'shin'];
const PER = { torso: 1, helmet: 1, upper: 2, fore: 2, hand: 2, thigh: 2, shin: 2 };

function shadowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export class HumanoidRenderer {
  constructor(scene, capacity = 80) {
    this.capacity = capacity;
    const geos = buildGeometries();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.meshes = {};
    for (const p of PARTS) {
      const m = new THREE.InstancedMesh(geos[p], mat, capacity * PER[p]);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < capacity * PER[p]; i++) m.setColorAt(i, white);
      scene.add(m);
      this.meshes[p] = m;
    }
    this.shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), capacity);
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 1;
    scene.add(this.shadows);
    this.slots = new Array(capacity).fill(null);
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) this.hideSlot(i);
    // scratch
    this.mRoot = new THREE.Matrix4(); this.mA = new THREE.Matrix4(); this.mB = new THREE.Matrix4();
    this.mC = new THREE.Matrix4(); this.mT = new THREE.Matrix4(); this.mR = new THREE.Matrix4();
    this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.e = new THREE.Euler();
  }

  alloc(owner) {
    const i = this.slots.indexOf(null);
    if (i < 0) return -1;
    this.slots[i] = owner;
    return i;
  }
  free(i) { if (i >= 0) { this.slots[i] = null; this.hideSlot(i); } }
  freeAll() { for (let i = 0; i < this.capacity; i++) this.free(i); }

  hideSlot(i) {
    for (const p of PARTS) for (let k = 0; k < PER[p]; k++) this.meshes[p].setMatrixAt(i * PER[p] + k, this.zero);
    this.shadows.setMatrixAt(i, this.zero);
  }

  // colors: { jersey, helmet, pants, socks, skin, gloves }
  setColors(i, c) {
    const col = new THREE.Color();
    const set = (part, hex) => { col.set(hex); for (let k = 0; k < PER[part]; k++) this.meshes[part].setColorAt(i * PER[part] + k, col); };
    set('torso', c.jersey); set('helmet', c.helmet); set('upper', c.jersey); set('fore', c.skin);
    set('hand', c.gloves); set('thigh', c.pants); set('shin', c.socks);
    for (const p of PARTS) this.meshes[p].instanceColor.needsUpdate = true;
  }

  // pose: {x,y,z,yaw,pitch,roll,scale,width, hip, legL,legR,kneeL,kneeR, armL,armR,armOutL,armOutR,elbowL,elbowR, headYaw, hideHead, hideArms}
  setPose(i, P) {
    const { mRoot, mA, mB, mC, mT, mR, v, q, s, e } = this;
    const sc = P.scale || 1, w = P.width || 1;
    // root: feet point -> yaw -> pitch (lean / fall) -> up to hips
    e.set(P.pitch || 0, P.yaw || 0, P.roll || 0, 'YXZ');
    q.setFromEuler(e);
    v.set(P.x, P.y || 0, P.z);
    s.set(sc * w, sc, sc);
    mRoot.compose(v, q, s);
    const hipY = (P.hip !== undefined ? P.hip : BODY.hip);
    mT.makeTranslation(0, hipY, 0);
    mRoot.multiply(mT);

    const put = (part, k, m) => this.meshes[part].setMatrixAt(i * PER[part] + k, m);
    // torso (bends forward a little extra with P.bend)
    mA.copy(mRoot);
    if (P.bend) { mR.makeRotationX(P.bend); mA.multiply(mR); }
    put('torso', 0, mA);
    const torsoM = mC.copy(mA);
    // helmet
    if (P.hideHead) put('helmet', 0, this.zero);
    else {
      mB.copy(torsoM); mT.makeTranslation(0, BODY.torso + 0.02, 0); mB.multiply(mT);
      if (P.headYaw) { mR.makeRotationY(P.headYaw); mB.multiply(mR); }
      put('helmet', 0, mB);
    }
    // arms
    for (let k = 0; k < 2; k++) {
      const sx = k === 0 ? -1 : 1;
      if (P.hideArms) { put('upper', k, this.zero); put('fore', k, this.zero); put('hand', k, this.zero); continue; }
      const swing = k === 0 ? P.armL : P.armR;
      const out = k === 0 ? (P.armOutL || 0.12) : (P.armOutR || 0.12);
      const elbow = k === 0 ? P.elbowL : P.elbowR;
      mB.copy(torsoM); mT.makeTranslation(sx * BODY.shoulder, BODY.torso - 0.08, 0); mB.multiply(mT);
      e.set(-(swing || 0), 0, sx * out, 'XYZ'); mR.makeRotationFromEuler(e); mB.multiply(mR);
      put('upper', k, mB);
      mT.makeTranslation(0, -BODY.upper, 0); mB.multiply(mT);
      mR.makeRotationX(-(elbow || 0)); mB.multiply(mR);
      put('fore', k, mB);
      mT.makeTranslation(0, -BODY.fore, 0); mB.multiply(mT);
      put('hand', k, mB);
    }
    // legs
    for (let k = 0; k < 2; k++) {
      const sx = k === 0 ? -1 : 1;
      const swing = k === 0 ? P.legL : P.legR;
      const knee = k === 0 ? P.kneeL : P.kneeR;
      mB.copy(mRoot); mT.makeTranslation(sx * BODY.hipW, 0, 0); mB.multiply(mT);
      e.set(-(swing || 0), 0, sx * (P.legOut || 0.03), 'XYZ'); mR.makeRotationFromEuler(e); mB.multiply(mR);
      put('thigh', k, mB);
      mT.makeTranslation(0, -BODY.thigh, 0); mB.multiply(mT);
      mR.makeRotationX(knee || 0); mB.multiply(mR);
      put('shin', k, mB);
    }
    // blob shadow
    const sh = (P.shadow !== undefined ? P.shadow : 1) * sc * (1 - Math.min(0.6, (P.y || 0) * 0.5));
    v.set(P.x, 0.03, P.z); q.identity(); s.set(sh * w * 1.1, 1, sh * 1.1);
    mA.compose(v, q, s);
    this.shadows.setMatrixAt(i, mA);
  }

  commit() {
    for (const p of PARTS) this.meshes[p].instanceMatrix.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
  }
}

// Build a pose object from high-level animation state.
// a: { x, y, z, yaw, speed, phase, mode, t, fall, fallDir, scale, width, lookYaw }
export function animPose(a, out = {}) {
  const sp = Math.min(1, (a.speed || 0) / 8);
  const ph = a.phase || 0;
  out.x = a.x; out.y = a.y || 0; out.z = a.z; out.yaw = a.yaw;
  out.scale = a.scale || 1; out.width = a.width || 1;
  out.roll = 0; out.bend = 0; out.headYaw = a.lookYaw || 0; out.hideHead = !!a.hideHead; out.hideArms = !!a.hideArms;
  out.shadow = 1; out.legOut = 0.03;
  const s = Math.sin(ph), c = Math.cos(ph);
  // default: run cycle scaled by speed
  const legA = 0.25 + sp * 0.75;
  out.legL = s * legA * Math.min(1, sp * 3); out.legR = -out.legL;
  out.kneeL = (0.15 + Math.max(0, -c) * 1.3 * sp) * Math.min(1, sp * 3) + 0.05;
  out.kneeR = (0.15 + Math.max(0, c) * 1.3 * sp) * Math.min(1, sp * 3) + 0.05;
  out.armL = -s * 0.9 * sp; out.armR = s * 0.9 * sp;
  out.elbowL = 0.4 + sp * 1.0; out.elbowR = 0.4 + sp * 1.0;
  out.armOutL = 0.15; out.armOutR = 0.15;
  out.pitch = 0.05 + sp * 0.28;
  out.hip = BODY.hip - sp * 0.04 - Math.abs(s) * 0.03 * sp;

  switch (a.mode) {
    case 'stance': // receivers/defenders ready crouch
      out.pitch = 0.35; out.hip = 0.8; out.kneeL = out.kneeR = 0.7; out.legL = out.legR = 0.35;
      out.armL = out.armR = 0.5; out.elbowL = out.elbowR = 0.6; break;
    case 'threepoint': // linemen
      out.pitch = 1.05; out.hip = 0.68; out.legL = 0.9; out.legR = 0.5; out.kneeL = 1.5; out.kneeR = 1.1;
      out.armR = 1.45; out.elbowR = 0.05; out.armL = 0.8; out.elbowL = 0.8; break;
    case 'block':
      out.pitch = 0.42; out.hip = 0.84;
      out.armL = out.armR = 1.35 + Math.sin(a.t * 9) * 0.08; out.elbowL = out.elbowR = 0.45;
      out.legL = s * 0.35 + 0.25; out.legR = -s * 0.35 + 0.25; out.kneeL = out.kneeR = 0.6; break;
    case 'carry':
      out.armR = 0.3; out.elbowR = 2.1; out.armOutR = 0.05; break;
    case 'catch':
      out.armL = out.armR = 2.5; out.elbowL = out.elbowR = 0.35; out.armOutL = out.armOutR = 0.05; out.pitch = 0.05; break;
    case 'reach':
      out.armL = out.armR = 1.6; out.elbowL = out.elbowR = 0.2; out.armOutL = out.armOutR = 0.1; break;
    case 'dive': // tackle dive
      out.pitch = 1.25; out.hip = 0.75; out.armL = out.armR = 2.8; out.elbowL = out.elbowR = 0.2;
      out.legL = -0.5; out.legR = -0.2; out.kneeL = out.kneeR = 0.4; break;
    case 'fallen': {
      const f = a.fall || 0;
      out.pitch = (a.fallDir || 1) * f * 1.5;
      out.hip = BODY.hip * (1 - f * 0.78);
      out.armL = 2.2 * f; out.armR = 2.0 * f; out.armOutL = out.armOutR = 0.6 * f + 0.1;
      out.legL = -0.1; out.legR = 0.2; out.kneeL = 0.3; out.kneeR = 0.5; out.shadow = 1.4; out.y = 0.14 * f; break;
    }
    case 'celebrate':
      out.armL = out.armR = 2.9 + Math.sin(a.t * 10) * 0.15; out.armOutL = out.armOutR = 0.35; out.elbowL = out.elbowR = 0.2;
      out.y = Math.max(0, Math.sin(a.t * 7)) * 0.35; out.pitch = -0.05; break;
    case 'idle':
      out.armL = out.armR = 0.05; out.elbowL = out.elbowR = 0.25; out.pitch = 0.02 + Math.sin(a.t * 1.3) * 0.01;
      out.legL = out.legR = 0; out.kneeL = out.kneeR = 0.05; out.hip = BODY.hip; out.legOut = 0.06; break;
    case 'handsOnHips':
      out.armL = out.armR = 0.15; out.armOutL = out.armOutR = 0.7; out.elbowL = out.elbowR = 1.6; out.legL = out.legR = 0; out.kneeL = out.kneeR = 0.05; out.hip = BODY.hip; break;
    case 'kick':
      out.legR = 1.4 * Math.sin(Math.min(1, a.t * 3) * Math.PI); out.kneeR = 0.2; out.armL = 1.0; out.armOutL = 0.9; break;
  }
  return out;
}
