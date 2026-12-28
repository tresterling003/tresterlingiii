// Helmet cam: the view from inside your helmet. The facemask's top bar across the upper part of
// your view with the centre post rising to the brow, the side bars curving down the edges (in your
// team's facemask colour, glossy), the padded liner along the top and the shell darkening the edges.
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
  // the shell's inside across the top, then the padded liner (light, lit from below)
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(512, 0); g.lineTo(512, 74);
  g.quadraticCurveTo(256, 14, 0, 74); g.closePath();
  g.fillStyle = 'rgba(14,15,17,0.98)'; g.fill();
  g.save();
  g.beginPath(); g.moveTo(512, 74); g.quadraticCurveTo(256, 14, 0, 74); g.lineTo(0, 54); g.quadraticCurveTo(256, -4, 512, 54); g.closePath(); g.clip();
  const pad = g.createLinearGradient(0, 10, 0, 74);
  pad.addColorStop(0, '#6f6a60'); pad.addColorStop(0.55, '#cfc8b8'); pad.addColorStop(1, '#ece6d8');
  g.fillStyle = pad; g.fillRect(0, 0, 512, 80);
  g.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 2, 80); // padding seams
  g.restore();
  g.lineWidth = 3; g.strokeStyle = `rgba(${Math.min(255, r * 1.1) | 0},${Math.min(255, gg * 1.1) | 0},${Math.min(255, b * 1.1) | 0},0.9)`;
  g.beginPath(); g.moveTo(512, 75); g.quadraticCurveTo(256, 15, 0, 75); g.stroke();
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
    // powder-coated steel: glossy, catching the sun and the sky
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.28, metalness: 0.25, emissive: new THREE.Color(col).multiplyScalar(0.12) });
    const R = 0.0042;
    const tube = (pts) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      return new THREE.Mesh(new THREE.TubeGeometry(curve, 24, R, 6, false), mat);
    };
    const bar = (y, w, z) => tube([[-w, y + 0.004, z + 0.022], [-w * 0.5, y, z + 0.004], [0, y - 0.001, z], [w * 0.5, y, z + 0.004], [w, y + 0.004, z + 0.022]]);
    const m = new THREE.Group();
    const top = 0.04; // the top bar, a little above your eyes
    m.add(bar(top, 0.125, -0.094));
    m.add(tube([[0, top, -0.094], [0, top + 0.02, -0.095], [0, top + 0.05, -0.093]])); // centre post up to the brow
    // the side bars curve down the edges of your view to the cheeks
    for (const sx of [-1, 1]) m.add(tube([[sx * 0.125, top + 0.004, -0.072], [sx * 0.13, top - 0.04, -0.074], [sx * 0.126, top - 0.09, -0.08], [sx * 0.11, top - 0.13, -0.088]]));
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
