/**
 * Live-mode accounts (server only): setting up the program, joining with a
 * code, logging in, changing a password and deleting an account.
 *
 * Joining is invite-only:
 *   • the coordinator who sets up the program needs the one-time setup code
 *     (RR_SETUP_CODE, set in Vercel);
 *   • athletes join with the team code or a personal invite link;
 *   • other coaches join with the coach code.
 * Coordinators can change both codes at any time.
 */
import { emptyAthlete, starterResources } from "@/lib/demo/seed";
import { DEFAULT_EMAIL_SETTINGS } from "@/lib/email/rules";
import type { AppNotification, Athlete, DemoUser } from "@/lib/types";
import { clearFailures, hashPassword, newCode, newId, recordFailure, throttled, verifyPassword } from "./auth";
import { bumpRev, getDb, type Statement } from "./db";

export type AccountResult = { ok: true; userId: string; programId: string; redirect: string } | { ok: false; error: string; field?: string; status?: number };

const rec = (programId: string, kind: string, id: string, data: unknown, athleteId: string | null = null, userId: string | null = null): Statement => ({
  text: "insert into rr_records (program_id, kind, id, athlete_id, user_id, data) values ($1, $2, $3, $4, $5, $6::jsonb)",
  params: [programId, kind, id, athleteId, userId, JSON.stringify(data)],
});

async function emailTaken(email: string): Promise<boolean> {
  const rows = await (await getDb()).query("select 1 from rr_credentials where email = $1", [email]);
  return rows.length > 0;
}

export async function programCount(): Promise<number> {
  const rows = await (await getDb()).query<{ n: number | string }>("select count(*) as n from rr_programs");
  return Number(rows[0]?.n ?? 0);
}

interface Person { firstName: string; lastName: string; email: string; password: string }

/** First run: the head coordinator creates the program. */
export async function setupProgram(input: Person & { setupCode: string; programName: string }): Promise<AccountResult> {
  const expected = process.env.RR_SETUP_CODE ?? "";
  if (expected.length < 8) return { ok: false, error: "This app hasn't been given a setup code yet. Ask the person who deployed it.", status: 503 };
  if (input.setupCode.trim().toUpperCase() !== expected.trim().toUpperCase()) return { ok: false, error: "That setup code isn't right.", field: "setupCode", status: 403 };
  if ((await programCount()) > 0) return { ok: false, error: "This app is already set up. Log in instead.", status: 409 };
  if (await emailTaken(input.email)) return { ok: false, error: "That email already has an account.", field: "email", status: 409 };
  const now = new Date().toISOString();
  const programId = newId("prg");
  const userId = newId("u");
  const user: DemoUser = {
    id: userId, role: "coordinator", displayName: `${input.firstName} ${input.lastName}`.trim(), email: input.email,
    title: "Recruiting Coordinator", createdAt: now, lastActiveAt: now, isOwner: true, joined: true,
  };
  const creds = await hashPassword(input.password);
  const name = input.programName.trim().slice(0, 80) || "Sunnyvale Raiders Football";
  await (await getDb()).batch([
    { text: "insert into rr_programs (id, name, join_code, coach_code) values ($1, $2, $3, $4)", params: [programId, name, newCode("TEAM"), newCode("COACH")] },
    { text: "insert into rr_credentials (user_id, program_id, email, salt, hash, iterations) values ($1, $2, $3, $4, $5, $6)", params: [userId, programId, input.email, creds.salt, creds.hash, creds.iterations] },
    rec(programId, "users", userId, user, null, userId),
    rec(programId, "settings", "email", { ...DEFAULT_EMAIL_SETTINGS }),
    ...starterResources(now).map((r) => rec(programId, "resources", r.id, r)),
  ]);
  return { ok: true, userId, programId, redirect: "/coordinator" };
}

