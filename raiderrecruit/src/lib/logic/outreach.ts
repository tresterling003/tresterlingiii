import type { AutoCheck, Milestone, RoadmapStage } from "@/config/roadmap";
import { daysBetween } from "@/lib/dates";
import type { Athlete, CampRsvp, ContactRecord, EmailMessage, GradeLevel } from "@/lib/types";
import { profileCompletion } from "./completion";

/**
 * Outreach: the part of recruiting that never ends. How many schools a player
 * should have on their list, how often they should email, and when the app
 * should nudge them. Program guidance, not governing-body rules.
 */
export interface OutreachTargets {
  /** Schools on the list. */
  schools: number;
  /** Emails (introductions, follow-ups, updates) per week. */
  emailsPerWeek: number;
  /** Remind them after this many days without reaching out. */
  nudgeAfterDays: number;
}

const TARGETS: Record<GradeLevel, OutreachTargets> = {
  9: { schools: 5, emailsPerWeek: 1, nudgeAfterDays: 30 },
  10: { schools: 10, emailsPerWeek: 2, nudgeAfterDays: 21 },
  11: { schools: 20, emailsPerWeek: 3, nudgeAfterDays: 10 },
  12: { schools: 20, emailsPerWeek: 3, nudgeAfterDays: 7 },
};

export function outreachTargets(grade: GradeLevel | null): OutreachTargets {
  return TARGETS[grade ?? 9];
}

export interface OutreachStatus {
  targets: OutreachTargets;
  /** Schools still being pursued. */
  active: ContactRecord[];
  /** On the list with a coach email, but never contacted and no email in progress. */
  notEmailed: ContactRecord[];
  /** On the list without a coach email yet. */
  missingEmail: ContactRecord[];
  /** Emails marked sent, all time. */
  sent: number;
  sentThisWeek: number;
  /** Last time they reached out to any coach (email logged or contact recorded). */
  lastOutreachOn: string | null;
  daysSinceOutreach: number | null;
  /** Emails written and waiting on approval or waiting to be sent. */
  inProgress: number;
  /** Divisions represented on the list. */
  divisions: number;
}

const IN_FLIGHT = new Set(["pending_approval", "ready", "returned", "sent_manual"]);

export function outreachStatus(athlete: Athlete, grade: GradeLevel | null, contacts: ContactRecord[], emails: EmailMessage[], today: string): OutreachStatus {
  const mineC = contacts.filter((c) => c.athleteId === athlete.id);
  const mineE = emails.filter((e) => e.athleteId === athlete.id);
  const active = mineC.filter((c) => c.status !== "no_longer_pursuing");
  const touched = new Set(mineE.filter((e) => IN_FLIGHT.has(e.status)).map((e) => e.contactId));
  const fresh = active.filter((c) => !c.firstContactedOn && !touched.has(c.id));
  const sentEmails = mineE.filter((e) => e.status === "sent_manual");
  const sentDates = sentEmails.map((e) => (e.sentAt ?? e.updatedAt).slice(0, 10));
  const contactDates = mineC.map((c) => c.lastContactedOn).filter((d): d is string => !!d);
  const lastOutreachOn = [...sentDates, ...contactDates].sort().at(-1) ?? null;
  return {
    targets: outreachTargets(grade),
    active,
    notEmailed: fresh.filter((c) => !!c.coachEmail),
    missingEmail: fresh.filter((c) => !c.coachEmail),
    sent: sentEmails.length,
    sentThisWeek: sentDates.filter((d) => daysBetween(d, today) < 7).length,
    lastOutreachOn,
    daysSinceOutreach: lastOutreachOn ? daysBetween(lastOutreachOn, today) : null,
    inProgress: mineE.filter((e) => e.status === "pending_approval" || e.status === "ready" || e.status === "returned").length,
    divisions: new Set(active.map((c) => c.division)).size,
  };
}

/** Should the app remind this player to reach out? */
export function needsOutreachNudge(o: OutreachStatus, joinedDaysAgo: number): boolean {
  if (o.inProgress) return false;
  if (o.daysSinceOutreach !== null) return o.daysSinceOutreach >= o.targets.nudgeAfterDays;
  // Never reached out: nudge once they've had a week to settle in.
  return joinedDaysAgo >= 7;
}

