import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";

const schema = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });

export const POST = route(async (req, userId) => {
  const s = await body(req, schema);
  await db.query(
    "insert into push_subscriptions (endpoint, user_id, keys, user_agent) values ($1,$2,$3,$4) on conflict (endpoint) do update set user_id = excluded.user_id, keys = excluded.keys",
    [s.endpoint, userId, JSON.stringify(s.keys), req.headers.get("user-agent")?.slice(0, 200) ?? null],
  );
  return { ok: true };
});

export const DELETE = route(async (req, userId) => {
  const s = await body(req, z.object({ endpoint: z.string().max(1000) }));
  await db.query("delete from push_subscriptions where endpoint = $1 and user_id = $2", [s.endpoint, userId]);
  return { ok: true };
});
