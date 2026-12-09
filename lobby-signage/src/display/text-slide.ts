/*
 * Text slide templates: Headline, Centered, Split, Game Day, Big Number, Countdown, Quote, Poster,
 * Big Type, Spotlight, Final Score, Clean, Scrolling Text and Records Board.
 * Each is plain HTML and CSS (see the "text slide templates" part of display.css), drawn at the
 * size of the picture area. Text is always set as text, never as HTML.
 */
import { countdownDays, readDesign, templateInfo, type Design } from '../shared/design';
import { headingFont } from '../shared/fonts';
import { creditLines } from '../shared/layers';
import { iconMarkup } from '../shared/icons';
import { formatDateLong } from '../shared/time';
import type { PayloadItem, Settings, SlideTemplate } from '../shared/types';
import { alpha, brandColors, contrast, LIGHT_BG, mix, textOn } from './brand';
import { fitText, h } from './dom';

export interface SlideColors {
  /** The main background color (for contrast checks). */
  base: string;
  /** CSS background (a color or a gradient). */
  background: string;
  text: string;
  hi: string;
  hiText: string;
  onHi: string;
  stripe2: string;
}

/** The colors a slide uses: from its background choice, the team colors and any colors picked for it. */
export function slideColors(d: Design, settings: Partial<Settings>): SlideColors {
  const c = brandColors(settings);
  let base: string;
  let background: string;
  let text = '#ffffff';
  let hi = c.accent;
  switch (d.background) {
    case 'solid':
      base = d.bgColor || c.secondary;
      background = base;
      text = textOn(base);
      break;
    case 'accent':
      base = c.accent;
      background = `linear-gradient(135deg, ${mix(base, '#ffffff', 0.1)} 0%, ${base} 50%, ${mix(base, '#000000', 0.12)} 100%)`;
      text = textOn(base);
      hi = contrast(c.primary, base) >= 3 ? c.primary : text;
      break;
    case 'light':
      base = LIGHT_BG;
      background = `linear-gradient(160deg, #ffffff 0%, ${LIGHT_BG} 55%, ${mix(LIGHT_BG, c.primary, 0.1)} 100%)`;
      text = c.primaryDark;
      break;
    case 'dark':
      base = '#0b0c10';
      background = 'linear-gradient(160deg, #1a1c22 0%, #0b0c10 60%, #040405 100%)';
      break;
    default: // team colors, and behind a photo
      base = c.primary;
      background = `linear-gradient(135deg, ${c.primary} 0%, ${c.primaryDark} 55%, ${c.secondary} 130%)`;
  }
  if (d.textColor) text = d.textColor;
  if (d.accentColor) hi = d.accentColor;
  const behind = d.background === 'photo' ? '#141414' : base;
  let hiText = contrast(hi, behind) >= 2.2 ? hi : text;
  if (d.background === 'light' && !d.accentColor && hiText === text) hiText = c.hiOnLight;
  const stripe2 = d.background === 'team' || d.background === 'photo' ? c.secondary : mix(base, text, 0.2);
  return { base, background, text, hi, hiText, onHi: textOn(hi), stripe2 };
}

export interface TextSlideOptions {
  settings: Settings;
  today: string;
  logoSrc: string | null;
  /** A ready-to-show background picture (already loaded), if the slide has one. */
  photo: HTMLImageElement | null;
  areaWidth: number;
  areaHeight: number;
}

export interface BuiltTextSlide {
  el: HTMLElement;
  /** Shrinks text to fit; call once the slide is in the page. */
  fit(): void;
  /** Heading font in use, so it can be loaded before fitting. */
  headFamily: string;
  /** Starts the slide's own motion (scrolling text, long lists); leadMs: the transition in. */
  start(leadMs: number): void;
  dispose(): void;
}

/** Scrolling speeds in pixels per second at full size. */
const ROLL_SPEED = { slow: 42, normal: 68, fast: 105 };
const CRAWL_SPEED = { slow: 120, normal: 190, fast: 300 };
const LIST_SPEED = { slow: 28, normal: 44, fast: 70 };

function icon(id: string, className: string, strokeWidth = 2): HTMLElement | null {
  const markup = iconMarkup(id, strokeWidth);
  if (!markup) return null;
  const span = h('span', { class: className });
  span.innerHTML = markup;
  return span;
}

