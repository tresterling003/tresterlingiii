# ARC

Personal training app for anyone in the family: each person signs up with the family code, answers a coach-style interview, and picks a program that's rebuilt around their answers. It started as one athlete's HYROX season (still in the app for the owner account). The whole season program is built in. Workouts are guided set by set. A coach holds you accountable, and every number you log is kept for years.

**Live: https://arc-hyrox.vercel.app** (Vercel project `arc-hyrox`, database shared with the account's existing Neon database in its own `arc` schema).

Mobile-first web app (installable to the iPhone home screen). Design direction: Tonal × Nike Run Club: dark, bold italic condensed numbers, one big action per screen, color-flooded workout player.

## Accounts and programs

- **Sign-up** at `/signup` with first name, email, passcode and the **family code** (`ARC_SETUP_CODE`). The first account is the owner.
- **Coach interview** (8 short steps): sex, age, height, weight, goal weight, main goal, optional event and date, experience, injuries (wrist, shoulder, lower back, knee, ankle, tailbone, pregnancy/postpartum), days a week, session length, training time, equipment, benchmarks, food habits, coach level, and their why. It sets calories (Mifflin-St Jeor), protein, water, steps, starting weights, reminders and coach voice. It can be retaken in Settings.
- **Programs**: HYROX Prep (12–32 weeks; Open men's/women's station weights), Athlete: Strength & Power (10–20 weeks), Shredded: Beach Body (8–16 weeks), Reformer Pilates (8 weeks), plus the owner's ARC Season. Programs with an event fit themselves to the date: the peak and taper are fixed and land right before it, the earlier phases stretch or shrink, a too-close date is refused with the earliest workable date, and a far-off date starts later.
- **Personalization** (`src/program/personalize.ts`): swaps exercises for injuries and missing equipment (with fallbacks), makes beginner versions of advanced moves, trims sessions to fit the time available, and marks the least important sessions optional so the required ones match the days a week.

## What works (implemented and tested)

| Area | Implemented |
|---|---|
| **Program** | The full ARC Season 2026–27 (43 weeks, 250 workouts) from the coaching roadmap: Prologue tests, Origin, Training, Power, Summer and Final Arcs, taper, race week, Epilogue. Starts Mon Nov 30, 2026. Deloads and test weeks built in. |
| **Auto-progression** | Main lifts prescribed as % of your estimated max (computed from logged sets, RPE-aware). Accessories use double progression (+5 lb upper / +10 lb lower when every set hits the top of the range). Run paces from your latest mile; SkiErg/row splits from your latest 1 km tests. |
| **Today** | Arc + week, hero workout with Start, streak, readiness ring, race countdown, coach message, week strip, water + protein anchors + fruit, morning check-in, up next. |
| **Guided player** | Warm-up checklist → every set with weight/reps steppers prefilled from the prescription, RPE, previous performance, form cues sheet, exercise swap, supersets in alternating order, stopwatch/countdowns for timed and distance work, full-screen rest timer with beeps (+30 s / skip), PR celebration, resume after leaving, discard, cooldown, finish with session RPE and notes. |
| **Summary** | Completion ring, duration, total volume, PRs, achievements, every movement. |
| **10-minute minimum** | Every workout has one. It keeps the streak alive on bad days. |
| **Accountability** | 5 levels (Supportive → Drill Sergeant) with messages built from your own data. "Not today" asks why: sick, injury, emergency and planned recovery don't break the streak; "tomorrow" requires an exact time and is counted. Excuse log, weekly discipline score, weekly check-in report, missed-workout reports. |
| **Reminders** | Web push to the installed iPhone app: night-before, morning, 1 hour before, escalations (+2 h, +4 h, last call, depending on level), missed-yesterday, water check, Sunday check-in, race countdown milestones. Quiet hours, max per day, pause until a date. Stops for the day once the workout is logged, skipped with a reason, or a 20+ minute Watch workout is imported. Idempotent per slot. |
| **Progress** | Rank (E → S, anime-arc style XP), streaks, 12-week consistency, weight with 7-day average, measurements, estimated max for bench/squat/deadlift, mile/ski/row/5 km trials, resting HR/HRV/sleep/steps/VO2 max from Health, PRs, achievements. |
| **Progress photos** | Camera with a ghost overlay of your last photo for alignment, 5-second timer, front/side/back, line-up and side-by-side compare. Stored on the phone only (IndexedDB), never uploaded. |
| **HYROX Center** | Countdown, projected finish from your data vs a provisional target, station table, weakest stations, readiness assessment, simulations, race-prep checklist. |
| **Nutrition** | No-counting system: water, protein anchors, nutrition streak, fast-food cheat sheet for the 5 places you eat, default meals, swaps, grocery list, short science explainers. |
| **Exercise swaps** | Tell the coach what you don't have ("I don't have a SkiErg", "no sled") in the chat, or tap a quick "Swap an exercise". It finds every exercise in your program that needs it and offers the closest replacements. One tap swaps it out of every workout; the sets and effort carry over (distances become times or reps when needed). The player's swap button has **Just today** or **Every workout**. Undo any swap under Coach → Your swaps. The program itself is never rewritten (`src/program/swaps.ts`). |
| **Coach** | Daily message, a chat box plus quick replies (tired, sore, short on time, pain, sick, not feeling it, bad food day, on track?), weekly check-in, performance trends. Rule-based: no outside AI service sees your data. |
| **Program library** | Import programs as JSON (`arc-program/1`, validated), export, duplicate, rename, archive, activate with a start date, build custom workouts, edit any workout's exercises/sets/reps/rest. History is never deleted. |
| **Demo photos** | Start and finish photos for 86 exercises from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain). In the player they fill the screen, faint and black-and-white, swapping between the two positions behind the set; full color in the form-cues sheet and the library. Mapping: `scripts/demo-photo-map.json`; rebuild with `python3 -I scripts/import-demo-photos.py <free-exercise-db>/exercises .` |
| **Exercise library** | 116 exercises: search, filters, cues, mistakes, alternatives, personal notes (wrist, tailbone), your history and estimated-max chart. Add custom exercises. |
| **Apple Health (via Shortcut)** | Token-protected import endpoint for steps, resting HR, HRV, sleep, active energy, weight, VO2 max and workouts, with an in-app setup guide for an iOS Shortcut + daily automation. |
| **Data** | Passcode login, 180-day sessions, rate-limited sign-in, CSRF checks, full JSON export. |

