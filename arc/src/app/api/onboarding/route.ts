import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";
import { profileSchema, settingsFor } from "@/lib/profile";
import { readSettings } from "@/lib/settings";

/** Saves the interview. New people get settings built from their answers; returning people keep theirs, with targets refreshed. */
export const POST = route(async (req, userId) => {
  const profile = profileSchema.parse(await body(req, z.record(z.any())));
  const u = await db.one<{ name: string; settings: unknown; onboarded: boolean }>("select name, settings, onboarded from users where id = $1", [userId]);
  const fresh = settingsFor(profile, u?.name ?? "");
  const next = u?.onboarded
    ? { ...readSettings(u.settings), targets: fresh.targets, level: profile.level, why: profile.why.trim() || readSettings(u.settings).why, trainingTime: profile.trainingTime }
    : fresh;
  await db.query("update users set profile = $2, settings = $3, onboarded = true where id = $1", [userId, JSON.stringify(profile), JSON.stringify(next)]);
  return { ok: true, targets: fresh.targets };
});
