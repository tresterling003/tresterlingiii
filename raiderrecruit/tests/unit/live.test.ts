import { beforeAll, describe, expect, it } from "vitest";
import "@/lib/data/actions";
import "@/lib/data/program-actions";
import { changeEmail, joinWithCode, logIn, setupProgram } from "@/lib/live/accounts";
import { getDb } from "@/lib/live/db";
import { GuardError, loadState, loadUser, persist, programRev, pruneStatements, runInContext, type Actor } from "@/lib/live/repo";
import { ACTION_REGISTRY } from "@/lib/live/sync";

process.env.RR_DB_DRIVER = "pglite";
process.env.RR_SETUP_CODE = "SETUP-TEST-1234";

const run = async (actor: Actor, name: string, ...rest: unknown[]) => {
  const before = await loadState(actor);
  const { result, state } = runInContext(before, [], () => ACTION_REGISTRY[name]!(actor.user.id, ...rest));
  await persist(actor, before, state);
  return result as { ok: boolean; [k: string]: unknown };
};
const actorFor = async (programId: string, userId: string): Promise<Actor> => ({ programId, user: (await loadUser(programId, userId))! });

let programId = "";
let coach: Actor;
let player: Actor;
let other: Actor;

beforeAll(async () => {
  await getDb();
  const s = await setupProgram({ setupCode: "setup-test-1234", programName: "Test Raiders", firstName: "Tre", lastName: "Coach", email: "coach@school.example", password: "Football2026" });
  if (!s.ok) throw new Error(s.error);
  programId = s.programId;
  coach = await actorFor(programId, s.userId);
}, 60_000);