/** The reminder to send right now, or null. At most one a week. */
export function outreachReminder(
  athlete: Athlete, grade: GradeLevel | null, contacts: ContactRecord[], emails: EmailMessage[],
  notifications: { recipientUserId: string; kind?: string; createdAt: string }[], today: string, collegeListSize = 0,
): { title: string; body: string; href: string } | null {
  if (athlete.onboarding.status !== "complete" || !grade) return null;
  const o = outreachStatus(athlete, grade, contacts, emails, today);
  if (!needsOutreachNudge(o, daysBetween(athlete.createdAt.slice(0, 10), today))) return null;
  if (notifications.some((n) => n.recipientUserId === athlete.userId && n.kind === "outreach" && daysBetween(n.createdAt.slice(0, 10), today) < 7)) return null;
  if (!o.active.length) {
    return { title: "Add schools to your list", body: "Coaches can't recruit you if they don't know you. Pick a few schools and the app finds their coaches.", href: collegeListSize ? "/athlete/colleges" : "/athlete/tracker?add=1" };
  }
  if (o.notEmailed.length) {
    const one = o.notEmailed.length === 1 ? o.notEmailed[0]! : null;
    return {
      title: one ? `Email ${one.schoolName}` : `Email the ${o.notEmailed.length} coaches on your list`,
      body: "They haven't heard from you yet. The app writes the email with you. It takes about 2 minutes.",
      href: one ? `/athlete/email?template=intro&contact=${one.id}` : "/athlete/email?template=intro",
    };
  }
  const d = o.daysSinceOutreach;
  return {
    title: "Time to check in with coaches",
    body: d === null ? "Send coaches an update to stay on their radar." : `It's been ${d} days since you reached out. New film, stats or grades are all good reasons to email.`,
    href: "/athlete/email?compose=1",
  };
}

// ---------------------------------------------------------------------------
// Plan progress
// ---------------------------------------------------------------------------

export interface PlanFacts {
  athlete: Athlete;
  contacts: ContactRecord[];
  emails: EmailMessage[];
  campRsvps: CampRsvp[];
  today: string;
}

const REPLIED = new Set(["coach_responded", "active_communication", "recruiting_interest", "visit_scheduled", "offer_received", "committed"]);

/** True when the player's data shows this milestone is done. */
export function autoDone(check: AutoCheck | undefined, f: PlanFacts): boolean {
  if (!check) return false;
  const a = f.athlete;
  const contacts = f.contacts.filter((c) => c.athleteId === a.id && c.status !== "no_longer_pursuing");
  const sent = f.emails.filter((e) => e.athleteId === a.id && e.status === "sent_manual");
  const contacted = new Set([...sent.map((e) => e.contactId), ...contacts.filter((c) => c.firstContactedOn).map((c) => c.id)]);
  switch (check) {
    case "divisions": return a.recruiting.preferredDivisions.length > 0;
    case "eligibility": return a.academic.eligibilityStatus === "learning" || a.academic.eligibilityStatus === "registered";
    case "film": return !!(a.recruiting.hudlUrl.trim() || a.recruiting.highlightUrl.trim());
    case "highlight": return !!a.recruiting.highlightUrl.trim();
    case "profile": return profileCompletion(a, f.today).percent === 100;
    case "verified": return (["forty", "shuttle", "vertical", "broad"] as const).some((k) => a.athletic[k].source === "verified" && a.athletic[k].value !== null);
    case "schools3": return contacts.length >= 3;
    case "targetList": return contacts.length >= 10 && new Set(contacts.map((c) => c.division)).size >= 2;
    case "emailed1": return contacted.size >= 1;
    case "emailed10": return contacted.size >= 10;
    case "followedUp": return sent.some((e) => e.templateId === "follow_up");
    case "camp": return f.campRsvps.some((r) => r.athleteId === a.id && (r.status === "registered" || r.status === "attended"));
    case "replied": return contacts.some((c) => REPLIED.has(c.status));
    case "visit": return contacts.some((c) => c.visit === "scheduled" || c.visit === "completed");
  }
}

export interface MilestoneState { milestone: Milestone; done: boolean; auto: boolean }

export interface PlanProgress {
  required: MilestoneState[];
  optional: MilestoneState[];
  /** Required milestones done / required milestones. Optional ones never count. */
  percent: number;
  doneCount: number;
  total: number;
  complete: boolean;
}

export function planProgress(stage: RoadmapStage, checked: string[], f: PlanFacts): PlanProgress {
  const states = stage.milestones.map((m): MilestoneState => {
    const auto = autoDone(m.auto, f);
    return { milestone: m, done: auto || checked.includes(m.id), auto };
  });
  const required = states.filter((s) => !s.milestone.optional);
  const optional = states.filter((s) => s.milestone.optional);
  const doneCount = required.filter((s) => s.done).length;
  const total = required.length;
  return { required, optional, percent: total ? Math.round((doneCount / total) * 100) : 100, doneCount, total, complete: doneCount === total };
}
