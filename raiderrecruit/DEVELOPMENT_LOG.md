# RaiderRecruit development log

## 2026-11-28 — Phase 1: Application foundation

### Setup
- Created `raiderrecruit/` as a new, self-contained app alongside the existing projects in this repository. No existing project was modified apart from a row in the repository root README.
- Stack: Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript 5.9, Tailwind CSS 4.3, Lucide, Zod 4. Fonts are self-hosted with Fontsource.
- Pinned TypeScript to 5.9 rather than 7.x because Next.js's type checker relies on the classic compiler API.
- Read Next.js 16's bundled docs before coding. Relevant changes: async `params`, the `proxy.ts` rename, global `LayoutProps`/`PageProps` types, and the pre-paint theme script pattern. `next dev` also writes `AGENTS.md`, which points AI agents to those docs; it is kept.

### Built
- Design system: semantic color tokens (light and dark), checked for WCAG AA contrast; Barlow Condensed display type with Inter body text; components for buttons, panels, badges, forms, meters, a progress ring, sheets, toasts, a segmented control and stat tiles.
- Temporary wordmark (chevron mark plus condensed type). It is explicitly not a school logo; branding is configurable in `src/config/branding.ts`.
- Sign-in screen with a disabled school-account button and three demo accounts.
- Console gate (role check), app shell, collapsible sidebar, mobile bottom navigation with a "More" sheet, theme toggle, notification bell, user menu, and a persistent demo-mode strip.
- Student dashboard, multi-step onboarding, editable profile, tracker preview, notification center and settings.
- Coordinator dashboard, athletes list, individual athlete record (with measurement verification and audit logging), pipeline / assignments / announcements / notification-center previews, and settings (branding, audit log, connected services).
- Domain logic: grade and stage from graduation year (the school year rolls over Aug 1), season windows, profile completion, the next-actions engine, tracker summaries and duplicate detection, and program statistics.
- Fictional seed data: 24 athletes, about 70 sample contacts across 16 invented schools, assignments, deadlines, camps, announcements and notifications. All dates are relative to today. Every email address uses the reserved `.example` domain.
- Database schema: 22 tables, row-level security on every table, security-definer helper functions, column-level grants, a review-guard trigger and an append-only audit log.

### Tested
- `npm run typecheck`: clean.
- `npm test`: 23/23 unit tests passed.
- `npm run db:check`: 36/36 RLS policy checks passed. Covers athlete isolation, academic privacy, no self-verification, the duplicate-school rule, notification dedupe, cross-program isolation, coach and parent scopes, the append-only audit log, and denying signed-out requests.
- `npm run build`: succeeded, 31 routes.
- `npm run test:e2e`: 21/21 browser checks passed against the production server, including mobile (375px) overflow checks and no uncaught page errors.
- Visual review of screenshots: sign-in (desktop and mobile), both dashboards, profile, tracker, roadmap, onboarding, dark mode, and the mobile coordinator view.

### Issues found and fixed during testing
- Empty link and measurement fields showed blank instead of "Not added".
- The "Soon" priority badge clashed with the "Soon" (coming soon) navigation tag; it is now labeled "Priority".
- Usable previews (tracker, pipeline) are now tagged "Preview" in the sidebar instead of "Soon".
- A brand-new athlete was greeted as "Good morning, New"; the dashboard now shows "Welcome to RaiderRecruit" until a name is entered.
- The mobile demo strip wrapped, and stat-tile and quick-tool labels truncated.
- A camp registration deadline appeared twice in the coordinator's upcoming list.
- Sidebar labels truncated next to their status tags (sidebar widened to 272px).
- SQL: a column-level `REVOKE` doesn't override a table-level grant, so `athletes` now re-grants UPDATE only on editable columns. Assignment review fields are guarded by a trigger, because column grants apply per role, not per user.