/** Join with the team code (athlete), the coach code (coach) or a personal invite. */
export async function joinWithCode(input: Person & { code: string }): Promise<AccountResult> {
  const db = await getDb();
  const code = input.code.trim().toUpperCase().replace(/\s+/g, "");
  if (!code) return { ok: false, error: "Enter the code your coach gave you.", field: "code" };
  if (await throttled(`join:${code}`)) return { ok: false, error: "Too many tries. Wait 15 minutes and try again.", status: 429 };
  if (await emailTaken(input.email)) return { ok: false, error: "That email already has an account. Log in instead.", field: "email", status: 409 };

  const programs = await db.query<{ id: string; join_code: string; coach_code: string }>(
    "select id, join_code, coach_code from rr_programs where upper(join_code) = $1 or upper(coach_code) = $1", [code]);
  const invited = programs.length ? [] : await db.query<{ program_id: string; data: DemoUser }>(
    "select program_id, data from rr_records where kind = 'users' and upper(data->>'inviteCode') = $1 and coalesce((data->>'joined')::boolean, false) = false", [code]);
  if (!programs.length && !invited.length) {
    await recordFailure(`join:${code}`);
    return { ok: false, error: "That code didn't work. Check it with your coach.", field: "code", status: 404 };
  }
  const now = new Date().toISOString();
  const creds = await hashPassword(input.password);
  const displayName = `${input.firstName} ${input.lastName}`.trim();
  const statements: Statement[] = [];
  let programId: string;
  let user: DemoUser;
  let athlete: Athlete | null = null;

  if (invited.length) {
    // A coordinator added this player: claim that record and keep what they entered.
    programId = invited[0]!.program_id;
    const existing = invited[0]!.data;
    user = { ...existing, displayName, email: input.email, joined: true, inviteCode: undefined, lastActiveAt: now };
    delete user.inviteCode;
    statements.push({ text: "update rr_records set data = $3::jsonb, updated_at = now() where program_id = $1 and kind = 'users' and id = $2", params: [programId, user.id, JSON.stringify(user)] });
    if (user.athleteId) {
      const rows = await db.query<{ data: Athlete }>("select data from rr_records where program_id = $1 and kind = 'athletes' and id = $2", [programId, user.athleteId]);
      if (rows[0]) {
        athlete = { ...rows[0].data, basic: { ...rows[0].data.basic, firstName: input.firstName, lastName: input.lastName }, updatedAt: now };
        statements.push({ text: "update rr_records set data = $3::jsonb, updated_at = now() where program_id = $1 and kind = 'athletes' and id = $2", params: [programId, athlete.id, JSON.stringify(athlete)] });
      }
    }
  } else {
    const p = programs[0]!;
    programId = p.id;
    const role = p.coach_code.toUpperCase() === code ? "coordinator" : "athlete";
    const userId = newId("u");
    const athleteId = role === "athlete" ? newId("a") : undefined;
    user = { id: userId, role, displayName, email: input.email, athleteId, createdAt: now, lastActiveAt: now, joined: true, ...(role === "coordinator" ? { title: "Coach" } : {}) };
    statements.push(rec(programId, "users", userId, user, athleteId ?? null, userId));
    if (athleteId) {
      const blank = emptyAthlete(athleteId, userId, now);
      athlete = { ...blank, basic: { ...blank.basic, firstName: input.firstName, lastName: input.lastName } };
      statements.push(rec(programId, "athletes", athleteId, athlete, athleteId, userId));
      statements.push(rec(programId, "progress", athleteId, [], athleteId));
    }
  }
  statements.push({
    text: "insert into rr_credentials (user_id, program_id, email, salt, hash, iterations) values ($1, $2, $3, $4, $5, $6)",
    params: [user.id, programId, input.email, creds.salt, creds.hash, creds.iterations],
  });
  // Let the coordinators know someone joined.
  const coordinators = await db.query<{ id: string }>("select id from rr_records where program_id = $1 and kind = 'users' and data->>'role' = 'coordinator'", [programId]);
  for (const c of coordinators) {
    if (c.id === user.id) continue;
    const n: AppNotification = {
      id: newId("n"), recipientUserId: c.id, createdAt: now, readAt: null, demo: false, category: "roster", priority: "normal",
      title: user.role === "athlete" ? `${displayName} joined the team` : `${displayName} joined as a coach`,
      body: user.role === "athlete" ? "They'll show on your roster. Their profile fills in as they set it up." : "They can see the whole roster.",
      href: athlete ? `/coordinator/athletes/${athlete.id}` : "/coordinator/settings",
    };
    statements.push(rec(programId, "notifications", n.id, n, null, c.id));
  }
  statements.push(bumpRev(programId));
  await db.batch(statements);
  await clearFailures(`join:${code}`);
  const redirect = user.role === "coordinator" ? "/coordinator" : athlete && athlete.onboarding.status === "complete" ? "/athlete" : "/onboarding";
  return { ok: true, userId: user.id, programId, redirect };
}

