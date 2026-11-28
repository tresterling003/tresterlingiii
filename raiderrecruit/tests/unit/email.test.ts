import { describe, expect, it } from "vitest";
import { createSeedState, DEMO_IDS } from "@/lib/demo/seed";
import { todayISO } from "@/lib/dates";
import { checkRecipient, mailtoHref, needsApproval, preparedToday, validateDraft, DEFAULT_EMAIL_SETTINGS } from "@/lib/email/rules";
import { coachLastName, getTemplate, renderTemplate, TEMPLATES, unknownVariables } from "@/lib/email/templates";
import { nextActions } from "@/lib/logic/next-actions";

const NOW = new Date("2026-11-28T18:00:00Z");
const TODAY = todayISO(NOW);
const state = createSeedState(NOW);
const marcus = state.athletes.find((a) => a.id === DEMO_IDS.athlete)!;
const contact = (name: string) => state.contacts.find((c) => c.athleteId === marcus.id && c.schoolName === name)!;
const base = { athlete: marcus, athleteEmail: "marcus@demo.example", coordinatorName: "Demo Coordinator", includeAcademics: false, extras: {} as Record<string, string> };

describe("email templates", () => {
  it("ships all 12 required templates with unique ids and only known variables", () => {
    expect(TEMPLATES).toHaveLength(12);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(12);
    for (const t of TEMPLATES) expect(unknownVariables(t.subject + t.body, t.extras)).toEqual([]);
  });

  it("personalizes each email for its school and coach", () => {
    const a = renderTemplate(getTemplate("intro"), { ...base, contact: contact("Harbor Point University") });
    const b = renderTemplate(getTemplate("intro"), { ...base, contact: contact("Summit Valley University") });
    expect(a.body).toContain("Coach Dunham,");
    expect(a.body).toContain("interested in Harbor Point University");
    expect(b.body).toContain("Coach Lowery,");
    expect(a.subject).toBe("2028 WR | Marcus Reed | Sunnyvale High School, TX");
    expect(a.body).not.toMatch(/\{\{/);
  });

  it("drops lines for missing details and reports them", () => {
    const r = renderTemplate(getTemplate("intro"), { ...base, contact: contact("Harbor Point University") });
    expect(r.body).not.toContain("Film:");
    expect(r.missingRecommended).toContain("filmUrl");
    const withFilm = { ...marcus, recruiting: { ...marcus.recruiting, hudlUrl: "https://www.hudl.com/profile/1" } };
    expect(renderTemplate(getTemplate("intro"), { ...base, athlete: withFilm, contact: contact("Harbor Point University") }).body).toContain("Film: https://www.hudl.com/profile/1");
  });

  it("keeps academic details private unless the athlete opts in", () => {
    const off = renderTemplate(getTemplate("intro"), { ...base, contact: contact("Harbor Point University") });
    const on = renderTemplate(getTemplate("intro"), { ...base, includeAcademics: true, contact: contact("Harbor Point University") });
    expect(off.body).not.toContain("GPA");
    expect(on.body).toContain("GPA: 3.6 (4.0 scale)");
    expect(on.body).toContain("Intended major: Kinesiology");
  });

  it("includes only verified measurements", () => {
    const r = renderTemplate(getTemplate("intro"), { ...base, contact: contact("Harbor Point University") });
    expect(r.body).toContain("Verified: 40-yard dash 4.62s · Vertical jump 31.5 in");
    expect(r.body).not.toContain("Shuttle");
  });

  it("requires template-specific details", () => {
    const missing = renderTemplate(getTemplate("camp_intro"), { ...base, contact: contact("Northgate State University") });
    expect(missing.missingRequired).toContain("campName");
    const ok = renderTemplate(getTemplate("camp_intro"), { ...base, extras: { campName: "Winter Prospect Camp" }, contact: contact("Northgate State University") });
    expect(ok.missingRequired).toEqual([]);
    expect(ok.subject).toContain("Attending Winter Prospect Camp");
  });

  it("uses coordinator overrides when present", () => {
    const t = getTemplate("thank_you", { thank_you: { subject: "Thanks, Coach {{coachLastName}}", body: "Custom {{schoolName}}", updatedAt: "", updatedBy: "" } });
    expect(renderTemplate(t, { ...base, contact: contact("Cedar Plains College") }).subject).toBe("Thanks, Coach Holloway");
  });

  it("parses coach last names", () => {
    expect(coachLastName("Coach Daniel Pryor")).toBe("Pryor");
  });
});

describe("email rules", () => {
  it("blocks the same email to the same school while it's in the outbox or recently sent", () => {
    expect(checkRecipient(contact("Cedar Plains College"), "thank_you", state.emails, TODAY).level).toBe("block");
    expect(checkRecipient(contact("Ironwood State University"), "intro", state.emails, TODAY).level).toBe("block");
  });
  it("warns against a second introduction and a follow-up to an uncontacted school", () => {
    expect(checkRecipient(contact("Lakemont College"), "intro", state.emails.filter((e) => e.contactId !== contact("Lakemont College").id), TODAY).level).toBe("warn");
    expect(checkRecipient(contact("Harbor Point University"), "follow_up", state.emails, TODAY).level).toBe("warn");
    expect(checkRecipient(contact("Harbor Point University"), "intro", state.emails, TODAY).level).toBe("ok");
  });
  it("blocks outreach to schools marked no longer pursuing", () => {
    expect(checkRecipient(contact("Silverbrook College"), "follow_up", state.emails, TODAY).level).toBe("block");
  });
  it("applies the approval setting", () => {
    expect(needsApproval(DEFAULT_EMAIL_SETTINGS, "intro")).toBe(true);
    expect(needsApproval(DEFAULT_EMAIL_SETTINGS, "follow_up")).toBe(false);
    expect(needsApproval({ ...DEFAULT_EMAIL_SETTINGS, approval: "all" }, "follow_up")).toBe(true);
  });
  it("validates drafts and builds single-recipient mailto links", () => {
    expect(validateDraft("", "x")).toMatch(/subject/);
    expect(validateDraft("Hi", "Coach {{coachLastName}}")).toMatch(/placeholders/);
    expect(validateDraft("Hi", "Body")).toBeNull();
    const href = mailtoHref({ to: { name: "Coach A", email: "a@x.example", school: "X" }, subject: "Hi there", body: "Line 1\nLine 2" });
    expect(href).toBe("mailto:a%40x.example?subject=Hi%20there&body=Line%201%0ALine%202");
  });
  it("counts emails prepared today", () => {
    expect(preparedToday(state.emails, marcus.id, TODAY)).toBe(0);
  });
});

describe("email next actions", () => {
  it("routes overdue follow-ups to a pre-filled follow-up email and surfaces ready emails", () => {
    const actions = nextActions({ athlete: marcus, contacts: state.contacts, assignments: state.assignments, deadlines: state.deadlines, camps: state.camps, today: TODAY, emails: state.emails });
    const follow = actions.find((a) => a.title.includes("Prairie Ridge"))!;
    expect(follow.href).toBe(`/athlete/email?template=follow_up&contact=${contact("Prairie Ridge University").id}`);
    expect(actions.some((a) => a.id === "email-ready")).toBe(true);
  });
});
