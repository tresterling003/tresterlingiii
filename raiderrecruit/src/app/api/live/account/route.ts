import type { NextRequest } from "next/server";
import { z } from "zod";
import { normalizeEmail, passwordRule } from "@/lib/auth/account-validation";
import { changeEmail, changePassword, deleteAccount } from "@/lib/live/accounts";
import { actorFrom, clearSessionCookie, fail, readBody, reply, sameOrigin } from "@/lib/live/server";

const emailRule = z.string().trim().max(254).pipe(z.email("Enter a valid email address.")).transform(normalizeEmail);

/** Change your email or password, or delete your account. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Bad request.", 403);
  const actor = await actorFrom(req);
  if (!actor) return fail("Your session ended. Log in again.", 401);
  const body = await readBody<{ op?: string; current?: string; next?: string; password?: string; email?: string }>(req, 2_000);
  if (body?.op === "email") {
    const email = emailRule.safeParse(body.email ?? "");
    if (!email.success) return fail(email.error.issues[0]?.message ?? "Enter a valid email address.", 400, "email");
    const r = await changeEmail(actor.programId, actor.user.id, String(body.password ?? ""), email.data);
    return r.ok ? reply({ ok: true }) : fail(r.error, 400, r.field);
  }
  if (body?.op === "password") {
    const rule = passwordRule.safeParse(body.next ?? "");
    if (!rule.success) return fail(rule.error.issues[0]?.message ?? "Choose a stronger password.", 400, "next");
    const r = await changePassword(actor.user.id, String(body.current ?? ""), rule.data);
    return r.ok ? reply({ ok: true }) : fail(r.error, 400, r.field);
  }
  if (body?.op === "delete") {
    const r = await deleteAccount(actor.programId, actor.user, String(body.password ?? ""));
    return r.ok ? clearSessionCookie(reply({ ok: true })) : fail(r.error, 400, "password");
  }
  return fail("Unknown request.");
}