### Known limitations
- Demo data lives in browser storage. It isn't secure, isn't synced across devices, and anyone using the browser can edit it.
- Authorization in demo mode runs only in the browser. Server-side enforcement arrives with the database connection.
- The collapsible sidebar, visibility-choice saving, notification category filters, and tracker search, filters and sorting are implemented but not covered by automated tests.
- A strict Content-Security-Policy with nonces is deferred to Phase 10. The inline theme script would need a nonce.
- Charts use a single hue; a texture fallback for forced-colors and print modes is not implemented yet.

### Shareable preview
- Vercel deployment was blocked because the saved Vercel token is invalid. Added `npm run build:preview`, which builds a single-file version of the demo (Vite with shims for `next/link` and `next/navigation`, and hash routing), and published it as a claude.ai artifact.
- The demo store now falls back to in-memory storage when `localStorage` is blocked (sandboxed frames, some private-browsing modes).
- Tested in a browser: direct load, hash deep links surviving a reload, back navigation, the coordinator's athlete record deep link, and onboarding inside a sandboxed frame with storage blocked.

## 2026-11-28 — Email Center (Phase 6, sandbox mode)

### Built
- **Template engine** (`src/lib/email/templates.ts`): 12 templates written for high school athletes. They fill in `{{variables}}` from the profile and tracker. Lines that reference missing details are removed, missing required details are reported, academic details appear only on explicit opt-in, and only verified measurements are included. No AI service is involved.
- **Rules** (`src/lib/email/rules.ts`): duplicate prevention (same template in progress, or sent within 14 days), fit warnings (a second introduction, or a follow-up to a school never contacted), "no longer pursuing" blocks, batch and daily limits, approval policy, and single-recipient `mailto:` links.
- **Athlete Email Center**: three tabs.
  - Compose: template → schools from the tracker → details → one editable, personalized preview per coach, each requiring "I reviewed this email".
  - Outbox: changes requested, ready (copy, open in email app, "I sent it"), waiting for approval, and sent history.
  - Templates: library with a live preview of each.
- **Logging an email as sent** adds the interaction to the tracker, advances the status, updates the last-contact date, and schedules the follow-up reminder that drives What You Need To Do Next.
- **Coordinator Email Management**: approval queue (approve, or return with a note), template editor (live preview, variable chips, unknown-variable validation, reset to default), sending rules, and a program email log. Approvals, returns and template edits are written to the audit log.
- **Dashboard**: overdue follow-ups now open a pre-filled follow-up draft. Ready and returned emails appear as next actions. The coordinator dashboard shows an alert when emails are waiting for approval.
- **Database**: `db/migrations/0002_email_center.sql` adds `email_messages`, `program_email_settings` and `email_template_overrides`, with RLS. A workflow trigger enforces approval, review rights, transitions and the daily limit. A unique in-flight index prevents duplicates. Only the service role can enable sending.
- **Demo data** is now version 2, with Marcus's email history matching his tracker and two introductions waiting for approval. Version 1 browser data is migrated in place, not wiped.

### Tested
- `npm test`: 38/38 (15 new email tests).
- `npm run db:check`: 60/60 (24 new email checks).
- `npm run test:e2e`: 26/26 (5 new email workflow checks across both roles).
- Phone width (375px): all email screens have no horizontal overflow. Fixed segmented tabs wrapping and a cramped action bar.

### Still blocked
- Sending directly from RaiderRecruit, delivery status and response tracking need a district-approved email integration with delegated sign-in.

## 2026-11-28 — Installable web app on GitHub Pages

- Added `npm run build:app`, which builds the demo as an installable web app into `raiderrecruit/play/`: a single-file app plus `manifest.webmanifest`, home-screen icons and standalone display. The repository publishes GitHub Pages from `main`, so it's served at https://tresterling003.github.io/tresterlingiii/raiderrecruit/play/ once merged, the same way Character Creator and Voice Quest are hosted.
- Tested under the same sub-path: the manifest and all icons load, sign-in works, hash deep links survive a reload, and there are no page errors at phone width.

## 2026-11-29 — Log in and create account

