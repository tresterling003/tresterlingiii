import "server-only";
import { db } from "./db";
import { addDays, diffDays, mondayOf } from "./dates";
import type { Scheduled } from "./program-store";
import type { Settings } from "./settings";

export type DayStatus = "done" | "minimum" | "excused" | "missed" | "today" | "upcoming" | "moved";

export type LogLite = { id: string; workout_key: string; status: string; scheduled_date: string; completed_at: string | null; minimum: boolean; program_id: string | null };
export type SkipLite = { workout_key: string; scheduled_date: string; reason: string; legit: boolean; created_at: string; excuse: string | null };

export async function loadLogs(userId: string) {
  const [logs, skips] = await Promise.all([
    db.query<LogLite>(
      "select id, workout_key, status, scheduled_date::text, completed_at::text, minimum, program_id from workout_logs where user_id = $1 order by started_at",
      [userId],
    ),
    db.query<SkipLite>(
      "select workout_key, scheduled_date::text, reason, legit, created_at::text, excuse from skips where user_id = $1 order by created_at",
      [userId],
    ),
  ]);
  return { logs, skips };
}

export function statusOf(s: Scheduled, today: string, logs: LogLite[], skips: SkipLite[]): DayStatus {
  const log = logs.find((l) => l.workout_key === s.key && l.program_id === s.programId && l.status === "completed");
  if (log) return log.minimum ? "minimum" : "done";
  const skip = [...skips].reverse().find((k) => k.workout_key === s.key && k.scheduled_date === s.date);
  if (skip?.legit) return "excused";
  if (s.date === today) return "today";
  if (s.date > today) return "upcoming";
  return "missed";
}

/** Consecutive required workouts completed (or legitimately excused), counting back from the latest. */
export function streak(sched: Scheduled[], today: string, logs: LogLite[], skips: SkipLite[]): { current: number; best: number } {
  let current = 0;
  let best = 0;
  for (const s of sched) {
    if (s.workout.optional) continue;
    if (s.date > today) break;
    const st = statusOf(s, today, logs, skips);
    if (st === "today") continue; // today doesn't break or add until done
    if (st === "done" || st === "minimum") {
      current++;
      best = Math.max(best, current);
    } else if (st === "excused") {
      // neutral: doesn't break, doesn't add
    } else if (st === "missed") {
      current = 0;
    }
  }
  return { current, best };
}

export type WeekSummary = {
  monday: string;
  planned: number;
  done: number;
  excused: number;
  missed: number;
  remaining: number;
  days: { date: string; items: { key: string; title: string; type: string; optional: boolean; status: DayStatus }[] }[];
};

export function weekSummary(sched: Scheduled[], today: string, logs: LogLite[], skips: SkipLite[], monday = mondayOf(today)): WeekSummary {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: addDays(monday, i), items: [] as WeekSummary["days"][number]["items"] }));
  let planned = 0, done = 0, excused = 0, missed = 0, remaining = 0;
  for (const s of sched) {
    const i = diffDays(s.date, monday);
    if (i < 0 || i > 6) continue;
    const st = statusOf(s, today, logs, skips);
    days[i].items.push({ key: s.key, title: s.workout.title, type: s.workout.type, optional: !!s.workout.optional, status: st });
    if (s.workout.optional) {
      if (st === "done" || st === "minimum") done++;
      continue;
    }
    planned++;
    if (st === "done" || st === "minimum") done++;
    else if (st === "excused") excused++;
    else if (st === "missed") missed++;
    else remaining++;
  }
  return { monday, planned, done, excused, missed, remaining, days };
}

/** 0–100. Sessions 70%, water 15%, protein 15%, minus "tomorrow" pushes. */
export async function disciplineScore(userId: string, w: WeekSummary, settings: Settings, skips: SkipLite[]) {
  const nut = await db.query<{ water_oz: number; protein_anchors: number }>(
    "select water_oz, protein_anchors from nutrition_days where user_id = $1 and day between $2 and $3",
    [userId, w.monday, addDays(w.monday, 6)],
  );
  const required = Math.max(1, w.planned - w.excused);
  const sessionPart = Math.min(1, w.days.flatMap((d) => d.items).filter((i) => !i.optional && (i.status === "done" || i.status === "minimum")).length / required);
  const waterDays = nut.filter((n) => n.water_oz >= settings.targets.waterOz).length;
  const proteinDays = nut.filter((n) => n.protein_anchors >= settings.targets.proteinAnchors).length;
  const tomorrows = skips.filter((s) => s.reason === "tomorrow" && s.scheduled_date >= w.monday && s.scheduled_date <= addDays(w.monday, 6)).length;
  const score = Math.max(0, Math.round(sessionPart * 70 + (waterDays / 7) * 15 + (proteinDays / 7) * 15 - Math.min(15, tomorrows * 5)));
  return { score, sessionPct: Math.round(sessionPart * 100), waterDays, proteinDays, tomorrows };
}

