import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";

const schema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  waterDelta: z.number().int().min(-200).max(200).optional(),
  proteinAnchors: z.number().int().min(0).max(6).optional(),
  fruit: z.boolean().optional(),
  noGraze: z.boolean().optional(),
});

export const POST = route(async (req, userId) => {
  const i = await body(req, schema);
  const row = await db.one(
    `insert into nutrition_days (user_id, day, water_oz, protein_anchors, fruit, no_graze)
     values ($1, $2, greatest(0, least(400, coalesce($3, 0))), coalesce($4, 0), coalesce($5, false), coalesce($6, false))
     on conflict (user_id, day) do update set
       water_oz = greatest(0, least(400, nutrition_days.water_oz + coalesce($3, 0))),
       protein_anchors = coalesce($4, nutrition_days.protein_anchors),
       fruit = coalesce($5, nutrition_days.fruit),
       no_graze = coalesce($6, nutrition_days.no_graze)
     returning water_oz, protein_anchors, fruit, no_graze`,
    [userId, i.day, i.waterDelta ?? null, i.proteinAnchors ?? null, i.fruit ?? null, i.noGraze ?? null],
  );
  return row;
});
