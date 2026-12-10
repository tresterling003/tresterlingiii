/* Everything the admin reads from and writes to Supabase, with plain-English errors. */
import { createClient, type PostgrestError } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from '../shared/env';
import type {
  Announcement,
  CalendarEvent,
  CalendarFeed,
  Category,
  DisplayPayloadResult,
  ItineraryItem,
  Media,
  PayloadEvent,
  Playlist,
  PlaylistItem,
  PushDevice,
  Scoreboard,
  Screen,
  ScreenStatus,
  Settings,
} from '../shared/types';

export const sb = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_KEY || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'lobbytv-admin-auth' },
});

export class FriendlyError extends Error {
  constructor(
    message: string,
    readonly tip?: string,
  ) {
    super(message);
  }
}

export function friendly(error: unknown): FriendlyError {
  if (error instanceof FriendlyError) return error;
  const raw = error as Partial<PostgrestError> & { message?: string; status?: number; name?: string };
  const message = String(raw?.message ?? error ?? '');
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(message) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return new FriendlyError("Couldn't reach the internet.", 'Check the Wi-Fi connection and try again.');
  }
  if (/JWT|token|not authenticated|session/i.test(message)) {
    return new FriendlyError('Your sign-in has expired.', 'Please sign out and sign in again.');
  }
  if (raw?.code === '42501' || /row-level security|permission denied/i.test(message)) {
    return new FriendlyError("This account isn't allowed to make changes.", 'Ask the owner to add your email to the admin list.');
  }
  if (raw?.code === '23514') return new FriendlyError('Something in the form is not allowed (too long or empty).', message);
  if (raw?.code === '22023') return new FriendlyError(message);
  if (/time zone/i.test(message)) return new FriendlyError('That time zone is not recognized.');
  return new FriendlyError('Something went wrong.', message || undefined);
}

function data<T>(result: { data: T | null; error: PostgrestError | null }): T {
  if (result.error) throw friendly(result.error);
  return result.data as T;
}

const NO_NULLS = { defaultToNull: false } as const;

/* ------------------------------------------------------------------ account */

export async function isAdmin(): Promise<boolean> {
  return Boolean(data(await sb.rpc('is_admin')));
}

/* ------------------------------------------------------------------- people */

export interface Person {
  email: string;
  added_at: string;
  joined: boolean;
  last_sign_in_at: string | null;
  invite_expires_at: string | null;
  is_you: boolean;
}

export async function listPeople(): Promise<Person[]> {
  return data(await sb.rpc('admin_people')) as Person[];
}

/** Adds the person (if new) and returns their invite link: it works once, for 7 days. */
export async function createInviteLink(email: string): Promise<string> {
  const code = data(await sb.rpc('create_invite', { p_email: email })) as string;
  return `${window.location.origin}/#/join/${code}`;
}

export async function removePerson(email: string): Promise<void> {
  data(await sb.rpc('remove_person', { p_email: email }));
}

export interface InviteInfo {
  status: 'ok' | 'used' | 'expired' | 'removed' | 'invalid';
  email?: string;
  has_account?: boolean;
}

export async function inviteInfo(code: string): Promise<InviteInfo> {
  if (!/^[0-9a-f]{40}$/.test(code)) return { status: 'invalid' };
  return data(await sb.rpc('invite_info', { p_code: code })) as InviteInfo;
}

/** Sets the password for an invite link (server side, /api/join). Returns the email to sign in with. */
export async function joinWithInvite(code: string, password: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch('/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, password }),
    });
  } catch (e) {
    throw friendly(e);
  }
  const body = (await response.json().catch(() => ({}))) as { email?: string; error?: string };
  if (!response.ok || !body.email) throw new FriendlyError(body.error || 'Lobby TV could not finish this. Please try again in a minute.');
  return body.email;
}

/* ----------------------------------------------------------------- settings */

export async function getSettings(): Promise<Settings> {
  return data(await sb.from('settings').select('*').eq('id', 1).single());
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const { id: _id, updated_at: _u, alert_started_at: _a, ...rest } = patch;
  void _id;
  void _u;
  void _a;
  return data(await sb.from('settings').update(rest).eq('id', 1).select().single());
}

