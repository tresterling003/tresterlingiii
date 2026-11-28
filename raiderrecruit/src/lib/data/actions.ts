"use client";

/**
 * Demo-mode data actions.
 *
 * Every write goes through the same permission policy (`can`) and validated,
 * typed input that the future server actions will use. In connected mode these
 * functions will call authenticated server endpoints instead of the local
 * store; page components do not need to change.
 */
import { can } from "@/lib/auth/permissions";
import { MEASUREMENTS } from "@/lib/domain";
import { getState, resetDemoState, setSession, updateState } from "@/lib/demo/store";
import { DEMO_IDS } from "@/lib/demo/seed";
import { uid } from "@/lib/utils";
import type { AthleticPatch } from "@/lib/validation";
import type {
  AppNotification, Athlete, AthleteAcademic, AthleteBasic, AthleteRecruiting, DemoState, DemoUser,
  Measurement, MeasurementKey, PublicFieldKey,
} from "@/lib/types";

export type ActionResult = { ok: true } | { ok: false; error: string };

const DENIED: ActionResult = { ok: false, error: "You don't have permission to do that." };

function findUser(s: DemoState, userId: string) {
  return s.users.find((u) => u.id === userId) ?? null;
}
function findAthlete(s: DemoState, athleteId: string) {
  return s.athletes.find((a) => a.id === athleteId) ?? null;
}

function replaceAthlete(s: DemoState, next: Athlete): DemoState {
  return { ...s, athletes: s.athletes.map((a) => (a.id === next.id ? next : a)) };
}

function touch(s: DemoState, userId: string, at: string): DemoState {
  return {
    ...s,
    users: s.users.map((u) => (u.id === userId ? { ...u, lastActiveAt: at } : u)),
    athletes: s.athletes.map((a) => (a.userId === userId ? { ...a, lastActiveAt: at } : a)),
  };
}

// --- Session -------------------------------------------------------------------------
export type DemoAccount = "athlete" | "new_athlete" | "coordinator";

export function signInDemo(account: DemoAccount): string {
  const userId = account === "athlete" ? DEMO_IDS.athleteUser : account === "new_athlete" ? DEMO_IDS.newAthleteUser : DEMO_IDS.coordinator;
  const now = new Date().toISOString();
  updateState((s) => touch(s, userId, now));
  setSession({ userId, startedAt: now, mode: "demo" });
  if (account === "coordinator") return "/coordinator";
  const athlete = getState().athletes.find((a) => a.userId === userId);
  return athlete && athlete.onboarding.status !== "complete" ? "/onboarding" : "/athlete";
}

export function signOut() {
  setSession(null);
}

export function resetDemo() {
  resetDemoState();
}

// --- Profile ------------------------------------------------------------------------------
type SectionValue =
  | { section: "basic"; value: AthleteBasic }
  | { section: "athletic"; value: AthleticPatch }
  | { section: "academic"; value: AthleteAcademic }
  | { section: "recruiting"; value: AthleteRecruiting };

function mergeMeasurement(prev: Measurement, value: number | null): Measurement {
  // Changing a number clears its verification: only a coordinator can re-verify.
  if (prev.value === value) return prev;
  return { value, source: "self_reported" };
}

function applySection(a: Athlete, input: SectionValue): Athlete {
  switch (input.section) {
    case "basic":
      return { ...a, basic: input.value };
    case "academic":
      return { ...a, academic: input.value };
    case "recruiting":
      return { ...a, recruiting: input.value };
    case "athletic": {
      const v = input.value;
      return {
        ...a,
        athletic: {
          ...a.athletic,
          heightIn: v.heightIn, weightLb: v.weightLb, stats: v.stats, awards: v.awards,
          varsityYears: v.varsityYears, otherSports: v.otherSports,
          forty: mergeMeasurement(a.athletic.forty, v.forty),
          shuttle: mergeMeasurement(a.athletic.shuttle, v.shuttle),
          vertical: mergeMeasurement(a.athletic.vertical, v.vertical),
          broad: mergeMeasurement(a.athletic.broad, v.broad),
        },
      };
    }
  }
}

