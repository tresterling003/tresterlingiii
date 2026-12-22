// Floating VR menu panels drawn on canvases, with laser-pointer (VR) and mouse
// (desktop) interaction.
import * as THREE from 'three';

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
export const DISPLAY = 'Impact, "Arial Black", "Arial Narrow", sans-serif';
export const COLORS = { bg: 'rgba(10,13,20,0.93)', card: '#1a2030', cardHi: '#26304a', accent: '#ff5a1f', accent2: '#ffb38a', text: '#ffffff', dim: '#9aa4b8', good: '#38d996', bad: '#ff5d5d' };

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export class Panel {
  constructor({ w = 1.6, h = 1.0, px = 1280, draw, name = '' }) {
    this.name = name;
    this.w = w; this.h = h;
    this.pxW = px; this.pxH = Math.round(px * h / w);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.pxW; this.canvas.height = this.pxH;
    this.g = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    this.mesh.renderOrder = 20;
    this.mesh.userData.panel = this;
    this.drawFn = draw;
    this.buttons = [];
    this.hover = null;
    this.visible = false;
    this.data = {};
  }

  redraw() {
    const g = this.g;
    g.clearRect(0, 0, this.pxW, this.pxH);
    this.buttons = [];
    if (this.drawFn) this.drawFn(g, this);
    this.tex.needsUpdate = true;
  }

  // ---- drawing helpers ----
  bg(title, sub) {
    const g = this.g;
    roundRect(g, 4, 4, this.pxW - 8, this.pxH - 8, 36);
    g.fillStyle = COLORS.bg; g.fill();
    g.lineWidth = 4; g.strokeStyle = 'rgba(255,90,31,0.55)'; g.stroke();
    if (title) {
      g.fillStyle = COLORS.text; g.font = `64px ${DISPLAY}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.fillText(title, 48, 92);
      if (sub) { g.fillStyle = COLORS.accent2; g.font = `600 26px ${FONT}`; g.fillText(sub, 50, 130); }
    }
  }

  text(str, x, y, size = 30, color = COLORS.text, align = 'left', weight = '600', font = FONT) {
    const g = this.g;
    g.fillStyle = color; g.font = `${weight} ${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle';
    g.fillText(str, x, y);
  }

  wrap(str, x, y, maxW, size = 26, color = COLORS.dim, lineH = 1.35) {
    const g = this.g;
    g.font = `500 ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'top';
    const words = str.split(' ');
    let line = '', yy = y;
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (g.measureText(t).width > maxW && line) { g.fillText(line, x, yy); line = w; yy += size * lineH; }
      else line = t;
    }
    if (line) g.fillText(line, x, yy);
    return yy + size * lineH;
  }

  button(id, x, y, w, h, label, o = {}) {
    const g = this.g;
    const hover = this.hover === id && !o.disabled;
    roundRect(g, x, y, w, h, Math.min(18, h / 3));
    g.fillStyle = o.selected ? COLORS.accent : hover ? COLORS.cardHi : (o.color || COLORS.card);
    if (o.disabled) g.globalAlpha = 0.4;
    g.fill();
    if (hover) { g.lineWidth = 4; g.strokeStyle = COLORS.accent; g.stroke(); }
    g.fillStyle = o.textColor || COLORS.text;
    g.font = `${o.weight || 800} ${o.size || Math.round(h * 0.38)}px ${o.display ? DISPLAY : FONT}`;
    g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
    const tx = o.align === 'left' ? x + 22 : x + w / 2;
    if (label) g.fillText(label, tx, y + h / 2 + (o.sub ? -h * 0.14 : 0));
    if (o.sub) {
      // shrink the subtitle to fit the button, and wrap it onto two lines if it still won't
      let size = Math.round(h * 0.2);
      const room = w - 30;
      g.font = `500 ${size}px ${FONT}`;
      while (size > 17 && g.measureText(o.sub).width > room) { size--; g.font = `500 ${size}px ${FONT}`; }
      g.fillStyle = o.selected ? '#fff' : COLORS.dim;
      if (g.measureText(o.sub).width <= room) g.fillText(o.sub, tx, y + h / 2 + h * 0.2);
      else {
        const words = o.sub.split(' ');
        let best = 1, bestD = 1e9;
        for (let i = 1; i < words.length; i++) {
          const d = Math.abs(g.measureText(words.slice(0, i).join(' ')).width - g.measureText(words.slice(i).join(' ')).width);
          if (d < bestD) { bestD = d; best = i; }
        }
        g.fillText(words.slice(0, best).join(' '), tx, y + h / 2 + h * 0.2 - size * 0.55);
        g.fillText(words.slice(best).join(' '), tx, y + h / 2 + h * 0.2 + size * 0.6);
      }
    }
    g.globalAlpha = 1;
    if (o.draw) o.draw(g, x, y, w, h);
    if (!o.disabled) this.buttons.push({ id, x, y, w, h, onClick: o.onClick, repeat: o.repeat });
  }

  // Left/right arrows around a value
  stepper(id, x, y, w, h, label, value, onStep) {
    this.text(label, x, y - 28, 24, COLORS.dim, 'left', '600');
    this.button(id + '-', x, y, h, h, '◀', { onClick: () => onStep(-1), size: h * 0.42 });
    const g = this.g;
    roundRect(g, x + h + 8, y, w - 2 * h - 16, h, 14); g.fillStyle = '#121724'; g.fill();
    this.text(value, x + w / 2, y + h / 2, Math.round(h * 0.4), COLORS.text, 'center', '800');
    this.button(id + '+', x + w - h, y, h, h, '▶', { onClick: () => onStep(1), size: h * 0.42 });
  }

  hitTest(uv) {
    const x = uv.x * this.pxW, y = (1 - uv.y) * this.pxH;
    for (const b of this.buttons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    return null;
  }
}

export class UI {
  constructor(scene, camera, input, audio) {
    this.scene = scene; this.camera = camera; this.input = input; this.audio = audio;
    this.open = [];
    this.ray = new THREE.Raycaster();
    this.lasers = {};
    for (const k of ['left', 'right']) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xff7a3d, transparent: true, opacity: 0.8, toneMapped: false, fog: false }));
      line.scale.z = 3; line.visible = false; line.renderOrder = 30;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, toneMapped: false, fog: false }));
      dot.visible = false; dot.renderOrder = 31;
      scene.add(dot);
      this.lasers[k] = { line, dot, hover: null };
    }
    this.activeHand = 'right';
    this.tmpM = new THREE.Matrix4();
    this.v = new THREE.Vector3(); this.q = new THREE.Quaternion();
  }

  // Place a panel in front of the viewer. o: { dist, y, offsetX, follow }
  show(panel, o = {}) {
    if (!this.open.includes(panel)) { this.open.push(panel); this.scene.add(panel.mesh); }
    panel.visible = true;
    panel.redraw();
    this.place(panel, o);
    if (!this.input.xr && document.pointerLockElement) document.exitPointerLock();
  }

  place(panel, o = {}) {
    panel.placeOpts = o;
    const cam = this.camera;
    cam.updateMatrixWorld();
    const head = cam.getWorldPosition(new THREE.Vector3());
    cam.getWorldQuaternion(this.q);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.q); f.y = 0;
    if (f.lengthSq() < 1e-4) f.set(0, 0, -1);
    f.normalize();
    if (o.yaw !== undefined) f.set(-Math.sin(o.yaw), 0, -Math.cos(o.yaw));
    const right = new THREE.Vector3(-f.z, 0, f.x);
    let dist = o.dist || (this.input.xr ? 1.5 : 1.35);
    if (!this.input.xr) {
      // flat screens: back the panel off until it fits the window (phones held upright)
      const ty = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), tx = ty * cam.aspect;
      const fit = Math.max((panel.w / 2) / (tx * 0.92), (panel.h / 2 + 0.04) / (ty * 0.92));
      // phones: fill the small screen as much as fits, so the text is big enough to read
      dist = this.input.touchMode && !o.dist ? Math.max(0.6, fit) : Math.max(dist, fit);
    }
    const p = head.clone().addScaledVector(f, dist).addScaledVector(right, o.offsetX || 0);
    p.y = head.y + (o.y !== undefined ? o.y : (this.input.xr ? -0.15 : -0.02));
    panel.mesh.position.copy(p);
    panel.mesh.lookAt(head.x, p.y, head.z);
    if (o.tilt) panel.mesh.rotateX(o.tilt);
  }

  hide(panel) {
    const i = this.open.indexOf(panel);
    if (i >= 0) this.open.splice(i, 1);
    this.scene.remove(panel.mesh);
    panel.visible = false; panel.hover = null;
  }
  hideAll() { for (const p of this.open.slice()) this.hide(p); }
  // Bring every open menu back in front of you (after the view is recentered).
  replaceAll() { for (const p of this.open) this.place(p, p.placeOpts || {}); }
  isOpen(p) { return this.open.includes(p); }
  get any() { return this.open.length > 0; }

  update() {
    const input = this.input;
    const meshes = this.open.map((p) => p.mesh);
    for (const k of ['left', 'right']) { this.lasers[k].line.visible = false; this.lasers[k].dot.visible = false; }
    if (!meshes.length) return;
    const hits = [];
    if (input.xr) {
      for (const k of ['left', 'right']) {
        const h = input.hands[k];
        if (!h.connected || !h.ray) continue;
        const L = this.lasers[k];
        if (L.line.parent !== h.ray) h.ray.add(L.line);
        h.ray.updateMatrixWorld();
        this.tmpM.identity().extractRotation(h.ray.matrixWorld);
        this.ray.ray.origin.setFromMatrixPosition(h.ray.matrixWorld);
        this.ray.ray.direction.set(0, 0, -1).applyMatrix4(this.tmpM);
        const hit = this.ray.intersectObjects(meshes, false)[0];
        L.line.visible = true;
        if (hit) {
          L.line.scale.z = hit.distance; L.dot.visible = true; L.dot.position.copy(hit.point);
          hits.push({ hand: k, hit, click: h.pressed('trigger') || h.pressed('a') });
        } else L.line.scale.z = 2;
      }
    } else {
      const ndc = input.mouse.locked ? new THREE.Vector2(0, 0) : new THREE.Vector2(input.mouse.x, input.mouse.y);
      this.ray.setFromCamera(ndc, this.camera);
      const hit = this.ray.intersectObjects(meshes, false)[0];
      if (hit) hits.push({ hand: 'mouse', hit, click: input.mouse.clicked });
    }
    // hover + click
    const hoverByPanel = new Map();
    for (const h of hits) {
      const panel = h.hit.object.userData.panel;
      const b = panel.hitTest(h.hit.uv);
      if (b) hoverByPanel.set(panel, b.id);
      if (b && h.click) {
        this.audio && this.audio.click();
        if (h.hand !== 'mouse') input.pulse(h.hand, 0.4, 40);
        if (b.onClick) b.onClick();
        if (panel.visible) panel.redraw();
        return; // one click per frame
      }
    }
    for (const p of this.open) {
      const hv = hoverByPanel.get(p) || null;
      if (hv !== p.hover) {
        p.hover = hv; p.redraw();
        if (hv) { this.audio && this.audio.hover(); for (const h of hits) if (h.hand !== 'mouse') input.pulse(h.hand, 0.15, 15); }
      }
    }
  }
}
