import { describe, expect, it } from "vitest";
import { ROADMAP } from "@/config/roadmap";
import { addDays, todayISO } from "@/lib/dates";
import { emptyAthlete } from "@/lib/demo/seed";
import { profileCompletion } from "@/lib/logic/completion";
import { nextActions } from "@/lib/logic/next-actions";
import { outreachReminder, outreachStatus, planProgress } from "@/lib/logic/outreach";
import type { Athlete, ContactRecord, EmailMessage } from "@/lib/types";

const NOW = new Date("2026-11-28T18:00:00Z");
const TODAY = todayISO(NOW);

/** A player who finished setup with every required profile item. */
function readyPlayer(gradYear: number): Athlete {
  const a = emptyAthlete("a1", "u1", addDays(TODAY, -30) + "T12:00:00Z");
  a.basic = { ...a.basic, firstName: "Ronald", lastName: "S", gradYear, primaryPosition: "WR" };
  a.athletic = { ...a.athletic, heightIn: 72, weightLb: 175 };
  a.academic = { ...a.academic, gpa: 3.4 };
  a.recruiting = { ...a.recruiting, preferredDivisions: ["FCS", "D2"], hudlUrl: "https://www.hudl.com/profile/123" };
  a.onboarding = { status: "complete", step: 7, completedAt: a.createdAt };
  return a;
}

function school(id: string, name: string, extra: Partial<ContactRecord> = {}): ContactRecord {
  return {
    id, athleteId: "a1", schoolName: name, division: "FCS", city: "", state: "TX", isSample: false,
    coachName: "Jo Coach", coachPosition: "Wide Receivers", coachEmail: `jo@${id}.example`, contactVerified: false,
    status: "not_contacted", firstContactedOn: null, lastContactedOn: null, method: null, followUpOn: null,
    questionnaire: "not_started", campAttended: false, visit: "none", interestLevel: "none", offer: false,
    notes: "", nextAction: "", interactions: [], ...extra,
  };
}

function sentEmail(contactId: string, on: string): EmailMessage {
  return { id: `e_${contactId}`, athleteId: "a1", contactId, templateId: "intro", status: "sent_manual", createdAt: `${on}T12:00:00Z`, updatedAt: `${on}T12:00:00Z`, sentAt: `${on}T12:00:00Z` } as EmailMessage;
}

describe("profile completion: only required items count", () => {
  it("is 100% with the required items even when every optional one is empty", () => {
    const c = profileCompletion(readyPlayer(2028), TODAY);
    expect(c.percent).toBe(100);
    expect(c.missing).toEqual([]);
    expect(c.optionalMissing.map((m) => m.key)).toEqual(expect.arrayContaining(["jerseyNumber", "forty", "stats", "intendedMajor", "goals", "travel"]));
  });
  it("needs film from sophomore year on, not as a freshman", () => {
    const fr = readyPlayer(2030);
    fr.recruiting.hudlUrl = "";
    expect(profileCompletion(fr, TODAY).percent).toBe(100);
    const so = readyPlayer(2029);
    so.recruiting.hudlUrl = "";
    expect(profileCompletion(so, TODAY).missing.map((m) => m.key)).toEqual(["film"]);
  });
});

describe("plan: optional milestones don't count", () => {
  const stage = ROADMAP.find((s) => s.grade === 9)!;
  it("reaches 100% with only the required milestones checked", () => {
    const a = readyPlayer(2030);
    const required = stage.milestones.filter((m) => !m.optional).map((m) => m.id);
    const p = planProgress(stage, required, { athlete: a, contacts: [], emails: [], campRsvps: [], today: TODAY });
    expect(p.percent).toBe(100);
    expect(p.complete).toBe(true);
    expect(p.optional.length).toBeGreaterThan(0);
  });
  it("checks items off automatically from the player's data", () => {
    const a = readyPlayer(2030);
    const p = planProgress(stage, [], { athlete: a, contacts: [], emails: [], campRsvps: [], today: TODAY });
    expect(p.required.find((s) => s.milestone.id === "fr-film")).toMatchObject({ done: true, auto: true });
    expect(p.optional.find((s) => s.milestone.id === "fr-divisions")).toMatchObject({ done: true, auto: true });
  });
  it("every milestone has steps to follow", () => {
    for (const s of ROADMAP) for (const m of s.milestones) expect(m.steps.length, m.id).toBeGreaterThan(0);
  });
});

