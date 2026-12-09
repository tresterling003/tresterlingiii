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
  fields: Partial<
    Record<'kicker' | 'title' | 'body' | 'home' | 'away' | 'home_score' | 'away_score' | 'when' | 'where' | 'number' | 'date', TemplateField>
  >;
  defaults: SlideDesign;
  /** Set when the template has its own fixed alignment (then the choice is hidden). */
  fixedAlign?: 'left' | 'center';
  noIcon?: boolean;
  /** Has no pattern choice (the look is the template's own). */
  noPattern?: boolean;
  /** Uses a photo of its own (beside the text), whatever the background is. */
  sidePhoto?: boolean;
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
  {
    id: 'bigtype',
    name: 'Big Type',
    description: 'Giant words that fill the screen, campaign-poster style.',
    fields: {
      kicker: { label: 'Small label (optional)', placeholder: 'e.g. Raider Basketball', max: 40 },
      title: { label: 'The big words', placeholder: 'e.g. Pack the gym', max: 60, hint: 'Short works best. Each line, or each word, gets its own row.' },
      body: { label: 'Small print (optional)', placeholder: 'e.g. Friday · 7 PM · Wear blue', max: 160 },
    },
    defaults: { pattern: 'none', align: 'left', background: 'dark', caps: true },
    fixedAlign: 'left',
    noIcon: true,
    noPattern: true,
  },
  {
    id: 'spotlight',
    name: 'Spotlight',
    description: 'An athlete or coach: photo, name, number and what they did.',
    fields: {
      kicker: { label: 'Small label above', placeholder: 'Athlete of the Week', max: 40 },
      title: { label: 'Name', placeholder: 'e.g. Jordan Smith', max: 60 },
      number: { label: 'Jersey number (optional)', placeholder: 'e.g. 23', max: 4 },
      body: { label: 'What they did (optional)', placeholder: 'e.g. 31 points and 12 rebounds against Wilmer-Hutchins', max: 200 },
    },
    defaults: { kicker: 'Athlete of the Week', pattern: 'none', align: 'left', background: 'team' },
    fixedAlign: 'left',
    noIcon: true,
    noPattern: true,
    sidePhoto: true,
  },
  {
    id: 'score',
    name: 'Final Score',
    description: 'The result, scoreboard style, winner in bold.',
    fields: {
      kicker: { label: 'Top label', placeholder: 'Final', max: 40 },
      title: { label: 'Team or sport (optional)', placeholder: 'e.g. Varsity Girls Basketball', max: 120 },
      home: { label: 'Us', placeholder: 'e.g. Raiders', max: 40, hint: 'Leave empty to use your facility name.' },
      home_score: { label: 'Our score', placeholder: 'e.g. 56', max: 4 },
      away: { label: 'Opponent', placeholder: 'e.g. Wildcats', max: 40 },
      away_score: { label: 'Their score', placeholder: 'e.g. 48', max: 4 },
      when: { label: 'Note (optional)', placeholder: 'e.g. District opener · Dec 12', max: 60 },
    },
    defaults: { icon: 'trophy', kicker: 'Final', logo: true, pattern: 'none', align: 'left', background: 'dark' },
    fixedAlign: 'left',
    noPattern: true,
  },
  {
    id: 'minimal',
    name: 'Clean',
    description: 'Lots of space, one clear message. Calm and modern.',
    fields: {
      kicker: { label: 'Small label above (optional)', placeholder: 'e.g. New this season', max: 40 },
      title: { label: 'Headline', placeholder: 'e.g. Water bottle refill stations are here.', max: 120 },
      body: { label: 'Message (optional)', placeholder: 'e.g. By the north doors and in the weight room.', max: 300 },
    },
    defaults: { pattern: 'none', align: 'center', background: 'light', caps: false },
    fixedAlign: 'center',
    noPattern: true,
  },
  {
    id: 'scroll',
    name: 'Scrolling Text',
    description: 'Your words scroll up the screen like movie credits, or across it like a news crawl.',
    fields: {
      kicker: { label: 'Small label (optional)', placeholder: 'e.g. Congratulations', max: 40 },
      title: { label: 'Heading that stays put (optional)', placeholder: 'e.g. Fall Academic All-District', max: 120 },
    },
    defaults: { pattern: 'none', align: 'center', background: 'dark', scroll_dir: 'up', scroll_speed: 'normal' },
    noIcon: true,
    noPattern: true,
  },
  {
    id: 'records',
    name: 'Records Board',
    description: 'School records or any list in columns. Long lists scroll by themselves.',
    fields: {
      kicker: { label: 'Small label (optional)', placeholder: 'e.g. Raider Track & Field', max: 40 },
      title: { label: 'Heading', placeholder: 'e.g. School Records', max: 120 },
    },
    defaults: { pattern: 'none', align: 'left', background: 'dark', columns: ['Event', 'Record', 'Name', 'Year'], scroll_speed: 'normal' },
    fixedAlign: 'left',
    noIcon: true,
    noPattern: true,
  },
];

