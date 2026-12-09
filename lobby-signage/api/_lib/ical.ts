/*
 * Reads an online calendar (iCalendar / .ics, the "subscribe" link that Google Calendar,
 * Outlook, Apple Calendar and most school and athletics schedule sites offer) and turns it
 * into Lobby TV events in the facility's time zone.
 *
 * Repeating events are written out one day at a time for the window asked for (daily, weekly,
 * monthly and yearly repeats, with skipped and moved days), so nothing has to be translated
 * into Lobby TV's own weekly-repeat model.
 */

export interface FeedEvent {
  /** Stable id for this occurrence: the calendar's UID plus the day. */
  uid: string;
  title: string;
  location: string;
  notes: string;
  /** "YYYY-MM-DD" in the facility's time zone */
  date: string;
  all_day: boolean;
  /** "HH:MM" or null */
  start: string | null;
  end: string | null;
}

export interface ParseOptions {
  /** The facility's time zone, e.g. "America/Chicago". */
  timeZone: string;
  /** First and last day to keep ("YYYY-MM-DD"). */
  from: string;
  to: string;
  /** Most events to return (the earliest are kept). */
  max?: number;
}

interface Prop {
  params: Record<string, string>;
  value: string;
}

type VEvent = Record<string, Prop[]>;

const DAY_MS = 86_400_000;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const WINDOWS_ZONES: Record<string, string> = {
  'eastern standard time': 'America/New_York',
  'central standard time': 'America/Chicago',
  'mountain standard time': 'America/Denver',
  'us mountain standard time': 'America/Phoenix',
  'pacific standard time': 'America/Los_Angeles',
  'alaskan standard time': 'America/Anchorage',
  'hawaiian standard time': 'Pacific/Honolulu',
  utc: 'UTC',
  'gmt standard time': 'Europe/London',
};

/* ------------------------------------------------------------------ reading */

function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

function parseLine(line: string): { name: string; prop: Prop } | null {
  // NAME;PARAM=VALUE;PARAM="QUOTED:VALUE":the value
  let i = 0;
  let quoted = false;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (c === ':' && !quoted) break;
  }
  if (i >= line.length) return null;
  const head = line.slice(0, i);
  const value = line.slice(i + 1);
  const parts = head.match(/(?:[^;"]+|"[^"]*")+/g) ?? [];
  const name = (parts.shift() ?? '').toUpperCase();
  const params: Record<string, string> = {};
  for (const p of parts) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return name ? { name, prop: { params, value } } : null;
}

function readEvents(text: string): VEvent[] {
  const lines = text
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n');
  const events: VEvent[] = [];
  let current: VEvent | null = null;
  let depth = 0; // nested blocks inside an event (alarms) are skipped
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line) continue;
    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      current = {};
      depth = 0;
      continue;
    }
    if (!current) continue;
    if (upper === 'END:VEVENT') {
      events.push(current);
      current = null;
      continue;
    }
    if (upper.startsWith('BEGIN:')) depth++;
    else if (upper.startsWith('END:')) depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const parsed = parseLine(line);
      if (parsed) (current[parsed.name] ??= []).push(parsed.prop);
    }
  }
  return events;
}

/* -------------------------------------------------------------- time zones */

function validZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function zoneFor(tzid: string | undefined, fallback: string): string {
  if (!tzid) return fallback;
  const name = tzid.trim();
  if (validZone(name)) return name;
  const mapped = WINDOWS_ZONES[name.toLowerCase()];
  if (mapped) return mapped;
  // "/mozilla.org/20050126_1/America/Chicago" and similar
  const m = /([A-Za-z]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?)$/.exec(name);
  if (m && validZone(m[1])) return m[1];
  return fallback;
}

const partsCache = new Map<string, Intl.DateTimeFormat>();
function zoneParts(zone: string, at: number): { y: number; m: number; d: number; h: number; mi: number } {
  let f = partsCache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    });
    partsCache.set(zone, f);
  }
  const parts = f.formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get('year'), m: get('month'), d: get('day'), h: get('hour') % 24, mi: get('minute') };
}

