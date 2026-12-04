import "server-only";
import { redirect } from "next/navigation";
import { db } from "./db";
import { getUserId } from "./auth";
import { readSettings, type Settings } from "./settings";
import { getActiveProgram, schedule, type ProgramRow, type Scheduled } from "./program-store";
import { loadLogs, streak, weekSummary, type LogLite, type SkipLite } from "./stats";
import { diffDays, todayIn, addDays, fmtClock, parseHHMM } from "./dates";
import { fmtTime, loadHistory } from "./history";
import type { CoachCtx } from "./coach";
import { readProfile, type Profile } from "./profile";
import { applySwaps } from "@/program/swaps";

export type User = { id: string; name: string; timezone: string; settings: Settings; profile: Profile; onboarded: boolean; role: string };

export async function loadUser(userId: string): Promise<User | null> {
  const u = await db.one<{ id: string; name: string; timezone: string; settings: unknown; profile: unknown; onboarded: boolean; role: string }>(
    "select id, name, timezone, settings, profile, onboarded, role from users where id = $1",
    [userId],
  );
  return u ? { ...u, settings: readSettings(u.settings), profile: readProfile(u.profile) } : null;
}

/** Signed-in user, onboarded or not (for the onboarding screens). */
export async function sessionUser(): Promise<User> {
  const id = await getUserId();
  if (!id) {
    const any = await db.one("select 1 as x from users limit 1");
    redirect(any ? "/login" : "/signup");
  }
  const u = await loadUser(id);
  if (!u) redirect("/login");
  return u;
}

/** For app pages: also sends people who haven't finished onboarding back to it. */
export async function pageUser(): Promise<User> {
  const u = await sessionUser();
  if (!u.onboarded) redirect("/onboarding");
  return u;
}

export type AppCtx = {
  user: User;
  today: string;
  program: ProgramRow | null;
  sched: Scheduled[];
  logs: LogLite[];
  skips: SkipLite[];
};

export async function appCtx(): Promise<AppCtx> {
  const user = await pageUser();
  return ctxFor(user);
}

export async function ctxFor(user: User): Promise<AppCtx> {
  const today = todayIn(user.timezone);
  const program = withSwaps(await getActiveProgram(user.id), user.settings.swaps);
  const [sched, { logs, skips }] = await Promise.all([program ? schedule(user.id, program) : Promise.resolve([]), loadLogs(user.id)]);
  return { user, today, program, sched, logs, skips };
}

const swapped = new Map<string, { sig: string; row: ProgramRow }>();
/** The active program with the person's exercise swaps applied (the stored program is left untouched). */
export function withSwaps(p: ProgramRow | null, swaps: Record<string, string>): ProgramRow | null {
  if (!p || !Object.keys(swaps).length) return p;
  const sig = p.updated_at + JSON.stringify(swaps);
  const hit = swapped.get(p.id);
  if (hit && hit.sig === sig) return hit.row;
  const row = { ...p, definition: applySwaps(p.definition, swaps) };
  swapped.set(p.id, { sig, row });
  return row;
}

export async function coachCtx(c: AppCtx, forDate?: string): Promise<CoachCtx> {
  const day = forDate ?? c.today;
  const w = weekSummary(c.sched, c.today, c.logs, c.skips);
  const st = streak(c.sched, c.today, c.logs, c.skips);
  const todays = c.sched.filter((s) => s.date === day && !s.workout.optional);
  const next = todays[0];
  const since = addDays(c.today, -30);
  const tomorrows30 = c.skips.filter((s) => s.reason === "tomorrow" && s.scheduled_date >= since).length;
  const missed30 = c.sched.filter((s) => !s.workout.optional && s.date >= since && s.date < c.today).filter((s) => {
    const done = c.logs.some((l) => l.workout_key === s.key && l.program_id === s.programId && l.status === "completed");
    const ex = c.skips.some((k) => k.workout_key === s.key && k.scheduled_date === s.date && k.legit);
    return !done && !ex;
  }).length;
  const h = await loadHistory(c.user.id, c.user.settings);
  const race = c.user.settings.raceDate;
  return {
    name: c.user.name,
    level: c.user.settings.level,
    why: c.user.settings.why,
    workout: next?.workout.title ?? null,
    time: next ? fmtClock(parseHHMM(next.time ?? c.user.settings.trainingTime, 15 * 60 + 15)) : null,
    streak: st.current,
    weekDone: w.done,
    weekPlanned: w.planned,
    daysToRace: race ? diffDays(race, c.today) : null,
    tomorrows30,
    missed30,
    mile: h.mileIsEstimate ? null : fmtTime(h.mileS),
  };
}
