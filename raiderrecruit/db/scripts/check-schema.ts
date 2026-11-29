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
    insert into recruiting_contacts (athlete_id, school_name, status) values ('${ids.bRec}', 'Other Sample College', 'interested');
    insert into program_email_settings (program_id, approval, batch_limit, daily_limit) values ('${ids.program}', 'introductions', 1, 3);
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
  await expectCount("coordinator reads every athlete tracker in the program", "select * from recruiting_contacts", 2);
  await expectCount("coordinator does not read other users' notifications", "select * from notifications", 0);
  await expectAffected("coordinator can verify a measurement", `update athlete_measurements set source = 'verified', verified_by = '${ids.coordinator}', verified_at = now() where athlete_id = '${ids.aRec}' and kind = 'forty'`, 1);
  await expectAffected("coordinator cannot edit an athlete's profile directly", `update athletes set first_name = 'Coach Edit' where id = '${ids.aRec}'`, 0);
  await expectAffected("coordinator can notify an athlete in their program", `insert into notifications (recipient_id, program_id, category, title, body, dedupe_key) values ('${ids.athleteA}', '${ids.program}', 'announcement', 'Meeting', 'Tuesday', 'announcement:1')`, 1);
  await expectFail("duplicate notification for the same event is rejected", `insert into notifications (recipient_id, program_id, category, title, body, dedupe_key) values ('${ids.athleteA}', '${ids.program}', 'announcement', 'Meeting', 'Tuesday', 'announcement:1')`);
  await db.query(`select log_audit('athlete.view', 'athletes', '${ids.aRec}'::uuid, '{}'::jsonb)`);
  await expectCount("log_audit() records coordinator actions with actor and program", `select * from audit_log where action = 'athlete.view' and actor_id = '${ids.coordinator}' and program_id = '${ids.program}'`, 1);
  await expectCount("coordinator reads their program's audit log", "select * from audit_log", 2);
  await expectFail("audit log cannot be altered", `update audit_log set action = 'tampered'`);


  // --- Email Center (migration 0002) ------------------------------------------------------
  const aContact = `(select id from recruiting_contacts where athlete_id = '${ids.aRec}' limit 1)`;
  const bContact = `(select id from recruiting_contacts where athlete_id = '${ids.bRec}' limit 1)`;
  const emailInsert = (tpl: string, contact = aContact, athlete = ids.aRec, status = "ready") =>
    `insert into email_messages (athlete_id, contact_id, template_id, batch_id, to_name, to_email, school_name, subject, body, status)
     values ('${athlete}', ${contact}, '${tpl}', gen_random_uuid(), 'Coach X', 'x@sample.example', 'Sample State University', 'Subject', 'Body', '${status}')`;
  await as(ids.athleteA);
  await expectAffected("email: athlete prepares an email for their own tracker contact", emailInsert("intro"), 1);
  await expectCount("email: introductions are forced to pending approval", `select * from email_messages where template_id = 'intro' and status = 'pending_approval'`, 1);
  await expectFail("email: duplicate in-progress email to the same school is rejected", emailInsert("intro"));
  await expectAffected("email: follow-ups don't need approval under 'introductions only'", emailInsert("follow_up"), 1);
  await expectCount("email: follow-up is ready", `select * from email_messages where template_id = 'follow_up' and status = 'ready'`, 1);
  await expectFail("email: athlete cannot email from another athlete's tracker", emailInsert("thank_you", bContact));
  await expectFail("email: athlete cannot create emails for another athlete", emailInsert("thank_you", bContact, ids.bRec));
  await db.query(`update email_messages set status = 'ready' where template_id = 'intro'`);
  await expectCount("email: athlete cannot approve their own introduction", `select * from email_messages where template_id = 'intro' and status = 'pending_approval'`, 1);
  await expectFail("email: athlete cannot write review fields", `update email_messages set review_note = 'ok' where template_id = 'intro'`);
  await expectFail("email: only the approved integration can mark an email 'sent'", `update email_messages set status = 'sent' where template_id = 'follow_up'`);
  await expectAffected("email: athlete logs a ready email as sent from their own account", `update email_messages set status = 'sent_manual' where template_id = 'follow_up'`, 1);
  await expectCount("email: sent time is recorded by the database", `select * from email_messages where status = 'sent_manual' and sent_at is not null`, 1);
  await expectAffected("email: third email today is within the daily limit", emailInsert("thank_you"), 1);
  await expectFail("email: daily limit is enforced", emailInsert("continued_interest"));

  await as(ids.coordinator);
  await expectCount("email: coordinator reads their athletes' emails", "select * from email_messages", 3);
  await expectFail("email: coordinator cannot rewrite an athlete's email", `update email_messages set body = 'Changed' where template_id = 'intro'`);
  await expectAffected("email: coordinator approves an introduction", `update email_messages set status = 'ready', review_note = 'Looks good' where template_id = 'intro'`, 1);
  await expectCount("email: approval records the reviewer", `select * from email_messages where template_id = 'intro' and status = 'ready' and reviewed_by = '${ids.coordinator}'`, 1);
  await expectFail("email: coordinator cannot turn on sending", `update program_email_settings set sending_enabled = true`);
  await expectAffected("email: coordinator can require approval for every email", `update program_email_settings set approval = 'all'`, 1);
  await expectAffected("email: coordinator customizes a template", `insert into email_template_overrides (program_id, template_id, subject, body, updated_by) values ('${ids.program}', 'thank_you', 'Thanks', 'Body', '${ids.coordinator}')`, 1);

  await as(ids.coach);
  await expectCount("email: assistant coaches cannot read athlete emails", "select * from email_messages", 0);
  await as(ids.otherCoordinator);
  await expectCount("email: another program's coordinator sees none of our emails", "select * from email_messages", 0);
  await expectCount("email: another program's coordinator sees none of our template edits", "select * from email_template_overrides", 0);

  // --- School lookup and season stats (migration 0003) ---------------------------------
  await as(ids.athleteA);
  await expectAffected("athlete adds a looked-up school with its source page and date", `insert into recruiting_contacts (athlete_id, school_name, coach_name, coach_title, coach_email, coach_source_url, coach_checked_on, other_coaches) values ('${ids.aRec}', 'Example Tech University', 'Jo Sample', 'Wide Receivers', 'jo@exampletech.example', 'https://exampletech.example/sports/football/coaches', '2026-11-29', '[{"name":"Pat Example","title":"Head Coach"}]')`, 1);
  await expectFail("a coach source without a checked date is rejected", `insert into recruiting_contacts (athlete_id, school_name, coach_source_url) values ('${ids.aRec}', 'Undated College', 'https://undated.example/staff')`);
  await expectFail("a malformed coach email is rejected", `insert into recruiting_contacts (athlete_id, school_name, coach_email) values ('${ids.aRec}', 'Bad Email College', 'not-an-email')`);
  await expectAffected("athlete saves their season stats", `insert into athlete_season_stats (athlete_id, season, position_group, stats, summary) values ('${ids.aRec}', 2026, 'WR', '{"rec":41,"recYds":688}', '2026: 41 rec · 688 yds')`, 1);
  await expectFail("athlete cannot write another athlete's stats", `insert into athlete_season_stats (athlete_id, season, position_group, stats) values ('${ids.bRec}', 2026, 'QB', '{}')`);
  await as(ids.coordinator);
  await expectCount("coordinator reads season stats in their program", "select * from athlete_season_stats", 1);
  await expectAffected("coordinator cannot edit an athlete's stats", `update athlete_season_stats set stats = '{}' where athlete_id = '${ids.aRec}'`, 0);
  await as(ids.athleteB);
  await expectCount("another athlete cannot read someone else's stats", "select * from athlete_season_stats", 0);

  // --- Coordinator from another program --------------------------------------------
  await as(ids.otherCoordinator);
  await expectCount("another program's coordinator sees none of our athletes", "select * from athletes", 0);
  await expectCount("another program's coordinator sees none of our academics", "select * from athlete_academics", 0);

  // --- Assistant coach (future role) -------------------------------------------------
  await as(ids.coach);
  await expectCount("assistant coach sees only assigned athletes", "select * from athletes", 1);
  await expectCount("assistant coach cannot read academics", "select * from athlete_academics", 0);
  await expectCount("assistant coach reads only the assigned athlete's tracker", "select distinct athlete_id from recruiting_contacts", 1);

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
