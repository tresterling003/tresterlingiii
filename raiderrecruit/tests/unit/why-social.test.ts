import { describe, expect, it } from "vitest";
import { createSeedState, DEMO_IDS } from "@/lib/demo/seed";
import { getTemplate, renderTemplate } from "@/lib/email/templates";
import { toggleWhy, whyOptions, whyText } from "@/lib/email/why";
import { cleanSchoolName } from "@/lib/logic/tracker";
import { socialPosts } from "@/lib/social";

const state = createSeedState(new Date("2026-11-28T18:00:00Z"));
const marcus = state.athletes.find((a) => a.id === DEMO_IDS.athlete)!;
const contact = state.contacts.find((c) => c.athleteId === marcus.id)!;

describe("why this school: picked, not typed", () => {
  it("offers reasons that fit any school, filled in with the school, level and position", () => {
    const opts = whyOptions(marcus, { ...contact, schoolName: "Sample State University", division: "FCS", state: "OK" });
    expect(opts.map((o) => o.id)).toEqual(["develop", "fit", "culture", "compete", "role", "academics", "watched"]);
    expect(opts.find((o) => o.id === "develop")!.text).toContain("wide receivers");
    expect(opts.find((o) => o.id === "fit")!.text).toContain("NCAA Division I FCS");
    expect(opts.find((o) => o.id === "watched")!.text).toContain("your offense");
  });
  it("offers 'close to home' only for Texas schools", () => {
    expect(whyOptions(marcus, { ...contact, state: "TX" }).some((o) => o.id === "home")).toBe(true);
    expect(whyOptions(marcus, { ...contact, state: "LA" }).some((o) => o.id === "home")).toBe(false);
  });
  it("keeps at most two reasons and writes them into the email", () => {
    expect(toggleWhy(toggleWhy(toggleWhy([], "a"), "b"), "c")).toEqual(["b", "c"]);
    expect(toggleWhy(["a", "b"], "a")).toEqual(["b"]);
    const opts = whyOptions(marcus, contact);
    const why = whyText(["compete", "role"], opts);
    const r = renderTemplate(getTemplate("intro"), { athlete: marcus, contact, athleteEmail: "marcus@example.org", coordinatorName: "Coach", includeAcademics: false, extras: { why }, today: "2026-11-28" });
    expect(r.missingRequired).not.toContain("why");
    expect(r.body).toContain("I want to compete for championships with teammates who expect to win. I'm looking for a place where I can earn a role");
  });
});

describe("school names", () => {
  it("drops a run-on sentence from a lookup", () => {
    expect(cleanSchoolName("University of Houston. The")).toBe("University of Houston");
    expect(cleanSchoolName("Saint Louis University")).toBe("Saint Louis University");
    expect(cleanSchoolName("Washington University in St. Louis")).toBe("Washington University in St. Louis");
  });
});

describe("social posts", () => {
  it("writes a highlight caption and bio from the profile, GPA only if asked", () => {
    const posts = socialPosts({ athlete: marcus, contacts: state.contacts, camps: state.camps, campRsvps: [] });
    const hl = posts.find((p) => p.id === "highlight")!;
    expect(hl.text).toContain("Marcus Reed");
    expect(hl.text).toContain("Sunnyvale HS (TX)");
    expect(hl.xIntent).toMatch(/^https:\/\/x\.com\/intent\/tweet\?text=/);
    expect(posts.find((p) => p.id === "bio")!.text).not.toContain("GPA");
    const withGpa = socialPosts({ athlete: { ...marcus, academic: { ...marcus.academic, gpa: 3.6 } }, contacts: [], camps: [], campRsvps: [], includeGpa: true });
    expect(withGpa.find((p) => p.id === "bio")!.text).toContain("3.6 GPA");
  });
  it("never writes offer or camp posts from sample data", () => {
    const posts = socialPosts({ athlete: marcus, contacts: state.contacts, camps: state.camps, campRsvps: state.camps.map((c) => ({ id: c.id, campId: c.id, athleteId: marcus.id, status: "registered" as const, updatedAt: "" })) });
    expect(posts.some((p) => p.id === "offer" || p.id === "camp")).toBe(false);
  });
});
