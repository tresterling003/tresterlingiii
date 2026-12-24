import * as THREE from 'three';
import { join, tint, type Geo } from './geo';
import { GROUPS, type Look, type Materials, type Region } from './materials';

export type Zone = string;
export interface AABB { min: [number, number, number]; max: [number, number, number] }
export interface Hole { a: number; b: number; y0: number; y1: number }
/** Lights known to the baker. aim: omit for a bare bulb; otherwise a downlight cone or a lampshade profile. */
/** An area light is a rectangle: pos is a corner, u and v its edges, and it shines along u x v. */
export interface BakeLight { group: number; region: Region; pos: number[]; power: number; kind: 'shade' | 'down' | 'bulb' | 'area'; u?: number[]; v?: number[] }

interface Tile { x: number; y: number; w: number; h: number; o: number[]; u: number[]; v: number[]; n: number[]; du: number; dv: number }
interface Part { zone: Zone; look: string; geo: Geo }

const ATLAS = { w: 1024, h: 512 };

/**
 * Collects the fixed parts of an environment, merges them into few draw calls, and keeps the
 * collision, walking and light-baking data that goes with them.
 */
export class Stage {
  readonly solids: AABB[] = [];
  readonly walk: { x0: number; z0: number; x1: number; z1: number; wall?: boolean }[] = [];
  readonly lights: BakeLight[] = [];
  readonly zones: Record<Zone, THREE.Group> = {};
  /** Box the light probes fill, and how many there are along each axis. */
  probes = { min: [-3, 0.15, -3], max: [3, 2.6, 3], n: [13, 5, 13] };
  private modelMats = new Map<string, THREE.MeshStandardMaterial>();
  private parts: Part[] = [];
  private tiles: Tile[] = [];
  private shells: { zone: Zone; look: Look; tile: Tile; quads: number[][]; color: string }[] = [];
  private shelf = { x: 1, y: 1, h: 0 };
  readonly built: { zone: Zone; mesh: THREE.Mesh; mode: 'vertex' | 'atlas' }[] = [];

  /** density: lightmap texels per metre, by zone. The zone called 'hall' has its own set of light groups. */
  constructor(readonly mats: Materials, zones: Zone[] = ['main'], private density: Record<Zone, number> = {}) { for (const z of zones) this.zones[z] = new THREE.Group(); }
  private dens(z: Zone) { return this.density[z] ?? 34; }

