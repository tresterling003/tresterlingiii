// The game's master athlete model: assets/models/athlete/athlete_lod{0..3}.glb, made by
// tools/assets/import-player.mjs from "American Football Player" by blakeallen25 (CC BY 4.0,
// original kept in assets/source). Files are local to the game; no external URLs.
//
// Each GLB is one skinned mesh on the game's 19-bone skeleton (js/actors/rig.js) with extra
// per-vertex data: palette slot, jersey-number coordinates, baked occlusion, coach variant and
// stripe distance. The skeleton (joint positions sized to this model) rides in the file's extras.
import * as THREE from 'three';

const BASE = new URL('../../assets/models/athlete/', import.meta.url);

// The texture atlas (tools/assets/lib/atlas.mjs): albedo (sRGB), normal, roughness/metal, team mask.
// level: 0 phones (small maps), 1 Quest (large albedo), 2 desktops and newer headsets (all large).
export function loadAthleteTextures(atlas, level = 1) {
  const pick = (o, big) => { const k = Object.keys(o).map(Number).sort((a, b) => a - b); return o[big ? k[k.length - 1] : k[0]]; };
  const load = (name, srgb) => new Promise((res, rej) => new THREE.TextureLoader().load(new URL(name, BASE).href, (t) => {
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; res(t);
  }, undefined, rej));
  return Promise.all([load(pick(atlas.albedo, level >= 1), true), load(pick(atlas.normal, level >= 2)), load(pick(atlas.mr, true)), load(pick(atlas.mask, level >= 1))])
    .then(([texAlbedo, texNormal, texMR, texMask]) => ({ texAlbedo, texNormal, texMR, texMask }));
}
const cache = new Map();

export function loadAthleteLOD(lod) {
  const l = Math.max(0, Math.min(3, lod | 0));
  if (!cache.has(l)) {
    cache.set(l, fetch(new URL(`athlete_lod${l}.glb`, BASE))
      .then((r) => { if (!r.ok) throw new Error(`athlete_lod${l}.glb: HTTP ${r.status}`); return r.arrayBuffer(); })
      .then(parseGLB)
      .catch((e) => { cache.delete(l); throw e; }));
  }
  return cache.get(l);
}

const CTOR = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

// Minimal GLB reader: the JSON chunk, the binary chunk, and the accessors of the first mesh.
export function parseGLB(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB file');
  let off = 12, json = null, bin = -1;
  while (off + 8 <= buf.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true), start = off + 8;
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, start, len)));
    else if (type === 0x004e4942) bin = start;
    off = start + len;
  }
  if (!json || bin < 0) throw new Error('GLB without JSON or binary chunk');
  const read = (ai) => {
    const a = json.accessors[ai], v = json.bufferViews[a.bufferView], Ctor = CTOR[a.componentType], k = SIZE[a.type];
    const start = bin + (v.byteOffset || 0) + (a.byteOffset || 0), el = Ctor.BYTES_PER_ELEMENT * k;
    if (!v.byteStride || v.byteStride === el) return new Ctor(buf.slice(start, start + a.count * el));
    const out = new Ctor(a.count * k), src = new DataView(buf); // interleaved
    const get = { 1: 'getUint8', 2: 'getUint16', 4: Ctor === Float32Array ? 'getFloat32' : 'getUint32' }[Ctor.BYTES_PER_ELEMENT];
    for (let i = 0; i < a.count; i++) for (let c = 0; c < k; c++) out[i * k + c] = src[get](start + i * v.byteStride + c * Ctor.BYTES_PER_ELEMENT, true);
    return out;
  };
  const prim = json.meshes[0].primitives[0];
  const attrs = {};
  for (const [name, ai] of Object.entries(prim.attributes)) attrs[name] = read(ai);
  return { attrs, index: read(prim.indices), info: (json.extras && json.extras.gridiron) || {} };
}
