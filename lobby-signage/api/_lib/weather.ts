/*
 * Weather warnings for phone notifications. The TVs show warnings themselves; this only tells
 * people's phones once per warning. Watches and advisories are not sent to phones.
 * (The same rules as src/shared/weather-alerts.ts, which the API can't import.)
 */
import { clockTime } from './server.js';

const TAKEOVER = /^(tornado warning|tornado emergency|extreme wind warning|flash flood emergency|storm surge warning|hurricane warning)$/i;

export interface PhoneWarning {
  key: string;
  event: string;
  ends: number | null;
  big: boolean;
}

/** Warnings in effect at a spot, from the National Weather Service. */
export async function fetchWarnings(lat: number, lon: number, now: number): Promise<PhoneWarning[]> {
  const point = `${Math.round(lat * 10_000) / 10_000},${Math.round(lon * 10_000) / 10_000}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let data: { features?: { properties?: Record<string, unknown> }[] };
  try {
    const response = await fetch(`https://api.weather.gov/alerts/active?point=${point}`, {
      headers: { Accept: 'application/geo+json', 'User-Agent': 'LobbyTV lobby signage (weather warnings)' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`weather service answered ${response.status}`);
    data = (await response.json()) as typeof data;
  } finally {
    clearTimeout(timer);
  }
  const out = new Map<string, PhoneWarning>();
  for (const f of data.features ?? []) {
    const p = f.properties ?? {};
    const event = typeof p.event === 'string' ? p.event.trim() : '';
    if (!event || p.status !== 'Actual' || p.messageType === 'Cancel') continue;
    const big = TAKEOVER.test(event) || p.severity === 'Extreme';
    if (!big && !/warning$/i.test(event)) continue;
    const endText = (p.ends || p.expires || '') as string;
    const ends = endText ? Date.parse(endText) : NaN;
    if (Number.isFinite(ends) && ends <= now) continue;
    const before = out.get(event.toLowerCase());
    const warning = { key: '', event, ends: Number.isFinite(ends) ? ends : null, big };
    if (!before || (warning.ends ?? Infinity) > (before.ends ?? Infinity)) out.set(event.toLowerCase(), warning);
  }
  // One message per kind of warning while it lasts; if it comes back after ending, a new message.
  return [...out.values()].map((w) => ({ ...w, key: w.event.toLowerCase() }));
}

export function warningText(w: PhoneWarning, timeZone: string): { title: string; body: string } {
  const until = w.ends ? ` until ${clockTime(w.ends, timeZone)}` : '';
  return {
    title: `${w.event}${until}`,
    body: w.big ? 'The TVs are showing the warning full screen.' : 'The TVs are showing it in a red bar over the slides.',
  };
}
