// Shared shader materials. One opaque + one transparent material for every chunk,
// all driven by a single set of global uniforms (light, fog, night, time).
import * as THREE from 'three';

export const globals = {
  uFaceLight: { value: Array.from({ length: 6 }, () => new THREE.Vector3(1, 1, 1)) },
  uFogColor: { value: new THREE.Color(0xbfe3ff) },
  uFogNear: { value: 40 },
  uFogFar: { value: 90 },
  uNight: { value: 0 },
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.3, 0.9, 0.2).normalize() },
};

const NORMALS = `
const vec3 NORMALS[6] = vec3[6](vec3(1.,0.,0.), vec3(-1.,0.,0.), vec3(0.,1.,0.), vec3(0.,-1.,0.), vec3(0.,0.,1.), vec3(0.,0.,-1.));
`;

const voxelVS = `
precision highp float;
precision highp int;
in vec4 position;
in vec4 color;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec3 uFaceLight[6];
out vec3 vColor;
out vec3 vWorld;
out vec3 vLight;
out float vAO;
out float vDist;
flat out int vFace;
flat out int vFlags;
const float AOC[4] = float[4](0.50, 0.67, 0.84, 1.0);
void main() {
  int w = int(position.w + 0.5);
  int face = w >> 2;
  vec4 world = modelMatrix * vec4(position.xyz * 0.125, 1.0);
  vec4 mv = viewMatrix * world;
  gl_Position = projectionMatrix * mv;
  vWorld = world.xyz;
  vColor = color.rgb;
  vAO = AOC[w & 3];
  vFace = face;
  vFlags = int(color.a * 255.0 + 0.5);
  vLight = uFaceLight[face];
  vDist = length(mv.xyz);
}
`;

const voxelFS = `
precision highp float;
precision highp int;
in vec3 vColor;
in vec3 vWorld;
in vec3 vLight;
in float vAO;
in float vDist;
flat in int vFace;
flat in int vFlags;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uNight;
uniform float uTime;
out vec4 fragColor;
${NORMALS}
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float lineAA(float d, float width, float fw) {
  return 1.0 - smoothstep(width - fw, width + fw, d);
}
void main() {
  vec3 n = NORMALS[vFace];
  vec3 bp = floor(vWorld - n * 0.5);
  vec3 col = vColor * (0.95 + 0.1 * hash3(bp));
  vec2 uv = vFace < 2 ? vWorld.zy : (vFace < 4 ? vWorld.xz : vWorld.xy);
  int pat = vFlags & 7;
  float alpha = 1.0;
  vec2 fw2 = fwidth(uv);
  float fw = max(fw2.x, fw2.y);
  float detail = clamp(1.6 - fw * 10.0, 0.0, 1.0);
#ifdef PATTERNS
  if (pat == 1) {
    // speckle: chunky 4x4 texels per half-size block
    float s = hash3(floor(vWorld * 4.0 - n * 0.5));
    col *= 1.0 + (s - 0.5) * 0.14 * detail;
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
    // planks: two boards per block
    float by = uv.y * 2.0;
    float board = floor(by);
    float f = fract(by);
    col *= 0.94 + 0.1 * hash3(vec3(board, bp.x + bp.z, bp.y));
    col *= 1.0 - lineAA(min(f, 1.0 - f), 0.045, fw * 2.0) * 0.22 * detail;
  } else if (pat == 4) {
    // tiles with grout: one tile per block
    vec2 t = fract(uv);
    float g = max(lineAA(min(t.x, 1.0 - t.x), 0.035, fw), lineAA(min(t.y, 1.0 - t.y), 0.035, fw));
    col = mix(col, col * 0.82, g * detail);
  } else if (pat == 6) {
    if (vFace == 2 || vFace == 3) {
      float r = length(fract(uv) - 0.5);
      col *= 0.92 + 0.08 * sin(r * 30.0) * detail;
      col = mix(col, col * 0.62, smoothstep(0.42, 0.47, r) * detail);
    } else {
      col *= 0.9 + 0.16 * hash3(vec3(floor(uv.x * 4.0), 0.0, bp.x + bp.z)) * detail;
    }
  }
#endif
  if (pat == 5) {
    // glass: clear pane with a thin white frame
    vec2 f = abs(fract(uv) - 0.5);
    float frame = smoothstep(0.43 - fw, 0.455 + fw, max(f.x, f.y));
    float sheen = smoothstep(0.08, 0.0, abs(fract(uv.x + uv.y * 0.7) - 0.5) - 0.12) * 0.2;
    col = mix(col + sheen, vec3(0.96, 0.98, 1.0), frame);
    alpha = mix(0.26 + sheen, 0.92, frame);
  } else if (pat == 7) {
    float wv = sin(uTime * 1.3 + uv.x * 0.85 + uv.y * 1.15) * sin(uTime * 0.9 - uv.x * 1.05 + uv.y * 0.55);
    col *= 0.96 + 0.07 * wv;
    alpha = 0.72;
  }
  // soft block edges give the toy look on merged faces
  vec2 e = abs(fract(uv) - 0.5);
  float edge = smoothstep(0.5 - fw * 1.5 - 0.02, 0.5, max(e.x, e.y));
  col *= 1.0 - edge * 0.06 * detail;
  vec3 lit = col * vLight * vAO;
  if ((vFlags & 8) != 0) {
    lit = mix(col * 0.95, col * 1.25, uNight);
  }
  float fog = smoothstep(uFogNear, uFogFar, vDist);
  fragColor = vec4(mix(lit, uFogColor, fog), alpha);
}
`;

export function makeVoxelMaterials(patterns: boolean): { opaque: THREE.RawShaderMaterial; trans: THREE.RawShaderMaterial } {
  const defines: Record<string, string> = patterns ? { PATTERNS: '1' } : {};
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

// ---------- Generic lit material for props, ghosts, clouds (supports instancing) ----------

const litVS = `
attribute vec3 color;
uniform vec3 uFaceLight[6];
varying vec3 vColor;
varying vec3 vLight;
varying float vDist;
varying float vEmissive;
attribute float emissive;
void main() {
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vec4 world = m * vec4(position, 1.0);
  vec3 n = normalize(mat3(m) * normal);
  // blend the six face lights by the normal (matches the voxel lighting)
  vec3 l = uFaceLight[0] * max(n.x, 0.0) + uFaceLight[1] * max(-n.x, 0.0)
         + uFaceLight[2] * max(n.y, 0.0) + uFaceLight[3] * max(-n.y, 0.0)
         + uFaceLight[4] * max(n.z, 0.0) + uFaceLight[5] * max(-n.z, 0.0);
  float s = abs(n.x) + abs(n.y) + abs(n.z);
  vLight = l / max(s, 0.001);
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
uniform float uNight;
uniform float uOpacity;
uniform vec3 uTint;
uniform float uTintMix;
varying vec3 vColor;
varying vec3 vLight;
varying float vDist;
varying float vEmissive;
void main() {
  vec3 col = mix(vColor, uTint, uTintMix);
  vec3 lit = col * vLight;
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
      uFaceLight: globals.uFaceLight,
      uFogColor: globals.uFogColor,
      uFogNear: globals.uFogNear,
      uFogFar: globals.uFogFar,
      uNight: globals.uNight,
      uOpacity: { value: opts.opacity ?? 1 },
      uTint: { value: new THREE.Color(opts.tint ?? 0xffffff) },
      uTintMix: { value: opts.tintMix ?? 0 },
    },
    transparent: opts.transparent ?? false,
    depthWrite: opts.depthWrite ?? true,
  });
}