export const MAX_SCROLL_TEXT = 4000;
export const MAX_ROWS = 60;
export const MAX_CELL = 60;
export const COLUMN_COUNT = 4;
export const SCROLL_SPEEDS: { id: 'slow' | 'normal' | 'fast'; name: string }[] = [
  { id: 'slow', name: 'Slow' },
  { id: 'normal', name: 'Normal' },
  { id: 'fast', name: 'Fast' },
];

/** Reads a table from a spreadsheet paste (tabs) or a CSV file (commas, quotes allowed). */
export function parseTable(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const tabbed = text.indexOf('\t') >= 0;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === (tabbed ? '\t' : ',')) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ''));
}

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
  homeScore: string;
  awayScore: string;
  scrollText: string;
  scrollDir: 'up' | 'across';
  scrollSpeed: 'slow' | 'normal' | 'fast';
  columns: string[];
  rows: string[][];
}

function readColumns(value: unknown): string[] {
  const list = Array.isArray(value) ? value : [];
  const out: string[] = [];
  for (let i = 0; i < COLUMN_COUNT; i++) out.push(text(list[i], 24).trim());
  return out;
}

function readRows(value: unknown): string[][] {
  if (!Array.isArray(value)) return [];
  const out: string[][] = [];
  for (const raw of value) {
    if (out.length >= MAX_ROWS) break;
    if (!Array.isArray(raw)) continue;
    const row: string[] = [];
    for (let i = 0; i < COLUMN_COUNT; i++) row.push(text(raw[i], MAX_CELL).trim());
    if (row.some(Boolean)) out.push(row);
  }
  return out;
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
    pattern: info.noPattern ? 'none' : oneOf(d.pattern, ['stripes', 'lines', 'dots', 'none'] as const, 'none'),
    font: HEADING_FONTS.some((f) => f.id === d.font) ? (d.font as HeadingFont) : '',
    caps: typeof d.caps === 'boolean' ? d.caps : null,
    home: text(d.home, 40),
    away: text(d.away, 40),
    when: text(d.when, 60),
    where: text(d.where, 60),
    number: text(d.number, 12),
    date: typeof d.date === 'string' && DATE.test(d.date) ? d.date : '',
    homeScore: text(d.home_score, 4),
    awayScore: text(d.away_score, 4),
    scrollText: text(d.scroll_text, MAX_SCROLL_TEXT).replace(/\r\n?/g, '\n'),
    scrollDir: oneOf(d.scroll_dir, ['up', 'across'] as const, 'up'),
    scrollSpeed: oneOf(d.scroll_speed, ['slow', 'normal', 'fast'] as const, 'normal'),
    columns: readColumns(d.columns),
    rows: readRows(d.rows),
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
    case 'bigtype':
    case 'spotlight':
      return !!item.title;
    case 'score':
      return !!(d.away && d.homeScore && d.awayScore);
    case 'scroll':
      return !!d.scrollText.trim();
    case 'records':
      return d.rows.length > 0;
    default:
      return !!(item.title || item.body);
  }
}

/** The name the admin list shows for a text slide. */
export function textSlideName(item: { title: string; body: string; template?: SlideTemplate; design?: unknown }): string {
  const template = templateInfo(item.template);
  const d = readDesign(item.design, template.id);
  if (template.id === 'game' && d.away) return `${d.home || 'Game'} vs ${d.away}`;
  if (template.id === 'score' && d.away) return `${d.home || 'Final'} ${d.homeScore}–${d.awayScore} ${d.away}`;
  if (template.id === 'stat' && d.number) return `${d.number}${item.title ? ` · ${item.title}` : ''}`;
  if (template.id === 'scroll') return item.title || d.scrollText.trim().split('\n')[0].slice(0, 60) || template.name;
  if (template.id === 'records') return item.title || d.kicker || template.name;
  if (template.id === 'quote' && item.body) return `“${item.body.length > 48 ? `${item.body.slice(0, 46)}…` : item.body}”`;
  return item.title || item.body.slice(0, 60) || template.name;
}
