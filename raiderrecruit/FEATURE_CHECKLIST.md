# RaiderRecruit feature checklist

Statuses: **Planned** · **In Development** · **Implemented** · **Tested** · **Blocked**

**Tested** means verified by an automated test that passed (most recently 2026-11-30: 129 unit, 49 demo e2e, 12 live e2e) — earliest rows on 2026-11-28 (Email Center rows: same day, later build) (unit = Vitest, e2e = Playwright browser test, db = PGlite RLS check). Visual review against screenshots is noted separately and doesn't count as Tested by itself. Everything runs in demo mode with fictional data.

## Phase 1 — Application foundation

| Feature | Status | Evidence |
|---|---|---|
| Design system (tokens, typography, components) | Implemented | Visual review, light and dark |
| Temporary RaiderRecruit wordmark + configurable branding | Implemented | `src/config/branding.ts`; visual review |
| Light / dark / system theme, no flash on load | Tested | e2e: toggle + persistence after reload |
| Login screen with labeled demonstration access | Tested | e2e |
| School-account sign-in (shown disabled, "not connected") | Tested | e2e: button disabled |
| Demo accounts: athlete, new athlete, coordinator | Tested | e2e |
| Sign-out / switch demo account | Implemented | Used throughout e2e via sign-in screen |
| Signed-out redirect to sign-in | Tested | e2e |
| Role-based consoles (athlete ↔ coordinator access screens) | Tested | e2e both directions; unit (`can()`) |
| Authorization policy mirroring database RLS | Tested | unit (permissions) + db (36 RLS checks) |
| Athlete console layout (navy) / coordinator console layout (charcoal) | Implemented | Visual review |
| Collapsible desktop sidebar (persisted) | Implemented | Not covered by automated tests |
| Mobile bottom navigation + "More" menu | Tested | e2e at 375px |
| No horizontal overflow on key pages at 375px | Tested | e2e (8 pages) |
| Navigation for all planned modules | Tested | e2e: all 14 athlete and 13 coordinator destinations load |
| Module previews with phase + development status | Implemented | Visual review |
| Student dashboard | Tested | e2e |
| — What You Need To Do Next (live, prioritized) | Tested | unit (ordering, Hudl action, onboarding first) + e2e (updates after a profile edit) |
| — Stage, checklist %, profile completion, weekly goals | Implemented | Visual review; completion logic unit-tested |
| — Recruiting snapshot, deadlines, camps, announcements, notifications, quick tools | Implemented | Visual review |
| Multi-step onboarding (5 steps) | Tested | e2e |
| — Validation, skip for now, per-step save, resume, draft recovery after reload | Tested | e2e + unit (validation) |
| — Coordinator notified when onboarding completes | Tested | e2e |
| Editable athlete profile (4 sections) | Tested | e2e: validation error, save, reload persistence |
| — Measurements: self-reported vs verified; edits clear verification | Tested | e2e |
| — Private academic section | Implemented | Visual review; db RLS tests cover academic privacy |
| — Public visibility choices (opt-in, nothing published) | Implemented | Not covered by automated tests |
| Local demo persistence (localStorage) + reset | Tested | e2e (persistence, reset) |
| Fictional sample athletes and recruiting activity | Tested | unit: `.example` emails only, sample flags, unique ids, no duplicate schools |
| Notification bell + unread counter | Tested | e2e |
| Notification center (filters, mark read/unread, mark all read) | Tested | e2e (mark all read + persistence); filters not covered |
| Recruiting tracker preview: list / table / pipeline | Tested | e2e |
| — Detail drawer, communication history, `?contact=` deep link | Tested | e2e |
| — Search, status/division filters, sorting | Implemented | Not covered by automated tests |
| Coordinator dashboard (KPIs, needs attention, deadlines, charts, assignments, activity) | Tested | e2e (KPIs, charts, chart→table toggle) |
| Charts with table view and hover/focus tooltips | Implemented | Palette validated with the dataviz validator (light and dark) |
| Athletes list (filters, search, sort, URL filters, mobile cards) | Tested | e2e (`?filter=inactive`) |
| Individual athlete record (overview / profile / tracker) | Tested | e2e |
| Coordinator measurement verification | Tested | e2e + db |
| Administrative audit log (views, verifications) | Tested | e2e (entry visible in Settings) + db (append-only) |
| Notification composer preview (recipient count, sending disabled) | Tested | e2e |
| Proposed database schema with RLS | Tested | db: 36/36 policy checks |
| Permissions + privacy documentation | Implemented | `docs/DATABASE.md` |
| Production build | Tested | `npm run build` succeeds (31 routes) |
| Installable web app build for GitHub Pages (`npm run build:app`, manifest + icons) | Tested | Browser check under the Pages sub-path (manifest, icons, deep links, reload) |
| Shareable single-file preview (`npm run build:preview`) | Tested | Browser check: direct load, deep links, sandboxed frame with blocked storage |

