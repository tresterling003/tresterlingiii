import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { getActiveProgram, findWorkout } from "@/lib/program-store";

const schema = z.object({ key: z.string().max(40), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{1,2}:\d{2}$/).nullable().optional() });

/** Reschedule a workout (planning ahead, not a skip). */
export const POST = route(async (req, userId) => {
  const i = await body(req, schema);
  const p = await getActiveProgram(userId);
  if (!p || !findWorkout(p, i.key)) throw new AppError("not_found", "Workout not found.", 404);
  await db.query(
    `insert into moves (user_id, program_id, workout_key, new_date, new_time) values ($1,$2,$3,$4,$5)
     on conflict (user_id, program_id, workout_key) do update set new_date = excluded.new_date, new_time = excluded.new_time`,
    [userId, p.id, i.key, i.date, i.time ?? null],
  );
  return { ok: true };
});
