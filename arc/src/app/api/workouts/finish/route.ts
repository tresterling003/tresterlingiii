import { z } from "zod";
import { tx } from "@/lib/db";
import { body, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { getActiveProgram, findWorkout, schedule } from "@/lib/program-store";
import { minimumBlocks, plannedSets } from "@/lib/workout-server";
import { checkAchievements } from "@/lib/achievements";
import { loadLogs, weekSummary } from "@/lib/stats";
import { loadUser } from "@/lib/context";
import { todayIn } from "@/lib/dates";
import { EXERCISE_MAP } from "@/program/exercises";

const schema = z.object({ logId: z.string().uuid(), sessionRpe: z.number().int().min(1).max(10).nullable().optional(), notes: z.string().max(2000).nullable().optional() });

export const POST = route(async (req, userId) => {
  const i = await body(req, schema);
  const user = await loadUser(userId);
  const p = await getActiveProgram(userId);
  const res = await tx(async (d) => {
    const log = await d.one<{ id: string; workout_key: string; minimum: boolean; started_at: string; status: string; program_id: string | null }>(
      "select id, workout_key, minimum, started_at::text, status, program_id from workout_logs where id = $1 and user_id = $2 for update",
      [i.logId, userId],
    );
    if (!log) throw new AppError("not_found", "Workout log not found.", 404);
    const sets = await d.query<{ exercise_id: string; weight_lb: string | null; reps: number | null; is_pr: boolean; time_s: string | null; distance_m: string | null }>(
      "select exercise_id, weight_lb, reps, is_pr, time_s, distance_m from set_logs where log_id = $1",
      [log.id],
    );
    if (!sets.length) throw new AppError("empty", "Log at least one set before finishing (or use Discard).");
    const found = p && log.program_id === p.id ? findWorkout(p, log.workout_key) : null;
    const blocks = found ? (log.minimum ? minimumBlocks(found.workout) : found.workout.blocks) : [];
    const planned = plannedSets(blocks) || sets.length;
    const volume = sets.reduce((v, s) => v + (s.weight_lb && s.reps ? Number(s.weight_lb) * s.reps : 0), 0);
    const durationS = Math.max(60, Math.round((Date.now() - Date.parse(log.started_at)) / 1000));
    const prs = sets.filter((s) => s.is_pr).map((s) => EXERCISE_MAP.get(s.exercise_id)?.name ?? s.exercise_id);
    const summary = { planned, logged: sets.length, completion: Math.min(1, sets.length / planned), volume: Math.round(volume), prs: Array.from(new Set(prs)) };
    await d.query(
      "update workout_logs set status = 'completed', completed_at = now(), duration_s = coalesce(duration_s, $2), session_rpe = $3, notes = $4, summary = $5 where id = $1",
      [log.id, durationS, i.sessionRpe ?? null, i.notes || null, JSON.stringify(summary)],
    );
    return { log, summary, workoutType: found?.workout.type };
  });
  // Achievements (perfect week / prologue) need the schedule.
  let fresh: string[] = [];
  if (p && user) {
    const sched = await schedule(userId, p);
    const { logs, skips } = await loadLogs(userId);
    const today = todayIn(user.timezone);
    const w = weekSummary(sched, today, logs, skips);
    const perfectWeek = w.planned > 0 && w.done >= w.planned && w.missed === 0;
    const prologue = sched.filter((s) => s.week.n === 1 && !s.workout.optional);
    const prologueDone = prologue.length > 0 && prologue.every((s) => logs.some((l) => l.workout_key === s.key && l.status === "completed"));
    fresh = await tx((d) => checkAchievements(d, userId, { perfectWeek, prologueDone, workoutType: res.workoutType }));
  }
  return { ok: true, summary: res.summary, achievements: fresh };
});
