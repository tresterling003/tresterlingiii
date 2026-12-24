// Floating VR menu panels drawn on canvases, with laser-pointer (VR) and mouse
// (desktop) interaction.
import * as THREE from 'three';
import { drawLogo, logoImage } from '../core/logos.js';

// Two open-source (SIL OFL) faces ship with the game in fonts/: Jost, a clean geometric sans
// for the menus, and Teko for the logo and the stadium boards. They look the same on every
// device, the headset included (which has neither Impact nor Arial Black).
export const FONT = '"Jost", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
export const DISPLAY = '"Jost", system-ui, Arial, sans-serif';
export const LOGO = '"Teko", Impact, "Arial Narrow", sans-serif';
export const dispWeight = (w) => (+w >= 800 ? 800 : 700);
export const disp = (px, weight = 700) => `${dispWeight(weight)} ${Math.round(px)}px ${DISPLAY}`;
export const COLORS = { bg: 'rgba(14,16,21,0.94)', card: '#24272e', cardHi: '#2f333c', accent: '#ff5a1f', accent2: '#ffb38a', text: '#ffffff', dim: '#a3abba', good: '#38d996', bad: '#ff5d5d', gold: '#ffd400' };
// The menu colour follows your team (set by the app); ribbons and highlights use it.
export const THEME = { team: 0xc8102e };

// Wait (briefly) for the fonts so the first menus aren't drawn in a fallback face.
export function loadFonts(timeout = 3500) {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const want = ['600 40px Teko', '700 40px Teko', '500 30px Jost', '600 30px Jost', '700 30px Jost', '800 30px Jost'];
  return Promise.race([Promise.all(want.map((f) => document.fonts.load(f))).catch(() => {}), new Promise((r) => setTimeout(r, timeout))]);
}

const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const css = (c, f = 1, a = 1) => { const [r, g, b] = rgb(c).map((v) => Math.max(0, Math.min(255, Math.round(v * f)))); return a === 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`; };
const lum = (c) => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
// How much to darken a team colour so white text reads on it.
export function deep(c) { const l = lum(c); return l > 0.45 ? 0.45 / l : 1; }
export function teamCss(c, f = 1, a = 1) { return css(c, deep(c) * f, a); }

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// A box with its top-left and bottom-right corners cut off.
export function chamfer(g, x, y, w, h, c) {
  c = Math.min(c, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + c, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h - c); g.lineTo(x + w - c, y + h); g.lineTo(x, y + h); g.lineTo(x, y + c); g.closePath();
}

// Baseline that centres capital letters on cy.
function capBaseline(g, cy) {
  const m = g.measureText('H');
  return cy + (m.actualBoundingBoxAscent || 0) / 2;
}

// ---- shared drawing pieces (also used by screens.js) ----

// Glossy plate: dark (default), light (white/silver, dark text) or a team-colour gradient.
export function plate(g, x, y, w, h, o = {}) {
  let gr = g.createLinearGradient(0, y, 0, y + h);
  if (o.light) { gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#eef0f3'); gr.addColorStop(0.52, '#dfe2e7'); gr.addColorStop(1, '#c9cdd4'); }
  else if (o.color !== undefined) {
    gr = g.createLinearGradient(x, 0, x + w, 0);
    if (o.flip) { gr.addColorStop(0, o.fade ? 'rgba(10,11,14,0.95)' : teamCss(o.color, 0.45)); gr.addColorStop(0.45, teamCss(o.color, 0.8)); gr.addColorStop(1, teamCss(o.color, 1.15)); }
    else { gr.addColorStop(0, teamCss(o.color, 1.15)); gr.addColorStop(0.55, teamCss(o.color, 0.8)); gr.addColorStop(1, o.fade ? 'rgba(10,11,14,0.95)' : teamCss(o.color, 0.45)); }
  } else { gr.addColorStop(0, o.hi ? '#3a3f49' : '#2c3038'); gr.addColorStop(0.5, o.hi ? '#2d313a' : '#22252b'); gr.addColorStop(0.52, o.hi ? '#262a32' : '#1c1e23'); gr.addColorStop(1, o.hi ? '#1f232a' : '#15171b'); }
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  if (o.color !== undefined) {
    // horizontal LED lines and a gloss band, like a broadcast graphic
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let yy = y + 2; yy < y + h; yy += 4) g.fillRect(x, yy, w, 1);
    const sh = g.createLinearGradient(0, y, 0, y + h * 0.5); sh.addColorStop(0, 'rgba(255,255,255,0.22)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(x, y, w, h * 0.5);
  }
  g.lineWidth = 1; g.strokeStyle = o.light ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.1)'; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

// A team's mark: its initial on a shield in team colours (the league is fictional, and so are
// the marks).
export function teamMark(g, team, cx, cy, size) {
  const s = size / 2;
  g.save(); g.translate(cx, cy);
  g.beginPath();
  g.moveTo(-s * 0.8, -s * 0.85); g.lineTo(s * 0.8, -s * 0.85); g.lineTo(s * 0.8, s * 0.15); g.quadraticCurveTo(s * 0.8, s * 0.7, 0, s); g.quadraticCurveTo(-s * 0.8, s * 0.7, -s * 0.8, s * 0.15); g.closePath();
  g.fillStyle = css(team.secondary); g.fill();
  g.lineWidth = s * 0.12; g.strokeStyle = '#ffffff'; g.stroke();
  if (logoImage(team)) {
    // a school with its own logo (from its team card): the logo on a shield in its main colour
    g.fillStyle = css(team.primary); g.fill();
    g.clip(); drawLogo(g, team, 0, -s * 0.02, s * 1.55);
    g.restore();
    return;
  }
  g.font = `700 ${Math.round(s * 1.3)}px ${LOGO}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = css(team.primary); g.strokeStyle = '#ffffff'; g.lineWidth = s * 0.08;
  const by = capBaseline(g, -s * 0.02);
  g.strokeText(team.name[0], 0, by); g.fillText(team.name[0], 0, by);
  g.restore();
}

