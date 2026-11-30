/**
 * Live-mode data repository (server only).
 *
 * Each entity (athlete, school, email, notification, …) is one row in
 * rr_records as JSON, keyed by program, kind and id, with athlete_id/user_id
 * columns for scoping. The app's action code runs unchanged on the server
 * against the signed-in user's slice of the data; only the records it changed
 * are written back, and every change passes a write guard:
 *   • athletes can change only their own records (plus checking off an
 *     assignment, reading their notifications, and notifying coordinators);
 *   • coordinators manage their own program;
 *   • nobody can change their own role or another program's data.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { DEFAULT_EMAIL_SETTINGS } from "@/lib/email/rules";
import { cleanSchoolName } from "@/lib/logic/tracker";
import type { DemoState, DemoUser, ProgramInfo } from "@/lib/types";
import { bumpRev, getDb, type Statement } from "./db";

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------

type ArrayKey =
  | "users" | "athletes" | "contacts" | "notifications" | "announcements" | "deadlines" | "assignments" | "camps"
  | "weeklyGoals" | "activity" | "audit" | "emails" | "colleges" | "resources" | "filmReviews" | "campRsvps" | "collegeOutreach";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = any;
interface Coll { athlete?: (r: Rec) => string | null | undefined; user?: (r: Rec) => string | null | undefined }

export const COLLECTIONS: Record<ArrayKey, Coll> = {
  users: { athlete: (r) => r.athleteId, user: (r) => r.id },
  athletes: { athlete: (r) => r.id, user: (r) => r.userId },
  contacts: { athlete: (r) => r.athleteId },
  notifications: { user: (r) => r.recipientUserId },
  announcements: {},
  deadlines: { athlete: (r) => r.athleteId },
  assignments: {},
  camps: {},
  weeklyGoals: { athlete: (r) => r.athleteId },
  activity: { athlete: (r) => r.athleteId },
  audit: { athlete: (r) => r.targetAthleteId, user: (r) => r.actorUserId },
  emails: { athlete: (r) => r.athleteId },
  colleges: {},
  resources: {},
  filmReviews: { athlete: (r) => r.athleteId },
  campRsvps: { athlete: (r) => r.athleteId },
  // Coordinators only: athletes never load it (no athlete id, not a shared kind).
  collegeOutreach: {},
};
const ARRAY_KEYS = Object.keys(COLLECTIONS) as ArrayKey[];
/** Program-wide kinds every athlete can read. */
const SHARED_KINDS = ["announcements", "assignments", "camps", "colleges", "resources", "settings", "template"];
/** Kinds an athlete owns outright (scoped by athlete_id). */
const ATHLETE_OWNED: ArrayKey[] = ["contacts", "weeklyGoals", "activity", "emails", "filmReviews", "campRsvps"];

export function emptyState(): DemoState {
  return {
    version: 4, seededAt: new Date().toISOString(),
    users: [], athletes: [], contacts: [], notifications: [], announcements: [], deadlines: [], assignments: [], camps: [],
    weeklyGoals: [], roadmapProgress: {}, activity: [], audit: [], emails: [], emailSettings: { ...DEFAULT_EMAIL_SETTINGS },
    templateOverrides: {}, accounts: [], colleges: [], resources: [], filmReviews: [], campRsvps: [], collegeOutreach: [],
  };
}

// ---------------------------------------------------------------------------
// Loading a user's slice
// ---------------------------------------------------------------------------

export interface Actor { user: DemoUser; programId: string }

export async function getProgram(programId: string): Promise<{ id: string; name: string; join_code: string; coach_code: string } | null> {
  const rows = await (await getDb()).query<{ id: string; name: string; join_code: string; coach_code: string }>("select id, name, join_code, coach_code from rr_programs where id = $1", [programId]);
  return rows[0] ?? null;
}

export async function loadUser(programId: string, userId: string): Promise<DemoUser | null> {
  const rows = await (await getDb()).query<{ data: DemoUser }>("select data from rr_records where program_id = $1 and kind = 'users' and id = $2", [programId, userId]);
  return rows[0]?.data ?? null;
}

