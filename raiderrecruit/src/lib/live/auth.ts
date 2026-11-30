/**
 * Live-mode sign-in (server only).
 *
 * • Passwords: PBKDF2-SHA-256, 210,000 iterations, per-user random salt.
 *   Only the hash is stored; passwords are never logged or returned.
 * • Sessions: a random 256-bit token in an HttpOnly, Secure, SameSite=Lax
 *   cookie. The database stores only a SHA-256 hash of the token, so a database
 *   leak can't be used to sign in. Sessions last 30 days.
 * • Throttling: repeated failed logins for an email are slowed down.
 */
import { createHash, pbkdf2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { NextRequest } from "next/server";
import { getDb } from "./db";

const pbkdf2Async = promisify(pbkdf2);
export const ITERATIONS = 210_000;
export const SESSION_COOKIE = "rr_session";
const SESSION_DAYS = 30;

export async function hashPassword(password: string, salt = randomBytes(16).toString("base64"), iterations = ITERATIONS) {
  const hash = (await pbkdf2Async(password, salt, iterations, 32, "sha256")).toString("base64");
  return { salt, hash, iterations };
}

export async function verifyPassword(password: string, salt: string, hash: string, iterations: number): Promise<boolean> {
  const check = await pbkdf2Async(password, salt, iterations, 32, "sha256");
  const expected = Buffer.from(hash, "base64");
  return expected.length === check.length && timingSafeEqual(expected, check);
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** A readable, hard-to-guess code like "RAID-7Q4K-M2XP" (no 0/O/1/I confusion). */
export function newCode(prefix: string): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  const chars = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  return `${prefix}-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString("base64url")}`;
}

export interface SessionUser { userId: string; programId: string }

export async function createSession(userId: string, programId: string): Promise<{ token: string; expires: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const db = await getDb();
  await db.query("insert into rr_sessions (token_hash, user_id, program_id, expires_at) values ($1, $2, $3, $4)", [sha256(token), userId, programId, expires.toISOString()]);
  // Housekeeping: drop expired sessions now and then.
  if (Math.random() < 0.05) await db.query("delete from rr_sessions where expires_at < now()");
  return { token, expires };
}

export async function sessionFromRequest(req: NextRequest): Promise<SessionUser | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const db = await getDb();
  const rows = await db.query<{ user_id: string; program_id: string }>(
    "select user_id, program_id from rr_sessions where token_hash = $1 and expires_at > now()",
    [sha256(token)],
  );
  return rows[0] ? { userId: rows[0].user_id, programId: rows[0].program_id } : null;
}

export async function destroySession(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return;
  await (await getDb()).query("delete from rr_sessions where token_hash = $1", [sha256(token)]);
}

/** Allows 8 failed attempts per email per 15 minutes. */
export async function throttled(key: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db.query<{ count: number; first_at: string }>("select count, first_at from rr_attempts where key = $1", [key]);
  const r = rows[0];
  if (!r) return false;
  if (Date.now() - new Date(r.first_at).getTime() > 15 * 60_000) {
    await db.query("delete from rr_attempts where key = $1", [key]);
    return false;
  }
  return r.count >= 8;
}

export async function recordFailure(key: string) {
  await (await getDb()).query(
    "insert into rr_attempts (key, count, first_at) values ($1, 1, now()) on conflict (key) do update set count = rr_attempts.count + 1",
    [key],
  );
}

export async function clearFailures(key: string) {
  await (await getDb()).query("delete from rr_attempts where key = $1", [key]);
}
