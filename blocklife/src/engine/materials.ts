// Shared shader materials. One opaque + one transparent material for every chunk, and a lit
// material for props and people, all driven by one set of global uniforms: sun and sky light,
// sun shadows, fog, night and time.
import * as THREE from 'three';

/** A small tiling 3D value-noise texture: surface detail without a per-block grid. */
function makeNoise3D(): THREE.Data3DTexture {
  const N = 32;
  const data = new Uint8Array(N * N * N);
  let s = 0x2545f491;
  for (let i = 0; i < data.length; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    data[i] = (s >>> 0) & 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RedFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export const globals = {
  /** Direction towards the light (the sun, or the moon at night). */
  uSunDir: { value: new THREE.Vector3(0.3, 0.9, 0.2).normalize() },
  /** Direct light colour (already scaled by strength). */
  uSunCol: { value: new THREE.Color(0.6, 0.57, 0.5) },
  /** Ambient light from the sky (up) and bounced off the ground (down). */
  uSkyCol: { value: new THREE.Color(0.6, 0.66, 0.74) },
  uGroundCol: { value: new THREE.Color(0.42, 0.4, 0.36) },
  /** Colour of the sky overhead (water and glass reflect it). */
  uSkyTop: { value: new THREE.Color(0x3d9cf0) },
  uFogColor: { value: new THREE.Color(0xbfe3ff) },
  uFogNear: { value: 40 },
  uFogFar: { value: 90 },
  uNight: { value: 0 },
  uTime: { value: 0 },
  // Sun shadows (see shadows.ts). uShadowOn is 0..1 so they fade in and out at dawn and dusk.
  uShadowOn: { value: 0 },
  uShadowPass: { value: 0 },
  uShadowMap: { value: null as THREE.Texture | null },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowTexel: { value: 1 / 1024 },
  /** Normal offset in world units (about two shadow-map texels). */
  uShadowBias: { value: 0.1 },
  uNoise: { value: makeNoise3D() },
};

// Lighting shared by the voxel and lit shaders. Hemisphere ambient (cool sky above, warm bounce
// below) plus the sun, which shadows can block. A soft shoulder keeps bright colours from clipping.
const LIGHT = `
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uGroundCol;
uniform float uNight;
uniform float uShadowOn;
uniform float uShadowTexel;
uniform float uShadowBias;
uniform mat4 uShadowMatrix;
uniform highp sampler2DShadow uShadowMap;

float sunShadow(vec3 wp, vec3 n, float ndl) {
  if (uShadowOn < 0.01) return 1.0;
  // push the lookup off the surface along its normal (more at grazing light) to avoid acne
  vec3 p = wp + n * uShadowBias * (1.6 - ndl);
  vec3 c = (uShadowMatrix * vec4(p, 1.0)).xyz;
  vec2 e = abs(c.xy * 2.0 - 1.0);
  float edge = max(e.x, e.y);
  c.z -= 0.0004;
#ifdef SHADOW_SOFT
  float t = uShadowTexel;
  // four filtered taps on a rotated grid: soft edges without the texel staircase
  float s = texture(uShadowMap, vec3(c.xy + vec2(-0.9, -0.3) * t, c.z))
          + texture(uShadowMap, vec3(c.xy + vec2(0.3, -0.9) * t, c.z))
          + texture(uShadowMap, vec3(c.xy + vec2(0.9, 0.3) * t, c.z))
          + texture(uShadowMap, vec3(c.xy + vec2(-0.3, 0.9) * t, c.z));
  s *= 0.25;
#else
  float s = texture(uShadowMap, c);
#endif
  // fade out towards the edge of the shadow box, and outside its depth range
  float fade = smoothstep(0.75, 0.98, edge) + step(1.0, c.z);
  return mix(1.0, s, uShadowOn * (1.0 - clamp(fade, 0.0, 1.0)));
}

vec3 shade(vec3 col, vec3 n, float ao, float sh) {
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 amb = mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5);
  return col * (amb * ao + uSunCol * (ndl * sh * (0.6 + 0.4 * ao)));
}

vec3 tone(vec3 c) {
  vec3 t = max(c - 0.8, 0.0);
  return min(c, 0.8) + 0.2 * (1.0 - exp(-t * 5.0));
}
`;

const voxelVS = `
precision highp float;
precision highp int;
in vec4 position;
in vec4 color;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
out vec3 vColor;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vQuad;
out float vAO;
out float vDist;
flat out int vFlags;
const float AOC[4] = float[4](0.46, 0.64, 0.82, 1.0);
// 7-bit octahedral normal in bits 2..15 of w (y is the octahedron's axis); see mesher.ts octCode
vec3 octDecode(int w) {
  vec2 f = vec2(float((w >> 2) & 127), float((w >> 9) & 127)) / 63.0 - 1.0;
  vec3 n = vec3(f.x, 1.0 - abs(f.x) - abs(f.y), f.y);
  float t = max(-n.y, 0.0);
  n.x += n.x >= 0.0 ? -t : t;
  n.z += n.z >= 0.0 ? -t : t;
  return normalize(n);
}
void main() {
  int w = int(position.w + 0.5);
  vec4 world = modelMatrix * vec4(position.xyz * 0.125 - 1.0, 1.0);
  vec4 mv = viewMatrix * world;
  gl_Position = projectionMatrix * mv;
  vWorld = world.xyz;
  vNormal = octDecode(w);
  vColor = color.rgb;
  int a = w & 3;
  vAO = AOC[a];
  // glass stores the quad corner (0..3, counter-clockwise) in the AO bits
  vQuad = vec2(a == 1 || a == 2 ? 1.0 : 0.0, a >= 2 ? 1.0 : 0.0);
  vFlags = int(color.a * 255.0 + 0.5);
  vDist = length(mv.xyz);
}
`;

const voxelFS = `
precision highp float;
precision highp int;
precision highp sampler3D;
in vec3 vColor;
in vec3 vWorld;
in vec3 vNormal;
in vec2 vQuad;
in float vAO;
in float vDist;
flat in int vFlags;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uTime;
uniform float uShadowPass;
uniform vec3 uSkyTop;
uniform vec3 cameraPosition;
uniform sampler3D uNoise;
out vec4 fragColor;
${LIGHT}
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float lineAA(float d, float width, float fw) {
  return 1.0 - smoothstep(width - fw, width + fw, d);
}
float noise(vec3 p) {
  return texture(uNoise, p * (1.0 / 32.0)).r;
}
vec3 skyReflect(vec3 r) {
  return mix(uFogColor, uSkyTop, smoothstep(-0.05, 0.6, r.y));
}
void main() {
  if (uShadowPass > 0.5) {
    fragColor = vec4(1.0);
    return;
  }
  int pat = vFlags & 7;
  vec3 n = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 col = vColor;
  float alpha = 1.0;
  float ao = vAO;
  vec3 an = abs(n);
  vec2 uv = an.x > 0.5 ? vWorld.zy : (an.y > 0.5 ? vWorld.xz : vWorld.xy);
  vec2 fw2 = fwidth(uv);
  float fw = max(fw2.x, fw2.y);
  float detail = clamp(1.6 - fw * 10.0, 0.0, 1.0);
  // fine grain fades out before it would shimmer
  float fine = clamp(1.5 - fw * 3.0, 0.0, 1.0);
  float broad = noise(vWorld * 0.45);
  if ((vFlags & 16) != 0) {
    // natural ground and foliage: soft patches and grain, no block grid. The slopes are already
    // shaded by their normals, so only half the corner darkening (else every terrace gets a line).
    ao = 1.0 - (1.0 - ao) * 0.5;
    float grain = noise(vWorld * 1.9 + 11.3);
    float field = noise(vWorld * 0.07 + 5.1);
    col *= 1.0 + (broad - 0.5) * 0.18 + (grain - 0.5) * 0.16 * fine;
    col *= mix(vec3(0.93, 0.97, 1.05), vec3(1.07, 1.02, 0.88), field);
  } else {
#ifdef PATTERNS
    vec3 bp = floor(vWorld - n * 0.5);
    if (pat == 0) {
      col *= 1.0 + (broad - 0.5) * 0.06;
    } else if (pat == 1) {
      float grain = noise(vWorld * 2.2 + 3.7);
      col *= 1.0 + (broad - 0.5) * 0.1 + (grain - 0.5) * 0.18 * fine;
    } else if (pat == 2) {
      // bricks: one brick wide, two courses per block
      vec2 b = uv * vec2(1.0, 2.0);
      float row = floor(b.y);
      b.x += mod(row, 2.0) * 0.5;
      vec2 fb = fract(b);
      float m = max(lineAA(min(fb.x, 1.0 - fb.x), 0.045, fw), lineAA(min(fb.y, 1.0 - fb.y), 0.08, fw * 2.0));
      col *= 0.93 + 0.14 * hash3(vec3(floor(b), bp.y));
      col = mix(col, vec3(0.86, 0.82, 0.78), m * 0.85 * detail);
    } else if (pat == 3) {
      // planks: two boards per block, with grain along the board
      float by = uv.y * 2.0;
      float board = floor(by);
      float f = fract(by);
      col *= 0.94 + 0.1 * hash3(vec3(board, bp.x + bp.z, bp.y));
      col *= 1.0 + (noise(vec3(uv.x * 0.6, by * 4.0, board)) - 0.5) * 0.12 * fine;
      col *= 1.0 - lineAA(min(f, 1.0 - f), 0.045, fw * 2.0) * 0.22 * detail;
    } else if (pat == 4) {
      // tiles with grout: one tile per block
      vec2 t = fract(uv);
      float g = max(lineAA(min(t.x, 1.0 - t.x), 0.035, fw), lineAA(min(t.y, 1.0 - t.y), 0.035, fw));
      col *= 1.0 + (broad - 0.5) * 0.06;
      col = mix(col, col * 0.82, g * detail);
    } else if (pat == 6) {
      if (an.y > 0.5) {
        float r = length(fract(uv) - 0.5);
        col *= 0.92 + 0.08 * sin(r * 30.0) * detail;
        col = mix(col, col * 0.62, smoothstep(0.42, 0.47, r) * detail);
      } else {
        col *= 0.9 + 0.16 * noise(vec3(uv.x * 3.0, uv.y * 0.25, bp.x + bp.z)) * detail;
      }
    }
#endif
  }
  float sh = 1.0;
  if (pat == 5) {
    // glass: one frame around each pane of the merged quad, with mullions about every 4 blocks
    ao = 1.0;
    if (dot(n, V) < 0.0) n = -n;
    vec3 dpx = dFdx(vWorld);
    vec3 dpy = dFdy(vWorld);
    vec2 dqx = dFdx(vQuad);
    vec2 dqy = dFdy(vQuad);
    float det = dqx.x * dqy.y - dqx.y * dqy.x;
    vec2 size = abs(det) > 1e-9
      ? vec2(length((dqy.y * dpx - dqx.y * dpy) / det), length((dqx.x * dpy - dqy.x * dpx) / det))
      : vec2(1.0);
    vec2 panes = max(vec2(1.0), floor(size / 4.0 + 0.5));
    vec2 d = min(vQuad, 1.0 - vQuad) * size;
    vec2 pq = fract(vQuad * panes);
    vec2 dm = min(pq, 1.0 - pq) * size / panes;
    float px = length(dpx) + length(dpy);
    float frame = 1.0 - smoothstep(0.13, 0.13 + px, min(d.x, d.y));
    float bar = 1.0 - smoothstep(0.07, 0.07 + px, min(dm.x, dm.y));
    float f = max(frame, bar);
    float fr = pow(1.0 - max(dot(n, V), 0.0), 4.0);
    float ndl = max(dot(n, uSunDir), 0.0);
    sh = sunShadow(vWorld, n, ndl);
    vec3 glass = mix(shade(col * 0.6, n, 1.0, sh), skyReflect(reflect(-V, n)), 0.35 + 0.5 * fr);
    vec3 lit = mix(glass, tone(shade(vec3(0.95, 0.97, 1.0), n, 1.0, sh)), f);
    alpha = mix(0.3 + 0.45 * fr, 1.0, f);
    float fog = smoothstep(uFogNear, uFogFar, vDist);
    fragColor = vec4(mix(lit, uFogColor, fog), alpha);
    return;
  }
  vec3 lit;
  if (pat == 7) {
    // water: rippling normal, sky reflection by the Fresnel term and a sun glint
    if (n.y > 0.5) {
      vec2 p = vWorld.xz;
      float t = uTime;
      vec2 g = cos(dot(p, vec2(0.85, 1.15)) + t * 1.3) * vec2(0.85, 1.15) * 0.05
             + cos(dot(p, vec2(-1.05, 0.55)) - t * 0.9) * vec2(-1.05, 0.55) * 0.045
             + cos(dot(p, vec2(2.3, -1.7)) + t * 2.1) * vec2(2.3, -1.7) * 0.014 * fine;
      n = normalize(vec3(-g.x, 1.0, -g.y));
    }
    float ndl = max(dot(n, uSunDir), 0.0);
    sh = sunShadow(vWorld, n, ndl);
    float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
    vec3 r = reflect(-V, n);
    lit = mix(shade(col, n, 1.0, sh), skyReflect(r), fr * 0.85);
    lit += uSunCol * pow(max(dot(r, uSunDir), 0.0), 160.0) * 3.0 * sh;
    lit = tone(lit);
    alpha = mix(0.72, 0.95, fr);
  } else {
    float ndl = max(dot(n, uSunDir), 0.0);
    sh = sunShadow(vWorld, n, ndl);
    lit = tone(shade(col, n, ao, sh));
    if ((vFlags & 8) != 0) lit = mix(col * 0.95, col * 1.25, uNight);
  }
  float fog = smoothstep(uFogNear, uFogFar, vDist);
  fragColor = vec4(mix(lit, uFogColor, fog), alpha);
}
`;

export function makeVoxelMaterials(patterns: boolean, softShadows: boolean): { opaque: THREE.RawShaderMaterial; trans: THREE.RawShaderMaterial } {
  const defines: Record<string, string> = {};
  if (patterns) defines.PATTERNS = '1';
  if (softShadows) defines.SHADOW_SOFT = '1';
  const opaque = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: voxelVS,
    fragmentShader: voxelFS,
    uniforms: { ...globals },
    defines,
  });
  const trans = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: voxelVS,
    fragmentShader: voxelFS,
    uniforms: { ...globals },
    defines,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  return { opaque, trans };
}

