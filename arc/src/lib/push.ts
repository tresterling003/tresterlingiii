import "server-only";
import webpush from "web-push";
import { db } from "./db";

let cached: { publicKey: string; privateKey: string } | null = null;

/** VAPID keys are generated once and stored in the database (no env var needed). */
export async function vapid() {
  if (cached) return cached;
  const row = await db.one<{ value: { publicKey: string; privateKey: string } }>("select value from config where key = 'vapid'");
  if (row) return (cached = row.value);
  const keys = webpush.generateVAPIDKeys();
  await db.query("insert into config (key, value) values ('vapid', $1) on conflict (key) do nothing", [JSON.stringify(keys)]);
  const again = await db.one<{ value: { publicKey: string; privateKey: string } }>("select value from config where key = 'vapid'");
  return (cached = again!.value);
}

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

export async function sendToUser(userId: string, payload: PushPayload, subject = "https://arc.app"): Promise<number> {
  const subs = await db.query<{ endpoint: string; keys: { p256dh: string; auth: string } }>("select endpoint, keys from push_subscriptions where user_id = $1", [userId]);
  if (!subs.length) return 0;
  const k = await vapid();
  let delivered = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), {
        vapidDetails: { subject, publicKey: k.publicKey, privateKey: k.privateKey },
        TTL: 60 * 60 * 3,
        urgency: "high",
      });
      delivered++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.query("delete from push_subscriptions where endpoint = $1", [s.endpoint]);
      else console.error("push failed", e?.statusCode, e?.body);
    }
  }
  return delivered;
}
