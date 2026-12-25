import * as THREE from 'three';
import { SKIN, TILE } from './look';

export interface Put {
  x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number;
  sx?: number; sy?: number; sz?: number;
  /** Brightness at the bottom and top of the piece, for a soft hand-painted shade. */
  shade?: [number, number];
  /** What the piece is made of; worked out from its colour when left out. */
  skin?: number;
}
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), eul = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), col = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();

const MADE = new Map<number, number>();
const made = (skin: number, ...c: string[]) => { for (const h of c) MADE.set(new THREE.Color(h).getHex(), skin); };
made(SKIN.slab, '#a9a091', '#bdb4a3', '#c9c0ae', '#ddd5c4', '#cfc6b2', '#b9b2a3');
made(SKIN.brick, '#a5684f');
made(SKIN.asphalt, '#6c675f');
made(SKIN.metal, '#e5bd5a', '#e8b33a', '#ffd569', '#c9983f', '#c9ced0', '#8f9aa0', '#c9763f', '#a95d30', '#cfc6b4', '#d9ab55');
made(SKIN.none, '#4a3b31', '#3d342d');
/** Mid browns are timber unless said otherwise. */
function guess(c: THREE.Color): number {
  const known = MADE.get(c.getHex());
  if (known !== undefined) return known;
  c.getHSL(hsl, THREE.SRGBColorSpace);
  return hsl.h > 0.05 && hsl.h < 0.105 && hsl.s > 0.18 && hsl.s < 0.5 && hsl.l > 0.24 && hsl.l < 0.66 ? SKIN.wood : SKIN.none;
}

/** Collects coloured pieces into one mesh, so a whole building is a single draw. */
export class Geo {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private skn: number[] = [];
  private worn = new Map<number, number>();
  /** From here on, pieces of this colour are made of this. */
  wear(color: THREE.ColorRepresentation, skin: number): this { this.worn.set(new THREE.Color(color).getHex(), skin); return this; }
  plain(): this { this.worn.clear(); return this; }
  /** Applied after each piece's own placement; used to set a building on its lot. */
  base = new THREE.Matrix4();

  get vertexCount() { return this.pos.length / 3; }

