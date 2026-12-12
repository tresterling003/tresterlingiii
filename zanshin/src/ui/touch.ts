import { h } from './dom';
import type { Input, Action } from '../core/input';
import type { Game } from '../game/game';
import type { Settings } from '../types';
import { ELEMENTS } from '../data/jutsu';

interface Btn {
  el: HTMLElement;
  action: Action;
  cd?: HTMLElement;
  slot?: number;
}

/** On-screen controls for phones and tablets: floating stick, camera drag, action buttons. */
export class TouchControls {
  readonly root: HTMLElement;
  private input: Input;
  private g: Game;
  private stickBase: HTMLElement;
  private stickKnob: HTMLElement;
  private stickId = -1;
  private stickOrigin = { x: 0, y: 0 };
  private stickFull = 0;
  private lookIds = new Map<number, { x: number; y: number }>();
  private btns: Btn[] = [];
  private interactBtn: HTMLElement;
  private visible = false;
  private enabled: boolean;

  constructor(parent: HTMLElement, input: Input, g: Game) {
    this.input = input;
    this.g = g;
    this.enabled = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.root = h('div', 'touch');
    const zone = h('div', 't-zone');
    this.stickBase = h('div', 't-stick');
    this.stickKnob = h('div', 't-knob');
    this.stickBase.append(this.stickKnob);
    zone.append(this.stickBase);

    const cluster = h('div', 't-cluster');
    const mk = (action: Action, label: string, cls: string, slot?: number) => {
      const cd = slot !== undefined ? h('div', 't-cd') : undefined;
      const el = h('div', `t-btn ${cls}`, h('span', 't-lbl', label), cd ?? '');
      const b: Btn = { el, action, cd, slot };
      this.bindButton(b);
      this.btns.push(b);
      cluster.append(el);
      return el;
    };
    mk('light', '⚔', 'b-light');
    mk('heavy', '💥', 'b-heavy');
    mk('jump', '⤒', 'b-jump');
    mk('dodge', '💨', 'b-dodge');
    mk('block', '🛡', 'b-block');
    mk('throw', '✴', 'b-throw');
    mk('lock', '◎', 'b-lock');
    mk('heal', '🍙', 'b-heal');
    mk('j1', '1', 'b-j b-j1', 0);
    mk('j2', '2', 'b-j b-j2', 1);
    mk('j3', '3', 'b-j b-j3', 2);
    mk('j4', '4', 'b-j b-j4', 3);
    mk('ult', '奥', 'b-ult', 4);
    this.interactBtn = h('div', 't-btn b-interact', h('span', 't-lbl', '✋'));
    this.interactBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.g.doInteract();
    });
    cluster.append(this.interactBtn);
    this.root.append(zone, cluster);
    parent.append(this.root);

    // movement stick (left side) and camera drag (everywhere else)
    zone.addEventListener('pointerdown', (e) => this.onDown(e));
    zone.addEventListener('pointermove', (e) => this.onMove(e));
    zone.addEventListener('pointerup', (e) => this.onUp(e));
    zone.addEventListener('pointercancel', (e) => this.onUp(e));
    // Also allow camera dragging directly on the 3D canvas on touch devices
    const canvas = g.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || !this.visible) return;
      this.lookIds.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener('pointermove', (e) => {
      const l = this.lookIds.get(e.pointerId);
      if (!l) return;
      this.input.addTouchLook(e.clientX - l.x, e.clientY - l.y);
      l.x = e.clientX;
      l.y = e.clientY;
    });
    const end = (e: PointerEvent) => this.lookIds.delete(e.pointerId);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    this.setVisible(false);
    addEventListener('resize', () => this.layout());
  }

  private bindButton(b: Btn) {
    const el = b.el;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      el.classList.add('down');
      this.input.setTouch(b.action, true);
      if (navigator.vibrate && this.g.settings.rumble) try { navigator.vibrate(8); } catch { /* */ }
    });
    const up = (e: PointerEvent) => {
      e.preventDefault();
      el.classList.remove('down');
      this.input.setTouch(b.action, false);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', () => {
      el.classList.remove('down');
      this.input.setTouch(b.action, false);
    });
  }

  private onDown(e: PointerEvent) {
    e.preventDefault();
    const zoneEl = e.currentTarget as HTMLElement;
    zoneEl.setPointerCapture(e.pointerId);
    const leftSide = e.clientX < innerWidth * 0.45;
    if (leftSide && this.stickId < 0) {
      this.stickId = e.pointerId;
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      this.stickBase.style.left = `${e.clientX}px`;
      this.stickBase.style.top = `${e.clientY}px`;
      this.stickBase.classList.add('on');
      this.stickKnob.style.transform = 'translate(-50%, -50%)';
    } else {
      this.lookIds.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
  }

  private onMove(e: PointerEvent) {
    if (e.pointerId === this.stickId) {
      const R = 58 * Math.min(1.2, this.g.settings.touchScale);
      let dx = e.clientX - this.stickOrigin.x, dy = e.clientY - this.stickOrigin.y;
      const d = Math.hypot(dx, dy);
      if (d > R * 1.6) {
        // drag the base along so the stick never "runs out"
        const k = (d - R * 1.6) / d;
        this.stickOrigin.x += dx * k;
        this.stickOrigin.y += dy * k;
        this.stickBase.style.left = `${this.stickOrigin.x}px`;
        this.stickBase.style.top = `${this.stickOrigin.y}px`;
        dx = e.clientX - this.stickOrigin.x;
        dy = e.clientY - this.stickOrigin.y;
      }
      const m = Math.min(1, Math.hypot(dx, dy) / R);
      const a = Math.atan2(dy, dx);
      const kx = Math.cos(a) * m, ky = Math.sin(a) * m;
      this.stickKnob.style.transform = `translate(calc(-50% + ${kx * R}px), calc(-50% + ${ky * R}px))`;
      const dz = m < 0.12 ? 0 : (m - 0.12) / 0.88;
      this.input.setTouchMove(Math.cos(a) * dz, -Math.sin(a) * dz);
      return;
    }
    const l = this.lookIds.get(e.pointerId);
    if (l) {
      this.input.addTouchLook(e.clientX - l.x, e.clientY - l.y);
      l.x = e.clientX;
      l.y = e.clientY;
    }
  }

  private onUp(e: PointerEvent) {
    if (e.pointerId === this.stickId) {
      this.stickId = -1;
      this.stickBase.classList.remove('on');
      this.input.setTouchMove(0, 0);
      this.input.autoSprint = false;
      this.stickFull = 0;
    }
    this.lookIds.delete(e.pointerId);
  }

  private scale = 1;

  applySettings(s: Settings) {
    this.scale = s.touchScale;
    this.root.style.setProperty('--to', String(s.touchOpacity));
    this.layout();
  }

  /** Fit the button cluster to the screen so it never covers the minimap on short phones. */
  layout() {
    const portrait = innerHeight > innerWidth;
    const avail = portrait ? Math.min(innerWidth * 0.78, innerHeight * 0.42) : innerHeight - 112;
    const fit = Math.max(0.58, Math.min(1.15, avail / 300));
    this.root.style.setProperty('--ts', (this.scale * fit).toFixed(3));
  }

  setVisible(v: boolean) {
    this.visible = v;
    const show = v && (this.enabled || this.input.device === 'touch');
    this.root.style.display = show ? '' : 'none';
    if (!v) {
      for (const b of this.btns) {
        b.el.classList.remove('down');
        this.input.setTouch(b.action, false);
      }
      this.input.setTouchMove(0, 0);
      this.stickId = -1;
      this.stickBase.classList.remove('on');
      this.lookIds.clear();
      this.input.autoSprint = false;
    }
  }

  update() {
    if (!this.visible) return;
    const show = this.enabled || this.input.device === 'touch';
    if ((this.root.style.display === 'none') === show) this.root.style.display = show ? '' : 'none';
    if (!show) return;
    const g = this.g;
    const p = g.player;
    if (!p) return;
    // full tilt for a moment = sprint
    const m = Math.hypot(this.input.move.x, this.input.move.y);
    if (this.stickId >= 0 && m > 0.95) this.stickFull += 1 / 60;
    else this.stickFull = 0;
    this.input.autoSprint = this.stickFull > 0.6;
    const el = ELEMENTS[g.save.char.element];
    this.root.style.setProperty('--el', el.css);
    for (const b of this.btns) {
      if (b.slot === undefined) continue;
      const j = p.jutsu[b.slot];
      if (!j) continue;
      const why = p.canCast(g.ctx, b.slot);
      b.el.classList.toggle('locked', why === 'locked');
      b.el.classList.toggle('noki', why === 'ki');
      if (b.slot < 4) {
        const f = j.cd > 0 ? p.cds[b.slot] / j.cd : 0;
        b.cd!.style.setProperty('--p', String(f));
        (b.el.firstChild as HTMLElement).textContent = p.cds[b.slot] > 0.05 ? p.cds[b.slot].toFixed(p.cds[b.slot] < 1 ? 1 : 0) : why === 'locked' ? '🔒' : j.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
      } else {
        b.cd!.style.setProperty('--p', String(1 - (g.save.ultUnlocked ? p.ult : 0) / 100));
        b.el.classList.toggle('ready', why === '');
      }
    }
    this.interactBtn.classList.toggle('on', !!g.interact && g.interact.kind !== 'shard');
    this.root.classList.toggle('locked-on', !!p.lock);
  }
}
