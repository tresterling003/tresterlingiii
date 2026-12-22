// In-headset HUD: wrist scoreboard, floating toasts and hints, break-free meter,
// comfort vignette, hit flashes and fades.
import * as THREE from 'three';
import { FONT, DISPLAY, roundRect } from './panel.js';
import { hex, formatClock, ordinal } from '../core/util.js';

function canvasPlane(pxW, pxH, w, h, order = 25) {
  const cv = document.createElement('canvas'); cv.width = pxW; cv.height = pxH;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  mesh.renderOrder = order;
  return { cv, g: cv.getContext('2d'), tex, mesh };
}

function vignetteTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 40, 128, 128, 128);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.55, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(cv);
}

export class HUD {
  constructor(scene, camera, input, user, app) {
    this.scene = scene; this.camera = camera; this.input = input; this.user = user; this.app = app;
    // Toast (big message) + hint (small instruction), lazily following your view
    this.follow = new THREE.Group();
    scene.add(this.follow);
    this.toastC = canvasPlane(1024, 256, 1.3, 0.325, 40);
    this.hintC = canvasPlane(1024, 160, 1.1, 0.172, 40);
    this.toastC.mesh.position.set(0, 0.32, 0);
    this.hintC.mesh.position.set(0, -0.42, 0);
    this.follow.add(this.toastC.mesh, this.hintC.mesh);
    this.toastC.mesh.visible = false; this.hintC.mesh.visible = false;
    this.toastT = 0; this.toastDur = 0;
    this.hintText = ''; this.hintSub = '';
    // Wrist scoreboard
    this.wristC = canvasPlane(512, 256, 0.15, 0.075, 35);
    this.wristState = null;
    // Vignette + fade on the camera
    this.vig = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: vignetteTexture(), transparent: true, depthTest: false, depthWrite: false, opacity: 0, toneMapped: false, fog: false }));
    this.vig.position.z = -0.12; this.vig.renderOrder = 50;
    this.fade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthTest: false, depthWrite: false, opacity: 0, toneMapped: false, fog: false }));
    this.fade.position.z = -0.11; this.fade.renderOrder = 51;
    camera.add(this.vig, this.fade);
    this.fadeTarget = 0; this.fadeColor = new THREE.Color(0x000000);
    this.flashT = 0;
    this.meter = null;
  }

  attachWrist() {
    const xr = this.input.xr;
    const hand = this.user.ballHand === 'right' ? 'left' : 'right';
    const m = this.wristC.mesh;
    if (m.parent) m.parent.remove(m);
    if (xr && this.input.hands[hand].grip) {
      const grip = this.input.hands[hand].grip;
      grip.add(m);
      m.position.set(hand === 'left' ? 0.03 : -0.03, 0.035, 0.14);
      m.rotation.set(-Math.PI / 2 + 0.5, 0, hand === 'left' ? -0.35 : 0.35);
      m.scale.setScalar(1);
    } else {
      this.camera.add(m);
      m.rotation.set(0, 0, 0);
      this.layoutFlat();
    }
  }

  // Flat screens: the scoreboard sits in the top-left corner of the view (bigger on a
  // phone), and the floating messages shrink to fit a narrow screen.
  layoutFlat() {
    if (this.input.xr) return;
    const cam = this.camera, m = this.wristC.mesh;
    const touch = this.input.touchMode;
    const halfH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * 0.5, halfW = halfH * cam.aspect;
    if (m.parent === cam) {
      if (!touch) { m.position.set(-0.31, 0.19, -0.5); m.scale.setScalar(1.1); } else {
        const sc = Math.min(1.7, (halfW * (cam.aspect < 1 ? 0.55 : 0.42)) / 0.15);
        const w = 0.15 * sc, h = 0.075 * sc;
        m.scale.setScalar(sc);
        m.position.set(-halfW + w / 2 + halfW * 0.03, halfH - h / 2 - halfH * 0.05, -0.5);
      }
    }
    // toast is 1.3 m wide at 2.1 m: scale the follow group down if it would not fit
    const fit = Math.min(1, (halfW / 0.5 * 2.1 * 0.92) / 1.3);
    this.follow.scale.setScalar(fit);
  }

  // ---- toast & hint ----
  toast(text, sub = '', color = '#ff5a1f', dur = 2.2) {
    const { g, cv, tex, mesh } = this.toastC;
    g.clearRect(0, 0, cv.width, cv.height);
    roundRect(g, 8, 20, cv.width - 16, cv.height - 40, 40);
    g.fillStyle = 'rgba(8,10,16,0.82)'; g.fill();
    g.lineWidth = 6; g.strokeStyle = color; g.stroke();
    let size = 120;
    g.font = `${size}px ${DISPLAY}`;
    while (g.measureText(text).width > cv.width - 80 && size > 40) { size -= 6; g.font = `${size}px ${DISPLAY}`; }
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, cv.width / 2, sub ? 108 : 128);
    if (sub) { g.font = `600 36px ${FONT}`; g.fillStyle = '#ffd2bd'; g.fillText(sub, cv.width / 2, 192); }
    tex.needsUpdate = true;
    mesh.visible = true;
    mesh.material.opacity = 1;
    this.toastT = dur; this.toastDur = dur;
    this.snapFollow();
  }

  hint(text, sub = '') {
    if (text === this.hintText && sub === this.hintSub && !this.meter) return;
    this.hintText = text; this.hintSub = sub;
    this.drawHint();
  }
  clearHint() { this.hintText = ''; this.hintSub = ''; this.hintC.mesh.visible = false; }

  drawHint() {
    const { g, cv, tex, mesh } = this.hintC;
    g.clearRect(0, 0, cv.width, cv.height);
    if (!this.hintText && !this.meter) { mesh.visible = false; return; }
    roundRect(g, 8, 8, cv.width - 16, cv.height - 16, 30);
    g.fillStyle = 'rgba(8,10,16,0.75)'; g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (this.meter) {
      g.fillStyle = '#ff5d5d'; g.font = `56px ${DISPLAY}`;
      g.fillText(this.meter.label, cv.width / 2, 52);
      roundRect(g, 80, 96, cv.width - 160, 36, 18); g.fillStyle = '#222838'; g.fill();
      roundRect(g, 80, 96, (cv.width - 160) * Math.min(1, this.meter.v), 36, 18);
      g.fillStyle = this.meter.v > 0.7 ? '#38d996' : '#ffd400'; g.fill();
      // time remaining ticks
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.fillRect(80 + (cv.width - 160) * (1 - this.meter.timeLeft), 90, 4, 48);
    } else {
      g.fillStyle = '#fff'; g.font = `700 ${this.hintSub ? 44 : 50}px ${FONT}`;
      g.fillText(this.hintText, cv.width / 2, this.hintSub ? 56 : cv.height / 2);
      if (this.hintSub) { g.font = `500 32px ${FONT}`; g.fillStyle = '#b9c3d6'; g.fillText(this.hintSub, cv.width / 2, 116); }
    }
    tex.needsUpdate = true;
    mesh.visible = true;
  }

  snapFollow() {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const p = cam.getWorldPosition(new THREE.Vector3());
    const q = cam.getWorldQuaternion(new THREE.Quaternion());
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); f.y = 0; f.normalize();
    this.followTarget = p.clone().addScaledVector(f, 2.1);
    this.followTarget.y = p.y;
    this.follow.position.copy(this.followTarget);
    this.follow.lookAt(p.x, this.follow.position.y, p.z);
  }

  // ---- wrist scoreboard ----
  setWrist(s) {
    const key = JSON.stringify(s);
    if (key === this.wristKey) return;
    this.wristKey = key;
    const { g, cv, tex } = this.wristC;
    g.clearRect(0, 0, cv.width, cv.height);
    roundRect(g, 4, 4, cv.width - 8, cv.height - 8, 30);
    g.fillStyle = 'rgba(8,10,16,0.92)'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#ff5a1f'; g.stroke();
    g.textBaseline = 'middle';
    if (s.practice) {
      g.fillStyle = '#fff'; g.font = `56px ${DISPLAY}`; g.textAlign = 'center';
      g.fillText(s.title || 'PRACTICE', cv.width / 2, 58);
      g.font = `600 34px ${FONT}`; g.fillStyle = '#ffd2bd';
      g.fillText(s.line1 || '', cv.width / 2, 120);
      g.fillText(s.line2 || '', cv.width / 2, 164);
    } else {
      g.font = `52px ${DISPLAY}`; g.textAlign = 'left';
      g.fillStyle = hex(s.userColor); g.fillRect(24, 28, 14, 56);
      g.fillStyle = '#fff'; g.fillText(`${s.userAbbr} ${s.userScore}`, 48, 58);
      g.fillStyle = hex(s.oppColor); g.fillRect(272, 28, 14, 56);
      g.fillStyle = '#fff'; g.fillText(`${s.oppAbbr} ${s.oppScore}`, 296, 58);
      g.font = `600 36px ${FONT}`; g.fillStyle = '#ffd400';
      g.fillText(`${s.quarter > 4 ? 'OT' : ordinal(s.quarter)}  ${formatClock(s.clock)}`, 28, 128);
      g.fillStyle = '#fff'; g.textAlign = 'right';
      g.fillText(s.downText || '', cv.width - 26, 128);
    }
    // stamina bar
    const st = this.user.stamina;
    roundRect(g, 28, 196, cv.width - 56, 22, 11); g.fillStyle = '#1e2432'; g.fill();
    roundRect(g, 28, 196, (cv.width - 56) * st, 22, 11); g.fillStyle = st > 0.3 ? '#38d996' : '#ff5d5d'; g.fill();
    tex.needsUpdate = true;
  }

  flash(color = 0xff2020, strength = 0.45) {
    this.fadeColor.set(color);
    this.fade.material.color.copy(this.fadeColor);
    this.flashT = strength;
  }

  fadeTo(v, color = 0x000000) { this.fadeTarget = v; this.fade.material.color.set(color); }

  update(dt) {
    const cam = this.camera;
    // lazy follow
    cam.updateMatrixWorld();
    const p = cam.getWorldPosition(new THREE.Vector3());
    const q = cam.getWorldQuaternion(new THREE.Quaternion());
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); f.y = 0;
    if (f.lengthSq() > 1e-4) {
      f.normalize();
      const target = p.clone().addScaledVector(f, 2.1);
      target.y = p.y;
      const cur = this.follow.position;
      const away = cur.distanceTo(target);
      const k = Math.min(1, dt * (away > 1.2 ? 6 : 2.2));
      cur.lerp(target, k);
      this.follow.lookAt(p.x, cur.y, p.z);
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      this.toastC.mesh.material.opacity = Math.min(1, this.toastT / 0.4);
      if (this.toastT <= 0) this.toastC.mesh.visible = false;
    }
    // break-free meter
    const w = this.user.wrap;
    if (w) {
      const label = this.input.xr ? 'SHAKE TO BREAK FREE!' : this.input.touchMode ? 'TAP FAST TO BREAK FREE!' : 'MASH SPACE TO BREAK FREE!';
      this.meter = { label, v: w.have / w.need, timeLeft: Math.max(0, 1 - w.t / w.window) };
      this.drawHint();
    } else if (this.meter) { this.meter = null; this.drawHint(); }

    // comfort vignette
    const s = this.app.settings;
    const strength = s.vignette === 'high' ? 1 : s.vignette === 'low' ? 0.55 : 0;
    const moving = Math.min(1, this.user.locoSpeed / 6) * 0.8 + this.user.turning * 0.6;
    const vt = this.input.xr ? strength * Math.min(1, moving) : 0;
    const vm = this.vig.material;
    vm.opacity += (vt - vm.opacity) * Math.min(1, dt * 6);
    this.vig.scale.setScalar(1.25 - vm.opacity * 0.45);
    this.vig.visible = vm.opacity > 0.01;
    // fade + flash
    const fm = this.fade.material;
    this.flashT = Math.max(0, this.flashT - dt * 1.6);
    const target = Math.max(this.fadeTarget, this.flashT, this.user.tackled ? 0.35 : 0);
    if (this.flashT <= 0 && !this.user.tackled) fm.color.set(0x000000);
    fm.opacity += (target - fm.opacity) * Math.min(1, dt * 8);
    this.fade.visible = fm.opacity > 0.01;
  }
}
