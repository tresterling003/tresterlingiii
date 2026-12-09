/*
 * Automatic weather warnings: picks what the TVs should show from the National Weather
 * Service's active alerts for the weather place.
 *
 *   takeover  the whole screen (tornado warning, extreme wind warning, anything "Extreme")
 *   warning   a red bar over the pictures (severe thunderstorm warning, flash flood warning…)
 *   watch     an amber bar (watches, advisories, statements), only when asked for
 */
import { formatTime, zonedNow } from './time';
import type { WeatherAlertMode } from './types';

export type AlertLevel = 'takeover' | 'warning' | 'watch';

export interface WeatherAlert {
  id: string;
  /** "Severe Thunderstorm Warning" */
  event: string;
  level: AlertLevel;
  /** What to do, short: "Take shelter now in a basement or an interior room." */
  advice: string;
  /** Counties, short: "Dallas, Kaufman". */
  area: string;
  /** When it ends (ms), or null if the weather service didn't say. */
  ends: number | null;
}

const TAKEOVER = /^(tornado warning|tornado emergency|extreme wind warning|flash flood emergency|storm surge warning|hurricane warning)$/i;
/** Routine products that are not worth a bar on a lobby TV. */
const SKIP = /^(hazardous weather outlook|test message|administrative message|child abduction emergency|air quality alert|short term forecast)$/i;

interface Props {
  id?: string;
  event?: string;
  status?: string;
  messageType?: string;
  severity?: string;
  areaDesc?: string;
  expires?: string;
  ends?: string | null;
  instruction?: string | null;
  headline?: string | null;
  parameters?: { NWSheadline?: string[] };
}

/** The first sentence or two, up to `max` characters. */
function shortAdvice(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  const sentences = flat.match(/[^.!]+[.!]+(\s|$)|[^.!]+$/g) ?? [flat];
  let out = sentences[0].trim();
  for (const next of sentences.slice(1)) {
    if ((out + ' ' + next.trim()).length > max) break;
    out = `${out} ${next.trim()}`;
  }
  return out.length > max ? `${out.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : out;
}

/** "Dallas, TX; Kaufman, TX; Rockwall, TX; Ellis, TX" -> "Dallas, Kaufman, Rockwall and 1 more" */
export function shortArea(areaDesc: string): string {
  const parts = areaDesc
    .split(';')
    .map((p) => p.replace(/,\s*[A-Z]{2}$/, '').trim())
    .filter(Boolean);
  if (parts.length <= 3) return parts.join(', ');
  return `${parts.slice(0, 3).join(', ')} and ${parts.length - 3} more`;
}

export function alertLevel(event: string, severity?: string): AlertLevel {
  if (TAKEOVER.test(event.trim()) || severity === 'Extreme') return 'takeover';
  return /warning$/i.test(event.trim()) ? 'warning' : 'watch';
}

const RANK: Record<AlertLevel, number> = { takeover: 0, warning: 1, watch: 2 };

/** The alerts to show, most serious first. */
export function readAlerts(data: unknown, mode: WeatherAlertMode, now: number): WeatherAlert[] {
  if (mode === 'off' || !data || typeof data !== 'object') return [];
  const features = (data as { features?: { properties?: Props }[] }).features;
  if (!Array.isArray(features)) return [];
  const byEvent = new Map<string, WeatherAlert>();
  for (const f of features) {
    const p = f?.properties;
    if (!p || typeof p.event !== 'string' || !p.event.trim()) continue;
    if (p.status !== 'Actual' || p.messageType === 'Cancel') continue;
    const event = p.event.trim();
    if (SKIP.test(event)) continue;
    const endText = p.ends || p.expires || '';
    const ends = endText ? Date.parse(endText) : NaN;
    if (Number.isFinite(ends) && ends <= now) continue;
    const level = alertLevel(event, p.severity);
    if (mode === 'warnings' && level === 'watch') continue;
    const alert: WeatherAlert = {
      id: String(p.id ?? event),
      event,
      level,
      advice: shortAdvice(p.instruction || p.parameters?.NWSheadline?.[0] || p.headline || '', 160),
      area: shortArea(p.areaDesc ?? ''),
      ends: Number.isFinite(ends) ? ends : null,
    };
    // The same warning is often sent several times (updates): keep the one that lasts longest.
    const before = byEvent.get(event.toLowerCase());
    if (!before || (alert.ends ?? Infinity) > (before.ends ?? Infinity)) byEvent.set(event.toLowerCase(), alert);
  }
  return [...byEvent.values()].sort((a, b) => RANK[a.level] - RANK[b.level] || (a.ends ?? Infinity) - (b.ends ?? Infinity));
}

/** Drops alerts that have ended (the TV checks every minute, even with no internet). */
export function stillActive(alerts: WeatherAlert[], now: number): WeatherAlert[] {
  return alerts.filter((a) => a.ends === null || a.ends > now);
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "until 7:45 PM", or "until Thu 6:00 AM" when it ends on another day; '' when unknown. */
export function untilLabel(ends: number | null, timeZone: string, now: number): string {
  if (ends === null) return '';
  const end = zonedNow(timeZone, ends);
  const today = zonedNow(timeZone, now);
  const day = end.date === today.date ? '' : `${DAYS[end.dow]} `;
  return `until ${day}${formatTime(end.minutes)}`;
}
