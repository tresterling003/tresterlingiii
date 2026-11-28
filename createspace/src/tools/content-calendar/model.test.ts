import { describe, expect, it } from 'vitest';
import type { Contract, IncomeEntry } from '@/tools/business-dashboard/model';
import { addDays, businessDates, comingUp, daysBetween, eventsByDate, monthGrid, readEvents, relativeDay, type CalEvent } from './model';

const ev = (o: Partial<CalEvent>): CalEvent => ({ id: Math.random().toString(36), title: 'E', date: '2026-12-01', time: '', type: 'post', status: 'planned', platforms: [], notes: '', ...o });

describe('dates', () => {
  it('builds whole weeks covering the month, Sunday first', () => {
    const nov = monthGrid(2026, 10); // November 2026 starts on a Sunday
    expect(nov[0]).toEqual({ date: '2026-11-01', inMonth: true });
    expect(nov.length % 7).toBe(0);
    expect(nov.filter((c) => c.inMonth)).toHaveLength(30);
    const dec = monthGrid(2026, 11); // Dec 1 2026 is a Tuesday
    expect(dec[0]).toEqual({ date: '2026-11-29', inMonth: false });
    expect(dec.at(-1)!.date).toBe('2027-01-02');
  });
  it('adds days across months and measures distance', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-11-28', '2026-12-05')).toBe(7);
    expect(relativeDay(0)).toBe('Today');
    expect(relativeDay(-3)).toBe('3 days ago');
  });
  it('groups and sorts events by day and time', () => {
    const m = eventsByDate([ev({ title: 'B', time: '15:00' }), ev({ title: 'A', time: '09:00' }), ev({ title: 'C' })]);
    expect(m.get('2026-12-01')!.map((e) => e.title)).toEqual(['A', 'B', 'C']);
  });
});

describe('coming up', () => {
  const today = '2026-11-28';
  it('combines calendar, payments and contracts; overdue first; skips done and far items', () => {
    const events = [
      ev({ title: 'Reel', date: '2026-11-30' }),
      ev({ title: 'Late deadline', date: '2026-11-25', type: 'deadline' }),
      ev({ title: 'Done one', date: '2026-11-29', status: 'done' }),
      ev({ title: 'Far', date: '2027-02-01' }),
    ];
    const income = [{ id: 'i', date: '2026-11-01', client: 'Acme', description: '', amountCents: 1, status: 'pending', dueDate: '2026-12-02' }] as IncomeEntry[];
    const contracts = [{ id: 'k', title: 'Brand', client: '', valueCents: 0, startDate: '', endDate: '2026-12-01', status: 'signed', notes: '' }] as Contract[];
    const feed = comingUp({ events, income, contracts }, today);
    expect(feed.map((f) => f.title)).toEqual(['Late deadline', 'Reel', 'Brand ends', 'Payment from Acme']);
    expect(feed[0].overdue).toBe(true);
    expect(feed[1].daysAway).toBe(2);
  });
  it('is empty with no data', () => {
    expect(comingUp({}, today)).toEqual([]);
  });
  it('lists business dates for the calendar', () => {
    const d = businessDates(
      [{ id: 'i', date: '', client: 'Zed', description: '', amountCents: 1, status: 'pending', dueDate: '2026-12-02' }] as IncomeEntry[],
      [{ id: 'k', title: 'Gig', client: '', valueCents: 0, startDate: '', endDate: '2026-12-09', status: 'cancelled', notes: '' }] as Contract[],
    );
    expect(d.map((x) => x.title)).toEqual(['Payment due: Zed']);
  });
});

describe('reading stored data', () => {
  it('ignores malformed entries and unknown values', () => {
    const e = readEvents({ items: [{ id: 'a', title: 'T', date: '2026-01-01', time: '9am', type: 'x', status: 'y', platforms: ['TikTok', 'Myspace'] }, { id: 'b', title: 'bad date', date: 'soon' }] });
    expect(e).toEqual([{ id: 'a', title: 'T', date: '2026-01-01', time: '', type: 'other', status: 'planned', platforms: ['TikTok'], notes: '' }]);
  });
});
