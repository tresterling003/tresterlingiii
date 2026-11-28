import "server-only";
import { db } from "./db";
import type { AppCtx } from "./context";
import { disciplineScore, weekSummary } from "./stats";
import { addDays, mondayOf } from "./dates";
import { e1rm, fmtTime } from "./history";
import { EXERCISE_MAP } from "@/program/exercises";

export async function weeklyReport(c: AppCtx, monday = mondayOf(c.today)) {
  const w = weekSummary(c.sched, c.today, c.logs, c.skips, monday);
  const d = await disciplineScore(c.user.id, w, c.user.settings, c.skips);
  const end = addDays(monday, 6);
  const prs = await db.query<{ exercise_id: string }>(
    "select distinct exercise_id from set_logs where user_id = $1 and is_pr and created_at::date between $2 and $3",
    [c.user.id, monday, end],
  );
  const wt = await db.query<{ wk: string; avg: number }>(
    `select case when day >= $2 then 'this' else 'last' end as wk, avg(value)::float8 as avg from metrics
      where user_id = $1 and kind = 'weight' and day between $3 and $4 group by 1`,
    [c.user.id, monday, addDays(monday, -7), end],
  );
  const thisW = wt.find((x) => x.wk === "this")?.avg;
  const lastW = wt.find((x) => x.wk === "last")?.avg;
  return {
    week: w, discipline: d,
    prs: prs.map((p) => EXERCISE_MAP.get(p.exercise_id)?.name ?? p.exercise_id),
    weightChange: thisW && lastW ? thisW - lastW : null,
    trend: await trends(c.user.id),
  };
}

/** Plain-language performance trends from the last ~6 weeks of data. */
export async function trends(userId: string): Promise<string[]> {
  const out: string[] = [];
  const lifts = await db.query<{ exercise_id: string; weight_lb: number; reps: number; rpe: number | null; created_at: string }>(
    `select exercise_id, weight_lb::float8, reps, rpe::float8, created_at::text from set_logs
      where user_id = $1 and exercise_id in ('bench-press','back-squat','deadlift') and weight_lb > 0 and reps > 0 and created_at > now() - interval '60 days'`,
    [userId],
  );
  for (const id of ["bench-press", "back-squat", "deadlift"]) {
    const xs = lifts.filter((l) => l.exercise_id === id);
    if (xs.length < 4) continue;
    const mid = Date.now() - 21 * 86400000;
    const old = Math.max(0, ...xs.filter((x) => Date.parse(x.created_at) < mid).map((x) => e1rm(x.weight_lb, x.reps, x.rpe)));
    const recent = Math.max(0, ...xs.filter((x) => Date.parse(x.created_at) >= mid).map((x) => e1rm(x.weight_lb, x.reps, x.rpe)));
    if (old && recent) {
      const diff = Math.round(recent - old);
      out.push(`${EXERCISE_MAP.get(id)?.name} estimated max ${diff >= 0 ? "up" : "down"} ${Math.abs(diff)} lb over 3 weeks (${Math.round(recent)} lb).`);
    }
  }
  const tts = await db.query<{ exercise_id: string; time_s: number; created_at: string }>(
    `select exercise_id, time_s::float8, created_at::text from set_logs where user_id = $1 and time_s > 0 and
      ((exercise_id = 'mile-time-trial') or (exercise_id in ('skierg','row') and distance_m = 1000)) order by created_at`,
    [userId],
  );
  for (const id of ["mile-time-trial", "skierg", "row"]) {
    const xs = tts.filter((t) => t.exercise_id === id);
    if (xs.length >= 2) {
      const a = xs[0].time_s, b = xs[xs.length - 1].time_s;
      const label = id === "mile-time-trial" ? "Mile" : id === "skierg" ? "1 km SkiErg" : "1 km row";
      out.push(`${label}: ${fmtTime(a)} → ${fmtTime(b)} (${b <= a ? "-" : "+"}${fmtTime(Math.abs(a - b))}).`);
    }
  }
  const rhr = await db.query<{ v: number; recent: boolean }>(
    "select avg(value)::float8 as v, day > current_date - 7 as recent from metrics where user_id = $1 and kind = 'rhr' and day > current_date - 35 group by 2",
    [userId],
  );
  const r1 = rhr.find((x) => x.recent)?.v, r0 = rhr.find((x) => !x.recent)?.v;
  if (r1 && r0 && Math.abs(r1 - r0) >= 1.5) out.push(`Resting heart rate ${r1 < r0 ? "down" : "up"} ${Math.abs(r1 - r0).toFixed(0)} bpm vs the month before${r1 > r0 + 4 ? ": watch sleep and recovery" : ""}.`);
  return out;
}
