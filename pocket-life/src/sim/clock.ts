/**
 * World calendar. Time is a whole number of simulated seconds since the world began.
 * A year is 12 months of 28 days, so every month starts on a Monday.
 */
export const MINUTE = 60, HOUR = 3600, DAY = 86400, WEEK = 7 * DAY, MONTH = 28 * DAY, YEAR = 12 * MONTH;

/** One authoritative step. Every system advances by exactly this much, at every speed. */
export const TICK = 5;

/** Simulated seconds per real second for each speed setting. A normal day lasts 48 minutes. */
export const SPEEDS = [0, 30, 150, 900] as const;
export type SpeedIndex = 0 | 1 | 2 | 3;
export const SPEED_NAMES = ['Paused', 'Normal', 'Fast', 'Very fast'] as const;

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
export const SEASONS = ['Winter', 'Spring', 'Summer', 'Autumn'] as const;

export interface CalendarDate {
  year: number; month: number; dayOfMonth: number; weekday: number;
  hour: number; minute: number; day: number; hourF: number; season: (typeof SEASONS)[number];
}

export function calendar(t: number): CalendarDate {
  const day = Math.floor(t / DAY), s = t - day * DAY;
  const month = Math.floor((t % YEAR) / MONTH);
  return {
    year: Math.floor(t / YEAR) + 1, month, dayOfMonth: (day % 28) + 1, weekday: day % 7,
    hour: Math.floor(s / HOUR), minute: Math.floor((s % HOUR) / 60), day, hourF: s / HOUR,
    season: SEASONS[Math.floor(((month + 1) % 12) / 3)]!,
  };
}

export function formatTime(t: number): string {
  const c = calendar(t), h = c.hour % 12 || 12;
  return `${h}:${String(c.minute).padStart(2, '0')} ${c.hour < 12 ? 'am' : 'pm'}`;
}
export function formatDate(t: number): string {
  const c = calendar(t);
  return `${WEEKDAYS[c.weekday]} ${c.dayOfMonth} ${MONTHS[c.month]}, year ${c.year}`;
}
export const isDark = (hourF: number) => hourF < 6.3 || hourF > 18.8;
