import * as THREE from 'three';
import { matter } from './look';
import { clamp, noise2, smoothstep } from '../sim/rng';
import { CELLS, HALF, N, RIM_H, WORLD_R } from '../sim/terrain';
import type { Rect } from '../sim/types';
import type { World } from '../sim/world';
import { Geo, NOISE_GLSL, snowy } from './geo';
import { BUMP_GLSL, LOOK, SKIN, TEX } from './look';

const C = (h: string) => new THREE.Color(h);
const PAL = {
  grass: C('#9cb06a'), lush: C('#75924f'), dry: C('#b7bd74'), sand: C('#efdcaa'), wet: C('#c9ad78'), bed: C('#b5a67a'), deep: C('#5d7a74'),
  rock: C('#958b7f'), rockDark: C('#6d655e'), soil: C('#8c6544'), snow: C('#f4f6f7'), meadow: C('#a9b94f'),
};
const CHUNK = 32, CHUNKS = CELLS / CHUNK, SIDE = CHUNK + 1;

/** Ground, sea and the rock the island floats on. Reads the simulation's heightfield; owns no land data. */
export class LandView {
  readonly group = new THREE.Group();
  private chunks: THREE.Mesh[] = [];
  private stale = new Set<number>();
  private heightTex: THREE.DataTexture;
  private water: THREE.ShaderMaterial;
  private wall: THREE.ShaderMaterial;
  private tmp = new THREE.Color();