/** Everything this user may see, as the app's DemoState shape. */
export async function loadState(actor: Actor): Promise<DemoState> {
  const db = await getDb();
  const { user, programId } = actor;
  const isCoordinator = user.role === "coordinator";
  const rows = isCoordinator
    ? await db.query<{ kind: string; id: string; data: Rec; athlete_id: string | null }>(
        `select kind, id, data, athlete_id from rr_records where program_id = $1
           and (kind <> 'notifications' or user_id = $2)
           and (kind <> 'emails' or updated_at > now() - interval '400 days' or data->>'status' in ('pending_approval', 'returned', 'ready'))`,
        [programId, user.id],
      )
    : await db.query<{ kind: string; id: string; data: Rec; athlete_id: string | null }>(
        `select kind, id, data, athlete_id from rr_records where program_id = $1 and (
            athlete_id = $2
            or kind = any($4::text[])
            or (kind = 'deadlines' and athlete_id is null)
            or (kind = 'notifications' and user_id = $3)
            or (kind = 'users' and (user_id = $3 or data->>'role' = 'coordinator'))
         )`,
        [programId, user.athleteId ?? "-", user.id, SHARED_KINDS],
      );
  const state = emptyState();
  for (const r of rows) {
    if (r.kind === "settings" && r.id === "email") state.emailSettings = { ...DEFAULT_EMAIL_SETTINGS, ...r.data, sendingEnabled: false };
    else if (r.kind === "template") state.templateOverrides[r.id] = r.data;
    else if (r.kind === "progress") state.roadmapProgress[r.id] = r.data;
    else if ((ARRAY_KEYS as string[]).includes(r.kind)) (state[r.kind as ArrayKey] as Rec[]).push(r.data);
  }
  // Tidy school names saved before the lookup stopped at sentence ends ("University of Houston. The").
  for (const c of state.contacts) c.schoolName = cleanSchoolName(c.schoolName);
  for (const c of state.colleges) c.name = cleanSchoolName(c.name);
  // Athletes see coordinators' names and emails, never their invite codes.
  if (!isCoordinator) state.users = state.users.map((u) => (u.id === user.id ? u : { id: u.id, role: u.role, displayName: u.displayName, email: u.email, title: u.title, createdAt: u.createdAt, lastActiveAt: u.lastActiveAt }));
  // Newest first, capped, so long-running programs stay fast.
  const byDate = (k: string) => (a: Rec, b: Rec) => String(b[k] ?? "").localeCompare(String(a[k] ?? ""));
  state.notifications.sort(byDate("createdAt")).splice(150);
  state.activity.sort(byDate("at")).splice(200);
  state.audit.sort(byDate("at")).splice(500);
  state.collegeOutreach.sort(byDate("sentAt")).splice(300);
  state.announcements.sort(byDate("createdAt"));
  const program = await getProgram(programId);
  const info: ProgramInfo = { name: program?.name ?? "Your program" };
  if (isCoordinator && program) { info.joinCode = program.join_code; info.coachCode = program.coach_code; }
  state.program = info;
  return state;
}

// ---------------------------------------------------------------------------
// Running an action on the server
// ---------------------------------------------------------------------------

interface Ctx { state: DemoState; uids: string[] }
const als = new AsyncLocalStorage<Ctx>();
const g = globalThis as { __rrServerCtx?: AsyncLocalStorage<Ctx>; __rrUidReplay?: () => string | undefined };
g.__rrServerCtx = als;
// Replay the ids the browser generated so both copies agree. Ids must look like ours.
g.__rrUidReplay = () => {
  const ctx = als.getStore();
  if (!ctx) return undefined;
  const next = ctx.uids.shift();
  return next && /^[a-z]{1,12}_[a-z0-9]{6,40}$/i.test(next) ? next : undefined;
};

export function runInContext<T>(state: DemoState, uids: string[], fn: () => T): { result: T; state: DemoState } {
  const ctx: Ctx = { state, uids: [...uids] };
  const result = als.run(ctx, fn);
  return { result, state: ctx.state };
}

// ---------------------------------------------------------------------------
// Saving changes (with the write guard)
// ---------------------------------------------------------------------------

export class GuardError extends Error {}

interface Change { kind: string; id: string; athleteId: string | null; userId: string | null; before: Rec | undefined; after: Rec | undefined }

