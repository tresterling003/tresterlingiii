import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";
import { readSettings } from "@/lib/settings";
import { EXERCISE_MAP } from "@/program/exercises";
import { AppError } from "@/lib/errors";

const input = z.object({ from: z.string().max(60), to: z.string().max(60).nullable() });

/** Replace an exercise in every workout of the person's program (to = null undoes it). */
export const POST = route(async (req, userId) => {
  const i = await body(req, input);
  if (!EXERCISE_MAP.has(i.from)) throw new AppError("invalid", "Unknown exercise.");
  if (i.to !== null && (!EXERCISE_MAP.has(i.to) || i.to === i.from)) throw new AppError("invalid", "Pick a different exercise.");
  const u = await db.one<{ settings: Record<string, unknown> | null }>("select settings from users where id = $1", [userId]);
  const raw = u?.settings ?? {};
  const swaps = { ...readSettings(raw).swaps };
  if (i.to === null) delete swaps[i.from];
  else {
    swaps[i.from] = i.to;
    // Anything that was swapped to the exercise being replaced follows it.
    for (const k of Object.keys(swaps)) if (swaps[k] === i.from) swaps[k] = i.to;
    if (swaps[i.to] === i.from) delete swaps[i.to];
  }
  for (const k of Object.keys(swaps)) if (swaps[k] === k) delete swaps[k];
  await db.query("update users set settings = $2 where id = $1", [userId, JSON.stringify({ ...raw, swaps })]);
  return { ok: true, swaps };
});
