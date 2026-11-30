/* eslint-disable */
/**
 * End-to-end checks for the real (shared database) app.
 *
 * Start a fresh server with an empty local database first:
 *   npm run build
 *   RR_DB_DRIVER=pglite RR_PGLITE_DIR=$(mktemp -d) RR_SETUP_CODE=SETUP-E2E-2026 \
 *     RR_INSECURE_COOKIES=1 npx next start -p 3200
 *   npm run test:e2e:live
 *
 * BASE_URL overrides the target (default http://localhost:3200).
 */
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:3200";
const SETUP = process.env.RR_SETUP_CODE || "SETUP-E2E-2026";
const results = [];
const pageErrors = [];

async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (e) {
    results.push({ name, ok: false, error: e });
    console.log(`FAIL  ${name}\n      ${String(e.message || e).split("\n")[0]}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function fresh(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, ...opts });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${page.url()}: ${e.message}`));
  page.setDefaultTimeout(15000);
  return { ctx, page };
}
async function person(page, { first, last, email, password = "Football2026" }) {
  if (first !== undefined) await page.locator("#su-first").fill(first);
  if (last !== undefined) await page.locator("#su-last").fill(last);
  await page.locator("#su-email").fill(email);
  await page.locator("#su-password").fill(password);
  await page.locator("#su-confirm").fill(password);
}
async function onboard(page) {
  await page.waitForURL(/\/onboarding/);
  // The name step is skipped when the name came with the sign-up.
  const grad = page.getByRole("heading", { name: "When do you graduate?" });
  await grad.or(page.locator("#ob-b-firstName")).first().waitFor();
  if (!(await grad.isVisible())) await page.getByTestId("onboarding-continue").click();
  await grad.waitFor();
  await page.getByTestId("year-options").getByRole("button").nth(1).click();
  await page.getByRole("heading", { name: "What do you play?" }).waitFor();
  await page.getByTestId("position-options").getByRole("button", { name: /^WR/ }).click();
  await page.getByRole("heading", { name: "How big are you?" }).waitFor();
  await page.getByLabel("Height feet").fill("6");
  await page.getByLabel("Height inches").fill("1");
  await page.getByLabel("Weight").fill("185");
  await page.getByTestId("onboarding-continue").click();
  await page.getByRole("heading", { name: "Got film?" }).waitFor();
  await page.getByTestId("onboarding-skip").click();
  await page.getByRole("heading", { name: "What's your GPA?" }).waitFor();
  await page.getByLabel("GPA").fill("3.5");
  await page.getByTestId("onboarding-continue").click();
  await page.getByRole("heading", { name: "Where do you want to play?" }).waitFor();
  await page.getByRole("button", { name: "FCS" }).click();
  await page.getByTestId("onboarding-continue").click();
  await page.getByTestId("onboarding-finish").click();
  await page.waitForURL(`${BASE}/athlete`);
  await page.waitForLoadState("networkidle");
}

