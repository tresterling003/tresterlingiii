/**
 * Content Calendar data and date logic (plain functions, unit-tested).
 * Dates are local "YYYY-MM-DD" strings; times are optional "HH:MM".
 */
import type { Contract, IncomeEntry } from '@/tools/business-dashboard/model';

export const EVENT_TYPES = [
  { id: 'post', label: 'Post', color: '#DD4685' },
  { id: 'video', label: 'Video', color: '#E4572E' },
  { id: 'deadline', label: 'Deadline', color: '#D99A14' },
  { id: 'shoot', label: 'Shoot / session', color: '#17A398' },
  { id: 'meeting', label: 'Meeting', color: '#3778E0' },
  { id: 'other', label: 'Other', color: '#8257E6' },
] as const;
export type EventType = (typeof EVENT_TYPES)[number]['id'];
export const typeInfo = (t: EventType) => EVENT_TYPES.find((x) => x.id === t) ?? EVENT_TYPES[5];

export const STATUSES = ['idea', 'planned', 'in-progress', 'ready', 'done'] as const;
export type EventStatus = (typeof STATUSES)[number];
export const STATUS_LABELS: Record<EventStatus, string> = {
  idea: 'Idea',
  planned: 'Planned',
  'in-progress': 'In progress',
  ready: 'Ready',
  done: 'Done',
};

export const PLATFORMS = ['Instagram', 'TikTok', 'YouTube', 'X', 'Facebook', 'LinkedIn', 'Pinterest', 'Threads', 'Twitch', 'Blog', 'Newsletter', 'Other'];

export interface CalEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  type: EventType;
  status: EventStatus;
  platforms: string[];
  notes: string;
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: unknown): v is string => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);

export function readEvents(data: Record<string, unknown> | undefined): CalEvent[] {
  const items = Array.isArray(data?.items) ? (data.items as unknown[]) : [];
  return items
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .filter((x) => typeof x.id === 'string' && typeof x.title === 'string' && isDate(x.date))
    .map((x) => ({
      id: x.id as string,
      title: (x.title as string).slice(0, 160),
      date: x.date as string,
      time: isTime(x.time) ? x.time : '',
      type: EVENT_TYPES.some((t) => t.id === x.type) ? (x.type as EventType) : 'other',
      status: (STATUSES as readonly string[]).includes(x.status as string) ? (x.status as EventStatus) : 'planned',
      platforms: Array.isArray(x.platforms) ? (x.platforms as unknown[]).filter((p): p is string => typeof p === 'string' && PLATFORMS.includes(p)) : [],
      notes: typeof x.notes === 'string' ? x.notes.slice(0, 2000) : '',
    }));
}

// ---------- dates ----------
export const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const todayISO = () => toISO(new Date());
export const addDays = (s: string, n: number) => {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const daysBetween = (a: string, b: string) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);

/** Cells for a month view: whole weeks (Sunday first) covering the month. */
export function monthGrid(year: number, month0: number): { date: string; inMonth: boolean }[] {
  const first = new Date(year, month0, 1);
  const start = new Date(year, month0, 1 - first.getDay());
  const last = new Date(year, month0 + 1, 0);
  const cells = Math.ceil((first.getDay() + last.getDate()) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    return { date: toISO(d), inMonth: d.getMonth() === month0 };
  });
}

export const sortEvents = (a: CalEvent, b: CalEvent) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99') || a.title.localeCompare(b.title);

export function eventsByDate(events: CalEvent[]) {
  const map = new Map<string, CalEvent[]>();
  for (const e of [...events].sort(sortEvents)) map.set(e.date, [...(map.get(e.date) ?? []), e]);
  return map;
}

// ---------- combined "coming up" feed (calendar + business) ----------
export interface FeedItem {
  key: string;
  source: 'calendar' | 'payment' | 'contract';
  title: string;
  date: string;
  time: string;
  label: string;
  color: string;
  daysAway: number;
  overdue: boolean;
}

/**
 * What's due soon or overdue: unfinished calendar items, payments waiting with a due date, and
 * active contracts ending. Overdue first, then soonest. `days` is how far ahead to look.
 */
export function comingUp(
  { events = [], income = [], contracts = [] }: { events?: CalEvent[]; income?: IncomeEntry[]; contracts?: Contract[] },
  today = todayISO(),
  days = 14,
): FeedItem[] {
  const horizon = addDays(today, days);
  const items: FeedItem[] = [];
  for (const e of events) {
    if (e.status === 'done' || e.date > horizon || daysBetween(e.date, today) > 30) continue;
    const t = typeInfo(e.type);
    items.push({ key: `c-${e.id}`, source: 'calendar', title: e.title, date: e.date, time: e.time, label: t.label, color: t.color, daysAway: daysBetween(today, e.date), overdue: e.date < today });
  }
  for (const i of income) {
    if (i.status !== 'pending' || !i.dueDate || i.dueDate > horizon) continue;
    items.push({ key: `p-${i.id}`, source: 'payment', title: `Payment from ${i.client || 'client'}`, date: i.dueDate, time: '', label: 'Payment due', color: '#2FA866', daysAway: daysBetween(today, i.dueDate), overdue: i.dueDate < today });
  }
  for (const c of contracts) {
    if (!(c.status === 'signed' || c.status === 'sent') || !c.endDate || c.endDate > horizon || daysBetween(c.endDate, today) > 7) continue;
    items.push({ key: `k-${c.id}`, source: 'contract', title: `${c.title} ends`, date: c.endDate, time: '', label: 'Contract', color: '#4F7CAC', daysAway: daysBetween(today, c.endDate), overdue: false });
  }
  return items.sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99'));
}

/** Business dates shown on the calendar (read-only). */
export function businessDates(income: IncomeEntry[], contracts: Contract[]) {
  const out: { key: string; date: string; title: string; color: string; source: 'payment' | 'contract' }[] = [];
  for (const i of income) if (i.status === 'pending' && i.dueDate) out.push({ key: `p-${i.id}`, date: i.dueDate, title: `Payment due: ${i.client || 'client'}`, color: '#2FA866', source: 'payment' });
  for (const c of contracts)
    if (c.status !== 'cancelled' && c.endDate) out.push({ key: `k-${c.id}`, date: c.endDate, title: `${c.title} ends`, color: '#4F7CAC', source: 'contract' });
  return out;
}

export const relativeDay = (daysAway: number) =>
  daysAway === 0 ? 'Today' : daysAway === 1 ? 'Tomorrow' : daysAway === -1 ? 'Yesterday' : daysAway < 0 ? `${-daysAway} days ago` : `In ${daysAway} days`;

export const formatTime = (t: string) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};
