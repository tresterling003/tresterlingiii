import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";
import { EXERCISE_MAP } from "@/program/exercises";

const schema = z.object({
  name: z.string().trim().min(2).max(60),
  category: z.enum(["upper", "lower", "core", "engine", "run", "station", "sport", "mobility"]),
  tracking: z.enum(["weight_reps", "reps", "time", "distance_time", "duration", "check"]),
  muscles: z.array(z.string().max(30)).max(6).default([]),
  equipment: z.array(z.string().max(30)).max(6).default([]),
  cues: z.array(z.string().max(160)).max(8).default([]),
  alternatives: z.array(z.string().max(60)).max(6).default([]),
});

export const POST = route(async (req, userId) => {
  const i = await body(req, schema);
  let id = "custom-" + i.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (EXERCISE_MAP.has(id)) id += "-2";
  const data = { ...i, id, difficulty: "intermediate", mistakes: [], custom: true, demo: { source: "Custom exercise" } };
  await db.query("insert into custom_exercises (id, user_id, data) values ($1,$2,$3) on conflict (id) do update set data = excluded.data", [id, userId, JSON.stringify(data)]);
  return { ok: true, id };
});
