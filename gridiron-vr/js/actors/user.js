// You: the first-person player. Locomotion, turning, sprint + stamina, jumping, VR
// throwing with tracked hand velocity, physical + button moves (juke, spin, truck,
// stiff arm), break-the-sack shaking, gloves and an optional visible body.
import * as THREE from 'three';
import { regressVelocity, clamp, angleWrap } from '../core/util.js';
import { animPose, BODY } from './humanoid.js';
import { RunDir } from './rundir.js';
import { RouteMoves } from './routemoves.js';
import { GEAR_GLSL, CUT34 } from './gearglsl.js';
import { HAND } from './handmesh.js';
import { gearColors, uniformColors } from '../game/data.js';
import { profileBody } from '../game/body.js';

const UP = new THREE.Vector3(0, 1, 0);
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tq = new THREE.Quaternion();

// First-person glove in controller grip space: fingers point -Z, palm faces -X on the right
// hand (+X on the left). The hand and forearm are the athlete's own (MakeHuman's CC0 hand,
// baked by tools/assets/hand-bake.mjs into handmesh.js), skinned to three bones per finger and
// three for the thumb: one draw call that curls with the grip.
// Modern receiver-glove look, all drawn by the shader so the edges stay smooth: a tacky grip palm
// and fingers with a stitched seam where they meet the back, ribbed knuckle pads, a team-colour
// back panel with a stitched border and the maker's mark, a ribbed cuff with a team strap, then
// wrist tape, the forearm (skin, a sleeve or a 3/4 sleeve; tattoos on bare skin).
// gear: { forearm (sleeve colour, or none for a bare arm), tattoo (style, bare arms only), brand }
const fromB64 = (s, T) => { const bin = atob(s), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new T(u8.buffer); };
let handData = null;
function hand() {
  if (!handData) handData = {
    pos: fromB64(HAND.position, Float32Array), nor: fromB64(HAND.normal, Float32Array), cs: fromB64(HAND.cs, Float32Array),
    si: fromB64(HAND.skinIndex, Uint8Array), sw: fromB64(HAND.skinWeight, Float32Array), idx: fromB64(HAND.index, Uint16Array),
  };
  return handData;
}
// the back panel on the back of the hand: centre (y, z) and half size, glove space
const PANEL = [-0.006, 0.004, 0.027, 0.033];

