// Shared bits for the game-day places (locker room, tunnel): a merged-geometry builder with
// texture coordinates and vertex colours ("baked" light and shade, one draw call per material),
// CC0 photo textures (Poly Haven, see assets/tex/CREDITS.md), canvas textures, and the golden
// waypoint marker that floats over where to go next.
import * as THREE from 'three';

const TEX_BASE = new URL('../../assets/tex/', import.meta.url).href;
const texCache = new Map();
const _L = new THREE.Vector3(0.35, 0.8, 0.5).normalize();

// A tiling photo texture (shared, never disposed: they're tiny and reused every game day).
export function photoTex(name) {
  let t = texCache.get(name);
  if (!t) {
    t = new THREE.TextureLoader().load(TEX_BASE + name + '.jpg');
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(name, t);
  }
  return t;
}

// A canvas texture: draw(g, w, h) paints it.
export function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const css = (c, k = 1) => {
  const r = Math.min(255, ((c >> 16) & 255) * k) | 0, g = Math.min(255, ((c >> 8) & 255) * k) | 0, b = Math.min(255, (c & 255) * k) | 0;
  return `rgb(${r},${g},${b})`;
};

// Boxes and quads with uv (in metres / tile) and per-vertex colour. Light: a function giving a
// brightness for a point (x, y, z), so corners darken and things near the LED strips glow.
export class UVBuilder {
  constructor(tile = 1, light = null) { this.pos = []; this.uv = []; this.col = []; this.tile = tile; this.light = light; }
  vert(p, u, v, c) {
    this.pos.push(p[0], p[1], p[2]); this.uv.push(u / this.tile, v / this.tile);
    const k = this.light ? this.light(p[0], p[1], p[2]) : 1;
    this.col.push(c.r * k, c.g * k, c.b * k);
  }
  // a quad a-b-c-d (counter-clockwise seen from the front); uvs from the two edge lengths
  quad(a, b, c, d, color, u0 = 0, v0 = 0) {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    this.vert(a, u0, v0, color); this.vert(b, u0 + w, v0, color); this.vert(c, u0 + w, v0 + h, color);
    this.vert(a, u0, v0, color); this.vert(c, u0 + w, v0 + h, color); this.vert(d, u0, v0 + h, color);
  }
  // a raw-uv quad (atlas decals)
  quadUV(a, b, c, d, color, u0, v0, u1, v1) {
    const t = this.tile; this.tile = 1;
    this.vert(a, u0, v0, color); this.vert(b, u1, v0, color); this.vert(c, u1, v1, color);
    this.vert(a, u0, v0, color); this.vert(c, u1, v1, color); this.vert(d, u0, v1, color);
    this.tile = t;
  }
  // T: optional (x, y, z) => [x, y, z] placing the box (a locker built along a wall)
  box(x0, x1, y0, y1, z0, z1, color, faces = 'all', T = null) {
    const P = T || ((x, y, z) => [x, y, z]);
    const all = faces === 'all';
    const side = color.clone().multiplyScalar(0.86), low = color.clone().multiplyScalar(0.72);
    if (all || faces.includes('t')) this.quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), color);
    if (all || faces.includes('b')) this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), low);
    if (all || faces.includes('f')) this.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), side); // +z
    if (all || faces.includes('k')) this.quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), side); // -z
    if (all || faces.includes('r')) this.quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), low);  // +x
    if (all || faces.includes('l')) this.quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), low);  // -x
  }
  // any three.js geometry, placed by a matrix, shaded by its normals (helmets, the trophy)
  geo(g, m, color, shine = 0) {
    const src = g.index ? g.toNonIndexed() : g;
    const p = src.attributes.position, n = src.attributes.normal;
    const v = new THREE.Vector3(), nv = new THREE.Vector3(), L = _L, c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      nv.fromBufferAttribute(n, i).transformDirection(m);
      const d = Math.max(0, nv.dot(L));
      const k = 0.45 + 0.55 * d + shine * Math.pow(d, 12);
      c.copy(color).multiplyScalar(k);
      this.vert([v.x, v.y, v.z], 0, 0, c);
    }
    if (src !== g) src.dispose();
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, material);
  }
}

// The golden diamond over where to go next (bobs and spins; drawn over everything nearby).
export class Waypoint {
  constructor(parent) {
    const geo = new THREE.OctahedronGeometry(0.16, 0).scale(1, 1.35, 1);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffc629, toneMapped: false, fog: false }));
    const edge = new THREE.Mesh(geo.clone().scale(1.25, 1.25, 1.25), new THREE.MeshBasicMaterial({ color: 0x5a3d00, side: THREE.BackSide, toneMapped: false, fog: false }));
    this.mesh.add(edge);
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    parent.add(this.mesh);
    this.t = 0; this.y = 0;
  }
  set(x, y, z) { if (x == null) { this.mesh.visible = false; return; } this.mesh.visible = true; this.mesh.position.set(x, y, z); this.y = y; }
  update(dt) {
    if (!this.mesh.visible) return;
    this.t += dt;
    this.mesh.position.y = this.y + Math.sin(this.t * 2.4) * 0.08;
    this.mesh.rotation.y += dt * 1.6;
  }
}

// Camera flashes: little bright cards that pop and fade at the given spots.
export class Flashes {
  constructor(parent, spots) {
    this.spots = spots;
    const tex = canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,250,235,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    this.sprites = spots.map((s) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: THREE.AdditiveBlending }));
      sp.position.set(s.x, s.y, s.z); sp.scale.setScalar(0.9); sp.material.opacity = 0;
      parent.add(sp);
      return { sp, t: Math.random() * 2, next: 0.3 + Math.random() * 1.6 };
    });
    this.rate = 1;
  }
  update(dt, onFlash) {
    for (const f of this.sprites) {
      f.t += dt * this.rate;
      if (f.t >= f.next) { f.t = 0; f.next = 0.4 + Math.random() * 2.2; f.sp.material.opacity = 1; if (onFlash) onFlash(f.sp.position); }
      f.sp.material.opacity = Math.max(0, f.sp.material.opacity - dt * 7);
    }
  }
}

export function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const m = o.material;
    if (m) for (const mm of Array.isArray(m) ? m : [m]) {
      for (const k of ['map', 'emissiveMap']) if (mm[k] && !Array.from(texCache.values()).includes(mm[k])) mm[k].dispose();
      mm.dispose();
    }
  });
  if (obj.parent) obj.parent.remove(obj);
}
