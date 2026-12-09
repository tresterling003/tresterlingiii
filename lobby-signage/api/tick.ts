/*
 * GET or POST /api/tick — the background check. The database calls it every minute (pg_cron;
 * scripts/vercel-db-setup.mjs sets that up). It needs no password: whoever calls it, it runs at
 * most once every 50 seconds and only does these safe things:
 *
 *   1. TVs: tells people's phones when a TV goes offline (no check-in for 5 minutes) or comes back.
 *   2. Weather: tells phones about a new weather warning for the weather place.
 *   3. Calendars: once an hour, brings the calendars that update themselves up to date.
 */
import { syncAllFeeds } from './_lib/calendar.js';
import { sendPush, type PushMessage } from './_lib/push.js';
import { call, clockTime, json, rpc, serverEnv, type ServerEnv } from './_lib/server.js';
import { fetchWarnings, warningText } from './_lib/weather.js';

interface Claim {
  calendar_due: boolean;
  timezone: string;
}

interface ScreenChange {
  screen: string;
  event: 'offline' | 'online';
  since: string;
}

/** One message per change; several at once become one message. */
export function screenMessages(changes: ScreenChange[], timeZone: string): PushMessage[] {
  const offline = changes.filter((c) => c.event === 'offline');
  const online = changes.filter((c) => c.event === 'online');
  const out: PushMessage[] = [];
  const time = (c: ScreenChange) => clockTime(Date.parse(c.since), timeZone);
  if (offline.length === 1) {
    out.push({
      title: `${offline[0].screen} is offline`,
      body: `No check-in since ${time(offline[0])}. Check that the TV is on and has Wi-Fi.`,
      url: '/#/tvs',
      tag: `tv-${offline[0].screen}`,
    });
  } else if (offline.length > 1) {
    out.push({
      title: `${offline.length} TVs are offline`,
      body: `${offline.map((c) => c.screen).join(', ')}. Check the Wi-Fi.`,
      url: '/#/tvs',
      tag: 'tv-many',
    });
  }
  if (online.length === 1) {
    out.push({
      title: `${online[0].screen} is back online`,
      body: 'It’s showing the slideshow again.',
      url: '/#/tvs',
      tag: `tv-${online[0].screen}`,
    });
  } else if (online.length > 1) {
    out.push({ title: `${online.length} TVs are back online`, body: online.map((c) => c.screen).join(', '), url: '/#/tvs', tag: 'tv-many' });
  }
  return out;
}

interface WeatherSettings {
  weather_alerts?: string;
  weather_lat: number | null;
  weather_lon: number | null;
}

async function weatherCheck(env: ServerEnv, timeZone: string, siteUrl: string, now: number): Promise<number> {
  const [settings] = await call<WeatherSettings[]>(env, '/rest/v1/settings?select=weather_alerts,weather_lat,weather_lon&id=eq.1');
  if (!settings || settings.weather_alerts === 'off' || settings.weather_lat === null || settings.weather_lon === null) return 0;
  const warnings = await fetchWarnings(settings.weather_lat, settings.weather_lon, now);
  const [state] = await call<{ weather_sent: string[] }[]>(env, '/rest/v1/background_state?select=weather_sent&id=eq.1');
  const sent = new Set(Array.isArray(state?.weather_sent) ? state.weather_sent : []);
  let count = 0;
  for (const w of warnings) {
    if (sent.has(w.key)) continue;
    const text = warningText(w, timeZone);
    count += await sendPush(env, 'weather', { ...text, url: '/#/messages', tag: `wx-${w.key}` }, siteUrl);
  }
  // Remember what is in effect now; a warning that ends and comes back later is new again.
  await call(env, '/rest/v1/background_state?id=eq.1', { method: 'PATCH', body: { weather_sent: warnings.map((w) => w.key) } });
  return count;
}

export async function handleTick(env: ServerEnv, siteUrl: string, now = Date.now()): Promise<Record<string, unknown>> {
  const claim = await rpc<Claim | null>(env, 'lobby_tick_claim');
  if (!claim) return { ran: false, reason: 'checked less than a minute ago' };
  const timeZone = claim.timezone || 'America/Chicago';
  const result: Record<string, unknown> = { ran: true };

  try {
    const changes = await rpc<ScreenChange[]>(env, 'lobby_screen_check');
    let sent = 0;
    for (const message of screenMessages(changes ?? [], timeZone)) sent += await sendPush(env, 'screens', message, siteUrl);
    result.screens = { changes: changes?.length ?? 0, sent };
  } catch (error) {
    console.error('[lobby-tv tick] TV check failed', error);
    result.screens = 'failed';
  }

  try {
    result.weather = await weatherCheck(env, timeZone, siteUrl, now);
  } catch (error) {
    console.warn('[lobby-tv tick] weather check failed', (error as Error).message);
    result.weather = 'failed';
  }

  if (claim.calendar_due) {
    try {
      await call(env, '/rest/v1/background_state?id=eq.1', { method: 'PATCH', body: { last_calendar_at: new Date(now).toISOString() } });
      result.calendars = await syncAllFeeds(env, timeZone, now);
    } catch (error) {
      console.error('[lobby-tv tick] calendar sync failed', error);
      result.calendars = 'failed';
    }
  }
  return result;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const env = serverEnv();
    if (!env) return json({ error: 'Supabase server settings are missing.' }, 503);
    try {
      return json(await handleTick(env, new URL(request.url).origin));
    } catch (error) {
      console.error('[lobby-tv tick] failed', error);
      return json({ error: 'The background check failed.' }, 500);
    }
  },
};
