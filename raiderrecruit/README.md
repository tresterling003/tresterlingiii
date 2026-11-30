# RaiderRecruit

**Get Prepared. Get Evaluated. Get Recruited.**

RaiderRecruit is a free recruiting management platform for Sunnyvale High School football (Sunnyvale, Texas). It guides every athlete through the college recruiting process from freshman year through signing day, and gives the recruiting coordinator one place to oversee the whole program.

> **Current status: ready for real use as soon as a database is connected.**
> The live app runs on real accounts and a shared database: coaches set up the program once, players join with a team code or a personal invite link, and everyone signs in from any device. It starts **empty**. The fictional demo (Marcus Reed and friends, all marked **Sample**) lives on the GitHub Pages copy and runs on any deployment that has no database. RaiderRecruit never sends email itself; athletes send from their own school email. **Get the district's OK before entering real student information**, and share the team code only with your roster.

Free for every athlete and family — no subscriptions, ads, premium tiers or paid AI services.

**Live app:** https://raiderrecruit.vercel.app (Vercel, deployed from `main`; includes the school lookup).
**Also on GitHub Pages:** https://tresterling003.github.io/tresterlingiii/raiderrecruit/play/ (static copy; its school lookups call the Vercel deployment).
On a phone, the app walks people through adding it to the home screen the first time they open the link (Raiders logo icon).

---

## Quick start

Requirements: **Node.js 20.9+** (22 LTS recommended) and npm. No accounts or paid services needed.

```bash
cd raiderrecruit
npm install
npm run dev            # http://localhost:3000
```

Production build:

```bash
npm run build
npm start              # http://localhost:3000
```

### Going live (one time)

1. **Connect a free database.** In Vercel: project **raiderrecruit** → **Storage** → **Create Database** → **Neon** (free plan) → connect it to the project. This adds `DATABASE_URL`. Then **Deployments** → latest → **Redeploy**.
2. **Set the setup code.** Environment variable `RR_SETUP_CODE` (8+ characters, kept private). It's needed once, to create the program.
3. **Set up the program.** Open the app → **Set up your team** → enter the setup code, the program name and your coach login. You're the program owner.
4. **Invite people.** Settings → *Team & coaches* (or Athletes → **Team code**):
   - **Team code / team link** (`TEAM-XXXX-XXXX`): players join and create their own login.
   - **Coach code** (`COACH-XXXX-XXXX`): assistant coaches join with full roster access. Share it only with staff.
   - **Add player** (Athletes): adds a player to the roster and gives a personal one-time invite link.
   - Make a new code anytime; the old one stops working.

### Accounts

Accounts are stored on the server. Passwords are hashed (PBKDF2-SHA-256, 210,000 iterations, per-user salt); the browser gets a random HttpOnly session cookie that lasts 30 days. Wrong passwords and codes are throttled. Settings has log out (everywhere), change password and delete account. Forgotten password: a coach removes and re-adds the player.

Every write is checked on the server: the same permission rules run there, and a write guard rejects anything outside the signed-in user's own records (a player can't touch another player's data, verify their own 40 time, approve their own emails, review their own film, or post to the team). Players only ever download their own data.

### Demo accounts

When no database is connected (and always on the GitHub Pages copy), the app runs as a demo with fictional data saved in the browser. Choose an account under **Try the demo**:

| Account | What you'll see |
|---|---|
| **Student-Athlete** — Marcus Reed, junior WR *(fictional)* | Full dashboard, active recruiting tracker, assignments, notifications |
| **New Student-Athlete** — blank account | The multi-step onboarding flow from the beginning |
| **Recruiting Coordinator** | Coordinator console: program dashboard, athletes, athlete records |

**Settings → Reset demo data** restores the original dataset.

---

## The student app

Students get five tabs — **Home · Plan · Schools · Email · Me** — with one clear action per screen: a Next Up card on Home, a tap-to-check plan, school cards, a step-by-step email flow, and one-question-per-screen setup. The coordinator console keeps the full detail.

