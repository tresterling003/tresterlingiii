import * as THREE from 'three';
import { Rng, noise2 } from '../sim/rng';
import { HALF, N } from '../sim/terrain';
import { TREE_SPECIES, type Entity, type Rect, type TreeSpecies } from '../sim/types';
import { treeScale, type World } from '../sim/world';
import { Geo, blob, snowy } from './geo';

function canopy(species: TreeSpecies): THREE.BufferGeometry {
  const g = new Geo(), S: [number, number] = [0.62, 1.12];
  switch (species) {
    case 'oak':
      g.post(0.3, 0.17, 2.4, '#6d5039', 0, -0.2, 0, 7);
      g.add(blob(1.75, 1, 0.16, 1), '#6f9a42', { y: 3.5, sy: 0.86, shade: S });
      g.add(blob(1.2, 1, 0.16, 2), '#7fa84a', { x: 1.0, y: 3.0, z: 0.5, shade: S });
      g.add(blob(1.15, 1, 0.16, 3), '#648f3d', { x: -0.95, y: 3.05, z: -0.35, shade: S });
      break;
    case 'pine':
      g.post(0.2, 0.12, 1.4, '#5e4534', 0, -0.2, 0, 6);
      for (let i = 0; i < 4; i++) g.add(new THREE.ConeGeometry(1.42 - i * 0.29, 1.75, 9, 1, true), ['#355f3f', '#3d6a45', '#46754b', '#548252'][i]!, { y: 1.75 + i * 0.98, ry: i * 0.5, shade: [0.72, 1.18] });
      break;
    case 'birch':
      g.post(0.14, 0.09, 3, '#e6e0d3', 0, -0.2, 0, 6);
      g.box(0.3, 0.07, 0.3, '#4b443d', 0, 1.0, 0).box(0.27, 0.06, 0.27, '#4b443d', 0, 1.7, 0);
      g.add(blob(1.05, 1, 0.14, 4), '#a3b955', { y: 3.7, sy: 1.45, shade: S });
      g.add(blob(0.75, 1, 0.14, 5), '#b2c262', { x: 0.5, y: 3.0, z: 0.2, shade: S });
      break;
    case 'blossom':
      g.post(0.22, 0.12, 2, '#6a4a41', 0, -0.2, 0, 6);
      g.add(blob(1.35, 1, 0.15, 6), '#f0a9b6', { y: 2.9, sy: 0.82, shade: [0.72, 1.12] });
      g.add(blob(0.95, 1, 0.15, 7), '#f7c4cb', { x: 0.85, y: 2.5, z: -0.3, shade: [0.72, 1.12] });
      g.add(blob(0.9, 1, 0.15, 8), '#e897a8', { x: -0.75, y: 2.5, z: 0.4, shade: [0.72, 1.12] });
      break;
    case 'palm': {
      let x = 0;
      for (let i = 0; i < 5; i++) { g.post(0.17 - i * 0.012, 0.14 - i * 0.012, 0.9, i % 2 ? '#a5845a' : '#957550', x, i * 0.85 - 0.2, 0, 6, { rz: -0.05 * i }); x += 0.06 * i; }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        for (let k = 0; k < 2; k++) g.add(new THREE.ConeGeometry(0.3 - k * 0.08, 1.35, 4).rotateZ(Math.PI / 2).scale(1, 0.16, 1), i % 2 ? '#6f9d48' : '#5e8d42', { x: x + Math.cos(a) * (0.6 + k * 1.0), y: 4.25 - k * 0.42, z: -Math.sin(a) * (0.6 + k), ry: a + Math.PI, rz: k ? 0.62 : 0.18 });
      }
      g.ball(0.15, '#7a5636', x + 0.18, 4.0, 0.1, 0).ball(0.15, '#6b4a2e', x - 0.12, 3.98, -0.12, 0);
      break;
    }
    case 'bush':
      g.add(blob(0.62, 1, 0.16, 9), '#66923f', { y: 0.38, sy: 0.82, shade: S });
      g.add(blob(0.44, 1, 0.16, 10), '#7ba64b', { x: 0.45, y: 0.28, z: 0.16, shade: S });
      break;
  }
  return g.build();
}
function boulder(shape: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1), P = g.getAttribute('position');
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.86 + 0.3 * noise2(x * 1.6 + shape * 9, y * 1.6 + z * 1.6, 77);
    P.setXYZ(i, x * k * 1.15, y * k * [0.62, 0.8, 1.05][shape]!, z * k);
  }
  g.computeVertexNormals();
  return new Geo().add(g, '#97907f', { shade: [0.72, 1.12] }).build();
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();

