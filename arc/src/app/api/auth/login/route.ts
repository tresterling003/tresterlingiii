import { z } from "zod";
import { db } from "@/lib/db";
import { body, fail, ok, sameOrigin } from "@/lib/api";
import { rateLimit, recordAttempt, startSession, verifyPasscode } from "@/lib/auth";
import { AppError } from "@/lib/errors";

const schema = z.object({ email: z.string().trim().max(200).optional(), passcode: z.string().min(1).max(100) });

export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const { email, passcode } = await body(req, schema);
    const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
    await rateLimit(`login:${ip}`, 8, 15);
    await rateLimit("login:all", 40, 15);
    const id = (email ?? "").toLowerCase();
    // Email, or (for the original account made before emails existed) the first name.
    const rows = await db.query<{ id: string; passcode_hash: string }>(
      "select id, passcode_hash from users where lower(email) = $1 or (email is null and lower(name) = $1) or ($1 = '' and email is null) order by created_at limit 2",
      [id],
    );
    const u = rows.length === 1 ? rows[0] : undefined;
    if (!u || !(await verifyPasscode(passcode, u.passcode_hash))) {
      await recordAttempt(`login:${ip}`);
      await recordAttempt("login:all");
      throw new AppError("bad_login", "That email and passcode don't match.", 401);
    }
    await startSession(u.id);
    return ok();
  } catch (e) {
    return fail(e);
  }
}
