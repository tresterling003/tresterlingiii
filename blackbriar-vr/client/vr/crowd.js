// The stored mannequins are ~65k triangles each, far too many for a headset. While in VR they use simplified copies, and only the
// ones with a clear line to the viewer are drawn. The Monitor itself always stays full detail.
import * as THREE from 'three';
import { LITE } from '../lite.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const RATIO = 0.16;
export class VRCrowd {
  constructor(groups) { this.groups = groups.filter(g => g.group && g.spots.length); this.full = new Map(); this.low = new Map(); this.on = false; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0); this.key = ''; }
  meshes(f) { for (const g of this.groups) for (const im of g.group.children) f(im, g); }
  async prepare() { // done once, before the first session
    if (LITE) return this.meshes((im) => { this.full.set(im, im.geometry); this.low.set(im, im.geometry); }); // already small
    const { MeshoptSimplifier } = await import('../vendor/meshopt_simplifier.js'); await MeshoptSimplifier.ready; this.meshes((im) => {
      if (this.low.has(im)) return; this.full.set(im, im.geometry); let g = im.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g.morphAttributes = {}; g = mergeVertices(g, 1e-5);
      const idx = new Uint32Array(g.index.array), pos = new Float32Array(g.attributes.position.array), want = Math.max(36, Math.floor(idx.length * RATIO / 3) * 3), [out] = MeshoptSimplifier.simplify(idx, pos, 3, want, 0.02, []);
      g.setIndex(new THREE.BufferAttribute(out, 1)); g.computeVertexNormals(); const n = g.attributes.position.count; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.computeBoundingSphere(); this.low.set(im, g); });
  }
  enable(on) {
    if (on === this.on || (on && !this.low.size)) return; this.on = on; this.key = '';
    for (const g of this.groups) for (const sp of g.spots) sp._vrRefs ||= (sp._refs || []).slice();
    this.meshes((im) => { im.geometry = on ? this.low.get(im) : this.full.get(im); });
    if (!on) this.show(() => true, true);
  }
  // keep(sp): should this one be drawn? Instances are packed to the front so hidden ones cost nothing
  show(keep, force) {
    const vis = []; let key = ''; for (const g of this.groups) for (const sp of g.spots) { if (!sp._vrRefs) continue; const k = keep(sp); key += k ? 1 : 0; vis.push([sp, k, g.y]); } if (key === this.key && !force) return; this.key = key;
    const n = new Map(); this.meshes((im) => n.set(im, 0));
    for (const [sp, k, y] of vis) { sp._refs = []; if (!k) continue; this.m.compose(this.p.set(sp.x, y, sp.z), this.q.setFromAxisAngle(this.up, sp.yaw), this.one); for (const [im] of sp._vrRefs) { const i = n.get(im); n.set(im, i + 1); im.setMatrixAt(i, this.m); sp._refs.push([im, i]); } }
    this.meshes((im) => { im.count = n.get(im); im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true; im.boundingSphere = null; });
  }
}
