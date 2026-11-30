import type { NextRequest } from "next/server";
import { loadState } from "@/lib/live/repo";
import { actorFrom, clearSessionCookie, reply } from "@/lib/live/server";

/** Everything the signed-in user may see. */
export async function GET(req: NextRequest) {
  const actor = await actorFrom(req);
  if (!actor) return clearSessionCookie(reply({ ok: false, signedIn: false }, 401));
  const state = await loadState(actor);
  return reply({ ok: true, signedIn: true, userId: actor.user.id, state });
}
