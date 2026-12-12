import { h } from './dom';

/** Full-screen 2D effects drawn over the 3D view: flashes, cut-ins, vignettes, banners. */
export class ScreenFX {
  readonly root: HTMLElement;
  private flashEl: HTMLElement;
  private dark: HTMLElement;
  private vignette: HTMLElement;
  private speed: HTMLElement;
  private slow: HTMLElement;
  private hurtEl: HTMLElement;
  private letter: HTMLElement;
  private bannerEl: HTMLElement;
  private cut: HTMLElement | null = null;
  private flashT = 0;
  private flashDur = 1;
  private darkT = 0;
  private hurtT = 0;
  private bannerT = 0;

  constructor(parent: HTMLElement) {
    this.root = h('div', 'sfx');
    this.flashEl = h('div', 'sfx-flash');
    this.dark = h('div', 'sfx-dark');
    this.vignette = h('div', 'sfx-vignette');
    this.speed = h('div', 'sfx-speed');
    this.slow = h('div', 'sfx-slow');
    this.hurtEl = h('div', 'sfx-hurt');
    this.letter = h('div', 'sfx-letter', h('i'), h('b'));
    this.bannerEl = h('div', 'sfx-banner');
    this.root.append(this.dark, this.speed, this.slow, this.vignette, this.hurtEl, this.flashEl, this.letter, this.bannerEl);
    parent.append(this.root);
  }

  flash(color: string, dur = 0.15) {
    this.flashEl.style.background = color;
    this.flashT = this.flashDur = dur;
  }

  darken(dur: number) {
    this.darkT = dur;
  }

  hurt(amount: number) {
    this.hurtT = Math.min(0.6, 0.25 + amount);
  }

  letterbox(on: boolean) {
    this.letter.classList.toggle('on', on);
  }

  /** Anime-style ultimate cut-in. */
  cutIn(name: string, move: string, css: string, glyph: string) {
    this.cut?.remove();
    const el = h('div', { class: 'cutin', style: { '--c': css } as unknown as Record<string, string> },
      h('div', 'cutin-band',
        h('div', 'cutin-glyph', glyph),
        h('div', 'cutin-text', h('div', 'cutin-name', name), h('div', 'cutin-move', move)),
      ),
      h('div', 'cutin-lines'),
    );
    el.style.setProperty('--c', css);
    this.root.append(el);
    this.cut = el;
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 400);
    }, 1100);
  }

  /** Big centred banner (zone name, level up, quest complete). */
  banner(title: string, sub = '', kind: 'zone' | 'level' | 'quest' | 'boss' | 'death' = 'zone', dur = 3.2) {
    this.bannerEl.className = `sfx-banner on ${kind}`;
    this.bannerEl.innerHTML = '';
    this.bannerEl.append(h('div', 'b-title', title), sub ? h('div', 'b-sub', sub) : '');
    this.bannerT = dur;
  }

  update(dt: number, s: { hpFrac: number; speed: number; slowmo: boolean; dead: boolean }) {
    if (this.flashT > 0) {
      this.flashT -= dt;
      this.flashEl.style.opacity = String(Math.max(0, this.flashT / this.flashDur) * 0.8);
    } else this.flashEl.style.opacity = '0';
    if (this.darkT > 0) this.darkT -= dt;
    this.dark.style.opacity = this.darkT > 0 ? String(Math.min(1, this.darkT * 2) * 0.55) : '0';
    if (this.hurtT > 0) this.hurtT -= dt;
    this.hurtEl.style.opacity = String(Math.max(0, this.hurtT));
    const low = s.dead ? 0.9 : s.hpFrac < 0.3 ? (0.35 + Math.sin(performance.now() / 180) * 0.15) * (1 - s.hpFrac / 0.3) + 0.2 : 0;
    this.vignette.style.opacity = String(low);
    this.speed.style.opacity = String(Math.max(0, Math.min(0.55, (s.speed - 13) / 10)));
    this.slow.classList.toggle('on', s.slowmo);
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.bannerEl.classList.remove('on');
    }
  }
}
