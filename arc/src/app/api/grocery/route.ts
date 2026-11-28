export const dynamic = "force-dynamic";
import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";
import { GROCERY_DEFAULT } from "@/program/nutrition";

export const GET = route(async (_req, userId) => {
  return db.query("select id, name, category, checked from grocery_items where user_id = $1 order by category, created_at", [userId]);
});

const add = z.object({ name: z.string().trim().min(1).max(80), category: z.string().max(40).optional() });
export const POST = route(async (req, userId) => {
  const i = await body(req, add);
  return db.one("insert into grocery_items (user_id, name, category) values ($1,$2,$3) returning id, name, category, checked", [userId, i.name, i.category || "Other"]);
});

const upd = z.object({ id: z.string().uuid().optional(), checked: z.boolean().optional(), action: z.enum(["toggle", "delete", "clear_checked", "reset_default"]) });
export const PATCH = route(async (req, userId) => {
  const i = await body(req, upd);
  if (i.action === "toggle" && i.id) await db.query("update grocery_items set checked = $3 where id = $1 and user_id = $2", [i.id, userId, !!i.checked]);
  if (i.action === "delete" && i.id) await db.query("delete from grocery_items where id = $1 and user_id = $2", [i.id, userId]);
  if (i.action === "clear_checked") await db.query("update grocery_items set checked = false where user_id = $1", [userId]);
  if (i.action === "reset_default") {
    await db.query("delete from grocery_items where user_id = $1", [userId]);
    for (const g of GROCERY_DEFAULT) await db.query("insert into grocery_items (user_id, name, category) values ($1,$2,$3)", [userId, g.name, g.category]);
  }
  return { ok: true };
});