/** Draws every tree and rock with one draw per kind, straight from the entity list. */
export class NatureView {
  readonly group = new THREE.Group();
  readonly wind = { value: 0 };
  private meshes = new Map<string, THREE.InstancedMesh>();
  private shapes = new Map<string, THREE.BufferGeometry>();
  private swayMat = this.swaying(0.05);
  private rockMat = snowy(new THREE.MeshLambertMaterial({ vertexColors: true }), 'rock');
  private tufts: THREE.InstancedMesh;
  private blooms: THREE.InstancedMesh;

  constructor(private world: World) {
    for (const k of TREE_SPECIES) this.shapes.set(k, canopy(k));
    for (let k = 0; k < 3; k++) this.shapes.set(`rock${k}`, boulder(k));
    const tuft = new Geo();
    for (let i = 0; i < 4; i++) tuft.add(new THREE.ConeGeometry(0.075, 0.6, 3), '#9dbd58', { x: Math.cos(i * 1.7) * 0.13, y: 0.25, z: Math.sin(i * 1.7) * 0.13, rx: Math.sin(i * 1.7) * 0.35, rz: -Math.cos(i * 1.7) * 0.35, shade: [0.6, 1.15] });
    const bloom = new Geo();
    for (let i = 0; i < 3; i++) bloom.post(0.015, 0.015, 0.34, '#6f9a42', (i - 1) * 0.2, 0, (i % 2) * 0.18, 3).add(new THREE.OctahedronGeometry(0.095), '#ffffff', { x: (i - 1) * 0.2, y: 0.38, z: (i % 2) * 0.18, sy: 0.7 });
    this.tufts = new THREE.InstancedMesh(tuft.build(), this.swaying(0.25), 1900);
    this.blooms = new THREE.InstancedMesh(bloom.build(), this.swaying(0.2), 620);
    this.tufts.frustumCulled = this.blooms.frustumCulled = false;
    this.group.add(this.tufts, this.blooms);
    this.rebuild();
    this.scatter();
  }

  private swaying(amount: number): THREE.MeshLambertMaterial {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.wind = this.wind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 at = instanceMatrix[3].xz;
        float bend = ${amount.toFixed(3)} * position.y * smoothstep(0.0, 3.0, position.y + 0.8);
        transformed.x += bend * (sin(wind * 1.3 + at.x * 0.12 + at.y * 0.09) + 0.4 * sin(wind * 3.1 + at.x));
        transformed.z += bend * 0.6 * sin(wind * 1.1 + at.y * 0.15);`);
    };
    return snowy(mat, `sway${amount}`, amount > 0.1 ? 0.5 : 0.85);
  }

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
        mesh.setColorAt(i++, which ? c.set(FLOWERS[Math.floor((noise2(x / 14, z / 14, 5) * 0.5 + 0.5) * 5.99)]!) : c.setScalar(r.range(0.8, 1.1)));
      }
    }
    this.seat();
  }
  /** Put the grass back on the ground after it moves; hide it where grass would not grow. */
  seat(area?: Rect): void {
    const { terrain, nav } = this.world;
    let i0 = 0, i1 = 0;
    for (const t of this.spots) {
      const mesh = t.mesh ? this.blooms : this.tufts, i = t.mesh ? i1++ : i0++;
      if (area && (t.x < area.x0 || t.x > area.x1 || t.z < area.z0 || t.z > area.z1)) continue;
      const y = terrain.heightAt(t.x, t.z), k = terrain.surface[Math.round(t.z + HALF) * N + Math.round(t.x + HALF)]!, cell = nav.cell(t.x, t.z);
      const ok = y > 1.3 && y < 19 && terrain.slopeAt(t.x, t.z) < 0.6 && !nav.fixed[cell] && (k === 0 || k === 1 || k === 5);
      mesh.setMatrixAt(i, m.compose(p.set(t.x, y - 0.03, t.z), q.setFromAxisAngle(up, t.ry), s.setScalar(ok ? t.s : 0)));
    }
    this.tufts.instanceMatrix.needsUpdate = this.blooms.instanceMatrix.needsUpdate = true;
  }
  /** Blades are smaller than a pixel from far away, so skip them there. */
  detail(near: boolean): void { this.tufts.visible = this.blooms.visible = near; }
  dispose(): void { this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); o.dispose(); } }); }
}
