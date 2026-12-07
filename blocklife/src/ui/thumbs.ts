// 3D thumbnails for kits: rendered in one batch into an offscreen atlas with the game's own
// renderer, read back once, cut into data URLs and cached.
import * as THREE from 'three';
import { boxesGeometry, cellsGeometry } from '../engine/boxgeo';
import { PROP_BY_ID, rotatedBoxes } from '../sim/props';
import { makeLitMaterial } from '../engine/materials';
import { KIT_BY_ID } from '../build/kits';
import { oriented } from '../build/builder';

const TILE = 128;
const COLS = 4;

export class Thumbs {
  private urls = new Map<string, string>();
  private pending = new Set<string>();
  /** Called after a batch lands (hotbar / catalog refresh). */
  onReady: () => void = () => {};

  static key(kitId: string, mat: number): string {
    const k = KIT_BY_ID.get(kitId);
    return `${kitId}:${k && k.usesMaterial ? mat : k?.defaultMat ?? 0}`;
  }

  /** Thumbnail URL if rendered; otherwise queue it and return undefined. */
  get(kitId: string, mat: number): string | undefined {
    const key = Thumbs.key(kitId, mat);
    const u = this.urls.get(key);
    if (!u) this.pending.add(key);
    return u;
  }

  /** Thumbnail for a prop model (same batch renderer). */
  getProp(id: string): string | undefined {
    const key = `p:${id}`;
    const u = this.urls.get(key);
    if (!u) this.pending.add(key);
    return u;
  }

  get hasPending(): boolean {
    return this.pending.size > 0;
  }

  /** Render everything queued. One readback for the whole batch. */
  flush(renderer: THREE.WebGLRenderer): void {
    if (!this.pending.size) return;
    const keys = [...this.pending].slice(0, 16);
    for (const k of keys) this.pending.delete(k);
    const rows = Math.ceil(keys.length / COLS);
    const W = COLS * TILE;
    const H = rows * TILE;
    const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
    const scene = new THREE.Scene();
    const mat = makeLitMaterial();
    // own lighting and no fog, so thumbnails look the same at any time of day
    mat.uniforms.uSunDir = { value: new THREE.Vector3(-0.45, 0.8, 0.55).normalize() };
    mat.uniforms.uSunCol = { value: new THREE.Color(0.52, 0.5, 0.46) };
    mat.uniforms.uSkyCol = { value: new THREE.Color(0.7, 0.72, 0.76) };
    mat.uniforms.uGroundCol = { value: new THREE.Color(0.44, 0.42, 0.4) };
    mat.uniforms.uShadowOn = { value: 0 };
    mat.uniforms.uShadowPass = { value: 0 };
    mat.uniforms.uShadowMap = { value: null };
    mat.uniforms.uFogNear = { value: 1e5 };
    mat.uniforms.uFogFar = { value: 2e5 };
    mat.uniforms.uNight = { value: 0 };
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const cam = new THREE.PerspectiveCamera(26, 1, 0.5, 2000);
    const dir = new THREE.Vector3(-0.75, 0.72, 1).normalize();
    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rt);
    rt.scissorTest = true;
    keys.forEach((key, i) => {
      const [id, m] = key.split(':');
      let geo: THREE.BufferGeometry;
      if (id === 'p') {
        const def = PROP_BY_ID.get(m);
        if (!def) return;
        geo = boxesGeometry(rotatedBoxes(def, 0));
      } else {
        const kit = KIT_BY_ID.get(id);
        if (!kit) return;
        geo = cellsGeometry(oriented(kit, Number(m), 0).solid); // facing 0: the front faces +z, toward the camera
      }
      mesh.geometry = geo;
      const s = geo.boundingSphere!;
      const dist = (s.radius / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2))) * 1.02;
      cam.position.copy(s.center).addScaledVector(dir, dist);
      cam.lookAt(s.center);
      cam.near = Math.max(0.1, dist - s.radius * 2);
      cam.far = dist + s.radius * 2;
      cam.updateProjectionMatrix();
      const x = (i % COLS) * TILE;
      const y = Math.floor(i / COLS) * TILE;
      rt.viewport.set(x, y, TILE, TILE);
      rt.scissor.set(x, y, TILE, TILE);
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, cam);
      geo.dispose();
    });
    const buf = new Uint8Array(W * H * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    rt.dispose();
    mat.dispose();

    const cv = document.createElement('canvas');
    cv.width = cv.height = TILE;
    const g = cv.getContext('2d')!;
    const img = g.createImageData(TILE, TILE);
    keys.forEach((key, i) => {
      const x0 = (i % COLS) * TILE;
      const y0 = Math.floor(i / COLS) * TILE;
      for (let row = 0; row < TILE; row++) {
        const src = ((y0 + TILE - 1 - row) * W + x0) * 4; // flip vertically
        img.data.set(buf.subarray(src, src + TILE * 4), row * TILE * 4);
      }
      g.putImageData(img, 0, 0);
      this.urls.set(key, cv.toDataURL());
    });
    this.onReady();
  }
}
