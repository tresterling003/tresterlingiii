import * as THREE from 'three';
import skinColorUrl from '../assets/skins-color.webp?inline';
import skinShapeUrl from '../assets/skins-shape.jpg?inline';
import leavesUrl from '../assets/leaves.webp?inline';
import wavesUrl from '../assets/waves.jpg?inline';

/** What a surface is made of. Numbers up to 14 are pictures in the shared sheet; the rest are plain finishes. */
export const SKIN = { none: 0, grass: 1, sand: 2, rock: 3, soil: 4, asphalt: 5, slab: 6, cobble: 7, roof: 8, wood: 9, siding: 10, plaster: 11, brick: 12, bark: 13, cloth: 14, metal: 16, gloss: 17 } as const;
/** Metres covered by one repeat of each picture. */
export const TILE = [1, 3, 3, 4.5, 2.6, 3, 4.2, 4.4, 3.4, 2.3, 1.9, 4, 3.2, 1.4, 0.7];
const LAYERS = 14, SIZE = 512;

/** `rich` turns on pictures, shine and sky reflections. `post` adds the camera effects used on a computer. `lite` plants less grass, for phones and headsets. */
export const LOOK = { rich: true, post: true, fixed: false, lite: false };
export const TEX = {
  color: { value: null as THREE.DataArrayTexture | null }, shape: { value: null as THREE.DataArrayTexture | null },
  leaves: null as THREE.Texture | null, waves: { value: null as THREE.Texture | null },
};

async function picture(url: string): Promise<HTMLImageElement> { const i = new Image(); i.src = url; await i.decode(); return i; }
function layers(img: HTMLImageElement, aniso: number): THREE.DataArrayTexture {
  const c = document.createElement('canvas');
  c.width = SIZE; c.height = SIZE * LAYERS;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, c.width, c.height).data.buffer), SIZE, SIZE, LAYERS);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}
/** Unpack every picture before the world is first drawn. */
export async function loadLook(renderer: THREE.WebGLRenderer): Promise<void> {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), get = (u: string) => picture(u);
  const [leaves, waves] = await Promise.all([get(leavesUrl), get(wavesUrl)]);
  const l = new THREE.Texture(leaves); l.colorSpace = THREE.SRGBColorSpace; l.anisotropy = 4; l.needsUpdate = true; TEX.leaves = l;
  const w = new THREE.Texture(waves); w.wrapS = w.wrapT = THREE.RepeatWrapping; w.anisotropy = 4; w.needsUpdate = true; TEX.waves.value = w;
  if (!LOOK.rich) return;
  const [a, b] = await Promise.all([get(skinColorUrl), get(skinShapeUrl)]);
  TEX.color.value = layers(a, aniso); TEX.shape.value = layers(b, aniso);
}

/** Tilts a surface by a picture's bumps without needing stored tangents. */
export const BUMP_GLSL = /* glsl */ `
uniform highp sampler2DArray skinColor; uniform highp sampler2DArray skinShape;
vec3 bumped(vec3 n, vec3 pos, vec2 uv, vec2 t){
  vec3 q0 = dFdx(pos), q1 = dFdy(pos); vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 q1p = cross(q1, n), q0p = cross(n, q0), T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
  float d = max(dot(T, T), dot(B, B)), k = d == 0.0 ? 0.0 : inversesqrt(d);
  return normalize(T * (t.x * k) + B * (t.y * k) + n);
}
vec3 inked(vec4 s){ return 4.0 * s.rgb * s.rgb; }
`;

type Params = THREE.MeshStandardMaterialParameters & { color?: THREE.ColorRepresentation };
/** The game's one lit material. Pieces built with Geo carry which picture to wear; `plain` ignores that. */
export function matter(params: Params = {}, plain = false): THREE.MeshStandardMaterial | THREE.MeshLambertMaterial {
  if (!LOOK.rich) { const { roughness: _r, metalness: _m, envMapIntensity: _e, ...rest } = params; return new THREE.MeshLambertMaterial(rest as THREE.MeshLambertMaterialParameters); }
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...params });
  if (plain) return mat;
  mat.onBeforeCompile = (s) => {
    s.uniforms.skinColor = TEX.color; s.uniforms.skinShape = TEX.shape;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 skin; varying vec3 vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = skin;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSkin;${BUMP_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float sk = floor(vSkin.z + 0.5); vec2 sdx = dFdx(vSkin.xy), sdy = dFdy(vSkin.xy); vec4 shp = vec4(0.5, 0.5, 1.0, 1.0);
        if (sk > 0.5 && sk < 15.0) { vec3 at = vec3(vSkin.xy, sk - 1.0); diffuseColor.rgb *= inked(textureGrad(skinColor, at, sdx, sdy)); shp = textureGrad(skinShape, at, sdx, sdy); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sk > 16.5 ? 0.28 : sk > 15.0 ? 0.3 : sk > 0.5 ? clamp(shp.b * 1.05, 0.25, 1.0) : roughness;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sk > 15.0 && sk < 16.5 ? 0.9 : metalness;')
      .replace('#include <normal_fragment_maps>', 'if (sk > 0.5 && sk < 15.0) normal = bumped(normal, -vViewPosition, vSkin.xy, (shp.xy * 2.0 - 1.0) * 1.1);');
  };
  mat.customProgramCacheKey = () => 'skins';
  return mat;
}

/** Window glass: mirrors the sky by day, glows when the lights are on. */
export function glassMaterial(): THREE.Material {
  if (!LOOK.rich) return new THREE.MeshBasicMaterial({ vertexColors: true });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0, envMapIntensity: 1.6 });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat lit = smoothstep(0.1, 0.4, vColor.r - vColor.b);\nvec3 glow = vColor.rgb * lit * 1.25; diffuseColor.rgb *= 0.4 * (1.0 - lit);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;');
  };
  mat.customProgramCacheKey = () => 'glass';
  return mat;
}
