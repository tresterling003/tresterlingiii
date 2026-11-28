import { z } from "zod";
import { db, tx } from "@/lib/db";
import { body, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { EXERCISE_MAP } from "@/program/exercises";
import { e1rm, fmtTime } from "@/lib/history";

const schema = z.object({
  logId: z.string().uuid(),
  blockId: z.string().max(20),
  exerciseId: z.string().max(60),
  setIndex: z.number().int().min(0).max(50),
  weight: z.number().min(0).max(2000).nullable().optional(),
  reps: z.number().int().min(0).max(1000).nullable().optional(),
  timeS: z.number().min(0).max(36000).nullable().optional(),
  distanceM: z.number().min(0).max(100000).nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  avgHr: z.number().int().min(30).max(250).nullable().optional(),
});

export const POST = route(async (req, userId) => {
  const i = await body(req, schema);
  return tx(async (d) => {
    const log = await d.one<{ status: string }>("select status from workout_logs where id = $1 and user_id = $2", [i.logId, userId]);
    if (!log) throw new AppError("not_found", "Workout log not found.", 404);
    const custom = await d.one<{ data: any }>("select data from custom_exercises where id = $1 and user_id = $2", [i.exerciseId, userId]);
    const ex = EXERCISE_MAP.get(i.exerciseId) ?? custom?.data;
    if (!ex) throw new AppError("invalid", "Unknown exercise.");
    const tracking: string = ex.tracking;

    // PR check against everything logged before (other sessions).
    let isPr = false;
    let prText: string | null = null;
    const prev = await d.query<{ weight_lb: string | null; reps: number | null; time_s: string | null; distance_m: string | null; rpe: string | null }>(
      "select weight_lb, reps, time_s, distance_m, rpe from set_logs where user_id = $1 and exercise_id = $2 and log_id <> $3",
      [userId, i.exerciseId, i.logId],
    );
    if (prev.length) {
      if (tracking === "weight_reps" && i.weight && i.reps) {
        const best = Math.max(...prev.filter((p) => p.weight_lb && p.reps).map((p) => e1rm(Number(p.weight_lb), p.reps!, p.rpe ? Number(p.rpe) : null)), 0);
        const now = e1rm(i.weight, i.reps, i.rpe ?? null);
        if (best > 0 && now > best + 0.5) { isPr = true; prText = `${ex.name}: ${i.weight} × ${i.reps} (est. max ${Math.round(now)} lb)`; }
      } else if (tracking === "reps" && i.reps && !i.weight) {
        const best = Math.max(...prev.map((p) => p.reps ?? 0));
        if (best > 0 && i.reps > best) { isPr = true; prText = `${ex.name}: ${i.reps} reps`; }
      } else if (tracking === "distance_time" && i.timeS && i.distanceM) {
        const same = prev.filter((p) => p.time_s && p.distance_m && Math.abs(Number(p.distance_m) - i.distanceM!) < 1);
        const best = same.length ? Math.min(...same.map((p) => Number(p.time_s))) : 0;
        if (best > 0 && i.timeS < best - 0.05) { isPr = true; prText = `${ex.name} ${i.distanceM >= 1000 ? i.distanceM / 1000 + " km" : i.distanceM + " m"}: ${fmtTime(i.timeS)}`; }
      } else if (tracking === "time" && i.timeS) {
        const best = Math.max(...prev.map((p) => Number(p.time_s ?? 0)));
        if (best > 0 && i.timeS > best) { isPr = true; prText = `${ex.name}: ${fmtTime(i.timeS)}`; }
      }
    }
    await d.query(
      `insert into set_logs (user_id, log_id, block_id, exercise_id, set_index, weight_lb, reps, time_s, distance_m, rpe, avg_hr, is_pr)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       on conflict (log_id, block_id, set_index) do update set exercise_id = excluded.exercise_id, weight_lb = excluded.weight_lb,
         reps = excluded.reps, time_s = excluded.time_s, distance_m = excluded.distance_m, rpe = excluded.rpe, avg_hr = excluded.avg_hr, is_pr = excluded.is_pr`,
      [userId, i.logId, i.blockId, i.exerciseId, i.setIndex, i.weight ?? null, i.reps ?? null, i.timeS ?? null, i.distanceM ?? null, i.rpe ?? null, i.avgHr ?? null, isPr],
    );
    return { ok: true, isPr, prText };
  });
});

const delSchema = z.object({ logId: z.string().uuid(), blockId: z.string().max(20), setIndex: z.number().int().min(0).max(50) });
export const DELETE = route(async (req, userId) => {
  const i = await body(req, delSchema);
  await db.query("delete from set_logs where user_id = $1 and log_id = $2 and block_id = $3 and set_index = $4", [userId, i.logId, i.blockId, i.setIndex]);
  return { ok: true };
});
