export const dynamic = "force-dynamic";
import { z } from "zod";
import { db, tx } from "@/lib/db";
import { body, route } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { programSchema } from "@/program/schema";
import { EXERCISE_MAP } from "@/program/exercises";
import { buildArcSeason, SEASON_START } from "@/program/arc-season";
import { buildTemplate, planTemplate } from "@/program/templates";
import { personalize } from "@/program/personalize";
import { loadUser } from "@/lib/context";
import { todayIn } from "@/lib/dates";
import { readSettings } from "@/lib/settings";
import type { Db } from "@/lib/db";

const ISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** When a program with an event date becomes active, the countdown follows it. */
async function syncEvent(d: Db, userId: string, def: { raceDate?: string; raceName?: string; name: string }) {
  if (!def.raceDate) return;
  const u = await d.one<{ settings: any }>("select settings from users where id = $1", [userId]);
  const s = { ...readSettings(u?.settings), raceDate: def.raceDate, raceName: def.raceName ? `${def.raceName}: ${def.name}` : def.name };
  await d.query("update users set settings = settings || $2::jsonb where id = $1", [userId, JSON.stringify({ raceDate: s.raceDate, raceName: s.raceName })]);
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("import"), json: z.string().max(3_000_000), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
  z.object({ action: z.literal("duplicate"), id: z.string().uuid() }),
  z.object({ action: z.literal("archive"), id: z.string().uuid() }),
  z.object({ action: z.literal("complete"), id: z.string().uuid() }),
  z.object({ action: z.literal("activate"), id: z.string().uuid(), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("rename"), id: z.string().uuid(), name: z.string().trim().min(1).max(120) }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() }),
  z.object({ action: z.literal("reload_season") }),
  z.object({ action: z.literal("template_preview"), template: z.enum(["athlete", "shred", "pilates", "arc-season", "hyrox"]), startDate: ISO.optional(), eventDate: ISO.optional() }),
  z.object({ action: z.literal("template"), template: z.enum(["athlete", "shred", "pilates", "arc-season", "hyrox"]), startDate: ISO.optional(), eventDate: ISO.optional(), activate: z.boolean().optional() }),
]);

export const GET = route(async (_req, userId) =>
  db.query("select id, name, kind, status, start_date::text, created_at::text, jsonb_array_length(definition->'weeks') as weeks from programs where user_id = $1 order by status = 'active' desc, updated_at desc", [userId]),
);

export const POST = route(async (req, userId) => {
  const i = await body(req, schema);
  if (i.action === "import") {
    let parsed: unknown;
    try { parsed = JSON.parse(i.json); } catch { throw new AppError("invalid", "That isn't valid JSON."); }
    const r = programSchema.safeParse(parsed);
    if (!r.success) throw new AppError("invalid", `Program format problem: ${r.error.issues[0]?.path.join(".")} ${r.error.issues[0]?.message}`);
    const custom = new Set((await db.query<{ id: string }>("select id from custom_exercises where user_id = $1", [userId])).map((x) => x.id));
    const unknown = new Set<string>();
    for (const w of r.data.weeks) for (const wo of w.workouts) for (const b of wo.blocks) if (!EXERCISE_MAP.has(b.exerciseId) && !custom.has(b.exerciseId)) unknown.add(b.exerciseId);
    if (unknown.size) throw new AppError("invalid", `Unknown exercises: ${[...unknown].slice(0, 6).join(", ")}. Add them as custom exercises first, or use library ids.`);
    const row = await db.one<{ id: string }>("insert into programs (user_id, name, kind, status, start_date, definition) values ($1,$2,$3,'draft',$4,$5) returning id", [userId, r.data.name, r.data.kind, i.startDate ?? null, JSON.stringify(r.data)]);
    return { ok: true, id: row!.id };
  }
  if (i.action === "template_preview" || i.action === "template") {
    const user = await loadUser(userId);
    if (!user) throw new AppError("not_found", "No user.", 404);
    if (i.template === "arc-season" && user.role !== "owner") throw new AppError("forbidden", "That season was written for one athlete. Pick another program.", 403);
    const plan = planTemplate(i.template, todayIn(user?.timezone ?? "America/Chicago"), { startDate: i.startDate, eventDate: i.eventDate });
    if (!plan.ok) throw new AppError("invalid", plan.message);
    if (i.action === "template_preview") return { ok: true, plan };
    const base = buildTemplate(i.template, plan.weeks, plan.eventDate, user.profile.sex);
    const def = i.template === "arc-season" ? base : personalize(base, user.profile, user.name);
    const id = await tx(async (d) => {
      if (i.activate) await d.query("update programs set status = 'draft', updated_at = now() where user_id = $1 and status = 'active'", [userId]);
      const row = await d.one<{ id: string }>(
        "insert into programs (user_id, name, kind, status, start_date, definition) values ($1,$2,$3,$4,$5,$6) returning id",
        [userId, def.name, def.kind, i.activate ? "active" : "draft", plan.startDate, JSON.stringify(def)],
      );
      if (i.activate) await syncEvent(d, userId, def);
      return row!.id;
    });
    return { ok: true, id, plan };
  }
  if (i.action === "reload_season") {
    const def = buildArcSeason();
    const row = await db.one<{ id: string }>("insert into programs (user_id, name, kind, status, start_date, definition) values ($1,$2,$3,'draft',$4,$5) returning id", [userId, def.name + " (fresh copy)", def.kind, SEASON_START, JSON.stringify(def)]);
    return { ok: true, id: row!.id };
  }
  return tx(async (d) => {
    const p = await d.one<{ id: string; name: string; kind: string; status: string; start_date: string | null; definition: any }>(
      "select id, name, kind, status, start_date::text, definition from programs where id = $1 and user_id = $2",
      [i.id, userId],
    );
    if (!p) throw new AppError("not_found", "Program not found.", 404);
    switch (i.action) {
      case "duplicate": {
        const def = { ...p.definition, name: `${p.name} (copy)` };
        const row = await d.one<{ id: string }>("insert into programs (user_id, name, kind, status, start_date, definition) values ($1,$2,$3,'draft',$4,$5) returning id", [userId, def.name, p.kind, p.start_date, JSON.stringify(def)]);
        return { ok: true, id: row!.id };
      }
      case "archive":
      case "complete":
        await d.query("update programs set status = $3, updated_at = now() where id = $1 and user_id = $2", [p.id, userId, i.action === "archive" ? "archived" : "completed"]);
        return { ok: true };
      case "activate":
        await d.query("update programs set status = 'draft', updated_at = now() where user_id = $1 and status = 'active'", [userId]);
        await d.query("update programs set status = 'active', start_date = $3, updated_at = now() where id = $1 and user_id = $2", [p.id, userId, i.startDate]);
        await syncEvent(d, userId, p.definition);
        return { ok: true };
      case "rename":
        await d.query("update programs set name = $3, definition = jsonb_set(definition, '{name}', to_jsonb($3::text)), updated_at = now() where id = $1 and user_id = $2", [p.id, userId, i.name]);
        return { ok: true };
      case "delete": {
        if (p.status === "active") throw new AppError("invalid", "Activate another program before deleting this one.");
        const used = await d.one<{ n: number }>("select count(*)::int as n from workout_logs where program_id = $1", [p.id]);
        if ((used?.n ?? 0) > 0) throw new AppError("invalid", "This program has logged workouts. Archive it instead so your history stays.");
        await d.query("delete from programs where id = $1 and user_id = $2", [p.id, userId]);
        return { ok: true };
      }
    }
  });
});
