/**
 * Validates db/migrations against a real PostgreSQL engine (PGlite, in-process
 * WASM — no server or account needed) and exercises the row-level security
 * policies by impersonating each role.
 *
 *   npm run db:check
 *
 * Supabase provides `auth.uid()` and the `authenticated` role; this script
 * creates minimal stand-ins so the same migration runs unchanged.
 */
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dir = path.join(__dirname, "..", "migrations");

const ids = {
  program: "00000000-0000-4000-8000-000000000001",
  otherProgram: "00000000-0000-4000-8000-000000000002",
  coordinator: "10000000-0000-4000-8000-000000000001",
  otherCoordinator: "10000000-0000-4000-8000-000000000002",
  athleteA: "20000000-0000-4000-8000-00000000000a",
  athleteB: "20000000-0000-4000-8000-00000000000b",
  coach: "30000000-0000-4000-8000-000000000001",
  parent: "40000000-0000-4000-8000-000000000001",
  aRec: "a0000000-0000-4000-8000-00000000000a",
  bRec: "a0000000-0000-4000-8000-00000000000b",
};

const results: { name: string; ok: boolean; detail?: string }[] = [];

async function main() {
  const db = new PGlite();

  // Supabase stand-ins.
  await db.exec(`
    create role authenticated nologin;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
  `);

  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    await db.exec(readFileSync(path.join(dir, f), "utf8"));
    console.log(`✓ applied ${f}`);
  }

  // Seed as the owner (bypasses RLS, like the service role).
  await db.exec(`
    insert into programs (id, school_name, program_name) values
      ('${ids.program}', 'Sample High School', 'Sample Football'),
      ('${ids.otherProgram}', 'Other High School', 'Other Football');
    insert into profiles (id, program_id, role, display_name, email) values
      ('${ids.coordinator}', '${ids.program}', 'coordinator', 'Coordinator', 'c@x.example'),
      ('${ids.otherCoordinator}', '${ids.otherProgram}', 'coordinator', 'Other Coordinator', 'oc@x.example'),
      ('${ids.athleteA}', '${ids.program}', 'athlete', 'Athlete A', 'a@x.example'),
      ('${ids.athleteB}', '${ids.program}', 'athlete', 'Athlete B', 'b@x.example'),
      ('${ids.coach}', '${ids.program}', 'assistant_coach', 'Coach', 'coach@x.example'),
      ('${ids.parent}', '${ids.program}', 'parent', 'Parent', 'p@x.example');
    insert into athletes (id, profile_id, program_id, first_name, last_name, grad_year) values
      ('${ids.aRec}', '${ids.athleteA}', '${ids.program}', 'Alex', 'Able', 2028),
      ('${ids.bRec}', '${ids.athleteB}', '${ids.program}', 'Blake', 'Baker', 2027);
    insert into athlete_academics (athlete_id, gpa) values ('${ids.aRec}', 3.6), ('${ids.bRec}', 3.1);
    insert into athlete_measurements (athlete_id, kind, value) values ('${ids.aRec}', 'forty', 4.62);
    insert into recruiting_contacts (athlete_id, school_name, status) values ('${ids.aRec}', 'Sample State University', 'contacted');
    insert into coach_athlete_assignments (coach_profile_id, athlete_id) values ('${ids.coach}', '${ids.aRec}');
    insert into guardian_links (guardian_profile_id, athlete_id, relationship, verified_at) values ('${ids.parent}', '${ids.bRec}', 'Parent', now());
    insert into notifications (recipient_id, program_id, category, title, body, dedupe_key) values
      ('${ids.athleteA}', '${ids.program}', 'follow_up', 'Follow up', 'Due', 'follow_up:1'),
      ('${ids.athleteB}', '${ids.program}', 'follow_up', 'Follow up', 'Due', 'follow_up:2');
    insert into audit_log (program_id, actor_id, action) values ('${ids.program}', '${ids.coordinator}', 'seed');
  `);

  const as = async (userId: string) => {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId}', false); set role authenticated;`);
  };
  const count = async (sql: string) => Number(((await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`)).rows[0]!).n);
  const expectCount = async (name: string, sql: string, n: number) => {
    try {
      const got = await count(sql);
      results.push({ name, ok: got === n, detail: got === n ? undefined : `expected ${n}, got ${got}` });
    } catch (e) {
      results.push({ name, ok: false, detail: String(e) });
    }
  };
  const expectFail = async (name: string, sql: string) => {
    try {
      await db.exec(`savepoint t; ${sql}; release savepoint t;`);
      results.push({ name, ok: false, detail: "statement succeeded but should have been rejected" });
    } catch {
      await db.exec("rollback to savepoint t; release savepoint t;").catch(() => {});
      results.push({ name, ok: true });
    }
  };
  const expectAffected = async (name: string, sql: string, n: number) => {
    try {
      const r = await db.query(sql);
      const got = r.affectedRows ?? 0;
      results.push({ name, ok: got === n, detail: got === n ? undefined : `expected ${n} rows affected, got ${got}` });
    } catch (e) {
      results.push({ name, ok: false, detail: String(e) });
    }
  };

  await db.exec("begin");

  // --- Athlete A ------------------------------------------------------------------
  await as(ids.athleteA);
  await expectCount("athlete sees only their own athlete record", "select * from athletes", 1);
  await expectCount("athlete reads only their own academics", "select * from athlete_academics", 1);
  await expectCount("athlete reads only their own notifications", "select * from notifications", 1);
  await expectCount("athlete cannot read the audit log", "select * from audit_log", 0);
  await expectAffected("athlete cannot update another athlete", `update athletes set first_name = 'X' where id = '${ids.bRec}'`, 0);
  await expectAffected("athlete can update their own profile fields", `update athletes set first_name = 'Alexis' where id = '${ids.aRec}'`, 1);
  await expectFail("athlete cannot move their record to another program", `update athletes set program_id = '${ids.otherProgram}' where id = '${ids.aRec}'`);
  await expectFail("athlete cannot change their own role", `update profiles set role = 'coordinator' where id = '${ids.athleteA}'`);
  await expectFail("athlete cannot self-verify a measurement", `insert into athlete_measurements (athlete_id, kind, value, source, verified_by, verified_at) values ('${ids.aRec}', 'forty', 4.4, 'verified', '${ids.athleteA}', now())`);
  await expectAffected("athlete can add a self-reported measurement", `insert into athlete_measurements (athlete_id, kind, value) values ('${ids.aRec}', 'vertical', 31)`, 1);
  await expectAffected("athlete cannot edit an existing measurement", `update athlete_measurements set value = 4.30 where athlete_id = '${ids.aRec}'`, 0);
  await expectFail("athlete cannot add a contact to another athlete's tracker", `insert into recruiting_contacts (athlete_id, school_name) values ('${ids.bRec}', 'Elsewhere College')`);
  await expectFail("duplicate school (case/punctuation-insensitive) is rejected", `insert into recruiting_contacts (athlete_id, school_name) values ('${ids.aRec}', 'sample state university!')`);
  await expectAffected("athlete can mark their notification read", `update notifications set read_at = now() where recipient_id = '${ids.athleteA}'`, 1);
  await expectFail("athlete cannot rewrite a notification's content", `update notifications set title = 'Changed' where recipient_id = '${ids.athleteA}'`);
  await expectFail("athlete cannot create notifications", `insert into notifications (recipient_id, program_id, category, title, body, dedupe_key) values ('${ids.athleteB}', '${ids.program}', 'system', 'Hi', 'Hi', 'x')`);
  await expectFail("athlete cannot write the audit log directly", `insert into audit_log (action) values ('forged')`);

  // --- Coordinator ----------------------------------------------------------------
  await as(ids.coordinator);
  await expectCount("coordinator sees every athlete in their program", "select * from athletes", 2);
  await expectCount("coordinator reads academics for their program", "select * from athlete_academics", 2);
  await expectCount("coordinator reads athlete trackers", "select * from recruiting_contacts", 1);
  await expectCount("coordinator does not read other users' notifications", "select * from notifications", 0);
  await expectAffected("coordinator can verify a measurement", `update athlete_measurements set source = 'verified', verified_by = '${ids.coordinator}', verified_at = now() where athlete_id = '${ids.aRec}' and kind = 'forty'`, 1);
  await expectAffected("coordinator cannot edit an athlete's profile directly", `update athletes set first_name = 'Coach Edit' where id = '${ids.aRec}'`, 0);
  await expectAffected("coordinator can notify an athlete in their program", `insert into notifications (recipient_id, program_id, category, title, body, dedupe_key) values ('${ids.athleteA}', '${ids.program}', 'announcement', 'Meeting', 'Tuesday', 'announcement:1')`, 1);
  await expectFail("duplicate notification for the same event is rejected", `insert into notifications (recipient_id, program_id, category, title, body, dedupe_key) values ('${ids.athleteA}', '${ids.program}', 'announcement', 'Meeting', 'Tuesday', 'announcement:1')`);
  await db.query(`select log_audit('athlete.view', 'athletes', '${ids.aRec}'::uuid, '{}'::jsonb)`);
  await expectCount("log_audit() records coordinator actions with actor and program", `select * from audit_log where action = 'athlete.view' and actor_id = '${ids.coordinator}' and program_id = '${ids.program}'`, 1);
  await expectCount("coordinator reads their program's audit log", "select * from audit_log", 2);
  await expectFail("audit log cannot be altered", `update audit_log set action = 'tampered'`);

  // --- Coordinator from another program --------------------------------------------
  await as(ids.otherCoordinator);
  await expectCount("another program's coordinator sees none of our athletes", "select * from athletes", 0);
  await expectCount("another program's coordinator sees none of our academics", "select * from athlete_academics", 0);

  // --- Assistant coach (future role) -------------------------------------------------
  await as(ids.coach);
  await expectCount("assistant coach sees only assigned athletes", "select * from athletes", 1);
  await expectCount("assistant coach cannot read academics", "select * from athlete_academics", 0);
  await expectCount("assistant coach reads assigned athlete's tracker", "select * from recruiting_contacts", 1);

  // --- Parent (future role) -------------------------------------------------------------
  await as(ids.parent);
  await expectCount("guardian sees only their linked athlete", "select * from athletes", 1);
  await expectCount("guardian cannot read academics without consent workflow", "select * from athlete_academics", 0);

  // --- Signed out -------------------------------------------------------------------------
  await as("");
  await expectCount("signed-out requests see no athletes", "select * from athletes", 0);

  await db.exec("rollback");
  await db.close();

  let failed = 0;
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  — ${r.detail}` : ""}`);
    if (!r.ok) failed++;
  }
  console.log(`\n${results.length - failed}/${results.length} policy checks passed`);
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