// ---------------------------------------------------------------- ranks (anime-arc style)

export const RANKS = [
  { min: 0, letter: "E", title: "Rookie" },
  { min: 1500, letter: "D", title: "Contender" },
  { min: 4000, letter: "C", title: "Challenger" },
  { min: 8000, letter: "B", title: "Elite" },
  { min: 13000, letter: "A", title: "Champion" },
  { min: 19000, letter: "S", title: "Legend" },
];

export async function xpFor(userId: string) {
  const r = await db.one<{ workouts: number; minimums: number; prs: number; achievements: number }>(
    `select
       (select count(*)::int from workout_logs where user_id = $1 and status = 'completed' and not minimum) as workouts,
       (select count(*)::int from workout_logs where user_id = $1 and status = 'completed' and minimum) as minimums,
       (select count(*)::int from set_logs where user_id = $1 and is_pr) as prs,
       (select count(*)::int from achievements where user_id = $1) as achievements`,
    [userId],
  );
  const xp = (r?.workouts ?? 0) * 100 + (r?.minimums ?? 0) * 40 + (r?.prs ?? 0) * 50 + (r?.achievements ?? 0) * 150;
  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].min) idx = i;
  const next = RANKS[idx + 1];
  return { xp, rank: RANKS[idx], next, progress: next ? (xp - RANKS[idx].min) / (next.min - RANKS[idx].min) : 1 };
}

// ---------------------------------------------------------------- readiness

export type Readiness = { score: number | null; label: string; advice: string; parts: string[] };

export async function readiness(userId: string, today: string, settings: Settings): Promise<Readiness> {
  const [ci, metrics] = await Promise.all([
    db.one<{ sleep_h: number | null; soreness: number | null; energy: number | null; stress: number | null; pain: string | null }>(
      "select sleep_h::float8 as sleep_h, soreness, energy, stress, pain from checkins where user_id = $1 and day = $2",
      [userId, today],
    ),
    db.query<{ kind: string; value: number; day: string }>(
      "select kind, value::float8 as value, day::text from metrics where user_id = $1 and kind in ('hrv','rhr','sleep_h') and day > $2::date - 21 order by day",
      [userId, today],
    ),
  ]);
  const parts: string[] = [];
  let score = 0;
  let weight = 0;
  const add = (v: number, w: number) => { score += v * w; weight += w; };
  const series = (k: string) => metrics.filter((m) => m.kind === k);
  const todayVal = (k: string) => series(k).find((m) => m.day === today)?.value ?? null;
  const baseline = (k: string) => {
    const s = series(k).filter((m) => m.day < today).map((m) => m.value);
    return s.length >= 4 ? s.reduce((a, b) => a + b, 0) / s.length : null;
  };

  const sleep = ci?.sleep_h ?? todayVal("sleep_h");
  if (sleep !== null && sleep !== undefined) {
    add(Math.max(0, Math.min(1, (sleep - 4.5) / (settings.targets.sleepH - 4.5))), 3);
    parts.push(`Sleep ${Number(sleep).toFixed(1)} h`);
  }
  if (ci?.soreness) { add((5 - ci.soreness) / 4, 2); parts.push(`Soreness ${ci.soreness}/5`); }
  if (ci?.energy) { add((ci.energy - 1) / 4, 2); parts.push(`Energy ${ci.energy}/5`); }
  if (ci?.stress) add((5 - ci.stress) / 4, 1);
  const hrv = todayVal("hrv"), hrvB = baseline("hrv");
  if (hrv && hrvB) { add(Math.max(0, Math.min(1, 0.5 + (hrv - hrvB) / hrvB)), 2); parts.push(`HRV ${Math.round(hrv)} (avg ${Math.round(hrvB)})`); }
  const rhr = todayVal("rhr"), rhrB = baseline("rhr");
  if (rhr && rhrB) { add(Math.max(0, Math.min(1, 0.5 - (rhr - rhrB) / 10)), 2); parts.push(`Resting HR ${Math.round(rhr)} (avg ${Math.round(rhrB)})`); }

  if (!weight) return { score: null, label: "Check in", advice: "Log sleep, soreness and energy to get today's readiness.", parts };
  const s = Math.round((score / weight) * 100);
  if (ci?.pain) return { score: s, label: "Pain flagged", advice: "Pain stops the exercise. Swap anything that hurts, and tell the Coach where.", parts };
  if (s >= 70) return { score: s, label: "Go", advice: "You're ready. Train as written.", parts };
  if (s >= 45) return { score: s, label: "Train smart", advice: "Train, but hold heavy sets at the low end of the RPE target. Easy days stay easy.", parts };
  return { score: s, label: "Recover", advice: "Do the 10-minute minimum or an easy session. Sleep is the workout tonight.", parts };
}
