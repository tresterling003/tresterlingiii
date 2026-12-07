// See-through preview of what a build action will place. Green when affordable, red when not.
import * as THREE from 'three';
import { cellsGeometry } from '../engine/boxgeo';
import { makeLitMaterial } from '../engine/materials';

type Cells = () => { x: number; y: number; z: number; b: number }[];

export class Ghost {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private key = '';
  private ok = true;
  /** Recently used preview geometries (turning around flips between facings). */
  private cache = new Map<string, THREE.BufferGeometry>();

  constructor() {
    this.mat = makeLitMaterial({ opacity: 0.5, tint: 0x55e07a, tintMix: 0.45, transparent: true, depthWrite: false });
    this.mat.polygonOffset = true;
    this.mat.polygonOffsetFactor = -1;
    this.mat.polygonOffsetUnits = -1;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }

  /** Swap geometry only when the key (item + facing + material) changes. Cells are anchor offsets. */
  setCells(key: string, cells: Cells): void {
    this.setGeo(key, () => cellsGeometry(cells()));
  }

  /** Same, for any geometry (prop models). */
  setGeo(key: string, make: () => THREE.BufferGeometry): void {
    if (key === this.key) return;
    this.key = key;
    let g = this.cache.get(key);
    if (g) this.cache.delete(key);
    else g = make();
    this.cache.set(key, g); // most recent last
    while (this.cache.size > 12) {
      const [k, old] = this.cache.entries().next().value as [string, THREE.BufferGeometry];
      this.cache.delete(k);
      old.dispose();
    }
    this.mesh.geometry = g;
  }

  setValid(ok: boolean): void {
    if (ok === this.ok) return;
    this.ok = ok;
    (this.mat.uniforms.uTint.value as THREE.Color).setHex(ok ? 0x55e07a : 0xff4d4d);
    this.mat.uniforms.uTintMix.value = ok ? 0.45 : 0.6;
  }

  show(x: number, y: number, z: number): void {
    this.mesh.position.set(x, y, z);
    this.mesh.visible = true;
  }

  hide(): void {
    this.mesh.visible = false;
  }
}
