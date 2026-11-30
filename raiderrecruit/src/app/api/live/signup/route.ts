import type { NextRequest } from "next/server";
import { z } from "zod";
import { joinWithCode } from "@/lib/live/accounts";
import { createSession } from "@/lib/live/auth";
import { liveConfigured } from "@/lib/live/db";
import { fail, firstError, personSchema, readBody, reply, sameOrigin, setSessionCookie } from "@/lib/live/server";

const schema = personSchema.extend({ code: z.string().trim().min(1, "Enter the code your coach gave you.").max(40) });

/** Join the program with the team code, the coach code or a personal invite. */
export async function POST(req: NextRequest) {
  if (!liveConfigured()) return fail("This app isn't connected to a database yet.", 503);
  if (!sameOrigin(req)) return fail("Bad request.", 403);
  const parsed = schema.safeParse(await readBody(req, 5_000));
  if (!parsed.success) { const e = firstError(parsed.error); return fail(e.error, 400, e.field); }
  const r = await joinWithCode(parsed.data);
  if (!r.ok) return fail(r.error, r.status ?? 400, r.field);
  const { token, expires } = await createSession(r.userId, r.programId);
  return setSessionCookie(reply({ ok: true, redirect: r.redirect }), token, expires);
}
