/*
 * "Text on top": text boxes laid over any slide (a photo, a video, a designed slide or the
 * week schedule), each with its own look and animation. Stored in playlist_items.design.layers.
 * Everything read from the database goes through readLayers(), so a bad value can never
 * break a TV: it falls back to a sensible default or the layer is dropped.
 */
import { HEADING_FONTS } from './fonts';
import type { HeadingFont } from './types';

export type LayerStyle = 'headline' | 'title' | 'text' | 'label' | 'number' | 'credits' | 'qr';
export type LayerAnim =
  | 'none'
  | 'fade'
  | 'rise'
  | 'slide'
  | 'stack'
  | 'words'
  | 'type'
  | 'pop'
  | 'focus'
  | 'wipe'
  | 'liquid'
  | 'zoom'
  | 'glitch'
  | 'credits'
  | 'ticker';
export type LayerBox = 'none' | 'shade' | 'glass' | 'solid' | 'bar' | 'marker';
export type LayerSpeed = 'slow' | 'normal' | 'fast';
export type LayerPos = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br';

/** One text box, as stored. */
export interface TextLayer {
  id: string;
  text: string;
  style: LayerStyle;
  anim: LayerAnim;
  pos: LayerPos;
  /** Percent of the style's normal size (50-250). */
  size: number;
  /** Seconds after the slide comes on (0-60). */
  delay: number;
  box: LayerBox;
  /** Text color; '' = white (or readable on a color box). */
  color: string;
  /** Color of the box, bar or marker; '' = the team highlight color. */
  box_color: string;
  /** Headline font for this text; '' = the theme's. */
  font: HeadingFont | '';
  /** How fast a ticker scrolls. */
  speed: LayerSpeed;
}

export const MAX_LAYERS = 6;
export const MAX_LAYER_TEXT = 1500;

export const LAYER_STYLES: { id: LayerStyle; name: string; hint: string }[] = [
  { id: 'headline', name: 'Big headline', hint: 'Huge, bold and tight, like a campaign poster.' },
  { id: 'title', name: 'Title', hint: 'A strong line that still leaves room for the picture.' },
  { id: 'text', name: 'Text', hint: 'Sentences, times and details.' },
  { id: 'label', name: 'Small label', hint: 'Spaced-out capitals, like “SENIOR NIGHT”.' },
  { id: 'number', name: 'Big number', hint: 'A score, a jersey number, a date.' },
  { id: 'credits', name: 'Credits list', hint: 'One name per line. A line ending in “:” becomes a heading.' },
  { id: 'qr', name: 'QR code', hint: 'People scan it with their phone camera. First line: the web address. Next line: a short caption.' },
];

export const LAYER_SPEEDS: { id: LayerSpeed; name: string }[] = [
  { id: 'slow', name: 'Slow' },
  { id: 'normal', name: 'Normal' },
  { id: 'fast', name: 'Fast' },
];

/** Ticker speed, relative to normal. */
export const SPEED_FACTOR: Record<LayerSpeed, number> = { slow: 0.6, normal: 1, fast: 1.6 };

export const LAYER_ANIMS: { id: LayerAnim; name: string; hint: string }[] = [
  { id: 'none', name: 'None', hint: 'On screen the whole time.' },
  { id: 'fade', name: 'Fade in', hint: 'Softly appears.' },
  { id: 'rise', name: 'Rise up', hint: 'Fades in while moving up.' },
  { id: 'slide', name: 'Slide in', hint: 'Glides in from its side of the screen.' },
  { id: 'stack', name: 'Line by line', hint: 'Each line slides up out of nowhere.' },
  { id: 'words', name: 'Word by word', hint: 'One word at a time.' },
  { id: 'type', name: 'Typewriter', hint: 'One letter at a time.' },
  { id: 'pop', name: 'Pop', hint: 'Bounces in, a little bigger first.' },
  { id: 'focus', name: 'Focus', hint: 'Comes into focus as the letters pull together.' },
  { id: 'wipe', name: 'Wipe', hint: 'A bar of color sweeps across and leaves the text.' },
  { id: 'liquid', name: 'Liquid morph', hint: 'Ripples like water, then settles sharp.' },
  { id: 'zoom', name: 'Zoom', hint: 'Flies in from big and blurry, then locks into place.' },
  { id: 'glitch', name: 'Glitch', hint: 'Flickers in with a quick digital glitch.' },
  { id: 'credits', name: 'End credits roll', hint: 'Scrolls up from the bottom to the top for the whole slide.' },
  { id: 'ticker', name: 'Ticker', hint: 'Scrolls across the screen, over and over.' },
];