/** Wall-clock time in a zone (as if it were UTC) -> the real moment. */
function wallToInstant(wall: number, zone: string): number {
  const offset = (at: number) => {
    const p = zoneParts(zone, at);
    return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(at / 60_000) * 60_000;
  };
  let t = wall - offset(wall);
  t = wall - offset(t);
  return t;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (wall: number) => {
  const d = new Date(wall);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/* -------------------------------------------------------------- date values */

interface When {
  /** Midnight (UTC-based) of the day, in the event's own zone. */
  day: number;
  /** Minutes after midnight, or null for an all-day date. */
  minutes: number | null;
  /** The zone the wall time is in. */
  zone: string;
}

function parseWhen(prop: Prop | undefined, fallbackZone: string): When | null {
  if (!prop) return null;
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(prop.value.trim());
  if (!m) return null;
  const day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (!m[4] || prop.params.VALUE === 'DATE') return { day, minutes: null, zone: fallbackZone };
  const minutes = Number(m[4]) * 60 + Number(m[5]);
  if (m[7]) {
    // UTC: express it in the facility's zone so repeats keep their local time.
    const instant = day + minutes * 60_000;
    const p = zoneParts(fallbackZone, instant);
    return { day: Date.UTC(p.y, p.m - 1, p.d), minutes: p.h * 60 + p.mi, zone: fallbackZone };
  }
  return { day, minutes, zone: zoneFor(prop.params.TZID, fallbackZone) };
}

function parseDuration(value: string | undefined): number | null {
  if (!value) return null;
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value.trim());
  if (!m) return null;
  const ms = ((Number(m[2] || 0) * 7 + Number(m[3] || 0)) * 24 * 60 + Number(m[4] || 0) * 60 + Number(m[5] || 0)) * 60_000 + Number(m[6] || 0) * 1000;
  return m[1] === '-' ? -ms : ms;
}

/* --------------------------------------------------------------- repeating */

interface Rule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  count: number | null;
  until: number | null;
  untilIsDate: boolean;
  byDay: { n: number; dow: number }[];
  byMonthDay: number[];
  byMonth: number[];
}

function parseRule(value: string | undefined): Rule | null {
  if (!value) return null;
  const parts: Record<string, string> = {};
  for (const kv of value.split(';')) {
    const [k, v] = kv.split('=');
    if (k && v !== undefined) parts[k.toUpperCase()] = v.toUpperCase();
  }
  const freq = parts.FREQ as Rule['freq'];
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) return null;
  let until: number | null = null;
  let untilIsDate = false;
  if (parts.UNTIL) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?Z?)?$/.exec(parts.UNTIL);
    if (m) {
      untilIsDate = !m[4];
      until = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
    }
  }
  const byDay = (parts.BYDAY ?? '')
    .split(',')
    .map((d) => /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(d))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ n: m[1] ? Number(m[1]) : 0, dow: WEEKDAYS.indexOf(m[2]) }));
  const nums = (s: string | undefined) =>
    (s ?? '')
      .split(',')
      .map(Number)
      .filter((n) => Number.isInteger(n) && n !== 0);
  return {
    freq,
    interval: Math.max(1, Number(parts.INTERVAL) || 1),
    count: parts.COUNT ? Math.max(1, Number(parts.COUNT) || 1) : null,
    until,
    untilIsDate,
    byDay,
    byMonthDay: nums(parts.BYMONTHDAY),
    byMonth: nums(parts.BYMONTH),
  };
}

function daysInMonth(y: number, m0: number): number {
  return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
}

