import { describe, expect, it } from "vitest";
import { createSeedState, DEMO_IDS } from "@/lib/demo/seed";
import { mailtoBcc, pickCoach, prospectEmail, prospectSheet, recipientsFor, recommendEmail } from "@/lib/outreach/college";
import type { CollegeEntry } from "@/lib/types";
import { buildXlsx } from "@/lib/xlsx";

const state = createSeedState(new Date("2026-11-28T18:00:00Z"));
const marcus = state.athletes.find((a) => a.id === DEMO_IDS.athlete)!;
const sender = { name: "Tre Coach", title: "Recruiting Coordinator", email: "coach@school.example" };
const staff = [
  { name: "Pat Head", title: "Head Coach", email: "head@sample.example" },
  { name: "Riley Wideout", title: "Wide Receivers Coach", email: "wr@sample.example" },
  { name: "Sam Recruit", title: "Director of Recruiting", email: "recruit@sample.example" },
  { name: "No Email", title: "Safeties" },
];
const college: CollegeEntry = { id: "cl1", name: "Sample State University", division: "FCS", conference: "", city: "", state: "TX", website: "", coaches: staff, notes: "", addedBy: "u", addedAt: "" };

describe("coach outreach: who gets it", () => {
  it("sends a player's recommendation to the position coach and the prospect list to recruiting", () => {
    expect(pickCoach(staff, "WR")?.email).toBe("wr@sample.example");
    expect(pickCoach(staff, "")?.email).toBe("recruit@sample.example");
    expect(pickCoach([{ name: "x", title: "Head Coach" }], "WR")).toBeNull();
  });
  it("adds schools from the player's own list without duplicates", () => {
    const contacts = state.contacts.filter((c) => c.athleteId === marcus.id);
    const r = recipientsFor([college], "WR", contacts);
    expect(r.find((x) => x.school === "Sample State University")).toMatchObject({ source: "list", email: "wr@sample.example" });
    expect(r.filter((x) => x.source === "player").length).toBe(new Set(contacts.filter((c) => c.status !== "no_longer_pursuing").map((c) => c.schoolName)).size);
  });
});

describe("coach outreach: the emails", () => {
  it("writes a recommendation from the coach, with no pronouns and GPA only when asked", () => {
    const d = recommendEmail(marcus, { coachName: "Riley Wideout", email: "wr@sample.example", school: "Sample State University" }, sender, { traits: ["coachable", "leader"], note: "started every game as a sophomore" });
    expect(d.subject).toMatch(/^Coach rec: Marcus Reed \| \d{4} WR \| /);
    expect(d.body.startsWith("Coach Wideout,")).toBe(true);
    expect(d.body).toContain("I want to put Marcus Reed on your radar");
    expect(d.body).toContain("Marcus is extremely coachable and a leader in our locker room.");
    expect(d.body).toContain("Started every game as a sophomore.");
    expect(d.body).not.toMatch(/\b(he|she|his|her)\b/i);
    expect(d.body).not.toContain("GPA");
    expect(recommendEmail(marcus, { coachName: "", email: "", school: "" }, sender, { traits: [], includeGpa: true }).body).toContain("GPA:");
  });
  it("writes the prospect list email with a short list and the count", () => {
    const team = state.athletes.slice(0, 12);
    const d = prospectEmail(team, null, sender);
    expect(d.body.startsWith("Coaches,")).toBe(true);
    expect(d.subject).toMatch(/^Sunnyvale HS \(TX\) prospects \| Class(es)? of .* \| 12 players$/);
    expect(d.body).toContain("+ 4 more on the sheet");
    expect(d.body).toContain("Attached is our prospect sheet with 12 players");
  });
  it("BCCs every coach in one email", () => {
    const href = mailtoBcc(["a@x.example", "b@y.example", "bad address"], "Hi", "Body");
    expect(href.startsWith("mailto:?bcc=")).toBe(true);
    expect(decodeURIComponent(href.split("bcc=")[1]!.split("&")[0]!)).toBe("a@x.example,b@y.example");
  });
});

describe("prospect sheet", () => {
  it("is a real .xlsx with one row per player, GPA only when asked", () => {
    const team = state.athletes.slice(0, 5);
    const sheet = prospectSheet(team, sender, { today: "2026-11-28" });
    expect(sheet.headers).not.toContain("GPA");
    expect(sheet.rows).toHaveLength(5);
    expect(prospectSheet(team, sender, { today: "2026-11-28", includeGpa: true }).headers).toContain("GPA");
    const bytes = buildXlsx(sheet);
    expect(bytes[0]).toBe(0x50); // "PK": a zip, which is what .xlsx is
    expect(bytes[1]).toBe(0x4b);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("xl/worksheets/sheet1.xml");
    expect(text).toContain(`${team[0]!.basic.firstName}`);
  });
});
