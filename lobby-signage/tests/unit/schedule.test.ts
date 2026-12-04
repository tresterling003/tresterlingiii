import { describe, expect, it } from 'vitest';
import { daySchedule, isActiveOn, occurrencesBetween, occursOn, rowStatuses, type CalendarEventLike } from '../../src/shared/schedule';
import { addDays, clockParts, dowOf, formatTimeRange, relativeDayLabel, zonedNow } from '../../src/shared/time';

const base: CalendarEventLike = {
  id: 'e1',
  title: 'U12 Practice',
  location: 'Court 2',
  event_date: '2026-12-01', // a Tuesday
  all_day: false,
  start_time: '17:00:00',
  end_time: '18:30:00',
  repeat_weekly: false,
  repeat_days: [],
  repeat_until: null,
  skip_dates: [],
};

describe('dates', () => {
  it('knows weekdays and adds days across months and years', () => {
    expect(dowOf('2026-12-01')).toBe(2);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('formats times the way people read them', () => {
    expect(clockParts(0)).toEqual({ time: '12:00', ampm: 'AM' });
    expect(clockParts(12 * 60 + 5)).toEqual({ time: '12:05', ampm: 'PM' });
    expect(formatTimeRange('09:00', '10:30')).toBe('9:00 – 10:30 AM');
    expect(formatTimeRange('11:00', '13:00')).toBe('11:00 AM – 1:00 PM');
    expect(formatTimeRange('18:00', null)).toBe('6:00 PM');
  });

  it('labels days relative to today', () => {
    expect(relativeDayLabel('2026-12-04', '2026-12-04')).toBe('Today');
    expect(relativeDayLabel('2026-12-05', '2026-12-04')).toBe('Tomorrow');
    expect(relativeDayLabel('2026-12-08', '2026-12-04')).toBe('Tuesday');
    expect(relativeDayLabel('2026-12-20', '2026-12-04')).toBe('Sun, Dec 20');
  });

  it('computes "today" in the facility time zone, not the device zone', () => {
    // 2026-12-05 03:30 UTC is still Dec 4 in Chicago (UTC-6) but Dec 5 in London.
    const at = Date.UTC(2026, 11, 5, 3, 30);
    expect(zonedNow('America/Chicago', at)).toMatchObject({ date: '2026-12-04', minutes: 21 * 60 + 30, dow: 5 });
    expect(zonedNow('Europe/London', at)).toMatchObject({ date: '2026-12-05', minutes: 3 * 60 + 30 });
  });
});

describe('weekly repeats', () => {
  const weekly = { ...base, repeat_weekly: true, repeat_days: [2, 4], repeat_until: '2026-12-31', skip_dates: ['2026-12-24'] };

  it('repeats on the chosen weekdays only', () => {
    expect(occursOn(weekly, '2026-12-01')).toBe(true); // Tue
    expect(occursOn(weekly, '2026-12-03')).toBe(true); // Thu
    expect(occursOn(weekly, '2026-12-02')).toBe(false); // Wed
  });

  it('does not run before the first date or after "until"', () => {
    expect(occursOn(weekly, '2026-11-26')).toBe(false);
    expect(occursOn(weekly, '2027-01-05')).toBe(false);
  });

  it('skips single days that were removed', () => {
    expect(occursOn(weekly, '2026-12-24')).toBe(false);
    expect(occursOn(weekly, '2026-12-22')).toBe(true);
  });

  it('defaults to the weekday of the first date', () => {
    const plain = { ...base, repeat_weekly: true };
    expect(occursOn(plain, '2026-12-08')).toBe(true);
    expect(occursOn(plain, '2026-12-09')).toBe(false);
  });

  it('lists occurrences in order', () => {
    const list = occurrencesBetween([weekly], '2026-12-01', '2026-12-10');
    expect(list.map((o) => o.date)).toEqual(['2026-12-01', '2026-12-03', '2026-12-08', '2026-12-10']);
  });
});

describe("today's schedule", () => {
  const events: CalendarEventLike[] = [
    { ...base, id: 'a', title: 'Varsity Game', start_time: '19:00', end_time: '21:00', event_date: '2026-12-04' },
    { ...base, id: 'b', title: 'Facility Open', all_day: true, start_time: null, end_time: null, event_date: '2026-12-04' },
  ];
  const itinerary = [
    { id: 'i1', item_date: '2026-12-04', start_time: '08:00', end_time: null, title: 'Doors open', location: '' },
    { id: 'i2', item_date: '2026-12-04', start_time: '09:00', end_time: '10:00', title: 'U10 Clinic', location: 'Field A' },
    { id: 'i3', item_date: '2026-12-05', start_time: '09:00', end_time: null, title: 'Tomorrow', location: '' },
  ];

  it('merges calendar and itinerary for the day, all-day first', () => {
    const rows = daySchedule(events, itinerary, '2026-12-04');
    expect(rows.map((r) => r.title)).toEqual(['Facility Open', 'Doors open', 'U10 Clinic', 'Varsity Game']);
  });

  it('marks what is happening now', () => {
    const rows = daySchedule(events, itinerary, '2026-12-04');
    expect(rowStatuses(rows, 8 * 60 + 30)).toEqual(['allday', 'now', 'upcoming', 'upcoming']);
    expect(rowStatuses(rows, 9 * 60 + 15)).toEqual(['allday', 'past', 'now', 'upcoming']);
    // "Doors open" has no end time, so it runs until the next item starts.
    expect(rowStatuses(rows, 10 * 60 + 30)).toEqual(['allday', 'past', 'past', 'upcoming']);
    expect(rowStatuses(rows, 22 * 60)).toEqual(['allday', 'past', 'past', 'past']);
  });

  it('honours slide start and end dates', () => {
    expect(isActiveOn({ start_date: '2026-12-10', end_date: '2026-12-12' }, '2026-12-09')).toBe(false);
    expect(isActiveOn({ start_date: '2026-12-10', end_date: '2026-12-12' }, '2026-12-12')).toBe(true);
    expect(isActiveOn({ start_date: null, end_date: '2026-12-12' }, '2026-12-13')).toBe(false);
    expect(isActiveOn({ start_date: null, end_date: null }, '2030-01-01')).toBe(true);
  });
});
