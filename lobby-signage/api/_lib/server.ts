/*
 * Shared by the Vercel functions in api/: talks to Supabase with the server-only key.
 * Files in api/_lib are helpers, not web addresses (Vercel skips names starting with _).
 * Imports between these files end in .js: that is what they are called once built.
 */

export interface ServerEnv {
  url: string;
  key: string;
}

/** Supabase address and server key, as Vercel's Supabase integration names them. Null if missing. */
export function serverEnv(env: Record<string, string | undefined> = process.env): ServerEnv | null {
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/+$/, ''), key } : null;
}

export class ServerError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** One call to Supabase (REST or Auth) with the server key; throws ServerError when it fails. */
export async function call<T = unknown>(
  env: ServerEnv,
  path: string,
  init: { method?: string; body?: unknown; prefer?: string; bearer?: string } = {},
): Promise<T> {
  const response = await fetch(env.url + path, {
    method: init.method ?? 'GET',
    headers: {
      apikey: env.key,
      Authorization: `Bearer ${init.bearer ?? env.key}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const message =
      data && typeof data === 'object' ? String((data as { message?: string; msg?: string }).message ?? (data as { msg?: string }).msg ?? '') : '';
    throw new ServerError(response.status, message || `Supabase answered ${response.status}`);
  }
  return data as T;
}

export const rpc = <T = unknown>(env: ServerEnv, name: string, args: Record<string, unknown> = {}) =>
  call<T>(env, `/rest/v1/rpc/${name}`, { method: 'POST', body: args });

/** The signed-in person behind a request, if they are on the admin list. */
export async function adminFromRequest(env: ServerEnv, request: Request): Promise<{ id: string; email: string } | null> {
  const auth = request.headers.get('authorization') || '';
  const token = /^Bearer\s+(.+)$/i.exec(auth)?.[1];
  if (!token) return null;
  let user: { id?: string; email?: string };
  try {
    user = await call<{ id?: string; email?: string }>(env, '/auth/v1/user', { bearer: token });
  } catch {
    return null;
  }
  const email = (user.email || '').toLowerCase();
  if (!user.id || !email) return null;
  const rows = await call<unknown[]>(env, `/rest/v1/admin_emails?select=email&email=eq.${encodeURIComponent(email)}`);
  return Array.isArray(rows) && rows.length ? { id: user.id, email } : null;
}

export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...extra } });

/** "7:42 PM" in the facility's time zone. */
export function clockTime(at: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(at));
  } catch {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(at));
  }
}

/** "YYYY-MM-DD" in a time zone. */
export function dateIn(at: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(at));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