- **Add a school:** tap **+** on Schools and type a name ("Texas Tech", "Tarleton State", "Trinity Valley"). RaiderRecruit finds the program on Wikipedia, follows it to the school's **official athletics site**, reads the **current coaching staff**, and picks the athlete's **position coach** (a CB gets the cornerbacks coach, not just "secondary"). If there's no position coach listed, it picks the recruiting coordinator. Emails and phones appear only when the official site lists them. Nothing is guessed. Every coach shows where it came from and when it was checked. Other staff are saved so the athlete can switch coaches. If the lookup can't read a site, the athlete can type the school in by hand.
- **Season stats:** Me → Season stats. The boxes match the athlete's position (receptions/yards/TDs for a WR, tackles/sacks for a DL, and so on). The stats line feeds the email templates.
- **Walks them through it:** only required items count toward the Profile and Plan percentages (optional ones are labeled "Extra credit"). Plan rows open with simple steps and check themselves off when the app sees it's done. Once the checklist is done, the app keeps going: build a list of schools, email every coach on it, send a few emails a week. Next Up always shows the next move, and a reminder lands in the bell if a player goes quiet.
- **Every task opens where it's done:** Next Up, Plan rows (tap the dot to check off, the arrow to go), deadlines and notifications go straight to the stats form, Add a school, the right profile section, or a pre-filled email.
- **Sending:** copy the coach's email, the subject and the message one at a time into your school email, or open it in your mail app. Then tap "I sent it".
- **Emails coaches want to open:** the subject reads like a recruiting card ("2028 WR | 6'1 178 | 4.62 verified 40 | Sunnyvale, TX"). The first line points to the athlete's best play ("Start my film at 0:42"). Every introduction has to include one real reason for *that* school, in the athlete's own words.

## Coach tools

Everything a coordinator posts reaches the right players right away (in their Plan, bell and Home):

- **Athletes:** add and remove players, team/coach codes and invite links, every player's full record (profile, schools, emails, film and camps), spreadsheet export.
- **Assignments:** create, edit, target by class, due dates, "opens" destination; live completion rates. Players check them off.
- **Announcements:** post to everyone or a class; the newest shows on players' Home.
- **Notification Center:** send a reminder to the team, a class or picked players; sent history; your own inbox.
- **College Database:** search a school, add it with its current staff read from the official site; refresh staff anytime. Players browse it in **College Finder** and add a school in one tap (with their position coach picked for them).
- **Highlight Reviews:** players send film; you answer what's working, what to fix next, and whether it's ready to send.
- **Camps:** post camps with the official registration link; players mark Interested / Registered / Not going; you see who's going. Costs are paid to the camp, never through the app.
- **Resources:** links for players and families (starts with the NCAA Eligibility Center, NAIA, NJCAA and FAFSA).
- **Send to Colleges:** recommend a player to many colleges at once, or send the prospect list with an Excel prospect sheet. One BCC email or one per coach, from your own email. Players are told where their info went.
- **Reports and Pipeline:** every player in one sortable table, program totals, relationships by class and stage, export.

Players also get **Camps**, **Highlight Lab**, **Calendar** (assignments, deadlines, camps and follow-ups by date), **Eligibility**, **Resources** and **College Finder** under **Me → More**.

## Built in Phase 1

- Login screen with clearly labeled demonstration access
- Separate **athlete** and **coordinator** consoles (navy vs charcoal chrome, same brand) with collapsible desktop sidebar and mobile bottom navigation
- **Student dashboard** led by *What You Need To Do Next*, computed live from the athlete's profile, tracker follow-ups, assignments, deadlines and camps
- **Multi-step onboarding** (basic, athletic, academic, recruiting, review) with validation, skip-for-now, per-step saving and draft recovery
- **Editable athlete profile** with per-section editing, validation, completion tracking, private academic section and opt-in visibility choices for a future public page
- **Recruiting tracker preview**: list, table and pipeline views, search, filters, sorting and a detail drawer with communication history (read-only)
- **Email Center (sandbox)**: 12 recruiting templates personalized from the profile and tracker, multi-school batches with one email per coach, per-email review, duplicate and limit checks, optional coordinator approval, and an outbox to copy, open in your mail app, or log as sent (updates the tracker and schedules the follow-up). Coordinators get an approval queue, a template editor and sending rules. RaiderRecruit itself never sends email.
- **Notification bell + notification center** with unread counts, mark read/unread, filters (demonstration notifications, in-app only)
- **Coordinator dashboard**: program KPIs, needs-attention lists, deadlines, charts by class and position, assignment completion, activity feed
- **Athletes list** with filters, search, sort and URL-linkable views; **individual athlete record** (overview, profile, tracker) with measurement verification and audit logging
- **Light, dark and system themes**; responsive layouts from 360px phones to desktop
- **Module previews** for every planned module with development phase and status
- **Proposed PostgreSQL schema** with row-level security, validated by an automated policy test