// ---------- Generic lit material for props, ghosts, people (supports instancing) ----------

const litVS = `
attribute vec3 color;
attribute float emissive;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vDist;
varying float vEmissive;
void main() {
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vec4 world = m * vec4(position, 1.0);
  vNormal = normalize(mat3(m) * normal);
  vWorld = world.xyz;
  vColor = color;
#ifdef USE_INSTANCING_COLOR
  vColor *= instanceColor;
#endif
  vEmissive = emissive;
  vec4 mv = viewMatrix * world;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const litFS = `
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uShadowPass;
uniform float uOpacity;
uniform vec3 uTint;
uniform float uTintMix;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vDist;
varying float vEmissive;
${LIGHT}
void main() {
  if (uShadowPass > 0.5) {
    gl_FragColor = vec4(1.0);
    return;
  }
  vec3 n = normalize(vNormal);
  vec3 col = mix(vColor, uTint, uTintMix);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 lit = tone(shade(col, n, 1.0, sunShadow(vWorld, n, ndl)));
  if (vEmissive > 0.5) lit = mix(col, col * 1.3, uNight);
  float fog = smoothstep(uFogNear, uFogFar, vDist);
  gl_FragColor = vec4(mix(lit, uFogColor, fog), uOpacity);
}
`;

export function makeLitMaterial(opts: { opacity?: number; tint?: number; tintMix?: number; transparent?: boolean; depthWrite?: boolean } = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: litVS,
    fragmentShader: litFS,
    uniforms: {
      uSunDir: globals.uSunDir,
      uSunCol: globals.uSunCol,
      uSkyCol: globals.uSkyCol,
      uGroundCol: globals.uGroundCol,
      uFogColor: globals.uFogColor,
      uFogNear: globals.uFogNear,
      uFogFar: globals.uFogFar,
      uNight: globals.uNight,
      uShadowOn: globals.uShadowOn,
      uShadowPass: globals.uShadowPass,
      uShadowMap: globals.uShadowMap,
      uShadowMatrix: globals.uShadowMatrix,
      uShadowTexel: globals.uShadowTexel,
      uShadowBias: globals.uShadowBias,
      uOpacity: { value: opts.opacity ?? 1 },
      uTint: { value: new THREE.Color(opts.tint ?? 0xffffff) },
      uTintMix: { value: opts.tintMix ?? 0 },
    },
    transparent: opts.transparent ?? false,
    depthWrite: opts.depthWrite ?? true,
  });
}
