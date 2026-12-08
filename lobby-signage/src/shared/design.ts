/*
 * Text slide templates and slide designs, shared by the TV page and the admin site.
 * Everything read from the database goes through readDesign(), so a bad or missing value
 * can never break a TV: it just falls back to the template's default.
 */
import { HEADING_FONTS } from './fonts';
import { findIcon } from './icons';
import { daysBetween } from './time';
import type { HeadingFont, SlideBackground, SlideDesign, SlidePattern, SlideTemplate } from './types';

export interface TemplateField {
  label: string;
  placeholder?: string;
  max: number;
  hint?: string;
}

export interface TemplateInfo {
  id: SlideTemplate;
  name: string;
  description: string;
  /** Which boxes the editor shows (title and body are the slide's own columns). */
  fields: Partial<Record<'kicker' | 'title' | 'body' | 'home' | 'away' | 'when' | 'where' | 'number' | 'date', TemplateField>>;
  defaults: SlideDesign;
  /** Set when the template has its own fixed alignment (then the choice is hidden). */
  fixedAlign?: 'left' | 'center';
  noIcon?: boolean;
}

export const TEMPLATES: TemplateInfo[] = [
  {
    id: 'classic',
    name: 'Headline',
    description: 'A big headline and a short message, with team stripes.',
    fields: {
      kicker: { label: 'Small label above (optional)', placeholder: 'e.g. Reminder', max: 40 },
      title: { label: 'Headline', placeholder: 'e.g. Registration is open!', max: 120 },
      body: { label: 'Message (optional)', placeholder: 'e.g. Sign up in the athletic office by Friday.', max: 400 },
    },
    defaults: { pattern: 'stripes', align: 'left', background: 'team' },
  },
  {
    id: 'center',
    name: 'Centered',
    description: 'An icon or your logo on top, everything centered.',
    fields: {
      kicker: { label: 'Small label above (optional)', placeholder: 'e.g. Announcement', max: 40 },
      title: { label: 'Headline', placeholder: 'e.g. Pep rally Friday!', max: 120 },
      body: { label: 'Message (optional)', placeholder: 'e.g. 2:45 PM in the main gym. Wear blue!', max: 400 },
    },
    defaults: { icon: 'megaphone', pattern: 'lines', background: 'team' },
    fixedAlign: 'center',
  },
  {
    id: 'split',
    name: 'Split',
    description: 'A color block with a big icon or your logo, text beside it.',
    fields: {
      kicker: { label: 'Small label above (optional)', placeholder: 'e.g. Heads up', max: 40 },
      title: { label: 'Headline', placeholder: 'e.g. Physicals due', max: 120 },
      body: { label: 'Message (optional)', placeholder: 'e.g. Turn in forms before your first practice.', max: 400 },
    },
    defaults: { icon: 'physical', pattern: 'none', background: 'team' },
    fixedAlign: 'left',
  },
  {
    id: 'game',
    name: 'Game Day',
    description: 'Us vs. them, with the date, time and place.',
    fields: {
      kicker: { label: 'Top label', placeholder: 'Game Day', max: 40 },
      title: { label: 'Team or sport (optional)', placeholder: 'e.g. Varsity Boys Basketball', max: 120 },
      home: { label: 'Us', placeholder: 'e.g. Raiders', max: 40, hint: 'Leave empty to use your facility name.' },
      away: { label: 'Opponent', placeholder: 'e.g. Wildcats', max: 40 },
      when: { label: 'When', placeholder: 'e.g. Fri, Dec 12 · 7:00 PM', max: 60 },
      where: { label: 'Where', placeholder: 'e.g. Raider Gym', max: 60 },
    },
    defaults: { icon: 'basketball', kicker: 'Game Day', logo: true, pattern: 'none', background: 'team' },
    fixedAlign: 'left',
  },
  {
    id: 'stat',
    name: 'Big Number',
    description: 'One huge number or score, with what it means.',
    fields: {
      kicker: { label: 'Small label above (optional)', placeholder: 'e.g. Girls Basketball', max: 40 },
      number: { label: 'The number', placeholder: 'e.g. 12-2', max: 12 },
      title: { label: 'What it means', placeholder: 'e.g. District record', max: 120 },
      body: { label: 'Message (optional)', placeholder: 'e.g. Come cheer them on Friday!', max: 400 },
    },
    defaults: { icon: 'trophy', pattern: 'dots', align: 'left', background: 'team' },
  },
  {
    id: 'countdown',
    name: 'Countdown',
    description: 'Counts the days to a big day, then hides itself after it.',
    fields: {
      kicker: { label: 'Small label above (optional)', placeholder: 'e.g. Playoffs', max: 40 },
      date: { label: 'The big day', max: 10 },
      title: { label: 'Counting down to', placeholder: 'e.g. District Championship', max: 120 },
      body: { label: 'Message (optional)', placeholder: 'e.g. Tickets on sale in the front office.', max: 400 },
    },
    defaults: { icon: 'hourglass', pattern: 'stripes', align: 'left', background: 'team' },
  },
  {
    id: 'quote',
    name: 'Quote',
    description: 'A quote or motto, with who said it.',
    fields: {
      body: { label: 'The quote', placeholder: 'e.g. Hard work beats talent when talent doesn’t work hard.', max: 400 },
      title: { label: 'Who said it (optional)', placeholder: 'e.g. Tim Notke', max: 120 },
    },
    defaults: { pattern: 'none', align: 'left', background: 'dark' },
    noIcon: true,
  },
  {
    id: 'poster',
    name: 'Poster',
    description: 'A photo filling the screen, with your headline over it.',
    fields: {
      kicker: { label: 'Small label above (optional)', placeholder: 'e.g. Senior Night', max: 40 },
      title: { label: 'Headline', placeholder: 'e.g. Thank you, seniors!', max: 120 },
      body: { label: 'Message (optional)', placeholder: 'e.g. Friday · 6:30 PM · Raider Stadium', max: 400 },
    },
    defaults: { pattern: 'none', align: 'left', background: 'photo', dim: 45 },
  },
];

