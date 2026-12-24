import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Geo = THREE.BufferGeometry;

class Mesher {
  p: number[] = []; n: number[] = []; t: number[] = []; i: number[] = [];
  v(p: number[], n: number[], u: number, v: number) { this.p.push(...p); this.n.push(...n); this.t.push(u, v); return this.p.length / 3 - 1; }
  /** Adds a triangle, flipping it if needed to agree with the vertex normals. */
  tri(a: number, b: number, c: number) {
    const P = this.p, N = this.n, g = (k: number, o: number) => P[k * 3 + o];
    const ux = g(b, 0) - g(a, 0), uy = g(b, 1) - g(a, 1), uz = g(b, 2) - g(a, 2);
    const vx = g(c, 0) - g(a, 0), vy = g(c, 1) - g(a, 1), vz = g(c, 2) - g(a, 2);
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const s = (k: number) => cx * N[k * 3] + cy * N[k * 3 + 1] + cz * N[k * 3 + 2];
    if (s(a) + s(b) + s(c) >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
  }
  quad(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }
  done(): Geo {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    g.setIndex(this.i);
    return g;
  }
}

/** Bevelled box, centred on the origin, UVs in metres. Bevels blend between face normals, so edges catch light. */
export function box(w: number, h: number, d: number, o: { bevel?: number; seg?: number; grain?: 'x' | 'y' | 'z' } = {}): Geo {
  const S = [w / 2, h / 2, d / 2], b = Math.min(o.bevel ?? 0.004, w / 2.01, h / 2.01, d / 2.01), seg = o.seg ?? 0.16;
  const grain = o.grain ? 'xyz'.indexOf(o.grain) : S.indexOf(Math.max(...S));
  const m = new Mesher();
  const uvOf = (p: number[], ax: number): [number, number] => {
    const [a, c] = [0, 1, 2].filter(k => k !== ax);
    // Texture U runs along the wood grain.
    return grain === c ? [p[c], p[a]] : [p[a], p[c]];
  };
  const cuts = (len: number) => Math.max(1, Math.min(24, Math.round(len / seg)));
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const [a, c] = [0, 1, 2].filter(k => k !== ax), A = S[a] - b, C = S[c] - b, na = cuts(2 * A), nc = cuts(2 * C);
    const n = [0, 0, 0]; n[ax] = sg;
    const id: number[][] = [];
    for (let i = 0; i <= na; i++) {
      id.push([]);
      for (let j = 0; j <= nc; j++) {
        const p = [0, 0, 0]; p[ax] = sg * S[ax]; p[a] = -A + 2 * A * i / na; p[c] = -C + 2 * C * j / nc;
        id[i].push(m.v(p, n, ...uvOf(p, ax)));
      }
    }
    for (let i = 0; i < na; i++) for (let j = 0; j < nc; j++) m.quad(id[i][j], id[i + 1][j], id[i + 1][j + 1], id[i][j + 1]);
  }
  if (b > 0.0005) {
    for (let ax = 0; ax < 3; ax++) { // edges running along ax
      const [a, c] = [0, 1, 2].filter(k => k !== ax), L = S[ax] - b, cnt = cuts(2 * L);
      for (const sa of [-1, 1]) for (const sc of [-1, 1]) {
        let prev: number[] | null = null;
        for (let i = 0; i <= cnt; i++) {
          const t = -L + 2 * L * i / cnt;
          const p1 = [0, 0, 0], p2 = [0, 0, 0], n1 = [0, 0, 0], n2 = [0, 0, 0];
          p1[ax] = p2[ax] = t;
          p1[a] = sa * S[a]; p1[c] = sc * (S[c] - b); n1[a] = sa;
          p2[a] = sa * (S[a] - b); p2[c] = sc * S[c]; n2[c] = sc;
          const cur = [m.v(p1, n1, ...uvOf(p1, a)), m.v(p2, n2, ...uvOf(p2, a))];
          if (prev) m.quad(prev[0], prev[1], cur[1], cur[0]);
          prev = cur;
        }
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const s = [x, y, z];
      const ids = [0, 1, 2].map(ax => {
        const p = s.map((q, k) => q * (S[k] - (k === ax ? 0 : b))), n = [0, 0, 0]; n[ax] = s[ax];
        return m.v(p, n, p[0], p[1]);
      });
      m.tri(ids[0], ids[1], ids[2]);
    }
  }
  return m.done();
}

/** Surface of revolution from [radius, y] points. Sharp corners: repeat the point. */
export function lathe(pts: [number, number][], seg = 24): Geo {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg);
  const uv = g.attributes.uv, R = Math.max(...pts.map(p => p[0]));
  const len = pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * R * 6.283, uv.getY(i) * len);
  return g;
}

