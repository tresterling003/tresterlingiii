import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";

const s15 = z.number().int().min(1).max(5).nullable().optional();
const schema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sleepH: z.number().min(0).max(14).nullable().optional(),
  sleepQuality: s15,
  soreness: s15,
  energy: s15,
  stress: s15,
  pain: z.string().max(300).nullable().optional(),
});

export const POST = route(async (req, userId) => {
  const i = await body(req, schema);
  await db.query(
    `insert into checkins (user_id, day, sleep_h, sleep_quality, soreness, energy, stress, pain) values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (user_id, day) do update set sleep_h = excluded.sleep_h, sleep_quality = excluded.sleep_quality,
       soreness = excluded.soreness, energy = excluded.energy, stress = excluded.stress, pain = excluded.pain`,
    [userId, i.day, i.sleepH ?? null, i.sleepQuality ?? null, i.soreness ?? null, i.energy ?? null, i.stress ?? null, i.pain || null],
  );
  return { ok: true };
});