function changes(before: DemoState, after: DemoState): Change[] {
  const out: Change[] = [];
  const same = (a: Rec, b: Rec) => a === b || JSON.stringify(a) === JSON.stringify(b);
  for (const key of ARRAY_KEYS) {
    const coll = COLLECTIONS[key];
    const b = new Map((before[key] as Rec[]).map((r) => [r.id as string, r]));
    const a = new Map((after[key] as Rec[]).map((r) => [r.id as string, r]));
    for (const [id, rec] of a) {
      if (!same(b.get(id), rec)) out.push({ kind: key, id, athleteId: coll.athlete?.(rec) ?? null, userId: coll.user?.(rec) ?? null, before: b.get(id), after: rec });
    }
    for (const [id, rec] of b) {
      if (!a.has(id)) out.push({ kind: key, id, athleteId: coll.athlete?.(rec) ?? null, userId: coll.user?.(rec) ?? null, before: rec, after: undefined });
    }
  }
  const maps: [string, Record<string, Rec>, Record<string, Rec>, boolean][] = [
    ["template", before.templateOverrides, after.templateOverrides, false],
    ["progress", before.roadmapProgress, after.roadmapProgress, true],
  ];
  for (const [kind, b, a, athleteKeyed] of maps) {
    for (const id of new Set([...Object.keys(b), ...Object.keys(a)])) {
      if (!same(b[id], a[id])) out.push({ kind, id, athleteId: athleteKeyed ? id : null, userId: null, before: b[id], after: a[id] });
    }
  }
  if (!same(before.emailSettings, after.emailSettings)) out.push({ kind: "settings", id: "email", athleteId: null, userId: null, before: before.emailSettings, after: after.emailSettings });
  return out;
}

const without = (r: Rec, keys: string[]) => Object.fromEntries(Object.entries(r ?? {}).filter(([k]) => !keys.includes(k)));
const sameExcept = (a: Rec, b: Rec, keys: string[]) => JSON.stringify(without(a, keys)) === JSON.stringify(without(b, keys));

/** Throws GuardError if this actor may not make this change. */
function guard(actor: Actor, c: Change, coordinatorIds: Set<string>) {
  const { user } = actor;
  if (user.role === "coordinator") {
    if (c.kind === "users") {
      if (c.id === user.id && c.after && (c.after.role !== user.role || !!c.after.isOwner !== !!user.isOwner)) throw new GuardError("You can't change your own role.");
      if (c.before?.role === "coordinator" && !c.after && !user.isOwner) throw new GuardError("Only the program owner can remove a coach.");
      if (c.before?.isOwner && (!c.after || !c.after.isOwner)) throw new GuardError("The program owner can't be removed.");
    }
    return;
  }
  // Athletes.
  const own = user.athleteId;
  if (c.kind === "users") {
    if (c.id !== user.id || !c.after || !c.before) throw new GuardError("Not allowed.");
    if (!sameExcept(c.before, c.after, ["lastActiveAt", "displayName"])) throw new GuardError("Not allowed.");
    return;
  }
  if (c.kind === "athletes") {
    if (c.id !== own || !c.after || !c.before) throw new GuardError("Not allowed.");
    // Athletes can't verify their own measurements.
    for (const k of ["forty", "shuttle", "vertical", "broad"]) {
      const m = c.after.athletic?.[k];
      const was = c.before.athletic?.[k];
      if (m?.source === "verified" && !(was?.source === "verified" && was?.value === m?.value)) throw new GuardError("Only a coordinator can verify measurements.");
    }
    if (c.after.userId !== c.before.userId) throw new GuardError("Not allowed.");
    return;
  }
  if ((ATHLETE_OWNED as string[]).includes(c.kind) || c.kind === "progress") {
    const ownerOf = (r: Rec) => (c.kind === "progress" ? c.id : COLLECTIONS[c.kind as ArrayKey].athlete!(r));
    if ((c.before && ownerOf(c.before) !== own) || (c.after && ownerOf(c.after) !== own)) throw new GuardError("Not allowed.");
    if (c.kind === "emails" && c.after && c.before && c.after.status !== c.before.status && ["ready"].includes(c.after.status) && c.before.status === "pending_approval") {
      throw new GuardError("Only a coordinator can approve emails.");
    }
    if (c.kind === "filmReviews" && c.after && (c.after.status === "reviewed") && c.before?.status !== "reviewed") throw new GuardError("Only a coordinator can review film.");
    return;
  }
  if (c.kind === "notifications") {
    if (c.before && c.after && c.userId === user.id && sameExcept(c.before, c.after, ["readAt"])) return; // reading your own
    if (!c.before && c.after && coordinatorIds.has(c.after.recipientUserId)) return; // telling a coordinator
    if (!c.before && c.after && c.after.recipientUserId === user.id) return; // a note to yourself ("Profile setup complete")
    throw new GuardError("Not allowed.");
  }
  if (c.kind === "audit") {
    if (!c.before && c.after?.actorUserId === user.id && c.after?.targetAthleteId === own) return;
    throw new GuardError("Not allowed.");
  }
  if (c.kind === "assignments") {
    // Only checking yourself on or off.
    if (!c.before || !c.after || !sameExcept(c.before, c.after, ["completedBy"])) throw new GuardError("Not allowed.");
    const b = new Set<string>(c.before.completedBy ?? []);
    const a = new Set<string>(c.after.completedBy ?? []);
    const diff = [...a].filter((x) => !b.has(x)).concat([...b].filter((x) => !a.has(x)));
    if (diff.some((x) => x !== own)) throw new GuardError("Not allowed.");
    return;
  }
  throw new GuardError("Not allowed.");
}

