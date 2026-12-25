import * as THREE from 'three';
import { LOOK, SKIN, TEX, matter } from './look';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng, noise2 } from '../sim/rng';
import { HALF, N } from '../sim/terrain';
import { TREE_SPECIES, type Entity, type Rect, type TreeSpecies } from '../sim/types';
import { treeScale, type World } from '../sim/world';
import { Geo, snowy } from './geo';

/** Where each picture sits in the leaf sheet, counted across then down. */
const CELL = { oak: 0, birch: 1, blossom: 2, pine: 3, palm: 4, bush: 5, tuft: 6, bark: 7, ivy: 8 };
/** Builds a tree from leafy cards and bark, all sharing one picture so each kind is a single draw. */
class Plant {
  private P: number[] = []; private Nn: number[] = []; private K: number[] = []; private U: number[] = [];
  constructor(private rng: Rng) {}
  private push(p3: THREE.Vector3, n: THREE.Vector3, c3: THREE.Color, k: number, cell: number, u: number, w: number): void {
    const cx = cell % 3, cy = Math.floor(cell / 3), e = 0.012;
    this.P.push(p3.x, p3.y, p3.z); this.Nn.push(n.x, n.y, n.z); this.K.push(c3.r * k, c3.g * k, c3.b * k);
    this.U.push((cx + e + u * (1 - 2 * e)) / 3, 1 - (cy + e + (1 - w) * (1 - 2 * e)) / 3);
  }
  /** A flat card facing `n`, lit as part of the round crown it belongs to. */
  card(at: THREE.Vector3, face: THREE.Vector3, light: THREE.Vector3, size: number, cell: number, color: THREE.Color, k: number, tall = size): this {
    const t = new THREE.Vector3(this.rng.range(-1, 1), this.rng.range(-1, 1), this.rng.range(-1, 1)).cross(face).normalize(), b = new THREE.Vector3().crossVectors(face, t), o = new THREE.Vector3();
    for (const [u, w] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) this.push(o.copy(at).addScaledVector(t, (u - 0.5) * size).addScaledVector(b, (w - 0.5) * tall), light, color, k, cell, u, w);
    return this;
  }
  /** A crown: cards all over a squashed ball, with a dark heart so you cannot see through. */
  crown(x: number, y: number, z: number, r: number, sy: number, n: number, size: number, cell: number, color: string): this {
    const c3 = new THREE.Color(color), mid = new THREE.Vector3(x, y, z);
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + 0.4, f = Math.sqrt(1 - h * h), out = new THREE.Vector3(Math.cos(a) * f, h, Math.sin(a) * f), deep = this.rng.range(0.72, 1.02);
      const at = out.clone().multiplyScalar(r * deep); at.y *= sy;
      const face = out.clone().add(new THREE.Vector3(this.rng.range(-0.55, 0.55), this.rng.range(-0.2, 0.7), this.rng.range(-0.55, 0.55))).normalize();
      this.card(at.add(mid), face, out.clone().add(new THREE.Vector3(0, 0.35, 0)).normalize(), size * this.rng.range(0.8, 1.2), cell, c3, (0.72 + 0.34 * (h * 0.5 + 0.5)) * (0.62 + 0.42 * deep));
    }
    return this.heart(x, y, z, r * 0.74, sy, cell, c3);
  }
  private heart(x: number, y: number, z: number, r: number, sy: number, cell: number, c3: THREE.Color): this {
    const g = new THREE.IcosahedronGeometry(r, 0), G = g.getAttribute('position'), o = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < G.count; i++) { n.fromBufferAttribute(G, i).normalize(); o.set(x + G.getX(i), y + G.getY(i) * sy, z + G.getZ(i)); this.push(o, n, c3, 0.42, cell, 0.5 + n.x * 0.14, 0.5 + n.z * 0.14); }
    return this;
  }
  /** A cone of drooping boughs. */
  boughs(y: number, r: number, drop: number, n: number, color: string, turn: number, k: number): this {
    const c3 = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2, d = r * 0.52, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-out.z, 0, out.x), w = r * 0.62, light = out.clone().add(new THREE.Vector3(0, 0.75, 0)).normalize(), o = new THREE.Vector3(), up = this.rng.range(-0.08, 0.08);
      for (const [u, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) this.push(o.set(0, y + up, 0).addScaledVector(out, d * 2 * t * 1.08 - 0.05).addScaledVector(side, (u - 0.5) * 2 * w).add(new THREE.Vector3(0, -drop * t - Math.abs(u - 0.5) * drop * 0.45, 0)), light, c3, k * (0.62 + 0.5 * t), CELL.pine, u, t);
    }
    return this;
  }
  /** One long leaf arching out from the top of a trunk. */
  frond(x: number, y: number, a: number, len: number, lift: number, k: number, color: string): this {
    const c3 = new THREE.Color(color), out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-out.z, 0, out.x), steps = 5, wide = len * 0.27, o = new THREE.Vector3(), n = new THREE.Vector3(0, 1, 0).addScaledVector(out, 0.35).normalize();
    const spot = (t: number, s: number) => o.set(x, y + lift * t * len - t * t * len * (0.62 + lift * 0.5) - Math.abs(s) * wide * 0.35, 0).addScaledVector(out, t * len * (1 - 0.18 * t)).addScaledVector(side, s * wide);
    for (let i = 0; i < steps; i++) for (const [t, w] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) for (const half of [0]) { const u = (i + t) / steps; this.push(spot(u, (w - 0.5) * 2 + half), n, c3, k, CELL.palm, u, w); }
    return this;
  }
  trunk(r0: number, r1: number, h: number, color: string, x = 0, y = 0, z = 0, lx = 0, lz = 0, sides = 8): this {
    const c3 = new THREE.Color(color), o = new THREE.Vector3(), n = new THREE.Vector3(), rows = 2;
    for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) for (const [u, w] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]] as const) {
      const a = ((i + u) / sides) * Math.PI * 2, t = (j + w) / rows, flare = j + w === 0 ? 1.35 : 1, r = (r0 + (r1 - r0) * t) * flare; n.set(Math.cos(a), 0.05, Math.sin(a));
      this.push(o.set(x + lx * t + n.x * r, y + h * t, z + lz * t + n.z * r), n, c3, 0.72 + 0.35 * t, CELL.bark, (i + u) / sides, Math.min(1, t * h * 0.42));
    }
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.Nn, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.K, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    return g;
  }
}
function canopy(species: TreeSpecies): THREE.BufferGeometry {
  const t = new Plant(new Rng(species.length * 31 + species.charCodeAt(0)));
  switch (species) {
    case 'oak': t.trunk(0.3, 0.17, 2.5, '#d8c4b0', 0, -0.25).trunk(0.13, 0.07, 1.3, '#d8c4b0', 0, 1.6, 0, 0.8, 0.4, 5).trunk(0.13, 0.07, 1.3, '#d8c4b0', 0, 1.7, 0, -0.8, -0.3, 5)
      .crown(0, 3.6, 0, 1.55, 0.86, 46, 1.5, CELL.oak, '#e6f0c4').crown(1.05, 3.05, 0.5, 1.02, 0.9, 24, 1.25, CELL.oak, '#f2f6cc').crown(-1.0, 3.1, -0.4, 1.02, 0.9, 24, 1.25, CELL.oak, '#d6e8b8').crown(0.1, 2.95, -1.0, 0.85, 0.85, 16, 1.15, CELL.oak, '#dcebbe'); break;
    case 'pine': t.trunk(0.2, 0.05, 5, '#b09a8a', 0, -0.25, 0, 0, 0, 6);
      for (let i = 0; i < 9; i++) { const k = i / 8; t.boughs(1.35 + i * 0.47, 1.55 - k * 1.2, 0.62 - k * 0.2, 9 - Math.floor(i / 2), ['#7fae8c', '#86b690', '#8fbf96'][i % 3]!, i * 0.9, 0.82 + k * 0.3); }
      t.boughs(5.75, 0.5, 0.75, 5, '#9ccaa0', 0.3, 1.15); break;
    case 'birch': t.trunk(0.14, 0.06, 4, '#ffffff', 0, -0.25, 0, 0.1, 0, 7).crown(0, 3.75, 0, 0.98, 1.45, 36, 1.05, CELL.birch, '#fbf3b0').crown(0.5, 3.0, 0.2, 0.68, 1.0, 16, 0.9, CELL.birch, '#fff8c0').crown(-0.42, 2.85, -0.25, 0.6, 1.0, 13, 0.85, CELL.birch, '#f0eaa6'); break;
    case 'blossom': t.trunk(0.22, 0.12, 2, '#b89a94', 0, -0.25).trunk(0.1, 0.05, 1.1, '#b89a94', 0, 1.3, 0, 0.7, -0.2, 5).trunk(0.1, 0.05, 1.1, '#b89a94', 0, 1.3, 0, -0.65, 0.3, 5)
      .crown(0, 2.95, 0, 1.2, 0.8, 36, 1.25, CELL.blossom, '#ffe3ea').crown(0.9, 2.5, -0.3, 0.8, 0.85, 18, 1.0, CELL.blossom, '#fff0f3').crown(-0.8, 2.5, 0.4, 0.78, 0.85, 18, 1.0, CELL.blossom, '#ffd3de'); break;
    case 'palm':
      t.trunk(0.2, 0.13, 2.2, '#e0c8a0', 0, -0.25, 0, 0.18, 0, 8).trunk(0.13, 0.11, 2.3, '#e6d0aa', 0.18, 1.95, 0, 0.42, 0, 8);
      for (let i = 0; i < 13; i++) t.frond(0.6, 4.22, i * 2.39996, 2.7 - (i % 3) * 0.25, 0.75 - i * 0.075, 0.95 + (i % 2) * 0.15, '#f0f6c8'); break;
    case 'bush': t.crown(0, 0.4, 0, 0.55, 0.8, 22, 0.62, CELL.bush, '#e4f0c4').crown(0.46, 0.28, 0.16, 0.38, 0.8, 12, 0.5, CELL.ivy, '#eef4cc'); break;
  }
  return t.build();
}
function grass(blades: number, tall: number, wide: number): THREE.BufferGeometry {
  const P: number[] = [], U: number[] = [], K: number[] = [], Nn: number[] = [], e = 0.004;
  for (let i = 0; i < blades; i++) { const a = (i / blades) * Math.PI + 0.3, x = Math.cos(a) * wide * 0.5, z = Math.sin(a) * wide * 0.5; for (const [u, w] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) { P.push(x * (u * 2 - 1), w * tall, z * (u * 2 - 1)); U.push((e * 3 + u * (1 - e * 6)) / 3, (e + w * (1 - e * 6)) / 3); K.push(1, 1, 1); Nn.push(0, 1, 0); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  return g;
}
function boulder(shape: number): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(1, 3);
  ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
  const g = mergeVertices(ico), P = g.getAttribute('position');
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = Math.max(Math.abs(x * 0.8 + y * 0.6), Math.abs(y * 0.7 - z * 0.7), Math.abs(z * 0.9 + x * 0.43)), k = 0.62 / Math.max(0.62, f) * 0.42 + 0.56 + 0.26 * noise2(x * 1.6 + shape * 9, y * 1.6 + z * 1.6, 77) + 0.05 * noise2(x * 5 + shape, y * 5 - z * 4, 31);
    P.setXYZ(i, x * k * 1.15, y * k * [0.62, 0.8, 1.05][shape]!, z * k);
  }
  g.computeVertexNormals();
  return new Geo().add(g, '#97907f', { shade: [0.72, 1.12], skin: SKIN.rock }).build();
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();

/** The walking lawn: this many clumps each way, this far apart. */
const patch = () => (LOOK.lite ? 68 : 108), GAP = 0.33;

/** Draws every tree and rock with one draw per kind, straight from the entity list. */
export class NatureView {
  readonly group = new THREE.Group();
  readonly wind = { value: 0 };
  private meshes = new Map<string, THREE.InstancedMesh>();
  private shapes = new Map<string, THREE.BufferGeometry>();
  private swayMat = this.swaying(0.05, true);
  /** Thick grass that is only ever planted round your feet. */
  private lawn: THREE.InstancedMesh | null = null;
  private lawnAt = { x: 1e9, z: 1e9 };
  private rockMat = snowy(matter({ vertexColors: true }), 'rock');
  private tufts: THREE.InstancedMesh;
  private blooms: THREE.InstancedMesh;

  constructor(private world: World) {
    for (const k of TREE_SPECIES) this.shapes.set(k, canopy(k));
    for (let k = 0; k < 3; k++) this.shapes.set(`rock${k}`, boulder(k));
    const bloom = new Geo();
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.2, z = (i % 2) * 0.18; bloom.post(0.012, 0.01, 0.3, '#7fa84a', x, 0, z, 3); for (let k = 0; k < 5; k++) { const a = k * 1.2566; bloom.add(new THREE.CircleGeometry(0.052, 6), '#ffffff', { x: x + Math.sin(a) * 0.05, y: 0.31, z: z + Math.cos(a) * 0.05, rx: -1.15, ry: a, shade: [0.82, 1.05] }); } bloom.ball(0.026, '#ffd257', x, 0.315, z, 0); }
    this.tufts = new THREE.InstancedMesh(grass(3, 0.46, 0.8), this.swaying(0.25, true), 2600);
    this.blooms = new THREE.InstancedMesh(bloom.build(), this.swaying(0.2), 900);
    this.tufts.frustumCulled = this.blooms.frustumCulled = false;
    this.group.add(this.tufts, this.blooms);
    if (LOOK.rich) {
      this.lawn = new THREE.InstancedMesh(grass(2, 0.3, 0.52), this.swaying(0.3, true, true), patch() ** 2);
      this.lawn.frustumCulled = false; this.lawn.visible = false; this.lawn.receiveShadow = true;
      this.lawn.setColorAt(0, c.set('#ffffff'));
      this.group.add(this.lawn);
    }
    this.rebuild();
    this.scatter();
  }

  private swaying(amount: number, leafy = false, fades = false): THREE.Material {
    const mat = leafy ? matter({ vertexColors: true, side: THREE.DoubleSide, map: TEX.leaves, alphaTest: 0.42, roughness: 0.78 }, true) : matter({ vertexColors: true, side: THREE.DoubleSide }, true);
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.wind = this.wind; sh.uniforms.feet = this.feet;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind; uniform vec3 feet;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 at = instanceMatrix[3].xz;${fades ? '\n        transformed *= smoothstep(feet.z * 0.98, feet.z * 0.55, distance(at, feet.xy));' : ''}
        float bend = ${amount.toFixed(3)} * position.y * smoothstep(0.0, 3.0, position.y + 0.8);
        transformed.x += bend * (sin(wind * 1.3 + at.x * 0.12 + at.y * 0.09) + 0.4 * sin(wind * 3.1 + at.x));
        transformed.z += bend * 0.6 * sin(wind * 1.1 + at.y * 0.15);`);
      // Leaves keep the crown's round shading on both sides, let some sun through, and stay full from far away.
      if (leafy) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec2 px = vMapUv * vec2(textureSize(map, 0)); float far = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))))); diffuseColor.a *= 1.0 + far * 0.28; }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.9, 1.0, 0.45) * sunThrough;').replace('#include <common>', '#include <common>\nuniform float sunThrough;');
      sh.uniforms.sunThrough = this.sunThrough;
    };
    mat.customProgramCacheKey = () => `sway${amount}${leafy}${fades}`;
    return snowy(mat, '', amount > 0.1 ? 0.5 : 0.85);
  }
  /** Daylight glowing through thin leaves. */
  /** Where the walker stands and how far the lawn reaches, so it thins out instead of stopping. */
  private feet = { value: new THREE.Vector3() };
  readonly sunThrough = { value: 0 };

  rebuild(): void {
    const lists = new Map<string, Entity[]>();
    for (const k of this.shapes.keys()) lists.set(k, []);
    for (const e of this.world.entities.values()) {
      if (e.tree) lists.get(e.tree.species)!.push(e);
      else if (e.rock) lists.get(`rock${e.rock.shape}`)!.push(e);
    }
    for (const [k, list] of lists) {
      let mesh = this.meshes.get(k);
      if (!mesh || mesh.instanceMatrix.count < list.length) {
        if (mesh) { this.group.remove(mesh); mesh.dispose(); }
        mesh = new THREE.InstancedMesh(this.shapes.get(k)!, k.startsWith('rock') ? this.rockMat : this.swayMat, Math.ceil(list.length * 1.3) + 64);
        mesh.castShadow = true;
        mesh.receiveShadow = k.startsWith('rock');
        mesh.frustumCulled = false;
        this.meshes.set(k, mesh);
        this.group.add(mesh);
      }
      mesh.count = list.length;
      list.forEach((e, i) => {
        const size = e.tree ? treeScale(e.tree, this.world.time) : e.rock!.size, r = new Rng(Number(e.id.split('-')[1]) * 7919);
        q.setFromAxisAngle(up, e.ry);
        const tall = size * r.range(0.88, 1.16);
        mesh.setMatrixAt(i, m.compose(p.set(e.x, e.y - (e.rock ? size * 0.18 : 0), e.z), q, s.set(size, tall, size)));
        mesh.setColorAt(i, c.setRGB(r.range(0.86, 1.1), r.range(0.9, 1.08), r.range(0.82, 1.05)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Grass tufts and wildflowers are decoration only: worked out from the land, never saved. */
  private spots: { mesh: 0 | 1; x: number; z: number; ry: number; s: number; keep: boolean }[] = [];
  private scatter(): void {
    const r = new Rng(this.world.seed + 99), FLOWERS = ['#fff4d6', '#f2b84b', '#e2705f', '#b48ad0', '#f6a6bd', '#7fa7dc'];
    for (const which of [0, 1] as const) {
      const mesh = which ? this.blooms : this.tufts, n = mesh.instanceMatrix.count;
      for (let i = 0, tries = 0; i < n; tries++) {
        const a = r.range(0, 6.283), d = 82 * Math.sqrt(r.next()), x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (tries < n * 40 && (noise2(x / 8, z / 8, this.world.seed + (which ? 71 : 70)) < (which ? 0.12 : -0.25) || this.world.terrain.heightAt(x, z) < 1.3)) continue;
        this.spots.push({ mesh: which, x, z, ry: a * 5, s: r.range(0.75, 1.35), keep: true });
        mesh.setColorAt(i++, which ? c.set(FLOWERS[Math.floor((noise2(x / 14, z / 14, 5) * 0.5 + 0.5) * 5.99)]!) : c.setRGB(1.5 * r.range(0.85, 1.1), 1.45 * r.range(0.9, 1.1), 1.0));
      }
    }
    this.seat();
  }
  private grows(x: number, z: number, y: number): boolean {
    const { terrain, nav } = this.world, k = terrain.surface[Math.round(z + HALF) * N + Math.round(x + HALF)]!;
    return y > 1.55 && y < 19 && terrain.slopeAt(x, z) < 0.6 && !nav.fixed[nav.cell(x, z)] && (k === 0 || k === 1 || k === 5);
  }
  /** Keep a carpet of grass under whoever is walking. Only the strip that comes into range is replanted. */
  carpet(at: { x: number; z: number } | null, force = false): void {
    const L = this.lawn;
    if (!L) return;
    L.visible = !!at;
    if (!at) return;
    const cx = Math.round(at.x / GAP), cz = Math.round(at.z / GAP), o = this.lawnAt, PATCH = patch(), half = PATCH / 2;
    this.feet.value.set(at.x, at.z, half * GAP);
    if (!force && o.x === cx && o.z === cz) return;
    const all = force || Math.abs(cx - o.x) >= PATCH || Math.abs(cz - o.z) >= PATCH, wrap = (v: number) => ((v % PATCH) + PATCH) % PATCH;
    for (let j = cz - half; j < cz + half; j++) for (let i = cx - half; i < cx + half; i++) {
      if (!all && i >= o.x - half && i < o.x + half && j >= o.z - half && j < o.z + half) continue;
      const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453, r = h - Math.floor(h), r2 = (r * 97.13) % 1, r3 = (r * 53.71) % 1, x = (i + r - 0.5) * GAP, z = (j + r2 - 0.5) * GAP, y = this.world.terrain.heightAt(x, z), k = wrap(j) * PATCH + wrap(i);
      const lush = noise2(x / 9, z / 9, this.world.seed + 41);
      L.setMatrixAt(k, m.compose(p.set(x, y - 0.02, z), q.setFromAxisAngle(up, r3 * 6.283), s.set(1, 1, 1).multiplyScalar(this.grows(x, z, y) ? 0.6 + r2 * 0.55 + lush * 0.2 : 0)));
      L.setColorAt(k, c.setRGB(1.4 + r3 * 0.3 - lush * 0.25, 1.32 + r3 * 0.2, 0.95 + r2 * 0.25));
    }
    o.x = cx; o.z = cz;
    L.instanceMatrix.needsUpdate = true; L.instanceColor!.needsUpdate = true;
  }

  /** Put the grass back on the ground after it moves; hide it where grass would not grow. */
  seat(area?: Rect): void {
    const { terrain } = this.world;
    let i0 = 0, i1 = 0;
    for (const t of this.spots) {
      const mesh = t.mesh ? this.blooms : this.tufts, i = t.mesh ? i1++ : i0++;
      if (area && (t.x < area.x0 || t.x > area.x1 || t.z < area.z0 || t.z > area.z1)) continue;
      const y = terrain.heightAt(t.x, t.z), ok = this.grows(t.x, t.z, y);
      mesh.setMatrixAt(i, m.compose(p.set(t.x, y - 0.03, t.z), q.setFromAxisAngle(up, t.ry), s.setScalar(ok ? t.s : 0)));
    }
    this.tufts.instanceMatrix.needsUpdate = this.blooms.instanceMatrix.needsUpdate = true;
    this.lawnAt.x = 1e9;
  }
  /** Blades are smaller than a pixel from far away, so skip them there. */
  detail(near: boolean): void { this.tufts.visible = this.blooms.visible = near; }
  dispose(): void { this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); o.dispose(); } }); }
}
