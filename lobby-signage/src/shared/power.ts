/*
 * TV power hours: are the TVs on right now, and when does that change?
 * The same rules as lobby_private.tv_power() in the database (keep the two in step),
 * worked out on the TV itself so it keeps to the times with no internet.
 */
import { formatTime, timeToMinutes, zonedNow } from './time';
import type { Settings } from './types';
import { SCORE_STALE_MS } from './score';

export type PowerReason = 'always' | 'schedule' | 'override' | 'alert' | 'score';

export interface PowerState {
  on: boolean;
  reason: PowerReason;
  /** When this changes next (ms), if known. */
  until: number | null;
}

export type PowerSettings = Pick<
  Settings,
  'timezone' | 'tv_hours_on' | 'tv_on_time' | 'tv_off_time' | 'tv_days' | 'tv_power_override' | 'tv_override_until' | 'alert_active' | 'alert_text'
>;

export const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DEFAULT_ON = 6 * 60 + 30;
const DEFAULT_OFF = 22 * 60;

/** Which days the TVs come on: [Sunday ... Saturday]. Anything odd counts as every day. */
export function powerDays(days: string | null | undefined): boolean[] {
  if (!days || !/^[01]{7}$/.test(days) || days.indexOf('1') < 0) return [true, true, true, true, true, true, true];
  return days.split('').map((d) => d === '1');
}

export function daysText(days: boolean[]): string {
  return days.map((on) => (on ? '1' : '0')).join('');
}

/** The usual on and off times, in minutes after midnight. */
export function powerTimes(s: Pick<Settings, 'tv_on_time' | 'tv_off_time'>): { on: number; off: number } {
  const on = timeToMinutes(s.tv_on_time) ?? DEFAULT_ON;
  const off = timeToMinutes(s.tv_off_time) ?? DEFAULT_OFF;
  return off > on ? { on, off } : { on: DEFAULT_ON, off: DEFAULT_OFF };
}

/** The moment it is `minute` (after midnight) on the day `daysAhead` from now, in the facility's time zone. */
export function localMoment(timeZone: string, now: number, daysAhead: number, minute: number): number {
  const z = zonedNow(timeZone, now);
  let at = now - (now % 60_000) + (daysAhead * 1440 + minute - z.minutes) * 60_000;
  // Daylight saving time: if the clock reads differently on that day, move by the difference.
  let diff = zonedNow(timeZone, at).minutes - minute;
  if (diff > 720) diff -= 1440;
  if (diff < -720) diff += 1440;
  at -= diff * 60_000;
  return at;
}

/** True when the usual times say the TVs are on (always true with power hours off). */
export function scheduledOn(s: PowerSettings, now: number): boolean {
  if (!s.tv_hours_on) return true;
  const z = zonedNow(s.timezone, now);
  const { on, off } = powerTimes(s);
  return powerDays(s.tv_days)[z.dow] && z.minutes >= on && z.minutes < off;
}

/** When the usual times next turn the TVs on, after `now` (null with power hours off). */
export function nextOn(s: PowerSettings, now: number): number | null {
  if (!s.tv_hours_on) return null;
  const z = zonedNow(s.timezone, now);
  const days = powerDays(s.tv_days);
  const { on } = powerTimes(s);
  for (let i = 0; i <= 7; i++) {
    if (days[(z.dow + i) % 7] && (i > 0 || z.minutes < on)) return localMoment(s.timezone, now, i, on);
  }
  return null;
}

export function powerState(s: PowerSettings, score: { updated_at: string } | null | undefined, now: number): PowerState {
  const until = s.tv_override_until ? Date.parse(s.tv_override_until) : null;
  const override = (s.tv_power_override === 'on' || s.tv_power_override === 'off') && (until === null || until > now);
  let state: PowerState;
  if (override) {
    state = { on: s.tv_power_override === 'on', reason: 'override', until };
  } else if (s.tv_hours_on) {
    const on = scheduledOn(s, now);
    state = {
      on,
      reason: 'schedule',
      until: on ? localMoment(s.timezone, now, 0, powerTimes(s).off) : nextOn(s, now),
    };
  } else {
    state = { on: true, reason: 'always', until: null };
  }
  if (!state.on) {
    const scoreAt = score ? Date.parse(score.updated_at) : NaN;
    if (s.alert_active && (s.alert_text || '').trim()) return { on: true, reason: 'alert', until: null };
    if (!override && Number.isFinite(scoreAt) && now - scoreAt < SCORE_STALE_MS) {
      return { on: true, reason: 'score', until: scoreAt + SCORE_STALE_MS };
    }
  }
  return state;
}

/** "10:00 PM", "6:30 AM tomorrow", "6:30 AM Monday". */
export function whenText(at: number, timeZone: string, now: number): string {
  const day = zonedNow(timeZone, at);
  const today = zonedNow(timeZone, now);
  const time = formatTime(day.minutes);
  if (day.date === today.date) return time;
  const days = Math.round((Date.parse(day.date) - Date.parse(today.date)) / 86_400_000);
  if (days === 1) return `${time} tomorrow`;
  return `${time} ${DAY_NAMES[day.dow]}`;
}

/** For the website: "On · they turn off at 10:00 PM", "Off until 6:30 AM Monday". */
export function powerText(state: PowerState, s: PowerSettings, now: number): string {
  const when = state.until !== null ? whenText(state.until, s.timezone, now) : null;
  switch (state.reason) {
    case 'alert':
      return 'On for the urgent alert';
    case 'score':
      return 'On for the live score';
    case 'always':
      return 'On all the time';
    case 'override':
      if (state.on) return when ? `Turned on until ${when}` : 'Turned on';
      return when ? `Turned off until ${when}` : 'Turned off until you turn them on';
    default:
      if (state.on) return when ? `On · they turn off at ${when}` : 'On';
      return when ? `Off until ${when}` : 'Off';
  }
}
