/**
 * App data store.
 *
 * Two modes:
 *   • demo — the fictional dataset in this browser's storage (below);
 *   • live — the signed-in user's slice of the shared database, held in memory
 *     and kept in sync with the server (src/lib/live/client.ts). Every change is
 *     re-run and permission-checked on the server, which is the source of truth.
 *
 * On the server, actions run against a per-request copy of the data (see
 * src/lib/live/context.ts): getState/updateState read and write that copy.
 *
 * LOCAL DEMO STORE — browser storage, NOT secure production storage.
 *
 * Holds the fictional demo dataset in localStorage so implemented interactions
 * (onboarding, profile edits, notification reads) persist across reloads on
 * this device. It is intentionally simple:
 *   • anyone with access to the browser can read or edit it;
 *   • it does not sync across devices;
 *   • "Reset demo data" in Settings restores the original dataset.
 *
 * Production data will live in PostgreSQL behind authentication and row-level
 * security (see db/migrations and docs/DATABASE.md).
 */
import { useSyncExternalStore } from "react";
import type { DemoState, Session } from "@/lib/types";
import { DEFAULT_EMAIL_SETTINGS } from "@/lib/email/rules";
import { createSeedState, DEMO_VERSION, starterResources } from "./seed";

/** Upgrade demo data saved by an earlier version instead of discarding it. */
function migrate(parsed: DemoState): DemoState | null {
  if (!parsed || !Array.isArray(parsed.athletes)) return null;
  if (parsed.version === DEMO_VERSION) return parsed;
  let next = parsed;
  if (next.version === 1) next = { ...next, version: 2, emails: [], emailSettings: { ...DEFAULT_EMAIL_SETTINGS }, templateOverrides: {} };
  if (next.version === 2) next = { ...next, version: 3, accounts: [] };
  if (next.version === 3) next = { ...next, version: 4, colleges: [], resources: starterResources(new Date().toISOString()), filmReviews: [], campRsvps: [] };
  return next.version === DEMO_VERSION ? next : null;
}

const STATE_KEY = "raiderrecruit.demo.state.v1";
const SESSION_KEY = "raiderrecruit.demo.session.v1";

type Listener = () => void;
const listeners = new Set<Listener>();

let state: DemoState | null = null;
let session: Session | null | undefined; // undefined = not loaded yet

export type AppMode = "unknown" | "demo" | "live";
/** The static GitHub Pages build is always the demo; the Next app asks the server. */
let mode: AppMode = process.env.NEXT_PUBLIC_RR_STATIC === "1" ? "demo" : "unknown";

/** Server-side execution context (set by src/lib/live/context.ts). */
interface ServerContext { state: DemoState }
function serverContext(): ServerContext | undefined {
  return (globalThis as { __rrServerCtx?: { getStore(): ServerContext | undefined } }).__rrServerCtx?.getStore();
}

export function getMode(): AppMode {
  return mode;
}

/** Decide the mode once at startup. Demo reads browser storage; live waits for the server. */
export function setMode(next: "demo" | "live") {
  if (mode === next) return;
  mode = next;
  if (next === "live") { state = null; session = undefined; }
  emit();
}

/** Live mode: replace the in-memory data with the server's latest snapshot. */
export function setLiveData(next: DemoState | null, nextSession: Session | null) {
  mode = "live";
  state = next;
  session = nextSession;
  emit();
}

function isBrowser() {
  return typeof window !== "undefined";
}

// Some browsers and sandboxed frames block localStorage (access can throw).
// Fall back to memory so the demo still works for the current visit.
const memory = new Map<string, string>();
const memoryStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
};
let storageCache: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null = null;
function storage() {
  if (storageCache) return storageCache;
  try {
    const ls = window.localStorage;
    const probe = "raiderrecruit.probe";
    ls.setItem(probe, "1");
    ls.removeItem(probe);
    storageCache = ls;
  } catch {
    storageCache = memoryStorage;
  }
  return storageCache;
}

function readState(): DemoState {
  try {
    const raw = storage().getItem(STATE_KEY);
    if (raw) {
      const migrated = migrate(JSON.parse(raw) as DemoState);
      if (migrated) {
        if (migrated.version !== (JSON.parse(raw) as DemoState).version) writeState(migrated);
        return migrated;
      }
    }
  } catch {
    // Corrupt or unavailable storage: fall through and reseed.
  }
  const seeded = createSeedState();
  writeState(seeded);
  return seeded;
}

function writeState(next: DemoState) {
  try {
    storage().setItem(STATE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked (e.g. private mode): keep working in memory.
  }
}

function readSession(): Session | null {
  try {
    const raw = storage().getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    // Keep multiple tabs in sync.
    if (e.key === STATE_KEY) state = readState();
    if (e.key === SESSION_KEY) session = readSession();
    if (e.key === STATE_KEY || e.key === SESSION_KEY) emit();
  };
  if (mode !== "live") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getState(): DemoState {
  const ctx = serverContext();
  if (ctx) return ctx.state;
  if (mode === "live") {
    if (!state) throw new Error("Live data isn't loaded yet.");
    return state;
  }
  if (!state) state = readState();
  return state;
}

export function getSession(): Session | null {
  if (mode === "live") return session ?? null;
  if (session === undefined) session = readSession();
  return session;
}

/** Apply an immutable update (and, in demo mode, persist it to this browser). */
export function updateState(updater: (draft: DemoState) => DemoState) {
  const ctx = serverContext();
  if (ctx) { ctx.state = updater(ctx.state); return; }
  const next = updater(getState());
  state = next;
  if (mode !== "live") writeState(next);
  emit();
}

export function setSession(next: Session | null) {
  if (serverContext()) return;
  if (mode === "live") { session = next; emit(); return; }
  session = next;
  try {
    if (next) storage().setItem(SESSION_KEY, JSON.stringify(next));
    else storage().removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
  emit();
}

export function resetDemoState() {
  if (mode === "live") return;
  state = createSeedState();
  writeState(state);
  emit();
}

// --- React bindings -------------------------------------------------------------
// The server snapshot is null: demo data only exists in the browser, so pages
// render a loading state on the server and fill in after hydration. This avoids
// hydration mismatches.
const serverNull = () => null;

export function useDemoState(): DemoState | null {
  return useSyncExternalStore(subscribe, () => (!isBrowser() || mode === "unknown" ? null : mode === "live" ? state : getState()), serverNull);
}

export function useDemoSession(): Session | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => (!isBrowser() || mode === "unknown" ? undefined : mode === "live" ? session : getSession()),
    () => undefined,
  );
}

export function useAppMode(): AppMode {
  return useSyncExternalStore(subscribe, () => mode, () => "unknown");
}
