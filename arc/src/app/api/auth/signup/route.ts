import { z } from "zod";
import { tx } from "@/lib/db";
import { body, fail, ok, sameOrigin } from "@/lib/api";
import { hashPasscode, rateLimit, recordAttempt, startSession } from "@/lib/auth";
import { AppError } from "@/lib/errors";

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().email().max(200),
  passcode: z.string().min(6, "Use at least 6 characters.").max(100),
  code: z.string().trim().max(200).optional(),
});

/** Anyone with the family code can make an account. The first account is the owner. */
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
    await rateLimit(`signup:${ip}`, 10, 60);
    const input = await body(req, schema);
    const required = process.env.ARC_SETUP_CODE;
    if (required && (input.code ?? "").toUpperCase() !== required.toUpperCase()) {
      await recordAttempt(`signup:${ip}`);
      throw new AppError("forbidden", "That family code isn't right. Ask whoever runs your ARC for it.", 403);
    }
    const hash = await hashPasscode(input.passcode);
    const userId = await tx(async (db) => {
      const taken = await db.one("select 1 as x from users where lower(email) = $1", [input.email]);
      if (taken) throw new AppError("conflict", "There's already an account with that email. Sign in instead.", 409);
      const first = !(await db.one("select 1 as x from users limit 1"));
      const u = await db.one<{ id: string }>(
        "insert into users (name, email, passcode_hash, role, onboarded) values ($1, $2, $3, $4, false) returning id",
        [input.name, input.email, hash, first ? "owner" : "member"],
      );
      return u!.id;
    });
    await startSession(userId);
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
