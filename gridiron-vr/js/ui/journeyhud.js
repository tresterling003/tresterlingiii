// The game-day HUD: a player card (top left), a breadcrumb bar (top centre: who and where you
// are, what's next), and the OBJECTIVE checklist with the kickoff countdown (top right). On a
// flat screen they sit in the corners of the view; in a headset they float with the toasts.
import * as THREE from 'three';
import { FONT, roundRect, disp, teamMark, teamCss } from './panel.js';

function plane(pxW, pxH, w) {
  const cv = document.createElement('canvas'); cv.width = pxW; cv.height = pxH;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const h = w * pxH / pxW;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  mesh.renderOrder = 17; mesh.visible = false;
  return { cv, g: cv.getContext('2d'), tex, mesh, w, h };
}

const GOLD = '#ffc629';
const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export class JourneyHUD {
  constructor(app) {
    this.app = app;
    this.card = plane(520, 200, 0.5);
    this.bar = plane(1600, 84, 1.5);
    this.obj = plane(560, 420, 0.5);
    this.on = false;
    this.state = null;
    this.keys = { card: '', bar: '', obj: '' };
  }

  show(on) {
    if (on === this.on) return;
    this.on = on;
    for (const c of [this.card, this.bar, this.obj]) {
      if (c.mesh.parent) c.mesh.parent.remove(c.mesh);
      c.mesh.visible = false;
    }
    if (!on) return;
    const xr = this.xr = !!this.app.input.xr;
    const parent = xr ? this.app.hud.follow : this.app.camera;
    for (const c of [this.card, this.bar, this.obj]) { parent.add(c.mesh); c.mesh.visible = true; }
    this.keys = { card: '', bar: '', obj: '' };
    this.layout();
  }

  // s: { card: { name, number, pos, ovr, team, record, sub }, crumb: [left, right],
  //      objectives: [{ text, done, sub }], title, kickoff (seconds), dist (metres to the waypoint) }
  set(s) { this.state = s; this.draw(); }

  layout() {
    if (!this.on) return;
    const app = this.app, cam = app.camera;
    // entered or left the headset: move the panels between the view and the floating group
    if (!!app.input.xr !== this.xr) { this.on = false; this.show(true); return; }
    if (app.input.xr) {
      // floating with the toasts, 2.1 m away: card upper left, checklist upper right
      // (big enough to read on a Quest 1: the checklist text is about 1.2 degrees tall)
      this.card.mesh.scale.setScalar(1.7); this.bar.mesh.scale.setScalar(1.25); this.obj.mesh.scale.setScalar(1.8);
      this.card.mesh.position.set(-1.12, 0.66, 0);
      this.bar.mesh.position.set(0, 1.02, 0);
      this.obj.mesh.position.set(1.12, 0.42, 0);
      return;
    }
    const halfH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * 0.5, halfW = halfH * cam.aspect;
    const portrait = cam.aspect < 1, touch = app.input.touchMode;
    const m = halfH * 0.04;
    const cardW = halfW * 2 * (portrait ? 0.44 : 0.22), objW = halfW * 2 * (portrait ? 0.48 : 0.24);
    const cs = cardW / this.card.w, os = objW / this.obj.w;
    this.card.mesh.scale.setScalar(cs);
    this.obj.mesh.scale.setScalar(os);
    const barW = portrait ? 0 : halfW * 2 * 0.5;
    this.bar.mesh.visible = !portrait;
    this.bar.mesh.scale.setScalar(barW / this.bar.w || 1);
    const top = halfH - m;
    this.card.mesh.position.set(-halfW + m + cardW / 2, top - this.card.h * cs / 2, -0.5);
    this.bar.mesh.position.set(0, top - this.bar.h * (barW / this.bar.w) / 2, -0.5);
    // clear of the pause button on a phone
    const objTop = top - (touch ? halfH * (portrait ? 0.12 : 0.16) : portrait ? this.card.h * cs + m : 0);
    this.obj.mesh.position.set(halfW - m - objW / 2 - (touch && !portrait ? halfW * 0.02 : 0), objTop - this.obj.h * os / 2, -0.5);
  }

  draw() {
    const s = this.state;
    if (!s) return;
    const kc = JSON.stringify(s.card), kb = JSON.stringify(s.crumb), ko = JSON.stringify([s.objectives, s.title, Math.ceil(s.kickoff || 0), Math.round(s.dist ?? -1), s.distLabel]);
    if (kc !== this.keys.card) { this.keys.card = kc; this.drawCard(s.card); }
    if (kb !== this.keys.bar) { this.keys.bar = kb; this.drawBar(s.crumb); }
    if (ko !== this.keys.obj) { this.keys.obj = ko; this.drawObj(s); }
  }

  drawCard(c) {
    const { g, cv, tex } = this.card, W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    if (!c) { tex.needsUpdate = true; return; }
    roundRect(g, 4, 4, W - 8, H - 8, 16); g.fillStyle = 'rgba(10,12,18,0.82)'; g.fill();
    g.save(); roundRect(g, 4, 4, W - 8, H - 8, 16); g.clip();
    // team-colour block with the number
    const gr = g.createLinearGradient(0, 0, 170, H);
    gr.addColorStop(0, teamCss(c.team.primary, 1.15)); gr.addColorStop(1, teamCss(c.team.primary, 0.6));
    g.fillStyle = gr; g.fillRect(4, 4, 160, H - 8);
    g.globalAlpha = 0.25; teamMark(g, c.team, 84, 100, 140); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.font = disp(96, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(c.number), 84, 104);
    g.restore();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#fff'; g.font = disp(38, 800);
    g.fillText(c.name.toUpperCase(), 186, 62, W - 200);
    g.font = `700 25px ${FONT}`; g.fillStyle = GOLD;
    g.fillText(`${c.pos}  ·  OVR ${c.ovr}`, 186, 102);
    g.fillStyle = '#c3cad8'; g.font = `600 22px ${FONT}`;
    g.fillText(c.teamName.toUpperCase(), 186, 140, W - 200);
    g.fillText(c.sub, 186, 172, W - 200);
    tex.needsUpdate = true;
  }

  drawBar(cr) {
    const { g, cv, tex } = this.bar, W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    if (!cr) { tex.needsUpdate = true; return; }
    roundRect(g, 2, 8, W - 4, H - 16, 10); g.fillStyle = 'rgba(10,12,18,0.72)'; g.fill();
    g.fillStyle = GOLD; g.fillRect(2, 8, 8, H - 16);
    g.textBaseline = 'middle';
    g.font = `700 27px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'left';
    g.fillText(cr[0], 30, H / 2 + 1, W * 0.55);
    g.textAlign = 'right'; g.fillStyle = '#c3cad8'; g.font = `600 25px ${FONT}`;
    g.fillText(cr[1], W - 24, H / 2 + 1, W * 0.4);
    tex.needsUpdate = true;
  }

  drawObj(s) {
    const { g, cv, tex } = this.obj, W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    const list = s.objectives || [];
    const rows = list.length;
    const ph = Math.min(H - 8, 132 + rows * 54 + (s.dist != null ? 30 : 0) + (s.skip ? 26 : 0));
    roundRect(g, 4, 4, W - 8, ph, 14); g.fillStyle = 'rgba(10,12,18,0.8)'; g.fill();
    // header: OBJECTIVE + the kickoff clock
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = GOLD; g.font = disp(30, 800);
    g.fillText('OBJECTIVE', 24, 36);
    if (s.kickoff != null) {
      g.textAlign = 'right'; g.fillStyle = '#c3cad8'; g.font = `700 18px ${FONT}`;
      g.fillText('KICKOFF IN', W - 24, 26);
      g.fillStyle = '#fff'; g.font = disp(30, 800);
      g.fillText(fmt(s.kickoff), W - 24, 52);
    }
    g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.font = `700 22px ${FONT}`;
    g.fillText((s.title || '').toUpperCase(), 24, 78, W - 48);
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(24, 98, W - 48, 2);
    let y = 128;
    let current = list.findIndex((o) => !o.done);
    list.forEach((o, i) => {
      const cur = i === current;
      // checkbox
      g.lineWidth = 3; g.strokeStyle = o.done ? '#38d996' : cur ? GOLD : 'rgba(255,255,255,0.55)';
      roundRect(g, 24, y - 14, 28, 28, 5); g.stroke();
      if (o.done) {
        g.fillStyle = '#38d996'; roundRect(g, 24, y - 14, 28, 28, 5); g.fill();
        g.strokeStyle = '#0c1a12'; g.lineWidth = 4; g.beginPath(); g.moveTo(30, y); g.lineTo(36, y + 7); g.lineTo(47, y - 7); g.stroke();
      }
      g.fillStyle = o.done ? 'rgba(255,255,255,0.5)' : cur ? '#fff' : '#c3cad8';
      g.font = `${cur ? 700 : 600} 24px ${FONT}`;
      g.fillText(o.text, 66, y + 1, W - 90);
      if (o.done) { const tw = Math.min(W - 90, g.measureText(o.text).width); g.fillRect(66, y + 1, tw, 2); }
      y += 54;
    });
    if (s.dist != null) {
      g.fillStyle = GOLD; g.font = `700 19px ${FONT}`;
      g.fillText(`\u25C6  ${s.distLabel || 'DISTANCE'}: ${Math.max(0, Math.round(s.dist))} M`, 24, y - 12);
      y += 30;
    }
    if (s.skip) { g.fillStyle = 'rgba(195,202,216,0.75)'; g.font = `600 17px ${FONT}`; g.fillText(s.skip, 24, y - 12); }
    tex.needsUpdate = true;
  }

  dispose() {
    this.show(false);
    for (const c of [this.card, this.bar, this.obj]) { c.mesh.geometry.dispose(); c.mesh.material.dispose(); c.tex.dispose(); }
  }
}