export const LAYER_BOXES: { id: LayerBox; name: string }[] = [
  { id: 'none', name: 'None' },
  { id: 'shade', name: 'Shade' },
  { id: 'glass', name: 'Dark box' },
  { id: 'solid', name: 'Color box' },
  { id: 'bar', name: 'Side bar' },
  { id: 'marker', name: 'Marker' },
];

export const LAYER_POSITIONS: { id: LayerPos; name: string }[] = [
  { id: 'tl', name: 'Top left' },
  { id: 'tc', name: 'Top middle' },
  { id: 'tr', name: 'Top right' },
  { id: 'ml', name: 'Middle left' },
  { id: 'mc', name: 'Center' },
  { id: 'mr', name: 'Middle right' },
  { id: 'bl', name: 'Bottom left' },
  { id: 'bc', name: 'Bottom middle' },
  { id: 'br', name: 'Bottom right' },
];

/** Ready-made starting points for "Add text". */
export const LAYER_PRESETS: { id: string; name: string; hint: string; layer: Omit<TextLayer, 'id'> }[] = [
  {
    id: 'headline',
    name: 'Big headline',
    hint: 'Line by line, bottom left',
    layer: { text: 'GAME\nDAY', style: 'headline', anim: 'stack', pos: 'bl', size: 100, delay: 0, box: 'shade', color: '', box_color: '', font: '', speed: 'normal' },
  },
  {
    id: 'label',
    name: 'Small label',
    hint: 'Fades in, top left',
    layer: { text: 'SENIOR NIGHT', style: 'label', anim: 'fade', pos: 'tl', size: 100, delay: 0.4, box: 'none', color: '', box_color: '', font: '', speed: 'normal' },
  },
  {
    id: 'caption',
    name: 'Caption',
    hint: 'Rises in, bottom middle',
    layer: { text: 'Friday · 7:00 PM · Raider Gym', style: 'text', anim: 'rise', pos: 'bc', size: 100, delay: 0.8, box: 'glass', color: '', box_color: '', font: '', speed: 'normal' },
  },
  {
    id: 'lower-third',
    name: 'Name tag',
    hint: 'Slides in with a color bar',
    layer: { text: 'Athlete of the Week', style: 'title', anim: 'slide', pos: 'bl', size: 100, delay: 0.4, box: 'bar', color: '', box_color: '', font: '', speed: 'normal' },
  },
  {
    id: 'number',
    name: 'Big number',
    hint: 'Pops in, right side',
    layer: { text: '23', style: 'number', anim: 'pop', pos: 'mr', size: 100, delay: 0.4, box: 'none', color: '', box_color: '', font: '', speed: 'normal' },
  },
  {
    id: 'credits',
    name: 'End credits',
    hint: 'Rolls up the whole slide',
    layer: {
      text: 'Varsity Basketball:\nJordan Smith\nAlex Johnson\nChris Lee\n\nCoaches:\nCoach Williams',
      style: 'credits',
      anim: 'credits',
      pos: 'mc',
      size: 100,
      delay: 0,
      box: 'none',
      color: '',
      box_color: '',
      font: '',
      speed: 'normal',
    },
  },
  {
    id: 'ticker',
    name: 'Ticker',
    hint: 'Scrolls across the bottom',
    layer: { text: 'Go Raiders!  ·  Pack the gym Friday', style: 'text', anim: 'ticker', pos: 'bc', size: 100, delay: 0, box: 'solid', color: '', box_color: '', font: '', speed: 'normal' },
  },
  {
    id: 'qr',
    name: 'QR code',
    hint: 'A code people scan for tickets, forms or a website',
    layer: { text: 'https://example.com\nScan for tickets', style: 'qr', anim: 'pop', pos: 'br', size: 100, delay: 0.6, box: 'none', color: '', box_color: '', font: '', speed: 'normal' },
  },
];