const SECTION_LABEL = { basic: "basic information", athletic: "athletic information", academic: "academic information", recruiting: "recruiting information" } as const;

export function saveProfileSection(actorId: string, athleteId: string, input: SectionValue, opts: { onboardingStep?: number } = {}): ActionResult {
  const s = getState();
  const actor = findUser(s, actorId);
  const athlete = findAthlete(s, athleteId);
  if (!athlete) return { ok: false, error: "Athlete not found." };
  if (!can(actor, "athlete.update", athlete)) return DENIED;
  const now = new Date().toISOString();
  updateState((st) => {
    let next = applySection(athlete, input);
    next = { ...next, updatedAt: now, lastActiveAt: now };
    if (opts.onboardingStep !== undefined && next.onboarding.status !== "complete") {
      next = { ...next, onboarding: { status: "in_progress", step: Math.max(next.onboarding.step, opts.onboardingStep) } };
    }
    let out = replaceAthlete(st, next);
    if (input.section === "basic") {
      const displayName = `${input.value.firstName} ${input.value.lastName}`.trim();
      out = { ...out, users: out.users.map((u) => (u.id === athlete.userId && displayName ? { ...u, displayName } : u)) };
    }
    if (next.onboarding.status === "complete") {
      out = {
        ...out,
        activity: [{ id: uid("ev"), athleteId, type: "profile_updated" as const, summary: `${next.basic.firstName} ${next.basic.lastName} updated ${SECTION_LABEL[input.section]}`, at: now }, ...out.activity].slice(0, 200),
      };
    }
    return touch(out, actorId, now);
  });
  return { ok: true };
}

/** Record which onboarding step the athlete reached (used by "Skip for now"). */
export function setOnboardingStep(actorId: string, athleteId: string, step: number): ActionResult {
  const s = getState();
  const athlete = findAthlete(s, athleteId);
  if (!athlete) return { ok: false, error: "Athlete not found." };
  if (!can(findUser(s, actorId), "athlete.update", athlete)) return DENIED;
  if (athlete.onboarding.status === "complete") return { ok: true };
  updateState((st) => replaceAthlete(st, { ...athlete, onboarding: { status: "in_progress", step: Math.max(athlete.onboarding.step, step) } }));
  return { ok: true };
}

export function completeOnboarding(actorId: string, athleteId: string, publicFields: PublicFieldKey[]): ActionResult {
  const s = getState();
  const actor = findUser(s, actorId);
  const athlete = findAthlete(s, athleteId);
  if (!athlete) return { ok: false, error: "Athlete not found." };
  if (!can(actor, "athlete.update", athlete)) return DENIED;
  const now = new Date().toISOString();
  const name = `${athlete.basic.firstName} ${athlete.basic.lastName}`.trim();
  const coordinators = s.users.filter((u) => u.role === "coordinator");
  const notes: AppNotification[] = [
    {
      id: uid("n"), recipientUserId: athlete.userId, title: "Profile setup complete", body: "Nice work. Your dashboard now shows what to do next.",
      category: "profile", priority: "normal", createdAt: now, readAt: null, href: "/athlete", demo: true,
    },
    ...coordinators.map((c): AppNotification => ({
      id: uid("n"), recipientUserId: c.id, title: `${name} finished onboarding`, body: "Their recruiting profile is ready to review.",
      category: "roster", priority: "normal", createdAt: now, readAt: null, href: `/coordinator/athletes/${athleteId}`, demo: true,
    })),
  ];
  updateState((st) => {
    const next: Athlete = { ...athlete, publicFields, onboarding: { status: "complete", step: 4, completedAt: now }, updatedAt: now, lastActiveAt: now };
    const out = replaceAthlete(st, next);
    return touch({
      ...out,
      notifications: [...notes, ...out.notifications],
      activity: [{ id: uid("ev"), athleteId, type: "onboarding_complete" as const, summary: `${name} completed onboarding`, at: now }, ...out.activity].slice(0, 200),
    }, actorId, now);
  });
  return { ok: true };
}