function kicker(text: string): HTMLElement | null {
  return text ? h('div', { class: 'ts-kicker condensed' }, h('span', { text })) : null;
}

function logoImg(src: string | null, className: string): HTMLElement | null {
  return src ? h('img', { class: className, src, alt: '' }) : null;
}

export function buildTextSlide(item: PayloadItem, opts: TextSlideOptions): BuiltTextSlide {
  const template: SlideTemplate = templateInfo(item.template).id;
  const d = readDesign(item.design, template);
  const s = opts.settings;
  const colors = slideColors(d, s);
  const k = Math.max(0.7, Math.min(1.25, Math.min(opts.areaWidth / 1392, opts.areaHeight / 1080)));
  const px = (n: number) => Math.round(n * k);
  const info = templateInfo(template);
  const photo = d.background === 'photo' && !info.sidePhoto ? opts.photo : null;

  const el = h('div', {
    class: `slide ts ts-${template} bg-${d.background}${photo ? ' has-photo' : ''} align-${d.align}`,
  });
  const vars: Record<string, string> = {
    '--k': String(k),
    '--ts-text': colors.text,
    '--ts-body': alpha(colors.text, 0.86),
    '--ts-faint': alpha(colors.text, 0.08),
    '--ts-line': alpha(colors.text, 0.16),
    '--ts-muted': alpha(colors.text, 0.62),
    '--ts-hi': colors.hi,
    '--ts-hi-text': colors.hiText,
    '--ts-on-hi': colors.onHi,
    '--ts-stripe2': colors.stripe2,
  };
  const headFamily = d.font ? headingFont(d.font).family : headingFont(s.font_heading).family;
  if (d.font) vars['--font-head'] = headFamily;
  if (d.caps !== null) vars['--head-case'] = d.caps ? 'uppercase' : 'none';
  for (const [name, value] of Object.entries(vars)) el.style.setProperty(name, value);

  // Background, photo, pattern
  const bg = h('div', { class: 'ts-bg' });
  bg.style.background = colors.background;
  // Clean: flat, quiet backgrounds instead of gradients.
  if (template === 'minimal' && d.background === 'light') bg.style.background = '#f5f5f7';
  if (template === 'minimal' && d.background === 'dark') bg.style.background = '#000000';
  el.appendChild(bg);
  if (photo) {
    photo.className = 'ts-photo';
    el.appendChild(photo);
    const shade = h('div', { class: 'ts-shade' });
    shade.style.background = `rgba(0, 0, 0, ${d.dim / 100})`;
    el.appendChild(shade);
    if (template === 'poster') el.appendChild(h('div', { class: 'ts-scrim' }));
  }
  if (d.pattern === 'stripes') {
    el.appendChild(h('div', { class: 'ts-stripes' }));
    if (d.align === 'center') el.appendChild(h('div', { class: 'ts-stripes left' }));
  } else if (d.pattern === 'lines') {
    const lines = h('div', { class: 'ts-lines' });
    const line = alpha(colors.text, 0.055);
    lines.style.backgroundImage = `repeating-linear-gradient(135deg, ${line} 0, ${line} 2px, transparent 2px, transparent 24px)`;
    el.appendChild(lines);
  } else if (d.pattern === 'dots') {
    const dots = h('div', { class: 'ts-dots' });
    dots.style.backgroundImage = `radial-gradient(${alpha(colors.text, 0.16)} 22%, transparent 26%)`;
    el.appendChild(dots);
  }

  const title = item.title ? h('h1', { class: 'ts-title condensed', text: item.title }) : null;
  const body = item.body ? h('p', { class: 'ts-body', text: item.body }) : null;
  const ownLogo = ['center', 'split', 'game', 'bigtype', 'spotlight', 'score', 'minimal'];
  const corner = d.logo && ownLogo.indexOf(template) < 0 ? logoImg(opts.logoSrc, 'ts-logo-corner') : null;
  const fits: (() => void)[] = [];
  const starts: ((leadMs: number) => void)[] = [];
  const animations: Animation[] = [];
  const canAnimate = typeof el.animate === 'function';
  const fitTitle = (el: HTMLElement | null, max: number, min: number) => {
    if (el) fits.push(() => fitText(el, px(max), px(min), 4));
  };
  const fitBody = (el: HTMLElement | null) => {
    if (el) fits.push(() => fitText(el, px(48), px(28), 2));
  };

  switch (template) {
    case 'center': {
      const top = d.logo && opts.logoSrc ? logoImg(opts.logoSrc, 'ts-logo-top') : d.icon ? icon(d.icon, 'ts-icon big') : null;
      const label = d.kicker ? h('div', { class: 'ts-kicker-lined condensed', text: d.kicker }) : null;
      el.append(h('div', { class: 'ts-bars' }), h('div', { class: 'ts-content' }, top, label, title, body));
      fitTitle(title, 128, 52);
      fitBody(body);
      break;
    }
    case 'split': {
      const side = h('div', { class: 'ts-side' });
      const art = d.logo && opts.logoSrc ? logoImg(opts.logoSrc, 'ts-side-logo') : icon(d.icon || 'megaphone', 'ts-side-icon', 1.6);
      if (art) side.appendChild(art);
      el.append(side, h('div', { class: 'ts-content' }, kicker(d.kicker), title, body));
      fitTitle(title, 116, 48);
      fitBody(body);
      break;
    }
    case 'game': {
      const home = h('div', { class: 'ts-team-name condensed', text: d.home || s.facility_name || 'Home' });
      const away = h('div', { class: 'ts-team-name condensed', text: d.away || 'Opponent' });
      const homeLogo = d.logo ? logoImg(opts.logoSrc, 'ts-team-logo') : null;
      const sport = item.title ? h('div', { class: 'ts-sport condensed' }, icon(d.icon, 'ts-sport-icon'), h('span', { text: item.title })) : null;
      const info: HTMLElement[] = [];
      if (d.when) info.push(h('div', { class: 'ts-info-item' }, icon('calendar', 'ts-info-icon'), h('span', { text: d.when })));
      if (d.where) info.push(h('div', { class: 'ts-info-item' }, icon('pin', 'ts-info-icon'), h('span', { text: d.where })));
      const watermark = d.icon ? icon(d.icon, 'ts-watermark', 1.2) : null;
      if (watermark) el.appendChild(watermark);
      el.appendChild(
        h(
          'div',
          { class: `ts-content${info.length ? ' has-info' : ''}` },
          h('div', { class: 'ts-game-top' }, kicker(d.kicker || 'Game Day'), sport),
          h(
            'div',
            { class: 'ts-matchup' },
            h('div', { class: 'ts-team home' }, homeLogo, home),
            h('div', { class: 'ts-vs condensed', text: 'vs' }),
            h('div', { class: 'ts-team away' }, away),
          ),
        ),
      );
      if (info.length) el.appendChild(h('div', { class: 'ts-info condensed' }, info));
      fits.push(() => fitText(home, px(150), px(56), 4));
      fits.push(() => fitText(away, px(150), px(56), 4));
      if (sport) fits.push(() => fitText(sport, px(46), px(28), 2));
      break;
    }
    case 'stat': {
      const number = h('div', { class: 'ts-number condensed', text: d.number });
      el.append(h('div', { class: 'ts-content' }, icon(d.icon, 'ts-icon'), kicker(d.kicker), number, title, body));
      fits.push(() => fitText(number, px(400), px(120), 8));
      fitTitle(title, 92, 44);
      fitBody(body);
      break;
    }
    case 'countdown': {
      const days = Math.max(0, countdownDays(d, opts.today) ?? 0);
      const count =
        days === 0
          ? h('div', { class: 'ts-count today' }, h('div', { class: 'ts-count-num condensed', text: 'Today' }))
          : h(
              'div',
              { class: 'ts-count' },
              h('div', { class: 'ts-count-num condensed', text: String(days) }),
              h(
                'div',
                { class: 'ts-count-unit condensed' },
                h('div', { text: days === 1 ? 'Day' : 'Days' }),
                h('div', { class: 'ts-count-to', text: 'to go' }),
              ),
            );
      const when = d.date ? h('div', { class: 'ts-date condensed', text: formatDateLong(d.date) }) : null;
      el.append(h('div', { class: 'ts-content' }, icon(d.icon, 'ts-icon'), kicker(d.kicker), count, title, when, body));
      fitTitle(title, 104, 44);
      fitBody(body);
      break;
    }
    case 'quote': {
      const quote = h('blockquote', { class: 'ts-quote-text condensed', text: item.body });
      const cite = item.title ? h('div', { class: 'ts-cite condensed', text: `— ${item.title}` }) : null;
      el.append(h('div', { class: 'ts-content' }, h('div', { class: 'ts-quote-mark', text: '“' }), quote, cite));
      fits.push(() => fitText(quote, px(96), px(40), 3));
      break;
    }
    case 'bigtype': {
      // Short words, one per row, as big as the row allows; every other row outlined.
      let rows = item.title.split('\n').map((r) => r.trim()).filter(Boolean);
      if (rows.length === 1) {
        const words = rows[0].split(/\s+/);
        if (words.length > 1 && rows[0].length > 9) rows = words;
      }
      while (rows.length > 4) {
        // Too many rows: join the two shortest neighbours.
        let best = 0;
        for (let i = 1; i < rows.length - 1; i++) if (rows[i].length + rows[i + 1].length < rows[best].length + rows[best + 1].length) best = i;
        rows.splice(best, 2, `${rows[best]} ${rows[best + 1]}`);
      }
      const lines = rows.map((r, i) => h('div', { class: `ts-bt-line condensed${i % 2 === 1 ? ' outline' : ''}`, text: r }));
      const words = h('div', { class: 'ts-bt-words' }, lines);
      const top = h(
        'div',
        { class: 'ts-bt-top' },
        d.kicker ? h('div', { class: 'ts-bt-label', text: d.kicker }) : h('span'),
        d.logo ? logoImg(opts.logoSrc, 'ts-bt-logo') : null,
      );
      const foot = item.body ? h('div', { class: 'ts-bt-foot' }, h('span', { class: 'ts-bt-rule' }), h('span', { text: item.body })) : null;
      el.append(h('div', { class: 'ts-bt' }, top, words, foot));
      fits.push(() => {
        const width = words.clientWidth;
        const height = words.clientHeight;
        const rowMax = height / Math.max(1, lines.length) / 0.9;
        for (const line of lines) {
          line.style.fontSize = '100px';
          const natural = line.scrollWidth || 1;
          const size = Math.max(px(40), Math.min(rowMax, (100 * width) / natural, px(520)));
          line.style.fontSize = `${Math.floor(size)}px`;
        }
      });
      break;
    }
    case 'spotlight': {
      const side = h('div', { class: `ts-sp-art${opts.photo ? ' has-photo' : ''}` });
      if (opts.photo) {
        opts.photo.className = 'ts-sp-photo';
        side.append(opts.photo, h('div', { class: 'ts-sp-fade' }));
        (side.lastChild as HTMLElement).style.background = `linear-gradient(90deg, ${colors.base} 0%, ${alpha(colors.base, 0.6)} 18%, ${alpha(colors.base, 0)} 45%)`;
      } else if (d.number) {
        side.appendChild(h('div', { class: 'ts-sp-ghost condensed', text: d.number }));
      } else if (d.logo && opts.logoSrc) {
        side.appendChild(h('img', { class: 'ts-sp-ghost-logo', src: opts.logoSrc, alt: '' }));
      }
      const parts = item.title.trim().split(/\s+/);
      const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';
      const last = parts[parts.length - 1] || '';
      const name = h(
        'h1',
        { class: 'ts-sp-name condensed' },
        first ? h('span', { class: 'ts-sp-first', text: first }) : null,
        h('span', { class: 'ts-sp-last', text: last }),
      );
      const num = d.number && opts.photo ? h('div', { class: 'ts-sp-num condensed', text: `#${d.number.replace(/^#/, '')}` }) : null;
      const label = d.kicker ? h('div', { class: 'ts-sp-label' }, h('span', { class: 'ts-sp-rule' }), h('span', { text: d.kicker })) : null;
      el.append(side, h('div', { class: 'ts-content ts-sp-content' }, label, num, name, body));
      fits.push(() => {
        // Tight lines let tall fonts spill past the box a little, so only width and the height limit count here.
        const limit = px(460);
        let size = px(170);
        name.style.fontSize = `${size}px`;
        while (size > px(60) && (name.scrollWidth > name.clientWidth + 2 || name.offsetHeight >= limit - 1)) {
          size -= 4;
          name.style.fontSize = `${size}px`;
        }
      });
      fitBody(body);
      break;
    }
    case 'score': {
      const hs = parseInt(d.homeScore, 10);
      const as = parseInt(d.awayScore, 10);
      const decided = Number.isFinite(hs) && Number.isFinite(as) && hs !== as;
      const teamRow = (nameText: string, score: string, won: boolean, logo: HTMLElement | null) =>
        h(
          'div',
          { class: `ts-sc-row${decided ? (won ? ' won' : ' lost') : ''}` },
          logo || h('div', { class: 'ts-sc-badge condensed', text: (nameText.trim()[0] || '?').toUpperCase() }),
          h('div', { class: 'ts-sc-name condensed', text: nameText }),
          h('div', { class: 'ts-sc-score condensed', text: score }),
          h('div', { class: 'ts-sc-mark' }),
        );
      const home = teamRow(d.home || s.facility_name || 'Home', d.homeScore, decided && hs > as, d.logo ? logoImg(opts.logoSrc, 'ts-sc-logo') : null);
      const away = teamRow(d.away || 'Opponent', d.awayScore, decided && as > hs, null);
      const top = h(
        'div',
        { class: 'ts-sc-top' },
        h('div', { class: 'ts-sc-final condensed', text: d.kicker || 'Final' }),
        item.title ? h('div', { class: 'ts-sc-sport condensed' }, icon(d.icon, 'ts-sport-icon'), h('span', { text: item.title })) : null,
      );
      const note = d.when ? h('div', { class: 'ts-sc-note', text: d.when }) : null;
      el.append(h('div', { class: 'ts-sc' }, top, h('div', { class: 'ts-sc-board' }, home, away), note));
      for (const n of [home, away]) {
        const nameEl = n.querySelector('.ts-sc-name') as HTMLElement;
        fits.push(() => fitText(nameEl, px(120), px(48), 4));
      }
      break;
    }
    case 'minimal': {
      const label = d.kicker ? h('div', { class: 'ts-mn-label', text: d.kicker }) : null;
      const head = item.title ? h('h1', { class: 'ts-mn-title', text: item.title }) : null;
      const text = item.body ? h('p', { class: 'ts-mn-body', text: item.body }) : null;
      const top = d.logo && opts.logoSrc ? logoImg(opts.logoSrc, 'ts-mn-logo') : icon(d.icon, 'ts-mn-icon', 1.75);
      el.append(h('div', { class: 'ts-content' }, top, label, head, text));
      if (head) fits.push(() => fitText(head, px(104), px(48), 4));
      if (text) fits.push(() => fitText(text, px(44), px(28), 2));
      break;
    }
    case 'scroll': {
      const head = d.kicker || item.title ? h('div', { class: 'ts-sx-head' }, kicker(d.kicker), title) : null;
      const view = h('div', { class: `ts-sx-view dir-${d.scrollDir}` });
      const inner = h('div', { class: 'ts-sx-inner' });
      if (d.scrollDir === 'across') {
        inner.textContent = creditLines(d.scrollText.trim())
          .filter((line) => line.kind !== 'gap')
          .map((line) => line.text)
          .join('   ·   ');
      } else {
        for (const line of creditLines(d.scrollText.trim())) {
          inner.appendChild(
            line.kind === 'gap' ? h('div', { class: 'ts-sx-gap' }) : h('div', { class: line.kind === 'head' ? 'ts-sx-hd' : 'ts-sx-line', text: line.text }),
          );
        }
      }
      view.appendChild(inner);
      el.append(h('div', { class: 'ts-content' }, head, view));
      if (title) fits.push(() => fitText(title, px(96), px(44), 4));
      starts.push((leadMs) => {
        if (!canAnimate) return;
        if (d.scrollDir === 'across') {
          // Repeat the words until they are wider than the screen, twice over, so the loop has no gap.
          const unit = `${inner.textContent}      ·      `;
          inner.textContent = unit;
          const unitWidth = inner.offsetWidth;
          const viewWidth = view.clientWidth;
          if (unitWidth <= 0) return;
          const copies = Math.max(1, Math.ceil(viewWidth / unitWidth));
          let all = '';
          for (let i = 0; i < copies * 2; i++) all += unit;
          inner.textContent = all;
          const loop = unitWidth * copies;
          const speed = CRAWL_SPEED[d.scrollSpeed] * k;
          animations.push(
            inner.animate([{ transform: `translate3d(${viewWidth}px, 0, 0)` }, { transform: 'translate3d(0, 0, 0)' }], {
              duration: (viewWidth / speed) * 1000,
              delay: leadMs,
              easing: 'linear',
              fill: 'backwards',
            }),
            inner.animate([{ transform: 'translate3d(0, 0, 0)' }, { transform: `translate3d(${-loop}px, 0, 0)` }], {
              duration: (loop / speed) * 1000,
              delay: leadMs + (viewWidth / speed) * 1000,
              iterations: Infinity,
              easing: 'linear',
            }),
          );
        } else {
          // Up the screen like credits: the list starts just below the bottom edge (CSS) and moves up
          // until its last line has gone, then again.
          const from = 0;
          const to = -(view.clientHeight + inner.offsetHeight);
          const speed = ROLL_SPEED[d.scrollSpeed] * k;
          animations.push(
            inner.animate([{ transform: `translate3d(0, ${from}px, 0)` }, { transform: `translate3d(0, ${to}px, 0)` }], {
              duration: ((from - to) / speed) * 1000,
              delay: leadMs,
              iterations: Infinity,
              easing: 'linear',
              fill: 'backwards',
            }),
          );
        }
      });
      break;
    }
    case 'records': {
      const head = d.kicker || item.title ? h('div', { class: 'ts-rb-head' }, kicker(d.kicker), title) : null;
      // Only the columns that are used, each as wide as its longest entry needs (the second column's type is bigger).
      const used = [0, 1, 2, 3].filter((c) => d.columns[c] || d.rows.some((r) => r[c]));
      const grid = used
        .map((c) => {
          const longest = Math.max((d.columns[c] || '').length, ...d.rows.map((r) => (r[c] || '').length));
          const weight = Math.max(2.5, Math.min(30, longest * (c === 1 ? 1.25 : 1)));
          return `minmax(0, ${weight.toFixed(2)}fr)`;
        })
        .join(' ');
      const table = h('div', { class: 'ts-rb-table' });
      const addRow = (cells: string[], className: string) => {
        const rowEl = h('div', { class: className });
        rowEl.style.gridTemplateColumns = grid;
        for (const c of used) rowEl.appendChild(h('div', { class: `ts-rb-cell c${c}`, text: cells[c] || '' }));
        return rowEl;
      };
      const header = used.some((c) => d.columns[c]) ? addRow(d.columns, 'ts-rb-row ts-rb-th') : null;
      for (const r of d.rows) table.appendChild(addRow(r, 'ts-rb-row'));
      const view = h('div', { class: 'ts-rb-view' }, table);
      el.append(h('div', { class: 'ts-content' }, head, header, view));
      if (title) fits.push(() => fitText(title, px(96), px(44), 4));
      starts.push((leadMs) => {
        const extra = table.offsetHeight - view.clientHeight;
        if (!canAnimate || extra <= 4) return;
        view.classList.add('is-scrolling');
        // Long list: wait, scroll to the end, wait, and back up again.
        const travel = (extra / (LIST_SPEED[d.scrollSpeed] * k)) * 1000;
        const hold = 3000;
        const total = travel + hold * 2;
        animations.push(
          table.animate(
            [
              { transform: 'translate3d(0, 0, 0)', offset: 0 },
              { transform: 'translate3d(0, 0, 0)', offset: hold / total },
              { transform: `translate3d(0, ${-extra}px, 0)`, offset: (hold + travel) / total },
              { transform: `translate3d(0, ${-extra}px, 0)`, offset: 1 },
            ],
            { duration: total, delay: leadMs, iterations: Infinity, direction: 'alternate', easing: 'linear' },
          ),
        );
      });
      break;
    }
    case 'poster': {
      el.append(h('div', { class: 'ts-content' }, kicker(d.kicker), title, body));
      fitTitle(title, 150, 56);
      fitBody(body);
      break;
    }
    default: {
      // Headline (the original look)
      el.append(
        h(
          'div',
          { class: 'ts-content' },
          icon(d.icon, 'ts-icon'),
          d.kicker ? kicker(d.kicker) : h('div', { class: 'ts-kbar' }),
          title || h('h1', { class: 'ts-title condensed', text: s.facility_name }),
          body,
        ),
      );
      fitTitle(el.querySelector('.ts-title') as HTMLElement, 132, 56);
      fitBody(body);
    }
  }
  if (corner) el.appendChild(corner);

  return {
    el,
    headFamily,
    fit() {
      for (const f of fits) f();
    },
    start(leadMs: number) {
      for (const a of animations.splice(0)) a.cancel();
      for (const f of starts) f(leadMs);
    },
    dispose() {
      for (const a of animations.splice(0)) a.cancel();
    },
  };
}
