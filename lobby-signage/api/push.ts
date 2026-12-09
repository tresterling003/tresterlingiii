/*
 * GET  /api/push                    -> { publicKey }   (phones need it to sign up for notifications)
 * POST /api/push { action: 'test' }  -> sends a test notification to the signed-in admin's devices
 */
import { getVapid, sendPush } from './_lib/push.js';
import { adminFromRequest, json, serverEnv } from './_lib/server.js';

export default {
  async fetch(request: Request): Promise<Response> {
    const env = serverEnv();
    if (!env) return json({ error: 'Notifications are not set up on this website yet (its Supabase server settings are missing).' }, 503);
    try {
      if (request.method === 'GET') return json({ publicKey: (await getVapid(env)).publicKey });
      if (request.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405, { Allow: 'GET, POST' });
      const admin = await adminFromRequest(env, request);
      if (!admin) return json({ error: 'Please sign in again.' }, 401);
      const body = (await request.json().catch(() => ({}))) as { action?: string };
      if (body.action !== 'test') return json({ error: 'Unknown action.' }, 400);
      const sent = await sendPush(
        env,
        { userId: admin.id },
        {
          title: 'Lobby TV notifications are on',
          body: 'You’ll hear from Lobby TV when a TV goes offline or a weather warning starts.',
          url: '/#/account',
          tag: 'test',
        },
        new URL(request.url).origin,
      );
      return json({ sent });
    } catch (error) {
      console.error('[lobby-tv push] failed', error);
      return json({ error: 'Lobby TV could not send that. Please try again in a minute.' }, 502);
    }
  },
};