/** "Turn all TVs on/off now", or back to the usual times ('auto'). Returns the settings. */
export async function tvPowerNow(state: 'on' | 'off' | 'auto'): Promise<Settings> {
  return data(await sb.rpc('tv_power_now', { p_state: state })) as Settings;
}

/* ------------------------------------------------------------------ screens */

export async function listScreens(): Promise<Screen[]> {
  return data(await sb.from('screens').select('*').order('created_at').order('name'));
}

export async function listScreenStatus(): Promise<ScreenStatus[]> {
  return data(await sb.from('screen_status').select('*'));
}

export async function createScreen(name: string, playlistId: string | null): Promise<Screen> {
  return data(await sb.from('screens').insert({ name, playlist_id: playlistId }, NO_NULLS).select().single());
}

export async function updateScreen(id: string, patch: Partial<Screen>): Promise<void> {
  data(await sb.from('screens').update(patch).eq('id', id));
}

export async function deleteScreen(id: string): Promise<void> {
  data(await sb.from('screens').delete().eq('id', id));
}

export async function restartScreen(id: string): Promise<void> {
  await updateScreen(id, { reload_requested_at: new Date().toISOString() });
}

/* ---------------------------------------------------------------- playlists */

export async function listPlaylists(): Promise<Playlist[]> {
  return data(await sb.from('playlists').select('*').order('created_at'));
}

export async function createPlaylist(name: string): Promise<Playlist> {
  return data(await sb.from('playlists').insert({ name }).select().single());
}

export async function renamePlaylist(id: string, name: string): Promise<void> {
  data(await sb.from('playlists').update({ name }).eq('id', id));
}

export async function deletePlaylist(id: string): Promise<void> {
  data(await sb.from('playlists').delete().eq('id', id));
}

export type SlideWithMedia = PlaylistItem & { media: Media | null };

export async function listSlides(playlistId: string): Promise<SlideWithMedia[]> {
  return data(
    await sb
      .from('playlist_items')
      .select('*, media(*)')
      .eq('playlist_id', playlistId)
      .order('position')
      .order('created_at'),
  ) as SlideWithMedia[];
}

export async function countSlides(): Promise<number> {
  const { count, error } = await sb.from('playlist_items').select('id', { count: 'exact', head: true });
  if (error) throw friendly(error);
  return count ?? 0;
}

export async function addSlides(playlistId: string, slides: Partial<PlaylistItem>[]): Promise<void> {
  if (slides.length === 0) return;
  const last = data(
    await sb.from('playlist_items').select('position').eq('playlist_id', playlistId).order('position', { ascending: false }).limit(1),
  ) as { position: number }[];
  let position = last.length ? last[0].position + 1 : 0;
  const rows = slides.map((slide) => ({ ...slide, playlist_id: playlistId, position: position++ }));
  data(await sb.from('playlist_items').insert(rows, NO_NULLS));
}

export async function updateSlide(id: string, patch: Partial<PlaylistItem>): Promise<void> {
  data(await sb.from('playlist_items').update(patch).eq('id', id));
}

export async function deleteSlide(id: string): Promise<void> {
  data(await sb.from('playlist_items').delete().eq('id', id));
}

export async function reorderSlides(ids: string[]): Promise<void> {
  data(await sb.rpc('reorder_playlist_items', { p_ids: ids }));
}

/* -------------------------------------------------------------------- media */

export async function listMedia(): Promise<Media[]> {
  return data(await sb.from('media').select('*').order('created_at', { ascending: false }));
}

export async function insertMedia(row: Omit<Media, 'id' | 'created_at'>): Promise<Media> {
  return data(await sb.from('media').insert(row, NO_NULLS).select().single());
}

