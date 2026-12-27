import * as THREE from 'three';

/** How a surface receives baked light: per vertex, from the lightmap atlas, or from the probe volume (moving things). */
export type LightMode = 'vertex' | 'atlas' | 'probe';
export type Region = 'room' | 'hall';

/** Physical look of each material. Tints come from vertex colours, so these stay few and batch well. */
const LOOKS = {
  walnut: { tex: 'walnut', size: 0.9, rough: 0.62, normal: 0.6 },
  linen: { tex: 'linen', size: 0.55, rough: 1, normal: 0.9 },
  weave: { tex: 'weave', size: 0.35, rough: 1, normal: 1.2 },
  leather: { tex: 'leather', size: 0.5, rough: 0.8, normal: 1 },
  marble: { tex: 'marble', size: 1.3, rough: 0.35, normal: 0.3 },
  checker: { tex: 'checker', size: 1.5, rough: 0.7, normal: 0.6 },
  tile: { tex: 'tile', size: 1.2, rough: 0.8, normal: 1 },
  metal: { tex: 'metal', size: 0.3, rough: 0.75, normal: 0.35, metal: 1 },
  plaster: { tex: 'plaster', size: 1.6, rough: 1, normal: 0.7 },
  carpet: { tex: 'carpet', size: 1.2, rough: 1, normal: 1 },
  wallpaper: { tex: 'wallpaper', size: 0.6, rough: 0.8, normal: 0.7 },
  hallCarpet: { tex: 'hallCarpet', size: 1.2, rough: 1, normal: 1 },
  paper: { tex: 'paper', size: 0.4, rough: 1, normal: 0.5 },
  planks: { tex: 'planks', size: 1.6, rough: 1, normal: 1 },
  brick: { tex: 'brick', size: 1.3, rough: 1, normal: 1 },
  stone: { tex: 'stone', size: 1.8, rough: 1, normal: 1 },
  concrete: { tex: 'concrete', size: 2, rough: 1, normal: 0.8 },
  peeling: { tex: 'peeling', size: 2.4, rough: 1, normal: 1 },
  oldtile: { tex: 'oldtile', size: 1.6, rough: 0.9, normal: 1 },
  slab: { tex: 'slab', size: 1.8, rough: 0.8, normal: 0.8 },
  rubber: { tex: 'rubber', size: 0.8, rough: 0.9, normal: 0.8 },
  sand: { tex: 'sand', size: 2.5, rough: 1, normal: 1 },
  rust: { tex: 'rust', size: 1.4, rough: 1, normal: 0.8, metal: 0.4 },
  asphalt: { tex: 'asphalt', size: 3, rough: 0.8, normal: 1.2 },
  darkbrick: { tex: 'darkbrick', size: 2, rough: 1, normal: 1.2 },
  pavement: { tex: 'pavement', size: 2, rough: 0.75, normal: 1 },
  dirtycarpet: { tex: 'dirtycarpet', size: 1.6, rough: 1, normal: 1 },
  dirtyconcrete: { tex: 'dirtyconcrete', size: 2.6, rough: 0.9, normal: 1 },
  damaged: { tex: 'damaged', size: 2.4, rough: 1, normal: 1.1 },
  stripes: { tex: 'stripes', size: 1, rough: 0.7 },
  dots: { tex: 'dots', size: 1.2, rough: 0.7 },
  neon: { tex: 'neon', size: 2.2, rough: 1 },
  grid: { tex: 'grid', size: 0.6, rough: 0.45 },
  chrome: { rough: 0.08, metal: 1 },
  brass: { rough: 0.26, metal: 1 },
  paint: { rough: 0.55 },
  gloss: { rough: 0.16 },
  plastic: { rough: 0.42 },
  matte: { rough: 0.95 },
} as const satisfies Record<string, { tex?: string; size?: number; rough: number; metal?: number; normal?: number }>;
export type Look = keyof typeof LOOKS;
export const isLook = (s: string): s is Look => s in LOOKS;

export const GROUPS = 4;
/** Light groups. room: 0 bedside lamps, 1 desk + entry, 2 bathroom, 3 window. hall: 0 near, 1 middle, 2 far, 3 spare. */
export class LightState {
  readonly color = { room: Array.from({ length: GROUPS }, () => new THREE.Vector3()), hall: Array.from({ length: GROUPS }, () => new THREE.Vector3()) };
}

export interface Maps { [k: string]: { c?: THREE.Texture; n?: THREE.Texture; r?: THREE.Texture } }

export class Materials {
  readonly lights = new LightState();
  readonly atlas = { value: null as THREE.Texture | null };
  readonly probes = { value: null as THREE.Data3DTexture | null };
  readonly probeMin = { value: new THREE.Vector3() };
  readonly probeSize = { value: new THREE.Vector3(1, 1, 1) };
  /** Largest baked value; bytes are stored as sqrt(value / scale). */
  readonly scale = { value: 1 };
  readonly mirrorX = { value: -1.2 };
  readonly key = { room: { value: new THREE.Vector3(-1.2, 1.7, 0.6) }, hall: { value: new THREE.Vector3(2.2, 2.4, 6.9) } };
  readonly envGain = { value: 1 };
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  constructor(private maps: Maps) {}
  dispose() { for (const m of this.cache.values()) m.dispose(); this.probes.value?.dispose(); this.atlas.value?.dispose(); }

