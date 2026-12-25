// In-headset HUD: wrist scoreboard, floating toasts and hints, break-free meter,
// comfort vignette, hit flashes and fades.
import * as THREE from 'three';
import { FONT, roundRect, disp, plate, teamMark, teamCss, THEME } from './panel.js';
import { formatClock, ordinal } from '../core/util.js';

function canvasPlane(pxW, pxH, w, h, order = 25) {
  const cv = document.createElement('canvas'); cv.width = pxW; cv.height = pxH;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  mesh.renderOrder = order;
  return { cv, g: cv.getContext('2d'), tex, mesh };
}

// A css colour from '#rrggbb', scaled brighter or darker.
function shadeCss(hexStr, f) {
  const c = parseInt(hexStr.slice(1), 16);
  const l = (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;
  const k = f * (l > 0.5 ? 0.5 / l : 1); // light colours get deepened so white text reads on them
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${ch((c >> 16) & 255)},${ch((c >> 8) & 255)},${ch(c & 255)})`;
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
    // drawn before the menus (renderOrder 20), so an open menu always covers them
    this.toastC = canvasPlane(1024, 256, 1.1, 0.275, 18);
    this.hintC = canvasPlane(1024, 160, 1.0, 0.156, 18);
    this.toastC.mesh.position.set(0, 0.32, 0);
    this.hintC.mesh.position.set(0, -0.42, 0);
    // the slow-motion toe-tap prompt (a button to hit before the ring runs out)
    this.qteC = canvasPlane(640, 400, 0.62, 0.3875, 19);
    this.qteC.mesh.position.set(0, -0.04, 0.05);
    // the play grade card, under the result banner after each snap
    this.gradeC = canvasPlane(640, 150, 0.92, 0.216, 18);
    this.gradeC.mesh.position.set(0, 0.06, 0);
    this.follow.add(this.toastC.mesh, this.hintC.mesh, this.qteC.mesh, this.gradeC.mesh);
    this.toastC.mesh.visible = false; this.hintC.mesh.visible = false; this.qteC.mesh.visible = false; this.gradeC.mesh.visible = false;
    this.gradeT = 0;
    this.toastT = 0; this.toastDur = 0;
    this.hintText = ''; this.hintSub = '';
    // Wrist scoreboard (VR) and a TV-style scorebug across the top of a flat screen
    this.wristC = canvasPlane(512, 256, 0.15, 0.075, 35);
    this.bugC = canvasPlane(1400, 118, 0.5, 0.5 * 118 / 1400, 35);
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
      this.camera.add(this.bugC.mesh);
      this.layoutFlat();
    }
    this.wristC.mesh.visible = !!xr;
    this.wristKey = null; // redraw for the board that's now showing
  }

  // Show or hide the score (hidden on flat screens while a menu is up).
  showBoard(v) {
    const xr = this.input.xr;
    this.wristC.mesh.visible = !!xr && v;
    this.bugC.mesh.visible = !xr && v && this.bugC.mesh.parent === this.camera;
  }

  // Flat screens: the scoreboard sits in the top-left corner of the view (bigger on a
  // phone), and the floating messages shrink to fit a narrow screen.
  layoutFlat() {
    if (this.input.xr) return;
    const cam = this.camera, m = this.bugC.mesh;
    const touch = this.input.touchMode;
    const halfH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * 0.5, halfW = halfH * cam.aspect;
    if (m.parent === cam) {
      // across the top like a TV broadcast; wider on a phone, clear of the pause button
      const want = halfW * 2 * (touch ? (cam.aspect < 1 ? 0.92 : 0.6) : 0.44);
      const sc = want / 0.5, h = 0.5 * 118 / 1400 * sc;
      m.scale.setScalar(sc);
      m.position.set(touch && cam.aspect >= 1 ? -halfW * 0.12 : 0, halfH - h / 2 - halfH * 0.04, -0.5);
    }
    // toast is 1.1 m wide at 2.1 m: scale the follow group down if it would not fit
    const fit = Math.min(1, (halfW / 0.5 * 2.1 * 0.92) / 1.1);
    this.follow.scale.setScalar(fit);
  }

  // ---- toast & hint ----
  toast(text, sub = '', color = '#ff5a1f', dur = 2.2) {
    const { g, cv, tex, mesh } = this.toastC;
    g.clearRect(0, 0, cv.width, cv.height);
    // a glossy ribbon with silver edges (in the event's colour), the detail on a dark plate below
    const rh = sub ? 150 : 176, ry = sub ? 18 : 40;
    g.fillStyle = 'rgba(225,228,234,0.95)'; g.fillRect(0, ry - 5, cv.width, 4); g.fillRect(0, ry + rh + 1, cv.width, 4);
    const gr = g.createLinearGradient(0, ry, 0, ry + rh);
    gr.addColorStop(0, shadeCss(color, 1.25)); gr.addColorStop(0.5, shadeCss(color, 0.95)); gr.addColorStop(1, shadeCss(color, 0.55));
    g.fillStyle = gr; g.fillRect(0, ry, cv.width, rh);
    g.fillStyle = 'rgba(255,255,255,0.07)'; for (let y = ry + 2; y < ry + rh; y += 5) g.fillRect(0, y, cv.width, 2);
    const sh = g.createLinearGradient(0, ry, 0, ry + rh * 0.5); sh.addColorStop(0, 'rgba(255,255,255,0.28)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(0, ry, cv.width, rh * 0.5);
    let size = 112;
    g.font = disp(size, 800);
    while (g.measureText(text).width > cv.width - 80 && size > 40) { size -= 6; g.font = disp(size, 800); }
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowOffsetY = 3; g.shadowBlur = 6;
    g.fillText(text, cv.width / 2, ry + rh / 2 + 4);
    g.shadowColor = 'transparent'; g.shadowOffsetY = 0; g.shadowBlur = 0;
    if (sub) {
      g.fillStyle = 'rgba(14,15,19,0.92)'; g.fillRect(120, ry + rh + 6, cv.width - 240, 56);
      g.font = `600 34px ${FONT}`; g.fillStyle = '#f1f3f6'; g.fillText(sub, cv.width / 2, ry + rh + 36);
    }
    tex.needsUpdate = true;
    mesh.visible = true;
    mesh.material.opacity = 1;
    this.toastT = dur; this.toastDur = dur;
    this.snapFollow();
  }

  // The play grade: { letter, why, color } (grade.js), a letter tile and the reason beside it.
  grade(G, dur = 3) {
    const { g, cv, tex, mesh } = this.gradeC;
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(10,12,16,0.88)'; g.fillRect(0, 10, cv.width, cv.height - 20);
    g.fillStyle = G.color; g.fillRect(0, 10, 150, cv.height - 20);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, 10, 150, 4);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = disp(G.letter.length > 1 ? 92 : 104, 800); g.fillStyle = '#101216';
    g.fillText(G.letter, 75, cv.height / 2 + 6);
    g.textAlign = 'left';
    g.font = `700 24px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillText('PLAY GRADE', 176, 46);
    let size = 48;
    g.font = disp(size, 700);
    while (g.measureText(G.why.toUpperCase()).width > cv.width - 196 && size > 24) { size -= 2; g.font = disp(size, 700); }
    g.fillStyle = '#fff'; g.fillText(G.why.toUpperCase(), 176, 100);
    tex.needsUpdate = true;
    mesh.visible = true; mesh.material.opacity = 1;
    this.gradeT = dur;
  }

  // Toe-tap prompt: label = the button to press, left = 0..1 of the time window remaining.
  // result: null while waiting, true / false to show how it went. Pass label null to hide.
  qte(label, left = 1, result = null) {
    const { g, cv, tex, mesh } = this.qteC;
    if (label == null) { mesh.visible = false; return; }
    const W = cv.width, H = cv.height, cx = W / 2, cy = 232;
    g.clearRect(0, 0, W, H);
    roundRect(g, 10, 10, W - 20, H - 20, 26); g.fillStyle = 'rgba(10,12,17,0.88)'; g.fill();
    g.lineWidth = 4; g.strokeStyle = result === false ? '#ff5d5d' : result ? '#38d996' : '#ffd400'; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd400'; g.font = disp(62, 800);
    g.fillText(result === true ? 'TOES IN!' : result === false ? 'OUT!' : 'TOE TAP!', cx, 62);
    // the button, with the time running out around it
    const r = 96;
    g.beginPath(); g.arc(cx, cy, r + 16, 0, Math.PI * 2); g.lineWidth = 14; g.strokeStyle = 'rgba(255,255,255,0.14)'; g.stroke();
    if (result === null) {
      g.beginPath(); g.arc(cx, cy, r + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, left));
      g.strokeStyle = left > 0.35 ? '#ffd400' : '#ff5d5d'; g.lineWidth = 14; g.stroke();
    }
    const gr = g.createRadialGradient(cx - 24, cy - 30, 8, cx, cy, r);
    gr.addColorStop(0, '#5a6276'); gr.addColorStop(1, '#1b1f29');
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
    g.lineWidth = 5; g.strokeStyle = '#e8ecf2'; g.stroke();
    let size = label.length > 2 ? 46 : 104;
    g.font = disp(size, 800);
    while (g.measureText(label).width > r * 1.7 && size > 24) { size -= 4; g.font = disp(size, 800); }
    g.fillStyle = '#fff'; g.fillText(label, cx, cy + 4);
    tex.needsUpdate = true;
    if (!mesh.visible) this.snapFollow();
    mesh.visible = true;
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
    g.fillStyle = 'rgba(14,15,19,0.85)'; g.fillRect(8, 8, cv.width - 16, cv.height - 16);
    g.fillStyle = teamCss(THEME.team, 1.1); g.fillRect(8, 8, cv.width - 16, 5);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (this.meter) {
      g.fillStyle = '#ff5d5d'; g.font = disp(56);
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
    const key = JSON.stringify(s) + Math.round(this.user.stamina * 40);
    if (key === this.wristKey) return;
    this.wristKey = key;
    // draw only the board you can see: the wrist in VR, the scorebug on a flat screen
    if (this.input.xr) this.drawWrist(s); else this.drawBug(s);
  }

  // VR: a small two-row board on your wrist.
  drawWrist(s) {
    const { g, cv, tex } = this.wristC;
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(12,13,17,0.95)'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = teamCss(THEME.team, 1.1); g.fillRect(0, 0, cv.width, 6);
    g.textBaseline = 'middle';
    if (s.practice) {
      g.fillStyle = '#fff'; g.font = `700 50px ${FONT}`; g.textAlign = 'center';
      g.fillText(s.title || 'PRACTICE', cv.width / 2, 58);
      g.font = `600 32px ${FONT}`; g.fillStyle = '#dfe3ea';
      g.fillText(s.line1 || '', cv.width / 2, 120);
      g.fillText(s.line2 || '', cv.width / 2, 164);
    } else {
      const team = (x, t, abbr, color, score) => {
        plate(g, x, 18, 240, 84, { color, fade: true });
        if (t) teamMark(g, t, x + 36, 60, 56);
        g.fillStyle = '#fff'; g.font = `700 44px ${FONT}`; g.textAlign = 'left'; g.fillText(abbr, x + 72, 62);
        plate(g, x + 168, 22, 68, 76, { light: true });
        g.fillStyle = '#14161b'; g.font = `700 50px ${FONT}`; g.textAlign = 'center'; g.fillText(String(score), x + 202, 62);
      };
      team(10, s.userTeam, s.userAbbr, s.userColor, s.userScore);
      team(262, s.oppTeam, s.oppAbbr, s.oppColor, s.oppScore);
      plate(g, 10, 112, 200, 64);
      g.font = `700 36px ${FONT}`; g.fillStyle = '#ffd400'; g.textAlign = 'center';
      g.fillText(`${s.quarter > 4 ? 'OT' : ordinal(s.quarter)}  ${formatClock(s.clock)}`, 110, 145);
      plate(g, 216, 112, 286, 64);
      g.fillStyle = '#fff'; g.font = `700 ${(s.downText || '').length > 14 ? 26 : 32}px ${FONT}`;
      g.fillText(s.downText || '', 359, 145);
    }
    this.drawStamina(g, 28, 196, cv.width - 56, 22);
    tex.needsUpdate = true;
  }

  // Flat screens: a broadcast scorebug.
  drawBug(s) {
    const { g, cv, tex } = this.bugC;
    const H = cv.height;
    g.clearRect(0, 0, cv.width, H);
    g.fillStyle = 'rgba(10,11,14,0.92)'; g.fillRect(0, 0, cv.width, H);
    g.fillStyle = 'rgba(225,228,234,0.9)'; g.fillRect(0, 0, cv.width, 3);
    g.textBaseline = 'middle';
    if (s.practice) {
      plate(g, 6, 8, 420, 92, { color: THEME.team });
      g.fillStyle = '#fff'; g.font = `700 50px ${FONT}`; g.textAlign = 'center'; g.fillText(s.title || 'PRACTICE', 216, 56);
      plate(g, 432, 8, 962, 92);
      g.font = `600 38px ${FONT}`; g.fillStyle = '#e8ebf0';
      g.fillText([s.line1, s.line2].filter(Boolean).join('   ·   '), 913, 56);
    } else {
      const team = (x, t, abbr, color, score) => {
        plate(g, x, 8, 420, 92, { color, fade: true });
        if (t) teamMark(g, t, x + 50, 54, 74);
        g.fillStyle = '#fff'; g.font = `700 56px ${FONT}`; g.textAlign = 'left'; g.fillText(abbr, x + 98, 58);
        plate(g, x + 300, 12, 114, 84, { light: true });
        g.fillStyle = '#14161b'; g.font = `700 64px ${FONT}`; g.textAlign = 'center'; g.fillText(String(score), x + 357, 58);
      };
      team(6, s.userTeam, s.userAbbr, s.userColor, s.userScore);
      team(432, s.oppTeam, s.oppAbbr, s.oppColor, s.oppScore);
      plate(g, 858, 8, 220, 92);
      g.font = `700 26px ${FONT}`; g.fillStyle = '#c9cfda'; g.textAlign = 'center';
      g.fillText(s.quarter > 4 ? 'OT' : `${ordinal(s.quarter)} QTR`, 968, 34);
      g.font = `700 46px ${FONT}`; g.fillStyle = '#fff'; g.fillText(formatClock(s.clock), 968, 72);
      plate(g, 1084, 8, 310, 92);
      g.fillStyle = '#ffd400'; g.font = `700 ${(s.downText || '').length > 14 ? 30 : 40}px ${FONT}`;
      g.fillText(s.downText || '', 1239, 56);
    }
    this.drawStamina(g, 6, H - 12, cv.width - 12, 8);
    tex.needsUpdate = true;
  }

  drawStamina(g, x, y, w, h) {
    const st = this.user.stamina;
    g.fillStyle = '#1e2229'; g.fillRect(x, y, w, h);
    g.fillStyle = st > 0.3 ? '#38d996' : '#ff5d5d'; g.fillRect(x, y, w * st, h);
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
    if (this.gradeT > 0) {
      this.gradeT -= dt;
      this.gradeC.mesh.material.opacity = Math.min(1, this.gradeT / 0.4);
      if (this.gradeT <= 0) this.gradeC.mesh.visible = false;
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
