/*
 * POST /api/calendar  (signed-in admins only)
 *   { action: 'check', url }  -> { count, upcoming: [...] }  look at a calendar link before saving it
 *   { action: 'sync', id }    -> { count } or { error }       bring one saved calendar up to date now
 */
import { FeedError, readFeed, syncFeed } from './_lib/calendar.js';
import { adminFromRequest, call, json, serverEnv } from './_lib/server.js';

export default {
  async fetch(request: Request): Promise<Response> {
    const env = serverEnv();
    if (!env) return json({ error: 'Calendar links are not set up on this website yet (its Supabase server settings are missing).' }, 503);
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, { Allow: 'POST' });
    try {
      const admin = await adminFromRequest(env, request);
      if (!admin) return json({ error: 'Please sign in again.' }, 401);
      const body = (await request.json().catch(() => ({}))) as { action?: string; url?: string; id?: string };
      const [settings] = await call<{ timezone: string }[]>(env, '/rest/v1/settings?select=timezone&id=eq.1');
      const timeZone = settings?.timezone || 'America/Chicago';

      if (body.action === 'check' && typeof body.url === 'string') {
        try {
          const events = await readFeed(body.url, timeZone);
          const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
          const upcoming = events.filter((e) => e.date >= today).slice(0, 5);
          return json({ count: events.length, upcoming });
        } catch (error) {
          if (error instanceof FeedError) return json({ error: error.message }, 422);
          throw error;
        }
      }

      if (body.action === 'sync' && typeof body.id === 'string' && /^[0-9a-f-]{36}$/i.test(body.id)) {
        const [feed] = await call<{ id: string; name: string; url: string }[]>(env, `/rest/v1/calendar_feeds?select=id,name,url&id=eq.${body.id}`);
        if (!feed) return json({ error: 'That calendar was removed.' }, 404);
        const result = await syncFeed(env, feed, timeZone);
        return json(result, result.error ? 422 : 200);
      }
      return json({ error: 'Unknown action.' }, 400);
    } catch (error) {
      console.error('[lobby-tv calendar] failed', error);
      return json({ error: 'Lobby TV could not finish this. Please try again in a minute.' }, 502);
    }
  },
};
