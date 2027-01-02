// Atmospheric scattering for the stadium haze (High profile). Instead of fading everything
// toward one flat haze colour with distance, the air:
//   - thins with height (about 75 m scale height), so the upper deck and the sky line stay
//     clearer than the far end of the field at eye level;
//   - takes blue out first (per-channel extinction), so far things go blue-grey, not just grey;
//   - glows toward the sun (Mie forward scattering, a Henyey-Greenstein lobe): looking into
//     a low sun the stands sit in a warm bright haze, with the sun behind you the air is clear.
//
// It rides on three.js's own fog uniforms, so every built-in material (and any ShaderMaterial
// with fog: true) gets it without changes: ScatterFog is a THREE.Fog whose near holds the
// density and whose far is negative and packs the sun (azimuth, elevation) and the glow
// (strength, warmth) into one whole number. FogExp2 (Quest, Low) is untouched: the scattering
// code is only compiled for a linear fog, which nothing else in the game uses.
import * as THREE from 'three';

const C = THREE.ShaderChunk;

// the glow toward the sun, the height falloff and the colour shift; also used by the crowd.
// rd: view ray (unit, world axes), dist: metres, yc/yp: camera and point heights; sunD: toward
// the sun; mie: glow 0..1; warm: 0..1. Safe at mediump (no large intermediate values).
export const SCATTER_GLSL = /* glsl */`
  vec3 scatterHaze(vec3 col, vec3 fogC, float dens, vec3 sunD, float mie, float warm, vec3 rd, float dist, float yc, float yp) {
    // mean air density along the ray, relative to the field (exponential atmosphere)
    float hc = max(yc, 0.0) / 75.0, hp = max(yp, 0.0) / 75.0, dh = hp - hc;
    float hf = abs(dh) < 1e-3 ? exp(-hc) : (exp(-hc) - exp(-hp)) / dh;
    float dd = dens * dist;
    float tau = dd * dd * hf;                                        // the old haze's exp2 law
    vec3 ext = 1.0 - exp(-tau * vec3(0.78, 1.0, 1.26));              // blue scatters out first
    vec3 c = mix(col, fogC, ext);
    // sunlight scattered toward the eye: Henyey-Greenstein (g = 0.6, 1 = as much as the haze
    // scatters everywhere, 10 = looking into the sun), built up along the ray's optical depth
    // (linear: the glare veils the far stands well before the haze itself greys them out)
    float mu = dot(rd, sunD);
    float hg = 0.64 / pow(1.36 - 1.2 * mu, 1.5);
    vec3 tint = mix(vec3(1.0), vec3(1.25, 0.97, 0.7), warm);
    c += fogC * tint * (mie * (hg - 1.0) * (1.0 - exp(-dd * hf)));
    return max(c, 0.0);
  }
`;

// ScatterFog's packed sun and glow (in fogFar), read back in full precision
const DECODE_GLSL = /* glsl */`
  vec3 scatterSun(highp float pk, out float mie, out float warm) {
    highp float az = mod(pk, 512.0); pk = floor(pk / 512.0);
    highp float el = mod(pk, 256.0); pk = floor(pk / 256.0);
    mie = mod(pk, 16.0) / 15.0; warm = floor(pk / 16.0) / 7.0;
    float a = az * (6.2831853 / 512.0), e = (el / 255.0 - 0.5) * 3.1415927;
    return vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a));
  }
`;

let patched = false;
// Replace the fog chunks once, before any material compiles.
export function installScatter() {
  if (patched) return;
  patched = true;
  C.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  #ifndef FOG_EXP2
    varying vec3 vFogRay;
  #endif
#endif`;
  C.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  #ifndef FOG_EXP2
    vFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;      // camera to point, world axes
  #endif
#endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform highp float fogNear;
    uniform highp float fogFar;
    varying vec3 vFogRay;
    ${SCATTER_GLSL}
    ${DECODE_GLSL}
  #endif
#endif`;
  C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #else
    if ( fogFar >= 0.0 ) gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) );
    else {
      float fogDist = length( vFogRay ), fogMie, fogWarm;
      vec3 fogSun = scatterSun( - fogFar, fogMie, fogWarm );
      gl_FragColor.rgb = scatterHaze( gl_FragColor.rgb, fogColor, fogNear, fogSun, fogMie, fogWarm, vFogRay / max( fogDist, 1e-3 ), fogDist, cameraPosition.y, cameraPosition.y + vFogRay.y );
    }
  #endif
#endif`;
}

// Pack the sun and glow into one whole number (24 bits: exact in a 32-bit float).
export function packSun(dir, mie, warm) {
  const d = dir.clone().normalize();
  let az = Math.atan2(d.z, d.x); if (az < 0) az += Math.PI * 2;
  const el = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
  const ia = Math.round(az / (Math.PI * 2) * 512) % 512;
  const ie = THREE.MathUtils.clamp(Math.round((el / Math.PI + 0.5) * 255), 0, 255);
  const im = THREE.MathUtils.clamp(Math.round(mie * 15), 0, 15);
  const iw = THREE.MathUtils.clamp(Math.round(warm * 7), 0, 7);
  return ia + 512 * (ie + 256 * (im + 16 * iw));
}

export class ScatterFog extends THREE.Fog {
  // density: as FogExp2's; sun: direction the light comes from; mie: glow 0..1; warm: 0..1
  constructor(color, density, sun, mie = 0.25, warm = 0) {
    super(color, density, -1);
    this.isScatterFog = true;
    this.sun = sun.clone().normalize();
    this.mie = mie;
    this.warm = warm;
    this.far = -packSun(this.sun, mie, warm);
  }
  get density() { return this.near; }
  set density(v) { this.near = v; }
  clone() { return new ScatterFog(this.color, this.near, this.sun, this.mie, this.warm); }
}
