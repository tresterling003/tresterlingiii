/*
 * Phone notifications (web push). The signing keys are made the first time they are needed
 * and kept in the database where only the server key can read them, so there is nothing to
 * set up in Vercel.
 */
import webpush from 'web-push';
import { call, type ServerEnv } from './server.js';

export interface Vapid {
  publicKey: string;
  privateKey: string;
}

interface StateRow {
  vapid_public_key: string | null;
  vapid_private_key: string | null;
}

export async function getVapid(env: ServerEnv): Promise<Vapid> {
  const read = async () => (await call<StateRow[]>(env, '/rest/v1/background_state?select=vapid_public_key,vapid_private_key&id=eq.1'))[0];
  const row = await read();
  if (row?.vapid_public_key && row.vapid_private_key) return { publicKey: row.vapid_public_key, privateKey: row.vapid_private_key };
  const keys = webpush.generateVAPIDKeys();
  // Only fills empty keys, so two first-time calls at once can't end up with different keys.
  await call(env, '/rest/v1/background_state?id=eq.1&vapid_public_key=is.null', {
    method: 'PATCH',
    body: { vapid_public_key: keys.publicKey, vapid_private_key: keys.privateKey },
  });
  const saved = await read();
  if (!saved?.vapid_public_key || !saved.vapid_private_key) throw new Error('could not save the notification keys');
  return { publicKey: saved.vapid_public_key, privateKey: saved.vapid_private_key };
}

export interface PushMessage {
  title: string;
  body: string;
  /** Opens this page of the admin when tapped. */
  url?: string;
  /** A newer message with the same tag replaces the older one on the phone. */
  tag?: string;
}

interface Subscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
}

export type Audience = 'screens' | 'weather' | { userId: string };

/**
 * Who is sending, as push services want it: the site's https address. Apple's service refuses
 * anything else (plain http, localhost), so a test computer uses a placeholder.
 */
function vapidSubject(siteUrl: string): string {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production && /^[a-z0-9.-]+$/i.test(production)) return `https://${production}`;
  return /^https:\/\/(?!localhost\b|127\.)/.test(siteUrl) ? siteUrl : 'https://lobby-tv.example.com';
}

/** Sends to every device that wants this kind of message. Devices that are gone are removed. */
export async function sendPush(env: ServerEnv, audience: Audience, message: PushMessage, siteUrl: string): Promise<number> {
  const filter =
    audience === 'screens'
      ? 'notify_screens=is.true'
      : audience === 'weather'
        ? 'notify_weather=is.true'
        : `user_id=eq.${encodeURIComponent(audience.userId)}`;
  const subs = await call<Subscription[]>(env, `/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth_key&${filter}`);
  if (!subs.length) return 0;
  const vapid = await getVapid(env);
  const payload = JSON.stringify(message);
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth_key } }, payload, {
          vapidDetails: { subject: vapidSubject(siteUrl), publicKey: vapid.publicKey, privateKey: vapid.privateKey },
          TTL: 60 * 60,
          urgency: 'high',
          timeout: 10_000,
        });
        sent++;
        await call(env, `/rest/v1/push_subscriptions?id=eq.${s.id}`, { method: 'PATCH', body: { last_sent_at: new Date().toISOString() } });
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // The phone turned notifications off or the app was removed.
          await call(env, `/rest/v1/push_subscriptions?id=eq.${s.id}`, { method: 'DELETE' }).catch(() => undefined);
        } else {
          console.warn('[lobby-tv push] could not send', status ?? (error as Error).message);
        }
      }
    }),
  );
  return sent;
}