(async () => {
  const browser = await chromium.launch();
  const coach = await fresh(browser);
  const c = coach.page;
  let teamCode = "";
  let inviteLink = "";

  await test("a new install asks for the setup code and creates the program", async () => {
    await c.goto(`${BASE}/`);
    await c.getByTestId("start-setup").click();
    await c.locator("#setup-code").fill("WRONG-CODE-0000");
    await person(c, { first: "Tre", last: "Coach", email: "coach@school.example" });
    await c.getByTestId("setup-submit").click();
    await c.getByText(/setup code/i).first().waitFor();
    await c.locator("#setup-code").fill(SETUP.toLowerCase());
    await c.getByTestId("setup-submit").click();
    await c.waitForURL(/\/coordinator/);
  });

  await test("the program starts empty: no demo players", async () => {
    await c.goto(`${BASE}/coordinator/athletes`);
    await c.getByTestId("add-player").waitFor();
    assert((await c.getByText("Marcus Reed").count()) === 0, "demo data must not appear");
  });

  await test("signing in survives a reload (server session)", async () => {
    await c.reload();
    await c.getByTestId("add-player").waitFor();
  });

  await test("the welcome screen now offers log in and join, not setup", async () => {
    const { ctx, page } = await fresh(browser);
    await page.goto(`${BASE}/`);
    await page.getByTestId("start-join").waitFor();
    assert((await page.getByTestId("start-setup").count()) === 0, "setup must be gone");
    await ctx.close();
  });

  await test("coach finds the team code and adds a player with an invite link", async () => {
    await c.getByTestId("invite-team").click();
    teamCode = (await c.getByTestId("team-code").innerText()).trim();
    assert(/^TEAM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(teamCode), `team code ${teamCode}`);
    await c.keyboard.press("Escape");
    await c.getByTestId("add-player").click();
    await c.locator("#ap-first").fill("Jalen");
    await c.locator("#ap-last").fill("Price");
    await c.getByTestId("add-player-submit").click();
    inviteLink = (await c.getByTestId("invite-link").innerText()).trim();
    assert(inviteLink.includes("/?join=inv_"), `invite link ${inviteLink}`);
    await c.keyboard.press("Escape");
  });

  await test("a player joins with the team link, sets up, and the coach sees them", async () => {
    const { ctx, page } = await fresh(browser);
    await page.goto(`${BASE}/?join=${teamCode}`);
    await page.getByTestId("join-form").waitFor();
    assert((await page.locator("#su-code").inputValue()) === teamCode, "code prefilled from the link");
    await person(page, { first: "Marcus", last: "Hill", email: "marcus@school.example" });
    await page.getByTestId("create-account").click();
    await onboard(page);
    await page.getByRole("heading", { name: /Marcus/ }).waitFor();
    await ctx.close();
    await c.goto(`${BASE}/coordinator/athletes`);
    await c.getByText("Marcus Hill").first().waitFor({ timeout: 20000 });
  });

  await test("the invited player claims their spot with the personal link", async () => {
    const { ctx, page } = await fresh(browser);
    await page.goto(inviteLink.replace(/^https?:\/\/[^/]+/, BASE));
    await page.getByTestId("join-form").waitFor();
    await person(page, { first: "Jalen", last: "Price", email: "jalen@school.example" });
    await page.getByTestId("create-account").click();
    await page.waitForURL(/\/onboarding|\/athlete/);
    await ctx.close();
    // The same link doesn't work twice.
    const again = await fresh(browser);
    await again.page.goto(inviteLink.replace(/^https?:\/\/[^/]+/, BASE));
    await person(again.page, { first: "Fake", last: "Kid", email: "fake@school.example" });
    await again.page.getByTestId("create-account").click();
    await again.page.getByRole("alert").first().waitFor();
    assert(again.page.url().startsWith(`${BASE}/?`) || again.page.url() === `${BASE}/`, "should stay on the join form");
    await again.ctx.close();
  });

  let athlete;
  await test("players only see their own data and can't open the coach side", async () => {
    athlete = await fresh(browser);
    const p = athlete.page;
    await p.goto(`${BASE}/`);
    await p.getByTestId("start-login").click();
    await p.locator("#login-email").fill("marcus@school.example");
    await p.locator("#login-password").fill("Football2026");
    await p.getByTestId("login-form").getByRole("button", { name: /log in/i }).click();
    await p.waitForURL(`${BASE}/athlete`); // onboarding finished and saved on the server
    await p.goto(`${BASE}/coordinator/athletes`);
    await p.getByTestId("access-denied").waitFor();
    const r = await p.evaluate(async () => {
      const res = await fetch("/api/live/state");
      return res.json();
    });
    assert(r.state.athletes.length === 1, `athlete loaded ${r.state.athletes.length} athletes`);
    assert(!r.state.program.joinCode, "athletes must not get the team code");
    const forged = await p.evaluate(async () => {
      const res = await fetch("/api/live/action", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "publishAnnouncement", args: ["x", { title: "Fake", body: "Fake", gradeLevels: null, priority: "high" }], uids: [] }) });
      return res.json();
    });
    assert(!forged.result || forged.result.ok === false, "athlete must not publish announcements");
  });

  await test("a player changes their sign-in email in Settings and logs in with it", async () => {
    const p = athlete.page;
    await p.goto(`${BASE}/athlete/settings#account`);
    await p.locator("#em-email").fill("marcus.hill@school.example");
    await p.locator("#em-password").fill("Football2026");
    await p.getByTestId("change-email").getByRole("button", { name: "Update email" }).click();
    await p.getByText("Email changed").waitFor();
    const other = await fresh(browser);
    const r = await other.page.request.post(`${BASE}/api/live/login`, { data: { email: "marcus.hill@school.example", password: "Football2026" }, headers: { origin: BASE } });
    assert((await r.json()).ok, "new email logs in");
    const old = await other.page.request.post(`${BASE}/api/live/login`, { data: { email: "marcus@school.example", password: "Football2026" }, headers: { origin: BASE } });
    assert(!(await old.json()).ok, "old email no longer works");
    await other.ctx.close();
  });

  await test("coach posts an assignment and a camp; the player gets them and RSVPs", async () => {
    await c.goto(`${BASE}/coordinator/assignments`);
    await c.getByTestId("new-assignment").click();
    await c.locator("#as-title").fill("Update your season statistics");
    await c.getByTestId("save-assignment").click();
    await c.getByTestId("assignment-list").getByText("Update your season statistics").waitFor();
    await c.goto(`${BASE}/coordinator/camps`);
    await c.getByTestId("new-camp").click();
    await c.locator("#cp-name").fill("Prospect Camp");
    await c.locator("#cp-host").fill("Sample State");
    await c.locator("#cp-url").fill("https://camps.sample-state.example/prospect");
    await c.getByTestId("save-camp").click();
    await c.getByText("Prospect Camp").first().waitFor();

    const p = athlete.page;
    await p.goto(`${BASE}/athlete/roadmap`);
    await p.getByText("Update your season statistics").first().waitFor({ timeout: 20000 });
    await p.goto(`${BASE}/athlete/camps`);
    await p.getByTestId("camp-card").filter({ hasText: "Prospect Camp" }).getByTestId("camp-registered").click();
    await p.waitForLoadState("networkidle");
    await c.goto(`${BASE}/coordinator/camps`);
    await c.getByText(/Marcus Hill \(registered\)/).waitFor({ timeout: 20000 });
  });

  await test("coach removes a player and their login stops working", async () => {
    await c.goto(`${BASE}/coordinator/athletes`);
    await c.getByText("Jalen Price").first().click();
    await c.getByTestId("remove-player").click();
    await c.getByTestId("confirm-remove-player").click();
    await c.waitForURL(/\/coordinator\/athletes$/);
    await c.waitForLoadState("networkidle");
    await c.reload();
    await c.getByText("Marcus Hill").first().waitFor();
    assert((await c.getByText("Jalen Price").count()) === 0, "Jalen should be gone");
    const res = await c.request.post(`${BASE}/api/live/login`, { data: { email: "jalen@school.example", password: "Football2026" }, headers: { origin: BASE } });
    const body = await res.json();
    assert(!body.ok, "removed player can't log in");
  });

  await test("no uncaught page errors", async () => {
    assert(pageErrors.length === 0, pageErrors.join("\n"));
  });

  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} live end-to-end checks passed`);
  process.exit(failed ? 1 : 0);
})();
