import { z } from "zod";
import { tx } from "@/lib/db";
import { body, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { getActiveProgram, findWorkout, schedule } from "@/lib/program-store";
import { skipReaction } from "@/lib/coach";
import { loadUser } from "@/lib/context";
import { addDays, todayIn } from "@/lib/dates";

const schema = z.object({
  key: z.string().max(40),
  reason: z.enum(["sick", "injury", "emergency", "recovery", "tired", "busy", "tomorrow", "other"]),
  excuse: z.string().max(500).optional(),
  moveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  moveTime: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
});

const LEGIT = new Set(["sick", "injury", "emergency", "recovery"]);

export const POST = route(async (req, userId) => {
  const i = await body(req, schema);
  const user = await loadUser(userId);
  const p = await getActiveProgram(userId);
  if (!p || !user) throw new AppError("no_program", "No active program.", 404);
  const found = findWorkout(p, i.key);
  if (!found) throw new AppError("not_found", "Workout not found.", 404);
  const s = (await schedule(userId, p)).find((x) => x.key === i.key)!;
  const today = todayIn(user.timezone);
  if (i.reason === "tomorrow") {
    if (!i.moveTime) throw new AppError("invalid", "Pick the exact time you'll do it. That's the deal.");
    i.moveTo = i.moveTo ?? addDays(today, 1);
    if (i.moveTo <= today) throw new AppError("invalid", "Pick a day after today.");
  }
  const tomorrows30 = await tx(async (d) => {
    await d.query(
      "insert into skips (user_id, program_id, workout_key, scheduled_date, reason, legit, excuse, moved_to) values ($1,$2,$3,$4,$5,$6,$7,$8)",
      [userId, p.id, i.key, s.date, i.reason, LEGIT.has(i.reason), i.excuse || null, i.moveTo ? `${i.moveTo} ${i.moveTime ?? "12:00"}` : null],
    );
    if (i.moveTo) {
      await d.query(
        `insert into moves (user_id, program_id, workout_key, new_date, new_time) values ($1,$2,$3,$4,$5)
         on conflict (user_id, program_id, workout_key) do update set new_date = excluded.new_date, new_time = excluded.new_time`,
        [userId, p.id, i.key, i.moveTo, i.moveTime ?? null],
      );
    }
    await d.query("delete from workout_logs where user_id = $1 and program_id = $2 and workout_key = $3 and status = 'in_progress'", [userId, p.id, i.key]);
    const r = await d.one<{ n: number }>("select count(*)::int as n from skips where user_id = $1 and reason = 'tomorrow' and created_at > now() - interval '30 days'", [userId]);
    return r?.n ?? 0;
  });
  return { ok: true, legit: LEGIT.has(i.reason), message: skipReaction(user.settings.level, i.reason, i.excuse ?? null, tomorrows30) };
});