- The welcome screen now leads with **Log in** and **Create account** (student-athlete or coordinator); demo accounts are still offered below.
- Accounts are saved on the device where they're created, because the app has no server yet. Passwords are stored only as salted PBKDF2-SHA-256 hashes (Web Crypto). Emails are unique per device, failed attempts are throttled, and athletes go straight to onboarding. Settings adds log out, change password, and delete account, which removes all of that account's data.
- Demo data is now version 3, with an in-place migration.
- Fixed: the installable-app folder was named `app/`, which Next.js reserves as its router directory, so the Next build found no routes. It is now `play/`, which changes the live address to `/raiderrecruit/play/`.
- Tests: unit 41/41, e2e 31/31.
- Next step: connect a district-approved sign-in service and database (for example Supabase) behind `src/lib/data/accounts.ts`, so accounts work on every device and coordinators see every athlete.

## 2026-11-29 — Simpler student app

Feedback: too much text and too many things to click for high school students. The student side was redesigned around one clear action per screen, with big bold type and few words, inspired by the simplicity of fitness apps like Nike Run Club but in RaiderRecruit's own navy and royal. Every feature was kept. The coordinator console is unchanged.

- **Five tabs:** Home · Plan · Schools · Email · Me. Planned modules moved out of the menu into a short "Coming soon" list on Me.
- **Welcome:** a big headline with Create account, Log in, and a small "Try the demo" link. The sign-up acknowledgement checkbox became one short line.
- **Home:** one Next Up card with one button, a three-item "Then" list, three big numbers (Schools, Replies, Offers), Profile and Plan rings, and the latest note from Coach.
- **Plan:** this year's checklist and the coordinator's assignments can now be ticked off, and the ticks are saved.
- **Schools:** big school cards with simple filters (Needs you, To contact, Waiting, Talking), List/Board views, and a "Write email" button on every school.
- **Email:** a step-by-step flow (what kind → who → details → review one at a time → done), with a simple outbox (Copy, Open email, I sent it).
- **Setup:** one question per screen (name, grad year, position, size, film, GPA, levels), mostly answered with taps. Each answer saves, and setup resumes where you left off.
- **Copy:** shorter action and warning text everywhere.
- **Fix:** resuming setup could skip a screen because the step list changed length. The list is now fixed.
- **Tests:** unit 41/41, e2e 32/32 (rewritten for the new screens, plus Plan and Me checks).

## 2026-11-29 — Add a school, season stats, emails coaches actually open

Feedback: the templates read like every other kid's email, there was no way to add a school, and no way to enter season stats.

