import "server-only";
import { db } from "./db";
import { ctxFor, coachCtx, type User } from "./context";
import { addDays, diffDays, minutesIn, parseHHMM, todayIn } from "./dates";
import { dailyMessage, daySeed, escalation, missedToday, nightBefore, preWorkout } from "./coach";
import { readiness } from "./stats";
import type { PushPayload } from "./push";

export type Planned = PushPayload & { slot: string; kind: string };

const COUNTDOWN_DAYS = new Set([200, 150, 100, 75, 50, 30, 21, 14, 7, 3, 1]);

function inQuiet(mins: number, start: number, end: number) {
  return start > end ? mins >= start || mins < end : mins >= start && mins < end;
}
/** The cron fires once an hour (Vercel Hobby precision is ±59 min), so a reminder is due when its time falls in this clock hour. */
const sameHour = (a: number, b: number) => Math.floor(a / 60) === Math.floor(b / 60);

/** Decides which notifications are due for this user right now. Pure apart from reads. */
export async function planReminders(user: User, now = new Date()): Promise<Planned[]> {
  const s = user.settings;
  const r = s.reminders;
  if (!r.enabled) return [];
  const today = todayIn(user.timezone, now);
  if (r.pausedUntil && r.pausedUntil >= today) return [];
  const mins = minutesIn(user.timezone, now);
  const quietStart = parseHHMM(r.quietStart, 21 * 60 + 30);
  const quietEnd = parseHHMM(r.quietEnd, 4 * 60);
  const c = await ctxFor(user);
  const out: Planned[] = [];
  const todays = c.sched.filter((x) => x.date === today && !x.workout.optional);
  const w = todays[0];
  const doneToday = !!w && c.logs.some((l) => l.workout_key === w.key && l.program_id === w.programId && l.status === "completed");
  const skippedToday = !!w && c.skips.some((k) => k.workout_key === w.key && k.scheduled_date === w.date);
  const healthWorkout = await db.one<{ n: number }>(
    "select count(*)::int as n from health_workouts where user_id = $1 and (started_at at time zone $2)::date = $3 and duration_s >= 1200",
    [user.id, user.timezone, today],
  );
  const trainedToday = doneToday || (healthWorkout?.n ?? 0) > 0;
  const cc = await coachCtx(c);
  const train = parseHHMM(w?.time ?? s.trainingTime, 15 * 60 + 15);
  const level = s.level;

  // Night before (for tomorrow's workout).
  if (sameHour(mins, parseHHMM(r.nightBefore, 20 * 60))) {
    const tmr = c.sched.find((x) => x.date === addDays(today, 1) && !x.workout.optional);
    if (tmr) {
      const n = nightBefore({ ...cc, workout: tmr.workout.title });
      out.push({ slot: `${today}:night`, kind: "night", title: n.title, body: n.body, url: `/workout/${tmr.key}` });
    }
  }
  // Morning.
  if (sameHour(mins, parseHHMM(r.morning, 4 * 60))) {
    const days = s.raceDate ? diffDays(s.raceDate, today) : -1;
    if (w && !trainedToday && !skippedToday) {
      const ready = await readiness(user.id, today, s);
      const m = dailyMessage({ ...cc, readiness: ready.label }, daySeed(today));
      out.push({ slot: `${today}:morning`, kind: "morning", title: m.title, body: m.body, url: `/workout/${w.key}` });
    }
    if (COUNTDOWN_DAYS.has(days)) out.push({ slot: `${today}:countdown`, kind: "countdown", title: `${days} days`, body: `${days} days to race day. ${days <= 14 ? "Sharpen, don't cram." : "Every session counts."}`, url: "/hyrox" });
  }
  if (w && !trainedToday && !skippedToday) {
    // One hour before the planned time.
    if (sameHour(mins, train - 60)) {
      const p = preWorkout(cc);
      out.push({ slot: `${today}:pre`, kind: "pre", title: p.title, body: p.body, url: `/workout/${w.key}` });
    }
    // Escalations after the planned time: +2 h, +4 h, and a final call, more for higher levels.
    if (r.escalate) {
      const steps = level <= 1 ? [3] : level === 2 ? [2, 4] : [2, 4, 5.5];
      steps.forEach((h, idx) => {
        if (sameHour(mins, train + h * 60)) {
          const e = escalation(cc, idx + 1);
          if (e.body) out.push({ slot: `${today}:esc${idx + 1}`, kind: "escalate", title: e.title, body: e.body, url: `/workout/${w.key}` });
        }
      });
    }
  }
  // Missed yesterday report (morning slot, once).
  if (sameHour(mins, parseHHMM(r.morning, 4 * 60)) && level >= 2) {
    const y = addDays(today, -1);
    const yw = c.sched.find((x) => x.date === y && !x.workout.optional);
    if (yw) {
      const done = c.logs.some((l) => l.workout_key === yw.key && l.program_id === yw.programId && l.status === "completed");
      const ex = c.skips.some((k) => k.workout_key === yw.key && k.scheduled_date === yw.date && (k.legit || k.reason === "tomorrow"));
      if (!done && !ex) {
        const m = missedToday({ ...cc, missed30: cc.missed30 });
        out.push({ slot: `${y}:missed`, kind: "missed", title: m.title.replace("today", "yesterday"), body: m.body.replace("today", "yesterday"), url: "/coach" });
      }
    }
  }
  // Water nudge at 1 pm if under 40 oz.
  if (r.water && sameHour(mins, 13 * 60)) {
    const n = await db.one<{ water_oz: number }>("select water_oz from nutrition_days where user_id = $1 and day = $2", [user.id, today]);
    if ((n?.water_oz ?? 0) < 40) out.push({ slot: `${today}:water`, kind: "water", title: "Water check", body: `${n?.water_oz ?? 0} oz so far. Target ${s.targets.waterOz}. Drink 32 now.`, url: "/nutrition" });
  }
  // Sunday weekly check-in at 6 pm.
  if (new Date(today + "T12:00:00Z").getUTCDay() === 0 && sameHour(mins, 18 * 60)) {
    out.push({ slot: `${today}:weekly`, kind: "weekly", title: "Weekly check-in", body: "Two minutes. Get your discipline score and next week's focus.", url: "/coach" });
  }

  const filtered = out.filter((o) => o.kind === "night" || !inQuiet(mins, quietStart, quietEnd) || sameHour(mins, parseHHMM(r.morning, 4 * 60)));
  const sentToday = await db.one<{ n: number }>("select count(*)::int as n from notifications where user_id = $1 and slot like $2", [user.id, `${today}:%`]);
  const room = Math.max(0, r.maxPerDay - (sentToday?.n ?? 0));
  return filtered.slice(0, room);
}
