/*
 * POST /api/join  { code, password }
 *
 * Someone opened an invite link (/#/join/<code>) and chose a password. With the server-only
 * Supabase key this creates their account (already confirmed, so no email is needed) or, if
 * they already have one, sets the new password. The link then stops working.
 *
 * Runs as a Vercel Function. Locally, vite.config.ts serves the same handler. Keep this file
 * self-contained (no imports from src/), so Vercel can build it on its own.
 */

export interface JoinEnv {
  url?: string;
  key?: string;
}

export interface JoinResult {
  status: number;
  body: { email?: string; error?: string };
}

const CODE = /^[0-9a-f]{40}$/;
const MIN_PASSWORD = 8;

/** Supabase address and server key, as Vercel's Supabase integration names them. */
export function serverEnv(env: Record<string, string | undefined> = process.env): JoinEnv {
  return {
    url: env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL,
    key: env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

const LINK_PROBLEM: Record<string, string> = {
  used: 'This link has already been used. If you forgot your password, ask for a new link.',
  expired: 'This link has expired (links last 7 days). Ask for a new one.',
  removed: 'This person no longer has access to Lobby TV.',
  invalid: 'This link is not valid. Check that you copied all of it, or ask for a new one.',
};

async function call(env: Required<JoinEnv>, path: string, method: string, body: unknown): Promise<{ ok: boolean; status: number; data: unknown }> {
  const response = await fetch(env.url.replace(/\/+$/, '') + path, {
    method,
    headers: {
      apikey: env.key,
      Authorization: `Bearer ${env.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: response.ok, status: response.status, data };
}

function authMessage(data: unknown): string {
  if (data && typeof data === 'object') {
    const d = data as { msg?: string; message?: string; error_description?: string; error_code?: string; code?: string };
    if (d.error_code === 'weak_password' || d.code === 'weak_password') {
      return 'Please choose a stronger password (longer, or mix in numbers and symbols).';
    }
    return d.msg || d.message || d.error_description || 'Could not save the password.';
  }
  return 'Could not save the password.';
}

export async function handleJoin(input: unknown, env: JoinEnv): Promise<JoinResult> {
  const { code, password } = (input && typeof input === 'object' ? input : {}) as { code?: unknown; password?: unknown };
  if (typeof code !== 'string' || !CODE.test(code)) {
    return { status: 400, body: { error: LINK_PROBLEM.invalid } };
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 72) {
    return { status: 400, body: { error: `Please choose a password with at least ${MIN_PASSWORD} characters.` } };
  }
  if (!env.url || !env.key) {
    return { status: 503, body: { error: 'Invite links are not set up on this website yet (its Supabase server settings are missing).' } };
  }
  const server = env as Required<JoinEnv>;

  const found = await call(server, '/rest/v1/rpc/invite_for_join', 'POST', { p_code: code });
  if (!found.ok) {
    console.error('invite_for_join failed', found.status, found.data);
    return { status: 502, body: { error: 'Lobby TV could not check this link. Please try again in a minute.' } };
  }
  const row = Array.isArray(found.data) ? (found.data[0] as { email?: string; user_id?: string | null } | undefined) : undefined;
  if (!row?.email) {
    const info = await call(server, '/rest/v1/rpc/invite_info', 'POST', { p_code: code });
    const status = info.ok && info.data && typeof info.data === 'object' ? String((info.data as { status?: string }).status) : 'invalid';
    return { status: 410, body: { error: LINK_PROBLEM[status] || LINK_PROBLEM.invalid } };
  }

  const saved = row.user_id
    ? await call(server, `/auth/v1/admin/users/${encodeURIComponent(row.user_id)}`, 'PUT', { password, email_confirm: true })
    : await call(server, '/auth/v1/admin/users', 'POST', { email: row.email, password, email_confirm: true });
  if (!saved.ok) {
    if (saved.status >= 500) console.error('saving the account failed', saved.status, saved.data);
    return { status: saved.status >= 500 ? 502 : 400, body: { error: authMessage(saved.data) } };
  }

  const used = await call(server, '/rest/v1/rpc/invite_used', 'POST', { p_code: code });
  if (!used.ok) console.error('invite_used failed', used.status, used.data);
  return { status: 200, body: { email: row.email } };
}

export default {
  async fetch(request: Request): Promise<Response> {
    const headers = { 'Cache-Control': 'no-store' };
    if (request.method !== 'POST') {
      return Response.json({ error: 'Use POST.' }, { status: 405, headers: { ...headers, Allow: 'POST' } });
    }
    let input: unknown = null;
    try {
      input = await request.json();
    } catch {
      return Response.json({ error: 'Send JSON.' }, { status: 400, headers });
    }
    try {
      const result = await handleJoin(input, serverEnv());
      return Response.json(result.body, { status: result.status, headers });
    } catch (error) {
      console.error('join failed', error);
      return Response.json({ error: 'Lobby TV could not finish this. Please try again in a minute.' }, { status: 502, headers });
    }
  },
};
