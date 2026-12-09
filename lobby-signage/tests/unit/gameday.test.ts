import { describe, expect, it } from 'vitest';
import { screenMessages } from '../../api/tick';
import { MAX_ROWS, parseTable, readDesign, textSlideReady } from '../../src/shared/design';
import { qrAnim, qrParts, SPEED_FACTOR } from '../../src/shared/layers';
import { inningLabel, isScoreStale, leader, ordinal, parseInning, SCORE_STALE_MS, SPORT_RULES, SPORTS } from '../../src/shared/score';

describe('tables pasted for a records board', () => {
  it('reads a spreadsheet paste (tabs)', () => {
    expect(parseTable('Event\tRecord\tName\tYear\r\n100m\t10.41\tJ. Smith\t2019\n\n')).toEqual([
      ['Event', 'Record', 'Name', 'Year'],
      ['100m', '10.41', 'J. Smith', '2019'],
    ]);
  });

  it('reads a CSV file with quotes, commas and a byte-order mark', () => {
    expect(parseTable('﻿Event,Name\n"Shot put, 12 lb","Lee ""Big"" Ortiz"\n')).toEqual([
      ['Event', 'Name'],
      ['Shot put, 12 lb', 'Lee "Big" Ortiz'],
    ]);
  });

  it('keeps commas inside a tab-separated paste', () => {
    expect(parseTable('Mile\t4:21, school best\tR. Green')).toEqual([['Mile', '4:21, school best', 'R. Green']]);
  });
});

describe('scrolling text and records slides', () => {
  it('fills in defaults and ignores bad values', () => {
    const scroll = readDesign({ scroll_dir: 'sideways', scroll_speed: 'warp', scroll_text: 'Thanks\r\nto our sponsors' }, 'scroll');
    expect(scroll).toMatchObject({ scrollDir: 'up', scrollSpeed: 'normal', scrollText: 'Thanks\nto our sponsors' });
    expect(readDesign({ scroll_dir: 'across', scroll_speed: 'fast' }, 'scroll')).toMatchObject({ scrollDir: 'across', scrollSpeed: 'fast' });

    const records = readDesign({}, 'records');
    expect(records.columns).toEqual(['Event', 'Record', 'Name', 'Year']);
    expect(records.rows).toEqual([]);
  });

  it('keeps records rows tidy and limited', () => {
    const rows = Array.from({ length: MAX_ROWS + 10 }, (_, i) => [`Event ${i}`, 'x'.repeat(200), 7, null, 'extra']);
    const d = readDesign({ rows: [['', '', ''], 'not a row', ...rows] }, 'records');
    expect(d.rows).toHaveLength(MAX_ROWS);
    expect(d.rows[0]).toHaveLength(4);
    expect(d.rows[0][1].length).toBeLessThanOrEqual(60);
    expect(d.rows[0][2]).toBe('');
  });

  it('is only ready to show with something in it', () => {
    expect(textSlideReady({ title: '', body: '', template: 'scroll', design: {} }, '2026-12-09')).toBe(false);
    expect(textSlideReady({ title: '', body: '', template: 'scroll', design: { scroll_text: 'Go Raiders' } }, '2026-12-09')).toBe(true);
    expect(textSlideReady({ title: 'Records', body: '', template: 'records', design: {} }, '2026-12-09')).toBe(false);
    expect(textSlideReady({ title: 'Records', body: '', template: 'records', design: { rows: [['100m', '10.41']] } }, '2026-12-09')).toBe(true);
  });
});

describe('QR codes and text speed', () => {
  it('splits the web address from its caption', () => {
    expect(qrParts('\n  https://raiders.example/tickets  \nScan for\n\ntickets')).toEqual({
      url: 'https://raiders.example/tickets',
      caption: 'Scan for tickets',
    });
    expect(qrParts('   \n ')).toEqual({ url: '', caption: '' });
  });

  it('only uses animations that keep a QR code whole', () => {
    expect(qrAnim('type')).toBe('fade');
    expect(qrAnim('ticker')).toBe('fade');
    expect(qrAnim('zoom')).toBe('zoom');
    expect(qrAnim('glitch')).toBe('glitch');
  });

  it('has a speed for every choice', () => {
    expect(SPEED_FACTOR.slow).toBeLessThan(SPEED_FACTOR.normal);
    expect(SPEED_FACTOR.fast).toBeGreaterThan(SPEED_FACTOR.normal);
  });
});

describe('live score', () => {
  it('names periods and innings', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
    expect(inningLabel('Bot', 7)).toBe('Bot 7th');
    expect(parseInning('Top 3rd')).toEqual({ half: 'Top', inning: 3 });
    expect(parseInning('Q3')).toBeNull();
  });

  it('knows who is ahead', () => {
    expect(leader({ home_score: 3, away_score: 3 })).toBeNull();
    expect(leader({ home_score: 21, away_score: 14 })).toBe('home');
    expect(leader({ home_score: 0, away_score: 1 })).toBe('away');
  });

  it('hides a score nobody has touched for hours', () => {
    const now = Date.parse('2026-12-09T22:00:00Z');
    expect(isScoreStale({ updated_at: new Date(now - SCORE_STALE_MS - 1000).toISOString() }, now)).toBe(true);
    expect(isScoreStale({ updated_at: new Date(now - 60_000).toISOString() }, now)).toBe(false);
    expect(isScoreStale({ updated_at: 'not a date' }, now)).toBe(false);
  });

  it('has scoring buttons and periods for every sport', () => {
    for (const sport of SPORTS) {
      expect(SPORT_RULES[sport].points.length).toBeGreaterThan(0);
      expect(SPORT_RULES[sport].points.every((p) => p.points >= 1 && p.points <= 10)).toBe(true);
      expect(SPORT_RULES[sport].periods.length).toBeGreaterThan(0);
    }
  });
});

describe('TV offline notifications', () => {
  it('writes one message for one TV, with the local time', () => {
    const [msg] = screenMessages([{ screen: 'Front Lobby', event: 'offline', since: '2026-12-09T20:05:00Z' }], 'America/Chicago');
    expect(msg.title).toBe('Front Lobby is offline');
    expect(msg.body).toContain('2:05 PM');
    expect(msg.url).toBe('/#/tvs');
  });

  it('groups several TVs into one message each way', () => {
    const out = screenMessages(
      [
        { screen: 'Front Lobby', event: 'offline', since: '2026-12-09T20:05:00Z' },
        { screen: 'Gym Hallway', event: 'offline', since: '2026-12-09T20:06:00Z' },
        { screen: 'Weight Room', event: 'online', since: '2026-12-09T19:00:00Z' },
      ],
      'America/Chicago',
    );
    expect(out.map((m) => m.title)).toEqual(['2 TVs are offline', 'Weight Room is back online']);
    expect(out[0].body).toContain('Front Lobby, Gym Hallway');
    expect(screenMessages([], 'America/Chicago')).toEqual([]);
  });
});