  get(look: Look, mode: LightMode, region: Region = 'room', mirrored = false): THREE.MeshStandardMaterial {
    const id = `${look}|${mode}|${region}|${mirrored}`;
    let m = this.cache.get(id);
    if (!m) {
      const l: { tex?: string; size?: number; rough: number; metal?: number; normal?: number } = LOOKS[look];
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: l.rough, metalness: l.metal ?? 0 });
      if (l.tex) {
        const t = this.maps[l.tex], rep = 1 / l.size!; if (!t) throw new Error(`Texture set ${l.tex} was not loaded for this room`);
        for (const x of [t.c, t.n, t.r]) if (x) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(rep, rep); }
        m.map = t.c ?? null; m.normalMap = t.n ?? null; m.roughnessMap = t.r ?? null;
        m.normalScale.setScalar(l.normal ?? 1);
      }
      if (['linen', 'weave', 'paper'].includes(look)) m.side = THREE.DoubleSide;
      this.wire(m, mode, region, mirrored);
      this.cache.set(id, m);
    }
    return m;
  }

  /** Adds baked lighting to any standard material. */
  wire<T extends THREE.MeshStandardMaterial>(m: T, mode: LightMode, region: Region = 'room', mirrored = false): T {
    m.userData.region = region;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, {
        uGroup: { value: this.lights.color[region] }, uBakeScale: this.scale, uAtlas: this.atlas, uProbes: this.probes,
        uProbeMin: this.probeMin, uProbeSize: this.probeSize, uMirrorX: this.mirrorX, uKey: this.key[region], uEnvGain: this.envGain,
      });
      const V = mode === 'atlas' ? 'attribute vec2 aLm; varying vec2 vLm;' : mode === 'vertex' ? 'attribute vec4 aBake; varying vec4 vBake;' :
        'uniform mediump sampler3D uProbes; uniform vec3 uProbeMin, uProbeSize; uniform float uMirrorX; varying vec4 vBake;';
      const body = mode === 'atlas' ? 'vLm = aLm;' : mode === 'vertex' ? 'vBake = aBake * aBake;' : `
        vec3 bwp = (modelMatrix * vec4(transformed, 1.0)).xyz, bwn = normalize(mat3(modelMatrix) * objectNormal);
        ${mirrored ? 'bwp.x = 2.0 * uMirrorX - bwp.x; bwn.x = -bwn.x;' : ''}
        vec3 pc = clamp((bwp - uProbeMin) / uProbeSize, 0.0, 1.0);
        ivec3 pd = textureSize(uProbes, 0); float slab = float(pd.z) / 6.0;
        vec2 pxy = (pc.xy * (vec2(pd.xy) - 1.0) + 0.5) / vec2(pd.xy);
        float pz = pc.z * (slab - 1.0) + 0.5;
        vec3 n2 = bwn * bwn; vBake = vec4(0.0);
        for (int a = 0; a < 3; a++) {
          float s = float(a * 2) + (bwn[a] < 0.0 ? 1.0 : 0.0);
          vec4 q = texture(uProbes, vec3(pxy, (s * slab + pz) / float(pd.z)));
          vBake += q * q * n2[a];
        }`;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${V}\nvarying vec3 vKeyDir; uniform vec3 uKey;`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${body}\nvKeyDir = (viewMatrix * vec4(uKey, 1.0)).xyz - mvPosition.xyz;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform vec3 uGroup[${GROUPS}]; uniform float uBakeScale, uEnvGain; varying vec3 vKeyDir;
          ${mode === 'atlas' ? 'uniform sampler2D uAtlas; varying vec2 vLm;' : 'varying vec4 vBake;'}`)
        .replace('#include <lights_fragment_maps>', `
          ${mode === 'atlas' ? 'vec4 bk = texture2D(uAtlas, vLm); bk *= bk;' : 'vec4 bk = vBake;'}
          vec3 bakedE = (bk.r * uGroup[0] + bk.g * uGroup[1] + bk.b * uGroup[2] + bk.a * uGroup[3]) * uBakeScale;
          float relief = clamp(1.0 + 1.1 * dot(normal - nonPerturbedNormal, normalize(vKeyDir)), 0.35, 1.6);
          irradiance += bakedE * relief;
          #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
            float lum = dot(bakedE, vec3(0.3, 0.5, 0.2));
            radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * uEnvGain * clamp(0.35 + lum * 1.1, 0.0, 2.4);
          #endif`);
    };
    m.customProgramCacheKey = () => `bb-${mode}-${mirrored}`;
    return m;
  }

  lookName(m: THREE.Material): string { for (const [k, v] of this.cache) if (v === m) return k.split('|')[0]; return ''; }
  /** Every material built so far. */
  all() { return [...this.cache.values()]; }
}
