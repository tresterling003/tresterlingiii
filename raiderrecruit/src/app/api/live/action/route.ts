import type { NextRequest } from "next/server";
// Importing the actions registers them by name.
import "@/lib/data/actions";
import "@/lib/data/program-actions";
import { GuardError, loadState, persist, runInContext, scopeFor } from "@/lib/live/repo";
import { actorFrom, fail, readBody, reply, sameOrigin } from "@/lib/live/server";
import { ACTION_REGISTRY } from "@/lib/live/sync";
import { checkArgs } from "@/lib/live/validate";

export const maxDuration = 30;

/**
 * Runs one action for the signed-in user. The first argument of every action
 * is the acting user, and it always comes from the session, never the request.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Bad request.", 403);
  const actor = await actorFrom(req);
  if (!actor) return fail("Your session ended. Log in again.", 401);
  const body = await readBody<{ name?: string; args?: unknown[]; uids?: string[] }>(req);
  const fn = body?.name ? ACTION_REGISTRY[body.name] : undefined;
  if (!body || !fn || !Array.isArray(body.args)) return fail("Unknown action.", 400);
  const checked = checkArgs(body.name!, body.args);
  if (!checked.ok) return fail(checked.error, 400);
  const args = [...checked.args];
  args[0] = actor.user.id;
  const uids = Array.isArray(body.uids) ? body.uids.filter((u) => typeof u === "string").slice(0, 500) : [];

  const before = await loadState(actor);
  let result: unknown;
  let after;
  try {
    ({ result, state: after } = runInContext(before, uids, () => fn(...args)));
  } catch (e) {
    console.error("action failed", body.name, e);
    return fail("Something went wrong saving that. Try again.", 500);
  }
  const failed = !!result && typeof result === "object" && (result as { ok?: boolean }).ok === false;
  if (failed) return reply({ ok: true, result, state: scopeFor(actor, before) });
  try {
    await persist(actor, before, after);
  } catch (e) {
    if (e instanceof GuardError) return reply({ ok: false, error: e.message, state: scopeFor(actor, before) }, 403);
    console.error("persist failed", body.name, e);
    return fail("Couldn't save that. Try again.", 500);
  }
  return reply({ ok: true, result, state: scopeFor(actor, after) });
}
