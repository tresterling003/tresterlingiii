import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";
import { readSettings, settingsSchema } from "@/lib/settings";

const patch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  // Merged with the current settings below, then validated as a whole.
  settings: z.record(z.any()).optional(),
  checklist: z.record(z.boolean()).optional(),
});

export const PATCH = route(async (req, userId) => {
  const i = await body(req, patch);
  const u = await db.one<{ settings: any }>("select settings from users where id = $1", [userId]);
  const cur = readSettings(u?.settings);
  const raw = u?.settings ?? {};
  const s: Record<string, any> = i.settings ?? {};
  const next = {
    ...cur,
    ...s,
    reminders: { ...cur.reminders, ...(s.reminders ?? {}) },
    targets: { ...cur.targets, ...(s.targets ?? {}) },
    estimates: { ...cur.estimates, ...(s.estimates ?? {}) },
  };
  const validated = settingsSchema.parse(next);
  const checklist = { ...(raw.checklist ?? {}), ...(i.checklist ?? {}) };
  await db.query("update users set settings = $2, name = coalesce($3, name) where id = $1", [userId, JSON.stringify({ ...validated, checklist }), i.name ?? null]);
  return { ok: true, settings: validated };
});
