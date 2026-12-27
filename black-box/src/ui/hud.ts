import * as THREE from 'three';
import type { Hand } from '../engine/interact';

export interface Row { label: string; value?: () => string; act: () => void; primary?: boolean }
export interface Menu { title: string; sub?: string; lines?: string[]; rows: Row[] }
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Screen interface for desktop, plus floating caption and menu panels for the headset. One content source for both. */
export class Hud {
  private el: Record<string, HTMLElement> = {};
  textSize = 1; captions = true; inXR = false;
  menu: Menu | null = null;
  private cap = { t: 0, text: '', who: '' }; private queue: { text: string; who: string; dur: number }[] = [];
  private capMesh; private panelMesh; private hot = -1; private dirty = true;
  onClick: () => void = () => {};
  private loose: THREE.Object3D[] = []; private tag; private wrist; private wristText = '';
  attach(scene: THREE.Scene) { scene.add(...this.loose); }
  constructor(root: HTMLElement) {
    root.innerHTML = `<div id="cross"></div><div id="prompt"></div><div id="stat"></div><div id="cap" aria-live="polite"></div><div id="bag"></div><div id="dev"></div><div id="load"><h1>THE BLACK BOX</h1><p>Opening the arcade</p><i><b></b></i></div><div id="menu" hidden></div><div id="fade"></div><div id="bars"></div><div id="skip" hidden>Space: skip</div>`;
    for (const k of ['cross', 'prompt', 'stat', 'cap', 'bag', 'dev', 'load', 'menu', 'fade', 'skip']) this.el[k] = root.querySelector('#' + k)!;
    const mk = (w: number, h: number, sw: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * h / w), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); m.renderOrder = 900; m.visible = false; m.userData.keep = true; this.loose.push(m); return { c, g: c.getContext('2d')!, t, m }; };
    this.capMesh = mk(1024, 512, 0.95); this.panelMesh = mk(1024, 1024, 0.95); this.tag = mk(512, 72, 0.24); this.wrist = mk(320, 200, 0.1); this.wrist.m.renderOrder = 880;
  }
  /** A scene is playing: black bars, no crosshair, and how to skip it. */
  cine(on: boolean, skip = false) { document.body.classList.toggle('cine', on); this.el.prompt.textContent = ''; const s = this.el.skip; s.hidden = !(on && skip); }
  progress(f: number) { this.el.load.querySelector('b')!.style.width = `${Math.round(f * 100)}%`; }
  loaded() { this.el.load.hidden = true; if (this.over) { this.over = false; this.capMesh.m.renderOrder = 900; this.clearCaptions(); } }
  fatal(m: string) { this.el.load.innerHTML = `<h1>THE BLACK BOX</h1><p>${esc(m)}</p>`; this.el.load.hidden = false; }
  prompt(t: string) { if (this.el.prompt.textContent !== t) this.el.prompt.textContent = t; this.el.cross.classList.toggle('on', !!t); }
  /** Hints left, and the clock when a room has one. */
  stat(html: string) { if (this.el.stat.innerHTML !== html) this.el.stat.innerHTML = html; }
  /** In the headset: names what a hand is pointing at or touching. */
  label(text: string, at: THREE.Vector3 | null, eye: THREE.Vector3) {
    const { c, g, t, m } = this.tag; m.visible = !!text && !!at && !this.menu; if (!m.visible) return;
    if (m.userData.text !== text) { m.userData.text = text; g.clearRect(0, 0, c.width, c.height); g.font = '34px Georgia'; g.textAlign = 'center'; const w = Math.min(500, g.measureText(text).width + 36); g.fillStyle = 'rgba(6,8,10,0.8)'; g.beginPath(); g.roundRect(256 - w / 2, 6, w, 58, 14); g.fill(); g.fillStyle = '#f2ead8'; g.fillText(text, 256, 46, 480); t.needsUpdate = true; }
    const d = at!.distanceTo(eye); m.position.copy(at!).lerp(eye, Math.min(0.5, 0.06 / Math.max(d, 0.1))); m.position.y += 0.05 + d * 0.03; m.scale.setScalar(Math.max(0.6, d * 0.85)); m.lookAt(eye);
  }
  /** In the headset the clock, hints and secrets are on a watch on the hand that does not turn you. */
  watch(html: string) {
    if (html === this.wristText) return; this.wristText = html; const { c, g, t } = this.wrist, lines = html.split('<br>').map(l => l.replace(/<[^>]+>/g, '')).filter(Boolean), clock = /\d:\d\d/.test(lines[0] ?? ''), late = /#ff/.test(html) && /ff6050|late/.test(html);
    g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#0a0e10'; g.beginPath(); g.roundRect(4, 4, 312, 192, 34); g.fill(); g.lineWidth = 6; g.strokeStyle = '#8d7440'; g.stroke(); g.textAlign = 'center'; const h = 172 / lines.length;
    lines.forEach((l, i) => { const big = clock && !i; g.fillStyle = big ? (late ? '#ff6050' : '#ffc060') : '#f2ead8'; g.font = `${big ? 54 : 34}px Georgia`; g.fillText(l, 160, 14 + h * (i + 0.5) + (big ? 18 : 11), 290); }); t.needsUpdate = true;
  }
  wear(h: Hand | null, eye?: THREE.Vector3) { const m = this.wrist.m; m.visible = !!h?.active && !!this.wristText; if (!h || !m.visible) return; m.quaternion.copy(h.quat).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.15)); m.position.set(0, 0.05, 0.1).applyQuaternion(h.quat).add(h.pos); if (eye) m.visible = new THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion).dot(eye.clone().sub(m.position).normalize()) > 0.35; }
  /** through: the player is being pulled through the machine, and that is what should be seen. */
  loading(text: string, story: string[] = [], step = '', through = false) { this.el.load.classList.toggle('through', through); this.el.load.classList.toggle('plain', !text && !through); this.el.load.innerHTML = `<h1>THE BLACK BOX</h1>${story.map(l => `<p class="story">${esc(l)}</p>`).join('')}<p>${step ? `${esc(step)}: ` : ''}${esc(text)}</p><i><b></b></i><p class="go"></p>`; this.el.load.hidden = false; if (this.inXR && (story.length || step)) { this.say([...story, step ? `${step}: ${text}` : text].join('  '), '', 60); this.over = true; this.capMesh.m.renderOrder = 999; } }
  /** The next room is ready, but the player may still be reading. */
  ready() { const p = this.el.load.querySelector('.go'); if (p) p.textContent = 'Click to go on'; }
  /** The caption is being shown in the dark, between two rooms. */
  private over = false;
  play(on: boolean) { document.body.classList.toggle('playing', on); }
  dev(html: string) { this.el.dev.innerHTML = html; }
  fade(a: number) { this.el.fade.style.opacity = String(a); }
  bag(names: (string | null)[]) { this.el.bag.innerHTML = names.map((n, i) => `<span class="${n ? 'full' : ''}"><b>${i + 1}</b>${n ? esc(n) : ''}</span>`).join(''); this.el.bag.hidden = names.every(n => !n); }
  /** Shows a line. queue = wait for the current one to finish. */
  say(text: string, who = '', dur = 0, queue = false) {
    const q = { text, who, dur: dur || Math.max(2.6, text.length * 0.068) };
    if (queue && this.cap.t > 0) { this.queue.push(q); return; }
    if (!queue) this.queue = [];
    this.show(q);
  }
  private show(q: { text: string; who: string; dur: number }) {
    this.cap = { t: q.dur, text: q.text, who: q.who };
    this.el.cap.innerHTML = `${q.who ? `<b>${esc(q.who)}</b> ` : ''}${esc(q.text)}`; this.el.cap.style.fontSize = `${1.12 * this.textSize}rem`; this.el.cap.classList.add('on');
    const { c, g, t } = this.capMesh; g.clearRect(0, 0, c.width, c.height); const size = 36 * this.textSize; g.font = `${size}px Georgia`; g.textAlign = 'center';
    const lines = wrap(g, (q.who ? q.who.toUpperCase() + '  ' : '') + q.text, 940).slice(0, this.inXR ? 7 : 4), h = lines.length * size * 1.28 + 30; g.fillStyle = 'rgba(6,8,10,0.78)'; g.beginPath(); g.roundRect(12, 0, 1000, h, 18); g.fill(); g.fillStyle = '#f2ead8'; lines.forEach((l, i) => g.fillText(l, 512, 20 + size + i * size * 1.28)); t.needsUpdate = true;
  }
  /** Somebody is talking, or about to. */
  /** Whose words are showing right now. */
  get speaker() { return this.cap.t > 0 ? this.cap.who : ''; }
  get speaking() { return this.cap.t > 0 || this.queue.length > 0; }
  clearCaptions() { this.queue = []; this.cap.t = 0; this.el.cap.classList.remove('on'); this.capMesh.m.visible = false; }

  open(m: Menu) { this.menu = m; this.hot = -1; this.dirty = true; this.el.menu.hidden = false; this.drawDom(); this.placed = false; }
  close() { this.menu = null; this.el.menu.hidden = true; this.panelMesh.m.visible = false; }
  refresh() { if (this.menu) { this.drawDom(); this.dirty = true; } }
  private drawDom() {
    const m = this.menu!, f = document.activeElement instanceof HTMLButtonElement ? Number(document.activeElement.dataset.i) : -1;
    this.el.menu.innerHTML = `<div class="card"><h1>${esc(m.title)}</h1>${m.sub ? `<h2>${esc(m.sub)}</h2>` : ''}${(m.lines ?? []).map(l => `<p>${esc(l)}</p>`).join('')}<div class="rows">${m.rows.map((r, i) => `<button data-i="${i}" class="${r.primary ? 'primary' : ''}">${esc(r.label)}${r.value ? `<em>${esc(r.value())}</em>` : ''}</button>`).join('')}</div></div>`;
    this.el.menu.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { this.onClick(); m.rows[Number(b.dataset.i)].act(); this.refresh(); }));
    if (f >= 0) (this.el.menu.querySelector(`[data-i="${f}"]`) as HTMLElement | null)?.focus();
  }
  /** Put the menu back in front of the player, after they have been moved. */
  replace() { this.placed = false; }
  private placed = false; private rowsAt: [number, number][] = [];
  private drawPanel() {
    const { c, g, t } = this.panelMesh, m = this.menu!; g.clearRect(0, 0, 1024, 1024); g.fillStyle = 'rgba(9,14,15,0.94)'; g.beginPath(); g.roundRect(0, 0, 1024, 1024, 28); g.fill(); g.strokeStyle = '#8d7440'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#d9b978'; g.textAlign = 'center'; g.font = '58px Georgia'; g.fillText(m.title, 512, 86); let y = 130; g.font = 'italic 32px Georgia'; if (m.sub) { g.fillText(m.sub, 512, y); y += 40; } g.fillStyle = '#e9e0cc'; g.font = '30px Georgia';
    for (const l of m.lines ?? []) for (const w of wrap(g, l, 900)) { g.fillText(w, 512, y + 10); y += 40; } y += 16; this.rowsAt = []; const h = Math.min(74, (1000 - y) / m.rows.length);
    m.rows.forEach((r, i) => { g.fillStyle = i === this.hot ? '#3a5a52' : r.primary ? '#24443d' : 'rgba(255,255,255,0.05)'; g.beginPath(); g.roundRect(60, y, 904, h - 8, 10); g.fill(); g.fillStyle = '#f2ead8'; g.font = `${Math.min(34, h * 0.5)}px Georgia`; g.textAlign = 'left'; g.fillText(r.label, 88, y + h * 0.58); if (r.value) { g.textAlign = 'right'; g.fillStyle = '#d9b978'; g.fillText(r.value(), 936, y + h * 0.58); } this.rowsAt.push([y / 1024, (y + h) / 1024]); y += h; }); void c; t.needsUpdate = true;
  }
  /** Lets a VR hand point at the menu. Returns true while the menu has its attention. */
  point(h: Hand): boolean {
    const p = this.panelMesh.m; if (!this.menu || !p.visible) return false; const hit = new THREE.Raycaster(h.origin, h.dir, 0, 5).intersectObject(p)[0];
    const row = hit?.uv ? this.rowsAt.findIndex(r => 1 - hit.uv!.y >= r[0] && 1 - hit.uv!.y < r[1]) : -1; if (row >= 0 && row !== this.hot) { this.hot = row; this.dirty = true; h.pulse(0.15, 10); }
    if (row >= 0 && h.pressed) { this.onClick(); h.pulse(0.5, 25); this.menu.rows[row].act(); this.refresh(); } return true;
  }
  update(dt: number, cam: THREE.Camera) {
    if (this.cap.t > 0) { this.cap.t -= dt; if (this.cap.t <= 0) { const n = this.queue.shift(); if (n) this.show(n); else this.el.cap.classList.remove('on'); } }
    if (!this.inXR) { this.capMesh.m.visible = this.panelMesh.m.visible = this.tag.m.visible = false; return; }
    const p = cam.getWorldPosition(new THREE.Vector3()), d = cam.getWorldDirection(new THREE.Vector3()), flat = d.clone().setY(0).normalize(), m = this.capMesh.m;
    m.visible = (this.captions || this.over) && this.cap.t > 0 && !this.menu; if (this.over) dt = 1 / 60; const to = p.clone().addScaledVector(flat, 1.25); to.y += this.over ? 0 : -0.36 + d.y * 0.7; m.position.lerp(to, m.position.distanceTo(to) > 2 ? 1 : Math.min(1, dt * 4)); m.lookAt(p);
    const q = this.panelMesh.m; q.visible = !!this.menu; if (this.menu) { if (!this.placed) { this.placed = true; q.position.copy(p).addScaledVector(flat, 1.15); q.position.y -= 0.08; q.lookAt(p.x, q.position.y, p.z); } if (this.dirty) { this.dirty = false; this.drawPanel(); } }
  }
}
function wrap(g: CanvasRenderingContext2D, text: string, w: number) { const out: string[] = []; let l = ''; for (const k of text.split(' ')) { if (l && g.measureText(l + ' ' + k).width > w) { out.push(l); l = k; } else l = l ? l + ' ' + k : k; } if (l) out.push(l); return out; }
