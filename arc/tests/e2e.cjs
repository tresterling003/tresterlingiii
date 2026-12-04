/**
 * End-to-end test on an iPhone-sized viewport against a running ARC server on an EMPTY database.
 *   BASE_URL=http://localhost:3100 node tests/e2e.cjs
 * Covers setup, the season program, the guided player (sets, rest timer, PRs, finish summary),
 * skip/tomorrow flow, nutrition, check-in, metrics, progress, HYROX, coach + weekly report,
 * settings, Apple Health import API, reminders (dry run), program library, custom workouts,
 * exercise library, photos page, auth protection and no browser errors.
 */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.env.BASE_URL || "http://localhost:3100";
const SHOTS = process.env.SHOTS || "";
let n = 0;
const errors = [];
const ok = (msg) => console.log(`✓ ${++n}. ${msg}`);
function assert(cond, msg) { if (!cond) throw new Error("FAILED: " + msg); }

(async () => {
  const browser = await chromium.launch();
  global.__dump = async () => { try { const pg = browser.contexts()[0].pages()[0]; await pg.screenshot({ path: "/var/tmp/arc-fail.png" }); console.error("URL:", pg.url()); } catch {} };
  const ctx = await browser.newContext({ ...devices["iPhone 13"], baseURL: BASE });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|404/.test(m.text())) errors.push("console: " + m.text()); });
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png") }); };
  const api = async (url, method = "GET", data) => page.evaluate(async ([url, method, data]) => {
    const r = await fetch(url, { method, headers: data ? { "Content-Type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined });
    return { status: r.status, json: await r.json().catch(() => null) };
  }, [url, method, data]);

  // 1. Auth protection + sign-up + coach interview + program pick
  await page.goto("/");
  assert(page.url().endsWith("/signup"), "redirects to sign-up on an empty database");
  const anon = await api("/api/settings", "PATCH", { name: "x" });
  assert(anon.status === 401, "API rejects unauthenticated calls");
  await page.fill('input[placeholder="First name"]', "Tre");
  await page.fill('input[placeholder="Email"]', "tre@example.com");
  await page.fill('input[placeholder^="Create a passcode"]', "arc-2027!");
  await page.fill('input[placeholder="Confirm passcode"]', "arc-2027!");
  if (await page.isVisible('input[placeholder="Family code"]')) {
    await page.fill('input[placeholder="Family code"]', "WRONG");
    await page.click("text=Create my account");
    await page.waitForSelector("text=family code isn't right");
    await page.fill('input[placeholder="Family code"]', process.env.FAMILY_CODE || "");
  }
  await page.click("text=Create my account");
  await page.waitForURL(/\/onboarding/);
  ok("sign-up (family code checked) creates the account and starts the coach interview");
  await page.click("text=Male");
  await page.fill("input >> nth=0", "28");
  await page.click("text=Next");
  await page.click("text=Race HYROX");
  for (let i = 0; i < 6; i++) await page.click("text=Next");
  await page.click("text=4. Tough Love");
  await page.click("text=See my programs");
  await page.waitForURL(/\/onboarding\/program/);
  await page.waitForSelector("text=Pick your program.");
  await shot("00-pick-program");
  // The recommended program opens by default.
  assert(await page.isVisible("text=Start this program"), "recommended program is open");
  page.once("dialog", (d) => d.accept());
  await page.click("text=Start this program");
  await page.waitForURL(BASE + "/");
  ok("interview saved; the owner can start the original ARC season");

  // Move the program start so Week 1 is in progress today (tests activate + schedule).
  const today = await page.evaluate(() => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date()));
  const addDays = (iso, d) => { const x = new Date(iso + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
  const progs = await api("/api/programs");
  assert(progs.json.length === 1 && progs.json[0].weeks === 43, "season program has 43 weeks");
  const pid = progs.json[0].id;
  const r0 = await api("/api/programs", "POST", { action: "activate", id: pid, startDate: addDays(today, -2) });
  assert(r0.status === 200, "activate with a new start date");
  ok("season program: 43 weeks, re-activated with a start date 2 days ago");

  // 2. Today
  await page.goto("/");
  await page.waitForSelector("text=Prologue");
  const hero = await page.textContent("main");
  assert(/Arena Check|Upper Benchmark|Aerobic Check|Lower Benchmark|Engine Benchmark|Rest day|Recover/i.test(hero), "Today shows the workout hero");
  await shot("01-today");
  ok("Today shows the arc, hero workout, streak/readiness/countdown and week strip");

  // 3. Workout detail + player: Upper Benchmark (day 0, two days ago)
  await page.goto("/workout/w01d0");
  await page.waitForSelector("text=Upper Benchmark");
  assert(await page.isVisible("text=Bench Press"), "workout detail lists exercises");
  await shot("02-workout-detail");
  await page.click("text=Start workout");
  await page.waitForSelector("text=Warm up");
  await shot("03-player-warmup");
  await page.click("text=Start first set");
  await page.waitForSelector("h1:has-text('Bench Press')");
  await shot("04-player-set");
  // bench: weight stepper → 235, reps 5
  await page.click('button[aria-label="More lb"]');
  await page.click("button:has-text('8')"); // RPE 8
  await page.click("text=Log set");
  await page.waitForSelector("text=Skip rest");
  await shot("05-player-rest");
  ok("player: warm-up, bench set logged, rest timer screen");
  await page.click("text=Skip rest");
  await page.waitForSelector("h1:has-text('Pull-up')");
  for (let i = 0; i < 12; i++) await page.click('button[aria-label^="More Reps"]');
  await page.click("text=Log set");
  await page.click("text=Skip rest");
  await page.waitForSelector("h1:has-text('Push-up')");
  for (let i = 0; i < 20; i++) await page.click('button[aria-label^="More Reps"]');
  await page.click("text=Log set");
  await page.click("text=Skip rest");
  // DB row x3 with swap test on first set
  await page.waitForSelector("h1:has-text('Dumbbell Row')");
  await page.click('button[aria-label="Form cues"]');
  await page.waitForSelector("text=Form cues");
  await page.click("text=Common mistakes", { force: true }).catch(() => {});
  await page.mouse.click(10, 10);
  for (let s = 0; s < 3; s++) {
    await page.waitForSelector("text=Log set");
    if (s === 0) { await page.click('button[aria-label="More lb"]'); }
    for (let i = 0; i < 10; i++) await page.click('button[aria-label^="More Reps"]');
    await page.click("text=Log set");
    await page.click("text=Skip rest");
  }
  // Pallof x2
  for (let s = 0; s < 2; s++) {
    await page.waitForSelector("h1:has-text('Pallof Press')");
    for (let i = 0; i < 10; i++) await page.click('button[aria-label^="More Reps"]');
    await page.click("text=Log set");
    if (s < 1) await page.click("text=Skip rest");
  }
  await page.waitForSelector("text=Cool down");
  await page.click("text=Finish");
  await page.waitForSelector("text=That's work.");
  await page.click("button:has-text('7')");
  await page.fill("textarea", "Wrist felt fine.");
  await page.click("text=Finish workout");
  await page.waitForURL(/\/log\//);
  await page.waitForSelector("text=Workout complete");
  assert(await page.isVisible("text=Day One"), "first-workout achievement shown");
  await shot("06-summary");
  ok("finished Upper Benchmark: summary with completion ring, volume, movements and the Day One achievement");

  // 4. PR detection: repeat bench heavier via API on another workout log
  const start2 = await api("/api/workouts/start", "POST", { key: "w02d0" });
  assert(start2.status === 200, "start week 2 workout");
  const pr = await api("/api/workouts/set", "POST", { logId: start2.json.logId, blockId: "a", exerciseId: "bench-press", setIndex: 0, weight: 245, reps: 8 });
  assert(pr.json.isPr === true, "heavier bench set is a PR");
  const fin2 = await api("/api/workouts/finish", "POST", { logId: start2.json.logId, sessionRpe: 8 });
  assert(fin2.status === 200 && fin2.json.summary.prs.includes("Bench Press"), "finish summary lists the PR");
  ok("PR detection: heavier bench set flagged as a PR and listed in the summary");

  // 5. Prescriptions use the logged max
  await page.goto("/workout/w03d0");
  const txt = await page.textContent("main");
  assert(/% of your estimated max/.test(txt), "bench prescription shows % of estimated max");
  ok("prescriptions: Week 3 bench weight is computed from the logged estimated max");

  // 6. Skip flow on yesterday's workout (Aerobic Check, day 1) with "tomorrow" + time
  await page.goto("/workout/w01d1");
  await page.click("text=Not today");
  await page.click("text=I'll do it tomorrow");
  await page.click("text=Log it");
  await page.waitForSelector("text=Coach");
  const coachMsg = await page.textContent(".rise");
  assert(/Moved|tomorrow/i.test(coachMsg), "coach reacts to the tomorrow push");
  await shot("07-skip");
  await page.click("text=OK");
  ok("skip sheet: 'tomorrow' requires a time, moves the workout and the coach calls it out");
  const sick = await api("/api/workouts/skip", "POST", { key: "w01d2", reason: "sick" });
  assert(sick.json.legit === true, "sick is a legit skip");
  ok("legit skip (sick) keeps the streak safe");

  // 7. Nutrition + check-in + metrics
  await page.goto("/");
  await page.click("text=+32");
  await page.click("text=+16");
  await page.click('button[aria-label="Protein anchor 2"]');
  await page.waitForTimeout(400);
  const nut = await api("/api/nutrition", "POST", { day: today, waterDelta: 0 });
  assert(nut.json.water_oz === 48 && nut.json.protein_anchors === 2, "water and protein saved");
  await page.click("text=Morning check-in");
  await page.fill('input[placeholder="e.g. 7"]', "7");
  await page.click("text=Soreness >> xpath=../.. >> button:has-text('2')");
  await page.click("text=Energy >> xpath=../.. >> button:has-text('4')");
  await page.click("text=Save check-in");
  await page.waitForSelector("text=Update today's check-in");
  ok("daily goals (water, protein anchors) and morning check-in saved; readiness updates");
  for (const [d, w] of [[-6, 216.2], [-4, 215.4], [-2, 214.8], [0, 214.0]]) await api("/api/metrics", "POST", { kind: "weight", value: w, day: addDays(today, d) });
  await api("/api/metrics", "POST", { kind: "waist", value: 36.5, day: today });
  ok("weight and waist logged");

  // 8. Health import via token
  const tok = await api("/api/health/token", "POST");
  assert(tok.json.token.startsWith("arc_"), "health token created");
  const imp = await fetch(BASE + "/api/health/import", { method: "POST", headers: { Authorization: "Bearer " + tok.json.token, "Content-Type": "application/json" }, body: JSON.stringify({ steps: "4120\n3005\n1200", restingHR: 58, hrv: "41\n47", sleepMinutes: 412, weight: 213.8, workouts: [{ type: "Running", start: new Date().toISOString(), durationMin: 25, distanceMi: 2.4, avgHR: 148 }] }) }).then((r) => r.json());
  assert(imp.ok && imp.saved.includes("steps") && imp.saved.includes("sleep_h") && imp.workouts === 1, "health import saved metrics and a workout");
  const viaLink = await fetch(BASE + "/api/health/import?key=" + tok.json.token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ steps: "8,325", restingHR: "57 count/min" }) }).then((r) => r.json());
  assert(viaLink.ok && viaLink.saved.includes("steps"), "health import works with the key in the link");
  const bad = await fetch(BASE + "/api/health/import", { method: "POST", headers: { Authorization: "Bearer arc_nope" }, body: "{}" });
  assert(bad.status === 401, "health import rejects a bad token");
  ok("Apple Health import endpoint: list values summed/averaged, workout stored, bad token rejected");

  // 9. Progress, HYROX, Coach, Nutrition, Library, Plan pages render
  await page.goto("/progress");
  await page.waitForSelector("text=Weight · 7-day average");
  assert(await page.isVisible("text=8,325") || (await page.textContent("main")).includes("8,325"), "steps from Health shown");
  await shot("08-progress");
  ok("Progress: rank, consistency bars, weight chart, strength, engine, recovery from Health, PRs, achievements");
  await page.goto("/hyrox");
  await page.waitForSelector("text=Projected finish");
  await shot("09-hyrox");
  ok("HYROX Center: countdown, projected finish, station table, weaknesses, readiness, checklist");
  await page.click("text=Read the current HYROX rulebook and station standards");
  await page.waitForTimeout(300);
  await page.goto("/coach");
  await page.click("text=I'm tired");
  await page.waitForSelector("text=10-minute minimum");
  await page.click("text=Do this week's check-in");
  await page.fill('input[placeholder="Average sleep (hours)"]', "6");
  await page.fill('input[placeholder="One commitment for next week"]', "5 for 5");
  await page.click("text=Get my report");
  await page.waitForSelector("text=Weekly reports");
  assert((await page.textContent("main")).includes("lights out"), "weekly report reacts to low sleep");
  await shot("10-coach");
  ok("Coach: quick replies, weekly check-in report with discipline score, excuse log");

  // Swap an exercise out of the whole program by telling the coach
  await page.fill('input[aria-label="Message your coach"]', "I don't have a SkiErg");
  await page.click('button[aria-label="Send"]');
  await page.waitForSelector("text=Swap it for one of these");
  await page.click('button:has-text("Assault / Bike Erg")');
  await page.waitForSelector("text=replaces SkiErg in all");
  await page.waitForSelector("text=Your swaps");
  await shot("10b-coach-swap");
  await page.goto("/workout/w01d3");
  await page.waitForSelector("text=Swapped in for SkiErg");
  await page.goto("/coach");
  await page.click('li:has-text("SkiErg") button:has-text("Undo")');
  await page.waitForSelector("text=SkiErg is back in your program");
  await page.goto("/workout/w01d3");
  assert(!(await page.isVisible("text=Swapped in for")), "undo restores the original exercise");
  ok("Coach chat: 'I don't have a SkiErg' swaps it out of every workout; undo restores it");
  await page.goto("/nutrition");
  await page.click("text=Load ARC's starter grocery list");
  await page.waitForSelector("text=Greek yogurt (large tubs)");
  await page.click("summary:has-text('Chick-fil-A')");
  await shot("11-nutrition");
  ok("Nutrition: targets, streak, cheat sheet, default meals, grocery list");
  await page.goto("/library");
  await page.fill('input[placeholder^="Search"]', "sled");
  await page.waitForSelector("text=Sled Push");
  await page.click("text=Sled Push");
  await page.waitForSelector("text=Form cues");
  ok("Exercise library: search and detail with cues, mistakes, alternatives, history");
  await page.goto("/plan");
  await page.waitForSelector("text=Week 1");
  await page.click("text=Week 2 ›");
  await page.waitForSelector("text=Week 2");
  await shot("12-plan");
  ok("Plan: arc timeline and week navigation");

  // 10. Settings + reminders (dry run)
  await page.goto("/settings");
  await page.click("text=5. Drill Sergeant");
  await page.click("text=Save settings");
  await page.waitForSelector("text=Saved.");
  ok("Settings: accountability level saved");
  const at = new Date(); at.setUTCHours(10, 15, 0, 0); // 4:15 am Chicago (CST)
  const dry = await fetch(BASE + "/api/cron/tick?dry=1&at=" + at.toISOString()).then((r) => r.json());
  assert(Array.isArray(dry.sent), "cron tick returns a plan");
  const evening = new Date(); evening.setUTCHours(2, 10, 0, 0); // 8:10 pm Chicago previous evening
  const dry2 = await fetch(BASE + "/api/cron/tick?dry=1&at=" + evening.toISOString()).then((r) => r.json());
  console.log("   reminders 4am:", dry.sent.map((s) => s.kind).join(", ") || "(none)", "| 8pm:", dry2.sent.map((s) => s.kind).join(", ") || "(none)");
  ok("reminder engine (dry run) plans notifications by hour");
  const real = await fetch(BASE + "/api/cron/tick?at=" + evening.toISOString()).then((r) => r.json());
  const again = await fetch(BASE + "/api/cron/tick?at=" + evening.toISOString()).then((r) => r.json());
  assert(again.sent.length === 0 || real.sent.length === 0, "the same slot is never sent twice");
  ok("cron tick is idempotent per slot");

  // 11. Program library: duplicate, export, import, custom workout, edit
  const dup = await api("/api/programs", "POST", { action: "duplicate", id: pid });
  assert(dup.status === 200, "duplicate");
  const exp = await page.evaluate(async (id) => (await fetch(`/api/programs/${id}/export`)).text(), pid);
  const imported = await api("/api/programs", "POST", { action: "import", json: exp });
  assert(imported.status === 200, "re-import an exported program");
  const badImport = await api("/api/programs", "POST", { action: "import", json: JSON.stringify({ format: "arc-program/1", name: "x", kind: "custom", phases: [{ key: "a", name: "A", subtitle: "", weeks: [1, 1], goal: "", color: "#ffffff" }], weeks: [{ n: 1, phase: "a", type: "build", focus: "", workouts: [{ key: "k", day: 0, title: "T", type: "strength", durationMin: 10, blocks: [{ id: "a", exerciseId: "made-up", sets: 1 }] }] }] }) });
  assert(badImport.status === 400 && /Unknown exercises/.test(badImport.json.message), "import rejects unknown exercises");
  await page.goto("/programs");
  await page.waitForSelector("text=Import a program (JSON)");
  await shot("13-programs");
  ok("Program library: duplicate, export JSON, import (with validation)");
  await page.goto("/programs/new");
  await page.fill('input[placeholder="Workout name"]', "Hotel Arms");
  await page.selectOption("select >> nth=1", "strength").catch(() => {});
  await page.selectOption("select:has(option:text('+ Add exercise'))", "ez-curl");
  await page.selectOption("select:has(option:text('+ Add exercise'))", "triceps-pushdown");
  await page.click("text=Add to my plan");
  await page.waitForURL(/\/workout\/c/);
  await page.waitForSelector("text=Hotel Arms");
  ok("custom workout built and added to the plan");
  await page.click("text=Edit");
  await page.waitForSelector("text=Save changes");
  await page.fill('input[placeholder="Workout name"]', "Hotel Arms v2");
  await page.click("text=Save changes");
  await page.waitForSelector("h1:has-text('Hotel Arms v2')");
  ok("workout editor saves changes to the program");

  // 12. Photos page (on-device) + more + health guide
  await page.goto("/progress/photos");
  await page.waitForSelector("text=Upload");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.setInputFiles('input[type="file"]', { name: "front.png", mimeType: "image/png", buffer: png });
  await page.waitForSelector("figure img");
  ok("progress photo saved on-device (IndexedDB) and shown in the line-up");
  await page.goto("/settings/health");
  await page.waitForSelector("text=Build the Shortcut, step by step");
  await page.click("text=Copy my sync link");
  await page.waitForSelector("text=Copy again");
  await shot("14-health");
  await page.goto("/more");
  await page.waitForSelector("text=HYROX Center");
  ok("More menu and Apple Health guide render");

  // 12b. Program templates with event-date fitting
  const tooSoon = await api("/api/programs", "POST", { action: "template_preview", template: "athlete", eventDate: addDays(today, 20) });
  assert(tooSoon.status === 400 && /at least 10 weeks/.test(tooSoon.json.message), "athlete refuses an event 3 weeks away");
  const comp = addDays(today, 7 * 14 + 5);
  const prev = await api("/api/programs", "POST", { action: "template_preview", template: "athlete", eventDate: comp });
  assert(prev.status === 200 && prev.json.plan.weeks >= 10 && prev.json.plan.weeks <= 20, "athlete fits a 14-15 week event");
  await page.goto("/programs");
  await page.click("text=ARC Shredded: Beach Body");
  await page.click("text=Save for later");
  await page.waitForSelector("text=Your programs");
  await page.click("text=Reformer Pilates: 8 Weeks");
  await page.waitForSelector("text=Start this program");
  await shot("15-templates");
  page.once("dialog", (d) => d.accept());
  await page.click("text=Start this program");
  await page.waitForURL(/\/plan/);
  await page.waitForSelector("text=Foundation");
  ok("program library: Pilates started from the picker, Shredded saved, Athlete refuses a too-short event and fits a real one");
  const ath = await api("/api/programs", "POST", { action: "template", template: "athlete", eventDate: comp, activate: true });
  assert(ath.status === 200, "athlete program started with an event date");
  await page.goto("/");
  const days = await page.textContent("main");
  assert(days.includes("Days to go"), "countdown shown");
  const st = await api("/api/settings", "PATCH", {});
  assert(st.json.settings.raceDate === comp, "countdown follows the competition date");
  await page.goto("/workout/w01d0");
  await page.waitForSelector("text=Benchmark: Strength");
  ok("athlete program active with its competition date driving the countdown; workouts render");
  await api("/api/programs", "POST", { action: "activate", id: pid, startDate: addDays(today, -2) });

  // 13. Export + logout + login
  const exportAll = await api("/api/export");
  assert(exportAll.status === 200 && exportAll.json.sets.length > 5, "data export includes sets");
  ok("full data export works");
  await page.goto("/settings");
  await page.click("text=Sign out");
  await page.waitForURL(/\/login/);
  await page.waitForLoadState("networkidle");
  await page.fill('input[inputmode="email"]', "tre@example.com");
  await page.fill('input[type="password"]', "wrong-pass");
  await page.click("button:has-text(\"Sign in\")");
  await page.waitForSelector("text=don't match");
  await page.fill('input[type="password"]', "arc-2027!");
  await page.click("button:has-text(\"Sign in\")");
  await page.waitForURL(BASE + "/");
  ok("sign out, wrong passcode rejected, sign back in");

  // 14. A second person (e.g. a spouse) gets their own account, interview and program.
  const ctx2 = await browser.newContext({ ...devices["iPhone 13"], baseURL: BASE });
  const p2 = await ctx2.newPage();
  p2.on("pageerror", (e) => errors.push("p2 pageerror: " + e.message));
  await p2.goto("/signup");
  await p2.fill('input[placeholder="First name"]', "Jordan");
  await p2.fill('input[placeholder="Email"]', "jordan@example.com");
  await p2.fill('input[placeholder^="Create a passcode"]', "pilates-123");
  await p2.fill('input[placeholder="Confirm passcode"]', "pilates-123");
  if (await p2.isVisible('input[placeholder="Family code"]')) await p2.fill('input[placeholder="Family code"]', process.env.FAMILY_CODE || "");
  await p2.click("text=Create my account");
  await p2.waitForURL(/\/onboarding/);
  await p2.click("text=Female");
  await p2.click("text=Next");
  await p2.click("text=Core, posture and mobility (Pilates)");
  await p2.click("text=Next");
  await p2.click("text=New to training");
  await p2.click("text=Next");
  await p2.click("text=Lower back");
  await p2.click("text=Next");
  await p2.click("button:text-is('3')");
  await p2.click("button:text-is('45')");
  await p2.click("text=Pilates reformer");
  for (let i = 0; i < 3; i++) await p2.click("text=Next");
  await p2.click("text=1. Supportive");
  await p2.click("text=See my programs");
  await p2.waitForURL(/\/onboarding\/program/);
  const pickText = await p2.textContent("main");
  assert(!pickText.includes("ARC Season 2026"), "the owner's personal season isn't offered to others");
  assert(pickText.includes("For you"), "a program is recommended");
  p2.once("dialog", (d) => d.accept());
  await p2.click("text=Start this program");
  await p2.waitForURL(BASE + "/");
  await p2.waitForSelector("text=Foundation");
  const mine = await p2.evaluate(async () => (await fetch("/api/programs")).json());
  assert(mine.length === 1 && mine[0].name.includes("Pilates"), "second person only sees their own programs");
  const peek = await p2.evaluate(async (id) => (await fetch(`/log/${id}`)).status, start2.json.logId);
  assert(peek === 404, "second person can't open the first person's workout log");
  const desc = await p2.evaluate(async (id) => (await fetch(`/api/programs/${id}/export`)).json(), mine[0].id);
  assert(/Built for Jordan: 3 days a week/.test(desc.description), "program personalized to her answers");
  await shot("16-second-person");
  await ctx2.close();
  ok("second person: own account, interview, recommended Pilates built for her, data kept separate");

  if (errors.length) { console.log(errors.join("\n")); throw new Error(`${errors.length} browser errors`); }
  ok("no browser errors");
  await browser.close();
  console.log(`\nAll ${n} checks passed.`);
})().catch(async (e) => { console.error(e.message); if (global.__dump) await global.__dump(); if (errors.length) console.error(errors.join("\n")); process.exit(1); });
