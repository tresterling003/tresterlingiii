import type { NextRequest } from "next/server";
import { loadState, programRev } from "@/lib/live/repo";
import { actorFrom, clearSessionCookie, reply } from "@/lib/live/server";

/**
 * Everything the signed-in user may see. Background refreshes pass the
 * version they already have (?v=); if nothing changed, no data is sent.
 */
export async function GET(req: NextRequest) {
  const actor = await actorFrom(req);
  if (!actor) return clearSessionCookie(reply({ ok: false, signedIn: false }, 401));
  // Read the version first: a write during the load just means one extra refresh later.
  const version = await programRev(actor.programId);
  if (req.nextUrl.searchParams.get("v") === version) return reply({ ok: true, signedIn: true, userId: actor.user.id, unchanged: true, version });
  const state = await loadState(actor);
  return reply({ ok: true, signedIn: true, userId: actor.user.id, state, version });
}
