// Loading screen, pause menu and settings panel.
import type { Settings, Quality } from '../save/settings';
import { versionLabel } from './update';

export class LoadingScreen {
  readonly el: HTMLDivElement;
  private bar: HTMLElement;
  private text: HTMLElement;
  constructor(parent: HTMLElement) {
    const el = document.createElement('div');
    el.className = 'loading hidden';
    el.innerHTML = `<div class="logo">Block<span>Life</span></div><div class="load-bar"><i></i></div><div class="load-text">Loading…</div>`;
    parent.appendChild(el);
    this.el = el;
    this.bar = el.querySelector('.load-bar i')!;
    this.text = el.querySelector('.load-text')!;
  }
  show(text: string): void {
    this.el.classList.remove('hidden');
    this.set(0, text);
  }
  set(frac: number, text?: string): void {
    this.bar.style.width = `${Math.round(Math.min(1, frac) * 100)}%`;
    if (text) this.text.textContent = text;
  }
  hide(): void {
    this.el.classList.add('hidden');
  }
}

export function settingsHtml(s: Settings, inGame: boolean): string {
  const q = (v: Quality, label: string) => `<button data-q="${v}" class="${s.quality === v ? 'on' : ''}">${label}</button>`;
  return `
    <div class="col">
      <div class="field">Graphics
        <div class="seg">${q('low', 'Low')}${q('med', 'Medium')}${q('high', 'High')}</div>
      </div>
      <label class="field">Look sensitivity
        <input type="range" min="0.2" max="3" step="0.05" value="${s.sensitivity}" data-s="sensitivity">
      </label>
      <label class="field">Sound volume
        <input type="range" min="0" max="1" step="0.05" value="${s.volume}" data-s="volume">
      </label>
      <label class="switch">Sun shadows <input type="checkbox" data-s="shadows" ${s.shadows ? 'checked' : ''}></label>
      <label class="switch">Smooth ground (off: classic blocks) <input type="checkbox" data-s="smoothTerrain" ${s.smoothTerrain ? 'checked' : ''}></label>
      <label class="switch">Auto resolution <input type="checkbox" data-s="autoRes" ${s.autoRes ? 'checked' : ''}></label>
      <label class="switch">Show FPS counter <input type="checkbox" data-s="showFps" ${s.showFps ? 'checked' : ''}></label>
      <label class="switch">Invert look up/down <input type="checkbox" data-s="invertY" ${s.invertY ? 'checked' : ''}></label>
      ${inGame ? '' : ''}
      <div class="version-line">BlockLife version ${versionLabel()}</div>
    </div>`;
}

/** Wire up a settings panel rendered by settingsHtml. */
export function bindSettings(root: HTMLElement, s: Settings, onChange: (key: keyof Settings) => void): void {
  root.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) =>
    b.addEventListener('click', () => {
      s.quality = b.dataset.q as Quality;
      root.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b));
      onChange('quality');
    }),
  );
  root.querySelectorAll<HTMLInputElement>('[data-s]').forEach((inp) => {
    const k = inp.dataset.s as keyof Settings;
    inp.addEventListener(inp.type === 'range' ? 'input' : 'change', () => {
      if (inp.type === 'checkbox') (s as unknown as Record<string, unknown>)[k] = inp.checked;
      else (s as unknown as Record<string, unknown>)[k] = Number(inp.value);
      onChange(k);
    });
  });
}

export class PauseMenu {
  readonly el: HTMLDivElement;
  onResume: () => void = () => {};
  onQuit: () => void = () => {};
  onSettingsChange: (k: keyof Settings) => void = () => {};
  extraButtons: { label: string; cls?: string; fn: () => void }[] = [];
  /** World switches shown above the settings (e.g. Creative mode). */
  toggles: { label: string; value: () => boolean; set: (v: boolean) => void }[] = [];

  constructor(parent: HTMLElement) {
    const el = document.createElement('div');
    el.className = 'overlay hidden pause';
    parent.appendChild(el);
    this.el = el;
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  show(s: Settings, title: string, subtitle: string): void {
    this.el.innerHTML = `
      <div class="card">
        <h2>Paused</h2>
        <p>${escapeHtml(title)} · ${escapeHtml(subtitle)}</p>
        <div class="col">
          <button class="btn go" data-a="resume">Resume</button>
          <div class="row extra"></div>
          <div class="toggles"></div>
          <details class="settings-details">
            <summary class="btn small" style="width:100%">Settings</summary>
            <div style="margin-top:12px" class="settings-body">${settingsHtml(s, true)}</div>
          </details>
          <button class="btn" data-a="quit">Save &amp; quit to menu</button>
        </div>
      </div>`;
    this.el.classList.remove('hidden');
    this.el.querySelector('[data-a="resume"]')!.addEventListener('click', () => this.onResume());
    this.el.querySelector('[data-a="quit"]')!.addEventListener('click', () => this.onQuit());
    const extra = this.el.querySelector('.extra') as HTMLElement;
    for (const b of this.extraButtons) {
      const btn = document.createElement('button');
      btn.className = `btn small ${b.cls ?? ''}`;
      btn.textContent = b.label;
      btn.style.flex = '1';
      btn.addEventListener('click', b.fn);
      extra.appendChild(btn);
    }
    if (!this.extraButtons.length) extra.remove();
    const tg = this.el.querySelector('.toggles') as HTMLElement;
    for (const t of this.toggles) {
      const lab = document.createElement('label');
      lab.className = 'switch';
      lab.textContent = t.label + ' ';
      const inp = document.createElement('input');
      inp.type = 'checkbox';
      inp.checked = t.value();
      inp.addEventListener('change', () => t.set(inp.checked));
      lab.appendChild(inp);
      tg.appendChild(lab);
    }
    if (!this.toggles.length) tg.remove();
    bindSettings(this.el.querySelector('.settings-body')!, s, (k) => this.onSettingsChange(k));
  }

  hide(): void {
    this.el.classList.add('hidden');
  }

  get visible(): boolean {
    return !this.el.classList.contains('hidden');
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
