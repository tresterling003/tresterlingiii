"use client";

/**
 * Accounts created on this device.
 *
 * Until a district-approved sign-in service and database are connected,
 * accounts live in this browser's storage (hashed passwords only). They work
 * on the device where they were created. The functions here are the seam
 * where a real auth provider (e.g. Supabase Auth) plugs in later.
 */
import { cryptoAvailable, hashPassword, verifyPassword } from "@/lib/auth/password";
import { normalizeEmail, passwordRule, type SignUpData } from "@/lib/auth/account-validation";
import { emptyAthlete } from "@/lib/demo/seed";
import { getState, setSession, updateState } from "@/lib/demo/store";
import type { AppNotification, DemoUser } from "@/lib/types";
import { uid } from "@/lib/utils";

export type AuthResult = { ok: true; redirect: string } | { ok: false; error: string; field?: string };

const NO_CRYPTO = "This browser can't create secure accounts. Open the app over https in an up-to-date browser.";

// Simple brute-force protection: after 5 failed attempts, wait 30 seconds.
const failures = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 5;
const LOCK_MS = 30_000;

export async function createAccount(data: SignUpData): Promise<AuthResult> {
  if (!cryptoAvailable()) return { ok: false, error: NO_CRYPTO };
  const email = normalizeEmail(data.email);
  const s = getState();
  if (s.accounts.some((a) => a.email === email) || s.users.some((u) => u.email.toLowerCase() === email)) {
    return { ok: false, field: "email", error: "An account with this email already exists on this device. Log in instead." };
  }
  const creds = await hashPassword(data.password);
  const now = new Date().toISOString();
  const userId = uid("u");
  const athleteId = data.role === "athlete" ? uid("a") : undefined;
  const displayName = `${data.firstName} ${data.lastName}`.trim();
  const user: DemoUser = {
    id: userId, role: data.role, displayName, email, athleteId, createdAt: now, lastActiveAt: now,
    ...(data.role === "coordinator" ? { title: "Recruiting Coordinator" } : {}),
  };
  updateState((st) => {
    const athlete = athleteId ? { ...emptyAthlete(athleteId, userId, now), basic: { ...emptyAthlete(athleteId, userId, now).basic, firstName: data.firstName, lastName: data.lastName } } : null;
    const welcome: AppNotification = {
      id: uid("n"), recipientUserId: userId, createdAt: now, readAt: null, demo: true, category: "system", priority: "normal",
      title: "Welcome to RaiderRecruit",
      body: data.role === "athlete" ? "Set up your recruiting profile first. You can skip anything you don't have yet." : "Your coordinator console is ready.",
      href: data.role === "athlete" ? "/onboarding" : "/coordinator",
    };
    const coordinatorNotes: AppNotification[] = athlete
      ? st.users.filter((u) => u.role === "coordinator").map((c) => ({
          id: uid("n"), recipientUserId: c.id, createdAt: now, readAt: null, demo: true as const, category: "roster" as const, priority: "normal" as const,
          title: `${displayName} created an athlete account`, body: "They'll appear on your roster as they complete onboarding.", href: `/coordinator/athletes/${athlete.id}`,
        }))
      : [];
    return {
      ...st,
      users: [...st.users, user],
      athletes: athlete ? [...st.athletes, athlete] : st.athletes,
      roadmapProgress: athlete ? { ...st.roadmapProgress, [athlete.id]: [] } : st.roadmapProgress,
      accounts: [...st.accounts, { userId, email, ...creds, createdAt: now }],
      notifications: [welcome, ...coordinatorNotes, ...st.notifications],
      audit: [{ id: uid("au"), actorUserId: userId, action: "account.create", targetAthleteId: athleteId ?? null, detail: `Created ${data.role} account`, at: now }, ...st.audit].slice(0, 500),
    };
  });
  setSession({ userId, startedAt: now, mode: "device" });
  return { ok: true, redirect: data.role === "athlete" ? "/onboarding" : "/coordinator" };
}

