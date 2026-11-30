import { describe, expect, it } from "vitest";
import { can } from "@/lib/auth/permissions";
import { addDays, daysBetween, dueLabel, todayISO } from "@/lib/dates";
import { createSeedState, DEMO_IDS, emptyAthlete } from "@/lib/demo/seed";
import { profileCompletion } from "@/lib/logic/completion";
import { nextActions } from "@/lib/logic/next-actions";
import { programStats } from "@/lib/logic/program-stats";
import { gradeFromGradYear, gradYearOptions, seasonWindow, seniorClassYear } from "@/lib/logic/stage";
import { findDuplicateSchool, isFollowUpDue, schoolKey, trackerSummary } from "@/lib/logic/tracker";
import { parseAcademic, parseAthletic, parseBasic, parseRecruiting, recruitingToForm, athleticToForm, academicToForm } from "@/lib/validation";

const NOW = new Date("2026-11-28T18:00:00Z");
const TODAY = todayISO(NOW);

describe("dates", () => {
  it("computes calendar math in the program time zone", () => {
    expect(TODAY).toBe("2026-11-28");
    expect(addDays("2026-11-28", 5)).toBe("2026-12-03");
    expect(daysBetween("2026-11-28", "2026-12-01")).toBe(3);
    expect(dueLabel("2026-11-26", TODAY)).toBe("2 days overdue");
    expect(dueLabel("2026-11-28", TODAY)).toBe("Due today");
  });
});

describe("stage", () => {
  it("rolls the school year over on August 1", () => {
    expect(seniorClassYear("2026-07-31")).toBe(2026);
    expect(seniorClassYear("2026-08-01")).toBe(2027);
  });
  it("derives grade from graduation year", () => {
    expect(gradeFromGradYear(2027, TODAY)).toBe(12);
    expect(gradeFromGradYear(2028, TODAY)).toBe(11);
    expect(gradeFromGradYear(2030, TODAY)).toBe(9);
    expect(gradeFromGradYear(2031, TODAY)).toBeNull();
    expect(gradYearOptions(TODAY)).toEqual([2027, 2028, 2029, 2030]);
  });
  it("describes the season window without encoding recruiting rules", () => {
    expect(seasonWindow("2026-11-28").id).toBe("in_season");
    expect(seasonWindow("2027-01-10").id).toBe("winter");
    expect(seasonWindow("2027-06-10").id).toBe("summer");
  });
});