// Star rating (out of 6, halves allowed).
export function stars(g, x, y, n, size = 22, max = 6) {
  for (let i = 0; i < max; i++) {
    const cx = x + size / 2 + i * size * 1.15;
    g.beginPath();
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? size * 0.22 : size * 0.5; g.lineTo(cx + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.closePath();
    const f = Math.max(0, Math.min(1, n - i));
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fill();
    if (f > 0) { g.save(); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(cx - size / 2, y - size / 2, size * f, size); g.restore(); }
  }
}

// OVR / OFF / DEF boxes: a dark label on top, a white box with a dark number below.
export function statBoxes(g, x, y, w, h, items) {
  const bw = (w - (items.length - 1) * 6) / items.length, lh = h * 0.42;
  items.forEach(([label, v], i) => {
    const bx = x + i * (bw + 6);
    plate(g, bx, y, bw, lh);
    g.fillStyle = '#c9cfda'; g.font = `600 ${Math.round(lh * 0.62)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText(label, bx + bw / 2, capBaseline(g, y + lh / 2));
    plate(g, bx, y + lh, bw, h - lh, { light: true });
    g.fillStyle = '#16181d'; g.font = `700 ${Math.round((h - lh) * 0.62)}px ${FONT}`;
    g.fillText(String(v), bx + bw / 2, capBaseline(g, y + lh + (h - lh) / 2));
  });
}

// Round controller-button glyph (A, B, X, Y) or a key cap for a word.
export function keyGlyph(g, x, cy, key, size = 30) {
  const COL = { A: '#3fbf3f', B: '#e0352b', X: '#2f6fe0', Y: '#e8c21a' };
  g.font = `700 ${Math.round(size * 0.6)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  if (key.length === 1) {
    g.beginPath(); g.arc(x + size / 2, cy, size / 2, 0, Math.PI * 2);
    g.fillStyle = COL[key] || '#d9dde5'; g.fill();
    const gr = g.createRadialGradient(x + size * 0.38, cy - size * 0.22, 1, x + size / 2, cy, size / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.7)'); gr.addColorStop(0.45, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = gr; g.fill();
    g.fillStyle = COL[key] ? '#ffffff' : '#111'; g.fillText(key, x + size / 2, capBaseline(g, cy));
    return x + size;
  }
  const kw = g.measureText(key).width + size * 0.6;
  g.fillStyle = '#e6e9ef'; g.fillRect(x, cy - size / 2, kw, size);
  g.fillStyle = '#111'; g.fillText(key, x + kw / 2, capBaseline(g, cy));
  return x + kw;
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
    this.buttons = []; this.hasFooter = false;
    if (this.drawFn) this.drawFn(g, this);
    this.tex.needsUpdate = true;
  }

  // ---- drawing helpers ----
  // Dark panel with a full-width ribbon across the top carrying the title.
  bg(title, sub) {
    const g = this.g, W = this.pxW, H = this.pxH;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(26,28,34,0.96)'); gr.addColorStop(1, 'rgba(10,11,14,0.96)');
    g.fillStyle = gr; g.fillRect(2, 2, W - 4, H - 4);
    g.fillStyle = 'rgba(255,255,255,0.018)';
    for (let y = 4; y < H - 4; y += 3) g.fillRect(4, y, W - 8, 1); // fine brushed-metal lines
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.12)'; g.strokeRect(3, 3, W - 6, H - 6);
    if (title) {
      this.ribbon(title, 22, 72);
      if (sub) { g.fillStyle = '#e4e7ec'; g.font = `500 25px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(sub, W / 2, 132); }
    }
  }

  // Full-width team-colour ribbon with silver edges and a centred title.
  ribbon(title, y, h) {
    const g = this.g, W = this.pxW;
    g.fillStyle = 'rgba(220,224,230,0.9)'; g.fillRect(2, y - 3, W - 4, 2); g.fillRect(2, y + h + 1, W - 4, 2);
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, teamCss(THEME.team, 1.25)); gr.addColorStop(0.5, teamCss(THEME.team, 0.95)); gr.addColorStop(1, teamCss(THEME.team, 0.6));
    g.fillStyle = gr; g.fillRect(2, y, W - 4, h);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let yy = y + 2; yy < y + h; yy += 4) g.fillRect(2, yy, W - 4, 1);
    const sh = g.createLinearGradient(0, y, 0, y + h * 0.5); sh.addColorStop(0, 'rgba(255,255,255,0.25)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(2, y, W - 4, h * 0.5);
    g.fillStyle = '#ffffff'; g.font = `700 ${Math.round(h * 0.56)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowOffsetY = 2; g.shadowBlur = 4;
    g.fillText(title.toUpperCase(), W / 2, capBaseline(g, y + h / 2));
    g.shadowColor = 'transparent'; g.shadowOffsetY = 0; g.shadowBlur = 0;
  }

  // Section header bar (a small ribbon) inside a panel.
  section(label, x, y, w, h = 40) {
    const g = this.g;
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, teamCss(THEME.team, 1.2)); gr.addColorStop(1, teamCss(THEME.team, 0.6));
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(x, y, w, 2);
    g.fillStyle = '#fff'; g.font = `700 ${Math.round(h * 0.55)}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(label.toUpperCase(), x + 16, capBaseline(g, y + h / 2));
  }

  // Console-style bottom bar: button prompts on the left, an optional XP pill on the right.
  footer(prompts, xp) {
    const g = this.g, W = this.pxW, H = this.pxH, y = H - 78;
    this.hasFooter = true;
    const gr = g.createLinearGradient(0, y, 0, H); gr.addColorStop(0, 'rgba(8,9,12,0.97)'); gr.addColorStop(1, 'rgba(20,22,27,0.97)');
    g.fillStyle = gr; g.fillRect(2, y, W - 4, 76);
    g.fillStyle = teamCss(THEME.team, 1.1); g.fillRect(2, y, W - 4, 3);
    let x = 40;
    for (const [k, t] of prompts) {
      x = keyGlyph(g, x, y + 40, k, 32) + 12;
      g.font = `700 24px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.fillText(t.toUpperCase(), x, capBaseline(g, y + 40));
      x += g.measureText(t.toUpperCase()).width + 40;
    }
    if (xp) {
      g.font = `700 24px ${FONT}`; g.textAlign = 'right'; g.fillStyle = '#fff';
      const pw = 190, px = W - 40 - pw;
      g.fillText(xp.label, px - 14, capBaseline(g, y + 40));
      g.fillStyle = '#3b3f47'; g.fillRect(px, y + 24, pw, 32);
      g.fillStyle = '#c9b400'; g.fillRect(px, y + 24, pw * Math.min(1, xp.v / xp.max), 32);
      g.fillStyle = '#fffbe0'; g.font = `600 20px ${FONT}`; g.textAlign = 'center';
      g.fillText(`${xp.v} / ${xp.max}`, px + pw / 2, capBaseline(g, y + 40));
    }
  }

  text(str, x, y, size = 30, color = COLORS.text, align = 'left', weight = '600', font = FONT) {
    const g = this.g;
    g.fillStyle = color; g.font = font === DISPLAY ? disp(size, weight) : `${weight} ${size}px ${font}`; g.textAlign = align;
    g.textBaseline = 'alphabetic';
    g.fillText(str, x, capBaseline(g, y));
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

  // Buttons are glossy plates: dark normally; white with dark lettering and team-colour edge
  // bars for the main action or the chosen option; a thick white border on the one you point at.
  button(id, x, y, w, h, label, o = {}) {
    const g = this.g;
    const hover = this.hover === id && !o.disabled;
    if (o.disabled) g.globalAlpha = 0.4;
    if (o.selected) {
      plate(g, x, y, w, h, { light: true });
      const eb = Math.max(6, Math.min(12, w * 0.02));
      g.fillStyle = teamCss(THEME.team, 0.9); g.fillRect(x, y, eb, h); g.fillRect(x + w - eb, y, eb, h);
    } else if (o.color) {
      g.fillStyle = o.color; g.fillRect(x, y, w, h);
      const sh = g.createLinearGradient(0, y, 0, y + h * 0.5); sh.addColorStop(0, 'rgba(255,255,255,0.18)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sh; g.fillRect(x, y, w, h * 0.5);
    } else plate(g, x, y, w, h, { hi: hover });
    if (hover) {
      const b = Math.max(3, Math.min(6, h * 0.06));
      g.lineWidth = b; g.strokeStyle = o.selected ? teamCss(THEME.team, 1.1) : '#ffffff'; g.strokeRect(x + b / 2, y + b / 2, w - b, h - b);
    }
    g.fillStyle = o.textColor || (o.selected ? '#14161b' : COLORS.text);
    let size = o.size || Math.round(h * 0.38);
    const fontFor = (sz) => `${o.display ? 700 : o.weight || 700} ${sz}px ${FONT}`;
    g.font = fontFor(size);
    if (label) while (size > 14 && g.measureText(label).width > w - 40) { size--; g.font = fontFor(size); }
    g.textAlign = o.align || 'center'; g.textBaseline = 'alphabetic';
    const tx = o.align === 'left' ? x + 24 : x + w / 2;
    if (label) g.fillText(label, tx, capBaseline(g, y + h / 2 + (o.sub ? -h * 0.14 : 0)));
    g.textBaseline = 'middle';
    if (o.sub) {
      // shrink the subtitle to fit the button, and wrap it onto two lines if it still won't
      let size = Math.round(h * 0.2);
      const room = w - 30;
      g.font = `500 ${size}px ${FONT}`;
      while (size > 17 && g.measureText(o.sub).width > room) { size--; g.font = `500 ${size}px ${FONT}`; }
      g.fillStyle = o.selected ? '#3a3f49' : COLORS.dim;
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
    this.text(label.toUpperCase(), x, y - 26, 22, COLORS.dim, 'left', '700');
    this.button(id + '-', x, y, h, h, '◀', { onClick: () => onStep(-1), size: h * 0.42 });
    const g = this.g;
    g.fillStyle = '#0d1220'; g.fillRect(x + h + 8, y, w - 2 * h - 16, h);
    g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.1)'; g.strokeRect(x + h + 8.5, y + 0.5, w - 2 * h - 17, h - 1);
    // shrink long values (team and stadium names) to fit the box
    let vs = Math.round(h * 0.4);
    g.font = `700 ${vs}px ${FONT}`;
    while (vs > 14 && g.measureText(value).width > w - 2 * h - 36) { vs--; g.font = `700 ${vs}px ${FONT}`; }
    this.text(value, x + w / 2, y + h / 2, vs, COLORS.text, 'center', '700');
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
    let ox = o.offsetX || 0;
    // side-by-side layouts (the locker room): the menu on the left, your player on the right
    if (o.leftHalf) {
      if (this.input.xr) ox = -0.62;
      else { const tx = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect; dist = Math.max(dist, (panel.w + 0.06) / (tx * 1.1)); ox = -(dist * tx * 0.97 - panel.w / 2); }
    }
    const p = head.clone().addScaledVector(f, dist).addScaledVector(right, ox);
    p.y = head.y + (o.y !== undefined ? o.y : (this.input.xr ? -0.15 : -0.02));
    panel.mesh.position.copy(p);
    // flat screens: a side menu stays square to the screen, so none of it turns out of view
    if (o.leftHalf && !this.input.xr) panel.mesh.lookAt(p.x - f.x, p.y, p.z - f.z);
    else panel.mesh.lookAt(head.x, p.y, head.z);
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
