import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { blockSchema, workoutSchema } from "@/program/schema";
import { getActiveProgram } from "@/lib/program-store";
import { diffDays } from "@/lib/dates";
import type { ProgramDefinition } from "@/program/types";

const edit = z.object({ key: z.string().max(40), title: z.string().min(1).max(80).optional(), blocks: z.array(blockSchema).min(1).max(40) });
const add = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), workout: workoutSchema.omit({ key: true, day: true }) });

async function save(userId: string, id: string, def: ProgramDefinition) {
  await db.query("update programs set definition = $3, updated_at = now() where id = $1 and user_id = $2", [id, userId, JSON.stringify(def)]);
}

/** Edit an existing workout's exercises, sets, reps and rest in the active program. */
export const PATCH = route(async (req, userId) => {
  const i = await body(req, edit);
  const p = await getActiveProgram(userId);
  if (!p) throw new AppError("no_program", "No active program.", 404);
  const def: ProgramDefinition = JSON.parse(JSON.stringify(p.definition));
  const w = def.weeks.flatMap((x) => x.workouts).find((x) => x.key === i.key);
  if (!w) throw new AppError("not_found", "Workout not found.", 404);
  w.blocks = i.blocks as any;
  if (i.title) w.title = i.title;
  await save(userId, p.id, def);
  return { ok: true };
});

/** Add a custom workout to the active program on a date. */
export const POST = route(async (req, userId) => {
  const i = await body(req, add);
  const p = await getActiveProgram(userId);
  if (!p || !p.start_date) throw new AppError("no_program", "No active program.", 404);
  const offset = diffDays(i.date, p.start_date);
  if (offset < 0) throw new AppError("invalid", "That date is before the program starts.");
  const n = Math.floor(offset / 7) + 1;
  const day = offset % 7;
  const def: ProgramDefinition = JSON.parse(JSON.stringify(p.definition));
  let week = def.weeks.find((w) => w.n === n);
  if (!week) {
    week = { n, phase: def.phases[def.phases.length - 1].key, type: "build", focus: "Custom", workouts: [] };
    def.weeks.push(week);
    def.weeks.sort((a, b) => a.n - b.n);
  }
  const key = `c${Date.now().toString(36)}`;
  week.workouts.push({ ...(i.workout as any), key, day });
  await save(userId, p.id, def);
  return { ok: true, key };
});