const HEX = /^#[0-9a-f]{6}$/i;
const ID = /^[a-z0-9]{1,16}$/i;

function oneOf<T extends string>(value: unknown, allowed: readonly { id: T }[], fallback: T): T {
  return allowed.some((a) => a.id === value) ? (value as T) : fallback;
}

function num(value: unknown, min: number, max: number, fallback: number, step = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const rounded = Number((Math.round(value / step) * step).toFixed(3));
  return Math.max(min, Math.min(max, rounded));
}

export function newLayerId(): string {
  return Math.random().toString(36).slice(2, 10) || 'layer';
}

/** One stored text box, checked, with defaults for anything missing or wrong (null if it is not a text box at all). */
export function toLayer(entry: unknown, index: number): TextLayer | null {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const l = entry as Record<string, unknown>;
  return {
    id: typeof l.id === 'string' && ID.test(l.id) ? l.id : `l${index}`,
    text: typeof l.text === 'string' ? l.text.replace(/\r\n?/g, '\n').slice(0, MAX_LAYER_TEXT) : '',
    style: oneOf(l.style, LAYER_STYLES, 'title'),
    anim: oneOf(l.anim, LAYER_ANIMS, 'fade'),
    pos: oneOf(l.pos, LAYER_POSITIONS, 'bl'),
    size: num(l.size, 50, 250, 100, 5),
    delay: num(l.delay, 0, 60, 0, 0.1),
    box: oneOf(l.box, LAYER_BOXES, 'none'),
    color: typeof l.color === 'string' && HEX.test(l.color) ? l.color : '',
    box_color: typeof l.box_color === 'string' && HEX.test(l.box_color) ? l.box_color : '',
    font: HEADING_FONTS.some((f) => f.id === l.font) ? (l.font as HeadingFont) : '',
    speed: oneOf(l.speed, LAYER_SPEEDS, 'normal'),
  };
}

function rawList(design: unknown): unknown[] {
  const raw = design && typeof design === 'object' && !Array.isArray(design) ? (design as { layers?: unknown }).layers : null;
  return Array.isArray(raw) ? raw : [];
}

/** The text boxes of a slide as the TV shows them: checked, empty ones left out, at most MAX_LAYERS. */
export function readLayers(design: unknown): TextLayer[] {
  const out: TextLayer[] = [];
  rawList(design).forEach((entry, index) => {
    const layer = toLayer(entry, index);
    if (layer && layer.text.trim() && out.length < MAX_LAYERS) out.push(layer);
  });
  return out;
}

/** The text boxes for the editor: like readLayers, but keeps boxes that are still empty. */
export function editLayers(design: unknown): TextLayer[] {
  const out: TextLayer[] = [];
  rawList(design).forEach((entry, index) => {
    const layer = toLayer(entry, index);
    if (layer && out.length < MAX_LAYERS) out.push(layer);
  });
  return out;
}

/** Credits: a line ending in ":" is a heading; an empty line is a gap. */
export function creditLines(text: string): { kind: 'head' | 'name' | 'gap'; text: string }[] {
  return text.split('\n').map((line) => {
    const t = line.trim();
    if (!t) return { kind: 'gap', text: '' };
    if (t.length > 1 && t.endsWith(':')) return { kind: 'head', text: t.slice(0, -1).trim() };
    return { kind: 'name', text: t };
  });
}

/** How long a credits roll takes: the time the slide is up after its delay (never under 6 s). */
export function creditsMs(slideMs: number, delaySeconds: number): number {
  return Math.max(6000, slideMs - delaySeconds * 1000);
}

/** A QR code box: the first line is what the code holds (a web address), the rest is its caption. */
export function qrParts(text: string): { url: string; caption: string } {
  const lines = text.split('\n').map((line) => line.trim());
  const first = lines.findIndex((line) => line.length > 0);
  if (first < 0) return { url: '', caption: '' };
  return { url: lines[first].slice(0, 600), caption: lines.slice(first + 1).filter(Boolean).join(' ').slice(0, 80) };
}

/** Animations that work on a QR code (it is never split into lines, words or letters, or scrolled). */
export function qrAnim(anim: LayerAnim): LayerAnim {
  return anim === 'stack' || anim === 'words' || anim === 'type' || anim === 'credits' || anim === 'ticker' ? 'fade' : anim;
}
