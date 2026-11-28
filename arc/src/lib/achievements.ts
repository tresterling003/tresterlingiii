import "server-only";
import type { Db } from "./db";

export const ACHIEVEMENTS: Record<string, { title: string; detail: string }> = {
  first_workout: { title: "Day One", detail: "First workout logged." },
  first_pr: { title: "New Ceiling", detail: "First personal record." },
  pr_10: { title: "Record Breaker", detail: "10 personal records." },
  workouts_10: { title: "Double Digits", detail: "10 workouts completed." },
  workouts_25: { title: "Quarter Century", detail: "25 workouts completed." },
  workouts_50: { title: "Fifty Deep", detail: "50 workouts completed." },
  workouts_100: { title: "Centurion", detail: "100 workouts completed." },
  perfect_week: { title: "Perfect Week", detail: "Every planned session done in a week." },
  prologue_complete: { title: "Prologue Complete", detail: "Every Week 1 test done." },
  first_sim: { title: "Dress Rehearsal", detail: "First full or half race simulation." },
  sub_8_mile: { title: "Sub-8", detail: "Mile under 8:00." },
  sub_7_mile: { title: "Sub-7", detail: "Mile under 7:00." },
  sub_630_mile: { title: "Sub-6:30", detail: "Mile under 6:30." },
  hydrated_7: { title: "Hydrated", detail: "Water target hit 7 days in a row." },
};

/** Awards anything newly earned; returns the new keys. */
export async function checkAchievements(d: Db, userId: string, ctx: { perfectWeek?: boolean; workoutKey?: string; workoutType?: string; prologueDone?: boolean }) {
  const have = new Set((await d.query<{ key: string }>("select key from achievements where user_id = $1", [userId])).map((r) => r.key));
  const c = await d.one<{ n: number; prs: number; mile: number | null }>(
    `select (select count(*)::int from workout_logs where user_id = $1 and status = 'completed') as n,
            (select count(*)::int from set_logs where user_id = $1 and is_pr) as prs,
            (select min(time_s)::float8 from set_logs where user_id = $1 and exercise_id = 'mile-time-trial' and time_s > 0) as mile`,
    [userId],
  );
  const water = await d.query<{ day: string; water_oz: number }>(
    "select day::text, water_oz from nutrition_days where user_id = $1 order by day desc limit 7",
    [userId],
  );
  const earn: string[] = [];
  const n = c?.n ?? 0;
  if (n >= 1) earn.push("first_workout");
  if (n >= 10) earn.push("workouts_10");
  if (n >= 25) earn.push("workouts_25");
  if (n >= 50) earn.push("workouts_50");
  if (n >= 100) earn.push("workouts_100");
  if ((c?.prs ?? 0) >= 1) earn.push("first_pr");
  if ((c?.prs ?? 0) >= 10) earn.push("pr_10");
  const mile = c?.mile;
  if (mile && mile < 480) earn.push("sub_8_mile");
  if (mile && mile < 420) earn.push("sub_7_mile");
  if (mile && mile < 390) earn.push("sub_630_mile");
  if (ctx.perfectWeek) earn.push("perfect_week");
  if (ctx.prologueDone) earn.push("prologue_complete");
  if (ctx.workoutType === "race") earn.push("first_sim");
  if (water.length === 7 && water.every((w) => w.water_oz >= 100)) earn.push("hydrated_7");
  const fresh = earn.filter((k) => !have.has(k));
  for (const k of fresh) await d.query("insert into achievements (user_id, key) values ($1, $2) on conflict do nothing", [userId, k]);
  return fresh;
}