/** Does this day belong to the repeat? `day` and `start` are UTC midnights of wall dates. */
function matches(rule: Rule, start: number, day: number): boolean {
  const s = new Date(start);
  const d = new Date(day);
  const dow = d.getUTCDay();
  if (rule.byMonth.length && !rule.byMonth.includes(d.getUTCMonth() + 1)) return false;
  switch (rule.freq) {
    case 'DAILY':
      return Math.round((day - start) / DAY_MS) % rule.interval === 0 && (!rule.byDay.length || rule.byDay.some((b) => b.dow === dow));
    case 'WEEKLY': {
      const monday = (t: number) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY_MS;
      const weeks = Math.round((monday(day) - monday(start)) / (7 * DAY_MS));
      const days = rule.byDay.length ? rule.byDay.map((b) => b.dow) : [s.getUTCDay()];
      return weeks % rule.interval === 0 && days.includes(dow);
    }
    case 'MONTHLY': {
      const months = (d.getUTCFullYear() - s.getUTCFullYear()) * 12 + d.getUTCMonth() - s.getUTCMonth();
      if (months % rule.interval !== 0) return false;
      const dim = daysInMonth(d.getUTCFullYear(), d.getUTCMonth());
      const date = d.getUTCDate();
      if (rule.byMonthDay.length) return rule.byMonthDay.some((n) => (n > 0 ? n === date : dim + n + 1 === date));
      if (rule.byDay.length) {
        return rule.byDay.some((b) => {
          if (b.dow !== dow) return false;
          if (b.n === 0) return true;
          const nth = Math.ceil(date / 7);
          const fromEnd = Math.ceil((dim - date + 1) / 7);
          return b.n > 0 ? b.n === nth : -b.n === fromEnd;
        });
      }
      return date === s.getUTCDate();
    }
    case 'YEARLY': {
      const years = d.getUTCFullYear() - s.getUTCFullYear();
      if (years % rule.interval !== 0) return false;
      if (rule.byMonth.length) return d.getUTCDate() === s.getUTCDate();
      return d.getUTCMonth() === s.getUTCMonth() && d.getUTCDate() === s.getUTCDate();
    }
  }
}

/* -------------------------------------------------------------------- main */

function first(ev: VEvent, name: string): Prop | undefined {
  return ev[name]?.[0];
}