export function cyl(r0: number, r1: number, h: number, seg = 16): Geo {
  return lathe([[0, -h / 2], [r0, -h / 2], [r0, -h / 2], [r1, h / 2], [r1, h / 2], [0, h / 2]], seg);
}

export function tube(points: number[][], r: number, seg = 24, rad = 8, closed = false): Geo {
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...(p as [number, number, number]))), closed, 'centripetal');
  return new THREE.TubeGeometry(c, seg, r, rad, closed);
}

export function sphere(r: number, w = 20, h = 14): Geo { return new THREE.SphereGeometry(r, w, h); }

/** Parametric sheet. f maps u,v in 0..1 to a position. */
export function surf(nu: number, nv: number, f: (u: number, v: number) => [number, number, number], uvScale: [number, number] = [1, 1]): Geo {
  const p: number[] = [], t: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    p.push(...f(i / nu, j / nv)); t.push(i / nu * uvScale[0], j / nv * uvScale[1]);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Extrudes a 2D outline (x,y, counter-clockwise) along z, centred. Flat shaded, UVs in metres. */
export function sweep(outline: [number, number][], length: number, seg = 0.25): Geo {
  const m = new Mesher(), n = Math.max(1, Math.round(length / seg));
  let run = 0;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 1e-6) return;
    const nn = [dy / l, -dx / l, 0];
    let prev: number[] | null = null;
    for (let k = 0; k <= n; k++) {
      const z = -length / 2 + length * k / n;
      const cur = [m.v([a[0], a[1], z], nn, z, run), m.v([b[0], b[1], z], nn, z, run + l)];
      if (prev) m.quad(prev[0], prev[1], cur[1], cur[0]);
      prev = cur;
    }
    run += l;
  });
  for (const s of [-1, 1]) {
    const tris = THREE.ShapeUtils.triangulateShape(outline.map(o => new THREE.Vector2(...o)), []);
    const ids = outline.map(o => m.v([o[0], o[1], s * length / 2], [0, 0, s], o[0], o[1]));
    tris.forEach(t => m.tri(ids[t[0]], ids[t[1]], ids[t[2]]));
  }
  return m.done();
}

/** Soft pillow shape. */
export function pillow(w: number, h: number, d: number, seed = 0): Geo {
  const half = (top: number) => surf(22, 16, (u, v) => {
    const x = u * 2 - 1, z = v * 2 - 1;
    const e = Math.pow(Math.max(0, (1 - Math.pow(Math.abs(x), 3.2)) * (1 - Math.pow(Math.abs(z), 3.2))), 0.42);
    const pinch = 1 - 0.07 * (1 - Math.abs(x)) * z * z - 0.07 * (1 - Math.abs(z)) * x * x;
    const wr = Math.sin(x * 9 + seed + z * 4) * Math.sin(z * 7 + seed * 2) * 0.05 * Math.pow(Math.abs(x * z), 0.5);
    return [x * w / 2 * pinch, top * h / 2 * (e + wr * e), -top * z * d / 2 * pinch];
  }, [w, d]);
  return join([half(1), half(-1)], 1e-4);
}

export function xf(g: Geo, pos: number[] = [0, 0, 0], rot: number[] = [0, 0, 0], scale: number | number[] = 1): Geo {
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...(pos as [number, number, number])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot as [number, number, number]))),
    new THREE.Vector3(...(s as [number, number, number]))));
}

/** Joins geometries that have position, normal, uv and optionally color. */
export function join(gs: Geo[], weld = 0): Geo {
  const out = new THREE.BufferGeometry(), idx: number[] = [];
  let base = 0;
  const hasColor = gs.some(g => g.attributes.color);
  const cat = { position: [] as number[], normal: [] as number[], uv: [] as number[], color: [] as number[] };
  for (const g of gs) {
    const n = g.attributes.position.count;
    for (const k of ['position', 'normal', 'uv'] as const) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i++) cat[k].push(a[i]); }
    if (hasColor) { const c = g.attributes.color?.array; for (let i = 0; i < n * 3; i++) cat.color.push(c ? c[i] : 1); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base);
    else for (let i = 0; i < n; i++) idx.push(i + base);
    base += n;
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(cat.position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(cat.normal, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(cat.uv, 2));
  if (hasColor) out.setAttribute('color', new THREE.Float32BufferAttribute(cat.color, 3));
  out.setIndex(idx);
  return weld ? mergeVertices(out, weld) : out;
}

/** Vertex tint, so one material can serve many colours. Input is sRGB. */
export function tint(g: Geo, color: THREE.ColorRepresentation): Geo {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
