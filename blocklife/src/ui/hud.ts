// In-game HUD. Every setter only touches the DOM when its value actually changes.
import { ICONS } from './icons';

export interface HotbarItem {
  icon: string;
  name: string;
  locked?: boolean;
}

export class Hud {
  readonly root: HTMLDivElement;
  private moneyEl: HTMLElement;
  private clockEl: HTMLElement;
  private clockIcon: HTMLElement;
  private powerEl: HTMLElement;
  private powerPill: HTMLElement;
  private fpsEl: HTMLElement;
  private hotbarEl: HTMLElement;
  private slotName: HTMLElement;
  private promptEl: HTMLElement;
  private priceEl: HTMLElement;
  private progressEl: HTMLElement;
  private progressBar: HTMLElement;
  private progressText: HTMLElement;
  private toastsEl: HTMLElement;
  private needsEl: HTMLElement;
  private needBars: HTMLElement[] = [];
  private needRows: HTMLElement[] = [];
  private last: Record<string, string> = {};
  private slotNameTimer = 0;
  private matChip: HTMLButtonElement;
  onSlot: (i: number) => void = () => {};
  onMatChip: () => void = () => {};
  onButton: (name: string) => void = () => {};

  constructor(parent: HTMLElement) {
    const r = document.createElement('div');
    r.className = 'hud';
    r.innerHTML = `
      <div class="top">
        <div class="pills">
          <div class="pill money">${ICONS.money}<b data-k="money">$0</b></div>
          <div class="pill clock"><span data-k="clockIcon">${ICONS.sun}</span><span data-k="clock">8:00 AM</span></div>
          <div class="pill power" data-k="powerPill">${ICONS.power}<span data-k="power"></span></div>
        </div>
        <div class="spacer"></div>
        <div class="top-right">
          <button class="btn icon-btn small" data-b="undo" aria-label="Undo" title="Undo (Ctrl+Z)">${ICONS.undo}</button>
          <button class="btn icon-btn small" data-b="redo" aria-label="Redo" title="Redo (Ctrl+Y)">${ICONS.redo}</button>
          <button class="btn icon-btn small" data-b="upgrades" aria-label="Upgrades" title="Upgrades (U)">${ICONS.up}</button>
          <button class="btn icon-btn small" data-b="catalog" aria-label="Build catalog" title="Build catalog (B)">${ICONS.grid}</button>
          <button class="btn icon-btn small" data-b="pause" aria-label="Pause" title="Pause (Esc)">${ICONS.pause}</button>
        </div>
      </div>
      <div class="needs" data-k="needs">
        ${['energy', 'hunger', 'fun', 'hygiene']
          .map((n) => `<div class="need" data-need="${n}">${ICONS[n as 'energy']}<div class="bar"><i></i></div></div>`)
          .join('')}
      </div>
      <div class="fps" data-k="fps"></div>
      <div class="crosshair"></div>
      <div class="price" data-k="price"></div>
      <div class="prompt" data-k="prompt"></div>
      <div class="progress" data-k="progress"><span data-k="progressText"></span><div class="bar"><i data-k="progressBar"></i></div></div>
      <div class="toasts" data-k="toasts"></div>
      <div class="slot-name" data-k="slotName"></div>
      <button class="mat-chip" data-k="matChip" aria-label="Kit material"><img alt=""><span></span>${ICONS.down}</button>
      <div class="hotbar" data-k="hotbar"></div>`;
    parent.appendChild(r);
    this.root = r;
    const q = (k: string) => r.querySelector(`[data-k="${k}"]`) as HTMLElement;
    this.moneyEl = q('money');
    this.clockEl = q('clock');
    this.clockIcon = q('clockIcon');
    this.powerEl = q('power');
    this.powerPill = q('powerPill');
    this.fpsEl = q('fps');
    this.hotbarEl = q('hotbar');
    this.slotName = q('slotName');
    this.promptEl = q('prompt');
    this.priceEl = q('price');
    this.progressEl = q('progress');
    this.progressBar = q('progressBar');
    this.progressText = q('progressText');
    this.toastsEl = q('toasts');
    this.needsEl = q('needs');
    this.matChip = q('matChip') as HTMLButtonElement;
    this.matChip.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.matChip.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onMatChip();
    });
    const colors = ['#9b8cff', '#ff9f5a', '#ffc83d', '#3fa7ff'];
    r.querySelectorAll<HTMLElement>('.need').forEach((el, i) => {
      this.needRows.push(el);
      const bar = el.querySelector('i') as HTMLElement;
      bar.style.background = colors[i];
      this.needBars.push(bar);
    });
    r.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onButton(b.dataset.b!);
      });
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
    });
  }

  private set(key: string, el: HTMLElement, v: string, html = false): void {
    if (this.last[key] === v) return;
    this.last[key] = v;
    if (html) el.innerHTML = v;
    else el.textContent = v;
  }

  setMoney(v: number, creative: boolean): void {
    this.set('money', this.moneyEl, creative ? 'Creative' : `$${Math.floor(v).toLocaleString()}`);
  }

  setClock(hours: number, day: number): void {
    const h = Math.floor(hours);
    const m = Math.floor((hours - h) * 60);
    const mm = Math.floor(m / 10) * 10;
    const h12 = ((h + 11) % 12) + 1;
    const ap = h < 12 ? 'AM' : 'PM';
    this.set('clock', this.clockEl, `${h12}:${String(mm).padStart(2, '0')} ${ap} · Day ${day}`);
    const night = hours < 6 || hours >= 19;
    this.set('clockIcon', this.clockIcon, night ? ICONS.moon : ICONS.sun, true);
  }

  setPower(made: number, used: number, perMin: number, show: boolean): void {
    const disp = show ? '' : 'none';
    if (this.powerPill.style.display !== disp) this.powerPill.style.display = disp;
    if (!show) return;
    const txt = `${made.toFixed(0)}/${used.toFixed(0)} ⚡`;
    this.set('power', this.powerEl, `<span>${txt}</span><span class="sub">+$${perMin.toFixed(0)}/min</span>`, true);
    this.powerPill.style.color = made + 0.001 < used ? '#d94c4c' : '';
  }

  setNeeds(v: number[], show: boolean): void {
    this.needsEl.style.display = show ? '' : 'none';
    if (!show) return;
    for (let i = 0; i < 4; i++) {
      const w = `${Math.max(0, Math.min(100, v[i])).toFixed(0)}%`;
      if (this.last['need' + i] !== w) {
        this.last['need' + i] = w;
        this.needBars[i].style.width = w;
        this.needRows[i].classList.toggle('low', v[i] < 20);
      }
    }
  }

  setFps(text: string | null): void {
    this.fpsEl.classList.toggle('on', text !== null);
    if (text !== null) this.set('fps', this.fpsEl, text);
  }

  setHotbar(items: HotbarItem[], sel: number): void {
    const sig = items.map((i) => i.icon.length + i.name + (i.locked ? 'L' : '')).join('|') + ':' + sel;
    if (this.last.hotbar === sig) return;
    const prevSel = this.last.hotbarSel;
    this.last.hotbar = sig;
    this.last.hotbarSel = String(sel);
    this.hotbarEl.innerHTML = items
      .map(
        (it, i) =>
          `<button class="slot${i === sel ? ' sel' : ''}" data-i="${i}" aria-label="${it.name}"><span class="n">${i + 1}</span>${
            it.icon ? `<img src="${it.icon}" alt="">` : ''
          }${it.locked ? `<span class="lock">${ICONS.lock}</span>` : ''}</button>`,
      )
      .join('');
    this.hotbarEl.querySelectorAll<HTMLButtonElement>('.slot').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.onSlot(Number(b.dataset.i));
      });
    });
    if (prevSel !== String(sel) && items[sel]) this.flashSlotName(items[sel].name);
  }

  flashSlotName(name: string): void {
    this.slotName.textContent = name;
    this.slotName.classList.add('on');
    clearTimeout(this.slotNameTimer);
    this.slotNameTimer = window.setTimeout(() => this.slotName.classList.remove('on'), 1400);
  }

  /** Material chip above the hotbar (shown while a kit that takes a material is selected). */
  setMatChip(icon: string | null, name = ''): void {
    const v = icon ? icon.length + name : '';
    if (this.last.matChip === v) return;
    this.last.matChip = v;
    this.matChip.classList.toggle('on', icon !== null);
    if (icon) {
      (this.matChip.querySelector('img') as HTMLImageElement).src = icon;
      (this.matChip.querySelector('span') as HTMLElement).textContent = name;
    }
  }

  setPrompt(html: string | null): void {
    this.promptEl.classList.toggle('on', html !== null);
    if (html !== null) this.set('prompt', this.promptEl, html, true);
  }

  setPrice(text: string | null, ok = true): void {
    this.priceEl.classList.toggle('on', text !== null);
    this.priceEl.classList.toggle('bad', !ok);
    if (text !== null) this.set('price', this.priceEl, text);
  }

  setProgress(label: string | null, frac = 0): void {
    this.progressEl.classList.toggle('on', label !== null);
    if (label !== null) {
      this.set('progressText', this.progressText, label);
      this.progressBar.style.width = `${Math.round(frac * 100)}%`;
    }
  }

  toast(msg: string, kind: '' | 'good' | 'bad' = '', ms = 2200): void {
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.textContent = msg;
    this.toastsEl.appendChild(t);
    while (this.toastsEl.children.length > 3) this.toastsEl.firstElementChild!.remove();
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 320);
    }, ms);
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
  }
}
