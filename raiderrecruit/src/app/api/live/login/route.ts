import type { NextRequest } from "next/server";
import { z } from "zod";
import { normalizeEmail } from "@/lib/auth/account-validation";
import { logIn } from "@/lib/live/accounts";
import { createSession } from "@/lib/live/auth";
import { liveConfigured } from "@/lib/live/db";
import { fail, readBody, reply, sameOrigin, setSessionCookie } from "@/lib/live/server";

const schema = z.object({ email: z.string().trim().min(1).max(254).transform(normalizeEmail), password: z.string().min(1).max(128) });

export async function POST(req: NextRequest) {
  if (!liveConfigured()) return fail("This app isn't connected to a database yet.", 503);
  if (!sameOrigin(req)) return fail("Bad request.", 403);
  const parsed = schema.safeParse(await readBody(req, 2_000));
  if (!parsed.success) return fail("Enter your email and password.");
  const r = await logIn(parsed.data.email, parsed.data.password);
  if (!r.ok) return fail(r.error, r.status ?? 400, r.field);
  const { token, expires } = await createSession(r.userId, r.programId);
  return setSessionCookie(reply({ ok: true, redirect: r.redirect }), token, expires);
}