- **Templates rewritten (all 12)** to get film watched. The subject line reads like a recruiting card: "2028 WR | 6'1 178 | 4.62 verified 40 | Sunnyvale, TX". Emails open with the best play's timestamp ("Start my film at 0:42"), then one real reason for *that* school in the athlete's words. Introductions can't be approved without that reason. They're short and end with a specific ask ("what I need to work on to earn a spot at…"). The best play is remembered for next time.
- **Season stats:** position-specific boxes (QB, RB, WR, TE, OL, DL, LB, CB, S, specialists) with a live preview line, saved to the profile and used by the stats templates. Next Up asks for them in season.
- **Add a school:** a **+** on Schools opens "Add a school". The athlete types a name. A new server route, `/api/schools/lookup`, finds the program on Wikipedia (infobox, Wikidata, or the page's links), follows it to the official athletics site, and reads the staff from the coaches page (Sidearm, PrestoSports and similar layouts: tables, person cards, JSON-LD). Missing emails are filled from the department staff directory. It falls back to athletics or university articles for D2, D3, NAIA and JUCO schools without a football article. It ranks the staff for the athlete's position and pre-selects the best first contact. Only the school name and position are sent. Every coach keeps its source page and checked date. Nothing is guessed. A typed-in fallback, duplicate prevention, switch-coach and remove are included.
- **Real vs sample:** contact records now carry `isSample`, so the "Sample" labels show only on the built-in fictional records.
- **Hosting:** created the Vercel project **raiderrecruit** (root `raiderrecruit/`, production branch `main`), separate from the repository's other Vercel projects. Production at https://raiderrecruit.vercel.app is public and previews require Vercel sign-in. The GitHub Pages copy calls the Vercel API (CORS allows that origin only, plus localhost).
- **Database:** `0003_school_lookup_and_stats.sql` adds coach phone, X handle, profile URL, conference and other staff. A source URL always needs a checked date, and coach emails are format-checked. It also adds `athlete_season_stats` with RLS (owner writes; coordinator, assigned coach and guardian read).

### Tested
- `npm test`: 72/72. New: stats, the email templates, and lookup parsers against fixture pages: Wikipedia infobox, Sidearm table, person cards, staff directory sections, Cloudflare-protected emails, position ranking, relevance and division mapping.
- `npm run db:check`: 68/68 (9 new).
- `npm run test:e2e`: 37/37. New: WR stats; add a school (lookup answered with a fictional school); duplicate refused; switch coach; add by hand with email validation; intro to a newly added school with a per-school reason; the lookup request contains only `q` and `position`.
- Live lookups on Vercel preview deployments (the build container can't reach these sites):
  - FBS: Texas Tech (WR → WRs coach), SMU (CB → Cornerbacks; shared recruiting inbox noted), Texas (S), Oklahoma (RB), Baylor (OT; interim head coach as the official site lists it), TCU (ILB → linebackers coach; flagged that Wikipedia still lists the previous head coach), Texas A&M (DT → defensive tackles coach), North Texas / "UNT" (TE)
  - FCS: Tarleton State (from the staff directory), Stephen F. Austin / "SFA"
  - D2: Angelo State (DE)
  - D3: Mary Hardin-Baylor (WR), Hardin-Simmons (QB)
  - NAIA: Texas Wesleyan (OLB)
  - JUCO: Blinn College (staff directory), Trinity Valley (PrestoSports cards)
- Problems these live checks found and fixed: position labels read as names; "Special Assistant to the Head Coach" tagged as head coach; "Secondary" preferred over "Cornerbacks"; a NAIA mention outranking the current D2 conference; a newspaper's /sports pages taken for the athletics site; "Trinity Valley" matching Duke (formerly Trinity College) and then a K-12 school. Results must now match the name typed, and only colleges count. "SFA" matching Northwestern State; abbreviations are now checked against initials. An equipment-staff email shown as a "shared recruiting inbox". Players on roster pages read as staff. PrestoSports coach cards not being read. Wikipedia occasionally refusing requests from shared cloud servers; lookups now identify themselves, retry, and fall back to Wikipedia's REST search.

### Known limits
- Some big programs (Texas Tech, Texas, Oklahoma) don't publish coach emails. The app says so and suggests the questionnaire, X, or the coordinator.
- Junior colleges often have no Wikipedia athletics link, so the athlete types the school in by hand.
- Sites that block automated reads, or render staff only with JavaScript, return no staff. The app says so and links the official site.

## 2026-11-30 — Every task opens where it's done; emails rewritten; clean copy and paste

Feedback: "Open" took you to a list instead of the task; Plan rows needed a way to go do the task; emails were too short; pasting an email into Gmail showed `%20` codes.

- **Straight to the task.** A new resolver (`src/lib/logic/destinations.ts`) sends every Next Up card, Then item, Plan row, deadline and notification to the screen where the work happens. "Update your season statistics" goes to the stats form. "Build a target list" opens Add a school. Film, academic and athletic tasks open that profile section ready to edit (`/athlete/profile?edit=recruiting`). Follow-ups open a pre-filled follow-up to that coach. A task that names a school opens that school. Saving season stats checks off the stats assignment.
- **Plan rows:** tap the dot to check a task off, or tap the row or the new arrow on the right to go do it. Coming-up deadlines are links too.
- **Emails rewritten (all 12):** two real paragraphs that sound like a sharp, coachable player wrote them, packed with what coaches look for:
  - who he is, size, season stats and verified numbers, all written as sentences;
  - film link plus the best-play timestamp;
  - one reason for *that* school, and that he'd love to earn a spot there;
  - that he competes and takes coaching, and what he's improving;
  - academics only if he opts in;
  - a closing ask that fits his grade and whether he has film.
  Subjects now lead with his name: "Marcus Reed | 2028 WR | 6'1 178 | 4.62 verified 40 | Sunnyvale HS (TX)". The signature has class, position, school, size, film, email and the HS recruiting coordinator's contact.
- **Template engine:** optional parts sit in `[[ … ]]` and are left out cleanly when a detail is missing. New sentence variables (`statsSentence`, `sizeSentence`, `measurablesSentence`, `academicSentence`, `askSentence`, …). A film link that's just a site's homepage (e.g. `https://hudl.com/`) is ignored in emails and rejected in the profile.
- **Copy and paste fixed:** the ready card has three numbered steps (To, Subject, Message), each with its own Copy button. The message copies as plain text, with no "Subject:" line. "Open it in your mail app" builds the link per RFC 6068: the address isn't percent-encoded (`@`, not `%40`) and line breaks are `%0D%0A`, so mail apps read it correctly.
- Emails prepared before this update keep their original wording.

### Tested
- `npm test`: 82/82. New: destinations for every roadmap milestone and seed task; stats as sentences; grade-fitted asks; every template rendered with and without optional details leaves no stray markup, spaces or pipes; homepage film links; mailto encoding.
- `npm run test:e2e`: 38/38. New:
  - the Plan dot checks off without leaving the page;
  - the arrow opens the stats form and the film editor;
  - saving stats checks off the stats assignment;
  - the copied message is plain text starting with the greeting;
  - the mail link keeps `@` and uses CRLF;
  - intros name the school and have two paragraphs.
- Phone-width screenshots of the Plan list and the send card.

## 2026-11-30 — Live mode, coach tools, and every "Soon" module built

### Built
- **Live mode.** When a database is connected the app runs on real accounts and a shared Postgres database (Neon in production, PGlite locally). Each record is a JSON row keyed by program, kind and id, tagged with its player and user. The same action code runs in the browser (instant) and on the server (authoritative); ids are recorded in the browser and replayed on the server; the actor is always the session user.
- **Joining.** One-time setup with `RR_SETUP_CODE`; team code and team link for players, coach code for staff, personal one-time invite links from "Add player". Codes can be regenerated.
- **Security.** PBKDF2-SHA-256 password hashes, random HttpOnly session cookies (hashed in the database), same-origin checks, throttling, scoped reads (players get only their own slice), the `can()` policy on the server and a write guard that rejects changes outside the actor's own records.
- **Roster.** Add/remove players (removal deletes their login and every record), remove coaches (owner only), full player record with Profile, Schools, Emails and Film & camps tabs, roster export.
- **Coach tools:** Assignments, Announcements, Notification Center, College Database, Highlight Reviews, Camps, Resources, Reports and Pipeline — all live; no more previews in the coach menu.
- **Player modules:** Camps (RSVP), Highlight Lab (film review requests and feedback), College Finder (coach's list, one-tap add), Calendar, Eligibility and Resources, under Me → More.
- **Built to last:** program version counter so background refreshes skip unchanged data, automatic pruning of old notifications/activity/logs/sessions, capped lists, keepalive saves and a leave warning while saving.

### Issues found and fixed during testing
- The production build failed because a server route pulled in React's `useSyncExternalStore` through the store module. Split the React bindings into `src/lib/demo/use-store.ts`.
- In live mode, finishing onboarding was rejected by the write guard: the action also sends the player a "Profile setup complete" note, and players weren't allowed to create notifications addressed to themselves. Allowed that (only for the player's own inbox) and added a unit test that runs every everyday player action through the server.
- A player who closed the tab right after the last step could lose that save. Saves now use `keepalive`, and the app warns before leaving while a save is in flight.
- Announcements targeted at a class showed on every player's Home. Announcements now store their audience.
- Camps a player had already decided on still showed in Next Up. Only undecided camps for the player's class show now.

### Tested
- `npm test`: 96/96 unit tests (14 live-mode tests against PGlite: setup, joining, scoping, guard, assignments, invites, camps, film reviews, library, versioning and pruning, removal).
- `npm run test:e2e`: 41/41 browser checks (demo).
- `npm run test:e2e:live`: 11/11 browser checks on an empty database: setup code, empty start, session survives reload, team link join and onboarding saved on the server, invite link claimed once, data isolation and a forged request refused, assignment and camp reach the player, RSVP reaches the coach, removed player can't log in.
- `npm run build` and `npm run build:app`: succeeded.
- Visual review: coach Camps and Reports (desktop), player Camps (phone).

## 2026-11-30 — The app walks players through recruiting

Feedback from the first real use: players finished their checklist and didn't know what to do next, optional items were dragging the percentages down, and the boxes were too much typing.

### Built
- **Only required items count.** Profile: name, class, position, height, weight, GPA, the levels they'd play at, and film (from sophomore year). Plan: each year has required milestones and optional "Extra credit" ones. Optional items are labeled and never lower a percentage.
- **Plan rows open like a dropdown** with two or three plain steps, a button to the screen where it's done, and Mark done. Milestones the app can see are done (film added, schools on the list, first email sent, levels picked, camp registered, coach replied) check themselves off.
- **Easier profile editing.** Required fields first; everything optional folded under "More details". Height, varsity seasons and intended major are dropdowns; goals are tap-to-pick chips. On phones, the profile shows what's still needed with one-tap buttons.
- **Get recruited, every week.** Outreach targets by class (schools on the list: 5 / 10 / 20 / 20; emails a week: 1 / 2 / 3 / 3). When the checklist is done, Plan leads with "Checklist done. Now get recruited." Next Up always has the next move: add schools (to Coach's College Finder list when there is one), email the schools that haven't heard from them, or send an update when it's been a while. Home shows this week's emails and schools against the goal.
- **Reminders.** When a player hasn't reached out in a while (30 / 21 / 10 / 7 days by class, or never after their first week), the app puts a reminder in their bell that opens the right screen. At most one a week.
- **Coach side.** One tap picks every player with no outreach in 14+ days in the Notification Center; Reports and each player's page show when they last reached out.

### Tested
- `npm test`: 108/108 (12 new: required-only completion, freshman film rule, optional milestones, auto-checks, outreach counts, next-step order, reminder timing and once-a-week limit).
- `npm run test:e2e`: 44/44 (new: plan dropdown rows and 100% with optional items open, finishing prompts schools and emails, profile folds and height dropdown, new player pointed at schools, coach quiet-player pick and Reports column).
- `npm run test:e2e:live`: 11/11.
- Visual review on a phone in dark mode: Plan (open row, finished checklist), Home for a new player, profile editor.

## 2026-11-30 — Pick, don't type; post your highlights

### Built
- **"Why this school?" without typing.** The email wizard shows ready-made reasons that are true for any program, filled in with the school, its level, the athlete's position and major ("How they coach safeties", "My game fits D1 FCS", "Tough, disciplined culture", "Competing for championships", "Earning a role early", "Studying Kinesiology", "I've watched them play", and "Close to home" for Texas schools). One is picked to start; athletes tap up to two. Nothing claims a fact about the school the athlete would have to know.
- **School names fixed.** The lookup could run past the end of a sentence ("University of Houston. The"). Names now stop at the sentence end (keeping "St. Louis"), and names already saved are tidied when they load.
- **Post your highlights.** New checklist item for sophomores, juniors and seniors (optional for freshmen). Opening it shows a ready-made caption with the athlete's name, class, position, size, school, stats and film link, with Copy and "Post on X".
- **Social page** (Me → More): highlight post, recruiting bio (GPA only if they choose), season stats post, and camp, offer and commitment posts once those are real. Tips on what coaches look for. RaiderRecruit never posts for them.

### Tested
- `npm test`: 114/114 (6 new). `npm run test:e2e`: 45/45 (email reasons rewritten for chips; new social caption test). `npm run test:e2e:live`: 11/11.

## 2026-11-30 — Coaches send to colleges; Raiders logo; home screen walkthrough

### Built
- **Send to Colleges** (coach menu, and "Recommend to colleges" on each player). Two kinds:
  - *Recommend a player*: written from the coach ("I want to put … on your radar"), with size, verified numbers, stats, strengths picked from chips (coachable, leader, hard worker…), an optional line, film link, and GPA only if the coach chooses. Goes to each school's position coach for that player.
  - *Prospect list*: several players with a short list in the email and an **Excel prospect sheet** to attach. Goes to each school's recruiting coordinator.
  - Colleges come from the College Database plus the schools already on the players' own lists. The coach can switch which staff member gets it.
  - Send as one BCC email to every coach, or one email per coach with their name. "I sent it" logs it and tells each player which colleges got their info.
- **Excel sheet without a library**: a small .xlsx writer (`src/lib/xlsx.ts`) with a title row, a frozen bold header, column widths and clickable film links. Checked by opening the output with openpyxl.
- Coach ranking moved to `src/lib/schools/rank.ts` (no HTML parser) so it runs in the browser.
- **Raiders logo** (supplied by the program) is the app icon: iPhone home screen (`apple-icon.png`), Android/manifest icons (regular and maskable), favicon, and the mark next to "RaiderRecruit". The Vercel app now has a web app manifest. The GitHub Pages copy uses the same icons.
- **Add to Home Screen walkthrough**: on a phone's first visit in a browser, step-by-step instructions for iPhone (Share → Add to Home Screen → Add), Android (Install button when the browser offers it, otherwise ⋮ → Add to Home screen), and in-app browsers like Instagram (open in Safari first). Skip is remembered; Me and Settings can show it again. Never shown once the app is on the home screen.

### Tested
- `npm test`: 121/121 (new: coach picking, recommendation and prospect emails, BCC link, prospect sheet; live: logging is coach-only and notifies the player).
- `npm run test:e2e`: 49/49 (new: recommend flow, prospect list with a real .xlsx download, player notified, home screen walkthrough on iPhone and Android). `npm run test:e2e:live`: 11/11.
- Visual review: walkthrough on iPhone (dark), header logo, Send to Colleges on desktop.

## 2026-11-30 — Send from Gmail; edit email, number and cell

### Built
- **Open in Gmail** is now the main send button for players (and on the coach email page and Send to Colleges). iPhone opens the Gmail app with the draft filled in (`googlegmail:///co?…`), falling back to gmail.com if Gmail isn't installed; Android opens the Gmail app through a Chrome intent with gmail.com as the fallback; computers open a gmail.com draft. "Use another email app" (mailto) and copy-and-paste stay available. RaiderRecruit still never sends anything itself.
- **Change email** in Settings → Account (live): needs the password, refuses an email someone else uses, updates the login and the email at the bottom of recruiting emails.
- **Cell number** on the profile (optional), tidied to (469) 555-0123 and added to the email signature next to the email.
- Jersey number is visible again in Basic information. Me lists Edit profile, Season stats, and Email & password.

### Tested
- `npm test`: 129/129 (new: Gmail links for iPhone, Android, computer and BCC; device detection; cell number formats and signature; changing email on the live server).
- `npm run test:e2e`: 49/49 (send card opens a filled-in gmail.com draft on a computer, with gmail.com stubbed in the test; jersey and cell saved). `npm run test:e2e:live`: 12/12 (change email, then log in with it).
- Phone Gmail apps can't be opened in this test environment; the link formats are unit-tested.

