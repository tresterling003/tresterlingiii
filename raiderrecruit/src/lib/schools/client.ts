import type { SchoolLookupResponse } from "./types";

/**
 * Where the lookup API lives. Empty = same site (the Next.js app on Vercel).
 * The GitHub Pages build sets this to the Vercel deployment at build time.
 */
const BASE = (process.env.NEXT_PUBLIC_LOOKUP_BASE ?? "").replace(/\/$/, "");

/** Sends only the school name and position. Never any athlete data. */
export async function findSchool(query: string, position: string, title?: string): Promise<SchoolLookupResponse> {
  const qs = new URLSearchParams({ q: query, position, ...(title ? { title } : {}) });
  try {
    const res = await fetch(`${BASE}/api/schools/lookup?${qs}`, { headers: { accept: "application/json" } });
    const data = (await res.json()) as SchoolLookupResponse;
    if (!data || typeof data.ok !== "boolean") throw new Error("bad response");
    return data;
  } catch {
    return { ok: false, error: "Can't reach the school lookup right now. Check your connection, or add the school yourself." };
  }
}