const MAX_RECORD = 200_000;

/** Write the action's changes. Throws GuardError if any change isn't allowed. */
export async function persist(actor: Actor, before: DemoState, after: DemoState): Promise<number> {
  const list = changes(before, after);
  if (!list.length) return 0;
  const coordinatorIds = new Set(before.users.filter((u) => u.role === "coordinator").map((u) => u.id));
  for (const c of list) guard(actor, c, coordinatorIds);
  const p = actor.programId;
  const statements: Statement[] = [];
  for (const c of list) {
    if (c.after === undefined) {
      statements.push({ text: "delete from rr_records where program_id = $1 and kind = $2 and id = $3", params: [p, c.kind, c.id] });
      if (c.kind === "users") {
        statements.push({ text: "delete from rr_credentials where user_id = $1 and program_id = $2", params: [c.id, p] });
        statements.push({ text: "delete from rr_sessions where user_id = $1 and program_id = $2", params: [c.id, p] });
      }
      continue;
    }
    const json = JSON.stringify(c.after);
    if (json.length > MAX_RECORD) throw new GuardError("That's too much data to save at once.");
    if (c.kind === "assignments" && actor.user.role !== "coordinator") {
      // Atomic, so two athletes checking off the same assignment at once both count.
      const own = actor.user.athleteId!;
      const adding = (c.after.completedBy ?? []).includes(own);
      statements.push(adding
        ? { text: `update rr_records set data = jsonb_set(data, '{completedBy}', coalesce(data->'completedBy', '[]'::jsonb) || to_jsonb($4::text)), updated_at = now()
                   where program_id = $1 and kind = $2 and id = $3 and not coalesce(data->'completedBy', '[]'::jsonb) ? $4`, params: [p, c.kind, c.id, own] }
        : { text: `update rr_records set data = jsonb_set(data, '{completedBy}', coalesce(data->'completedBy', '[]'::jsonb) - $4::text), updated_at = now()
                   where program_id = $1 and kind = $2 and id = $3`, params: [p, c.kind, c.id, own] });
      continue;
    }
    const keepCompletions = c.kind === "assignments" && c.before;
    statements.push({
      text: `insert into rr_records (program_id, kind, id, athlete_id, user_id, data, updated_at) values ($1, $2, $3, $4, $5, $6::jsonb, now())
             on conflict (program_id, kind, id) do update set athlete_id = excluded.athlete_id, user_id = excluded.user_id,
             data = ${keepCompletions ? "excluded.data || jsonb_build_object('completedBy', coalesce(rr_records.data->'completedBy', '[]'::jsonb))" : "excluded.data"}, updated_at = now()`,
      params: [p, c.kind, c.id, c.athleteId, c.userId, json],
    });
  }
  statements.push(bumpRev(p));
  // Now and then, clear out old notifications and logs so the database stays small for years.
  if (Math.random() < 0.02) statements.push(...pruneStatements(p));
  await (await getDb()).batch(statements);
  return list.length;
}

/** Old notifications, activity and logs nobody looks at anymore. */
export function pruneStatements(programId: string): Statement[] {
  return [
    { text: "delete from rr_records where program_id = $1 and kind = 'notifications' and updated_at < now() - interval '180 days'", params: [programId] },
    { text: "delete from rr_records where program_id = $1 and kind = 'activity' and updated_at < now() - interval '2 years'", params: [programId] },
    { text: "delete from rr_records where program_id = $1 and kind = 'audit' and updated_at < now() - interval '3 years'", params: [programId] },
    { text: "delete from rr_sessions where program_id = $1 and expires_at < now()", params: [programId] },
    { text: "delete from rr_attempts where first_at < now() - interval '1 day'", params: [] },
  ];
}

/** The program's current revision (changes on every write). */
export async function programRev(programId: string): Promise<string> {
  const rows = await (await getDb()).query<{ rev: string | number }>("select rev from rr_programs where id = $1", [programId]);
  return String(rows[0]?.rev ?? "0");
}

/** Scoped copy of a full-state result (used after coordinator-wide writes). */
export function scopeFor(actor: Actor, state: DemoState): DemoState {
  if (actor.user.role === "coordinator") return state;
  const own = actor.user.athleteId;
  return {
    ...state,
    users: state.users.filter((u) => u.id === actor.user.id || u.role === "coordinator"),
    athletes: state.athletes.filter((a) => a.id === own),
  };
}