describe("live mode", () => {
  it("only allows setup once, with the right code", async () => {
    expect((await setupProgram({ setupCode: "wrong", programName: "x", firstName: "A", lastName: "B", email: "a@b.example", password: "Football2026" })).ok).toBe(false);
    const again = await setupProgram({ setupCode: "SETUP-TEST-1234", programName: "x", firstName: "A", lastName: "B", email: "a@b.example", password: "Football2026" });
    expect(again.ok).toBe(false);
  });

  it("athletes join with the team code; bad codes and duplicate emails are refused", async () => {
    const state = await loadState(coach);
    const code = state.program!.joinCode!;
    expect(code).toMatch(/^TEAM-/);
    expect((await joinWithCode({ code: "TEAM-NOPE-NOPE", firstName: "A", lastName: "B", email: "x@school.example", password: "Football2026" })).ok).toBe(false);
    const j = await joinWithCode({ code: code.toLowerCase(), firstName: "Marcus", lastName: "Reed", email: "marcus@school.example", password: "Football2026" });
    expect(j.ok).toBe(true);
    if (!j.ok) return;
    expect(j.redirect).toBe("/onboarding");
    player = await actorFor(programId, j.userId);
    const j2 = await joinWithCode({ code, firstName: "Other", lastName: "Kid", email: "other@school.example", password: "Football2026" });
    if (!j2.ok) throw new Error(j2.error);
    other = await actorFor(programId, j2.userId);
    expect((await joinWithCode({ code, firstName: "Dup", lastName: "Kid", email: "marcus@school.example", password: "Football2026" })).ok).toBe(false);
  });

  it("logs in with the right password only", async () => {
    expect((await logIn("marcus@school.example", "wrong-pass1")).ok).toBe(false);
    expect((await logIn("marcus@school.example", "Football2026")).ok).toBe(true);
  });

  it("changes the sign-in email with the password, and refuses one that's taken", async () => {
    expect((await changeEmail(programId, player.user.id, "wrong-pass1", "marcus.new@school.example")).ok).toBe(false);
    expect((await changeEmail(programId, player.user.id, "Football2026", "other@school.example")).ok).toBe(false);
    expect((await changeEmail(programId, player.user.id, "Football2026", "marcus.new@school.example")).ok).toBe(true);
    expect((await logIn("marcus.new@school.example", "Football2026")).ok).toBe(true);
    expect((await logIn("marcus@school.example", "Football2026")).ok).toBe(false);
    expect((await loadUser(programId, player.user.id))!.email).toBe("marcus.new@school.example");
    expect((await changeEmail(programId, player.user.id, "Football2026", "marcus@school.example")).ok).toBe(true);
  });

  it("athletes see only their own data; coordinators see everyone", async () => {
    const mine = await loadState(player);
    expect(mine.athletes.map((a) => a.id)).toEqual([player.user.athleteId]);
    expect(mine.users.every((u) => u.id === player.user.id || u.role === "coordinator")).toBe(true);
    expect(mine.program?.joinCode).toBeUndefined();
    const all = await loadState(coach);
    expect(all.athletes).toHaveLength(2);
  });

  it("saves athlete changes on the server", async () => {
    const r = await run(player, "addSchool", player.user.athleteId, { schoolName: "Sample Tech University", division: "FCS", coach: { name: "Jo Sample", title: "Wide Receivers", email: "jo@sampletech.example" } });
    expect(r.ok).toBe(true);
    const coachView = await loadState(coach);
    expect(coachView.contacts.map((c) => c.schoolName)).toContain("Sample Tech University");
    // The other athlete can't see it.
    expect((await loadState(other)).contacts).toHaveLength(0);
  });

  it("every everyday athlete action is allowed on the server", async () => {
    const aid = player.user.athleteId!;
    const contactId = (await loadState(player)).contacts[0]!.id;
    const steps: [string, ...unknown[]][] = [
      ["setOnboardingStep", aid, 3],
      ["completeOnboarding", aid, []],
      ["setPublicFields", aid, []],
      ["toggleMilestone", aid, "jr-film"],
      ["saveSeasonStats", aid, 2026, { rec: 41, recYds: 702, recTd: 7 }, "41 catches, 702 yards, 7 TD"],
      ["prepareEmails", aid, [{ contactId, templateId: "intro", subject: "Marcus Reed | WR | Class of 2027", body: "Coach Sample,\n\nMy name is Marcus Reed and I play receiver. I would love to learn more about your program and what you look for in a receiver.\n\nThank you,\nMarcus Reed" }]],
      ["markAllNotificationsRead"],
    ];
    for (const [name, ...args] of steps) {
      const r = await run(player, name, ...args).catch((e: Error) => ({ ok: false, error: `${e.name}: ${e.message}` }));
      expect({ name, r }).toEqual({ name, r: expect.objectContaining({ ok: true }) });
    }
    const mine = await loadState(player);
    expect(mine.athletes[0]!.onboarding.status).toBe("complete");
    expect(mine.emails).toHaveLength(1);
    const coachView = await loadState(coach);
    expect(coachView.notifications.some((n) => n.title.includes("finished onboarding"))).toBe(true);
  });

  it("blocks athletes from writing what isn't theirs", async () => {
    // Running a coordinator-only action as an athlete is refused by the action itself.
    const r = await run(player, "publishAnnouncement", { title: "Fake", body: "x", gradeLevels: null, priority: "normal" });
    expect(r.ok).toBe(false);
    // And the write guard refuses changes outside their records even if the code tried.
    const before = await loadState(player);
    const tampered = { ...before, announcements: [{ id: "x", title: "x", body: "x", author: "x", audienceLabel: "x", createdAt: "2026-01-01", priority: "normal" as const }] };
    await expect(persist(player, before, tampered)).rejects.toBeInstanceOf(GuardError);
    const selfVerify = { ...before, athletes: before.athletes.map((a) => ({ ...a, athletic: { ...a.athletic, forty: { value: 4.3, source: "verified" as const } } })) };
    await expect(persist(player, before, selfVerify)).rejects.toBeInstanceOf(GuardError);
  });

  it("coordinators publish to the team and athletes check off assignments", async () => {
    const a = await run(coach, "createAssignment", { title: "Update your season statistics", description: "Before Friday", dueOn: "2026-12-10", gradeLevels: null });
    expect(a.ok).toBe(true);
    const mine = await loadState(player);
    expect(mine.notifications.some((n) => n.title.includes("Update your season statistics"))).toBe(true);
    const id = mine.assignments[0]!.id;
    expect((await run(player, "toggleAssignment", player.user.athleteId, id)).ok).toBe(true);
    expect((await run(other, "toggleAssignment", other.user.athleteId, id)).ok).toBe(true);
    const done = (await loadState(coach)).assignments.find((x) => x.id === id)!.completedBy;
    expect(done.sort()).toEqual([player.user.athleteId, other.user.athleteId].sort());
  });

  it("coordinators add a player with an invite link, and the player claims it", async () => {
    const r = await run(coach, "addAthlete", { firstName: "Jalen", lastName: "Price", gradYear: 2028, position: "CB" });
    expect(r.ok).toBe(true);
    const invite = r.inviteCode as string;
    const j = await joinWithCode({ code: invite, firstName: "Jalen", lastName: "Price", email: "jalen@school.example", password: "Football2026" });
    expect(j.ok).toBe(true);
    if (!j.ok) return;
    const jalen = await actorFor(programId, j.userId);
    const mine = await loadState(jalen);
    expect(mine.athletes[0]!.basic.primaryPosition).toBe("CB");
    expect(mine.athletes[0]!.basic.gradYear).toBe(2028);
    // The invite only works once.
    expect((await joinWithCode({ code: invite, firstName: "X", lastName: "Y", email: "x2@school.example", password: "Football2026" })).ok).toBe(false);
  });

  it("camps: coaches post, athletes RSVP, coaches see who's going", async () => {
    const c = await run(coach, "addCamp", { name: "Winter Prospect Camp", host: "Sample State", division: "FCS", city: "Austin", state: "TX", startsOn: "2027-01-20", registrationDeadline: "2027-01-10", cost: 40, positions: "All", url: "https://camps.sample-state.example/winter", notes: "", gradeLevels: null, notify: true });
    expect(c.ok).toBe(true);
    const mine = await loadState(player);
    expect(mine.camps.map((x) => x.name)).toContain("Winter Prospect Camp");
    expect(mine.notifications.some((n) => n.title.includes("Winter Prospect Camp"))).toBe(true);
    const campId = mine.camps.find((x) => x.name === "Winter Prospect Camp")!.id;
    expect((await run(player, "setCampRsvp", player.user.athleteId, campId, "registered")).ok).toBe(true);
    // Can't RSVP for someone else.
    expect((await run(other, "setCampRsvp", player.user.athleteId, campId, "not_going")).ok).toBe(false);
    // Athletes can't post camps.
    expect((await run(player, "addCamp", { name: "Fake", host: "x", division: "FCS", city: "", state: "TX", startsOn: "2027-01-20", registrationDeadline: "2027-01-10", cost: 0, positions: "", url: "", notes: "", gradeLevels: null })).ok).toBe(false);
    const rs = (await loadState(coach)).campRsvps.filter((r) => r.campId === campId);
    expect(rs.map((r) => [r.athleteId, r.status])).toEqual([[player.user.athleteId, "registered"]]);
  });

  it("film reviews: athletes ask, only coaches answer", async () => {
    const r = await run(player, "requestFilmReview", player.user.athleteId, { filmUrl: "https://www.hudl.com/video/3/123/abc", note: "First clip ok?" });
    expect(r.ok).toBe(true);
    const id = (await loadState(player)).filmReviews[0]!.id;
    expect((await run(player, "reviewFilm", id, { working: "x", fixNext: "y", ready: "ready" })).ok).toBe(false);
    expect((await loadState(other)).filmReviews).toHaveLength(0);
    expect((await run(coach, "reviewFilm", id, { working: "Speed shows up early.", fixNext: "Add a spot shadow.", ready: "not_yet" })).ok).toBe(true);
    const fb = (await loadState(player)).filmReviews[0]!;
    expect(fb.status).toBe("reviewed");
    expect(fb.fixNext).toBe("Add a spot shadow.");
  });

  it("resources and the college list are shared with the team", async () => {
    expect((await run(coach, "addResource", { title: "Our recruiting timeline", url: "https://docs.example.com/timeline", description: "", category: "Recruiting" })).ok).toBe(true);
    expect((await run(player, "addResource", { title: "x", url: "https://x.example.com", description: "", category: "Other" })).ok).toBe(false);
    expect((await run(coach, "addCollege", { name: "Sample State University", division: "FCS", conference: "", city: "Austin", state: "TX", website: "https://sample-state.example", coaches: [{ name: "Jo Coach", title: "Head Coach" }] })).ok).toBe(true);
    const mine = await loadState(player);
    expect(mine.resources.map((x) => x.title)).toContain("Our recruiting timeline");
    expect(mine.colleges.map((x) => x.name)).toEqual(["Sample State University"]);
  });

  it("coach college outreach is logged, tells the player, and stays coach-only", async () => {
    const input = { kind: "recommend", athleteIds: [player.user.athleteId], recipients: [{ school: "Sample State University", coachName: "Jo Coach", email: "jo@sample.example" }], subject: "Coach rec: Marcus Reed" };
    expect((await run(player, "logCollegeOutreach", input)).ok).toBe(false);
    expect((await run(coach, "logCollegeOutreach", input)).ok).toBe(true);
    const mine = await loadState(player);
    expect(mine.notifications.some((n) => n.title === "Coach recommended you to Sample State University")).toBe(true);
    expect(mine.collegeOutreach).toHaveLength(0);
    expect((await loadState(coach)).collegeOutreach[0]?.recipients[0]?.school).toBe("Sample State University");
  });

  it("every write bumps the program version; old notifications get pruned", async () => {
    const v1 = await programRev(programId);
    await run(player, "markAllNotificationsRead");
    await run(coach, "addResource", { title: "Version check", url: "https://docs.example.com/v", description: "", category: "Other" });
    const v2 = await programRev(programId);
    expect(Number(v2)).toBeGreaterThan(Number(v1));
    const db = await getDb();
    await db.query("update rr_records set updated_at = now() - interval '200 days' where program_id = $1 and kind = 'notifications' and user_id = $2", [programId, player.user.id]);
    await db.batch(pruneStatements(programId));
    expect((await loadState(player)).notifications).toHaveLength(0);
    expect((await loadState(coach)).resources.some((r) => r.title === "Version check")).toBe(true);
  });

  it("removing a player deletes their account and data", async () => {
    const r = await run(coach, "removeAthlete", other.user.athleteId);
    expect(r.ok).toBe(true);
    expect((await logIn("other@school.example", "Football2026")).ok).toBe(false);
    const rows = await (await getDb()).query("select 1 from rr_records where program_id = $1 and athlete_id = $2", [programId, other.user.athleteId]);
    expect(rows).toHaveLength(0);
  });
});
