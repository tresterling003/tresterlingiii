import type { NextRequest } from "next/server";
import { regenerateCode } from "@/lib/live/accounts";
import { actorFrom, fail, readBody, reply, sameOrigin } from "@/lib/live/server";

/** Coordinators: replace the team code or the coach code (the old one stops working). */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Bad request.", 403);
  const actor = await actorFrom(req);
  if (!actor) return fail("Your session ended. Log in again.", 401);
  if (actor.user.role !== "coordinator") return fail("Only coordinators can do that.", 403);
  const body = await readBody<{ which?: string }>(req, 200);
  if (body?.which !== "join" && body?.which !== "coach") return fail("Unknown code.");
  return reply({ ok: true, code: await regenerateCode(actor.programId, body.which) });
}
