/*
 * Calendar logic shared by the admin and the TV: weekly repeats, "today's schedule"
 * (calendar events + itinerary entries for one day) and "what's on right now".
 */
import { addDays, dowOf, timeToMinutes } from './time';

export interface RepeatingEvent {
  event_date: string;
  all_day: boolean;
  start_time: string | null;
  end_time: string | null;
  repeat_weekly: boolean;
  repeat_days: number[];
  repeat_until: string | null;
  skip_dates: string[];
}

/** The weekdays a weekly event repeats on (defaults to the weekday of its first date). */
export function repeatDays(event: RepeatingEvent): number[] {
  return event.repeat_days && event.repeat_days.length > 0 ? event.repeat_days : [dowOf(event.event_date)];
}

export function occursOn(event: RepeatingEvent, date: string): boolean {
  if (!event.repeat_weekly) return event.event_date === date;
  if (date < event.event_date) return false;
  if (event.repeat_until && date > event.repeat_until) return false;
  if (event.skip_dates && event.skip_dates.includes(date)) return false;
  return repeatDays(event).includes(dowOf(date));
}

export interface Occurrence<E extends RepeatingEvent> {
  event: E;
  date: string;
  start: number | null;
  end: number | null;
  allDay: boolean;
}

export function compareTimes(a: { allDay: boolean; start: number | null }, b: { allDay: boolean; start: number | null }) {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return (a.start ?? -1) - (b.start ?? -1);
}

/** Every occurrence between two dates (inclusive), sorted by date then time. */
export function occurrencesBetween<E extends RepeatingEvent>(events: E[], from: string, to: string): Occurrence<E>[] {
  const result: Occurrence<E>[] = [];
  if (to < from) return result;
  for (let date = from, guard = 0; date <= to && guard < 800; date = addDays(date, 1), guard++) {
    for (const event of events) {
      if (!occursOn(event, date)) continue;
      result.push({
        event,
        date,
        start: event.all_day ? null : timeToMinutes(event.start_time),
        end: event.all_day ? null : timeToMinutes(event.end_time),
        allDay: event.all_day,
      });
    }
  }
  return result.sort((a, b) => (a.date === b.date ? compareTimes(a, b) : a.date < b.date ? -1 : 1));
}

/** Is a slide / announcement with optional start and end dates showing on this date? */
export function isActiveOn(item: { start_date: string | null; end_date: string | null }, date: string): boolean {
  if (item.start_date && date < item.start_date) return false;
  if (item.end_date && date > item.end_date) return false;
  return true;
}

/* ---------------- Today's schedule ---------------- */

export interface ScheduleRow {
  id: string;
  title: string;
  location: string;
  start: number | null;
  end: number | null;
  allDay: boolean;
  color: string | null;
  category: string | null;
  source: 'itinerary' | 'calendar';
}

export type RowStatus = 'allday' | 'past' | 'now' | 'upcoming';

export interface CalendarEventLike extends RepeatingEvent {
  id: string;
  title: string;
  location: string;
  category?: string | null;
  color?: string | null;
}

export interface ItineraryLike {
  id: string;
  item_date: string;
  start_time: string | null;
  end_time: string | null;
  title: string;
  location: string;
}

/** Calendar events + itinerary entries for one day, in time order. */
export function daySchedule(events: CalendarEventLike[], itinerary: ItineraryLike[], date: string): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  for (const item of itinerary) {
    if (item.item_date !== date) continue;
    const start = timeToMinutes(item.start_time);
    rows.push({
      id: `it-${item.id}`,
      title: item.title,
      location: item.location,
      start,
      end: timeToMinutes(item.end_time),
      allDay: start === null,
      color: null,
      category: null,
      source: 'itinerary',
    });
  }
  for (const occ of occurrencesBetween(events, date, date)) {
    rows.push({
      id: `ev-${occ.event.id}-${date}`,
      title: occ.event.title,
      location: occ.event.location,
      start: occ.start,
      end: occ.end,
      allDay: occ.allDay,
      color: occ.event.color ?? null,
      category: occ.event.category ?? null,
      source: 'calendar',
    });
  }
  return rows.sort(compareTimes);
}

/** When does a row stop being "now"? Its end time, else the next item's start, else one hour. */
export function effectiveEnd(rows: ScheduleRow[], index: number): number | null {
  const row = rows[index];
  if (row.allDay || row.start === null) return null;
  if (row.end !== null && row.end > row.start) return row.end;
  if (row.end !== null && row.end < row.start) return 24 * 60; // runs past midnight
  const next = rows.slice(index + 1).find((r) => !r.allDay && r.start !== null && r.start > row.start!);
  return next ? next.start! : row.start + 60;
}

export function rowStatuses(rows: ScheduleRow[], nowMinutes: number): RowStatus[] {
  return rows.map((row, index) => {
    if (row.allDay || row.start === null) return 'allday';
    const end = effectiveEnd(rows, index)!;
    if (nowMinutes >= end) return 'past';
    if (nowMinutes >= row.start) return 'now';
    return 'upcoming';
  });
}
