import { z } from "zod";
import { db } from "@/lib/db";
import { body, fail, ok, sameOrigin } from "@/lib/api";
import { rateLimit, recordAttempt, startSession, verifyPasscode } from "@/lib/auth";
import { AppError } from "@/lib/errors";

const schema = z.object({ passcode: z.string().min(1).max(100) });

export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const { passcode } = await body(req, schema);
    const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
    await rateLimit(`login:${ip}`, 8, 15);
    await rateLimit("login:all", 30, 15);
    const u = await db.one<{ id: string; passcode_hash: string }>("select id, passcode_hash from users order by created_at limit 1");
    if (!u || !(await verifyPasscode(passcode, u.passcode_hash))) {
      await recordAttempt(`login:${ip}`);
      await recordAttempt("login:all");
      throw new AppError("bad_login", "Wrong passcode.", 401);
    }
    await startSession(u.id);
    return ok();
  } catch (e) {
    return fail(e);
  }
}
