import { describe, expect, it } from 'vitest';
import { DAY, TICK, calendar } from '../src/sim/clock';
import { make, body } from './helpers';

describe('time', () => {
  it('keeps a consistent calendar', () => {
    const c = calendar(0);
    expect([c.year, c.month, c.dayOfMonth, c.weekday, c.hour]).toEqual([1, 0, 1, 0, 0]);
    expect(calendar(336 * DAY).year).toBe(2);
    expect(calendar(4 * 28 * DAY).season).toBe('Spring');
    expect(calendar(11 * 28 * DAY).season).toBe('Winter');
  });
  it('does not depend on frame rate, and stops when paused', () => {
    const a = make(), b = make();
    for (let i = 0; i < 600; i++) a.advance(1 / 60);
    for (let i = 0; i < 900; i++) b.advance(1 / 90);
    expect(Math.abs(a.time - b.time)).toBeLessThanOrEqual(TICK);
    a.runUntil(Math.max(a.time, b.time)); b.runUntil(a.time);
    expect(body(a)).toBe(body(b));
    a.execute({ do: 'speed', speed: 0 });
    const t = a.time;
    a.advance(100);
    expect(a.time).toBe(t);
  });
});
