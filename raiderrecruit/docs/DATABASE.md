# RaiderRecruit database design (proposed)

Status: **proposed, not deployed.** The schema lives in [`db/migrations/0001_foundation.sql`](../db/migrations/0001_foundation.sql) and is validated by `npm run db:check`, which applies it to an in-process PostgreSQL engine (PGlite) and runs 36 row-level-security checks by impersonating each role. Last run: 60/60 passed (36 foundation + 24 Email Center).

Target: PostgreSQL 15+ on Supabase (free tier for development) or a district-approved equivalent that provides `auth.uid()`.

## Principles

1. **The database enforces access.** Every table has row-level security (RLS). Hiding a button is never the only protection.
2. **Private by default.** Academic records sit in a separate table with a stricter policy. Nothing is public until an athlete opts in *and* public pages are approved.
3. **Least privilege.** Column-level grants stop users from changing fields the row policy would otherwise allow (for example, their own role).
4. **Verifiable data.** College and coach records require a source URL and a last-verified date. Roadmap guidance that depends on governing-body rules must cite a source and verification date.
5. **Idempotent notifications.** `notifications (recipient_id, dedupe_key)` is unique, so scheduled reminder jobs can re-run without duplicates. Delivery attempts are tracked per channel with retry fields.
6. **Accountability.** Sensitive coordinator actions are written to an append-only `audit_log` through `log_audit()`.
7. **Server-only secrets.** Background jobs (reminders, email, push) use the service role, which bypasses RLS and must never reach a browser.

## Tables

| Area | Tables |
|---|---|
| Program & people | `programs`, `profiles`, `athletes` |
| Athlete profile | `athlete_athletic`, `athlete_measurements` (history; only coordinators verify), `athlete_academics` (**private**), `athlete_recruiting`, `athlete_visibility` (opt-in public fields) |
| Future roles | `coach_athlete_assignments` (assistant coaches), `guardian_links` (verified parents, explicit academic consent flag) |
| College data (Phase 5) | `colleges`, `college_staff`, both with `source_url` + `last_verified_on` |
| Tracker (Phase 3) | `recruiting_contacts` (unique per athlete + normalized school name), `contact_interactions` |
| Roadmap & assignments (Phase 2) | `roadmap_tasks`, `assignments`, `assignment_recipients` |
| Communication (Phase 4) | `announcements`, `notifications`, `notification_deliveries`, `notification_preferences` |
| Accountability | `audit_log` (append-only) |
| Email Center (Phase 6, `0002_email_center.sql`) | `email_messages` (workflow enforced by trigger; unique in-flight email per school and template), `program_email_settings` (`sending_enabled` service-role only), `email_template_overrides` |

Planned in later phases: `camps`, `camp_attendance` (Phase 8), `visits`, `offers` (Phase 9).

## Permission matrix

R = read, W = write, — = no access. "Own" = the athlete's own record. Coordinator access is limited to their own program.

| Data | Athlete | Coordinator | Assistant coach *(future)* | Parent *(future)* |
|---|---|---|---|---|
| Own basic, athletic, recruiting info | R/W own | R | R (assigned athletes) | R (linked, verified) |
| Academic info (GPA, tests, eligibility) | R/W own | R | — | — (requires a future consent workflow) |
| Measurements | R own; add self-reported only | R; **verify** | R (assigned) | R (linked) |
| Public visibility choices | R/W own | R | R (assigned) | R (linked) |
| Recruiting tracker & interactions | R/W own | R | R (assigned) | R (linked) |
| Profiles (people) | R self; edit display name | R program | R self | R self |
| Roadmap tasks | R | R/W | R | R |
| Assignments | R (own) ; submit | R/W | R (assigned recipients) | — |
| Announcements | R (published) | R/W | R | R |
| Notifications | R own; mark read/acknowledged | R own; create for program | R own | R own |
| Delivery records | — | R | — | — |
| Colleges / staff | R | R/W | R | R |
| Audit log | — | R program | — | — |
| Recruiting emails | R/W own (prepare, edit, log sent; cannot approve) | R; approve/return only (cannot edit content) | — | — |
| Email rules | R | R/W (except `sending_enabled`) | R | R |
| Template edits | R | R/W | R | R |

The application-side mirror of these rules is `src/lib/auth/permissions.ts`. Demo mode runs it in the browser for usability only.

## Privacy boundaries

- **Student data never leaves the program** without district approval. There are no public student profiles, external emails, or exports in Phase 1.
- **Academic and financial information** (GPA, test scores, eligibility, financial notes) is readable only by the athlete and their coordinator. Assistant coaches and parents can't read it.
- **Public recruiting pages** (Phase 7) will show only the fields an athlete switched on in `athlete_visibility`, and only after district approval.
- **Email** (Phase 6) runs in sandbox mode: RaiderRecruit prepares emails and athletes send them from their own school email. Direct sending will use delegated authorization with a district-approved provider. RaiderRecruit never stores student email passwords. Academic details go into an email only when the athlete opts in for that batch.
- **Deletion**: athletes can't delete their own core record directly. Deletion requests go through a server workflow that cascades to dependent rows and is audit-logged.
- **Retention**: define with the district before launch (for example, archive a graduated class after a set period).

Confirm FERPA and district data-governance requirements with the district before any real student data is stored. This document describes technical controls, not legal compliance.
