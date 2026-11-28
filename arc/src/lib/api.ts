import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodSchema } from "zod";
import { AppError } from "./errors";
import { requireUser } from "./auth";

export function ok(data: unknown = { ok: true }, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(e: unknown) {
  if (e instanceof AppError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
  if (e instanceof ZodError) return NextResponse.json({ error: "invalid", message: e.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  console.error(e);
  return NextResponse.json({ error: "server", message: "Something went wrong." }, { status: 500 });
}

/** Same-origin check for state-changing requests (CSRF defense on top of SameSite=Lax cookies). */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (new URL(origin).host !== host) throw new AppError("forbidden", "Cross-site request blocked.", 403);
}

export async function body<T>(req: Request, schema: ZodSchema<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new AppError("invalid", "Expected JSON.");
  }
  return schema.parse(json);
}

/** Wraps an authenticated JSON route. */
export function route(handler: (req: Request, userId: string, ctx: any) => Promise<unknown>) {
  return async (req: Request, ctx: any) => {
    try {
      if (req.method !== "GET") sameOrigin(req);
      const userId = await requireUser();
      const out = await handler(req, userId, ctx);
      return out instanceof Response ? out : ok(out ?? { ok: true });
    } catch (e) {
      return fail(e);
    }
  };
}