/** How many slides use each media file (as the slide itself, or as a text slide's background). */
export async function mediaUsage(): Promise<Record<string, number>> {
  const rows = data(await sb.from('playlist_items').select('media_id, bg:design->>bg')) as { media_id: string | null; bg: string | null }[];
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const id = row.media_id || row.bg;
    if (id) counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

/** The calendar part of a TV's data, for previews of the schedule slide. */
export async function previewData(code: string): Promise<{ events: PayloadEvent[]; itinerary: ItineraryItem[] }> {
  const result = data(await sb.rpc('display_payload', { p_code: code })) as DisplayPayloadResult | null;
  if (!result || !result.found) return { events: [], itinerary: [] };
  return { events: result.events ?? [], itinerary: result.itinerary ?? [] };
}

export async function deleteMedia(media: Media): Promise<void> {
  data(await sb.from('media').delete().eq('id', media.id));
  const paths = [media.storage_path, media.thumb_path].filter(Boolean) as string[];
  await sb.storage.from('media').remove(paths); // best effort; the row is already gone
}

export async function removeFiles(paths: string[]): Promise<void> {
  if (paths.length) await sb.storage.from('media').remove(paths);
}

/* ----------------------------------------------------------------- calendar */

export async function listCategories(): Promise<Category[]> {
  return data(await sb.from('categories').select('*').order('sort_order').order('name'));
}

export async function saveCategory(category: Partial<Category> & { name: string; color: string }): Promise<void> {
  if (category.id) data(await sb.from('categories').update({ name: category.name, color: category.color }).eq('id', category.id));
  else data(await sb.from('categories').insert({ name: category.name, color: category.color, sort_order: 99 }, NO_NULLS));
}

export async function deleteCategory(id: string): Promise<void> {
  data(await sb.from('categories').delete().eq('id', id));
}

export async function listEvents(): Promise<CalendarEvent[]> {
  return data(await sb.from('events').select('*').order('event_date').order('start_time'));
}

export type EventDraft = Omit<CalendarEvent, 'id' | 'created_at'> & { id?: string };

export async function saveEvent(event: EventDraft): Promise<void> {
  const { id, ...row } = event;
  if (id) data(await sb.from('events').update(row).eq('id', id));
  else data(await sb.from('events').insert(row, NO_NULLS));
}

export async function deleteEvent(id: string): Promise<void> {
  data(await sb.from('events').delete().eq('id', id));
}

export async function skipOccurrence(event: CalendarEvent, date: string): Promise<void> {
  const skip = Array.from(new Set([...(event.skip_dates ?? []), date])).sort();
  data(await sb.from('events').update({ skip_dates: skip }).eq('id', event.id));
}

/* ---------------------------------------------------------------- itinerary */

export async function listItinerary(date: string): Promise<ItineraryItem[]> {
  return data(
    await sb.from('itinerary_items').select('*').eq('item_date', date).order('start_time', { nullsFirst: true }).order('created_at'),
  );
}

export async function saveItinerary(item: Omit<ItineraryItem, 'id' | 'created_at'> & { id?: string }): Promise<void> {
  const { id, ...row } = item;
  if (id) data(await sb.from('itinerary_items').update(row).eq('id', id));
  else data(await sb.from('itinerary_items').insert(row, NO_NULLS));
}

export async function deleteItinerary(id: string): Promise<void> {
  data(await sb.from('itinerary_items').delete().eq('id', id));
}

export async function clearItinerary(date: string): Promise<void> {
  data(await sb.from('itinerary_items').delete().eq('item_date', date));
}

export async function copyItinerary(fromDate: string, toDate: string): Promise<number> {
  const items = await listItinerary(fromDate);
  if (items.length === 0) return 0;
  const rows = items.map(({ start_time, end_time, title, location }) => ({ item_date: toDate, start_time, end_time, title, location }));
  data(await sb.from('itinerary_items').insert(rows, NO_NULLS));
  return rows.length;
}

/* ------------------------------------------------------------ announcements */

export async function listAnnouncements(): Promise<Announcement[]> {
  return data(await sb.from('announcements').select('*').order('position').order('created_at'));
}

export async function addAnnouncement(text: string): Promise<void> {
  const last = data(await sb.from('announcements').select('position').order('position', { ascending: false }).limit(1)) as {
    position: number;
  }[];
  data(await sb.from('announcements').insert({ text, position: last.length ? last[0].position + 1 : 0 }, NO_NULLS));
}

export async function updateAnnouncement(id: string, patch: Partial<Announcement>): Promise<void> {
  data(await sb.from('announcements').update(patch).eq('id', id));
}

export async function deleteAnnouncement(id: string): Promise<void> {
  data(await sb.from('announcements').delete().eq('id', id));
}

export async function reorderAnnouncements(ids: string[]): Promise<void> {
  data(await sb.rpc('reorder_announcements', { p_ids: ids }));
}

/* --------------------------------------------------------------- live score */

export async function getScoreboard(): Promise<Scoreboard> {
  return data(await sb.from('scoreboard').select('*').eq('id', 1).single());
}

export async function saveScoreboard(patch: Partial<Scoreboard>): Promise<Scoreboard> {
  const { id: _id, updated_at: _u, ...rest } = patch;
  void _id;
  void _u;
  return data(await sb.from('scoreboard').update(rest).eq('id', 1).select().single());
}

/** One tap on a score button. The database adds it, so two phones scoring at once never undo each other. */
export async function addPoints(side: 'home' | 'away', points: number): Promise<Scoreboard> {
  return data(await sb.rpc('score_add', { p_side: side, p_points: points }).single());
}

/* ------------------------------------------------- server functions (api/) */

/** Calls one of the website's own server functions as the signed-in person. */
async function serverCall<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data: session } = await sb.auth.getSession();
  let response: Response;
  try {
    response = await fetch(path, {
      method: init.method ?? 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(session.session ? { Authorization: `Bearer ${session.session.access_token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch (e) {
    throw friendly(e);
  }
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new FriendlyError(body.error || 'Lobby TV could not finish this. Please try again in a minute.');
  return body;
}

/* --------------------------------------------------------- notifications */

export async function pushPublicKey(): Promise<string> {
  return (await serverCall<{ publicKey: string }>('/api/push', { method: 'GET' })).publicKey;
}

export async function savePushDevice(sub: PushSubscriptionJSON, device: string): Promise<void> {
  data(await sb.rpc('push_subscribe', { p_endpoint: sub.endpoint, p_p256dh: sub.keys?.p256dh, p_auth: sub.keys?.auth, p_device: device }));
}

export async function listMyDevices(): Promise<PushDevice[]> {
  return data(await sb.from('push_subscriptions').select('id,endpoint,device,notify_screens,notify_weather,created_at,last_sent_at').order('created_at'));
}

export async function updateDevice(id: string, patch: Partial<Pick<PushDevice, 'notify_screens' | 'notify_weather'>>): Promise<void> {
  data(await sb.from('push_subscriptions').update(patch).eq('id', id));
}

export async function removeDevice(id: string): Promise<void> {
  data(await sb.from('push_subscriptions').delete().eq('id', id));
}

export async function sendTestNotification(): Promise<number> {
  return (await serverCall<{ sent: number }>('/api/push', { body: { action: 'test' } })).sent;
}

/* --------------------------------------------------------- calendar links */

export async function listFeeds(): Promise<CalendarFeed[]> {
  return data(await sb.from('calendar_feeds').select('*').order('created_at'));
}

export async function saveFeed(feed: Partial<CalendarFeed> & { name: string }): Promise<CalendarFeed> {
  const { id, last_synced_at: _s, last_error: _e, event_count: _c, created_at: _a, ...rest } = feed;
  void _s;
  void _e;
  void _c;
  void _a;
  if (id) return data(await sb.from('calendar_feeds').update(rest).eq('id', id).select().single());
  return data(await sb.from('calendar_feeds').insert(rest).select().single());
}

export async function deleteFeed(id: string): Promise<void> {
  data(await sb.from('calendar_feeds').delete().eq('id', id));
}

export interface FeedPreview {
  count: number;
  upcoming: { date: string; start: string | null; title: string; all_day: boolean }[];
}

export async function checkFeed(url: string): Promise<FeedPreview> {
  return serverCall<FeedPreview>('/api/calendar', { body: { action: 'check', url } });
}

export async function syncFeedNow(id: string): Promise<number> {
  return (await serverCall<{ count: number }>('/api/calendar', { body: { action: 'sync', id } })).count;
}
