/* Calendars that update themselves: download a calendar link and bring its events into Lobby TV. */
import { feedUrl, parseIcs, type FeedEvent } from './ical.js';
import { call, dateIn, rpc, type ServerEnv } from './server.js';

const MAX_BYTES = 5 * 1024 * 1024;
const DAY_MS = 86_400_000;

export class FeedError extends Error {}

/** Refuses addresses inside a private network (the server must only fetch public calendars). */
function checkAddress(raw: string): URL {
  let url: URL;
  try {
    url = new URL(feedUrl(raw));
  } catch {
    throw new FeedError('That is not a web address. Copy the whole calendar link.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new FeedError('Use the calendar’s https:// or webcal:// link.');
  const host = url.hostname.toLowerCase();
  // Local tests only: lets the test suite serve a calendar file from this computer.
  if (process.env.LOBBY_ALLOW_LOCAL_CALENDARS === '1') return url;
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(host) ||
    host.includes(':')
  ) {
    throw new FeedError('That address is not on the public internet.');
  }
  return url;
}

/** Downloads and reads a calendar for the next year (and the past week). */
export async function readFeed(raw: string, timeZone: string, now = Date.now()): Promise<FeedEvent[]> {
  const url = checkAddress(raw);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  let text: string;
  try {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.5', 'User-Agent': 'LobbyTV calendar sync' },
        redirect: 'follow',
        signal: controller.signal,
      });
    } catch {
      throw new FeedError('Couldn’t reach that address. Check the link, or try again later.');
    }
    if (response.status === 401 || response.status === 403) {
      throw new FeedError('That calendar is private. Use its public or “secret” iCal link instead.');
    }
    if (response.status === 404) throw new FeedError('Nothing is at that link (404). The calendar may have moved; copy the link again.');
    if (!response.ok) throw new FeedError(`The calendar website answered with an error (${response.status}). Lobby TV will try again later.`);
    const size = Number(response.headers.get('content-length') || 0);
    if (size > MAX_BYTES) throw new FeedError('That calendar is too big (over 5 MB).');
    text = await response.text();
    if (text.length > MAX_BYTES) throw new FeedError('That calendar is too big (over 5 MB).');
  } finally {
    clearTimeout(timer);
  }
  if (!/BEGIN:VCALENDAR/i.test(text)) {
    throw new FeedError('That link opens a web page, not a calendar. Look for the “iCal”, “.ics” or “Subscribe” link.');
  }
  const today = dateIn(now, timeZone);
  const from = dateIn(Date.parse(`${today}T12:00:00Z`) - 7 * DAY_MS, 'UTC');
  const to = dateIn(Date.parse(`${today}T12:00:00Z`) + 365 * DAY_MS, 'UTC');
  return parseIcs(text, { timeZone, from, to, max: 1000 });
}

interface FeedRow {
  id: string;
  name: string;
  url: string;
}

/** Brings one calendar up to date. Returns the number of events, or the problem. */
export async function syncFeed(env: ServerEnv, feed: FeedRow, timeZone: string, now = Date.now()): Promise<{ count?: number; error?: string }> {
  try {
    const events = await readFeed(feed.url, timeZone, now);
    const count = await rpc<number>(env, 'lobby_feed_replace', { p_feed: feed.id, p_events: events, p_error: null });
    return { count };
  } catch (error) {
    const message = error instanceof FeedError ? error.message : 'Lobby TV couldn’t read this calendar. It will try again within the hour.';
    if (!(error instanceof FeedError)) console.warn('[lobby-tv calendar]', feed.id, (error as Error).message);
    await rpc(env, 'lobby_feed_replace', { p_feed: feed.id, p_events: [], p_error: message }).catch(() => undefined);
    return { error: message };
  }
}

export async function syncAllFeeds(env: ServerEnv, timeZone: string, now = Date.now()): Promise<number> {
  const feeds = await call<FeedRow[]>(env, '/rest/v1/calendar_feeds?select=id,name,url&enabled=is.true&order=created_at');
  for (const feed of feeds) await syncFeed(env, feed, timeZone, now);
  return feeds.length;
}
