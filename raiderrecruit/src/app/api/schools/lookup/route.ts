import type { NextRequest } from "next/server";
import { lookupSchool, type LookupDebug } from "@/lib/schools/lookup.server";

// Reads a few public pages per lookup; give slow athletics sites time to answer.
export const maxDuration = 30;

/** Sites allowed to call this API from the browser (the app itself is same-origin). */
const ALLOWED_ORIGINS = [/^https:\/\/tresterling003\.github\.io$/, /^https:\/\/raiderrecruit[a-z0-9-]*\.vercel\.app$/, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];

const POSITIONS = new Set(["", "QB", "RB", "FB", "WR", "TE", "OT", "OG", "C", "DT", "DE", "ILB", "OLB", "CB", "S", "K", "P", "LS", "ATH"]);

function cors(req: NextRequest): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  if (!ALLOWED_ORIGINS.some((re) => re.test(origin))) return {};
  return { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, OPTIONS", "access-control-max-age": "86400", vary: "Origin" };
}

export function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: cors(req) });
}

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const query = (p.get("q") ?? "").replace(/\s+/g, " ").trim();
  const title = (p.get("title") ?? "").trim() || undefined;
  // Unknown positions are ignored (the lookup still works, it just can't pick a position coach).
  const rawPosition = (p.get("position") ?? "").toUpperCase();
  const position = POSITIONS.has(rawPosition) ? rawPosition : "";
  const headers = { ...cors(req), "cache-control": "public, s-maxage=21600, stale-while-revalidate=86400" };

  if (query.length < 2 || query.length > 80 || !/^[\p{L}\p{N} .,'&()\-–]+$/u.test(query)) {
    return Response.json({ ok: false, error: "Type a school name (2 to 80 letters)." }, { status: 400, headers: { ...headers, "cache-control": "no-store" } });
  }
  if (title && title.length > 140) {
    return Response.json({ ok: false, error: "Bad request." }, { status: 400, headers: { ...headers, "cache-control": "no-store" } });
  }

  const debug: LookupDebug | undefined = p.get("debug") === "1" ? { tried: [], steps: [] } : p.get("debug") === "2" ? { tried: [], steps: [], snippets: {} } : undefined;
  const today = new Date().toISOString().slice(0, 10);
  try {
    const result = await lookupSchool({ query, title, position, today }, undefined, debug);
    if (debug) {
      // Compact view for checking the lookup against real schools.
      const summary = result.ok
        ? { school: result.school, best: result.bestIndex !== null ? result.coaches[result.bestIndex] : null, total: result.coaches.length, withEmail: result.coaches.filter((c) => c.email).length,
            roles: result.coaches.filter((c) => c.roles.length).map((c) => `${c.name} | ${c.title} | ${c.roles.join(",")} | ${c.email ?? "-"}`), notes: result.notes, sources: result.sources.map((s) => s.url), candidates: result.candidates.map((c) => c.title) }
        : result;
      return Response.json({ summary, steps: debug.steps, tried: debug.tried, snippets: debug.snippets }, { headers: { "cache-control": "no-store" } });
    }
    return Response.json(result, { status: 200, headers: result.ok ? headers : { ...headers, "cache-control": "public, s-maxage=600" } });
  } catch {
    return Response.json({ ok: false, error: "Lookup failed. Try again, or add the school yourself." }, { status: 502, headers: { ...headers, "cache-control": "no-store" } });
  }
}
