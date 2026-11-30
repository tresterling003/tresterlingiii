"use client";

/**
 * Live mode in the browser: decides demo vs live at startup, loads the
 * signed-in user's data, sends each action to the server in order, and keeps
 * the data fresh. Also the sign-in calls (setup, join, log in, log out).
 */
import { getMode, getSession, setLiveData, setMode } from "@/lib/demo/store";
import type { DemoState, Session } from "@/lib/types";
import { setActionSender } from "./sync";

export interface LiveStatus { configured: boolean; hasProgram: boolean; setupReady: boolean }

let status: LiveStatus | null = null;
let booting: Promise<void> | null = null;
const statusListeners = new Set<() => void>();

export function liveStatus(): LiveStatus | null {
  return status;
}
export function onStatus(fn: () => void): () => void {
  statusListeners.add(fn);
  return () => { statusListeners.delete(fn); };
}

async function api<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(path, { credentials: "same-origin", cache: "no-store", ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  let body: T;
  try { body = (await res.json()) as T; } catch { body = {} as T; }
  return { status: res.status, body };
}

const post = <T,>(path: string, data: unknown) => api<T>(path, { method: "POST", body: JSON.stringify(data) });

/** Run once on app start. */
export function bootMode(): Promise<void> {
  if (getMode() !== "unknown") return Promise.resolve();
  if (booting) return booting;
  booting = (async () => {
    try {
      const r = await api<LiveStatus>("/api/live/status");
      status = r.body;
    } catch {
      status = { configured: false, hasProgram: false, setupReady: false };
    }
    statusListeners.forEach((f) => f());
    if (!status?.configured) { setMode("demo"); return; }
    setActionSender(send);
    await refresh();
    startPolling();
  })();
  return booting;
}

/** The program version the browser's copy matches (null = unknown). */
let version: string | null = null;

/** Pull the latest data from the server. Background refreshes skip the download when nothing changed. */
export async function refresh(background = false): Promise<boolean> {
  try {
    const q = background && version ? `?v=${encodeURIComponent(version)}` : "";
    const r = await api<{ ok: boolean; userId?: string; state?: DemoState; unchanged?: boolean; version?: string }>(`/api/live/state${q}`);
    if (r.status === 200 && r.body.userId && r.body.unchanged && getSession()?.userId === r.body.userId) return true;
    if (r.status === 200 && r.body.state && r.body.userId) {
      const prev = getSession();
      const session: Session = prev?.userId === r.body.userId ? prev : { userId: r.body.userId, startedAt: new Date().toISOString(), mode: "live" };
      // A background refresh that raced a local change is dropped; the next one catches up.
      if (background && syncing()) return true;
      setLiveData(r.body.state, session);
      version = syncing() ? null : r.body.version ?? null;
      return true;
    }
    version = null;
    setLiveData(emptySignedOut(), null);
    return false;
  } catch {
    if (getMode() !== "live") setLiveData(emptySignedOut(), null);
    return false;
  }
}

function emptySignedOut(): DemoState {
  return {
    version: 4, seededAt: new Date().toISOString(), users: [], athletes: [], contacts: [], notifications: [], announcements: [], deadlines: [],
    assignments: [], camps: [], weeklyGoals: [], roadmapProgress: {}, activity: [], audit: [], emails: [],
    emailSettings: { approval: "introductions", batchLimit: 10, dailyLimit: 15, followUpDays: 14, sendingEnabled: false },
    templateOverrides: {}, accounts: [], colleges: [], resources: [], filmReviews: [], campRsvps: [], collegeOutreach: [],
  };
}

// --- Sending actions ------------------------------------------------------------------------

interface Pending { name: string; args: unknown[]; uids: string[] }
const queue: Pending[] = [];
let sending = false;

function notify(message: string) {
  window.dispatchEvent(new CustomEvent("rr:toast", { detail: { message, tone: "error" } }));
}

function send(name: string, args: unknown[], uids: string[]) {
  version = null;
  queue.push({ name, args, uids });
  void drain();
}

async function drain() {
  if (sending) return;
  sending = true;
  try {
    while (queue.length) {
      const next = queue.shift()!;
      let r: { status: number; body: { ok?: boolean; error?: string; state?: DemoState } };
      try {
        // keepalive lets the last save finish even if the tab is closed right after.
        const body = JSON.stringify(next);
        r = await api("/api/live/action", { method: "POST", body, keepalive: body.length < 60_000 });
      } catch {
        notify("You're offline. That change didn't save. Reconnect and try again.");
        queue.length = 0;
        await refresh();
        break;
      }
      if (r.status === 401) { queue.length = 0; setLiveData(emptySignedOut(), null); window.location.assign("/"); break; }
      if (!r.body.ok) {
        notify(r.body.error ?? "That change didn't save.");
        queue.length = 0;
        if (r.body.state) setLiveData(r.body.state, getSession());
        else await refresh();
        break;
      }
      // Use the server's copy once everything queued has been saved.
      if (!queue.length && r.body.state) setLiveData(r.body.state, getSession());
    }
  } finally {
    sending = false;
  }
}

export function syncing(): boolean {
  return sending || queue.length > 0;
}

let polling = false;
function startPolling() {
  if (polling) return;
  polling = true;
  // Warn before leaving while a change is still saving.
  window.addEventListener("beforeunload", (e) => {
    if (syncing()) e.preventDefault();
  });
  const tick = () => {
    if (document.visibilityState === "visible" && !syncing() && getSession()) void refresh(true);
  };
  window.setInterval(tick, 30_000);
  window.addEventListener("focus", tick);
  document.addEventListener("visibilitychange", tick);
}

// --- Signing in ---------------------------------------------------------------------------------

export type AuthReply = { ok: true; redirect: string } | { ok: false; error: string; field?: string };

async function authCall(path: string, data: unknown): Promise<AuthReply> {
  try {
    const r = await post<{ ok?: boolean; error?: string; field?: string; redirect?: string }>(path, data);
    if (!r.body.ok) return { ok: false, error: r.body.error ?? "Something went wrong. Try again.", field: r.body.field };
    await refresh();
    if (status) { status = { ...status, hasProgram: true }; statusListeners.forEach((f) => f()); }
    return { ok: true, redirect: r.body.redirect ?? "/" };
  } catch {
    return { ok: false, error: "Can't reach the server. Check your connection." };
  }
}

export const liveLogin = (email: string, password: string) => authCall("/api/live/login", { email, password });
export const liveJoin = (data: { code: string; firstName: string; lastName: string; email: string; password: string }) => authCall("/api/live/signup", data);
export const liveSetup = (data: { setupCode: string; programName: string; firstName: string; lastName: string; email: string; password: string }) => authCall("/api/live/setup", data);

export async function liveLogout() {
  try { await post("/api/live/logout", {}); } catch { /* signed out locally anyway */ }
  setLiveData(emptySignedOut(), null);
}

export async function liveChangePassword(current: string, next: string): Promise<{ ok: true } | { ok: false; error: string; field?: string }> {
  const r = await post<{ ok?: boolean; error?: string; field?: string }>("/api/live/account", { op: "password", current, next });
  return r.body.ok ? { ok: true } : { ok: false, error: r.body.error ?? "Couldn't change it.", field: r.body.field };
}

export async function liveChangeEmail(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string; field?: string }> {
  const r = await post<{ ok?: boolean; error?: string; field?: string }>("/api/live/account", { op: "email", email, password });
  if (r.body.ok) await refresh();
  return r.body.ok ? { ok: true } : { ok: false, error: r.body.error ?? "Couldn't change it.", field: r.body.field };
}

export async function liveDeleteAccount(password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await post<{ ok?: boolean; error?: string }>("/api/live/account", { op: "delete", password });
  if (r.body.ok) setLiveData(emptySignedOut(), null);
  return r.body.ok ? { ok: true } : { ok: false, error: r.body.error ?? "Couldn't delete it." };
}

export async function liveRegenerateCode(which: "join" | "coach"): Promise<{ ok: boolean; code?: string; error?: string }> {
  const r = await post<{ ok?: boolean; code?: string; error?: string }>("/api/live/codes", { which });
  if (r.body.ok) await refresh();
  return { ok: !!r.body.ok, code: r.body.code, error: r.body.error };
}