  constructor(private world: World) {
    const mat = matter({ vertexColors: true });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLand;${NOISE_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float n1 = vnoise(vLand.xz * 0.55), n2 = vnoise(vLand.xz * 2.7);
          diffuseColor.rgb *= 0.9 + 0.13 * n1 + 0.09 * n2;`);
    };
    if (LOOK.rich) ground(mat);
    snowy(mat, 'land', 0.92, 'smoothstep(0.1, 0.5, vLand.y)');
    for (let cz = 0; cz < CHUNKS; cz++) for (let cx = 0; cx < CHUNKS; cx++) {
      const g = new THREE.BufferGeometry(), idx: number[] = [];
      for (const a of ['position', 'normal', 'color']) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('kind', new THREE.BufferAttribute(new Uint8Array(SIDE * SIDE * 4), 4, true).setUsage(THREE.DynamicDrawUsage));
      for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
        const wx = cx * CHUNK + x - HALF, wz = cz * CHUNK + z - HALF;
        const near = Math.min(Math.hypot(wx, wz), Math.hypot(wx + 1, wz), Math.hypot(wx, wz + 1), Math.hypot(wx + 1, wz + 1));
        if (near >= WORLD_R) continue;
        const i = z * SIDE + x;
        idx.push(i, i + SIDE, i + 1, i + 1, i + SIDE, i + SIDE + 1);
      }
      const mesh = new THREE.Mesh(g, mat);
      if (idx.length) { g.setIndex(idx); mesh.castShadow = mesh.receiveShadow = true; this.group.add(mesh); }
      this.chunks.push(mesh);
    }
    this.heightTex = new THREE.DataTexture(new Uint16Array(N * N), N, N, THREE.RedFormat, THREE.HalfFloatType);
    this.heightTex.magFilter = this.heightTex.minFilter = THREE.LinearFilter;
    this.water = waterMaterial(this.heightTex);
    this.wall = wallMaterial();
    const seaGeo = new THREE.CircleGeometry(WORLD_R, 96).rotateX(-Math.PI / 2);
    const sea = new THREE.Mesh(seaGeo, this.water);
    sea.renderOrder = 2;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(WORLD_R, WORLD_R, -RIM_H, 96, 1, true).translate(0, RIM_H / 2, 0), this.wall);
    wall.renderOrder = 1;
    this.group.add(sea, wall, underside(world.seed));
    this.markAll();
    this.flush();
  }

  markAll(): void { for (let i = 0; i < this.chunks.length; i++) this.stale.add(i); }
  mark(r: Rect): void {
    const c = (v: number) => clamp(Math.floor(v / CHUNK), 0, CHUNKS - 1);
    for (let z = c(r.z0 + HALF - 2); z <= c(r.z1 + HALF + 2); z++) for (let x = c(r.x0 + HALF - 2); x <= c(r.x1 + HALF + 2); x++) this.stale.add(z * CHUNKS + x);
  }
  /** Upload whatever changed since the last frame. */
  flush(): boolean {
    if (!this.stale.size) return false;
    for (const i of this.stale) this.rebuild(i % CHUNKS, Math.floor(i / CHUNKS), this.chunks[i]!.geometry);
    this.stale.clear();
    const d = this.heightTex.image.data as Uint16Array, h = this.world.terrain.heights;
    for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(h[i]!);
    this.heightTex.needsUpdate = true;
    return true;
  }

  /** Open seabed is flat, so it needs two triangles instead of two thousand. */
  private flat(cx: number, cz: number): boolean {
    const h = this.world.terrain.heights;
    if (Math.max(Math.abs(cx * CHUNK - HALF), Math.abs((cx + 1) * CHUNK - HALF)) ** 2 + Math.max(Math.abs(cz * CHUNK - HALF), Math.abs((cz + 1) * CHUNK - HALF)) ** 2 > WORLD_R ** 2) return false;
    for (let z = 0; z <= CHUNK; z++) for (let x = 0; x <= CHUNK; x++) if (h[(cz * CHUNK + z) * N + cx * CHUNK + x] !== RIM_H) return false;
    return true;
  }
  private rebuild(cx: number, cz: number, g: THREE.BufferGeometry): void {
    const P = g.getAttribute('position') as THREE.BufferAttribute, Nn = g.getAttribute('normal') as THREE.BufferAttribute, K = g.getAttribute('color') as THREE.BufferAttribute, M = g.getAttribute('kind') as THREE.BufferAttribute;
    const h = this.world.terrain.heights, surface = this.world.terrain.surface;
    for (let z = 0; z < SIDE; z++) for (let x = 0; x < SIDE; x++) {
      const ix = cx * CHUNK + x, iz = cz * CHUNK + z, i = iz * N + ix, k = z * SIDE + x, y = h[i]!;
      let wx = ix - HALF, wz = iz - HALF;
      const r = Math.hypot(wx, wz);
      if (r > WORLD_R) { wx *= WORLD_R / r; wz *= WORLD_R / r; }
      const l = h[ix > 0 ? i - 1 : i]!, rr = h[ix < CELLS ? i + 1 : i]!, u = h[iz > 0 ? i - N : i]!, d = h[iz < CELLS ? i + N : i]!;
      const nx = l - rr, nz = u - d, len = Math.hypot(nx, 2, nz);
      P.setXYZ(k, wx, r > WORLD_R ? RIM_H : y, wz);
      Nn.setXYZ(k, nx / len, 2 / len, nz / len);
      this.paint(wx, wz, y, Math.hypot(nx, nz) / 2, surface[i]!);
      K.setXYZ(k, this.tmp.r, this.tmp.g, this.tmp.b);
      M.setXYZW(k, ...this.mix);
    }
    if (!g.userData.full) g.userData.full = g.index;
    const low = this.flat(cx, cz), last = SIDE * SIDE - 1;
    if (g.userData.full && low !== !!g.userData.low) { g.userData.low = low; g.setIndex(low ? [0, last - CHUNK, CHUNK, CHUNK, last - CHUNK, last] : g.userData.full); }
    P.needsUpdate = Nn.needsUpdate = K.needsUpdate = M.needsUpdate = true;
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }

  /** How much of each picture shows here: grass, sand, rock, soil. */
  private mix: [number, number, number, number] = [1, 0, 0, 0];
  private paint(x: number, z: number, y: number, slope: number, surface: number): void {
    const c = this.tmp, seed = this.world.seed;
    const n = noise2(x / 9, z / 9, seed + 41), m = noise2(x / 3.1, z / 3.1, seed + 42);
    const w = this.mix; w[0] = w[1] = w[2] = w[3] = 0;
    if (y < 0.05) {
      w[surface === 3 ? 2 : 1] = 1;
      c.copy(PAL.wet).lerp(PAL.bed, smoothstep(0, -1.2, y)).lerp(PAL.deep, smoothstep(-1, -4.5, y));
      if (surface === 3) c.lerp(PAL.rockDark, 0.6);
      return;
    }
    if (surface && surface < 6) { w[[0, 1, 2, 3, 0][surface - 1]!] = 1; if (surface !== 3 && slope > 1.1) { w.fill(0); w[2] = 1; } }
    switch (surface) {
      case 1: c.copy(PAL.grass).lerp(PAL.lush, 0.5 + m * 0.25); return;
      case 2: c.copy(PAL.sand).lerp(PAL.wet, 0.18 + m * 0.18); return;
      case 3: c.copy(PAL.rock).lerp(PAL.rockDark, 0.4 + m * 0.4); return;
      case 4: c.copy(PAL.soil).lerp(PAL.rockDark, 0.15 + m * 0.15); return;
      case 5: c.copy(PAL.meadow).lerp(PAL.dry, 0.4 + m * 0.4); return;
      case 6: c.copy(PAL.snow).lerp(PAL.rock, 0.06 + m * 0.06); return;
    }
    c.copy(PAL.grass).lerp(PAL.lush, clamp(0.42 + n * 0.75, 0, 1)).lerp(PAL.dry, clamp(m * 0.35 - n * 0.2, 0, 0.5));
    c.lerp(PAL.lush, smoothstep(7, 15, y) * 0.4);
    const beach = 1 - smoothstep(1.05 + n * 0.3, 1.6 + n * 0.3, y);
    const steep = smoothstep(0.62, 0.95, slope + m * 0.12), bald = steep < 0.5 ? smoothstep(0.42, 0.7, slope + m * 0.1) * 0.6 : 0;
    w[2] = steep; w[1] = (1 - steep) * beach; w[3] = (1 - steep) * (1 - beach) * bald; w[0] = 1 - w[1] - w[2] - w[3];
    c.lerp(PAL.soil, w[3] * 0.6);
    if (beach > 0) c.lerp(this.shade(PAL.wet, PAL.sand, smoothstep(0.05, 0.5, y)), beach);
    c.lerp(this.shade(PAL.rock, PAL.rockDark, 0.5 + m * 0.5), steep);
    c.lerp(PAL.snow, smoothstep(20 + n * 3, 24 + n * 3, y) * (1 - smoothstep(0.95, 1.5, slope)));
  }
  private scratch = new THREE.Color();
  private shade(a: THREE.Color, b: THREE.Color, t: number) { return this.scratch.copy(a).lerp(b, clamp(t, 0, 1)); }

  fog(f: THREE.FogExp2): void { this.water.uniforms.mist!.value = f.density; this.water.uniforms.mistColor!.value.copy(f.color); }
  animate(seconds: number, sun: THREE.Vector3, sunColor: THREE.Color, sky: THREE.Color, daylight: number, top: THREE.Color, low: THREE.Color): void {
    const u = this.water.uniforms;
    u.skyTop!.value.copy(top); u.skyLow!.value.copy(low);
    u.time!.value = seconds;
    u.sun!.value.copy(sun);
    u.sunColor!.value.copy(sunColor);
    u.sky!.value.copy(sky);
    u.light!.value = this.wall.uniforms.light!.value = 0.14 + 0.86 * daylight;
    this.wall.uniforms.time!.value = seconds;
  }
  dispose(): void { this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.heightTex.dispose(); }
}

/** Lays grass, sand, rock and soil over the painted colours, each showing through the gaps of the next. */
function ground(mat: THREE.Material): void {
  const inner = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    inner.call(mat, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 kind; varying vec4 vKind; varying vec3 vTurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; vTurf = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vKind; varying vec3 vTurf;
void lay(float layer, vec2 uv, vec2 dx, vec2 dy, float w, inout vec3 ink, inout vec4 shp, inout float sum){
  if (w < 0.02) return;
  vec3 c = inked(textureGrad(skinColor, vec3(uv, layer), dx, dy));
  // Stones and tufts poke through first, so borders break up instead of fading.
  float k = w * w * (0.25 + dot(c, vec3(0.333)));
  ink += c * k; shp += textureGrad(skinShape, vec3(uv, layer), dx, dy) * k; sum += k;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gs.b * 1.05, 0.35, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
      .replace('#include <normal_fragment_maps>', 'normal = bumped(normal, -vViewPosition, vLand.xz * vec2(1.0, -1.0), (gs.xy * 2.0 - 1.0) * vec2(1.0) * (1.0 - 0.5 * snowCover));')
      .replace('n2 = vnoise(vLand.xz * 2.7);', `n2 = vnoise(vLand.xz * 2.7);
        vec3 ink = vec3(0.0); vec4 gs = vec4(0.0); float gsum = 1e-4; vec4 kd = max(vKind, 0.0);
        { vec2 q = vLand.xz, a = dFdx(q), b = dFdy(q), f = vec2(1.0, -1.0);
          lay(0.0, q * f / 3.1, a * f / 3.1, b * f / 3.1, kd.x * 0.75, ink, gs, gsum);
          mat2 rot = mat2(0.79, 0.61, -0.61, 0.79) / 7.7; lay(0.0, rot * q + 3.7, rot * a, rot * b, kd.x * 0.7, ink, gs, gsum);
          lay(1.0, q * f / 3.4, a * f / 3.4, b * f / 3.4, kd.y, ink, gs, gsum);
          lay(3.0, q * f / 2.7, a * f / 2.7, b * f / 2.7, kd.w, ink, gs, gsum);
          if (kd.z > 0.02) { vec3 an = abs(vTurf); vec2 side = an.x > an.z ? vLand.zy : vLand.xy; if (an.y > 0.86) side = vLand.xz;
            vec2 u = side / 5.2, sx = dFdx(vLand.xz + vLand.y) / 5.2, sy = dFdy(vLand.xz + vLand.y) / 5.2; lay(2.0, u, sx, sy, kd.z, ink, gs, gsum); } }
        ink /= gsum; gs /= gsum;
        diffuseColor.rgb *= mix(vec3(1.0), ink, 0.92);`);
    s.fragmentShader = s.fragmentShader.replace('varying vec4 vKind;', `${BUMP_GLSL}\nvarying vec4 vKind;`);
    s.uniforms.skinColor = TEX.color; s.uniforms.skinShape = TEX.shape;
  };
  mat.customProgramCacheKey = () => 'ground';
}

function waterMaterial(heights: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { heights: { value: heights }, time: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, mist: { value: 0 }, mistColor: { value: new THREE.Color() }, light: { value: 1 }, waves: TEX.waves, skyTop: { value: new THREE.Color() }, skyLow: { value: new THREE.Color() } },
    vertexShader: /* glsl */ `varying vec2 vp; varying vec3 vw;
      void main(){ vp = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vw = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `precision highp float;
      varying vec2 vp; varying vec3 vw;
      uniform sampler2D heights; uniform float time, light; uniform sampler2D waves; uniform vec3 sun, sunColor, sky, skyTop, skyLow, mistColor; uniform float mist;
      ${NOISE_GLSL}
      float wave(vec2 p){ return vnoise(p * 0.45 + vec2(time * 0.22, time * 0.13)) + 0.5 * vnoise(p * 1.1 - vec2(time * 0.3, -time * 0.21)); }
      void main(){
        float depth = -texture2D(heights, (vp + 128.5) / 257.0).r;
        if (depth < -0.12) discard;
        float w = wave(vp), wx = wave(vp + vec2(0.35, 0.0)), wz = wave(vp + vec2(0.0, 0.35));
        vec3 r1 = texture2D(waves, vp / 9.0 + vec2(time * 0.021, time * 0.012)).xyz * 2.0 - 1.0, r2 = texture2D(waves, vp.yx / 4.1 + vec2(-time * 0.03, time * 0.026)).xyz * 2.0 - 1.0, r3 = texture2D(waves, mat2(0.8, 0.6, -0.6, 0.8) * vp / 47.0 - vec2(time * 0.006, 0.0)).xyz * 2.0 - 1.0; r1.xy *= 0.6 + 0.8 * vnoise(vp * 0.07 + time * 0.05);
        float calm = smoothstep(0.0, 0.8, depth);
        vec2 slope = (r1.xy * 0.16 + r2.yx * 0.13 + r3.xy * 0.07) * (0.35 + 0.65 * calm);
        vec3 n = normalize(vec3((w - wx) * 0.25 + slope.x, 1.0, (w - wz) * 0.25 + slope.y));
        vec3 v = normalize(cameraPosition - vw);
        vec3 shallow = vec3(0.17, 0.62, 0.56), mid = vec3(0.03, 0.36, 0.44), deepc = vec3(0.015, 0.19, 0.31);
        vec3 c = mix(shallow, mid, smoothstep(0.1, 2.0, depth));
        c = mix(c, deepc, smoothstep(1.8, 5.0, depth)) * light * (0.88 + 0.16 * w);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        c += vec3(0.02, 0.09, 0.08) * light * max(0.0, r1.x + r2.y) * calm;
        vec3 up = reflect(-v, n); float h = max(up.y, 0.0);
        vec3 mirror = mix(mix(skyLow, sky, smoothstep(0.0, 0.28, h)), skyTop, smoothstep(0.2, 0.85, h));
        c = mix(c, mirror, 0.05 + 0.75 * fres);
        vec3 hv = normalize(v + sun);
        c += sunColor * pow(max(dot(n, hv), 0.0), 420.0) * 3.2 + sunColor * pow(max(dot(n, hv), 0.0), 60.0) * 0.12;
        // Foam follows the live shoreline, so dug channels get surf at once.
        float swash = 0.5 + 0.5 * sin(depth * 7.0 + time * 1.1 + 5.0 * vnoise(vp * 0.18));
        float edge = 1.0 - smoothstep(0.0, 0.16 + 0.1 * vnoise(vp * 1.3), depth);
        float line = smoothstep(0.86, 0.98, swash) * (1.0 - smoothstep(0.25, 1.1, depth)) * smoothstep(0.25, 0.7, vnoise(vp * 0.8 + time * 0.1));
        float foam = clamp(edge * 0.8 + line * 0.6, 0.0, 1.0);
        c = mix(c, vec3(0.94, 0.97, 0.95) * light, foam);
        float a = mix(0.42, 0.93, smoothstep(0.0, 2.6, depth));
        float far = length(cameraPosition - vw) * mist;
        c = mix(c, mistColor, 1.0 - exp(-far * far));
        gl_FragColor = vec4(c, max(max(a, foam * 0.9), fres));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The cut edge of the sea, like a slice through a glass paperweight. */
function wallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, light: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `precision highp float; varying vec3 vp; uniform float time, light; ${NOISE_GLSL}
      void main(){
        float d = -vp.y / 5.0, a = atan(vp.z, vp.x);
        vec3 c = mix(vec3(0.10, 0.48, 0.50), vec3(0.01, 0.12, 0.22), pow(clamp(d, 0.0, 1.0), 0.7));
        c += 0.05 * vnoise(vec2(a * 40.0 + time * 0.2, d * 3.0 - time * 0.12));
        c = mix(c, vec3(0.75, 0.93, 0.92), smoothstep(0.06, 0.0, d) * 0.7);
        gl_FragColor = vec4(c * light, 0.86);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Layered rock hanging below the island. */
function underside(seed: number): THREE.Mesh {
  const rings = 15, sides = 72, bottom = -72, P: number[] = [], K: number[] = [];
  const layers = ['#a08a6c', '#8b7259', '#75604f', '#8d7a68', '#64554c', '#57504d', '#6b615a', '#4b4648'].map(C), c = new THREE.Color();
  const pt = (i: number, j: number): [number, number, number] => {
    const t = i / rings, a = (j / sides) * Math.PI * 2;
    if (i === 0) return [Math.cos(a) * WORLD_R, RIM_H, Math.sin(a) * WORLD_R];
    const lump = noise2(Math.cos(a) * 2.6 + t * 2, Math.sin(a) * 2.6, seed + 60) * 0.3 + noise2(Math.cos(a) * 8, Math.sin(a) * 8 + t * 9, seed + 61) * 0.13;
    const r = WORLD_R * Math.pow(1 - t, 0.78) * (1 + lump * smoothstep(0, 0.25, t)) * (i % 2 ? 1.02 : 0.95);
    return [Math.cos(a) * r, RIM_H + (bottom - RIM_H) * Math.pow(t, 0.95) + 3 * noise2(a * 3, t * 7, seed + 62) * Math.min(1, t * 6), Math.sin(a) * r];
  };
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const j2 = (j + 1) % sides, a = pt(i, j), b = pt(i, j2), d = pt(i + 1, j), e = pt(i + 1, j2);
    for (const tri of [[a, b, d], [b, e, d]]) {
      c.copy(layers[clamp(Math.floor(i * 0.62 + noise2(j / 4, i, seed) * 0.8 + 0.4), 0, layers.length - 1)]!);
      const k = 0.86 + 0.26 * noise2(i * 3.7 + j, j * 1.9, seed + 63);
      for (const v of tri) { P.push(...v); K.push(c.r * k, c.g * k, c.b * k); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  g.computeVertexNormals();
  // Rock wrapped round the sides; the bumps come from the same sheet as the cliffs.
  const skin = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 9) {
    const a0 = Math.atan2(P[i + 2]!, P[i]!);
    for (let k = 0; k < 9; k += 3) { let a = Math.atan2(P[i + k + 2]!, P[i + k]!); if (a - a0 > 3) a -= Math.PI * 2; if (a0 - a > 3) a += Math.PI * 2; skin.set([a * 9, P[i + k + 1]! / 14, SKIN.rock], i + k); }
  }
  g.setAttribute('skin', new THREE.BufferAttribute(skin, 3));
  const mesh = new THREE.Mesh(g, matter({ vertexColors: true, flatShading: true }));
  // A few stray stones drift alongside.
  const strays = new Geo();
  for (let k = 0; k < 9; k++) {
    const a = k * 2.399 + seed, r = 78 - k * 4.5, s = 2.2 + ((k * 37) % 10) * 0.32;
    strays.add(new THREE.IcosahedronGeometry(s, 0), k % 2 ? '#8b7259' : '#75604f', { x: Math.cos(a) * r, y: -30 - k * 3.6, z: Math.sin(a) * r, rx: k, ry: k * 2, sy: 1.35, skin: SKIN.rock });
  }
  mesh.add(new THREE.Mesh(strays.build(), mesh.material));
  return mesh;
}
