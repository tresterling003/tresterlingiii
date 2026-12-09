/*
 * Draws "text on top" over a slide and runs its animations (see shared/layers.ts).
 * Simple animations are CSS (display.css, "text on top"); credits, ticker and the liquid
 * morph need sizes from the page, so they use the Web Animations API and an SVG filter.
 * Text is always set as text, never as HTML.
 */
import { headingFont } from '../shared/fonts';
import { creditLines, creditsMs, qrAnim, qrParts, readLayers, SPEED_FACTOR, type LayerStyle, type TextLayer } from '../shared/layers';
import type { Settings } from '../shared/types';
import { brandColors, textOn } from './brand';
import { fitText, h } from './dom';
import { qrSvg } from './qr';

export interface BuiltLayers {
  el: HTMLElement;
  /** Fonts to load before fitting. */
  families: string[];
  fit(): void;
  /** slideMs: how long the slide is up; leadMs: the slide transition, so animations begin as it lands. */
  start(slideMs: number, leadMs: number): void;
  dispose(): void;
}

const BASE: Record<LayerStyle, number> = { headline: 150, title: 84, text: 44, label: 32, number: 280, credits: 46, qr: 250 };
const LIGHTWEIGHT = ['text', 'credits', 'qr'];
const SVG_NS = 'http://www.w3.org/2000/svg';
let filterCount = 0;

interface Running {
  layer: TextLayer;
  box: HTMLElement;
  text: HTMLElement;
  size: number;
}

/** Splits text into lines (and words or letters), each in its own span with its own delay. */
function animatedText(layer: TextLayer, delayMs: number): HTMLElement {
  const text = h('div', { class: 'tl-text' });
  const lines = layer.text.split('\n');
  if (layer.anim === 'stack') {
    lines.forEach((line, i) => {
      const inner = h('span', { class: 'tl-li tl-anim', text: line || ' ' });
      inner.style.animationDelay = `${delayMs + i * 140}ms`;
      text.appendChild(h('span', { class: 'tl-line' }, inner));
    });
    return text;
  }
  if (layer.anim === 'words' || layer.anim === 'type') {
    let n = 0;
    const step = layer.anim === 'words' ? 120 : 42;
    lines.forEach((line, li) => {
      if (li > 0) text.appendChild(h('br'));
      const parts = layer.anim === 'words' ? line.split(/(\s+)/) : Array.from(line);
      for (const part of parts) {
        if (!part) continue;
        if (layer.anim === 'words' && /^\s+$/.test(part)) {
          text.appendChild(document.createTextNode(' '));
          continue;
        }
        const span = h('span', { class: layer.anim === 'words' ? 'tl-w tl-anim' : 'tl-c tl-anim', text: part });
        span.style.animationDelay = `${delayMs + n++ * step}ms`;
        text.appendChild(span);
      }
    });
    return text;
  }
  if (layer.box === 'marker') {
    lines.forEach((line, li) => {
      if (li > 0) text.appendChild(h('br'));
      if (line) text.appendChild(h('span', { class: 'tl-mk', text: line }));
    });
    return text;
  }
  text.textContent = layer.text;
  return text;
}

function column(pos: string): 'l' | 'c' | 'r' {
  return pos[1] === 'l' ? 'l' : pos[1] === 'r' ? 'r' : 'c';
}

function row(pos: string): 't' | 'm' | 'b' {
  return pos[0] === 't' ? 't' : pos[0] === 'm' ? 'm' : 'b';
}

