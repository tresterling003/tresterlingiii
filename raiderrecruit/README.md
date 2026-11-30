# RaiderRecruit

**Get Prepared. Get Evaluated. Get Recruited.**

RaiderRecruit is a free recruiting management platform for Sunnyvale High School football (Sunnyvale, Texas). It guides every athlete through the college recruiting process from freshman year through signing day, and gives the recruiting coordinator one place to oversee the whole program.

> **Current status: Phase 1 complete, plus the Phase 6 Email Center in sandbox mode, all in demonstration mode.**
> The built-in demo athletes, schools, coaches and camps are fictional and marked **Sample**. Schools you add yourself are real: their coaches come from each school's official athletics site, with the source and date shown. Data is saved only in your browser. No emails or notifications are sent, and no real student data should be entered until the district approves.

Free for every athlete and family — no subscriptions, ads, premium tiers or paid AI services.

**Live app:** https://raiderrecruit.vercel.app (Vercel, deployed from `main`; includes the school lookup).
**Also on GitHub Pages:** https://tresterling003.github.io/tresterlingiii/raiderrecruit/play/ (static copy; its school lookups call the Vercel deployment).
On a phone, open either one and choose **Add to Home Screen** to install it like an app.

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

### Accounts

The first screen offers **Log in** and **Create account** (student-athlete or coordinator). Until secure school sign-in and a database are connected, accounts are saved **on the device where they're created**. Passwords are stored only as salted hashes. Settings has log out, change password and delete account.

### Demo accounts

Open the app and choose an account under **Demonstration access** on the sign-in screen:

| Account | What you'll see |
|---|---|
| **Student-Athlete** — Marcus Reed, junior WR *(fictional)* | Full dashboard, active recruiting tracker, assignments, notifications |
| **New Student-Athlete** — blank account | The multi-step onboarding flow from the beginning |
| **Recruiting Coordinator** | Coordinator console: program dashboard, athletes, athlete records |

Switch accounts from the user menu (top right) → **Switch demo account**. **Settings → Reset demo data** restores the original dataset.

"Sign in with school account" is shown but disabled until district-approved authentication is connected.

---

## The student app

Students get five tabs — **Home · Plan · Schools · Email · Me** — with one clear action per screen: a Next Up card on Home, a tap-to-check plan, school cards, a step-by-step email flow, and one-question-per-screen setup. The coordinator console keeps the full detail.

- **Add a school:** tap **+** on Schools and type a name ("Texas Tech", "Tarleton State", "Trinity Valley"). RaiderRecruit finds the program on Wikipedia, follows it to the school's **official athletics site**, reads the **current coaching staff**, and picks the athlete's **position coach** (a CB gets the cornerbacks coach, not just "secondary"). If there's no position coach listed, it picks the recruiting coordinator. Emails and phones appear only when the official site lists them. Nothing is guessed. Every coach shows where it came from and when it was checked. Other staff are saved so the athlete can switch coaches. If the lookup can't read a site, the athlete can type the school in by hand.
- **Season stats:** Me → Season stats. The boxes match the athlete's position (receptions/yards/TDs for a WR, tackles/sacks for a DL, and so on). The stats line feeds the email templates.
- **Every task opens where it's done:** Next Up, Plan rows (tap the dot to check off, the arrow to go), deadlines and notifications go straight to the stats form, Add a school, the right profile section, or a pre-filled email.
- **Sending:** copy the coach's email, the subject and the message one at a time into your school email, or open it in your mail app. Then tap "I sent it".
- **Emails coaches want to open:** the subject reads like a recruiting card ("2028 WR | 6'1 178 | 4.62 verified 40 | Sunnyvale, TX"). The first line points to the athlete's best play ("Start my film at 0:42"). Every introduction has to include one real reason for *that* school, in the athlete's own words.

## What works in Phase 1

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
| `npm run test:e2e` | Browser tests (Playwright). Start the app on port 3100 first: `npm run build && npx next start -p 3100`. Requires Playwright: `npm i -D playwright && npx playwright install chromium` (pre-installed in Claude Code cloud sessions). Set `BASE_URL` to test another address. |

---

## Architecture

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16** (App Router) + **React 19** + **TypeScript 5.9** | Full-stack in one project; server components and server actions for the connected phases; free hosting tiers |
| Styling | **Tailwind CSS 4** with semantic design tokens | Light/dark and school branding change in one file |
| Icons | **Lucide** | Open source, consistent |
| Validation | **Zod 4** | Same schemas will validate server requests |
| Fonts | Inter + Barlow Condensed via **Fontsource** | Self-hosted: no third-party font requests from student devices |
| Database (planned) | **PostgreSQL on Supabase** (free tier) or district-approved equivalent | Auth, row-level security, scheduled jobs |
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

### Demo mode vs. production

| | Demo mode (now) | Connected mode (planned) |
|---|---|---|
| Sign-in | Demo account buttons | District school accounts via delegated sign-in (no student passwords collected) |
| Data | Browser `localStorage` — **not secure**, not synced, editable by anyone using the browser | PostgreSQL with row-level security |
| Authorization | `can()` policy in the browser (usability only) | Same policy on the server **and** RLS in the database |
| Notifications | Demonstration, in-app only | In-app + approved email + web push, with delivery records |

All writes go through `src/lib/data/actions.ts`, which applies the permission policy and validated input. Connecting a backend replaces those functions with authenticated server calls; pages don't change.

### Branding

The RaiderRecruit wordmark is a **temporary placeholder, not an official school logo**. To apply approved branding, set `logoSrc` in `src/config/branding.ts` and adjust the semantic color tokens at the top of `src/app/globals.css`.

---

## Environment variables

None are required. `NEXT_PUBLIC_LOOKUP_BASE` (optional) points the school lookup at another deployment; it's empty on Vercel (same site). The GitHub Pages build sets it to `https://raiderrecruit.vercel.app` (override with `RR_LOOKUP_BASE` when running `npm run build:app`). See [`.env.example`](.env.example) for the planned variables. Never commit `.env` files. Only variables prefixed `NEXT_PUBLIC_` reach the browser; the Supabase service-role key and any email or push secrets must stay server-side.

## Deployment

Deployed on Vercel as the **raiderrecruit** project (framework Next.js, root directory `raiderrecruit`, production branch `main`). Production (https://raiderrecruit.vercel.app) is public. Preview deployments require Vercel sign-in. The only server code is `GET /api/schools/lookup?q=&position=`. It reads public pages (Wikipedia, Wikidata and the school's official athletics site), receives only the school name and position, never athlete data, and caches results at the CDN for 6 hours. Browser calls are allowed from the Vercel site itself and from the GitHub Pages copy. Don't deploy publicly with real student data until district approval and the connected-mode security work (Phase 10) are done.

### Free-tier notes (planned services)

- **Supabase free tier**: 500 MB database, 50k monthly active users, 2 projects; free projects pause after a week of inactivity, so a district production deployment should plan for a paid or district-hosted tier.
- **Vercel Hobby**: intended for non-commercial use with usage limits; check district policy for hosting student-facing tools.
- **Email**: must be a district-approved provider; sending stays disabled until explicitly enabled.

These limits change. Confirm them with each provider before relying on them.

## Documentation

- [PROJECT_ROADMAP.md](PROJECT_ROADMAP.md): phases 1–10
- [FEATURE_CHECKLIST.md](FEATURE_CHECKLIST.md): status of every feature
- [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md): what was built and tested, and when
- [docs/DATABASE.md](docs/DATABASE.md): schema, permissions, privacy boundaries
