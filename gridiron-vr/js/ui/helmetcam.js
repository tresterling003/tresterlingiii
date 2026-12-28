// Helmet cam: the view from inside your helmet. Facemask bars across the bottom of your view
// in your team's facemask colour, the brow pad along the top and the shell darkening the edges.
// Settings: Helmet cam. In a headset it sits a little farther out (past the near clip plane),
// at the same size in your view.
import * as THREE from 'three';

function lum(c) { return (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255; }

function shellTexture(helmet) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const g = cv.getContext('2d');
  const r = (helmet >> 16) & 255, gg = (helmet >> 8) & 255, b = helmet & 255;
  const dark = `rgba(${r * 0.18 | 0},${gg * 0.18 | 0},${b * 0.18 | 0},`;
  // the shell around the edges of your view
  const gr = g.createRadialGradient(256, 290, 150, 256, 290, 380);
  gr.addColorStop(0, dark + '0)'); gr.addColorStop(0.62, dark + '0)'); gr.addColorStop(0.86, dark + '0.75)'); gr.addColorStop(1, dark + '0.98)');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  // brow pad across the top, with the shell's rim catching the light
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(512, 0); g.lineTo(512, 70);
  g.quadraticCurveTo(256, 10, 0, 70); g.closePath();
  g.fillStyle = 'rgba(20,21,24,0.97)'; g.fill();
  g.beginPath(); g.moveTo(512, 70); g.quadraticCurveTo(256, 10, 0, 70);
  g.lineWidth = 7; g.strokeStyle = `rgba(${Math.min(255, r * 1.1) | 0},${Math.min(255, gg * 1.1) | 0},${Math.min(255, b * 1.1) | 0},0.95)`; g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.moveTo(512, 66); g.quadraticCurveTo(256, 6, 0, 66); g.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class HelmetCam {
  constructor(app) {
    this.app = app;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.key = '';
    this.mask = null; this.shell = null;
  }

  // colours of the team you're playing for
  build(helmet, facemask) {
    const key = `${helmet}|${facemask}`;
    if (key === this.key) return;
    this.key = key;
    this.clear();
    const col = facemask ?? (lum(helmet) > 0.55 ? 0x2b2f36 : 0xc4c8ce);
    const mat = new THREE.MeshLambertMaterial({ color: col, emissive: new THREE.Color(col).multiplyScalar(0.25) });
    const R = 0.0026;
    const tube = (pts) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      return new THREE.Mesh(new THREE.TubeGeometry(curve, 24, R, 6, false), mat);
    };
    const bar = (y, w, z) => tube([[-w, y + 0.004, z + 0.022], [-w * 0.5, y, z + 0.004], [0, y - 0.001, z], [w * 0.5, y, z + 0.004], [w, y + 0.004, z + 0.022]]);
    const m = new THREE.Group();
    m.add(bar(-0.036, 0.12, -0.094), bar(-0.074, 0.1, -0.09));
    m.add(tube([[0, -0.037, -0.094], [0, -0.075, -0.091], [0, -0.11, -0.086]])); // centre bar
    for (const sx of [-1, 1]) m.add(tube([[sx * 0.12, -0.032, -0.072], [sx * 0.125, 0.0, -0.066], [sx * 0.13, 0.03, -0.058]])); // up to the shell
    for (const o of m.children) o.renderOrder = 15;
    this.mask = m;
    this.shellTex = shellTexture(helmet);
    this.shell = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.shellTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    this.shell.renderOrder = 16;
    this.group.add(m, this.shell);
    this.layout();
  }

  layout() {
    if (!this.shell) return;
    const app = this.app, cam = app.camera, xr = app.input.xr;
    // flat: 9 cm from your eyes (near plane 5 cm); a headset clips at 10 cm, so 1.6x farther out
    const k = xr ? 1.6 : 1;
    this.mask.scale.setScalar(k);
    const d = 0.1 * k;
    const halfH = xr ? Math.tan(THREE.MathUtils.degToRad(52)) * d : Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * d;
    const halfW = xr ? halfH : halfH * cam.aspect;
    this.shell.position.set(0, 0, -d);
    this.shell.scale.set(halfW * 2.04, halfH * 2.04, 1);
  }

  setVisible(v) {
    if (v && !this.group.parent) this.app.camera.add(this.group);
    if (this.group.visible !== v) { this.group.visible = v; if (v) this.layout(); }
  }

  clear() {
    for (const o of [...this.group.children]) {
      o.traverse((c) => { if (c.geometry) c.geometry.dispose(); });
      this.group.remove(o);
    }
    if (this.mask) this.mask.children[0].material.dispose();
    if (this.shell) { this.shell.material.dispose(); this.shellTex.dispose(); }
    this.mask = null; this.shell = null;
  }
}