export async function logIn(email: string, password: string): Promise<AccountResult> {
  const key = `login:${email}`;
  if (await throttled(key)) return { ok: false, error: "Too many tries. Wait 15 minutes and try again.", status: 429 };
  const db = await getDb();
  const rows = await db.query<{ user_id: string; program_id: string; salt: string; hash: string; iterations: number }>(
    "select user_id, program_id, salt, hash, iterations from rr_credentials where email = $1", [email]);
  const c = rows[0];
  if (!c || !(await verifyPassword(password, c.salt, c.hash, c.iterations))) {
    await recordFailure(key);
    return { ok: false, error: "Email or password is incorrect.", status: 401 };
  }
  await clearFailures(key);
  const u = await db.query<{ data: DemoUser }>("select data from rr_records where program_id = $1 and kind = 'users' and id = $2", [c.program_id, c.user_id]);
  const user = u[0]?.data;
  if (!user) return { ok: false, error: "That account was removed.", status: 401 };
  let redirect = "/coordinator";
  if (user.role === "athlete") {
    const a = await db.query<{ data: Athlete }>("select data from rr_records where program_id = $1 and kind = 'athletes' and id = $2", [c.program_id, user.athleteId ?? ""]);
    redirect = a[0]?.data.onboarding.status === "complete" ? "/athlete" : "/onboarding";
  }
  return { ok: true, userId: user.id, programId: c.program_id, redirect };
}

export async function changePassword(userId: string, current: string, next: string): Promise<{ ok: true } | { ok: false; error: string; field?: string }> {
  const db = await getDb();
  const rows = await db.query<{ salt: string; hash: string; iterations: number }>("select salt, hash, iterations from rr_credentials where user_id = $1", [userId]);
  const c = rows[0];
  if (!c || !(await verifyPassword(current, c.salt, c.hash, c.iterations))) return { ok: false, error: "Current password is incorrect.", field: "current" };
  const creds = await hashPassword(next);
  await db.query("update rr_credentials set salt = $2, hash = $3, iterations = $4 where user_id = $1", [userId, creds.salt, creds.hash, creds.iterations]);
  return { ok: true };
}

/** Change the sign-in email (also the email shown in your recruiting emails). Needs your password. */
export async function changeEmail(programId: string, userId: string, password: string, nextEmail: string): Promise<{ ok: true } | { ok: false; error: string; field?: string }> {
  const db = await getDb();
  const rows = await db.query<{ salt: string; hash: string; iterations: number; email: string }>("select salt, hash, iterations, email from rr_credentials where user_id = $1", [userId]);
  const c = rows[0];
  if (!c || !(await verifyPassword(password, c.salt, c.hash, c.iterations))) return { ok: false, error: "Password is incorrect.", field: "password" };
  if (c.email === nextEmail) return { ok: true };
  const taken = await db.query("select 1 from rr_credentials where email = $1 and user_id <> $2", [nextEmail, userId]);
  if (taken.length) return { ok: false, error: "Someone already uses that email.", field: "email" };
  await db.batch([
    { text: "update rr_credentials set email = $2 where user_id = $1", params: [userId, nextEmail] },
    { text: "update rr_records set data = jsonb_set(data, '{email}', to_jsonb($3::text)), updated_at = now() where program_id = $1 and kind = 'users' and id = $2", params: [programId, userId, nextEmail] },
    bumpRev(programId),
  ]);
  return { ok: true };
}

/** Deletes the account and everything that belongs to it. The program owner can't delete themselves. */
export async function deleteAccount(programId: string, user: DemoUser, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (user.isOwner) return { ok: false, error: "You set up this program, so your account can't be deleted here." };
  const db = await getDb();
  const rows = await db.query<{ salt: string; hash: string; iterations: number }>("select salt, hash, iterations from rr_credentials where user_id = $1", [user.id]);
  const c = rows[0];
  if (!c || !(await verifyPassword(password, c.salt, c.hash, c.iterations))) return { ok: false, error: "Password is incorrect." };
  await db.batch([
    ...(user.athleteId ? [{ text: "delete from rr_records where program_id = $1 and athlete_id = $2", params: [programId, user.athleteId] }] : []),
    { text: "delete from rr_records where program_id = $1 and (user_id = $2 and kind in ('users', 'notifications'))", params: [programId, user.id] },
    { text: "delete from rr_credentials where user_id = $1", params: [user.id] },
    { text: "delete from rr_sessions where user_id = $1", params: [user.id] },
    bumpRev(programId),
  ]);
  return { ok: true };
}

export async function regenerateCode(programId: string, which: "join" | "coach"): Promise<string> {
  const code = newCode(which === "join" ? "TEAM" : "COACH");
  await (await getDb()).query(`update rr_programs set ${which === "join" ? "join_code" : "coach_code"} = $2, rev = rev + 1 where id = $1`, [programId, code]);
  return code;
}
