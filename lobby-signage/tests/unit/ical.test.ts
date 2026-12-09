import { describe, expect, it } from 'vitest';
import { feedUrl, parseIcs } from '../../api/_lib/ical';

const wrap = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events, 'END:VCALENDAR'].join('\r\n');
const ev = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');
const opts = { timeZone: 'America/Chicago', from: '2026-12-01', to: '2027-02-28' };

describe('parseIcs', () => {
  it('reads timed, UTC, all-day and folded events', () => {
    const text = wrap(
      ev(
        'UID:a1',
        'SUMMARY:Varsity Boys Basketball vs. Lakeside',
        'LOCATION:Main Gym\\, Sunnyvale HS',
        'DTSTART;TZID=America/Chicago:20261212T190000',
        'DTEND;TZID=America/Chicago:20261212T203000',
      ),
      ev('UID:a2', 'SUMMARY:Swim meet', 'DTSTART:20261215T233000Z', 'DURATION:PT2H'),
      ev('UID:a3', 'SUMMARY:Winter break', 'DTSTART;VALUE=DATE:20261221', 'DTEND;VALUE=DATE:20261224'),
      ev('UID:a4', 'SUMMARY:Long title that is', ' folded onto two lines', 'DTSTART:20261218T150000'),
      ev('UID:a5', 'SUMMARY:Too early', 'DTSTART:20261101T150000'),
    );
    const out = parseIcs(text, opts);
    expect(out.map((e) => [e.date, e.start, e.end, e.title])).toEqual([
      ['2026-12-12', '19:00', '20:30', 'Varsity Boys Basketball vs. Lakeside'],
      ['2026-12-15', '17:30', '19:30', 'Swim meet'],
      ['2026-12-18', '15:00', null, 'Long title that isfolded onto two lines'],
      ['2026-12-21', null, null, 'Winter break'],
      ['2026-12-22', null, null, 'Winter break'],
      ['2026-12-23', null, null, 'Winter break'],
    ]);
    expect(out[0].location).toBe('Main Gym, Sunnyvale HS');
    expect(out[3].all_day).toBe(true);
    expect(new Set(out.map((e) => e.uid)).size).toBe(out.length);
  });

  it('converts other time zones and Windows zone names', () => {
    const out = parseIcs(
      wrap(
        ev('UID:b1', 'SUMMARY:East coast', 'DTSTART;TZID=America/New_York:20261210T200000'),
        ev('UID:b2', 'SUMMARY:Outlook', 'DTSTART;TZID="Central Standard Time":20261211T180000'),
      ),
      opts,
    );
    expect(out.map((e) => [e.date, e.start])).toEqual([
      ['2026-12-10', '19:00'],
      ['2026-12-11', '18:00'],
    ]);
  });

  it('writes out weekly repeats with skipped and moved days, across a time change', () => {
    const text = wrap(
      ev(
        'UID:practice',
        'SUMMARY:Practice',
        'DTSTART;TZID=America/Chicago:20260302T160000',
        'DTEND;TZID=America/Chicago:20260302T173000',
        'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20260318T220000Z',
        'EXDATE;TZID=America/Chicago:20260304T160000',
      ),
      ev(
        'UID:practice',
        'RECURRENCE-ID;TZID=America/Chicago:20260311T160000',
        'SUMMARY:Practice (moved)',
        'DTSTART;TZID=America/Chicago:20260312T170000',
        'DTEND;TZID=America/Chicago:20260312T183000',
      ),
    );
    const out = parseIcs(text, { timeZone: 'America/Chicago', from: '2026-03-01', to: '2026-03-31' });
    expect(out.map((e) => [e.date, e.start, e.end, e.title])).toEqual([
      ['2026-03-02', '16:00', '17:30', 'Practice'],
      ['2026-03-09', '16:00', '17:30', 'Practice'],
      ['2026-03-12', '17:00', '18:30', 'Practice (moved)'],
      ['2026-03-16', '16:00', '17:30', 'Practice'],
      ['2026-03-18', '16:00', '17:30', 'Practice'],
    ]);
  });

  it('handles counts, monthly and daily repeats, and cancelled events', () => {
    const text = wrap(
      ev('UID:c1', 'SUMMARY:Booster club', 'DTSTART:20261201T180000', 'RRULE:FREQ=MONTHLY;BYDAY=1TU'),
      ev('UID:c2', 'SUMMARY:Camp', 'DTSTART;VALUE=DATE:20270102', 'RRULE:FREQ=DAILY;COUNT=3'),
      ev('UID:c3', 'SUMMARY:Cancelled game', 'STATUS:CANCELLED', 'DTSTART:20261205T180000'),
      ev('UID:c4', 'SUMMARY:Every other Friday', 'DTSTART:20261204T170000', 'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3'),
    );
    const out = parseIcs(text, opts);
    const by = (t: string) => out.filter((e) => e.title === t).map((e) => e.date);
    expect(by('Booster club')).toEqual(['2026-12-01', '2027-01-05', '2027-02-02']);
    expect(by('Camp')).toEqual(['2027-01-02', '2027-01-03', '2027-01-04']);
    expect(by('Cancelled game')).toEqual([]);
    expect(by('Every other Friday')).toEqual(['2026-12-04', '2026-12-18', '2027-01-01']);
  });

  it('keeps a long-running weekly series going in the window', () => {
    const out = parseIcs(wrap(ev('UID:d1', 'SUMMARY:Open gym', 'DTSTART:20200106T180000', 'RRULE:FREQ=WEEKLY')), { ...opts, to: '2026-12-31' });
    expect(out.map((e) => e.date)).toEqual(['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
  });

  it('turns webcal links into https', () => {
    expect(feedUrl(' webcal://example.com/cal.ics ')).toBe('https://example.com/cal.ics');
  });
});
