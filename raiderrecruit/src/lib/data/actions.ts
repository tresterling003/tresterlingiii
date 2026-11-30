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
import { addDays, todayISO } from "@/lib/dates";
import { checkRecipient, needsApproval, preparedToday, validateDraft } from "@/lib/email/rules";
import { getTemplate, TEMPLATES, unknownVariables } from "@/lib/email/templates";
import { destinationFor } from "@/lib/logic/destinations";
import { outreachReminder } from "@/lib/logic/outreach";
import { athleteGrade } from "@/lib/logic/stage";
import { cleanSchoolName, findDuplicateSchool } from "@/lib/logic/tracker";
import { liveAction } from "@/lib/live/sync";
import { uid } from "@/lib/utils";
import type { AthleticPatch } from "@/lib/validation";
import type {
  AppNotification, Athlete, AthleteAcademic, AthleteBasic, AthleteRecruiting, ContactRecord, DemoState, DemoUser, Division,
  EmailMessage, EmailSettings, EmailTemplateId, Measurement, MeasurementKey, PublicFieldKey, RecruitingStatus, StaffContact,
} from "@/lib/types";

export type ActionResult = { ok: true } | { ok: false; error: string };

const DENIED_MSG = "You don't have permission to do that.";
const DENIED: ActionResult = { ok: false, error: DENIED_MSG };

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