export function buildGlove(color, skin, sleeve, side, gear = {}) {
  const S = side, D = hand(), n = HAND.count;
  const g = new THREE.Group();
  // geometry: the baked right hand, mirrored for the left
  const pos = Float32Array.from(D.pos), nor = Float32Array.from(D.nor), cs = Float32Array.from(D.cs);
  const idx = Uint16Array.from(D.idx);
  if (S < 0) {
    for (let i = 0; i < n; i++) { pos[i * 3] *= -1; nor[i * 3] *= -1; cs[i * 4] *= -1; }
    for (let t = 0; t < idx.length; t += 3) { const a = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = a; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('aCs', new THREE.BufferAttribute(cs, 4));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(D.si), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(D.sw), 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  // bones at the hand's joints (no bind rotation: each joint bends about its own flex axis)
  const bones = HAND.bones.map(() => new THREE.Bone());
  const flex = HAND.flex.map(([x, y, z]) => (S < 0 ? new THREE.Vector3(x, -y, -z) : new THREE.Vector3(x, y, z)));
  HAND.bones.forEach((b, i) => {
    const p = b.parent >= 0 ? HAND.bones[b.parent].at : [0, 0, 0];
    bones[i].position.set((b.at[0] - p[0]) * S, b.at[1] - p[1], b.at[2] - p[2]);
    if (b.parent >= 0) bones[b.parent].add(bones[i]);
  });
  // colours
  const base = new THREE.Color(color);
  const lum = base.r * 0.3 + base.g * 0.59 + base.b * 0.11;
  const col = (c) => new THREE.Color(c);
  const palmC = base.clone().lerp(new THREE.Color(lum < 0.5 ? 0x2a2a2a : 0x9a9a9a), 0.35).multiplyScalar(0.82);
  const accent = lum > 0.6 ? col(0x1a1a1a) : col(0xf4f4f4);
  const three = !!gear.three && gear.forearm != null;
  const brand = gear.brand | 0, bare = gear.forearm == null || three;
  const armC = gear.forearm != null && !three ? col(gear.forearm) : col(skin);
  const tc = new THREE.Color(sleeve);
  const markC = (tc.r * 0.3 + tc.g * 0.59 + tc.b * 0.11) > 0.6 ? new THREE.Color(0x111111) : new THREE.Color(0xf6f6f6);

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.74, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uGlove: { value: base }, uPalm: { value: palmC }, uTeam: { value: tc }, uAccent: { value: accent },
      // lineman pads on a dark glove are a lighter rubber, so they show
      uKnuckle: { value: (gear.style | 0) === 3 && lum < 0.35 ? col(0x3c4048) : base.clone().multiplyScalar(0.8) }, uTape: { value: col(0xeeeeea) }, uArm: { value: armC },
      uBrand: { value: brand }, uTattoo: { value: bare ? gear.tattoo | 0 : 0 }, uMark: { value: markC },
      uCut: { value: three ? CUT34 : -1 }, uSleeveC: { value: three ? col(gear.forearm) : new THREE.Color() },
      uStyle: { value: gear.style | 0 },   // GLOVE_STYLES: 0 team panel, 1 solid, 2 two-tone fingers, 3 lineman
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aCs;
        varying vec4 vCs;
        varying vec3 vLocal;
        varying vec3 vBN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCs = aCs; vLocal = position; vBN = normal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uGlove, uPalm, uTeam, uAccent, uKnuckle, uTape, uArm, uMark, uSleeveC;
        uniform float uBrand, uTattoo, uCut, uStyle;
        varying vec4 vCs;
        varying vec3 vLocal;
        varying vec3 vBN;
        ${GEAR_GLSL}
        float gN3(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          vec2 o = vec2(0.0, 1.0);
          float a = mix(gHash(i.xy + i.z * 17.0), gHash(i.xy + o.yx + i.z * 17.0), f.x);
          float b = mix(gHash(i.xy + o.xy + i.z * 17.0), gHash(i.xy + o.yy + i.z * 17.0), f.x);
          float c = mix(gHash(i.xy + (i.z + 1.0) * 17.0), gHash(i.xy + o.yx + (i.z + 1.0) * 17.0), f.x);
          float d = mix(gHash(i.xy + o.xy + (i.z + 1.0) * 17.0), gHash(i.xy + o.yy + (i.z + 1.0) * 17.0), f.x);
          return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
        }
        // a band 0..1 with anti-aliased edges
        float gBand(float x, float a, float b) { float w = fwidth(x) + 1e-5; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        const float S = ${S.toFixed(1)};
        float zz = vLocal.z - ${HAND.wristZ.toFixed(4)};    // past the wrist, toward the elbow
        float back = vBN.x * S;                              // +1 back of the hand .. -1 palm
        float fw = abs(vCs.w);
        float gH = 0.0, gRough = 0.74;                       // bump height (tenths of a millimetre), roughness
        float weave = 1.0 - smoothstep(0.4, 0.9, fwidth(vLocal.z * 420.0));
        vec3 c = uGlove;
        float aw = fwidth(zz) + 1e-5;
        float inArm = smoothstep(0.012 - aw, 0.012 + aw, zz);
        if (zz < 0.02) {
          // --- the glove: grip palm and fingers, fabric back
          float grip = 1.0 - smoothstep(-0.26, -0.18, back);
          c = mix(uGlove, uPalm, grip);
          if (uStyle > 1.5 && uStyle < 2.5) c = mix(c, mix(uTeam, uTeam * 0.8, grip), smoothstep(0.3, 0.6, fw));
          gH += (gN3(vLocal * 420.0) - 0.5) * 2.2 * weave * (1.0 - grip);
          {
            // tacky grip: smooth and a little glossy, a fine pebble and the maker's mark (or a team
            // stripe) printed big across the palm
            float pb = gN3(vLocal * 1400.0) * (1.0 - smoothstep(0.4, 0.9, fwidth(vLocal.z * 1400.0)));
            gH += (pb - 0.5) * 0.8 * grip;
            gRough = mix(0.74, 0.42 + pb * 0.08, grip);
            vec2 lp = vec2((vLocal.y - ${PANEL[0]}) * -S, -(vLocal.z - 0.008)) / 0.03;
            float pm = (uBrand > 0.5 ? brandMark(lp, uBrand) : gBand(lp.y + abs(lp.x) * 0.3, -0.16, 0.08) * step(abs(lp.x), 0.8));
            pm *= (1.0 - smoothstep(-0.5, -0.38, back)) * (1.0 - smoothstep(0.15, 0.35, fw));
            c = mix(c, uTeam, pm);
            gH += pm * 0.6;
          }
          // stitched seam where the grip meets the back, a row of stitches beside it
          float seam = 1.0 - smoothstep(0.0, 0.05, abs(back + 0.2));
          gH -= seam * 3.0;
          c *= 1.0 - 0.3 * seam;
          float st = (1.0 - smoothstep(0.012, 0.03, abs(back + 0.1))) * step(0.45, fract(vLocal.z / 0.0034));
          c *= 1.0 - 0.3 * st;
          gH -= st;
          // ribbed knuckle pads on the back of the first finger bones
          if (vCs.w > 0.5 || uStyle > 2.5) {
            float k = (uStyle > 2.5 ? smoothstep(0.3, 0.6, fw) : gBand(-vCs.z, 0.004, 0.03)) * smoothstep(0.45, 0.62, back);
            float r = abs(fract(-vCs.z / 0.0055) - 0.5) * 2.0;
            float rib = smoothstep(0.15, 0.55, r);
            c = mix(c, uKnuckle * (0.82 + 0.18 * rib), k);
            gH += k * (2.0 + rib * 3.0);
            gRough = mix(gRough, 0.6, k);
          }
          // team back panel with a stitched border and the maker's mark
          vec2 pp = (vLocal.yz - vec2(${PANEL[0]}, ${PANEL[1]})) / vec2(${PANEL[2]}, ${PANEL[3]});
          float pd = length(max(abs(pp) - 0.72, 0.0)) / 0.28;              // rounded rectangle: 1 at the edge
          float pw = fwidth(pd) + 1e-4;
          float panel = (1.0 - smoothstep(1.0 - pw, 1.0 + pw, pd)) * smoothstep(0.3, 0.45, back) * (1.0 - smoothstep(0.25, 0.5, fw));
          if (uStyle > 2.5) {
            // lineman: a padded shell over the back of the hand instead of the team panel
            float r = smoothstep(0.15, 0.55, abs(fract(vLocal.z / 0.009) - 0.5) * 2.0);
            c = mix(c, uKnuckle * (0.7 + 0.2 * r), panel);
            gH += panel * (2.5 + r * 3.0);
            panel = 0.0;
          } else if (uStyle > 0.5) panel = 0.0;
          c = mix(c, uTeam, panel);
          float bst = (1.0 - smoothstep(0.04, 0.09, abs(pd - 0.82))) * step(0.45, fract((abs(pp.x) > abs(pp.y) ? vLocal.z : vLocal.y) / 0.0034)) * panel;
          c *= 1.0 - 0.35 * bst;
          gH += panel * 1.2 - bst * 1.2;
          if (uBrand > 0.5) c = mix(c, uMark, brandMark(vec2((vLocal.y - ${PANEL[0]}) * S, -(vLocal.z - ${PANEL[1]})) / 0.019, uBrand) * panel);
          else c = mix(c, uAccent, gBand(pp.y + abs(pp.x) * 0.35, -0.12, 0.05) * step(abs(pp.x), 0.55) * panel);
          if (inArm < 0.5) gRough = mix(gRough, 0.66, panel);
        }
        if (inArm > 0.0) {
          // --- past the wrist: ribbed cuff with a team strap, tape, then the forearm
          float ang = atan(vCs.y, vCs.x * S);                // 0 on the back of the wrist
          vec3 a = uGlove;
          float ah = (gN3(vLocal * 420.0) - 0.5) * 2.2 * weave;
          float rib = smoothstep(0.2, 0.7, abs(fract(ang * 9.549) - 0.5) * 2.0);
          ah += rib * 1.6;
          float ar = 0.8;
          float strap = gBand(zz, 0.021, 0.04);
          a = mix(a, uTeam, strap);
          a = mix(a, uAccent, strap * (1.0 - smoothstep(0.32, 0.38, abs(ang))) * gBand(zz, 0.024, 0.037));
          ah += strap * 2.0;
          float tape = gBand(zz, 0.052, 0.105);
          float w = fract((zz + vLocal.y * 0.32) / 0.0105);
          float e = smoothstep(0.0, 0.08, w);
          a = mix(a, uTape * (0.9 + 0.1 * e), tape);
          ah = mix(ah, e * 1.6 + (gN3(vLocal * 900.0) - 0.5) * 0.8, tape);
          ar = mix(ar, 0.86, tape);
          float fore = smoothstep(0.105 - aw, 0.105 + aw, zz);
          float t = (zz - 0.09) / 0.345;
          float bareK = 1.0;
          vec3 arm = uArm;
          if (uCut > 0.0) { bareK = 1.0 - smoothstep(uCut - 0.01, uCut + 0.01, t); arm = mix(uSleeveC, arm, bareK); }
          if (uTattoo > 0.5) arm = mix(arm, INK, tattooInk(ang / 6.2832 + 0.5, t, uTattoo) * 0.78 * bareK);
          a = mix(a, arm, fore);
          ah *= 1.0 - fore;
          ar = mix(ar, 0.6, fore);
          c = mix(c, a, inArm);
          gH = mix(gH, ah, inArm);
          gRough = mix(gRough, ar, inArm);
        }
        diffuseColor.rgb = min(c, vec3(0.86));             // white synthetic leather, not paper`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        // bump from the procedural height (three.js's perturbNormalArb, with the height in metres)
        vec2 dH = vec2(dFdx(gH), dFdy(gH)) * 1e-4;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1) * faceDirection;
        vec3 bn = abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2);
        if (dot(bn, bn) > 1e-20) normal = normalize(bn);
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float fr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += diffuseColor.rgb * pow(fr, 3.0) * 0.1; }`);
  };
  mat.customProgramCacheKey = () => `fp-glove-v6-${S}`;
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.add(bones[0]);
  mesh.bind(new THREE.Skeleton(bones));
  g.add(mesh);
  // pose: curls[0..3] (index .. pinky) and the thumb, 0 relaxed .. 1 a fist
  // (the left hand's axes are mirrored as axial vectors, so the same angle bends it the same way)
  const bend = (i, a) => bones[i].quaternion.setFromAxisAngle(flex[i], a);
  const pose = (curls, thumb) => {
    for (let f = 0; f < 4; f++) {
      const a = curls[f] * 1.15;
      bend(1 + f * 3, a); bend(2 + f * 3, a * 1.12); bend(3 + f * 3, a * 0.72);
    }
    bend(13, thumb * 0.3); bend(14, 0.1 + thumb * 0.45); bend(15, 0.15 + thumb * 0.6);
  };
  pose([0, 0, 0, 0], 0);
  g.userData = { pose, curls: [0, 0, 0, 0], mats: { mat } };
  return g;
}

function disposeObject(o) {
  o.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
}

const DESK_BALL_TILT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 0.3, 0));

export class UserPlayer {
  constructor(o) {
    this.scene = o.scene; this.camera = o.camera; this.rig = o.rig; this.input = o.input;
    this.renderer = o.renderer; this.humanoids = o.humanoids; this.audio = o.audio;
    this.app = o.app;
    this.body = { x: 0, z: 0 };
    this.vel = new THREE.Vector3();
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.runDir = new RunDir(); // VR: the way you run, which a look over your shoulder doesn't change
    this.runYaw = Math.PI;
    this.head = new THREE.Vector3();
    this.lastHead = null;
    this.locoVel = new THREE.Vector3();
    this.burst = new THREE.Vector3();
    this.jumpY = 0; this.vy = 0;
    this.stamina = 1;
    this.sprintLatch = false;
    this.pump = 0;            // how hard you're pumping your arms (avg hand speed vs your head, m/s)
    this.pumpPrev = { left: new THREE.Vector3(), right: new THREE.Vector3() };
    this.pumpHave = { left: false, right: false };
    this.hasBall = false;
    this.ballHand = 'right';
    this.moves = { spin: 0, juke: 0, truck: 0, stiff: 0, dive: 0, swat: 0, hit: 0, swim: 0 };
    this.cool = { spin: 0, juke: 0, truck: 0, stiff: 0, dive: 0, swat: 0, hit: 0, swim: 0 };
    // running a route (no ball): stems, fakes and cuts, and getting off a press corner's jam
    this.routeMoves = new RouteMoves();
    this.routeRunner = false;
    this.cutN = 0; this.lastCut = { dir: 0, sold: false, stem: false };
    this.jamT = 0; this.jamPX = 0; this.jamPZ = 0; // a press corner's hands on you: slowed and rerouted
    this.releaseNear = false; // (set by the play) a press corner is right on you at the snap
    this.pitch = 0;           // head pitch (radians, negative = looking down)
    this.swipe = { t: 0, x: 0, y: 0, z: 0 }; // a fast hand swing (VR swat)
    this.diveY = 0;
    this.stiffPos = { x: 0, z: 0 };
    this.jukeAlt = 1;
    this.wrap = null; this.wrapResult = null;
    this.tackled = false; this.fallT = 0;
    this.stumbleT = 0;
    this.throwEvent = null; this.handoffReq = false; this.handoffBuf = 0;
    this.fairCatch = false;
    this.standH = 1.6;
    this.headHist = [];
    this.snapTurnReady = true;
    this.desk = { yaw: 0, pitch: 0, charge: 0, charging: false };
    this.turning = 0; this.turnRate = 0; this.jumpStickReady = true;
    this.locoSpeed = 0;
    this.hike = false;
    this.events = [];
    this.bodySlot = -1;
    this.armed = { left: false, right: false };
    this.handsDesk = new THREE.Group();
    this.camera.add(this.handsDesk);
    this.gloves = {};
    this.buildGloves(0xffffff, 0xb57b52, 0xff5a1f);
  }

  // ---------- appearance ----------
  buildGloves(color, skin, sleeve, gear = null) {
    for (const k of ['left', 'right']) {
      const old = this.gloves[k];
      if (old) { if (old.parent) old.parent.remove(old); disposeObject(old); }
    }
    const G = gear || {};
    this.gloves.left = buildGlove(color, skin, sleeve, -1, { forearm: G.sleeveL, three: G.sleeve34, tattoo: G.tattoo, brand: G.brand, style: G.gloveStyle });
    this.gloves.right = buildGlove(color, skin, sleeve, 1, { forearm: G.sleeveR, three: G.sleeve34, tattoo: G.tattoo, brand: G.brand, style: G.gloveStyle });
    this.attachGloves();
  }

  attachGloves() {
    const xr = this.input.xr;
    for (const k of ['left', 'right']) {
      const g = this.gloves[k];
      const h = this.input.hands[k];
      if (xr && h.grip) { h.grip.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); }
      else {
        this.handsDesk.add(g);
        // palms in and a little down, so the back of the glove shows
        g.rotation.set(0.45, k === 'right' ? 0.25 : -0.25, k === 'right' ? 1.2 : -1.2);
      }
    }
    this.handsDesk.visible = !xr;
    this.fitDeskHands();
  }

  // Flat screens: keep both gloves inside the view, even on a phone held upright.
  fitDeskHands() {
    const cam = this.camera;
    const halfH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * 0.42, halfW = halfH * cam.aspect;
    const x = Math.min(0.24, halfW * 0.62);
    const y = cam.aspect < 1 ? -halfH * 0.9 : -0.235;
    for (const k of ['left', 'right']) {
      const g = this.gloves[k];
      if (g && g.parent === this.handsDesk) g.position.set(k === 'right' ? x : -x, y, -0.42);
    }
  }

  setAppearance(profile, team, skinHex, gloveHex) {
    this.profile = profile;
    this.team = team;
    const gear = gearColors(profile, team);
    this.buildGloves(gloveHex, skinHex, team.primary, gear);
    if (this.bodySlot < 0) this.bodySlot = this.humanoids.alloc(this);
    this.body = profileBody(profile);
    this.humanoids.setColors(this.bodySlot, { ...uniformColors(team), skin: skinHex, gloves: gloveHex, number: profile.number, build: this.body.build, ...gear });
    this.ballHand = profile.hand === 'left' ? 'left' : 'right';
  }

  // ---------- derived stats ----------
  get stats() { return (this.profile && this.profile.stats) || { speed: 80, agility: 80, strength: 80, power: 85, accuracy: 85, stamina: 75 }; }
  sprintSpeed() { return 5.8 + (this.stats.speed - 50) / 49 * 3.4; }

  // ---------- placement ----------
  headLocalYaw() {
    tv.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    return Math.atan2(-tv.x, -tv.z);
  }

  // Put your head at (x, z) facing `yaw` (0 = facing downfield, -Z). In VR the world turns
  // to match whichever way your head points right now.
  placeAt(x, z, yaw = 0) {
    this.homeYaw = yaw;
    const r = this.rig;
    const hl = this.camera.position;
    const desk = !this.input.xr;
    if (desk) { this.desk.yaw = yaw; r.rotation.y = yaw; }
    else r.rotation.y = yaw - this.headLocalYaw();
    tv.set(desk ? 0 : hl.x, 0, desk ? 0 : hl.z).applyAxisAngle(UP, r.rotation.y);
    r.position.set(x - tv.x, this.baseY(), z - tv.z);
    this.lastHead = null;
    this.locoVel.set(0, 0, 0); this.burst.set(0, 0, 0); this.vel.set(0, 0, 0);
    this.runDir.reset(yaw + Math.PI);
    this.jumpY = 0; this.vy = 0;
    this.wrap = null; this.wrapResult = null; this.tackled = false; this.fallT = 0; this.stumbleT = 0;
    this.throwEvent = null; this.handoffReq = false; this.handoffBuf = 0; this.fairCatch = false;
    for (const k in this.moves) this.moves[k] = 0;
    this.routeMoves.reset(); this.jamT = 0; this.releaseNear = false;
    this.body.x = x; this.body.z = z;
  }

  baseY() { return (this.app.settings.seated && this.input.xr) ? 0.5 : 0; }

  // ---------- ball API used by the play ----------
  giveBall(hand) {
    this.hasBall = true;
    if (hand) this.ballHand = hand;
    this.armed.left = this.armed.right = false;
    this.input.pulse(this.ballHand, 0.35, 50);
  }
  takeBall() { this.hasBall = false; }

  ballHandPos(out) {
    if (this.input.xr) {
      const h = this.input.hands[this.ballHand];
      const g = h.grip || this.gloves[this.ballHand];
      tv.set(this.ballHand === 'right' ? -0.045 : 0.045, -0.01, -0.03);
      return out.copy(tv).applyMatrix4(g.matrixWorld);
    }
    this.camera.updateMatrixWorld();
    return out.set(0.2, -0.24, -0.46).applyMatrix4(this.camera.matrixWorld);
  }

  // Ball pose for rendering while you hold it
  poseBall(ballMesh) {
    if (this.input.xr) {
      const h = this.input.hands[this.ballHand];
      if (!h.grip) return;
      this.ballHandPos(ballMesh.position);
      h.grip.getWorldQuaternion(tq);
      ballMesh.quaternion.copy(tq);
    } else {
      this.ballHandPos(ballMesh.position);
      this.camera.getWorldQuaternion(tq);
      ballMesh.quaternion.copy(tq).multiply(DESK_BALL_TILT);
    }
  }

  ballExtended() {
    if (!this.input.xr) return false;
    const h = this.input.hands[this.ballHand];
    return Math.hypot(h.pos.x - this.head.x, h.pos.z - this.head.z) > 0.38;
  }

  consumeThrow() { const t = this.throwEvent; this.throwEvent = null; return t; }
  consumeHandoff() { const h = this.handoffReq; this.handoffReq = false; return h; }

  tryCatch(ball) {
    if (this.hasBall) return false;
    if (this.input.xr) {
      let best = null, bd = 1e9;
      for (const k of ['left', 'right']) {
        const h = this.input.hands[k];
        if (!h.connected) continue;
        const d = h.pos.distanceTo(ball.pos);
        const r = h.held('grip') || h.held('trigger') ? 0.42 : 0.32;
        if (d < r && d < bd) { bd = d; best = k; }
      }
      if (!best) {
        tv.set(this.head.x + this.fwd.x * 0.15, this.head.y - 0.45, this.head.z + this.fwd.z * 0.15);
        if (tv.distanceTo(ball.pos) < 0.55) best = this.profile && this.profile.hand === 'left' ? 'left' : 'right';
      }
      if (best) { this.ballHand = best; this.input.pulse(best, 0.8, 90); return true; }
      return false;
    }
    tv.copy(this.head);
    return tv.distanceTo(ball.pos) < 1.6;
  }

  kneeling() {
    if (this.input.xr) return this.camera.position.y < this.standH * 0.6;
    return this.input.key('KeyK');
  }

  // ---------- tackles ----------
  // odds: the chance that filling the meter breaks the tackle (he can still hold on)
  beginWrap(need, window, nx, nz, odds = 0.5) {
    this.wrap = { need, have: 0, t: 0, window, nx, nz, odds };
    this.wrapResult = null;
    this.input.pulseBoth(1.0, 120);
    this.events.push('wrap');
  }
  addWrapLoad(x) { if (this.wrap) { this.wrap.need += x; this.wrap.window = Math.max(0.3, this.wrap.window - 0.15); this.wrap.odds *= 0.45; } }
  consumeWrapResult() { const r = this.wrapResult; this.wrapResult = null; return r; }
  isWrapped() { return !!this.wrap; }
  isDown() { return this.tackled; }
  moveActive(n) { return this.moves[n] > 0; }
  airborne() { return this.jumpY > 0.22; }
  stiffArmAt() { return this.moves.stiff > 0 ? this.stiffPos : null; }
  stumble(t) { this.stumbleT = Math.max(this.stumbleT, t); }
  // a press corner's jam: slowed for t seconds and pushed along (px, pz) m/s
  jam(t, px, pz) { this.jamT = Math.max(this.jamT, t); this.jamPX = px; this.jamPZ = pz; }
  speedNow() { return Math.hypot(this.vel.x, this.vel.z); }
  gripping() {
    if (this.input.xr) return this.input.hands.left.held('grip') || this.input.hands.right.held('grip');
    return this.input.mouse.right;
  }
  // Tackle style right now: a dive, a wrap-up (grips / R), a big hit (head down at speed or the
  // hit stick), or a plain form tackle.
  tackleStyle() {
    if (this.moves.dive > 0 || (this.cool.dive > 1.2)) return 'dive';
    if (this.gripping() || this.wrapHold > 0) return 'wrap';
    if ((this.moves.hit > 0 || this.pitch < -0.33) && this.speedNow() > 3.4) return 'big';
    return 'form';
  }
  swatting() { return this.moves.swat > 0 || this.swipe.t > 0; }
  // VR: a hard hand swing marks where your hand is for a moment, to knock the ball away
  detectSwipe(L, R) {
    for (const h of [L, R]) {
      if (!h.connected || h.hist.length < 2) continue;
      const a = h.hist[h.hist.length - 1], b = h.hist[h.hist.length - 2];
      const sp = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / Math.max(1e-3, a.t - b.t);
      if (sp > 3.4) { this.swipe.t = 0.14; this.swipe.x = h.pos.x; this.swipe.y = h.pos.y; this.swipe.z = h.pos.z; }
    }
  }
  goDown() { this.tackled = true; this.fallT = 0; this.wrap = null; this.input.pulseBoth(1, 200); }

  // ---------- moves ----------
  doMove(name, dir = 0) {
    if (this.cool[name] > 0 || this.tackled) return false;
    const ag = this.stats.agility / 100;
    if (name === 'juke') {
      const side = dir || (this.jukeAlt = -this.jukeAlt);
      const rx = -this.fwd.z, rz = this.fwd.x; // right vector
      // running a route it's a jab step: a short one, a fake to break off the other way
      const p = (3.2 + ag * 2.6) * (this.routeRunner ? 0.5 : 1);
      if (this.routeRunner) { this.routeMoves.fake(side); this.fakeWX = rx * side; }
      this.burst.set(rx * side * p, 0, rz * side * p);
      this.moves.juke = 0.45; this.cool.juke = 0.75;
      this.input.pulse(side > 0 ? 'right' : 'left', 0.6, 60);
    } else if (name === 'spin') {
      this.moves.spin = 0.5 + ag * 0.15; this.cool.spin = 1.0;
      this.burst.set(this.fwd.x * 1.5, 0, this.fwd.z * 1.5);
      this.input.pulseBoth(0.4, 80);
    } else if (name === 'truck') {
      this.moves.truck = 0.7; this.cool.truck = 1.1;
      this.input.pulseBoth(0.5, 60);
    } else if (name === 'stiff') {
      this.moves.stiff = 0.4; this.cool.stiff = 0.8;
    } else if (name === 'dive') {
      // lay out: a big lunge forward, then you're on the turf for a beat
      const p = 4.6 + ag * 2.2;
      this.burst.set(this.fwd.x * p, 0, this.fwd.z * p);
      this.moves.dive = 0.5; this.cool.dive = 1.7; this.stumbleT = 1.2;
      this.input.pulseBoth(0.6, 90);
    } else if (name === 'swim') {
      // swim release: an arm up and over the press corner's hands
      this.moves.swim = 0.4; this.cool.swim = 0.7;
      this.input.pulseBoth(0.5, 50);
    } else if (name === 'swat') {
      this.moves.swat = 0.42; this.cool.swat = 0.55;
      this.input.pulse('right', 0.5, 50);
    } else if (name === 'hit') {
      // hit stick: drop your head and explode through him
      this.moves.hit = 0.65; this.cool.hit = 1.2;
      this.burst.set(this.fwd.x * 2.4, 0, this.fwd.z * 2.4);
      this.input.pulseBoth(0.4, 60);
    }
    this.events.push(name);
    return true;
  }

  // ---------- per-frame ----------
  update(dt, ctx, ballMesh) {
    const input = this.input;
    const xr = input.xr;
    const cam = this.camera;
    const st = this.stats;
    for (const k in this.moves) this.moves[k] = Math.max(0, this.moves[k] - dt);
    for (const k in this.cool) this.cool[k] = Math.max(0, this.cool[k] - dt);
    this.stumbleT = Math.max(0, this.stumbleT - dt);
    this.jamT = Math.max(0, this.jamT - dt);
    // running a route without the ball (cuts and releases), not carrying it or chasing it
    this.routeRunner = !!(ctx.route && ctx.live && !this.hasBall && !ctx.tackler);
    this.wrapHold = Math.max(0, (this.wrapHold || 0) - dt);

    // --- head tracking ---
    cam.updateMatrixWorld();
    cam.getWorldPosition(this.head);
    cam.getWorldQuaternion(tq);
    tv.set(0, 0, -1).applyQuaternion(tq);
    this.pitch = Math.asin(clamp(tv.y, -1, 1));
    tv.y = 0;
    if (tv.lengthSq() > 1e-4) this.fwd.copy(tv.normalize());
    this.body.x = this.head.x; this.body.z = this.head.z;
    if (this.lastHead) {
      tv.subVectors(this.head, this.lastHead).divideScalar(Math.max(dt, 1e-3));
      this.vel.x += (tv.x - this.vel.x) * Math.min(1, dt * 10);
      this.vel.z += (tv.z - this.vel.z) * Math.min(1, dt * 10);
    }
    this.lastHead = (this.lastHead || new THREE.Vector3()).copy(this.head);
    const hl = cam.position;
    const lyaw = this.headLocalYaw();
    this.headHist.push({ t: input.time, x: hl.x, y: hl.y, z: hl.z, yaw: lyaw });
    while (this.headHist.length > 2 && input.time - this.headHist[0].t > 0.3) this.headHist.shift();
    if (xr) { this.standH = Math.max(this.standH - dt * 0.002, hl.y, 1.0); }

    const L = input.hands.left, R = input.hands.right;
    const canMove = ctx.canMove && !this.tackled;

    // --- desktop look ---
    if (!xr) {
      if (input.mouse.locked || input.touchMode) {
        this.desk.yaw -= input.mouse.dx * 0.0022;
        this.desk.pitch = clamp(this.desk.pitch - input.mouse.dy * 0.0022, -1.3, 1.3);
      }
      if (input.key('ArrowLeft')) this.desk.yaw += dt * 2.2;
      if (input.key('ArrowRight')) this.desk.yaw -= dt * 2.2;
      this.rig.rotation.y = this.desk.yaw;
      const eye = 1.72 * ((this.profile && this.profile.heightCm) || 188) / 188;
      cam.position.set(0, eye - (this.tackled ? 0 : 0), 0);
      cam.rotation.set(this.desk.pitch, 0, 0, 'YXZ');
    }

    // --- turning (VR) ---
    this.turning = 0;
    const mode = this.app.settings.turn;
    const smooth = mode === 'smooth' || mode === 'smoothFast';
    if (xr && ctx.canTurn !== false) {
      const sx = R.axes.x;
      if (smooth) {
        // Seamless turn: a small deadzone, a curve that gives fine control near the centre,
        // and the rate eased in and out over ~0.1 s so turns never start or stop with a jolt.
        const max = mode === 'smoothFast' ? 4.0 : 2.6; // rad/s at full tilt (230° / 150° a second)
        const m = Math.max(0, (Math.abs(sx) - 0.1) / 0.9);
        const want = -Math.sign(sx) * max * Math.pow(m, 1.5);
        this.turnRate += (want - this.turnRate) * Math.min(1, dt * 14);
        if (Math.abs(this.turnRate) < 0.002 && want === 0) this.turnRate = 0;
        if (this.turnRate) this.rotateAroundHead(this.turnRate * dt);
        this.turning = Math.min(1, Math.abs(this.turnRate) / max);
      } else {
        const ang = mode === 'snap30' ? Math.PI / 6 : Math.PI / 4;
        if (this.snapTurnReady && Math.abs(sx) > 0.75) { this.rotateAroundHead(-Math.sign(sx) * ang); this.snapTurnReady = false; this.turning = 1; }
        if (Math.abs(sx) < 0.3) this.snapTurnReady = true;
      }
    } else this.turnRate = 0;

    // --- locomotion ---
    let mx = 0, my = 0, sprint = false;
    if (xr) {
      mx = L.axes.x; my = L.axes.y;
      // sprint: hold the left trigger (unless that hand is holding the ball), or click the stick
      // in (it stays on until you ease off the stick)
      const tilt = Math.hypot(mx, my);
      if (L.pressed('stick')) this.sprintLatch = !this.sprintLatch;
      if (tilt < 0.45) this.sprintLatch = false;
      sprint = this.sprintLatch || (L.held('trigger') && !(this.hasBall && this.ballHand === 'left'));
      // arm pump: run like you really run. How fast your hands swing (relative to your head,
      // so leaning and turning don't count) sets your speed, from a jog up to a full sprint.
      const hl = this.camera.position;
      let sum = 0, n = 0;
      for (const h of [L, R]) {
        if (!h.connected) { this.pumpHave[h.name] = false; continue; }
        const pv = this.pumpPrev[h.name];
        tv.set(h.lpos.x - hl.x, h.lpos.y - hl.y, h.lpos.z - hl.z);
        if (this.pumpHave[h.name] && dt > 0) { sum += Math.min(5, tv.distanceTo(pv) / dt); n++; }
        pv.copy(tv); this.pumpHave[h.name] = true;
      }
      this.pump += ((n ? sum / n : 0) - this.pump) * (1 - Math.exp(-dt * 4));
    } else {
      if (input.key('KeyW')) my -= 1; if (input.key('KeyS')) my += 1;
      if (input.key('KeyA')) mx -= 1; if (input.key('KeyD')) mx += 1;
      sprint = input.key('ShiftLeft') || input.key('ShiftRight');
      // phone joystick (analog); pushing it to the rim sprints
      if (input.move.active) { mx += input.move.x; my += input.move.y; sprint = sprint || input.move.sprint; }
    }
    const mag = Math.min(1, Math.hypot(mx, my));
    const dead = mag < 0.12;
    // speed follows how far you tilt the stick: a nudge walks, half way jogs, all the way runs.
    // Sprinting (stick click / Shift / the rim of the phone stick) only adds speed near full tilt.
    const tiltK = Math.min(1, Math.max(0, (mag - 0.12) / 0.8));
    const pace = dead ? 0 : Math.max(0.16, tiltK ** 1.4);
    // direction basis: head (default) or left controller
    let bx = this.fwd.x, bz = this.fwd.z;
    const headYaw = Math.atan2(bx, bz);
    if (xr && this.app.settings.moveDir === 'hand' && L.connected) {
      L.ray.getWorldQuaternion(tq); tv.set(0, 0, -1).applyQuaternion(tq); tv.y = 0;
      if (tv.lengthSq() > 1e-4) { tv.normalize(); bx = tv.x; bz = tv.z; }
      this.runDir.reset(headYaw);
    } else if (xr) {
      // head steering, but a look back over your shoulder (for the ball, at the QB) keeps your line
      const running = !dead && mag > 0.3 && Math.hypot(this.locoVel.x, this.locoVel.z) > 2.2;
      const y = this.runDir.update(dt, headYaw, running);
      bx = Math.sin(y); bz = Math.cos(y);
    }
    this.runYaw = Math.atan2(bx, bz);
    this.lookingBack = this.runDir.locked;
    const rx = -bz, rz = bx;
    const fresh = this.stamina > 0.05, vmax = this.sprintSpeed();
    const armSwing = xr && this.app.settings.armSwing !== false;
    const canSprint = sprint && fresh;
    const sprintK = canSprint ? Math.min(1, Math.max(0, (tiltK - 0.6) / 0.35)) : 0;
    const runK = armSwing ? 0.5 : 0.68; // full tilt without sprinting: a run (a jog with arm swing on)
    let top = vmax * (runK * pace + (1 - runK * pace) * sprintK * sprintK * (3 - 2 * sprintK));
    // pumping your arms: about 0.6 m/s of hand speed is a jog, 2.6 m/s and up a flat-out sprint
    this.armK = armSwing ? Math.min(1, Math.max(0, (this.pump - 0.6) / 2.0)) : 0;
    if (this.armK > 0 && tiltK > 0.25) top = Math.max(top, vmax * (0.45 + 0.55 * this.armK) * Math.min(1, tiltK / 0.6) * (fresh ? 1 : 0.7));
    if (this.hasBall && !canSprint && this.armK < 0.5) top *= 0.95;
    this.sprinting = top > vmax * 0.82;
    if (this.wrap) top = 0.5;
    if (this.stumbleT > 0) top *= 0.5;
    const jammed = this.jamT > 0;
    if (jammed) top *= 0.28; // his hands are on you
    if (!canMove) top = 0;
    const ml = Math.max(1e-6, Math.hypot(mx, my));
    let tx = dead ? 0 : (bx * -my + rx * mx) / ml * top;
    let tz = dead ? 0 : (bz * -my + rz * mx) / ml * top;
    if (jammed && canMove) { tx += this.jamPX; tz += this.jamPZ; }
    let acc = (5 + st.agility / 100 * 7) * (this.stumbleT > 0 ? 0.4 : 1);
    // planting to cut: you can stop and redirect harder than you can speed up
    const vs = Math.hypot(this.locoVel.x, this.locoVel.z), ts = Math.hypot(tx, tz);
    if (vs > 3 && ts > 0.5 && (tx * this.locoVel.x + tz * this.locoVel.z) / (vs * ts) < 0.3) acc *= 1.5;
    // route running: a hard cut out of a straight stem bursts out of the break
    if (this.routeRunner && canMove) {
      const ev = this.routeMoves.update(dt, vs, Math.atan2(this.locoVel.x, this.locoVel.z), Math.atan2(tx, tz), !dead && ts > 0.5);
      if (ev) {
        const p = ev.stem ? 1.4 + st.agility / 100 * 1.4 + (ev.sold ? 0.9 : 0) : 0.5;
        this.burst.x += tx / ts * p; this.burst.z += tz / ts * p;
        this.cutN++; this.lastCut.dir = ev.dir; this.lastCut.sold = ev.sold; this.lastCut.stem = ev.stem;
        this.input.pulseBoth(ev.sold ? 0.55 : 0.3, 35);
        this.events.push('cut');
      }
    } else this.routeMoves.reset();
    const dvx = tx - this.locoVel.x, dvz = tz - this.locoVel.z, dv = Math.hypot(dvx, dvz);
    const k = dv > acc * dt ? (acc * dt) / dv : 1;
    this.locoVel.x += dvx * k; this.locoVel.z += dvz * k;
    // stamina
    const moving = Math.hypot(this.locoVel.x, this.locoVel.z) > 3;
    if (this.sprinting && moving && canMove) this.stamina = Math.max(0, this.stamina - dt * (0.09 + (99 - st.stamina) / 49 * 0.16) * (this.staminaMul || 1));
    else this.stamina = Math.min(1, this.stamina + dt * 0.18);
    this.burst.multiplyScalar(Math.pow(0.002, dt));
    if (!canMove) this.burst.set(0, 0, 0);
    this.rig.position.x += (this.locoVel.x + this.burst.x) * dt;
    this.rig.position.z += (this.locoVel.z + this.burst.z) * dt;
    this.locoSpeed = Math.hypot(this.locoVel.x, this.locoVel.z) + this.burst.length();

    // --- jumping: flick the right stick up (VR) or V. A / Space call for the ball instead. ---
    let jumpPressed = false;
    if (xr) {
      const sy = R.axes.y, up = sy < -0.7 && Math.abs(sy) > Math.abs(R.axes.x) * 1.4;
      jumpPressed = up && this.jumpStickReady;
      if (up) this.jumpStickReady = false; else if (sy > -0.3) this.jumpStickReady = true;
    } else jumpPressed = input.keyPressed('KeyV');
    if (ctx.canCall && (xr ? R.pressed('a') : input.keyPressed('Space'))) this.events.push('callBall');
    if (ctx.canJump && jumpPressed && this.jumpY <= 0.001 && !this.wrap && canMove) {
      this.vy = 3.1 + st.agility / 100 * 1.0;
      this.events.push('jump');
    }
    if (this.jumpY > 0 || this.vy > 0) {
      this.vy -= 9.81 * dt; this.jumpY += this.vy * dt;
      if (this.jumpY <= 0) { this.jumpY = 0; this.vy = 0; }
    }
    // tackled: drop toward the turf
    if (this.tackled) this.fallT = Math.min(1, this.fallT + dt * 3);
    // laying out on a dive takes you down toward the turf for a beat
    const diveTo = this.moves.dive > 0 ? 0.42 : this.cool.dive > 0.9 ? 0.42 : 0;
    this.diveY += (diveTo - this.diveY) * Math.min(1, dt * (diveTo ? 9 : 4));
    this.rig.position.y = this.baseY() + this.jumpY - (this.tackled ? 0.45 * Math.sin(this.fallT * Math.PI / 2) : 0) - (this.tackled ? 0 : this.diveY);

    // --- moves (buttons + physical gestures) ---
    this.swipe.t = Math.max(0, this.swipe.t - dt);
    if (ctx.live && canMove && ctx.tackler && !this.hasBall && !ctx.engaged) {
      // defense: A / Q dives, B / E swats the ball, the right stick / F lowers your head for a big hit
      if (xr) {
        if (L.pressed('a')) this.doMove('dive');
        if (R.pressed('b')) this.doMove('swat');
        if (R.pressed('stick')) this.doMove('hit');
        this.detectSwipe(L, R);
      } else {
        if (input.keyPressed('KeyQ')) this.doMove('dive');
        if (input.keyPressed('KeyE')) this.doMove('swat');
        if (input.keyPressed('KeyF')) this.doMove('hit');
        if (input.keyPressed('KeyR')) this.wrapHold = 0.8;
      }
    } else if (ctx.live && canMove) {
      if (xr) {
        if (L.pressed('a')) this.doMove('juke', Math.abs(L.axes.x) > 0.3 ? Math.sign(L.axes.x) : 0);
        if (R.pressed('b')) this.doMove('spin');
        if (R.pressed('stick')) this.doMove('truck');
        this.detectGestures();
      } else {
        const stickX = input.move.active && Math.abs(input.move.x) > 0.3 ? Math.sign(input.move.x) : 0;
        if (input.keyPressed('KeyQ')) this.doMove('juke', input.key('KeyA') ? -1 : input.key('KeyD') ? 1 : stickX);
        if (input.keyPressed('KeyE')) this.doMove('spin');
        if (input.keyPressed('KeyF')) this.doMove('truck');
        if (input.keyPressed('KeyR') && this.routeRunner) this.doMove('swim');
        else if (input.keyPressed('KeyR') && this.doMove('stiff')) { this.stiffPos.x = this.head.x + this.fwd.x * 0.8; this.stiffPos.z = this.head.z + this.fwd.z * 0.8; }
      }
    }
    // flat screens: a tap of H / PITCH stays good for half a second, so you can tap it as
    // the back comes toward you instead of on the exact frame he's beside you
    if (!xr && input.keyPressed('KeyH')) this.handoffBuf = 0.5;
    if (this.handoffBuf > 0) { this.handoffBuf -= dt; this.handoffReq = true; }
    if (!xr && input.keyPressed('KeyC')) this.fairCatch = true;
    if (xr && ctx.live && !this.hasBall && (L.pos.y > this.head.y + 0.12 || R.pos.y > this.head.y + 0.12)) this.fairCatch = true;

    // --- break-the-sack ---
    if (this.wrap) {
      const w = this.wrap;
      w.t += dt;
      let e = 0;
      if (xr) {
        for (const h of [L, R]) {
          if (h.hist.length < 2) continue;
          const a = h.hist[h.hist.length - 1], b = h.hist[h.hist.length - 2];
          const s = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / Math.max(1e-3, a.t - b.t);
          e += Math.max(0, s - 1.0) * dt * 0.5;
          for (const btn of ['a', 'b', 'trigger']) if (h.pressed(btn)) e += 0.1;
        }
      } else {
        if (input.keyPressed('Space') || input.keyPressed('KeyV')) e += 0.2;
        e += (Math.abs(input.mouse.dx) + Math.abs(input.mouse.dy)) * 0.0005;
      }
      w.have += e * (0.6 + st.strength / 100 * 0.8);
      if (w.have >= w.need) {
        // the meter is full: the harder and faster you fought, the better your odds, but he can
        // still hang on
        const odds = Math.min(0.7, w.odds * (1.15 - 0.45 * w.t / w.window));
        if (Math.random() < odds) {
          this.wrap = null; this.wrapResult = 'free'; this.stumbleT = 0.3;
          this.input.pulseBoth(0.9, 150);
          if (this.profile) this.profile.career.brokenSacks++;
        } else { this.wrapResult = 'down'; this.events.push('held'); this.goDown(); }
      } else if (w.t >= w.window) {
        this.wrapResult = 'down'; this.goDown();
      } else if (xr && Math.random() < 0.3) this.input.pulseBoth(0.25, 30);
    }

    // --- ball: hold / swap / throw ---
    if (this.hasBall) {
      if (xr) this.updateVRThrow(L, R, ctx);
      else this.updateDeskThrow(dt, ctx);
      if (ballMesh) this.poseBall(ballMesh);
    } else this.desk.charging = false;

    // gloves curl when gripping
    for (const k of ['left', 'right']) {
      const g = this.gloves[k];
      const h = input.hands[k];
      // wrap the ball when carrying it; otherwise follow the grip button (relaxed, never ruler-straight)
      const holding = this.hasBall && k === this.ballHand;
      const curl = holding ? 0.52 : xr ? (h.held('grip') ? 1 : 0.14) : 0.16;
      const ease = Math.min(1, dt * 18), cs = g.userData.curls;
      for (let i = 0; i < 4; i++) cs[i] += (Math.min(1, curl * (0.92 + i * 0.07) + (holding ? i * 0.04 : 0)) - cs[i]) * ease;
      g.userData.pose(cs, curl);
    }

    this.renderBody(dt);
  }

  // VR: turn the world so the way you're looking right now becomes "forward" for this
  // spot (downfield at the line). Hold Y, use the pause menu, or the headset's own recenter.
  recenter() {
    if (!this.input.xr) return;
    this.head.setFromMatrixPosition(this.camera.matrixWorld);
    const cur = this.rig.rotation.y + this.headLocalYaw();
    const d = Math.atan2(Math.sin((this.homeYaw || 0) - cur), Math.cos((this.homeYaw || 0) - cur));
    this.rotateAroundHead(d);
    this.rig.updateMatrixWorld(true);
    this.lastHead = null;
  }

  rotateAroundHead(a) {
    const r = this.rig;
    tv.subVectors(r.position, this.head); tv.y = 0;
    tv.applyAxisAngle(UP, a);
    r.position.x = this.head.x + tv.x; r.position.z = this.head.z + tv.z;
    r.rotation.y += a;
    this.runDir.rotate(a);
  }

  detectGestures() {
    const H = this.headHist;
    if (H.length < 4) return;
    const now = H[H.length - 1];
    // samples in the last 0.12 s
    const recent = H.filter((p) => now.t - p.t <= 0.12);
    if (recent.length >= 3) {
      const v = regressVelocity(recent);
      // lateral speed relative to head facing (rig space)
      const rx = Math.cos(now.yaw), rz = -Math.sin(now.yaw);
      const lat = v.x * rx + v.z * rz;
      // (running a route, a lighter lean is a jab step)
      if (Math.abs(lat) > (this.routeRunner ? 1.15 : 1.35) && this.doMove('juke', Math.sign(lat))) { /* physical juke */ }
      const first = recent[0];
      const yawRate = angleWrap(now.yaw - first.yaw) / Math.max(1e-3, now.t - first.t);
      // a fast whip of the head spins you, but not running a route: that's a look back at the QB
      if (Math.abs(yawRate) > 4.2 && !this.routeRunner) this.doMove('spin');
    }
    // swim release: with a press corner on you, an arm swung up and over his hands
    if (this.routeRunner && this.releaseNear) {
      for (const h of [this.input.hands.left, this.input.hands.right]) {
        const n = h.hist.length;
        if (!h.connected || n < 3) continue;
        const a = h.hist[n - 1], b = h.hist[n - 3];
        const s = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / Math.max(1e-3, a.t - b.t);
        if (s > 2.4 && h.pos.y > this.head.y - 0.12 && this.doMove('swim')) break;
      }
    }
    // duck + run = truck stance
    if (this.camera.position.y < this.standH - 0.28 && Math.hypot(this.locoVel.x, this.locoVel.z) > 3) this.doMove('truck');
    // stiff arm: free hand punched forward
    if (this.hasBall) {
      const free = this.ballHand === 'right' ? this.input.hands.left : this.input.hands.right;
      if (free.connected && free.hist.length > 3) {
        const v = regressVelocity(free.hist.filter((p) => now.t - p.t <= 0.08));
        // rig-space head forward
        const fx = -Math.sin(now.yaw), fz = -Math.cos(now.yaw);
        const fwdSpeed = v.x * fx + v.z * fz;
        const reach = (free.lpos.x - now.x) * fx + (free.lpos.z - now.z) * fz;
        if (fwdSpeed > 2.0 && reach > 0.3 && this.doMove('stiff')) {
          this.stiffPos.x = free.pos.x; this.stiffPos.z = free.pos.z;
          this.input.pulse(free.name, 0.7, 70);
        }
      }
    }
  }

  updateVRThrow(L, R, ctx) {
    const hand = this.input.hands[this.ballHand];
    const other = this.ballHand === 'right' ? L : R;
    // swap hands: grab it with the other hand
    if (other.pressed('grip') && other.pos.distanceTo(this.ballHandPos(tv2)) < 0.25) {
      this.ballHand = other.name; this.armed[other.name] = true;
      this.input.pulse(other.name, 0.4, 40);
      return;
    }
    if (hand.held('grip') || hand.held('trigger')) this.armed[hand.name] = true;
    const releasedBtn = (hand.released('grip') && !hand.held('trigger')) || (hand.released('trigger') && !hand.held('grip'));
    if (!(this.armed[hand.name] && releasedBtn)) return;
    this.armed[hand.name] = false;
    // release velocity: regression over ~90 ms, boosted by the peak speed in the last 120 ms
    const t = this.input.time;
    const win = hand.hist.filter((p) => t - p.t <= 0.09);
    const vr = regressVelocity(win.length >= 3 ? win : hand.hist.slice(-4));
    let peak = 0;
    const hs = hand.hist.filter((p) => t - p.t <= 0.13);
    for (let i = 1; i < hs.length; i++) {
      const a = hs[i], b = hs[i - 1];
      peak = Math.max(peak, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / Math.max(1e-3, a.t - b.t));
    }
    const vLocal = new THREE.Vector3(vr.x, vr.y, vr.z); // own vector: helpers below reuse the scratch temps
    // Quest measures the controller's velocity itself, which is far steadier than fitting
    // positions: take its direction over the last few frames and its peak speed.
    const lvs = hand.hist.filter((p) => p.lvx !== undefined && t - p.t <= 0.1);
    if (lvs.length >= 2) {
      const tail = lvs.slice(-3);
      const d = new THREE.Vector3();
      for (const p of tail) d.x += p.lvx, d.y += p.lvy, d.z += p.lvz;
      let pk = 0;
      for (const p of lvs) pk = Math.max(pk, Math.hypot(p.lvx, p.lvy, p.lvz));
      if (d.lengthSq() > 1e-4 && pk > 1) { vLocal.copy(d.normalize()).multiplyScalar(pk); peak = Math.max(peak, pk); }
    }
    const sp = vLocal.length();
    if (sp > 1e-3) vLocal.multiplyScalar(Math.max(sp, peak * 0.85) / sp);
    vLocal.applyQuaternion(this.rig.quaternion);
    if (vLocal.length() < 2.8) {
      // soft release = handoff / pitch intent, keep the ball otherwise
      this.handoffReq = true;
      return;
    }
    if (!ctx.canThrow) return;
    const pos = this.ballHandPos(new THREE.Vector3());
    // you look where you throw: the play pulls the throw a little toward your gaze
    tv2.set(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(tq));
    const gazeYaw = Math.atan2(tv2.x, tv2.z);
    this.throwEvent = { pos, vel: vLocal, gazeYaw, addVel: new THREE.Vector3(this.locoVel.x, 0, this.locoVel.z), duress: !!this.wrap, hand: hand.name };
    this.hasBall = false;
    this.input.pulse(hand.name, 0.6, 50);
    this.events.push('throw');
  }

  updateDeskThrow(dt, ctx) {
    const m = this.input;
    const pw = document.getElementById('power');
    if (m.mousePressed() && (m.mouse.locked || m.touchMode)) { this.desk.charging = true; this.desk.charge = 0; }
    if (this.desk.charging) {
      this.desk.charge = Math.min(1, this.desk.charge + dt / 1.1);
      if (pw) { pw.style.display = 'block'; pw.firstElementChild.style.width = (this.desk.charge * 100) + '%'; }
      if (m.mouseReleased()) {
        this.desk.charging = false;
        if (pw) pw.style.display = 'none';
        if (!ctx.canThrow) return;
        const cam = this.camera;
        cam.getWorldQuaternion(tq);
        const pos = this.ballHandPos(new THREE.Vector3());
        // aim from the ball (not your eye) at a point far down the crosshair, so the ball
        // goes where the crosshair points, then add a little loft
        const look = new THREE.Vector3(0, 0, -1).applyQuaternion(tq);
        const far = cam.getWorldPosition(new THREE.Vector3()).addScaledVector(look, 35);
        const dir = far.sub(pos).normalize();
        dir.y += 0.12; dir.normalize();
        const st = this.stats;
        const maxV = 17 + 10 * (st.power - 50) / 49;
        const speed = 8 + (maxV - 8) * this.desk.charge;
        this.throwEvent = { pos, vel: dir.multiplyScalar(speed), preScaled: true, addVel: new THREE.Vector3(this.locoVel.x, 0, this.locoVel.z), duress: !!this.wrap, hand: 'right' };
        this.hasBall = false;
        this.events.push('throw');
      }
    } else if (pw) pw.style.display = 'none';
  }

  renderBody(dt) {
    if (this.bodySlot < 0) return;
    const show = this.app.settings.showBody && this.input.xr && !this.hideBody;
    // in the sun you see your own shadow run with you, even with your body hidden
    const shadowOnly = !show && !this.hideBody && this.humanoids.sunOn;
    this.humanoids.setShadowOnly(this.bodySlot, shadowOnly);
    if (!show && !shadowOnly) { this.humanoids.hideSlot(this.bodySlot); return; }
    // Fit the body to your real standing eye height: shoulder pads ~28 cm below the eyes.
    const scale = clamp(this.standH / BODY.eye, 0.7, 1.25);
    // your body faces where you run; your head turns on top of it
    const yaw = this.locoSpeed > 2 ? this.runYaw : Math.atan2(this.fwd.x, this.fwd.z);
    const sink = Math.min(0, this.camera.position.y - this.standH) + (this.rig.position.y);
    this._t = (this._t || 0) + dt;
    // the body sits behind your head along the way it faces (not the way you look: a look back
    // over your shoulder mustn't swing your body out in front of you)
    const a = this._bodyA || (this._bodyA = { x: 0.5, y: 0.5, z: 0.5, yaw: 0.5, speed: 0.5, vx: 0.5, vz: 0.5, mode: 'run', t: 0.5, dt: 0.5, scale: 1.5, width: 1.5, hideHead: true, hideArms: true });
    a.x = this.head.x - Math.sin(yaw) * 0.26; a.y = sink; a.z = this.head.z - Math.cos(yaw) * 0.26; a.yaw = yaw;
    a.speed = this.speedNow(); a.vx = this.locoVel.x; a.vz = this.locoVel.z; a.mode = this.hasBall ? 'carry' : 'run';
    a.t = this._t; a.dt = dt; a.scale = scale; a.width = this.body ? this.body.width : 1;
    a.hideHead = a.hideArms = !shadowOnly; // the shadow has a head and arms
    this.humanoids.setPose(this.bodySlot, animPose(a, this._pose || (this._pose = {})));
  }
}