function textOf(ev: VEvent, name: string, max: number): string {
  const v = first(ev, name)?.value;
  return v ? unescapeText(v).replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Facility-zone date and "HH:MM" for a wall time in some zone. */
function toFacility(day: number, minutes: number, zone: string, facilityZone: string): { date: string; time: string; instant: number } {
  const instant = wallToInstant(day + minutes * 60_000, zone);
  const p = zoneParts(facilityZone, instant);
  return { date: `${p.y}-${pad(p.m)}-${pad(p.d)}`, time: `${pad(p.h)}:${pad(p.mi)}`, instant };
}

function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function parseIcs(text: string, opts: ParseOptions): FeedEvent[] {
  const zone = validZone(opts.timeZone) ? opts.timeZone : 'America/Chicago';
  const fromDay = Date.parse(`${opts.from}T00:00:00Z`);
  const toDay = Date.parse(`${opts.to}T00:00:00Z`);
  const max = opts.max ?? 1000;
  const all = readEvents(text);

  // Changed or cancelled single days of a repeating event, by UID and original day.
  const overrides = new Map<string, VEvent>();
  for (const ev of all) {
    const rid = parseWhen(first(ev, 'RECURRENCE-ID'), zone);
    const uid = first(ev, 'UID')?.value;
    if (rid && uid) overrides.set(`${uid}|${isoDay(rid.day)}`, ev);
  }

  const out: FeedEvent[] = [];
  const emit = (ev: VEvent, uidBase: string, start: When, durationMs: number | null) => {
    if (/^CANCELLED$/i.test(first(ev, 'STATUS')?.value ?? '')) return;
    const title = textOf(ev, 'SUMMARY', 120) || 'Event';
    const location = textOf(ev, 'LOCATION', 80);
    const notes = textOf(ev, 'DESCRIPTION', 400);
    if (start.minutes === null) {
      // All day, possibly several days (a tournament, a holiday break): one entry per day, up to a month.
      const days = Math.min(31, Math.max(1, Math.round((durationMs ?? DAY_MS) / DAY_MS)));
      for (let i = 0; i < days; i++) {
        const day = start.day + i * DAY_MS;
        if (day < fromDay || day > toDay) continue;
        const date = isoDay(day);
        out.push({ uid: `${uidBase}|${date}`, title, location, notes, date, all_day: true, start: null, end: null });
      }
      return;
    }
    const s = toFacility(start.day, start.minutes, start.zone, zone);
    const sDay = Date.parse(`${s.date}T00:00:00Z`);
    if (sDay < fromDay || sDay > toDay) return;
    let end: string | null = null;
    if (durationMs && durationMs > 0) {
      const p = zoneParts(zone, s.instant + durationMs);
      const endDate = `${p.y}-${pad(p.m)}-${pad(p.d)}`;
      if (endDate === s.date) end = `${pad(p.h)}:${pad(p.mi)}`;
    }
    out.push({ uid: `${uidBase}|${s.date}`, title, location, notes, date: s.date, all_day: false, start: s.time, end });
  };

  for (const ev of all) {
    if (first(ev, 'RECURRENCE-ID')) continue; // handled with the series
    const start = parseWhen(first(ev, 'DTSTART'), zone);
    if (!start) continue;
    const uid = first(ev, 'UID')?.value || hash(`${first(ev, 'SUMMARY')?.value}|${first(ev, 'DTSTART')?.value}`);
    const endWhen = parseWhen(first(ev, 'DTEND'), zone);
    let duration = parseDuration(first(ev, 'DURATION')?.value);
    if (duration === null && endWhen) {
      const a = start.day + (start.minutes ?? 0) * 60_000;
      const b = endWhen.day + (endWhen.minutes ?? 0) * 60_000;
      duration =
        start.minutes !== null && endWhen.minutes !== null && start.zone !== endWhen.zone
          ? wallToInstant(b, endWhen.zone) - wallToInstant(a, start.zone)
          : b - a;
    }
    const rule = parseRule(first(ev, 'RRULE')?.value);
    if (!rule) {
      emit(ev, uid, start, duration);
      continue;
    }

    const skipped = new Set<string>();
    for (const ex of ev.EXDATE ?? []) {
      for (const v of ex.value.split(',')) {
        const w = parseWhen({ params: ex.params, value: v }, zone);
        if (w) skipped.add(isoDay(w.day));
      }
    }
    const lastDay = toDay;
    let count = 0;
    for (let day = start.day; day <= lastDay; day += DAY_MS) {
      if (!matches(rule, start.day, day) && day !== start.day) continue;
      count++;
      if (rule.count !== null && count > rule.count) break;
      if (rule.until !== null) {
        const at = rule.untilIsDate ? day : wallToInstant(day + (start.minutes ?? 0) * 60_000, start.zone);
        if (at > rule.until) break;
      }
      const key = isoDay(day);
      if (skipped.has(key)) continue;
      const moved = overrides.get(`${uid}|${key}`);
      if (moved) {
        const mStart = parseWhen(first(moved, 'DTSTART'), zone);
        const mEnd = parseWhen(first(moved, 'DTEND'), zone);
        const mDuration =
          parseDuration(first(moved, 'DURATION')?.value) ??
          (mStart && mEnd ? mEnd.day + (mEnd.minutes ?? 0) * 60_000 - (mStart.day + (mStart.minutes ?? 0) * 60_000) : duration);
        if (mStart) emit({ ...ev, ...moved }, `${uid}|${key}`, mStart, mDuration);
        continue;
      }
      if (day < fromDay - 2 * DAY_MS) continue;
      emit(ev, uid, { ...start, day }, duration);
      if (out.length > max * 3) break;
    }
  }

  // The same id twice (a feed that lists an event twice) would clash: keep the first.
  const seen = new Set<string>();
  return out
    .filter((e) => (seen.has(e.uid) ? false : (seen.add(e.uid), true)))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start ?? '') < (b.start ?? '') ? -1 : 1))
    .slice(0, max);
}

/** webcal:// links are https:// links in disguise. */
export function feedUrl(raw: string): string {
  const url = raw.trim().replace(/^webcals?:\/\//i, 'https://');
  return url;
}
