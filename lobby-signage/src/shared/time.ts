/*
 * Date and time helpers. Dates are plain "YYYY-MM-DD" strings and times are minutes
 * since midnight, always in the facility's time zone (settings.timezone), so the TV
 * and the admin agree on what "today" and "now" mean no matter where they run.
 */

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatters.get(timeZone);
  if (!formatter) {
    const options: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    };
    try {
      formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone });
    } catch {
      formatter = new Intl.DateTimeFormat('en-US', options); // unknown zone: fall back to the device's zone
    }
    partsFormatters.set(timeZone, formatter);
  }
  return formatter;
}

export interface ZonedNow {
  /** "YYYY-MM-DD" in the facility's time zone */
  date: string;
  /** minutes since midnight */
  minutes: number;
  seconds: number;
  /** 0 = Sunday ... 6 = Saturday */
  dow: number;
}

export function zonedNow(timeZone: string, at: number = Date.now()): ZonedNow {
  const parts = partsFormatter(timeZone).formatToParts(new Date(at));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  let hour = Number(get('hour'));
  if (hour === 24) hour = 0; // some engines print midnight as 24:00
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  return { date, minutes: hour * 60 + Number(get('minute')), seconds: Number(get('second')), dow: dowOf(date) };
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(0);
    return true;
  } catch {
    return false;
  }
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
  } catch {
    return 'America/New_York';
  }
}

/* ---------------- calendar-date arithmetic on "YYYY-MM-DD" strings ---------------- */

export function parseISODate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function toISODate(value: Date): string {
  const y = value.getUTCFullYear();
  const m = String(value.getUTCMonth() + 1).padStart(2, '0');
  const d = String(value.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: string, days: number): string {
  const value = parseISODate(date);
  value.setUTCDate(value.getUTCDate() + days);
  return toISODate(value);
}

export function dowOf(date: string): number {
  return parseISODate(date).getUTCDay();
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86_400_000);
}

/** "HH:MM" or "HH:MM:SS" -> minutes since midnight */
export function timeToMinutes(time: string | null | undefined): number | null {
  if (!time) return null;
  const [h, m] = time.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

/** minutes -> "HH:MM" (for <input type="time">) */
export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/* ---------------- formatting (US style, 12-hour clock) ---------------- */

export function clockParts(minutes: number): { time: string; ampm: string } {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { time: `${h12}:${String(m).padStart(2, '0')}`, ampm: h24 < 12 ? 'AM' : 'PM' };
}

export function formatTime(value: string | number | null | undefined): string {
  const minutes = typeof value === 'number' ? value : timeToMinutes(value ?? null);
  if (minutes === null) return '';
  const { time, ampm } = clockParts(minutes);
  return `${time} ${ampm}`;
}

/** "9:00 – 10:30 AM", "11:00 AM – 1:00 PM", or just "9:00 AM" */
export function formatTimeRange(start: string | number | null, end: string | number | null): string {
  const s = typeof start === 'number' ? start : timeToMinutes(start);
  const e = typeof end === 'number' ? end : timeToMinutes(end);
  if (s === null) return '';
  if (e === null || e === s) return formatTime(s);
  const a = clockParts(s);
  const b = clockParts(e);
  return a.ampm === b.ampm ? `${a.time} – ${b.time} ${b.ampm}` : `${a.time} ${a.ampm} – ${b.time} ${b.ampm}`;
}

const longDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
const shortDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
const weekdayLong = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' });
const weekdayShort = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' });
const monthDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const monthYear = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });

/** "Friday, December 4" */
export const formatDateLong = (date: string) => longDate.format(parseISODate(date));
/** "Fri, Dec 4" */
export const formatDateShort = (date: string) => shortDate.format(parseISODate(date));
/** "Friday" */
export const formatWeekday = (date: string) => weekdayLong.format(parseISODate(date));
/** "Fri" */
export const formatWeekdayShort = (date: string) => weekdayShort.format(parseISODate(date));
/** "Dec 4" */
export const formatMonthDay = (date: string) => monthDay.format(parseISODate(date));
/** "December 2026" */
export const formatMonthYear = (date: string) => monthYear.format(parseISODate(date));

/** "Today", "Tomorrow", "Saturday" (this week) or "Sat, Dec 12" */
export function relativeDayLabel(date: string, today: string): string {
  const diff = daysBetween(today, date);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return formatWeekday(date);
  return formatDateShort(date);
}

/** "just now", "5 min ago", "3 hours ago", "2 days ago" */
export function timeAgo(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return 'never';
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}