  /** Adds a fixed, vertex-lit piece. */
  add(zone: Zone, look: Look, geo: Geo, color: THREE.ColorRepresentation = '#ffffff', solid = false) {
    if (!geo.attributes.color) tint(geo, color);
    this.parts.push({ zone, look, geo });
    if (solid) this.solidOf(geo);
    return geo;
  }
  /** Adds a loaded model as fixed scenery, so it is baked with everything else and casts soft shadow. */
  model(zone: Zone, src: THREE.Object3D, pos: number[], rotY = 0, scale: number | number[] = 1, solid = true, color: THREE.ColorRepresentation = '#ffffff') {
    const m = new THREE.Matrix4().compose(new THREE.Vector3().fromArray(pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3().fromArray(scale)), box = new THREE.Box3();
    src.updateMatrixWorld(true);
    src.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return; const g = flatten(o.geometry as Geo); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(m, o.matrixWorld)); tint(g, color);
      const mat = o.material as THREE.MeshStandardMaterial, key = 'model:' + mat.uuid; this.modelMats.set(key, mat);
      this.parts.push({ zone, look: key, geo: g }); g.computeBoundingBox(); box.union(g.boundingBox!);
    });
    if (solid) this.solids.push({ min: box.min.toArray(), max: box.max.toArray() });
    return box;
  }
  private material(look: string, mode: 'vertex' | 'atlas', region: Region) {
    const src = this.modelMats.get(look); if (!src) return this.mats.get(look as Look, mode, region);
    const m = src.clone(); m.vertexColors = true; return this.mats.wire(m, mode, region);
  }
  solidOf(geo: Geo) {
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    this.solids.push({ min: b.min.toArray(), max: b.max.toArray() });
  }
  solid(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) { this.solids.push({ min: [x0, y0, z0], max: [x1, y1, z1] }); }
  /** Area the player cannot walk through. */
  block(x0: number, z0: number, x1: number, z1: number, wall = false) { this.walk.push({ x0, z0, x1, z1, wall }); }

  private alloc(w: number, h: number, zone: Zone) {
    const d = this.dens(zone), tw = Math.max(3, Math.ceil(w * d) + 1), th = Math.max(3, Math.ceil(h * d) + 1), s = this.shelf;
    if (s.x + tw + 1 > ATLAS.w) { s.x = 1; s.y += s.h + 1; s.h = 0; }
    const r = { x: s.x, y: s.y, w: tw, h: th };
    s.x += tw + 1; s.h = Math.max(s.h, th);
    if (s.y + s.h > ATLAS.h) throw new Error('Lightmap atlas is full');
    return r;
  }

  /** Flat lightmapped surface. o = corner, u and v = edge vectors in metres, normal = u x v. Holes are cut in u,v space. */
  shell(zone: Zone, look: Look, o: number[], u: number[], v: number[], color = '#ffffff', holes: Hole[] = []) {
    const du = Math.hypot(...u), dv = Math.hypot(...v), U = u.map(k => k / du), V = v.map(k => k / dv);
    const n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const tile: Tile = { x: 0, y: 0, w: 0, h: 0, o, u: U, v: V, n, du, dv };
    this.tiles.push(tile);
    const us = [...new Set([0, du, ...holes.flatMap(h => [h.a, h.b])])].sort((a, b) => a - b);
    const vs = [...new Set([0, dv, ...holes.flatMap(h => [h.y0, h.y1])])].sort((a, b) => a - b);
    const quads: number[][] = [];
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
      const cu = (us[i] + us[i + 1]) / 2, cv = (vs[j] + vs[j + 1]) / 2;
      if (holes.some(h => cu > h.a && cu < h.b && cv > h.y0 && cv < h.y1)) continue;
      quads.push([us[i], vs[j], us[i + 1], vs[j + 1]]);
    }
    this.shells.push({ zone, look, tile, quads, color });
  }

  /** Upright wall from (x0,z0) to (x1,z1), facing its left-hand side when walking that way. Adds collision. */
  wall(zone: Zone, look: Look, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, color = '#ffffff', holes: Hole[] = [], collide = true) {
    this.shell(zone, look, [x0, y0, z0], [x1 - x0, 0, z1 - z0], [0, y1 - y0, 0], color, holes.map(h => ({ ...h, y0: h.y0 - y0, y1: h.y1 - y0 })));
    if (!collide) return;
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, t = 0.09; // thickness behind the face
    const put = (a: number, b: number, ya: number, yb: number) => {
      const xs = [x0 + ux * a, x0 + ux * b, x0 + ux * a + uz * t, x0 + ux * b + uz * t], zs = [z0 + uz * a, z0 + uz * b, z0 + uz * a - ux * t, z0 + uz * b - ux * t];
      this.solids.push({ min: [Math.min(...xs), ya, Math.min(...zs)], max: [Math.max(...xs), yb, Math.max(...zs)] });
      if (ya < 0.4) this.block(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), true);
    };
    const cuts = [...holes].sort((a, b) => a.a - b.a);
    let at = 0;
    for (const h of cuts) {
      if (h.a > at) put(at, h.a, y0, y1);
      if (h.y0 > y0) put(h.a, h.b, y0, h.y0);
      if (h.y1 < y1) put(h.a, h.b, h.y1, y1);
      at = h.b;
    }
    if (at < len) put(at, len, y0, y1);
  }

  /** Merges everything. Vertex order is deterministic, which is what lets baked data be stored separately. */
  finish() {
    const region = (z: Zone): Region => (z === 'hall' ? 'hall' : 'room');
    const keys = [...new Set(this.parts.map(p => `${p.zone}|${p.look}`))];
    for (const k of keys) {
      const [zone, look] = k.split('|');
      const geo = join(this.parts.filter(p => p.zone === zone && p.look === look).map(p => p.geo));
      geo.setAttribute('aBake', new THREE.BufferAttribute(new Uint8Array(geo.attributes.position.count * 4).fill(60), 4, true));
      this.mount(zone, new THREE.Mesh(geo, this.material(look, 'vertex', region(zone))), 'vertex');
    }
    // Tallest first packs the atlas tightly.
    for (const t of [...this.shells].sort((a, b) => b.tile.dv * this.dens(b.zone) - a.tile.dv * this.dens(a.zone))) Object.assign(t.tile, this.alloc(t.tile.du, t.tile.dv, t.zone));
    const sk = [...new Set(this.shells.map(s => `${s.zone}|${s.look}`))];
    for (const k of sk) {
      const [zone, look] = k.split('|') as [Zone, Look], p: number[] = [], n: number[] = [], t: number[] = [], l: number[] = [], c: number[] = [], idx: number[] = [];
      for (const s of this.shells.filter(x => x.zone === zone && x.look === look)) {
        const T = s.tile, col = new THREE.Color(s.color);
        for (const [a, b, d, e] of s.quads) {
          const base = p.length / 3;
          for (const [uu, vv] of [[a, b], [d, b], [d, e], [a, e]]) {
            const P = T.o.map((q, i) => q + T.u[i] * uu + T.v[i] * vv);
            p.push(...P); n.push(...T.n); c.push(col.r, col.g, col.b);
            // World-aligned texture coordinates, so patterns continue across separate pieces.
            const wu = Math.abs(T.n[1]) > 0.5 ? [P[0], -P[2]] : [T.u[0] * P[0] + T.u[2] * P[2], P[1]];
            t.push(wu[0], wu[1]);
            l.push((T.x + 0.5 + uu / T.du * (T.w - 1)) / ATLAS.w, (T.y + 0.5 + vv / T.dv * (T.h - 1)) / ATLAS.h);
          }
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      for (const [name, arr, size] of [['position', p, 3], ['normal', n, 3], ['uv', t, 2], ['aLm', l, 2], ['color', c, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(arr, size));
      g.setIndex(idx);
      this.mount(zone, new THREE.Mesh(g, this.mats.get(look, 'atlas', region(zone))), 'atlas');
    }
    this.parts = []; this.shells = [];
  }
  private mount(zone: Zone, mesh: THREE.Mesh, mode: 'vertex' | 'atlas') {
    mesh.matrixAutoUpdate = false;
    this.zones[zone].add(mesh);
    this.built.push({ zone, mesh, mode });
  }

  // ---------- baked light, load and export ----------

  get vertexCount() { return this.built.filter(b => b.mode === 'vertex').reduce((s, b) => s + b.mesh.geometry.attributes.position.count, 0); }

  /** Returns false if the file was made for different geometry. */
  applyBake(buf: ArrayBuffer): boolean {
    const head = new Uint32Array(buf, 0, 8), f = new Float32Array(buf, 32, 8);
    const [magic, verts, aw, ah, px, py, pz, sig] = head;
    if (magic !== 0x614b || verts !== this.vertexCount || aw !== ATLAS.w || ah !== ATLAS.h || sig !== this.signature()) return false;
    let off = 64;
    for (const b of this.built) if (b.mode === 'vertex') {
      const n = b.mesh.geometry.attributes.position.count * 4;
      b.mesh.geometry.setAttribute('aBake', new THREE.BufferAttribute(new Uint8Array(buf, off, n), 4, true));
      off += n;
    }
    const t = new THREE.DataTexture(new Uint8Array(buf, off, aw * ah * 4), aw, ah, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; off += aw * ah * 4;
    this.setProbes(new Uint8Array(buf, off, px * py * pz * 6 * 4), px, py, pz, [f[1], f[2], f[3]], [f[4], f[5], f[6]]);
    this.mats.atlas.value = t; this.mats.scale.value = f[0];
    return true;
  }
  async loadBake(url: string): Promise<boolean> {
    this.applyFallback();
    try {
      const r = await fetch(url); if (!r.ok) { console.warn('[black box] No baked light at', url); return false; }
      let buf = await r.arrayBuffer();
      // Some servers unpack gzip on their own; only do it when the magic bytes are still there.
      const b = new Uint8Array(buf);
      if (b[0] === 0x1f && b[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const ok = this.applyBake(buf); if (!ok) console.warn('[black box] Light bake does not match the geometry. Run "npm run bake".'); return ok;
    } catch (e) { console.warn('[black box] No baked light:', e); return false; }
  }
  /** Flat light, so the game still runs before the first bake. */
  applyFallback() {
    const t = new THREE.DataTexture(new Uint8Array([90, 70, 70, 60]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true;
    this.mats.atlas.value = t; this.mats.scale.value = 3;
    this.setProbes(new Uint8Array(2 * 2 * 2 * 6 * 4).fill(70), 2, 2, 2, this.probes.min, this.probes.max.map((m, i) => m - this.probes.min[i]));
  }
  private setProbes(data: Uint8Array<ArrayBuffer>, x: number, y: number, z: number, min: number[], size: number[]) {
    const p = new THREE.Data3DTexture(data, x, y, z * 6);
    p.format = THREE.RGBAFormat; p.magFilter = p.minFilter = THREE.LinearFilter; p.needsUpdate = true;
    this.mats.probes.value = p;
    this.mats.probeMin.value.fromArray(min); this.mats.probeSize.value.fromArray(size);
  }
  /** Changes whenever fixed geometry changes, so stale light is never shown. */
  signature() {
    let h = 7;
    for (const b of this.built) { const a = b.mesh.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 5) h = (Math.imul(h, 31) + Math.round(a[i] * 1000)) >>> 0; }
    return h;
  }

  /** Everything the offline light baker needs. */
  exportForBake(albedo: Partial<Record<Look, number>>) {
    const tri: number[] = [], alb: number[] = [], src: number[] = [], vp: number[] = [], vn: number[] = [];
    let base = 0;
    for (const b of this.built) {
      const g = b.mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, I = g.index!, L = g.attributes.aLm?.array;
      const look = this.lookOf(b.mesh), k = albedo[look as Look] ?? 0.6;
      for (let i = 0; i < I.count; i++) {
        const a = I.getX(i);
        tri.push(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]);
        if (i % 3 === 0) alb.push(k * (0.3 * C[a * 3] + 0.5 * C[a * 3 + 1] + 0.2 * C[a * 3 + 2]));
        if (b.mode === 'vertex') src.push(base + a, 0); else src.push(-1 - L![a * 2] * ATLAS.w, L![a * 2 + 1] * ATLAS.h);
      }
      if (b.mode === 'vertex') { for (const x of P) vp.push(x); for (const x of N) vn.push(x); base += P.length / 3; }
    }
    return { atlas: ATLAS, verts: base, signature: this.signature(), tiles: this.tiles, lights: this.lights, probes: this.probes, split: !!this.zones.hall, tri, alb, src, vp, vn, groups: GROUPS };
  }
  private lookOf(m: THREE.Mesh) { return this.mats.lookName(m.material as THREE.Material); }
}
/** Plain float copy with only what the bake needs. Downloaded models store their numbers compressed. */
export function flatten(g: Geo): Geo {
  const o = new THREE.BufferGeometry(), n = g.attributes.position.count;
  for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) { const a = g.attributes[k], f = new Float32Array(n * size); if (a) for (let i = 0; i < n; i++) { f[i * size] = a.getX(i); f[i * size + 1] = a.getY(i); if (size === 3) f[i * size + 2] = a.getZ(i); } o.setAttribute(k, new THREE.BufferAttribute(f, size)); }
  o.setIndex(g.index ? Array.from({ length: g.index.count }, (_, i) => g.index!.getX(i)) : Array.from({ length: n }, (_, i) => i));
  return o;
}
