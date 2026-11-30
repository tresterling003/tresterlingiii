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
    const a = renderTemplate(getTemplate("intro"), { ...base, extras: { why: "Your WRs run the routes I run." }, contact: contact("Harbor Point University") });
    const b = renderTemplate(getTemplate("intro"), { ...base, extras: { why: "I want to study kinesiology there." }, contact: contact("Summit Valley University") });
    expect(a.body).toContain("Coach Dunham,");
    expect(a.body).toContain("Your WRs run the routes I run.");
    expect(b.body).toContain("Coach Lowery,");
    expect(b.body).toContain("I want to study kinesiology there.");
    expect(a.subject).toBe("Marcus Reed | 2028 WR | 6'1 178 | 4.62 verified 40 | Sunnyvale HS (TX)");
    expect(a.body).not.toMatch(/\{\{|\[\[|\]\]/);
  });

  it("reads like two real paragraphs: who he is, then why this school and the ask", () => {
    const r = renderTemplate(getTemplate("intro"), { ...base, extras: { why: "Your WRs run the routes I run." }, contact: contact("Harbor Point University"), today: "2026-11-28" });
    const paragraphs = r.body.split("\n\n");
    expect(paragraphs[0]).toBe("Coach Dunham,");
    expect(paragraphs[1]).toMatch(/^My name is Marcus Reed, and I'm a 2028 wide receiver at Sunnyvale High School in Sunnyvale, Texas\. I'm 6'1" and 178 pounds\./);
    expect(paragraphs[2]).toMatch(/^Your WRs run the routes I run\. I'd love the chance to earn a spot at Harbor Point University\. I compete on every rep, I take hard coaching well/);
    // A junior without film asks what it takes and about summer camps (no "watch my film" when there's no film).
    expect(paragraphs[2]).toContain("what you'd need to see from me to stay on your board");
    expect(paragraphs[2]).not.toContain("watch my film");
    expect(paragraphs[3]).toBe("Thank you for your time, Coach. I look forward to hearing from you.");
  });

  it("writes season stats, verified numbers and the best play as sentences", () => {
    const withStats = {
      ...marcus,
      athletic: { ...marcus.athletic, seasonStats: { season: 2026, values: { rec: 41, recYds: 688, recTd: 7 }, updatedAt: "" } },
      recruiting: { ...marcus.recruiting, hudlUrl: "https://www.hudl.com/profile/1" },
    };
    const r = renderTemplate(getTemplate("intro"), { ...base, athlete: withStats, extras: { why: "x", clipTime: "0:42", clipPlay: "I beat press and take it 74 yards.", improving: "My releases against press." }, contact: contact("Harbor Point University"), today: "2026-11-28" });
    expect(r.body).toContain("This season I had 41 catches for 688 yards and 7 touchdowns.");
    expect(r.body).toContain("My verified testing numbers include a 4.62 40-yard dash");
    expect(r.body).toContain("Here is my highlight film: https://www.hudl.com/profile/1");
    expect(r.body).toContain("If you only have a minute, start at 0:42, where I beat press and take it 74 yards.");
    expect(r.body).toContain("Right now I'm putting extra work into my releases against press.");
    expect(r.subject).toContain("Marcus Reed | 2028 WR");
  });

  it("leaves out missing details cleanly and reports them", () => {
    const r = renderTemplate(getTemplate("intro"), { ...base, extras: { why: "x", clipTime: "0:42", clipPlay: "a long touchdown" }, contact: contact("Harbor Point University") });
    expect(r.body).not.toContain("hudl");
    // No film, so no "start at 0:42" line hanging on its own.
    expect(r.body).not.toContain("0:42");
    expect(r.body).not.toMatch(/ \.|\.\.|\(\)|\n{3,}/);
    expect(r.missingRecommended).toEqual(expect.arrayContaining(["filmUrl", "hook"]));
  });

  it("ignores a film link that's just a website's homepage", () => {
    const homepage = { ...marcus, recruiting: { ...marcus.recruiting, hudlUrl: "https://hudl.com/" } };
    const r = renderTemplate(getTemplate("intro"), { ...base, athlete: homepage, extras: { why: "x" }, contact: contact("Harbor Point University") });
    expect(r.body).not.toContain("hudl.com");
    expect(r.missingRecommended).toContain("filmUrl");
  });

  it("keeps academic details private unless the athlete opts in", () => {
    const off = renderTemplate(getTemplate("intro"), { ...base, extras: { why: "x" }, contact: contact("Harbor Point University") });
    const on = renderTemplate(getTemplate("intro"), { ...base, includeAcademics: true, extras: { why: "x" }, contact: contact("Harbor Point University") });
    expect(off.body).not.toContain("GPA");
    expect(on.body).toContain("In the classroom, I carry a 3.6 GPA");
  });

  it("includes only verified measurements", () => {
    const r = renderTemplate(getTemplate("intro"), { ...base, extras: { why: "x" }, contact: contact("Harbor Point University") });
    expect(r.body).toContain("6'1\", 178 lb | 4.62 40 (verified)");
    expect(r.body).not.toContain("shuttle");
  });

  it("fits the closing ask to the athlete's grade", () => {
    const freshman = { ...marcus, basic: { ...marcus.basic, gradYear: 2030 } };
    const senior = { ...marcus, basic: { ...marcus.basic, gradYear: 2027 } };
    const ask = (a: typeof marcus) => renderTemplate(getTemplate("intro"), { ...base, athlete: a, extras: { why: "x" }, contact: contact("Harbor Point University"), today: "2026-11-28" }).body;
    expect(ask(freshman)).toContain("I know it's early in my process, so I'd value knowing what your staff looks for in a wide receiver");
    expect(ask(senior)).toContain("If you're still looking at wide receivers in my class");
  });

  it("every template renders without leftover markup, with and without optional details", () => {
    const full = { why: "Your offense fits me", clipTime: "0:42", clipPlay: "I take it 74 yards", improving: "my releases", campName: "Winter Camp", campDate: "Jan 9", takeaway: "your release drill helped me", visitDates: "any Saturday", accomplishment: "I made honor roll", reason: "calling me", committedSchool: "Northgate State University", filmNote: "Added playoff plays" };
    for (const t of TEMPLATES) {
      for (const extras of [{}, full]) {
        const r = renderTemplate(t, { ...base, extras, contact: contact("Harbor Point University") });
        expect(r.body, t.id).not.toMatch(/\{\{|\[\[|\]\]| \.|\.\.|\n{3,}/);
        expect(r.subject, t.id).not.toMatch(/\|\s*\||^\s*\||\|\s*$/);
      }
    }
  });

  it("requires template-specific details", () => {
    const missing = renderTemplate(getTemplate("camp_intro"), { ...base, contact: contact("Northgate State University") });
    expect(missing.missingRequired).toContain("campName");
    const ok = renderTemplate(getTemplate("camp_intro"), { ...base, extras: { campName: "Winter Prospect Camp" }, contact: contact("Northgate State University") });
    expect(ok.missingRequired).toEqual([]);
    expect(ok.subject).toBe("Marcus Reed | 2028 WR | Attending Winter Prospect Camp");
  });

  it("requires a school-specific reason for introductions", () => {
    const r = renderTemplate(getTemplate("intro"), { ...base, contact: contact("Harbor Point University") });
    expect(r.missingRequired).toContain("why");
  });

  it("follow-ups reference the last email and ask what it takes", () => {
    const f = renderTemplate(getTemplate("follow_up"), { ...base, contact: contact("Prairie Ridge University") });
    expect(f.body).toMatch(/I wanted to follow up on my email from /);
    expect(f.body).toContain("What would you need to see from me to stay on your board");
  });

  it("drops empty subject segments instead of leaving stray pipes", () => {
    const bare = { ...marcus, athletic: { ...marcus.athletic, heightIn: null, weightLb: null, forty: { value: null, source: "self_reported" as const }, vertical: { value: null, source: "self_reported" as const } } };
    const r = renderTemplate(getTemplate("intro"), { ...base, athlete: bare, contact: contact("Harbor Point University") });
    expect(r.subject).toBe("Marcus Reed | 2028 WR | Sunnyvale HS (TX)");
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
    const href = mailtoHref({ to: { name: "Coach A", email: "a@x.example", school: "X" }, subject: "Hi | there", body: "Line 1\nLine 2" });
    // The address stays readable ("@", not "%40") and line breaks are CRLF, so every mail app can read the link.
    expect(href).toBe("mailto:a@x.example?subject=Hi%20%7C%20there&body=Line%201%0D%0ALine%202");
    expect(mailtoHref({ to: { name: "", email: "bad address?x", school: "" }, subject: "s", body: "b" })).toBe("mailto:?subject=s&body=b");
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