function saveProfileSectionImpl(actorId: string, athleteId: string, input: SectionValue, opts: { onboardingStep?: number } = {}): ActionResult {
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
function setOnboardingStepImpl(actorId: string, athleteId: string, step: number): ActionResult {
  const s = getState();
  const athlete = findAthlete(s, athleteId);
  if (!athlete) return { ok: false, error: "Athlete not found." };
  if (!can(findUser(s, actorId), "athlete.update", athlete)) return DENIED;
  if (athlete.onboarding.status === "complete") return { ok: true };
  updateState((st) => replaceAthlete(st, { ...athlete, onboarding: { status: "in_progress", step: Math.max(athlete.onboarding.step, step) } }));
  return { ok: true };
}

function completeOnboardingImpl(actorId: string, athleteId: string, publicFields: PublicFieldKey[]): ActionResult {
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

function setPublicFieldsImpl(actorId: string, athleteId: string, fields: PublicFieldKey[]): ActionResult {
  const s = getState();
  const athlete = findAthlete(s, athleteId);
  if (!athlete) return { ok: false, error: "Athlete not found." };
  if (!can(findUser(s, actorId), "athlete.manage_visibility", athlete)) return DENIED;
  updateState((st) => replaceAthlete(st, { ...athlete, publicFields: fields, updatedAt: new Date().toISOString() }));
  return { ok: true };
}

/** Coordinator-only: mark a measurement as verified at a supervised session. */
function verifyMeasurementImpl(actorId: string, athleteId: string, key: MeasurementKey): ActionResult {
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
function logAthleteViewImpl(actorId: string, athleteId: string) {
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
function markNotificationReadImpl(actorId: string, notificationId: string, read = true): ActionResult {
  const s = getState();
  const n = s.notifications.find((x) => x.id === notificationId);
  if (!n || n.recipientUserId !== actorId) return DENIED;
  updateState((st) => ({
    ...st,
    notifications: st.notifications.map((x) => (x.id === notificationId ? { ...x, readAt: read ? new Date().toISOString() : null } : x)),
  }));
  return { ok: true };
}

function markAllNotificationsReadImpl(actorId: string): ActionResult {
  const now = new Date().toISOString();
  updateState((st) => ({
    ...st,
    notifications: st.notifications.map((x) => (x.recipientUserId === actorId && !x.readAt ? { ...x, readAt: now } : x)),
  }));
  return { ok: true };
}

export type { DemoUser };

// --- Email Center (sandbox) ----------------------------------------------------------
// RaiderRecruit never transmits email. Athletes prepare individually
// personalized messages, optionally get coordinator approval, then send each
// one from their own school email and log it here.

export interface EmailDraftInput {
  contactId: string;
  templateId: EmailTemplateId;
  subject: string;
  body: string;
}

export type PrepareResult = { ok: true; ready: number; pending: number } | { ok: false; error: string };

function prepareEmailsImpl(actorId: string, athleteId: string, drafts: EmailDraftInput[]): PrepareResult {
  const s = getState();
  const actor = findUser(s, actorId);
  const athlete = findAthlete(s, athleteId);
  if (!athlete || !actor) return { ok: false, error: "Athlete not found." };
  if (!can(actor, "email.prepare", athlete)) return { ok: false, error: DENIED_MSG };
  if (drafts.length === 0) return { ok: false, error: "Approve at least one email first." };
  const settings = s.emailSettings;
  if (drafts.length > settings.batchLimit) return { ok: false, error: `You can prepare up to ${settings.batchLimit} emails at a time.` };
  const today = todayISO();
  if (preparedToday(s.emails, athleteId, today) + drafts.length > settings.dailyLimit) {
    return { ok: false, error: `Daily limit reached: up to ${settings.dailyLimit} emails per day.` };
  }
  const seen = new Set<string>();
  for (const d of drafts) {
    const contact = s.contacts.find((c) => c.id === d.contactId && c.athleteId === athleteId);
    if (!contact) return { ok: false, error: "One of the schools isn't in your tracker." };
    if (seen.has(d.contactId)) return { ok: false, error: `${contact.schoolName} is in this batch twice.` };
    seen.add(d.contactId);
    const check = checkRecipient(contact, d.templateId, s.emails, today);
    if (check.level === "block") return { ok: false, error: `${contact.schoolName}: ${check.message}` };
    const invalid = validateDraft(d.subject, d.body);
    if (invalid) return { ok: false, error: `${contact.schoolName}: ${invalid}` };
  }
  const now = new Date().toISOString();
  const batchId = uid("b");
  const created: EmailMessage[] = drafts.map((d) => {
    const contact = s.contacts.find((c) => c.id === d.contactId)!;
    return {
      id: uid("em"), athleteId, contactId: d.contactId, templateId: d.templateId, batchId,
      to: { name: contact.coachName, email: contact.coachEmail, school: contact.schoolName },
      subject: d.subject.trim(), body: d.body.trim(),
      status: needsApproval(settings, d.templateId) ? "pending_approval" : "ready",
      createdAt: now, updatedAt: now,
    };
  });
  const pending = created.filter((e) => e.status === "pending_approval").length;
  const name = `${athlete.basic.firstName} ${athlete.basic.lastName}`.trim();
  updateState((st) => {
    const notes: AppNotification[] = pending
      ? st.users.filter((u) => u.role === "coordinator").map((c) => ({
          id: uid("n"), recipientUserId: c.id, title: `${name} submitted ${pending} email${pending === 1 ? "" : "s"} for approval`,
          body: "Review them in Email Management before they can be sent.", category: "follow_up" as const, priority: "normal" as const,
          createdAt: now, readAt: null, href: "/coordinator/email", demo: true as const,
        }))
      : [];
    return touch({ ...st, emails: [...created, ...st.emails], notifications: [...notes, ...st.notifications] }, actorId, now);
  });
  return { ok: true, ready: created.length - pending, pending };
}

function findEmail(s: DemoState, id: string) {
  return s.emails.find((e) => e.id === id) ?? null;
}

function replaceEmail(s: DemoState, next: EmailMessage): DemoState {
  return { ...s, emails: s.emails.map((e) => (e.id === next.id ? next : e)) };
}

/** Athlete edits a returned email and sends it back for review (or to ready). */
function resubmitEmailImpl(actorId: string, emailId: string, subject: string, body: string): ActionResult {
  const s = getState();
  const e = findEmail(s, emailId);
  const athlete = e ? findAthlete(s, e.athleteId) : null;
  if (!e || !athlete || !can(findUser(s, actorId), "email.prepare", athlete)) return DENIED;
  if (e.status !== "returned" && e.status !== "ready" && e.status !== "pending_approval") return { ok: false, error: "This email can't be edited." };
  const invalid = validateDraft(subject, body);
  if (invalid) return { ok: false, error: invalid };
  const now = new Date().toISOString();
  const status = needsApproval(s.emailSettings, e.templateId) ? "pending_approval" : "ready";
  updateState((st) => replaceEmail(st, { ...e, subject: subject.trim(), body: body.trim(), status, updatedAt: now, reviewNote: e.status === "returned" ? e.reviewNote : undefined }));
  return { ok: true };
}

/** Coordinator approves or returns an email with a note. */
function reviewEmailImpl(actorId: string, emailId: string, decision: "approve" | "return", note: string): ActionResult {
  const s = getState();
  const actor = findUser(s, actorId);
  const e = findEmail(s, emailId);
  if (!actor || !e || !can(actor, "email.review")) return DENIED;
  if (e.status !== "pending_approval") return { ok: false, error: "This email isn't waiting for approval." };
  if (decision === "return" && !note.trim()) return { ok: false, error: "Add a note so the athlete knows what to change." };
  const athlete = findAthlete(s, e.athleteId);
  const now = new Date().toISOString();
  updateState((st) => {
    const next: EmailMessage = { ...e, status: decision === "approve" ? "ready" : "returned", reviewedBy: actorId, reviewedAt: now, reviewNote: note.trim() || undefined, updatedAt: now };
    const out = replaceEmail(st, next);
    return {
      ...out,
      notifications: athlete ? [{
        id: uid("n"), recipientUserId: athlete.userId,
        title: decision === "approve" ? `Email to ${e.to.school} approved` : `Your coordinator returned your email to ${e.to.school}`,
        body: decision === "approve" ? "It's ready to send from your school email." : note.trim(),
        category: "follow_up" as const, priority: decision === "approve" ? "normal" as const : "high" as const,
        createdAt: now, readAt: null, href: "/athlete/email?tab=outbox", demo: true as const,
      }, ...out.notifications] : out.notifications,
      audit: [{ id: uid("au"), actorUserId: actorId, action: `email.${decision}`, targetAthleteId: e.athleteId, detail: `${decision === "approve" ? "Approved" : "Returned"} email to ${e.to.school}`, at: now }, ...out.audit].slice(0, 500),
    };
  });
  return { ok: true };
}

/**
 * The athlete sent the email from their own account: log it on the tracker,
 * move the relationship forward, and schedule the follow-up reminder.
 */
function markEmailSentImpl(actorId: string, emailId: string): ActionResult {
  const s = getState();
  const e = findEmail(s, emailId);
  const athlete = e ? findAthlete(s, e.athleteId) : null;
  if (!e || !athlete || !can(findUser(s, actorId), "email.prepare", athlete)) return DENIED;
  if (e.status !== "ready") return { ok: false, error: "Only approved, ready emails can be logged as sent." };
  const now = new Date().toISOString();
  const today = todayISO();
  const followUpOn = addDays(today, s.emailSettings.followUpDays);
  const template = getTemplate(e.templateId);
  updateState((st) => {
    const contacts = st.contacts.map((c) => {
      if (c.id !== e.contactId) return c;
      const status: RecruitingStatus =
        c.status === "interested" || c.status === "not_contacted" ? "contacted"
        : c.status === "follow_up_due" || c.status === "contacted" ? "awaiting_response"
        : c.status;
      return {
        ...c, status, method: "email" as const, lastContactedOn: today, firstContactedOn: c.firstContactedOn ?? today,
        followUpOn: ["committed", "no_longer_pursuing"].includes(c.status) ? c.followUpOn : followUpOn,
        interactions: [...c.interactions, { id: uid("i"), on: today, channel: "email" as const, direction: "outbound" as const, summary: `${template.title}: "${e.subject}"` }],
      };
    });
    const out = replaceEmail({ ...st, contacts }, { ...e, status: "sent_manual", sentAt: now, followUpOn, updatedAt: now });
    return touch({
      ...out,
      activity: [{ id: uid("ev"), athleteId: e.athleteId, type: "contact_logged" as const, summary: `${athlete.basic.firstName} ${athlete.basic.lastName} emailed ${e.to.school} (${template.title.toLowerCase()})`, at: now }, ...out.activity].slice(0, 200),
    }, actorId, now);
  });
  return { ok: true };
}

function discardEmailImpl(actorId: string, emailId: string): ActionResult {
  const s = getState();
  const e = findEmail(s, emailId);
  const athlete = e ? findAthlete(s, e.athleteId) : null;
  if (!e || !athlete || !can(findUser(s, actorId), "email.prepare", athlete)) return DENIED;
  if (e.status === "sent_manual") return { ok: false, error: "Sent emails stay in your history." };
  updateState((st) => replaceEmail(st, { ...e, status: "discarded", updatedAt: new Date().toISOString() }));
  return { ok: true };
}

function updateEmailSettingsImpl(actorId: string, patch: Partial<Omit<EmailSettings, "sendingEnabled">>): ActionResult {
  const s = getState();
  const actor = findUser(s, actorId);
  if (!can(actor, "email.manage")) return DENIED;
  const next = { ...s.emailSettings, ...patch, sendingEnabled: false as const };
  if (!(next.batchLimit >= 1 && next.batchLimit <= 25)) return { ok: false, error: "Batch limit must be 1–25." };
  if (!(next.dailyLimit >= next.batchLimit && next.dailyLimit <= 50)) return { ok: false, error: "Daily limit must be at least the batch limit and at most 50." };
  if (!(next.followUpDays >= 3 && next.followUpDays <= 45)) return { ok: false, error: "Follow-up reminder must be 3–45 days." };
  const now = new Date().toISOString();
  updateState((st) => ({
    ...st,
    emailSettings: next,
    audit: [{ id: uid("au"), actorUserId: actorId, action: "email.settings", targetAthleteId: null, detail: `Email settings: approval ${next.approval}, batch ${next.batchLimit}, daily ${next.dailyLimit}, follow-up ${next.followUpDays} days`, at: now }, ...st.audit].slice(0, 500),
  }));
  return { ok: true };
}

/** Coordinator edits a template's default wording (null resets to the default). */
function saveTemplateOverrideImpl(actorId: string, templateId: EmailTemplateId, value: { subject: string; body: string } | null): ActionResult {
  const s = getState();
  const actor = findUser(s, actorId);
  if (!actor || !can(actor, "email.manage")) return DENIED;
  const t = TEMPLATES.find((x) => x.id === templateId);
  if (!t) return { ok: false, error: "Unknown template." };
  if (value) {
    if (!value.subject.trim() || !value.body.trim()) return { ok: false, error: "Subject and body are required." };
    const unknown = unknownVariables(value.subject + value.body, t.extras);
    if (unknown.length) return { ok: false, error: `Unknown variable${unknown.length > 1 ? "s" : ""}: ${unknown.map((u) => `{{${u}}}`).join(", ")}` };
  }
  const now = new Date().toISOString();
  updateState((st) => {
    const overrides = { ...st.templateOverrides };
    if (value) overrides[templateId] = { subject: value.subject.trim(), body: value.body.trim(), updatedAt: now, updatedBy: actor.displayName };
    else delete overrides[templateId];
    return {
      ...st,
      templateOverrides: overrides,
      audit: [{ id: uid("au"), actorUserId: actorId, action: value ? "template.edit" : "template.reset", targetAthleteId: null, detail: `${value ? "Edited" : "Reset"} template: ${t.title}`, at: now }, ...st.audit].slice(0, 500),
    };
  });
  return { ok: true };
}

// --- Plan (roadmap checklist & assignments) -------------------------------------------

/** Athlete checks or unchecks a roadmap milestone. */
function toggleMilestoneImpl(actorId: string, athleteId: string, milestoneId: string): ActionResult {
  const s = getState();
  const athlete = findAthlete(s, athleteId);
  if (!athlete || !can(findUser(s, actorId), "athlete.update", athlete)) return DENIED;
  updateState((st) => {
    const done = st.roadmapProgress[athleteId] ?? [];
    const next = done.includes(milestoneId) ? done.filter((m) => m !== milestoneId) : [...done, milestoneId];
    return { ...st, roadmapProgress: { ...st.roadmapProgress, [athleteId]: next } };
  });
  return { ok: true };
}

/** Athlete marks a coordinator assignment done (or not done). */
function toggleAssignmentImpl(actorId: string, athleteId: string, assignmentId: string): ActionResult {
  const s = getState();
  const athlete = findAthlete(s, athleteId);
  if (!athlete || !can(findUser(s, actorId), "athlete.update", athlete)) return DENIED;
  const now = new Date().toISOString();
  const a = s.assignments.find((x) => x.id === assignmentId);
  if (!a) return { ok: false, error: "Assignment not found." };
  const wasDone = a.completedBy.includes(athleteId);
  updateState((st) => ({
    ...st,
    assignments: st.assignments.map((x) => (x.id === assignmentId ? { ...x, completedBy: wasDone ? x.completedBy.filter((id) => id !== athleteId) : [...x.completedBy, athleteId] } : x)),
    activity: wasDone ? st.activity : [{ id: uid("ev"), athleteId, type: "assignment_complete" as const, summary: `${athlete.basic.firstName} ${athlete.basic.lastName} completed "${a.title}"`, at: now }, ...st.activity].slice(0, 200),
  }));
  return { ok: true };
}

// --- Season stats ------------------------------------------------------------------------

/** Save position-specific season stats and refresh the stats line used in emails. */
function saveSeasonStatsImpl(actorId: string, athleteId: string, season: number, values: Record<string, number>, line: string): ActionResult {
  const s = getState();
  const athlete = findAthlete(s, athleteId);
  if (!athlete || !can(findUser(s, actorId), "athlete.update", athlete)) return DENIED;
  if (!Number.isInteger(season) || season < 2015 || season > 2040) return { ok: false, error: "Pick a season." };
  const now = new Date().toISOString();
  // Saving stats finishes any "update your stats" assignment.
  const isStatsTask = (a: { title: string; href?: string }) => destinationFor(a.title, a.href).href === "/athlete/stats";
  updateState((st) =>
    touch({
      ...replaceAthlete(st, { ...athlete, athletic: { ...athlete.athletic, seasonStats: { season, values, updatedAt: now }, stats: line || athlete.athletic.stats }, updatedAt: now }),
      assignments: st.assignments.map((a) => (isStatsTask(a) && !a.completedBy.includes(athleteId) ? { ...a, completedBy: [...a.completedBy, athleteId] } : a)),
      activity: [{ id: uid("ev"), athleteId, type: "profile_updated" as const, summary: `${athlete.basic.firstName} ${athlete.basic.lastName} updated ${season} season stats`, at: now }, ...st.activity].slice(0, 200),
    }, actorId, now),
  );
  return { ok: true };
}

// --- Schools ------------------------------------------------------------------------------

export interface AddSchoolInput {
  schoolName: string;
  division: Division;
  conference?: string;
  city?: string;
  state?: string;
  /** The coach who gets this athlete's emails. */
  coach: StaffContact | null;
  otherCoaches?: StaffContact[];
  /** Official page the coach details were read from. Absent for typed-in schools. */
  source?: { label: string; url: string; checkedOn: string };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const DIVISION_IDS: Division[] = ["FBS", "FCS", "D2", "D3", "NAIA", "JUCO"];

function cleanStaff(c: StaffContact): StaffContact | null {
  const name = c.name.replace(/\s+/g, " ").trim().slice(0, 80);
  const title = c.title.replace(/\s+/g, " ").trim().slice(0, 140);
  if (!name) return null;
  const email = c.email?.trim().toLowerCase();
  return {
    name, title,
    ...(email && EMAIL_RE.test(email) ? { email } : {}),
    ...(c.phone?.trim() ? { phone: c.phone.trim().slice(0, 30) } : {}),
    ...(c.x && /^[A-Za-z0-9_]{1,15}$/.test(c.x.replace(/^@/, "")) ? { x: c.x.replace(/^@/, "") } : {}),
    ...(c.profileUrl && /^https?:\/\//.test(c.profileUrl) ? { profileUrl: c.profileUrl.slice(0, 300) } : {}),
  };
}

/** Athlete adds a school to their list. One record per school (duplicates are refused). */
function addSchoolImpl(actorId: string, athleteId: string, input: AddSchoolInput): { ok: true; contactId: string } | { ok: false; error: string; existingId?: string } {
  const s = getState();
  const athlete = findAthlete(s, athleteId);
  if (!athlete || !can(findUser(s, actorId), "tracker.write", athlete)) return { ok: false, error: DENIED_MSG };
  const schoolName = cleanSchoolName(input.schoolName);
  if (schoolName.length < 2 || schoolName.length > 120) return { ok: false, error: "Type the school's name." };
  if (!DIVISION_IDS.includes(input.division)) return { ok: false, error: "Pick a division." };
  const dupe = findDuplicateSchool(s.contacts, athleteId, schoolName);
  if (dupe) return { ok: false, error: `${dupe.schoolName} is already on your list.`, existingId: dupe.id };
  if (input.coach?.email && !EMAIL_RE.test(input.coach.email.trim())) return { ok: false, error: "That email doesn't look right." };
  const coach = input.coach ? cleanStaff(input.coach) : null;
  const now = new Date().toISOString();
  const id = uid("ct");
  const record: ContactRecord = {
    id, athleteId, schoolName, division: input.division,
    city: (input.city ?? "").trim().slice(0, 80), state: (input.state ?? "").trim().toUpperCase().slice(0, 2),
    isSample: false,
    coachName: coach?.name ?? "", coachPosition: coach?.title ?? "", coachEmail: coach?.email ?? "",
    ...(coach?.phone ? { coachPhone: coach.phone } : {}),
    ...(coach?.x ? { coachX: coach.x } : {}),
    ...(coach?.profileUrl ? { coachProfileUrl: coach.profileUrl } : {}),
    contactVerified: false,
    ...(input.conference ? { conference: input.conference.trim().slice(0, 80) } : {}),
    otherCoaches: (input.otherCoaches ?? []).map(cleanStaff).filter((c): c is StaffContact => !!c && c.name !== coach?.name).slice(0, 40),
    ...(input.source && /^https:\/\//.test(input.source.url) ? { source: input.source } : {}),
    status: "interested", firstContactedOn: null, lastContactedOn: null, method: null, followUpOn: null,
    questionnaire: "not_started", campAttended: false, visit: "none", interestLevel: "none", offer: false,
    notes: "", nextAction: coach ? "Introduce yourself" : "Pick a coach to email", interactions: [],
  };
  updateState((st) => touch({
    ...st,
    contacts: [record, ...st.contacts],
    activity: [{ id: uid("ev"), athleteId, type: "contact_logged" as const, summary: `${athlete.basic.firstName} ${athlete.basic.lastName} added ${schoolName}`, at: now }, ...st.activity].slice(0, 200),
  }, actorId, now));
  return { ok: true, contactId: id };
}

/** Make another coach at the same school the one who gets this athlete's emails. */
function setPrimaryCoachImpl(actorId: string, contactId: string, coachName: string): ActionResult {
  const s = getState();
  const c = s.contacts.find((x) => x.id === contactId);
  const athlete = c ? findAthlete(s, c.athleteId) : null;
  if (!c || !athlete || !can(findUser(s, actorId), "tracker.write", athlete)) return DENIED;
  const next = (c.otherCoaches ?? []).find((o) => o.name === coachName);
  if (!next) return { ok: false, error: "Coach not found." };
  const previous: StaffContact | null = c.coachName ? cleanStaff({ name: c.coachName, title: c.coachPosition, email: c.coachEmail, phone: c.coachPhone, x: c.coachX, profileUrl: c.coachProfileUrl }) : null;
  updateState((st) => ({
    ...st,
    contacts: st.contacts.map((x) => x.id !== contactId ? x : {
      ...x,
      coachName: next.name, coachPosition: next.title, coachEmail: next.email ?? "",
      coachPhone: next.phone, coachX: next.x, coachProfileUrl: next.profileUrl,
      otherCoaches: [...(previous ? [previous] : []), ...(x.otherCoaches ?? []).filter((o) => o.name !== next.name)],
      nextAction: x.nextAction === "Pick a coach to email" ? "Introduce yourself" : x.nextAction,
    }),
  }));
  return { ok: true };
}

/** Remove a school the athlete added by mistake (only if nothing has been sent). */
function removeSchoolImpl(actorId: string, contactId: string): ActionResult {
  const s = getState();
  const c = s.contacts.find((x) => x.id === contactId);
  const athlete = c ? findAthlete(s, c.athleteId) : null;
  if (!c || !athlete || !can(findUser(s, actorId), "tracker.write", athlete)) return DENIED;
  if (c.interactions.length || s.emails.some((e) => e.contactId === contactId && e.status !== "discarded")) {
    return { ok: false, error: "You've already been in touch with this school. Mark it \"no longer pursuing\" instead." };
  }
  updateState((st) => ({ ...st, contacts: st.contacts.filter((x) => x.id !== contactId) }));
  return { ok: true };
}

// --- Exports (each syncs to the server in live mode) ---------------------------------------
export const saveProfileSection = liveAction("saveProfileSection", saveProfileSectionImpl);
export const setOnboardingStep = liveAction("setOnboardingStep", setOnboardingStepImpl);
export const completeOnboarding = liveAction("completeOnboarding", completeOnboardingImpl);
export const setPublicFields = liveAction("setPublicFields", setPublicFieldsImpl);
export const verifyMeasurement = liveAction("verifyMeasurement", verifyMeasurementImpl);
export const logAthleteView = liveAction("logAthleteView", logAthleteViewImpl);
export const markNotificationRead = liveAction("markNotificationRead", markNotificationReadImpl);
export const markAllNotificationsRead = liveAction("markAllNotificationsRead", markAllNotificationsReadImpl);
export const prepareEmails = liveAction("prepareEmails", prepareEmailsImpl);
export const resubmitEmail = liveAction("resubmitEmail", resubmitEmailImpl);
export const reviewEmail = liveAction("reviewEmail", reviewEmailImpl);
export const markEmailSent = liveAction("markEmailSent", markEmailSentImpl);
export const discardEmail = liveAction("discardEmail", discardEmailImpl);
export const updateEmailSettings = liveAction("updateEmailSettings", updateEmailSettingsImpl);
export const saveTemplateOverride = liveAction("saveTemplateOverride", saveTemplateOverrideImpl);
/** Drop a reach-out reminder in the player's bell when they haven't contacted a coach in a while (at most weekly). */
function remindOutreachImpl(actorId: string, athleteId: string): ActionResult {
  const s = getState();
  const athlete = findAthlete(s, athleteId);
  if (!athlete || !can(findUser(s, actorId), "athlete.update", athlete)) return DENIED;
  const today = todayISO();
  const r = outreachReminder(athlete, athleteGrade(athlete, today), s.contacts, s.emails, s.notifications, today, s.colleges.length);
  if (!r) return { ok: true };
  const note: AppNotification = {
    id: uid("n"), recipientUserId: athlete.userId, title: r.title, body: r.body, href: r.href,
    category: "follow_up", priority: "high", createdAt: new Date().toISOString(), readAt: null, demo: false, kind: "outreach",
  };
  updateState((st) => ({ ...st, notifications: [note, ...st.notifications] }));
  return { ok: true };
}

export const toggleMilestone = liveAction("toggleMilestone", toggleMilestoneImpl);
export const remindOutreach = liveAction("remindOutreach", remindOutreachImpl);
export const toggleAssignment = liveAction("toggleAssignment", toggleAssignmentImpl);
export const saveSeasonStats = liveAction("saveSeasonStats", saveSeasonStatsImpl);
export const addSchool = liveAction("addSchool", addSchoolImpl);
export const setPrimaryCoach = liveAction("setPrimaryCoach", setPrimaryCoachImpl);
export const removeSchool = liveAction("removeSchool", removeSchoolImpl);