## What is NOT implemented (and why)

- **Native Apple Watch app / live heart rate in ARC / reading Health directly.** Apple only allows these from a native iOS/watchOS app. ARC's notifications still show on the Watch like any iPhone notification.
- **The Health Shortcut itself** has to be built once on the iPhone (guide in Settings → Apple Health). The endpoint is tested; the Shortcut steps were written without an iPhone to test on.
- **Reminders breaking through Focus modes.** Needs a native app with Apple's paid developer account.
- **Exact-minute reminders.** Vercel's free cron runs once an hour (±59 min), so a 4:00 reminder lands between 4:00 and 4:59.
- **Exercise demo videos.** There are no videos. 86 exercises show start and finish photos instead (see below); HYROX stations, SkiErg, wall balls, burpees, reformer moves and metcons have none in the free photo set, so they show cues only.
- **LLM-written coaching.** The coach is rule-based on purpose (free, private). A Claude API hook could be added later.

## Run it locally

```bash
cd arc
npm install
echo "DATABASE_URL=postgres://user@localhost:5432/arc" > .env.local
npm run db:migrate
npm run build && npm start          # http://localhost:3000 → first run asks for a name + passcode
```

## Tests

- `npm run test:unit`: validates all 250 workouts (unique keys, known exercises, valid sets).
- `npm run test:e2e`: 30 checks on an iPhone 13 viewport against a running server on an **empty** database (setup, player, PRs, skip flow, nutrition, check-in, Health import, reminders, program library, photos, export, auth). `BASE_URL=http://localhost:3100 node tests/e2e.cjs`. Set `ARC_TEST_MODE=1` on the server so the cron test can pick a time.

Last run: 34/34 passed (now including swapping the SkiErg out through the coach chat and undoing it) (now including sign-up, the interview, and a second person with their own personalized program and separate data) (Next.js production build, Postgres 16).

## Deploy on Vercel (free)

**From a Claude Code session with Vercel connected:** `node arc/scripts/deploy-vercel.mjs` does all of the steps below (reusing the database already on the account, in a separate `arc` schema) and prints the live link and the setup code.

**By hand:**

1. vercel.com → **Add New → Project** → import `tresterlingiii` → **Root Directory: `arc`** → Deploy.
2. Project → **Storage → Create → Neon (Postgres)** → connect it to the project (this sets `DATABASE_URL`).
3. Project → **Settings → Environment Variables**:
   - `ARC_SETUP_CODE`: any secret phrase. The first-run setup screen requires it, so nobody else can claim your app before you do.
   - `CRON_SECRET`: any long random string (Vercel Cron sends it automatically; it protects the reminder endpoint).
4. **Settings → Git → Production Branch**: the branch this code is on (or merge it to `main`).
5. Redeploy. The build runs the database migration, then `next build`.
6. On the iPhone: open the URL in Safari → Share → **Add to Home Screen** → open ARC from the home screen → set your passcode → Settings → **Turn on notifications** → Send a test.

Cron: `vercel.json` registers 20 daily jobs (one per waking hour, UTC) because the free plan allows each job once a day; together they make an hourly check.

## Architecture

| Layer | Choice |
|---|---|
| UI | Next.js 14 App Router, React server components + client components for interaction, Tailwind, Barlow Condensed (display) + Inter |
| Data | Postgres (`arc` schema), plain SQL via `pg`, migrations in `db/migrations` |
| Program format | `src/program/types.ts` (`arc-program/1`), validated by `src/program/schema.ts`; the season is generated by `src/program/arc-season.ts` and exported to `fitness-coach/program/arc-season-2026-27.json` |
| Prescriptions | `src/lib/history.ts` (estimated max, double progression, paces, splits, previous performance) |
| Accountability | `src/lib/coach.ts` (voice by level), `src/lib/stats.ts` (streak, discipline, readiness, ranks), `src/lib/reminders.ts` (what to send when) |
| Push | Web Push (VAPID keys generated and stored in the database on first use), service worker `public/sw.js` |
| Health | `POST /api/health/import` with a per-user bearer token (hash stored) |