See [FEATURE_CHECKLIST.md](FEATURE_CHECKLIST.md) for the status of every feature.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server (Turbopack) |
| `npm run build` / `npm start` | Production build / server |
| `npm run typecheck` | Generates route types and runs TypeScript |
| `npm test` | Unit tests (Vitest): stages, validation, completion, next actions, permissions, tracker rules, email templates and rules, demo-data integrity |
| `npm run db:check` | Applies `db/migrations` to an in-process PostgreSQL (PGlite) and runs 60 row-level-security checks |
| `npm run build:app` | Builds the installable demo web app into `play/` (single-file app + manifest + home-screen icons). `play/` is committed so GitHub Pages serves it (it must not be named `app/`, which Next.js reserves) from `main`, like the repo's other apps. Rebuild and commit after changes. |
| `npm run build:preview` | Builds a single self-contained HTML file of the demo (`preview/dist/index.html`) for sharing as a static page; uses hash routing (`#athlete-profile`) and the same components |
| `npm run test:e2e` | Browser tests of the demo (Playwright). Start the app on port 3100 first: `npm run build && npx next start -p 3100`. Requires Playwright: `npm i -D playwright && npx playwright install chromium` (pre-installed in Claude Code cloud sessions). Set `BASE_URL` to test another address. |
| `npm run test:e2e:live` | Browser tests of the real app on an empty local database: `RR_DB_DRIVER=pglite RR_PGLITE_DIR=$(mktemp -d) RR_SETUP_CODE=SETUP-E2E-2026 RR_INSECURE_COOKIES=1 npx next start -p 3200`, then run this. Covers setup, team code, invite link, onboarding saved on the server, data isolation, forged requests, posting, RSVPs and removing a player. |

---

## Architecture

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16** (App Router) + **React 19** + **TypeScript 5.9** | Full-stack in one project; server components and server actions for the connected phases; free hosting tiers |
| Styling | **Tailwind CSS 4** with semantic design tokens | Light/dark and school branding change in one file |
| Icons | **Lucide** | Open source, consistent |
| Validation | **Zod 4** | Same schemas will validate server requests |
| Fonts | Inter + Barlow Condensed via **Fontsource** | Self-hosted: no third-party font requests from student devices |
| Database | **PostgreSQL**: Neon (free, through the Vercel Marketplace) in production, **PGlite** (in-process Postgres) for local runs and tests | Free, no server to manage, sleeps when idle |
| Tests | Vitest, PGlite, Playwright | All free and local |

TypeScript is pinned to 5.9 (not 7.x) because Next.js's build-time type checker relies on the classic TypeScript compiler API.

```
src/
  app/                 routes: / (sign-in), /onboarding, /athlete/*, /coordinator/*
  components/
    shell/             console gate (role check), app shell, sidebar, notifications, settings
    dashboard/         athlete dashboard, next-action list
    onboarding/        multi-step onboarding
    profile/           profile view and shared form fields
    tracker/           recruiting tracker (list / table / pipeline / detail)
    admin/             coordinator dashboard, athletes list, athlete record
    charts/            accessible bar charts with table view
    modules/           module previews
    ui/                design-system primitives
  config/              branding, navigation, module status, roadmap milestones
  lib/
    auth/permissions.ts   authorization policy (mirrors database RLS)
    data/                 actions (all writes) and hooks
    demo/                 fictional seed data and local demo store
    logic/                stage, completion, next actions, tracker, program stats
    validation.ts         Zod schemas for every profile section
db/
  migrations/          PostgreSQL schema with row-level security
  scripts/             schema + policy validation (PGlite)
docs/DATABASE.md       tables, permission matrix, privacy boundaries
tests/                 unit (Vitest) and e2e (Playwright)
```

