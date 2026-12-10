import { describe, expect, it } from 'vitest';
import { readPower } from '../../api/power';
import { localMoment, nextOn, powerDays, powerState, powerText, scheduledOn, whenText, type PowerSettings } from '../../src/shared/power';

const TZ = 'America/Chicago';
const base: PowerSettings = {
  timezone: TZ,
  tv_hours_on: true,
  tv_on_time: '06:30:00',
  tv_off_time: '22:00:00',
  tv_days: '0111110', // Monday to Friday
  tv_power_override: '',
  tv_override_until: null,
  alert_active: false,
  alert_text: '',
};
// Friday 11 December 2026, Chicago (UTC-6)
const at = (local: string) => Date.parse(`${local}-06:00`);

describe('TV power hours', () => {
  it('is on during the usual hours on the chosen days only', () => {
    expect(scheduledOn(base, at('2026-12-11T06:29:00'))).toBe(false);
    expect(scheduledOn(base, at('2026-12-11T06:30:00'))).toBe(true);
    expect(scheduledOn(base, at('2026-12-11T21:59:00'))).toBe(true);
    expect(scheduledOn(base, at('2026-12-11T22:00:00'))).toBe(false);
    expect(scheduledOn(base, at('2026-12-12T12:00:00'))).toBe(false); // Saturday
    expect(scheduledOn({ ...base, tv_hours_on: false }, at('2026-12-12T03:00:00'))).toBe(true);
  });

  it('finds the next on time, skipping the weekend', () => {
    expect(nextOn(base, at('2026-12-11T05:00:00'))).toBe(at('2026-12-11T06:30:00'));
    expect(nextOn(base, at('2026-12-11T22:30:00'))).toBe(at('2026-12-14T06:30:00'));
    expect(nextOn(base, at('2026-12-13T23:59:00'))).toBe(at('2026-12-14T06:30:00'));
    expect(nextOn({ ...base, tv_hours_on: false }, at('2026-12-11T22:30:00'))).toBeNull();
  });

  it('says when it changes next', () => {
    expect(powerState(base, null, at('2026-12-11T12:00:00'))).toEqual({ on: true, reason: 'schedule', until: at('2026-12-11T22:00:00') });
    expect(powerState(base, null, at('2026-12-11T23:00:00'))).toEqual({ on: false, reason: 'schedule', until: at('2026-12-14T06:30:00') });
    expect(powerState({ ...base, tv_hours_on: false }, null, at('2026-12-11T23:00:00'))).toEqual({ on: true, reason: 'always', until: null });
  });

  it('handles daylight saving time', () => {
    // Clocks go forward at 2 AM on Sunday 8 March 2026: 6:30 AM that morning is UTC-5.
    const s = { ...base, tv_days: '1111111' };
    expect(nextOn(s, at('2026-03-07T23:00:00'))).toBe(Date.parse('2026-03-08T06:30:00-05:00'));
    expect(localMoment(TZ, Date.parse('2026-11-01T00:30:00-05:00'), 0, 22 * 60)).toBe(Date.parse('2026-11-01T22:00:00-06:00'));
  });

  it('turned on or off from the website wins until its time is up', () => {
    const off = { ...base, tv_power_override: 'off' as const, tv_override_until: new Date(at('2026-12-14T06:30:00')).toISOString() };
    expect(powerState(off, null, at('2026-12-11T14:00:00'))).toEqual({ on: false, reason: 'override', until: at('2026-12-14T06:30:00') });
    expect(powerState(off, null, at('2026-12-14T07:00:00')).reason).toBe('schedule');

    const on = { ...base, tv_power_override: 'on' as const, tv_override_until: new Date(at('2026-12-12T22:00:00')).toISOString() };
    expect(powerState(on, null, at('2026-12-12T10:00:00'))).toMatchObject({ on: true, reason: 'override' });
    expect(powerState(on, null, at('2026-12-12T22:00:00'))).toMatchObject({ on: false, reason: 'schedule' });

    const forever = { ...base, tv_hours_on: false, tv_power_override: 'off' as const, tv_override_until: null };
    expect(powerState(forever, null, at('2026-12-11T12:00:00'))).toEqual({ on: false, reason: 'override', until: null });
  });

  it('an urgent alert or a live score keeps the TVs on', () => {
    const night = at('2026-12-11T23:00:00');
    expect(powerState({ ...base, alert_active: true, alert_text: 'Lockdown' }, null, night)).toMatchObject({ on: true, reason: 'alert' });
    expect(powerState({ ...base, alert_active: true, alert_text: '  ' }, null, night).on).toBe(false);

    const score = { updated_at: new Date(night - 60 * 60_000).toISOString() };
    expect(powerState(base, score, night)).toEqual({ on: true, reason: 'score', until: night + 3 * 60 * 60_000 });
    expect(powerState(base, { updated_at: new Date(night - 5 * 60 * 60_000).toISOString() }, night).on).toBe(false);
    // Turned off on purpose: the score doesn't turn them back on (an alert still does).
    const off = { ...base, tv_power_override: 'off' as const };
    expect(powerState(off, score, night).on).toBe(false);
    expect(powerState({ ...off, alert_active: true, alert_text: 'Lockdown' }, score, night).on).toBe(true);
  });

  it('treats missing or odd settings as "always on"', () => {
    const old = { timezone: TZ, alert_active: false, alert_text: '' } as PowerSettings;
    expect(powerState(old, null, at('2026-12-11T03:00:00'))).toEqual({ on: true, reason: 'always', until: null });
    expect(powerDays('0000000')).toEqual([true, true, true, true, true, true, true]);
    expect(powerDays('bad')).toHaveLength(7);
    expect(powerState({ ...base, tv_on_time: '23:00:00', tv_off_time: '01:00:00' }, null, at('2026-12-11T12:00:00')).on).toBe(true);
  });

  it('describes the state for the website', () => {
    const now = at('2026-12-11T12:00:00');
    expect(whenText(at('2026-12-11T22:00:00'), TZ, now)).toBe('10:00 PM');
    expect(whenText(at('2026-12-12T06:30:00'), TZ, now)).toBe('6:30 AM tomorrow');
    expect(whenText(at('2026-12-14T06:30:00'), TZ, now)).toBe('6:30 AM Monday');
    expect(powerText(powerState(base, null, now), base, now)).toBe('On · they turn off at 10:00 PM');
    const late = at('2026-12-11T23:00:00');
    expect(powerText(powerState(base, null, late), base, late)).toBe('Off until 6:30 AM Monday');
  });
});

describe('/api/power answer for the Fire TV app', () => {
  it('gives plain numbers the app can read', () => {
    expect(
      readPower({ found: true, on: false, reason: 'schedule', until: '2026-12-14T12:30:00+00:00', server_time: '2026-12-11T05:00:00Z' }),
    ).toEqual({
      found: true,
      on: false,
      reason: 'schedule',
      until_ms: Date.parse('2026-12-14T12:30:00Z'),
      server_ms: Date.parse('2026-12-11T05:00:00Z'),
    });
    expect(readPower({ found: true, on: true, reason: 'always', until: null, server_time: '2026-12-11T05:00:00Z' })).toMatchObject({
      on: true,
      until_ms: 0,
    });
    expect(readPower({ found: false })).toEqual({ found: false });
  });
});
