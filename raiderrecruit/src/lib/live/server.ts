/**
 * Shared helpers for the live API routes (server only).
 */
import type { NextRequest } from "next/server";
import { z } from "zod";
import { normalizeEmail, passwordRule } from "@/lib/auth/account-validation";
import { sessionFromRequest } from "./auth";
import { liveConfigured } from "./db";
import { loadUser, type Actor } from "./repo";

export const noStore = { "cache-control": "no-store" };

export function reply(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { ...noStore, ...headers } });
}

export function fail(error: string, status = 400, field?: string) {
  return reply({ ok: false, error, ...(field ? { field } : {}) }, status);
}

/** Same-origin check for state-changing requests (on top of SameSite cookies). */
export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin fetches from some browsers omit it
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export async function readBody<T>(req: NextRequest, max = 300_000): Promise<T | null> {
  const text = await req.text();
  if (text.length > max) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function actorFrom(req: NextRequest): Promise<Actor | null> {
  if (!liveConfigured()) return null;
  const s = await sessionFromRequest(req);
  if (!s) return null;
  const user = await loadUser(s.programId, s.userId);
  return user ? { user, programId: s.programId } : null;
}

const name = (label: string) =>
  z.string().trim().min(1, `${label} is required.`).max(40, `${label} must be 40 characters or fewer.`)
    .regex(/^[\p{L}][\p{L}\p{M}' .-]*$/u, `${label} can use letters, spaces, apostrophes, periods and hyphens.`);

export const personSchema = z.object({
  firstName: name("First name"),
  lastName: name("Last name"),
  email: z.string().trim().max(254).pipe(z.email("Enter a valid email address.")).transform(normalizeEmail),
  password: passwordRule,
});

export function firstError(e: z.ZodError): { error: string; field?: string } {
  const i = e.issues[0];
  return { error: i?.message ?? "Check the form.", field: i?.path[0] ? String(i.path[0]) : undefined };
}

/** Sign the browser in: set the HttpOnly session cookie. */
export function setSessionCookie(res: Response, token: string, expires: Date) {
  const secure = process.env.NODE_ENV === "production" && process.env.RR_INSECURE_COOKIES !== "1";
  res.headers.append("set-cookie", `rr_session=${token}; Path=/; Expires=${expires.toUTCString()}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
  return res;
}

export function clearSessionCookie(res: Response) {
  res.headers.append("set-cookie", "rr_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax");
  return res;
}
