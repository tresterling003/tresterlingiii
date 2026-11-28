import "server-only";
import { db } from "./db";
import type { ProgramDefinition, Week, Workout } from "@/program/types";
import { addDays, diffDays } from "./dates";

export type ProgramRow = {
  id: string;
  name: string;
  kind: string;
  status: string;
  start_date: string | null;
  definition: ProgramDefinition;
  updated_at: string;
};

const cache = new Map<string, { at: string; row: ProgramRow }>();

export async function getActiveProgram(userId: string): Promise<ProgramRow | null> {
  const meta = await db.one<{ id: string; updated_at: string }>(
    "select id, updated_at::text from programs where user_id = $1 and status = 'active'",
    [userId],
  );
  if (!meta) return null;
  return getProgram(userId, meta.id, meta.updated_at);
}

export async function getProgram(userId: string, id: string, knownUpdatedAt?: string): Promise<ProgramRow | null> {
  const hit = cache.get(id);
  if (hit && knownUpdatedAt && hit.at === knownUpdatedAt) return hit.row;
  const row = await db.one<ProgramRow>(
    "select id, name, kind, status, start_date::text, definition, updated_at::text from programs where id = $1 and user_id = $2",
    [id, userId],
  );
  if (!row) return null;
  cache.set(id, { at: row.updated_at, row });
  return row;
}

export type Scheduled = {
  programId: string;
  key: string;
  date: string; // scheduled date (after moves)
  originalDate: string;
  time?: string | null;
  week: Week;
  workout: Workout;
};

/** All workouts of a program with their dates (moves applied). */
export async function schedule(userId: string, p: ProgramRow): Promise<Scheduled[]> {
  if (!p.start_date) return [];
  const moves = await db.query<{ workout_key: string; new_date: string; new_time: string | null }>(
    "select workout_key, new_date::text, new_time from moves where user_id = $1 and program_id = $2",
    [userId, p.id],
  );
  const mv = new Map(moves.map((m) => [m.workout_key, m]));
  const out: Scheduled[] = [];
  for (const week of p.definition.weeks) {
    for (const w of week.workouts) {
      const originalDate = addDays(p.start_date, (week.n - 1) * 7 + w.day);
      const m = mv.get(w.key);
      out.push({ programId: p.id, key: w.key, date: m?.new_date ?? originalDate, originalDate, time: m?.new_time, week, workout: w });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.workout.day - b.workout.day));
}

export function weekIndexFor(p: ProgramRow, iso: string): number | null {
  if (!p.start_date) return null;
  const d = diffDays(iso, p.start_date);
  if (d < 0) return 0;
  const n = Math.floor(d / 7) + 1;
  return n > p.definition.weeks.length ? null : n;
}

export function findWorkout(p: ProgramRow, key: string): { week: Week; workout: Workout } | null {
  for (const week of p.definition.weeks) for (const workout of week.workouts) if (workout.key === key) return { week, workout };
  return null;
}
