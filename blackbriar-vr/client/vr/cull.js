// Skips objects hidden behind walls while in VR (the headset draws everything twice). Works a slice at a time so it never causes a hitch.
// Uses layers, not .visible, so it cannot fight with the game's own showing and hiding.
import * as THREE from 'three';

export class WallCull {
  constructor(scene, { rects, blocked, groundY, skip }) { this.scene = scene; this.o = { rects, blocked, groundY, skip }; this.list = []; this.i = 0; this.on = false; this.lx = this.lz = 1e9; }
  gather() {
    const s = new THREE.Sphere(), out = []; this.scene.updateMatrixWorld(true);
    const walk = (o) => { if (this.o.skip(o)) return; if (o.isMesh && o.frustumCulled && !o.isSkinnedMesh) { if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); s.copy(o.boundingSphere); } else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); s.copy(o.geometry.boundingSphere); } s.applyMatrix4(o.matrixWorld); if (s.radius < 9) out.push({ o, x: s.center.x, y: s.center.y, z: s.center.z, r: s.radius, g: this.o.groundY(s.center.x, s.center.z) }); } for (const c of o.children) walk(c); };
    for (const c of this.scene.children) { let body = false; c.traverse(o => { if (o.isSkinnedMesh) body = true; }); if (!body) walk(c); } this.list = out.filter(k => k.y < 20); // people, ghosts and the vent (kept high above the school) are never culled
  }
  enable(on) { this.on = on; if (on) { this.gather(); this.i = 0; this.lx = 1e9; this.lz = 1e9; } else this.all(true); }
  all(show) { for (const k of this.list) k.o.layers.mask = show || !k.hid ? 1 : 0; if (show && !this.on) for (const k of this.list) k.hid = false; }
  update(x, z, gy, n = 90, door = '') {
    if (!this.on || !this.list.length) return; if (door !== this.door || !this.R) this.R = this.o.rects(); const R = this.R, jump = Math.hypot(x - this.lx, z - this.lz) > 1.2; if (jump || door !== this.door) n = this.list.length; this.lx = x; this.lz = z; this.door = door; // moved far at once: look at everything again
    const stairs = x > -14 && x < 1.5 && z > -1 && z < 5;
    for (let c = 0; c < n; c++) {
      const k = this.list[this.i = (this.i + 1) % this.list.length], dx = k.x - x, dz = k.z - z, d = Math.hypot(dx, dz); let hid = false;
      if (!stairs && Math.abs(k.g - gy) > 3) hid = true;
      else if (d > k.r + 3.5) { const e = k.r * 1.15 + 0.25, px = -dz / d * e, pz = dx / d * e; hid = this.o.blocked(x, z, k.x, k.z, R) && this.o.blocked(x, z, k.x + px, k.z + pz, R) && this.o.blocked(x, z, k.x - px, k.z - pz, R) && this.o.blocked(x, z, k.x + px * 0.5, k.z + pz * 0.5, R) && this.o.blocked(x, z, k.x - px * 0.5, k.z - pz * 0.5, R) && this.o.blocked(x, z, k.x - dx / d * k.r, k.z - dz / d * k.r, R); }
      if (!hid && this.small && k.r < 0.25 && k.r / Math.max(d, 0.1) < this.small) hid = true; // too small to make out from here
      if (hid !== !!k.hid) { k.hid = hid; k.o.layers.mask = hid ? 0 : 1; }
    }
  }
}