describe("validation", () => {
  it("requires name and graduation year", () => {
    const r = parseBasic({ firstName: "", lastName: "Reed", gradYear: "", gradeLevel: "", primaryPosition: "", secondaryPosition: "", jerseyNumber: "", phone: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.firstName).toMatch(/required/);
      expect(r.errors.gradYear).toBeDefined();
    }
  });
  it("rejects matching primary and secondary positions", () => {
    const r = parseBasic({ firstName: "Sam", lastName: "Lee", gradYear: "2028", gradeLevel: "", primaryPosition: "WR", secondaryPosition: "WR", jerseyNumber: "7", phone: "" });
    expect(r.ok).toBe(false);
  });
  it("converts athletic inputs and enforces ranges", () => {
    const base = athleticToForm(emptyAthlete("a", "u", NOW.toISOString()).athletic);
    const ok = parseAthletic({ ...base, heightFt: "6", heightIn: "1", weightLb: "178", forty: "4.624" });
    expect(ok.ok && ok.value.heightIn).toBe(73);
    expect(ok.ok && ok.value.forty).toBe(4.62);
    const bad = parseAthletic({ ...base, forty: "2.1", weightLb: "abc" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.forty).toBeDefined();
      expect(bad.errors.weightLb).toBeDefined();
    }
  });
  it("checks GPA against its scale", () => {
    const base = academicToForm(emptyAthlete("a", "u", NOW.toISOString()).academic);
    expect(parseAcademic({ ...base, gpa: "4.6", gpaScale: "4.0" }).ok).toBe(false);
    expect(parseAcademic({ ...base, gpa: "4.6", gpaScale: "5.0" }).ok).toBe(true);
  });
  it("normalizes links and handles and requires hudl.com for Hudl", () => {
    const base = recruitingToForm(emptyAthlete("a", "u", NOW.toISOString()).recruiting);
    const ok = parseRecruiting({ ...base, hudlUrl: "hudl.com/profile/123", socialX: "@marcus_r" });
    expect(ok.ok && ok.value.hudlUrl).toBe("https://hudl.com/profile/123");
    expect(ok.ok && ok.value.socialX).toBe("marcus_r");
    const bad = parseRecruiting({ ...base, hudlUrl: "https://example.com/film", highlightUrl: "javascript:alert(1)" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.hudlUrl).toMatch(/hudl\.com/);
  });
});

describe("profile completion", () => {
  it("is 0% for a blank athlete and counts key fields", () => {
    const a = emptyAthlete("a", "u", NOW.toISOString());
    expect(profileCompletion(a).percent).toBe(0);
    a.basic.firstName = "Sam";
    a.basic.lastName = "Lee";
    a.basic.gradYear = 2028;
    const c = profileCompletion(a);
    expect(c.filled).toBe(2);
    expect(c.bySection.basic.filled).toBe(2);
  });
});

describe("next actions", () => {
  const state = createSeedState(NOW);
  const marcus = state.athletes.find((a) => a.id === DEMO_IDS.athlete)!;
  const input = { athlete: marcus, contacts: state.contacts, assignments: state.assignments, deadlines: state.deadlines, camps: state.camps, today: TODAY };

  it("puts overdue coach follow-ups first", () => {
    const actions = nextActions(input);
    expect(actions[0]!.category).toBe("follow_up");
    expect(actions[0]!.priority).toBe("urgent");
    expect(actions[0]!.title).toContain("Prairie Ridge");
  });
  it("asks for a Hudl link until one is added", () => {
    expect(nextActions(input).some((a) => a.id === "hudl")).toBe(true);
    const withHudl = { ...marcus, recruiting: { ...marcus.recruiting, hudlUrl: "https://www.hudl.com/profile/1" } };
    expect(nextActions({ ...input, athlete: withHudl }).some((a) => a.id === "hudl")).toBe(false);
  });
  it("sends a new athlete to onboarding first", () => {
    const fresh = state.athletes.find((a) => a.id === DEMO_IDS.newAthlete)!;
    const actions = nextActions({ ...input, athlete: fresh });
    expect(actions[0]!.id).toBe("onboarding");
    expect(actions[0]!.href).toBe("/onboarding");
  });
});

describe("tracker", () => {
  it("normalizes school names for duplicate prevention", () => {
    expect(schoolKey("Texas A&M University")).toBe(schoolKey("texas a and m university"));
    const state = createSeedState(NOW);
    expect(findDuplicateSchool(state.contacts, DEMO_IDS.athlete, "northgate state university!")).toBeDefined();
    expect(findDuplicateSchool(state.contacts, DEMO_IDS.athlete, "Nowhere College")).toBeUndefined();
  });
  it("detects follow-ups due and summarizes the tracker", () => {
    const state = createSeedState(NOW);
    const mine = state.contacts.filter((c) => c.athleteId === DEMO_IDS.athlete);
    const s = trackerSummary(mine, TODAY);
    expect(s.total).toBe(9);
    expect(s.followUpsDue).toBe(2);
    expect(mine.filter((c) => isFollowUpDue(c, TODAY)).map((c) => c.schoolName).sort()).toEqual(["Bluewater Community College", "Prairie Ridge University"]);
  });
});

describe("permissions", () => {
  const athleteUser = { id: "u1", role: "athlete" as const, athleteId: "a1" };
  const otherAthlete = { id: "a2", userId: "u2" };
  const ownAthlete = { id: "a1", userId: "u1" };
  const coordinator = { id: "c1", role: "coordinator" as const };
  const coach = { id: "k1", role: "assistant_coach" as const };
  const parent = { id: "p1", role: "parent" as const };

  it("lets athletes read and edit only their own record", () => {
    expect(can(athleteUser, "athlete.update", ownAthlete)).toBe(true);
    expect(can(athleteUser, "athlete.update", otherAthlete)).toBe(false);
    expect(can(athleteUser, "athlete.read", otherAthlete)).toBe(false);
    expect(can(athleteUser, "console.coordinator")).toBe(false);
  });
  it("lets coordinators read everything but not edit athlete-owned data", () => {
    expect(can(coordinator, "athlete.read_private", ownAthlete)).toBe(true);
    expect(can(coordinator, "athlete.verify_measurement", ownAthlete)).toBe(true);
    expect(can(coordinator, "athlete.update", ownAthlete)).toBe(false);
    expect(can(coordinator, "console.athlete")).toBe(false);
  });
  it("limits future coach and parent roles to linked athletes and no academics", () => {
    expect(can(coach, "athlete.read", ownAthlete, { coachAssignments: ["a1"] })).toBe(true);
    expect(can(coach, "athlete.read", otherAthlete, { coachAssignments: ["a1"] })).toBe(false);
    expect(can(coach, "athlete.read_private", ownAthlete, { coachAssignments: ["a1"] })).toBe(false);
    expect(can(parent, "athlete.read_private", ownAthlete, { guardianLinks: ["a1"] })).toBe(false);
  });
  it("denies signed-out users", () => {
    expect(can(null, "athlete.read", ownAthlete)).toBe(false);
  });
});

describe("demo data integrity", () => {
  const state = createSeedState(NOW);
  it("uses only reserved .example email domains", () => {
    for (const u of state.users) expect(u.email.endsWith(".example")).toBe(true);
    for (const c of state.contacts) expect(c.coachEmail.endsWith(".example")).toBe(true);
  });
  it("marks every school and camp as a sample and never as verified contact info", () => {
    expect(state.contacts.every((c) => c.isSample && !c.contactVerified)).toBe(true);
    expect(state.camps.every((c) => c.isSample)).toBe(true);
    expect(state.notifications.every((n) => n.demo)).toBe(true);
  });
  it("has unique ids and no duplicate schools per athlete", () => {
    const ids = [...state.athletes.map((a) => a.id), ...state.contacts.map((c) => c.id), ...state.notifications.map((n) => n.id)];
    expect(new Set(ids).size).toBe(ids.length);
    const keys = state.contacts.map((c) => `${c.athleteId}:${schoolKey(c.schoolName)}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("produces program stats consistent with the roster", () => {
    const s = programStats(state, TODAY);
    expect(s.totalAthletes).toBe(state.athletes.length);
    expect(s.byGrade.reduce((n, g) => n + g.count, 0)).toBe(state.athletes.filter((a) => a.basic.gradYear).length);
    expect(s.commitments).toBe(1);
    expect(s.offers).toBeGreaterThanOrEqual(2);
  });
});