export function templateInfo(id: unknown): TemplateInfo {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
}

export const BACKGROUNDS: { id: SlideBackground; name: string }[] = [
  { id: 'team', name: 'Team colors' },
  { id: 'dark', name: 'Dark' },
  { id: 'light', name: 'Light' },
  { id: 'accent', name: 'Highlight color' },
  { id: 'solid', name: 'Your color' },
  { id: 'photo', name: 'Photo' },
];

export const PATTERNS: { id: SlidePattern; name: string }[] = [
  { id: 'stripes', name: 'Stripes' },
  { id: 'lines', name: 'Pinstripes' },
  { id: 'dots', name: 'Dots' },
  { id: 'none', name: 'None' },
];

const HEX = /^#[0-9a-f]{6}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.indexOf(value as T) >= 0 ? (value as T) : fallback;
}

/** A design with every value checked and the template's defaults filled in. */
export interface Design {
  kicker: string;
  icon: string;
  logo: boolean;
  align: 'left' | 'center';
  bg: string;
  background: SlideBackground;
  bgColor: string;
  textColor: string;
  accentColor: string;
  dim: number;
  pattern: SlidePattern;
  font: HeadingFont | '';
  caps: boolean | null;
  home: string;
  away: string;
  when: string;
  where: string;
  number: string;
  date: string;
}

export function readDesign(raw: unknown, template: SlideTemplate | undefined): Design {
  const info = templateInfo(template);
  const given = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const d: Record<string, unknown> = { ...info.defaults, ...given };
  const dim = typeof d.dim === 'number' && Number.isFinite(d.dim) ? Math.round(d.dim) : 40;
  return {
    kicker: text(d.kicker, 40),
    icon: info.noIcon || !findIcon(d.icon) ? '' : (d.icon as string),
    logo: d.logo === true,
    align: info.fixedAlign ?? oneOf(d.align, ['left', 'center'] as const, 'left'),
    bg: typeof d.bg === 'string' && UUID.test(d.bg) ? d.bg : '',
    background: oneOf(d.background, ['team', 'solid', 'accent', 'light', 'dark', 'photo'] as const, 'team'),
    bgColor: typeof d.bg_color === 'string' && HEX.test(d.bg_color) ? d.bg_color : '',
    textColor: typeof d.text_color === 'string' && HEX.test(d.text_color) ? d.text_color : '',
    accentColor: typeof d.accent_color === 'string' && HEX.test(d.accent_color) ? d.accent_color : '',
    dim: Math.max(0, Math.min(90, dim)),
    pattern: oneOf(d.pattern, ['stripes', 'lines', 'dots', 'none'] as const, 'none'),
    font: HEADING_FONTS.some((f) => f.id === d.font) ? (d.font as HeadingFont) : '',
    caps: typeof d.caps === 'boolean' ? d.caps : null,
    home: text(d.home, 40),
    away: text(d.away, 40),
    when: text(d.when, 60),
    where: text(d.where, 60),
    number: text(d.number, 12),
    date: typeof d.date === 'string' && DATE.test(d.date) ? d.date : '',
  };
}

/** Days from today to the countdown day (0 = today, negative = it has passed), or null without a date. */
export function countdownDays(design: Pick<Design, 'date'>, today: string): number | null {
  return design.date ? daysBetween(today, design.date) : null;
}

/** True when a text slide has what it needs to be shown today. */
export function textSlideReady(item: { title: string; body: string; template?: SlideTemplate; design?: unknown }, today: string): boolean {
  const template = templateInfo(item.template).id;
  const d = readDesign(item.design, template);
  switch (template) {
    case 'game':
      return !!(d.away || item.title);
    case 'stat':
      return !!d.number;
    case 'countdown': {
      const days = countdownDays(d, today);
      return days !== null && days >= 0;
    }
    case 'quote':
      return !!item.body;
    default:
      return !!(item.title || item.body);
  }
}

/** The name the admin list shows for a text slide. */
export function textSlideName(item: { title: string; body: string; template?: SlideTemplate; design?: unknown }): string {
  const template = templateInfo(item.template);
  const d = readDesign(item.design, template.id);
  if (template.id === 'game' && d.away) return `${d.home || 'Game'} vs ${d.away}`;
  if (template.id === 'stat' && d.number) return `${d.number}${item.title ? ` · ${item.title}` : ''}`;
  if (template.id === 'quote' && item.body) return `“${item.body.length > 48 ? `${item.body.slice(0, 46)}…` : item.body}”`;
  return item.title || item.body.slice(0, 60) || template.name;
}
