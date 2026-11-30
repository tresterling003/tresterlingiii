import { beforeAll, describe, expect, it } from "vitest";
import "@/lib/data/actions";
import "@/lib/data/program-actions";
import { joinWithCode, logIn, setupProgram } from "@/lib/live/accounts";
import { getDb } from "@/lib/live/db";
import { GuardError, loadState, loadUser, persist, runInContext, type Actor } from "@/lib/live/repo";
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

  it("removing a player deletes their account and data", async () => {
    const r = await run(coach, "removeAthlete", other.user.athleteId);
    expect(r.ok).toBe(true);
    expect((await logIn("other@school.example", "Football2026")).ok).toBe(false);
    const rows = await (await getDb()).query("select 1 from rr_records where program_id = $1 and athlete_id = $2", [programId, other.user.athleteId]);
    expect(rows).toHaveLength(0);
  });
});