## Simplified student app (2026-11-29)

| Feature | Status | Evidence |
|---|---|---|
| Five-tab student app (Home, Plan, Schools, Email, Me) with bottom tab bar on phones | Tested | e2e (five tabs, every destination renders, no overflow at 375px) |
| Welcome: Create account / Log in / Try the demo | Tested | e2e |
| Home: Next Up card, Then list, big stats, rings | Tested | e2e |
| Plan: tick off milestones and assignments (saved) | Tested | e2e (milestone persists after reload); assignments not covered |
| Schools: filters, List/Board, school detail with Write email | Tested | e2e |
| Email: step-by-step flow and simple outbox | Tested | e2e |
| Setup: one question per screen, resumes after reload | Tested | e2e |
| Me: player card, profile progress, coming-soon list | Tested | e2e |

## Schools, stats and emails coaches open (2026-11-29)

| Feature | Status | Evidence |
|---|---|---|
| Add a school by name or abbreviation: Wikipedia → official athletics site → current coaching staff | Tested | unit (parsers, fixtures) + live checks on Vercel across FBS, FCS, D2, D3, NAIA and JUCO (see DEVELOPMENT_LOG) |
| Picks the athlete's position coach (position-specific: CB → cornerbacks, ILB → inside linebackers), then the recruiting coordinator | Tested | unit + live (SMU CB, Oklahoma RB, Baylor OT, Angelo State DE, Texas Wesleyan OLB, UMHB WR) |
| Emails and phones only when the official site lists them (incl. staff-directory merge and Cloudflare-protected addresses); never guessed | Tested | unit + live (Baylor, UMHB, Texas Wesleyan) |
| Source page and checked date on every looked-up coach; "added by hand" label otherwise | Tested | e2e |
| Notes for shared recruiting inboxes, sites without emails, and Wikipedia/official-site head-coach mismatches | Tested | live (SMU, Duke shared inbox; Texas Tech no emails) |
| "Not it?" alternatives, division picker when unknown, duplicate prevention, switch coach, remove school | Tested | e2e (duplicate, switch); alternatives covered by unit |
| Type a school in by hand (with email check) | Tested | e2e |
| Lookup sends only the school name and position | Tested | e2e (request inspected) |
| Junior colleges and small schools without a Wikipedia football article | Tested | live: Blinn, Trinity Valley (college article → athletics site from its links → staff directory or PrestoSports cards) |
| Season stats by position (Me → Season stats), used in emails and Next Up | Tested | unit + e2e |
| Film-first templates: recruiting-card subject, best-play timestamp, required per-school reason | Tested | unit + e2e |
| Database: coach source/date columns, `athlete_season_stats` with RLS | Tested | db: 9 new checks (68/68) |

## Straight to the task, better emails, clean sending (2026-11-30)

