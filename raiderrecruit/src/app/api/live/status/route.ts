import { liveConfigured } from "@/lib/live/db";
import { programCount } from "@/lib/live/accounts";
import { reply } from "@/lib/live/server";

/** Is this deployment connected to a database, and has the program been set up? */
export async function GET() {
  if (!liveConfigured()) return reply({ configured: false, hasProgram: false, setupReady: false });
  try {
    return reply({ configured: true, hasProgram: (await programCount()) > 0, setupReady: (process.env.RR_SETUP_CODE ?? "").length >= 8 });
  } catch {
    return reply({ configured: true, hasProgram: false, setupReady: false, error: "The database isn't reachable right now." }, 503);
  }
}