  /** A null colour keeps the colours the piece already has. */
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation | null, o: Put = {}): this {
    const src = g.index ? g.toNonIndexed() : g, P = src.getAttribute('position'), Nn = src.getAttribute('normal');
    m.compose(p.set(o.x ?? 0, o.y ?? 0, o.z ?? 0), q.setFromEuler(eul.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)).premultiply(this.base);
    nm.getNormalMatrix(m);
    const own = color === null ? src.getAttribute('color') : null;
    if (color !== null) col.set(color);
    const skin = o.skin ?? (color === null ? SKIN.none : this.worn.get(col.getHex()) ?? guess(col)), old = color === null ? src.getAttribute('skin') : null;
    if (old) for (let i = 0; i < P.count; i++) this.skn.push(old.getX(i), old.getY(i), old.getZ(i));
    else this.lay(g, src, o, skin);
    src.computeBoundingBox();
    const lo = src.boundingBox!.min.y, span = Math.max(1e-6, src.boundingBox!.max.y - lo), [a, b] = o.shade ?? [1, 1];
    for (let i = 0; i < P.count; i++) {
      const k = a + ((b - a) * (P.getY(i) - lo)) / span;
      v.fromBufferAttribute(P, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      if (own) col.fromBufferAttribute(own as THREE.BufferAttribute, i);
      this.col.push(col.r * k, col.g * k, col.b * k);
    }
    return this;
  }
  /** Lay the material flat on each face, at its real size, with timber grain along the longer side. */
  private lay(g: THREE.BufferGeometry, src: THREE.BufferGeometry, o: Put, skin: number): void {
    const P = src.getAttribute('position'), n = P.count;
    if (!skin || skin > 14) { for (let i = 0; i < n; i++) this.skn.push(0, 0, skin); return; }
    const k = 1 / TILE[skin]!, sx = o.sx ?? 1, sy = o.sy ?? 1, sz = o.sz ?? 1, along = skin === SKIN.wood;
    // Boards cut from different parts of the plank.
    const off = along ? ((Math.abs((o.x ?? 0) * 7.13 + (o.y ?? 0) * 3.37 + (o.z ?? 0) * 5.71) * 9.7) % 1) : 0;
    const round = (g as THREE.CylinderGeometry).parameters as { radiusTop?: number; radiusBottom?: number; radius?: number } | undefined, UV = /^(Cylinder|Cone)/.test(g.type) ? src.getAttribute('uv') : null;
    const girth = round ? 2 * Math.PI * Math.max(round.radiusTop ?? 0, round.radiusBottom ?? round.radius ?? 0) * Math.max(sx, sz) : 0;
    let size: THREE.Vector3 | null = null;
    if (along) { src.computeBoundingBox(); size = src.boundingBox!.getSize(new THREE.Vector3()); size.set(size.x * sx, size.y * sy, size.z * sz); }
    for (let i = 0; i < n; i += 3) {
      const t = [A, B, D] as const;
      t.forEach((q, j) => q.set(P.getX(i + j) * sx, P.getY(i + j) * sy, P.getZ(i + j) * sz));
      e1.subVectors(B, A).cross(e2.subVectors(D, A));
      const ax = Math.abs(e1.x), ay = Math.abs(e1.y), az = Math.abs(e1.z), top = ay > ax && ay > az;
      t.forEach((q, j) => {
        let u: number, w: number;
        if (UV && !top) { u = UV.getX(i + j) * girth; w = q.y; if (along) [u, w] = [w, u]; }
        else {
          const f = top ? [q.x, q.z, size?.x ?? 1, size?.z ?? 0] : ax > az ? [q.z, q.y, size?.z ?? 1, size?.y ?? 0] : [q.x, q.y, size?.x ?? 1, size?.y ?? 0];
          [u, w] = along && f[3]! > f[2]! ? [f[1]!, f[0]!] : [f[0]!, f[1]!];
        }
        this.skn.push(u * k + off, w * k + off * 3.1, skin);
      });
    }
  }
  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, o: Put = {}): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, { x, y, z, ...o });
  }
  /** Round post or cone standing on y. */
  post(r0: number, r1: number, h: number, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, sides = 8, o: Put = {}): this {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, sides), color, { x, y: y + h / 2, z, ...o });
  }
  ball(r: number, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, detail = 1, o: Put = {}): this {
    return this.add(blob(r, detail), color, { x, y, z, ...o });
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skin', new THREE.Float32BufferAttribute(this.skn, 3));
    return g;
  }
}

/** Smooth-shaded ball, optionally lumpy. */
export function blob(r: number, detail = 1, lump = 0, seed = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail), P = g.getAttribute('position'), Nn = g.getAttribute('normal');
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const k = 1 + lump * Math.sin(v.x * 5.1 / r + seed) * Math.sin(v.y * 4.3 / r + seed * 2.1) * Math.sin(v.z * 4.7 / r + seed * 0.7);
    P.setXYZ(i, v.x * k, v.y * k, v.z * k);
    v.normalize();
    Nn.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

export const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
`;

/** Shared by every outdoor material, so snow lies on ground, roofs and branches alike. */
export const SNOW = { value: 0 };
export function snowy<T extends THREE.Material>(mat: T, key: string, amount = 1, where = '1.0'): T {
  const inner = mat.onBeforeCompile, was = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = (s, r) => {
    inner.call(mat, s, r);
    s.uniforms.snowCover = SNOW;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec3 upN = objectNormal;
      #ifdef USE_INSTANCING
        upN = mat3(instanceMatrix) * upN;
      #endif
      vUp = normalize(mat3(modelMatrix) * upN).y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; uniform float snowCover;')
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96), snowCover * ${amount.toFixed(2)} * smoothstep(0.3, 0.7, vUp) * ${where});`);
  };
  mat.customProgramCacheKey = () => `snow-${key}${was}`;
  return mat;
}