| Feature | Status | Evidence |
|---|---|---|
| Next Up, Then, Plan rows, deadlines and notifications open the screen where the task is done | Tested | unit (every milestone and seed task) + e2e (stats form, film editor) |
| Plan: dot checks off, arrow (and row) goes to the task | Tested | e2e |
| Profile sections open ready to edit from a task (`?edit=`) | Tested | e2e |
| Saving season stats checks off the stats assignment | Tested | e2e |
| Two-paragraph emails with stats, measurables, film, reason, coachability and a grade-fitted ask | Tested | unit + e2e |
| Optional `[[ ]]` parts in templates; no stray markup when details are missing | Tested | unit (all 12 templates, with and without details) |
| Homepage film links rejected (profile) and ignored (emails) | Tested | unit |
| Copy To / Subject / Message separately; message is plain text | Tested | e2e (clipboard) |
| Mail link readable by every app (RFC 6068: raw address, CRLF) | Tested | unit + e2e |

## Accounts (on-device, until secure school sign-in is connected)

| Feature | Status | Evidence |
|---|---|---|
| Welcome screen with Log in and Create account (athlete or coordinator) | Tested | e2e |
| Sign-up validation (names, email, password strength, confirmation, device acknowledgement) | Tested | unit + e2e |
| Passwords stored only as salted PBKDF2-SHA-256 hashes | Tested | unit + e2e (password never in storage) |
| Unique email per device, wrong-password rejection, attempt throttling | Tested | e2e (duplicate, wrong password); throttling not covered |
| New athlete accounts go to onboarding and appear on the coordinator roster | Tested | e2e |
| Log out, change password, delete account (removes all of the account's data) | Tested | e2e |
| Accounts that work across devices | Tested (live mode) | See Live mode below |

## Live mode: real accounts and a shared database (2026-11-30)

| Feature | Status | Evidence |
|---|---|---|
| Demo vs live decided at startup (database configured → live; GitHub Pages → always demo) | Tested | e2e demo suite (no database) + live suite |
| One-time program setup with the setup code; refused without it and after it's used | Tested | unit + e2e (live) |
| Live app starts empty (no demo data) | Tested | e2e (live) |
| Players join with the team code or team link; coaches with the coach code | Tested | unit (team code, bad code, duplicate email) + e2e (team link) |
| Add player → personal one-time invite link | Tested | unit + e2e (claimed once, refused twice) |
| Server accounts: PBKDF2 hashes, HttpOnly session cookie, survives reload, log out everywhere | Tested | e2e (reload); unit (wrong password) |
| Throttling of passwords and codes | Implemented | Not covered by automated tests |
| Players download only their own data; no team code for players | Tested | unit + e2e (state API) |
| Server-side permission checks and write guard (no posting, self-verifying, approving own email, reviewing own film, writing others' records) | Tested | unit (tamper, self-verify, forged actions) + e2e (forged request) |
| Every everyday player action saves on the server (onboarding, stats, plan, emails, notifications) | Tested | unit + e2e (onboarding saved, fresh login lands on Home) |
| Concurrent assignment check-offs both count | Tested | unit |
| Remove player deletes their login and every record | Tested | unit + e2e |
| Remove coach (owner only); new team/coach code invalidates the old one | Implemented | Owner rule unit-tested via guard; regenerate not covered |
| Last save finishes even if the tab closes; warning while saving | Implemented | Not covered by automated tests |
| Background refresh downloads nothing when nothing changed (program version) | Tested | unit (version bumps on every write) |
| Automatic cleanup of old notifications, activity, logs, sessions and throttle records | Tested | unit (prune) |

## Coach tools and player modules (2026-11-30)

| Feature | Status | Evidence |
|---|---|---|
| Assignments: create, edit, delete, target by class, destination, completion | Tested | unit + e2e (demo and live) |
| Announcements: post to everyone or a class; newest on players' Home | Tested | e2e |
| Notification Center: send to team, class or picked players; sent history; own inbox | Tested | e2e (recipient counts, send to one player, player receives it) |
| College Database: add from the official staff page, refresh staff, remove | Implemented | unit (add, shared with players); search UI not covered (needs live lookups) |
| College Finder for players (coach's list, one-tap add with position coach) | Implemented | Renders in e2e; add flow reuses the tested Add a school sheet |
| Highlight Reviews: request, cancel, review (what's working / fix next / ready) | Tested | unit (only coaches review) + e2e (request → review → feedback) |
| Camps: post with official link, RSVP Interested / Registered / Not going / Went, who's going | Tested | unit + e2e (demo and live) |
| Resources: coach links by category, starter official links | Tested | unit + e2e |
| Calendar agenda (assignments, deadlines, camps, follow-ups) | Tested | e2e |
| Eligibility page (status + official links) | Implemented | Renders in e2e |
| Reports table + spreadsheet export; Pipeline by class, stage and player | Tested | e2e (renders player rows); export download not covered |

## Gmail and easier profile edits (2026-11-30)

| Feature | Status | Evidence |
|---|---|---|
| "Open in Gmail" for players' emails, the coach email page and Send to Colleges: Gmail app on iPhone (falls back to gmail.com), Gmail app on Android (falls back to gmail.com), gmail.com on computers | Tested | unit (all link formats) + e2e (computer opens a filled-in gmail.com draft); phone apps not testable here |
| "Use another email app" and copy-and-paste still available | Tested | e2e |
| Change sign-in email in Settings (password required; taken emails refused); used in recruiting emails | Tested | unit (live server) + e2e (live: new email logs in, old doesn't) |
| Cell number on the profile, tidied to (469) 555-0123, added to the email signature | Tested | unit + e2e |
| Jersey number back in plain sight; Me has Edit profile, Season stats, Email & password | Tested | e2e |

## Coaches send to colleges; Raiders logo; home screen walkthrough (2026-11-30)

| Feature | Status | Evidence |
|---|---|---|
| Send to Colleges: recommend one player to many colleges (position coach picked per school), written from the coach with strength chips | Tested | unit + e2e |
| Send to Colleges: prospect list to many colleges (recruiting coordinator picked per school) | Tested | unit + e2e |
| Excel prospect sheet (.xlsx, no extra library): size, measurables (verified marked), stats, awards, film links; GPA only when chosen | Tested | unit + e2e (real .xlsx downloaded; opened with openpyxl during development) |
| One BCC email to every coach, or one email per coach with their name; copy buttons; "I sent it" logs it | Tested | e2e |
| Players are told which colleges got their info; history is coach-only | Tested | unit (live server) + e2e |
| "Recommend to colleges" button on each player's page | Tested | e2e |
| Raiders logo as the home screen icon (iPhone, Android), favicon and in-app mark | Implemented | Build output + visual review |
| Web app manifest on the Vercel app (standalone, icons) | Implemented | Build output |
| "Add to Home Screen" walkthrough on a phone's first visit (iPhone, Android with Install button, in-app browsers), Skip remembered, reopen from Me/Settings | Tested | e2e (iPhone and Android) |

## No-typing reasons and social posts (2026-11-30)

| Feature | Status | Evidence |
|---|---|---|
| "Why this school?" is picked, not typed: ready-made reasons that fit any school (position, level, major, Texas), one or two per email | Tested | unit + e2e (no text box, default pick, max two, picked text in the email) |
| School names from the lookup stop at the end of a sentence ("University of Houston. The" → "University of Houston"), including names already saved | Tested | unit |
| Checklist: "Post your highlights on social media" (required 10th–12th, optional 9th) with the caption right in the dropdown | Tested | e2e (caption filled in and copied) |
| Social page: highlight post, recruiting bio (GPA only if chosen), season stats, camp, offer and commitment posts; copy or open X with it filled in | Tested | unit + e2e |

## Guided recruiting: required vs optional, steps, and reminders (2026-11-30)

| Feature | Status | Evidence |
|---|---|---|
| Profile % counts only required items (name, class, position, height, weight, GPA, levels, film from 10th grade); optional items listed separately | Tested | unit (100% with optionals empty; freshman film rule) + e2e |
| Plan % counts only required milestones; optional ones under "Extra credit" | Tested | unit + e2e (unchecking an optional item keeps 100%) |
| Plan rows open like a dropdown with 2–3 steps, a Go button and Mark done | Tested | e2e |
| Milestones check themselves off from the player's data (film, schools, first email, divisions…) | Tested | unit |
| Profile editors: required fields first, optional ones folded under "More details"; dropdowns for height, varsity seasons, major; goal chips | Tested | e2e (fold, height dropdown) |
| "Get recruited" steps (build the list, email every coach, weekly emails) after the checklist and on Plan/Home | Tested | unit + e2e (finishing shows it; step opens the right screen) |
| Next Up always pushes the next move: add schools → email un-contacted schools → send an update when it's been a while | Tested | unit + e2e (new player sees "Add your first schools") |
| Weekly goals on Home (emails this week, schools on the list) | Tested | e2e |
| Reach-out reminder in the bell when a player goes quiet (grade-based: 30/21/10/7 days), at most once a week | Tested | unit (timing, dedupe, destination) |
| Coach: pick players with no outreach in 14+ days; "Last reached out" in Reports and on each player | Tested | e2e |
| Phone push notifications | Planned | Needs push setup; reminders are in-app for now |

## Phase 6 (early) — Email Center, sandbox mode

| Feature | Status | Evidence |
|---|---|---|
| 12 recruiting email templates (intro, follow-up, film, stats, camp intro, post-camp thanks, visit request, academic, athletic, continued interest, thank-you, commitment) | Tested | unit: all 12 present, only known variables |
| Dynamic variables from the athlete profile and tracker (name, class, position, height/weight, stats, verified measurements, film, school, coach…) | Tested | unit + e2e |
| Lines with missing details drop out; required/recommended detail warnings | Tested | unit |
| Academic details (GPA, tests, major) included only when the athlete opts in per batch | Tested | unit |
| Only verified measurements included | Tested | unit |
| Multi-school batch → one individually personalized email per coach (never one group message) | Tested | e2e (two schools, two distinct emails) |
| Individual previews, inline editing, reset to template | Implemented | e2e covers preview; edit/reset not covered |
| Athlete review required per email before preparing | Tested | e2e |
| Duplicate prevention (same template in outbox or sent within 14 days; "no longer pursuing") and fit warnings | Tested | unit + e2e (blocked school) + db (unique in-flight index) |
| Batch and daily sending limits (configurable) | Tested | unit (count) + db (daily limit trigger) |
| Optional coordinator approval (none / introductions / all) | Tested | e2e (approve + return with note) + db |
| Outbox: copy email, open in email app (single recipient), "I sent it" logging | Tested | e2e (logging); copy and mail app not covered |
| Logging updates the tracker (interaction, status, last contact) and schedules a follow-up reminder | Tested | e2e (overdue action clears; history shows the email) |
| Overdue follow-ups open a pre-filled follow-up draft from the dashboard | Tested | unit + e2e |
| Ready and returned emails appear in What You Need To Do Next | Tested | unit |
| Coordinator Email Management: approval queue, template editor with live preview and variable validation, sending rules, program email log | Tested | e2e (queue, template save, unknown-variable rejection); rules form not covered |
| Notifications for approvals, returns and submissions | Implemented | Visual review |
| Email database tables with RLS, workflow trigger and service-role-only sending switch | Tested | db: 24 email checks (60/60 total) |

## Later phases

| Feature | Phase | Status |
|---|---|---|
| District single sign-on (Google Workspace / Microsoft 365) | 2 | Planned — live mode uses its own accounts until the district decides |
| Interactive roadmap submissions and approvals | 2 | Planned (check-off works) |
| Tracker status editing | 3 | Planned |
| Scheduled automatic reminders | 4 | Planned |
| Email and push notifications | 4 | Blocked — needs a district-approved provider |
| Notification preferences and quiet hours | 4 | Planned |
| Recommendations in College Finder | 5 | Planned |
| Direct sending from RaiderRecruit | 6 | Blocked — needs a district-approved email integration with delegated sign-in |
| Shareable athlete recruiting pages | 7 | Blocked — needs district approval and privacy review |
| Scholarships, visits, offers tracking beyond the tracker | 9 | Planned |
| Parent / guardian portal | 9 | Planned |
| Accessibility and performance audits | 10 | Planned |
