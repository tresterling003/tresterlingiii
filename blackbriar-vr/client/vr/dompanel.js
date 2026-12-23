// Paints a live HTML element onto a canvas texture, so every menu of the flat game (title, pause, backpack, the office
// computer and all its programs, the duct list, summary, game over) works inside the headset from the same code.
// Supports what those screens use: boxes, borders, wrapped text, buttons, inputs, sliders, checkboxes, selects, canvases
// and scrolling areas. Layout is the browser's own; this only draws the result.
import * as THREE from 'three';

export const PW = 1024, PH = 720;
const CLICK = 'button,input,select,.icon';
const num = (s) => parseFloat(s) || 0;
const clear = (c) => !c || c === 'transparent' || /,\s*0\)$/.test(c);

export class DomPanel {
  constructor() {
    this.canvas = document.createElement('canvas'); this.canvas.width = PW; this.canvas.height = PH; this.x = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, PH / PW), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    this.mesh.renderOrder = 1000; this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.root = null; this.hits = []; this.scrolls = []; this.hover = null; this.cursor = null; this.t = 0; this.focused = null;
  }
  setRoot(el) {
    if (el === this.root) return; if (this.root) this.root.classList.remove('vrp');
    this.root = el; this.hover = null; this.focused = null; this.mesh.visible = !!el; this.t = 1; if (el) el.classList.add('vrp');
  }
  paint() {
    const x = this.x, el = this.root; if (!el) return; this.hits = []; this.scrolls = [];
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, PW, PH);
    const r = el.getBoundingClientRect(); this.ox = r.left; this.oy = r.top;
    if (el.id !== 'os') { x.fillStyle = el.id === 'gameover' ? '#000' : 'rgba(7,8,8,.94)'; x.beginPath(); x.roundRect(0, 0, PW, PH, 18); x.fill(); }
    else { x.fillStyle = '#2f7d7d'; x.fillRect(0, 0, PW, PH); }
    this.walk(el, [0, 0, PW, PH], true);
    if (this.hover) { const h = this.hits.find(k => k.el === this.hover); if (h) { x.strokeStyle = '#e3c25a'; x.lineWidth = 3; x.strokeRect(h.x - 2, h.y - 2, h.w + 4, h.h + 4); } }
    if (this.cursor) { x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(this.cursor[0], this.cursor[1], 6, 0, 7); x.fill(); x.stroke(); }
    this.tex.needsUpdate = true;
  }
  walk(el, clip, isRoot) {
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const x = this.x, op = +cs.opacity; if (op === 0) return; const a0 = x.globalAlpha; x.globalAlpha = a0 * op;
    const r = el.getBoundingClientRect(), bx = r.left - this.ox, by = r.top - this.oy, w = r.width, h = r.height;
    if (!isRoot && w && h) {
      const rad = Math.min(num(cs.borderTopLeftRadius) * (cs.borderTopLeftRadius.endsWith('%') ? w / 100 : 1), w / 2, h / 2);
      if (!clear(cs.backgroundColor)) { x.fillStyle = cs.backgroundColor; x.beginPath(); x.roundRect(bx, by, w, h, rad); x.fill(); }
      const bw = [num(cs.borderTopWidth), num(cs.borderRightWidth), num(cs.borderBottomWidth), num(cs.borderLeftWidth)];
      if (rad > 3 && bw[0]) { if (!clear(cs.borderTopColor)) { x.strokeStyle = cs.borderTopColor; x.lineWidth = bw[0]; x.beginPath(); x.roundRect(bx, by, w, h, rad); x.stroke(); } }
      else {
        const side = (i, c, st, rx, ry, rw, rh) => { if (!bw[i] || st === 'none' || clear(c)) return; x.fillStyle = c; x.fillRect(rx, ry, rw, rh); if ((st === 'outset') === (i === 1 || i === 2) && (st === 'outset' || st === 'inset')) { x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(rx, ry, rw, rh); } };
        side(0, cs.borderTopColor, cs.borderTopStyle, bx, by, w, bw[0]); side(1, cs.borderRightColor, cs.borderRightStyle, bx + w - bw[1], by, bw[1], h);
        side(2, cs.borderBottomColor, cs.borderBottomStyle, bx, by + h - bw[2], w, bw[2]); side(3, cs.borderLeftColor, cs.borderLeftStyle, bx, by, bw[3], h);
      }
    }
    if (el.id === 'osWin') this.hits.push({ el: null, x: bx, y: by, w, h }); // a window covers the icons behind it
    if (el.matches(CLICK) && !el.disabled) { const c = this.cut(clip, bx, by, w, h); if (c) this.hits.push({ el, x: c[0], y: c[1], w: c[2] - c[0], h: c[3] - c[1], fx: bx, fw: w }); }
    if (el.tagName === 'CANVAS') { try { x.drawImage(el, bx, by, w, h); } catch { } x.globalAlpha = a0; return; }
    if (el.tagName === 'INPUT') { this.input(el, cs, bx, by, w, h); x.globalAlpha = a0; return; }
    if (el.tagName === 'SELECT') { x.fillStyle = '#ecebe4'; x.fillRect(bx, by, w, h); x.fillStyle = '#111'; x.font = `600 ${Math.max(13, num(cs.fontSize))}px Helvetica,Arial,sans-serif`; x.textBaseline = 'middle'; x.fillText((el.selectedOptions[0]?.textContent || '') + '  ▾', bx + 8, by + h / 2); x.globalAlpha = a0; return; }
    let c2 = clip; const scroll = /auto|scroll|hidden/.test(cs.overflowY);
    if (scroll && !isRoot) {
      c2 = this.cut(clip, bx, by, w, h); if (!c2) { x.globalAlpha = a0; return; } x.save(); x.beginPath(); x.rect(c2[0], c2[1], c2[2] - c2[0], c2[3] - c2[1]); x.clip();
      if (el.scrollHeight > el.clientHeight + 4) { this.scrolls.push({ el, x: bx, y: by, w, h }); }
    }
    for (const n of el.childNodes) { if (n.nodeType === 3) this.text(n, cs); else if (n.nodeType === 1) this.walk(n, c2, false); }
    if (scroll && !isRoot) {
      if (el.scrollHeight > el.clientHeight + 4) { const k = h / el.scrollHeight; x.fillStyle = 'rgba(150,150,150,.75)'; x.fillRect(bx + w - 8, by + el.scrollTop * k, 5, h * k); }
      x.restore();
    }
    x.globalAlpha = a0;
  }
  cut(c, x, y, w, h) { const r = [Math.max(c[0], x), Math.max(c[1], y), Math.min(c[2], x + w), Math.min(c[3], y + h)]; return r[2] > r[0] && r[3] > r[1] ? r : null; }
  text(n, cs) {
    const s = n.data; if (!s.trim()) return; const x = this.x, R = document.createRange(), up = cs.textTransform === 'uppercase';
    x.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; x.fillStyle = cs.color; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    if ('letterSpacing' in x) x.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    const put = (t, r) => { t = t.replace(/\s+/g, ' '); const m = x.measureText('Mg'), asc = m.fontBoundingBoxAscent, des = m.fontBoundingBoxDescent; x.fillText(up ? t.toUpperCase() : t, r.left - this.ox, r.top - this.oy + (r.height - asc - des) / 2 + asc); };
    R.selectNodeContents(n); const all = R.getClientRects();
    if (all.length === 1) { put(s.trim(), all[0]); }
    else { // wrapped: collect the words that share a line
      let line = '', lr = null; const re = /\S+/g; let m;
      while ((m = re.exec(s))) { R.setStart(n, m.index); R.setEnd(n, m.index + m[0].length); const r = R.getClientRects()[0]; if (!r) continue; if (lr && Math.abs(r.top - lr.top) < 3) line += ' ' + m[0]; else { if (lr) put(line, lr); line = m[0]; lr = r; } }
      if (lr) put(line, lr);
    }
    if ('letterSpacing' in x) x.letterSpacing = '0px';
  }
  input(el, cs, bx, by, w, h) {
    const x = this.x;
    if (el.type === 'checkbox') { x.fillStyle = el.checked ? '#c8312a' : '#ecebe4'; x.fillRect(bx, by, w, h); if (el.checked) { x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(bx + w * 0.2, by + h * 0.55); x.lineTo(bx + w * 0.42, by + h * 0.76); x.lineTo(bx + w * 0.8, by + h * 0.26); x.stroke(); } }
    else if (el.type === 'range') { const k = (el.value - el.min) / (el.max - el.min); x.fillStyle = '#777'; x.fillRect(bx, by + h / 2 - 3, w, 6); x.fillStyle = '#e3c25a'; x.fillRect(bx, by + h / 2 - 3, w * k, 6); x.beginPath(); x.arc(bx + w * k, by + h / 2, 9, 0, 7); x.fill(); }
    else { x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; x.fillStyle = el.value ? '#fff' : '#777'; x.textBaseline = 'middle'; x.fillText((el.value || el.placeholder || '') + (this.focused === el ? '|' : ''), bx + 12, by + h / 2); }
  }
  // u,v in 0..1 from the top left
  point(u, v) {
    if (u == null) { const was = this.hover; this.hover = this.cursor = null; if (was) this.t = 1; return; }
    const px = u * PW, py = v * PH; this.cursor = [px, py]; let h = null; for (const k of this.hits) if (px >= k.x && px <= k.x + k.w && py >= k.y && py <= k.y + k.h) h = k; // last drawn is on top
    this.hover = h ? h.el : null;
  }
  scroll(d) { const c = this.cursor || [PW / 2, PH / 2]; let s = null; for (const k of this.scrolls) if (c[0] >= k.x && c[0] <= k.x + k.w && c[1] >= k.y && c[1] <= k.y + k.h) s = k; s = s || this.scrolls[0]; if (s) { s.el.scrollTop += d; this.t = 1; } }
  // press and drag; returns true if something was hit
  press(held) {
    const h = this.hover && this.hits.find(k => k.el === this.hover); if (!h) return false; const el = h.el; this.t = 1;
    if (el.type === 'range') { const k = Math.max(0, Math.min(1, (this.cursor[0] - h.fx) / h.fw)); el.value = +el.min + k * (el.max - el.min); el.dispatchEvent(new Event('input', { bubbles: true })); return true; }
    if (held) return false;
    if (el.tagName === 'SELECT') { el.selectedIndex = (el.selectedIndex + 1) % el.options.length; el.dispatchEvent(new Event('change', { bubbles: true })); return true; }
    if (el.type === 'text') { this.focused = el; return true; }
    el.click(); return true;
  }
}