export function setPublicFields(actorId: string, athleteId: string, fields: PublicFieldKey[]): ActionResult {
  const s = getState();
  const athlete = findAthlete(s, athleteId);
  if (!athlete) return { ok: false, error: "Athlete not found." };
  if (!can(findUser(s, actorId), "athlete.manage_visibility", athlete)) return DENIED;
  updateState((st) => replaceAthlete(st, { ...athlete, publicFields: fields, updatedAt: new Date().toISOString() }));
  return { ok: true };
}

/** Coordinator-only: mark a measurement as verified at a supervised session. */
export function verifyMeasurement(actorId: string, athleteId: string, key: MeasurementKey): ActionResult {
  const s = getState();
  const actor = findUser(s, actorId);
  const athlete = findAthlete(s, athleteId);
  if (!athlete) return { ok: false, error: "Athlete not found." };
  if (!can(actor, "athlete.verify_measurement", athlete)) return DENIED;
  const m = athlete.athletic[key];
  if (m.value === null) return { ok: false, error: "There is no value to verify." };
  const now = new Date().toISOString();
  const label = MEASUREMENTS.find((x) => x.key === key)!.label;
  updateState((st) => {
    const next: Athlete = { ...athlete, athletic: { ...athlete.athletic, [key]: { value: m.value, source: "verified", verifiedBy: actor!.displayName, verifiedOn: now.slice(0, 10) } } };
    const out = replaceAthlete(st, next);
    return {
      ...out,
      notifications: [{
        id: uid("n"), recipientUserId: athlete.userId, title: `${label} verified`, body: `${actor!.displayName} verified your ${label.toLowerCase()} (${m.value}).`,
        category: "system" as const, priority: "normal" as const, createdAt: now, readAt: null, href: "/athlete/profile#athletic", demo: true as const,
      }, ...out.notifications],
      activity: [{ id: uid("ev"), athleteId, type: "measurement_verified" as const, summary: `${label} verified for ${athlete.basic.firstName} ${athlete.basic.lastName}`, at: now }, ...out.activity].slice(0, 200),
      audit: [{ id: uid("au"), actorUserId: actorId, action: "measurement.verify", targetAthleteId: athleteId, detail: `${label}: ${m.value}`, at: now }, ...out.audit].slice(0, 500),
    };
  });
  return { ok: true };
}

/** Coordinator-only: record that the coordinator opened an athlete's record. */
export function logAthleteView(actorId: string, athleteId: string) {
  const s = getState();
  const actor = findUser(s, actorId);
  if (!actor || actor.role !== "coordinator") return;
  const recent = s.audit.find((e) => e.actorUserId === actorId && e.targetAthleteId === athleteId && e.action === "athlete.view");
  if (recent && Date.now() - new Date(recent.at).getTime() < 10 * 60_000) return; // de-duplicate
  updateState((st) => ({
    ...st,
    audit: [{ id: uid("au"), actorUserId: actorId, action: "athlete.view", targetAthleteId: athleteId, detail: "Viewed athlete record", at: new Date().toISOString() }, ...st.audit].slice(0, 500),
  }));
}

// --- Notifications ---------------------------------------------------------------------------
export function markNotificationRead(actorId: string, notificationId: string, read = true): ActionResult {
  const s = getState();
  const n = s.notifications.find((x) => x.id === notificationId);
  if (!n || n.recipientUserId !== actorId) return DENIED;
  updateState((st) => ({
    ...st,
    notifications: st.notifications.map((x) => (x.id === notificationId ? { ...x, readAt: read ? new Date().toISOString() : null } : x)),
  }));
  return { ok: true };
}

export function markAllNotificationsRead(actorId: string): ActionResult {
  const now = new Date().toISOString();
  updateState((st) => ({
    ...st,
    notifications: st.notifications.map((x) => (x.recipientUserId === actorId && !x.readAt ? { ...x, readAt: now } : x)),
  }));
  return { ok: true };
}

export type { DemoUser };