export async function logIn(rawEmail: string, password: string): Promise<AuthResult> {
  if (!cryptoAvailable()) return { ok: false, error: NO_CRYPTO };
  const email = normalizeEmail(rawEmail);
  if (!email || !password) return { ok: false, error: "Enter your email and password." };
  const lock = failures.get(email);
  if (lock && lock.until > Date.now()) {
    return { ok: false, error: `Too many attempts. Try again in ${Math.ceil((lock.until - Date.now()) / 1000)} seconds.` };
  }
  const s = getState();
  const account = s.accounts.find((a) => a.email === email);
  const valid = account ? await verifyPassword(password, account) : false;
  const user = account ? s.users.find((u) => u.id === account.userId) : null;
  if (!account || !valid || !user) {
    const f = failures.get(email) ?? { count: 0, until: 0 };
    f.count += 1;
    if (f.count >= MAX_ATTEMPTS) {
      f.count = 0;
      f.until = Date.now() + LOCK_MS;
    }
    failures.set(email, f);
    return { ok: false, error: "Email or password is incorrect." };
  }
  failures.delete(email);
  const now = new Date().toISOString();
  updateState((st) => ({
    ...st,
    users: st.users.map((u) => (u.id === user.id ? { ...u, lastActiveAt: now } : u)),
    athletes: st.athletes.map((a) => (a.userId === user.id ? { ...a, lastActiveAt: now } : a)),
  }));
  setSession({ userId: user.id, startedAt: now, mode: "device" });
  if (user.role === "coordinator") return { ok: true, redirect: "/coordinator" };
  const athlete = s.athletes.find((a) => a.userId === user.id);
  return { ok: true, redirect: athlete && athlete.onboarding.status !== "complete" ? "/onboarding" : "/athlete" };
}

export function hasDeviceAccount(userId: string): boolean {
  return getState().accounts.some((a) => a.userId === userId);
}

export async function changePassword(userId: string, current: string, next: string): Promise<{ ok: true } | { ok: false; error: string; field?: string }> {
  const s = getState();
  const account = s.accounts.find((a) => a.userId === userId);
  if (!account) return { ok: false, error: "Demo accounts don't have passwords." };
  if (!(await verifyPassword(current, account))) return { ok: false, field: "current", error: "Current password is incorrect." };
  const rule = passwordRule.safeParse(next);
  if (!rule.success) return { ok: false, field: "next", error: rule.error.issues[0]!.message };
  const creds = await hashPassword(next);
  updateState((st) => ({ ...st, accounts: st.accounts.map((a) => (a.userId === userId ? { ...a, ...creds } : a)) }));
  return { ok: true };
}

/** Permanently delete this device account and everything that belongs to it. */
export async function deleteAccount(userId: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const s = getState();
  const account = s.accounts.find((a) => a.userId === userId);
  if (!account) return { ok: false, error: "Demo accounts can't be deleted. Use Reset demo data instead." };
  if (!(await verifyPassword(password, account))) return { ok: false, error: "Password is incorrect." };
  const athleteId = s.users.find((u) => u.id === userId)?.athleteId;
  updateState((st) => {
    const progress = { ...st.roadmapProgress };
    if (athleteId) delete progress[athleteId];
    return {
      ...st,
      users: st.users.filter((u) => u.id !== userId),
      accounts: st.accounts.filter((a) => a.userId !== userId),
      athletes: st.athletes.filter((a) => a.id !== athleteId),
      contacts: st.contacts.filter((c) => c.athleteId !== athleteId),
      emails: st.emails.filter((e) => e.athleteId !== athleteId),
      weeklyGoals: st.weeklyGoals.filter((g) => g.athleteId !== athleteId),
      activity: st.activity.filter((e) => e.athleteId !== athleteId),
      notifications: st.notifications.filter((n) => n.recipientUserId !== userId && !(athleteId && n.href?.includes(athleteId))),
      roadmapProgress: progress,
      audit: [{ id: uid("au"), actorUserId: "system", action: "account.delete", targetAthleteId: null, detail: "An account and its data were deleted at the owner's request", at: new Date().toISOString() }, ...st.audit].slice(0, 500),
    };
  });
  setSession(null);
  return { ok: true };
}
