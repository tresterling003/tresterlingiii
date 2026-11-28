import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";

export const METRIC_KINDS = ["weight", "waist", "chest", "arm", "thigh", "hips", "body_fat", "rhr", "hrv", "sleep_h", "steps", "vo2max", "active_kcal"] as const;
const schema = z.object({
  kind: z.enum(METRIC_KINDS),
  value: z.number().min(0).max(100000),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const POST = route(async (req, userId) => {
  const i = await body(req, schema);
  await db.query(
    `insert into metrics (user_id, kind, value, day, source) values ($1,$2,$3,$4,'manual')
     on conflict (user_id, kind, day, source) do update set value = excluded.value, created_at = now()`,
    [userId, i.kind, i.value, i.day],
  );
  return { ok: true };
});

const del = z.object({ kind: z.enum(METRIC_KINDS), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
export const DELETE = route(async (req, userId) => {
  const i = await body(req, del);
  await db.query("delete from metrics where user_id = $1 and kind = $2 and day = $3 and source = 'manual'", [userId, i.kind, i.day]);
  return { ok: true };
});
