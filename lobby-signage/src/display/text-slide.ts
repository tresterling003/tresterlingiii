/*
 * Text slide templates: Headline, Centered, Split, Game Day, Big Number, Countdown, Quote, Poster.
 * Each is plain HTML and CSS (see the "text slide templates" part of display.css), drawn at the
 * size of the picture area. Text is always set as text, never as HTML.
 */
import { countdownDays, readDesign, templateInfo, type Design } from '../shared/design';
import { headingFont } from '../shared/fonts';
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
}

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
  const photo = d.background === 'photo' ? opts.photo : null;

  const el = h('div', {
    class: `slide ts ts-${template} bg-${d.background}${photo ? ' has-photo' : ''} align-${d.align}`,
  });
  const vars: Record<string, string> = {
    '--k': String(k),
    '--ts-text': colors.text,
    '--ts-body': alpha(colors.text, 0.86),
    '--ts-faint': alpha(colors.text, 0.08),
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
  const corner = d.logo && template !== 'center' && template !== 'split' && template !== 'game' ? logoImg(opts.logoSrc, 'ts-logo-corner') : null;
  const fits: (() => void)[] = [];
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
  };
}