### Demo mode vs. live mode

| | Demo (no database, or GitHub Pages) | Live (database connected) |
|---|---|---|
| Sign-in | Demo accounts and on-device accounts | Server accounts: setup code once, then team code, coach code or invite link |
| Data | Browser `localStorage`, fictional | PostgreSQL. Each record is a JSON row tagged with its program, player and user |
| Authorization | `can()` policy in the browser (usability only) | Same `can()` policy on the server, plus a write guard and per-user scoped reads |
| Notifications | In-app, demonstration | In-app for real users. Email and push need a district-approved service |

All writes go through the actions in `src/lib/data/actions.ts` and `program-actions.ts`. In live mode each action runs twice: instantly in the browser (so the app feels fast) and again on the server against the database, which is the copy that counts. Ids made in the browser are replayed on the server so both agree; the actor is always the signed-in user, never what the browser claims. If the server refuses, the browser rolls back and shows why.

**Built to last.** Players download only their own slice. Background refreshes send a version number and download nothing if nothing changed. Old notifications (180 days), activity (2 years), logs (3 years), expired sessions and old throttle records are cleaned up automatically. Many programs can share one database; each is isolated by `program_id`. There's no limit on players or coaches beyond the database plan.

### Branding

The RaiderRecruit wordmark is a **temporary placeholder, not an official school logo**. To apply approved branding, set `logoSrc` in `src/config/branding.ts` and adjust the semantic color tokens at the top of `src/app/globals.css`.

---

## Environment variables

| Variable | Where | What |
|---|---|---|
| `DATABASE_URL` (or `POSTGRES_URL`) | Vercel, server only | Postgres connection string. Added by the Neon integration. Without it the app runs as the demo. |
| `RR_SETUP_CODE` | Vercel, server only | One-time code to create the program (8+ characters). Unused once the program exists. |
| `NEXT_PUBLIC_LOOKUP_BASE` | optional | Where the school lookup API lives (empty = same site). The GitHub Pages build sets it to `https://raiderrecruit.vercel.app`. |
| `RR_DB_DRIVER=pglite`, `RR_PGLITE_DIR` | local only | Use an in-process Postgres instead of Neon (tests, local trials). |
| `RR_INSECURE_COOKIES=1` | local only | Allows the session cookie over plain `http://localhost`. Never set in production. |

Never commit `.env` files. Only `NEXT_PUBLIC_` variables reach the browser; the database URL and setup code stay on the server.

## Deployment

Deployed on Vercel as the **raiderrecruit** project (framework Next.js, root directory `raiderrecruit`, production branch `main`): https://raiderrecruit.vercel.app. Server routes: `/api/live/*` (status, setup, signup, login, logout, state, action, account, codes) and `GET /api/schools/lookup?q=&position=`, which reads public pages (Wikipedia, Wikidata and the school's official athletics site), receives only the school name and position, never athlete data, and is cached for 6 hours. The tables are created automatically on first use (`src/lib/live/db.ts`).

### Free-tier notes

- **Neon free plan**: about 0.5 GB of storage per project, with compute that sleeps when nobody is using the app. A player's whole record (profile, schools, emails) is usually well under 100 KB, so a team uses a few MB a year.
- **Vercel Hobby**: free for personal, non-commercial projects, with usage limits. Check district policy for hosting student-facing tools.
- **Email**: athletes send from their own school email; RaiderRecruit never sends email itself.

These limits change. Confirm them with each provider before relying on them.

## Documentation

- [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md): phases 1–10
- [FEATURE_CHECKLIST.md](FEATURE_CHECKLIST.md): status of every feature
- [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md): what was built and tested, and when
- [docs/DATABASE.md](docs/DATABASE.md): schema, permissions, privacy boundaries
