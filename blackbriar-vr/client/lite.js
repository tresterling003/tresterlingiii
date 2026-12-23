// Light mode for standalone headsets. 1: Quest 1, Quest 2, Quest Pro and similar. 2: Quest 3 family. 0: everything else (unchanged).
// Everything heavy is prepared ahead of time in assets/lite (small models, small textures, baked lighting). Force with ?lite=0, 1 or 2.
import * as THREE from 'three';
const ua = navigator.userAgent, forced = new URLSearchParams(location.search).get('lite');
export const LITE = forced != null ? +forced : /OculusBrowser|Quest|PicoBrowser|Wolvic/i.test(ua) ? (/Quest 3/i.test(ua) ? 2 : 1) : 0;
export const TEXCAP = LITE === 1 ? 512 : LITE === 2 ? 1024 : 1e9;
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r = 0) { r = Math.min(Array.isArray(r) ? r[0] : r, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };

// Quest 1 class chips cannot afford physically based shading twice per frame. Same colours, textures and baked light, simpler maths.
const DROP = ['normalMap', 'normalScale', 'roughnessMap', 'metalnessMap', 'bumpMap', 'roughness', 'metalness', 'clearcoat', 'clearcoatRoughness', 'transmission', 'thickness', 'ior', 'envMapIntensity', 'sheen', 'sheenColor', 'sheenRoughness', 'specularIntensity', 'reflectivity', 'iridescence', 'attenuationColor', 'attenuationDistance', 'clearcoatNormalMap'];
class Plain extends THREE.MeshLambertMaterial {
  constructor(p = {}) {
    const q = { ...p }; for (const k of DROP) delete q[k]; super(q); this.roughness = p.roughness ?? 1; this.metalness = p.metalness ?? 0; this.envMapIntensity = 1; this.normalScale = new THREE.Vector2(1, 1);
    if (this.metalness > 0.5 && !p.map) this.color.multiplyScalar(0.7); // no reflections to carry it
  }
}
class Slim extends THREE.MeshStandardMaterial { constructor(p = {}) { const q = { ...p }; for (const k of ['normalMap', 'normalScale', 'roughnessMap', 'clearcoat', 'clearcoatRoughness', 'transmission', 'thickness', 'ior', 'sheen', 'sheenColor', 'sheenRoughness', 'specularIntensity', 'clearcoatNormalMap']) delete q[k]; super(q); } }
export const StdMat = LITE === 1 ? Plain : LITE === 2 ? Slim : THREE.MeshStandardMaterial;
export const PhysMat = LITE ? StdMat : THREE.MeshPhysicalMaterial;
export function liteMat(m) { // for materials that come out of model files
  if (!LITE || !m || !m.isMeshStandardMaterial || m instanceof StdMat) return m;
  const n = new StdMat({ color: m.color, map: m.map, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity, transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, vertexColors: m.vertexColors, roughness: m.roughness, metalness: m.map ? 0 : m.metalness }); n.name = m.name; Object.assign(n.userData, m.userData); return n;
}
export const texFile = (n) => LITE ? 'assets/lite/' + n + '.jpg' : 'assets/tex/' + n + '.jpg';

// ---------- loading, with progress ----------
let done = 0, total = 0; const say = () => window.__loadProgress && window.__loadProgress(total ? done / total : 0);
export async function getGLB(name) { // name like 'body' or 'props/dustpan'
  total++; try {
    if (LITE) { const r = await fetch('assets/lite/' + name.split('/').pop() + '.glb'); if (!r.ok) throw new Error(name + ' ' + r.status); return await r.arrayBuffer(); }
    const j = await (await fetch('assets/' + name + '.json')).json(), s = atob(j.glb), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer;
  } finally { done++; say(); }
}
// Lighting worked out ahead of time: one record per merged mesh, [vertex count u32, max f32, rgb bytes (square-root coded)...]
let BAKED = null, at = 0;
export async function loadBake() { if (!LITE) return; try { const r = await fetch('assets/lite/bake.gz'); if (!r.ok) return; let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2); if (h[0] === 31 && h[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); BAKED = b; } catch (e) { console.warn('bake', e); } }
export function nextBake(count) {
  if (!BAKED || at >= BAKED.byteLength) return null; const v = new DataView(BAKED, at), n = v.getUint32(0, true), max = v.getFloat32(4, true); if (n !== count) { console.warn('baked light does not match the building, computing it', n, count); BAKED = null; return null; }
  const src = new Uint8Array(BAKED, at + 8, n * 3), lut = new Float32Array(256), out = new Float32Array(n * 3); for (let i = 0; i < 256; i++) lut[i] = (i / 255) ** 2 * max; for (let i = 0; i < out.length; i++) out[i] = lut[src[i]]; at += 8 + Math.ceil(n * 3 / 4) * 4; return out;
}
export const bakeOut = []; // the build tool reads this
export const breathe = () => new Promise(r => setTimeout(r, 0)); // lets the loading screen repaint
