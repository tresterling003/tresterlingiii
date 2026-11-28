import { z } from "zod";
import { db, tx } from "@/lib/db";
import { body, route } from "@/lib/api";
import { getActiveProgram, findWorkout, schedule } from "@/lib/program-store";
import { AppError } from "@/lib/errors";
import { loadUser } from "@/lib/context";
import { todayIn } from "@/lib/dates";

const schema = z.object({ key: z.string().max(40), minimum: z.boolean().optional(), again: z.boolean().optional() });

export const POST = route(async (req, userId) => {
  const { key, minimum, again } = await body(req, schema);
  const user = await loadUser(userId);
  const p = await getActiveProgram(userId);
  if (!p || !user) throw new AppError("no_program", "No active program.", 404);
  const found = findWorkout(p, key);
  if (!found) throw new AppError("not_found", "Workout not found.", 404);
  const sched = (await schedule(userId, p)).find((s) => s.key === key);
  const date = sched?.date ?? todayIn(user.timezone);
  return tx(async (d) => {
    const existing = await d.one<{ id: string; status: string }>(
      "select id, status from workout_logs where user_id = $1 and program_id = $2 and workout_key = $3 and status <> 'skipped'",
      [userId, p.id, key],
    );
    if (existing && existing.status === "in_progress") return { logId: existing.id, resumed: true };
    if (existing && existing.status === "completed" && !again) return { logId: existing.id, completed: true };
    if (existing && again) {
      // Repeat a completed workout: keep history by re-keying the old log.
      await d.query("update workout_logs set workout_key = workout_key || ':' || to_char(completed_at, 'YYYYMMDDHH24MISS') where id = $1", [existing.id]);
    }
    // A logged skip for today is replaced by actually training.
    await d.query("delete from skips where user_id = $1 and workout_key = $2 and scheduled_date = $3 and reason <> 'tomorrow'", [userId, key, date]);
    const row = await d.one<{ id: string }>(
      "insert into workout_logs (user_id, program_id, workout_key, title, scheduled_date, minimum) values ($1,$2,$3,$4,$5,$6) returning id",
      [userId, p.id, key, found.workout.title, date, !!minimum],
    );
    return { logId: row!.id };
  });
});
