import { z } from "zod";
import { tx } from "@/lib/db";
import { body, fail, ok, sameOrigin } from "@/lib/api";
import { hashPasscode, startSession } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { buildArcSeason, SEASON_START } from "@/program/arc-season";
import { settingsSchema } from "@/lib/settings";

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  passcode: z.string().min(6, "Use at least 6 characters.").max(100),
  setupCode: z.string().max(200).optional(),
});

/** First-run only: creates the athlete account and loads the season program. */
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const input = await body(req, schema);
    const required = process.env.ARC_SETUP_CODE;
    if (required && input.setupCode !== required) throw new AppError("forbidden", "That setup code isn't right.", 403);
    const hash = await hashPasscode(input.passcode);
    const userId = await tx(async (db) => {
      await db.query("lock table users in exclusive mode");
      const exists = await db.one("select 1 as x from users limit 1");
      if (exists) throw new AppError("closed", "ARC is already set up. Sign in instead.", 409);
      const u = await db.one<{ id: string }>(
        "insert into users (name, passcode_hash, settings) values ($1, $2, $3) returning id",
        [input.name, hash, JSON.stringify(settingsSchema.parse({}))],
      );
      const def = buildArcSeason();
      await db.query(
        "insert into programs (user_id, name, kind, status, start_date, definition) values ($1, $2, $3, 'active', $4, $5)",
        [u!.id, def.name, def.kind, SEASON_START, JSON.stringify(def)],
      );
      return u!.id;
    });
    await startSession(userId);
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