describe("after the checklist: add schools, then email them", () => {
  const base = { assignments: [], deadlines: [], camps: [], today: TODAY };
  it("tells a player with no schools to add some (to Coach's list when there is one)", () => {
    const a = readyPlayer(2030);
    const top = nextActions({ ...base, athlete: a, contacts: [], emails: [], collegeListSize: 12 })[0]!;
    expect(top.title).toBe("Add your first schools");
    expect(top.href).toBe("/athlete/colleges");
  });
  it("then pushes emailing the schools that haven't heard from them", () => {
    const a = readyPlayer(2029);
    const contacts = [school("c1", "Sample State"), school("c2", "Sample Tech"), school("c3", "Sample A&M")];
    const actions = nextActions({ ...base, athlete: a, contacts, emails: [] });
    const email = actions.find((x) => x.id === "email-new")!;
    expect(email.title).toBe("Email 3 coaches");
    expect(email.href).toBe("/athlete/email?template=intro");
    expect(actions.findIndex((x) => x.id === "email-new")).toBeLessThan(actions.findIndex((x) => x.id === "target-list"));
  });
  it("asks for an update when everyone has heard from them but not lately", () => {
    const a = readyPlayer(2028); // junior: nudge after 10 days
    const contacts = [school("c1", "Sample State", { firstContactedOn: addDays(TODAY, -20), lastContactedOn: addDays(TODAY, -20), status: "contacted" })];
    const actions = nextActions({ ...base, athlete: a, contacts, emails: [sentEmail("c1", addDays(TODAY, -20))] });
    expect(actions.some((x) => x.id === "keep-in-touch")).toBe(true);
    const recent = nextActions({ ...base, athlete: a, contacts, emails: [sentEmail("c1", addDays(TODAY, -2))] });
    expect(recent.some((x) => x.id === "keep-in-touch")).toBe(false);
  });
  it("counts this week's emails and days since reaching out", () => {
    const a = readyPlayer(2028);
    const contacts = [school("c1", "Sample State"), school("c2", "Sample Tech")];
    const o = outreachStatus(a, 11, contacts, [sentEmail("c1", addDays(TODAY, -3))], TODAY);
    expect(o.sentThisWeek).toBe(1);
    expect(o.daysSinceOutreach).toBe(3);
    expect(o.notEmailed.map((c) => c.id)).toEqual(["c2"]);
    expect(o.targets.emailsPerWeek).toBe(3);
  });
});

describe("reach-out reminders", () => {
  it("reminds a quiet player once a week, not every day", () => {
    const a = readyPlayer(2028);
    const contacts = [school("c1", "Sample State", { firstContactedOn: addDays(TODAY, -15), lastContactedOn: addDays(TODAY, -15), status: "contacted" })];
    const emails = [sentEmail("c1", addDays(TODAY, -15))];
    const r = outreachReminder(a, 11, contacts, emails, [], TODAY);
    expect(r?.title).toBe("Time to check in with coaches");
    const recent = [{ recipientUserId: "u1", kind: "outreach", createdAt: `${addDays(TODAY, -3)}T10:00:00Z` }];
    expect(outreachReminder(a, 11, contacts, emails, recent, TODAY)).toBeNull();
    const old = [{ recipientUserId: "u1", kind: "outreach", createdAt: `${addDays(TODAY, -8)}T10:00:00Z` }];
    expect(outreachReminder(a, 11, contacts, emails, old, TODAY)).not.toBeNull();
  });
  it("doesn't remind someone who reached out recently or hasn't finished setup", () => {
    const a = readyPlayer(2028);
    const contacts = [school("c1", "Sample State", { firstContactedOn: addDays(TODAY, -2), lastContactedOn: addDays(TODAY, -2), status: "contacted" })];
    expect(outreachReminder(a, 11, contacts, [sentEmail("c1", addDays(TODAY, -2))], [], TODAY)).toBeNull();
    const fresh = readyPlayer(2028);
    fresh.onboarding = { status: "in_progress", step: 2 };
    expect(outreachReminder(fresh, 11, [], [], [], TODAY)).toBeNull();
  });
  it("points a player with uncontacted schools at the intro email", () => {
    const a = readyPlayer(2029);
    const r = outreachReminder(a, 10, [school("c1", "Sample State")], [], [], TODAY);
    expect(r).toMatchObject({ title: "Email Sample State", href: "/athlete/email?template=intro&contact=c1" });
  });
});