export function buildLayers(design: unknown, settings: Settings, areaWidth: number, areaHeight: number): BuiltLayers | null {
  const layers = readLayers(design);
  if (layers.length === 0) return null;
  const k = Math.max(0.6, Math.min(1.4, Math.min(areaWidth / 1392, areaHeight / 1080)));
  const brand = brandColors(settings);
  const el = h('div', { class: 'tl' });
  el.style.setProperty('--k', String(k));
  const zones: Record<string, HTMLElement> = {};
  const shades = new Set<string>();
  const running: Running[] = [];
  const rolls: { layer: TextLayer; wrap: HTMLElement; inner: HTMLElement }[] = [];
  const tickers: { layer: TextLayer; band: HTMLElement; track: HTMLElement; unit: string }[] = [];
  const liquids: { layer: TextLayer; box: HTMLElement; turb: SVGElement; disp: SVGElement; id: string }[] = [];
  const animations: Animation[] = [];
  const frames: number[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  const families = new Set<string>([headingFont(settings.font_heading).family]);
  let svg: SVGSVGElement | null = null;

  const zone = (pos: string) => {
    if (!zones[pos]) {
      zones[pos] = h('div', { class: `tl-zone c-${column(pos)} r-${row(pos)}` });
      el.appendChild(zones[pos]);
    }
    return zones[pos];
  };

  const colorsFor = (layer: TextLayer) => {
    const boxColor = layer.box_color || brand.accent;
    const onBox = layer.box === 'solid' || layer.box === 'marker';
    const text = layer.color || (onBox ? textOn(boxColor) : '#ffffff');
    return { boxColor, text };
  };

  for (const source of layers) {
    const layer = source.style === 'qr' ? { ...source, anim: qrAnim(source.anim) } : source;
    const { boxColor, text: textColor } = colorsFor(layer);
    const family = layer.font ? headingFont(layer.font).family : '';
    if (family) families.add(family);
    const size = Math.round(BASE[layer.style] * k * (layer.size / 100));

    if (layer.style === 'qr') {
      // A white card: the code, and a short caption under it.
      const { url, caption } = qrParts(layer.text);
      const code = qrSvg(url);
      if (!code) continue;
      const card = h('div', { class: 'tl-qr-card' });
      card.style.width = `${size}px`;
      card.appendChild(code);
      if (caption) {
        const cap = h('div', { class: 'tl-qr-caption', text: caption });
        cap.style.fontSize = `${Math.max(14, Math.round(size * 0.1))}px`;
        card.appendChild(cap);
      }
      const box = h('div', { class: `tl-box st-qr an-${layer.anim} tl-anim` }, card);
      zone(layer.pos).appendChild(box);
      if (layer.box === 'shade') shades.add(layer.pos);
      running.push({ layer, box, text: card, size: 0 });
      continue;
    }

    if (layer.anim === 'credits') {
      const inner = h('div', { class: 'tl-roll-inner' });
      for (const line of creditLines(layer.text)) {
        inner.appendChild(
          line.kind === 'gap'
            ? h('div', { class: 'tl-roll-gap' })
            : h('div', { class: line.kind === 'head' ? 'tl-roll-head' : 'tl-roll-name', text: line.text }),
        );
      }
      inner.style.fontSize = `${size}px`;
      inner.style.color = textColor;
      inner.style.setProperty('--tl-hi', layer.box_color || brand.accent);
      if (family) inner.style.setProperty('--font-head', family);
      const wrap = h('div', { class: `tl-roll c-${column(layer.pos)}${layer.box === 'glass' ? ' bx-glass' : ''}` }, inner);
      el.appendChild(wrap);
      rolls.push({ layer, wrap, inner });
      continue;
    }

    if (layer.anim === 'ticker') {
      const unit = `${layer.text.trim().replace(/\s*\n\s*/g, '   ·   ')}      ·      `;
      const track = h('div', { class: `tl-ticker-track st-${layer.style}`, text: unit });
      track.style.fontSize = `${Math.min(size, Math.round(110 * k))}px`;
      track.style.color = textColor;
      if (family) track.style.fontFamily = family;
      const band = h('div', { class: `tl-ticker r-${row(layer.pos)} bx-${layer.box}` }, track);
      if (layer.box === 'solid') band.style.background = boxColor;
      el.appendChild(band);
      el.classList.add(`ticker-${row(layer.pos)}`); // text boxes in that row make room for it
      tickers.push({ layer, band, track, unit });
      continue;
    }

    const text = animatedText(layer, 0); // delays are set again at start
    const anim = layer.anim === 'stack' || layer.anim === 'words' || layer.anim === 'type' ? `an-${layer.anim}` : `an-${layer.anim} tl-anim`;
    const box = h('div', { class: `tl-box st-${layer.style} bx-${layer.box} ${anim}` }, text);
    box.style.color = textColor;
    box.style.setProperty('--tl-box', boxColor);
    if (family) box.style.fontFamily = family;
    if (layer.box === 'solid') box.style.background = boxColor;
    if (layer.anim === 'wipe') {
      const bar = h('div', { class: 'tl-wipe-bar' });
      bar.style.background = boxColor;
      box.appendChild(bar);
    }
    if (layer.anim === 'liquid') {
      if (!svg) {
        svg = document.createElementNS(SVG_NS, 'svg') as SVGSVGElement;
        svg.setAttribute('class', 'tl-svg');
        svg.setAttribute('width', '0');
        svg.setAttribute('height', '0');
        svg.setAttribute('aria-hidden', 'true');
        el.appendChild(svg);
      }
      const id = `tl-liquid-${++filterCount}`;
      const filter = document.createElementNS(SVG_NS, 'filter');
      filter.setAttribute('id', id);
      filter.setAttribute('x', '-20%');
      filter.setAttribute('y', '-40%');
      filter.setAttribute('width', '140%');
      filter.setAttribute('height', '180%');
      const turb = document.createElementNS(SVG_NS, 'feTurbulence');
      turb.setAttribute('type', 'fractalNoise');
      turb.setAttribute('baseFrequency', '0.012 0.04');
      turb.setAttribute('numOctaves', '2');
      turb.setAttribute('seed', String(filterCount % 7));
      turb.setAttribute('result', 'noise');
      const disp = document.createElementNS(SVG_NS, 'feDisplacementMap');
      disp.setAttribute('in', 'SourceGraphic');
      disp.setAttribute('in2', 'noise');
      disp.setAttribute('scale', '0');
      disp.setAttribute('xChannelSelector', 'R');
      disp.setAttribute('yChannelSelector', 'G');
      filter.append(turb, disp);
      svg.appendChild(filter);
      liquids.push({ layer, box, turb, disp, id });
    }
    zone(layer.pos).appendChild(box);
    if (layer.box === 'shade') shades.add(layer.pos);
    if (LIGHTWEIGHT.indexOf(layer.style) < 0) families.add(family || headingFont(settings.font_heading).family);
    running.push({ layer, box, text, size });
  }

  // Shade: darkens the side of the picture the text sits on, so it reads on any photo.
  shades.forEach((pos) => {
    el.insertBefore(h('div', { class: `tl-shade s-${row(pos)}${column(pos)}` }), el.firstChild);
  });

  const maxHeight = Math.round(areaHeight * 0.8);

  return {
    el,
    families: Array.from(families),
    fit() {
      for (const r of running) {
        if (!r.size) continue; // a QR code keeps its size
        r.text.style.maxHeight = `${maxHeight}px`;
        fitText(r.text, r.size, Math.max(14, Math.round(r.size * 0.35)), Math.max(1, Math.round(r.size / 40)));
      }
    },
    start(slideMs: number, leadMs: number) {
      el.classList.remove('go');
      for (const a of animations.splice(0)) a.cancel();
      void el.offsetWidth;
      for (const r of running) {
        const base = leadMs + r.layer.delay * 1000;
        r.box.style.setProperty('--d', `${base}ms`);
        const spans = r.text.querySelectorAll<HTMLElement>('.tl-anim');
        const step = r.layer.anim === 'stack' ? 140 : r.layer.anim === 'words' ? 120 : 42;
        spans.forEach((span, i) => {
          span.style.animationDelay = `${base + i * step}ms`;
        });
      }
      el.classList.add('go');
      const canAnimate = typeof el.animate === 'function';

      for (const roll of rolls) {
        const delay = leadMs + roll.layer.delay * 1000;
        const from = roll.wrap.clientHeight;
        const to = -roll.inner.offsetHeight;
        if (!canAnimate) {
          roll.inner.style.transform = 'none'; // very old browser: just show the list
          continue;
        }
        animations.push(
          roll.inner.animate([{ transform: `translate3d(0, ${from}px, 0)` }, { transform: `translate3d(0, ${to}px, 0)` }], {
            duration: creditsMs(slideMs, roll.layer.delay),
            delay,
            easing: 'linear',
            fill: 'both',
          }),
        );
      }

      for (const t of tickers) {
        const delay = leadMs + t.layer.delay * 1000;
        const bandWidth = t.band.clientWidth;
        t.track.textContent = t.unit;
        const unitWidth = t.track.offsetWidth;
        if (!canAnimate || unitWidth <= 0) continue;
        // Repeat the text until it is wider than the screen, twice over, so the loop has no gap.
        const copies = Math.max(1, Math.ceil(bandWidth / unitWidth));
        let text = '';
        for (let i = 0; i < copies * 2; i++) text += t.unit;
        t.track.textContent = text;
        const loopWidth = unitWidth * copies;
        const speed = 190 * k * (t.layer.size / 100) * SPEED_FACTOR[t.layer.speed]; // px per second
        const enterMs = (bandWidth / speed) * 1000;
        // First it runs in from the right edge...
        animations.push(
          t.track.animate([{ transform: `translate3d(${bandWidth}px, 0, 0)` }, { transform: 'translate3d(0, 0, 0)' }], {
            duration: enterMs,
            delay,
            easing: 'linear',
            fill: 'backwards',
          }),
        );
        // ...then keeps looping.
        animations.push(
          t.track.animate([{ transform: 'translate3d(0, 0, 0)' }, { transform: `translate3d(${-loopWidth}px, 0, 0)` }], {
            duration: (loopWidth / speed) * 1000,
            delay: delay + enterMs,
            iterations: Infinity,
            easing: 'linear',
          }),
        );
      }

      for (const liq of liquids) {
        const delay = leadMs + liq.layer.delay * 1000;
        const strength = 120 * k * (liq.layer.size / 100);
        const total = 1900;
        liq.box.style.filter = `url(#${liq.id})`;
        liq.disp.setAttribute('scale', String(strength));
        timers.push(
          setTimeout(() => {
            const began = performance.now();
            const tick = (now: number) => {
              const t = Math.min(1, (now - began) / total);
              const ease = 1 - Math.pow(1 - t, 3);
              liq.disp.setAttribute('scale', (strength * (1 - ease)).toFixed(1));
              const fx = 0.012 + 0.02 * (1 - ease);
              liq.turb.setAttribute('baseFrequency', `${fx.toFixed(4)} ${(fx * 3).toFixed(4)}`);
              if (t < 1) frames.push(requestAnimationFrame(tick));
              else liq.box.style.filter = ''; // sharp, and no filter cost while it stays up
            };
            frames.push(requestAnimationFrame(tick));
          }, delay),
        );
      }
    },
    dispose() {
      for (const a of animations.splice(0)) a.cancel();
      for (const f of frames.splice(0)) cancelAnimationFrame(f);
      for (const t of timers.splice(0)) clearTimeout(t);
      el.remove();
    },
  };
}
