// Sun shadows: one depth map from an orthographic camera looking down the sun direction, centred
// on the player and snapped to whole texels so the edges don't crawl while walking. Only objects
// on SHADOW_LAYER (opaque chunks, props, people) are drawn into it; the materials take a cheap
// path while uShadowPass is set.
import * as THREE from 'three';
import { globals } from './materials';

export const SHADOW_LAYER = 1;

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class Shadows {
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private rt: THREE.WebGLRenderTarget | null = null;
  private size = 0;
  private radius = 0;
  /** Draw the map every Nth frame (the matrix always matches the map that was drawn). */
  private every = 1;
  private frameNo = 0;
  private basis = new THREE.Matrix4();
  private inv = new THREE.Matrix4();
  private tmp = new THREE.Vector3();
  private up = new THREE.Vector3();
  private origin = new THREE.Vector3();

  constructor() {
    this.cam.layers.set(SHADOW_LAYER);
    this.cam.matrixAutoUpdate = false;
  }

  /** size 0 turns shadows off. */
  configure(size: number, radius: number, every = 1): void {
    this.every = Math.max(1, every);
    this.radius = radius;
    if (size === this.size) return;
    this.rt?.dispose();
    this.rt = null;
    this.size = size;
    globals.uShadowMap.value = null;
    globals.uShadowOn.value = 0;
    if (!size) return;
    const depth = new THREE.DepthTexture(size, size);
    depth.type = THREE.UnsignedIntType;
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = THREE.LinearFilter;
    depth.magFilter = THREE.LinearFilter;
    this.rt = new THREE.WebGLRenderTarget(size, size, {
      format: THREE.RedFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      depthTexture: depth,
      generateMipmaps: false,
    });
    this.frameNo = 0;
  }

  get enabled(): boolean {
    return this.rt !== null;
  }

  /**
   * Draw the shadow map around `center`. `strength` (0..1) fades shadows in at sunrise and out at
   * sunset; at 0 nothing is drawn.
   */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, center: THREE.Vector3, strength: number): void {
    const rt = this.rt;
    if (!rt || strength <= 0.01) {
      globals.uShadowOn.value = 0;
      return;
    }
    globals.uShadowOn.value = strength;
    if (this.frameNo++ % this.every !== 0 && globals.uShadowMap.value) return;

    const R = this.radius;
    const texel = (2 * R) / this.size;
    const sun = globals.uSunDir.value;
    // light basis: z points towards the sun
    this.up.set(0, 1, 0);
    if (Math.abs(sun.y) > 0.98) this.up.set(0, 0, 1);
    this.basis.lookAt(sun, this.origin, this.up);
    this.inv.copy(this.basis).transpose();
    // snap the centre to whole texels in light space
    const p = this.tmp.copy(center).applyMatrix4(this.inv);
    p.x = Math.round(p.x / texel) * texel;
    p.y = Math.round(p.y / texel) * texel;
    p.applyMatrix4(this.basis);
    const depth = R + 160;
    const cam = this.cam;
    cam.left = -R;
    cam.right = R;
    cam.bottom = -R;
    cam.top = R;
    cam.near = 0;
    cam.far = depth * 2;
    cam.updateProjectionMatrix();
    cam.matrix.copy(this.basis).setPosition(p.x + sun.x * depth, p.y + sun.y * depth, p.z + sun.z * depth);
    cam.matrixWorld.copy(cam.matrix);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();

    globals.uShadowMatrix.value.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    globals.uShadowTexel.value = 1 / this.size;
    globals.uShadowBias.value = texel * 1.5;

    // the map can't be sampled while it is being drawn
    globals.uShadowMap.value = null;
    globals.uShadowPass.value = 1;
    const prev = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(prev);
    renderer.autoClear = autoClear;
    globals.uShadowPass.value = 0;
    globals.uShadowMap.value = rt.depthTexture;
  }

  dispose(): void {
    this.configure(0, 0);
  }
}
