export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { route } from "@/lib/api";

/** Everything ARC stores about you, as one JSON file (progress photos stay on your phone). */
export const GET = route(async (_req, userId) => {
  const q = (sql: string) => db.query(sql, [userId]);
  const data = {
    exportedAt: new Date().toISOString(),
    user: (await q("select name, timezone, settings, created_at from users where id = $1"))[0],
    programs: await q("select id, name, kind, status, start_date, definition, created_at from programs where user_id = $1"),
    workoutLogs: await q("select * from workout_logs where user_id = $1 order by started_at"),
    sets: await q("select * from set_logs where user_id = $1 order by created_at"),
    skips: await q("select * from skips where user_id = $1"),
    moves: await q("select * from moves where user_id = $1"),
    metrics: await q("select kind, value, day, source from metrics where user_id = $1 order by day"),
    healthWorkouts: await q("select * from health_workouts where user_id = $1"),
    checkins: await q("select * from checkins where user_id = $1"),
    weeklyCheckins: await q("select * from weekly_checkins where user_id = $1"),
    nutrition: await q("select * from nutrition_days where user_id = $1"),
    achievements: await q("select key, earned_at from achievements where user_id = $1"),
    customExercises: await q("select id, data from custom_exercises where user_id = $1"),
  };
  return new Response(JSON.stringify(data, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="arc-export-${new Date().toISOString().slice(0, 10)}.json"` } });
});
