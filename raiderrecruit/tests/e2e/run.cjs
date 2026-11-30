/**
 * End-to-end browser tests for RaiderRecruit.
 *
 *   npm run build && npx next start -p 3100   (in one terminal)
 *   npm run test:e2e                          (in another)
 *
 * BASE_URL overrides the target (default http://localhost:3100).
 * Uses the Playwright library directly (no test runner dependency).
 */
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:3100";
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
  page.setDefaultTimeout(10000);
  return { ctx, page };
}

/** Enter a demo account from the welcome screen. */
async function signIn(page, account) {
  await page.goto(`${BASE}/`);
  await page.getByTestId("start-demo").click();
  await page.getByTestId(`demo-${account}`).click();
  await page.waitForURL(/\/(athlete|coordinator|onboarding)/);
}

const ATHLETE_PAGES = ["/athlete", "/athlete/roadmap", "/athlete/tracker", "/athlete/email", "/athlete/me", "/athlete/profile", "/athlete/notifications", "/athlete/settings", "/athlete/colleges", "/athlete/highlights", "/athlete/camps", "/athlete/calendar", "/athlete/eligibility", "/athlete/resources", "/athlete/social"];
const COORD_PAGES = ["/coordinator", "/coordinator/athletes", "/coordinator/pipeline", "/coordinator/assignments", "/coordinator/announcements", "/coordinator/notifications", "/coordinator/colleges", "/coordinator/email", "/coordinator/highlights", "/coordinator/camps", "/coordinator/resources", "/coordinator/reports", "/coordinator/settings", "/coordinator/outreach"];

(async () => {
  const browser = await chromium.launch();

  await test("welcome: create account, log in, and a demo link", async () => {
    const { ctx, page } = await fresh(browser);
    await page.goto(`${BASE}/`);
    await page.getByTestId("start-create").waitFor();
    assert(await page.getByTestId("start-login").isVisible(), "log in button");
    await page.getByTestId("start-demo").click();
    assert((await page.getByTestId(/^demo-/).count()) === 3, "expected three demo accounts");
    await ctx.close();
  });

  await test("signed-out visitors are sent to the welcome screen", async () => {
    const { ctx, page } = await fresh(browser);
    await page.goto(`${BASE}/athlete/profile`);
    await page.waitForURL(`${BASE}/`);
    await ctx.close();
  });

  // ---- Student-athlete -----------------------------------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await signIn(page, "athlete");

    await test("home leads with one Next Up card", async () => {
      assert(page.url().endsWith("/athlete"), `landed on ${page.url()}`);
      const next = await page.getByTestId("next-up").innerText();
      assert(/Prairie Ridge/i.test(next) && /overdue/i.test(next), "overdue follow-up should be Next Up");
      assert((await page.getByTestId("next-actions").locator("li").count()) >= 2, "then list");
      assert(await page.getByTestId("demo-strip").isVisible(), "demo label missing");
    });

    await test("every athlete destination renders", async () => {
      for (const p of ATHLETE_PAGES) {
        const res = await page.goto(`${BASE}${p}`);
        assert(res && res.ok(), `${p} returned ${res && res.status()}`);
        await page.locator("main h1").first().waitFor();
      }
    });

    await test("profile edit validates, saves, persists and updates Home", async () => {
      await page.goto(`${BASE}/athlete/profile`);
      await page.getByTestId("edit-recruiting").click();
      await page.locator("#r-hudlUrl").fill("https://example.com/not-hudl");
      await page.getByRole("button", { name: "Save changes" }).click();
      await page.getByText("should be a hudl.com link").waitFor();
      await page.locator("#r-hudlUrl").fill("https://www.hudl.com/profile/DEMO-7");
      await page.getByRole("button", { name: "Save changes" }).click();
      await page.getByText("Recruiting information saved").waitFor();
      await page.reload();
      await page.getByText("hudl.com/profile/DEMO-7").waitFor();
      await page.goto(`${BASE}/athlete`);
      await page.getByTestId("next-up").waitFor();
      assert((await page.getByText("Add your Hudl link").count()) === 0, "Hudl action should disappear");
    });

    await test("changing a verified measurement resets it to self-reported", async () => {
      await page.goto(`${BASE}/athlete/profile#athletic`);
      await page.getByTestId("edit-athletic").click();
      await page.locator("#a-forty").fill("4.58");
      await page.getByRole("button", { name: "Save changes" }).click();
      await page.getByText("Athletic information saved").waitFor();
      const row = page.locator("#athletic dd").filter({ hasText: "4.58 sec" });
      assert((await row.innerText()).includes("Self-reported"), "edited 40 should be self-reported");
    });

    await test("plan: the dot checks off a milestone and it saves", async () => {
      await page.goto(`${BASE}/athlete/roadmap`);
      const check = () => page.getByTestId("milestone").filter({ hasText: "Attend appropriate prospect camps" }).getByTestId("milestone-check");
      assert((await check().getAttribute("aria-checked")) === "false", "starts unchecked");
      await check().click();
      await page.reload();
      assert((await check().getAttribute("aria-checked")) === "true", "check persists");
      assert(/\/athlete\/roadmap/.test(page.url()), "checking off stays on the plan");
    });

    await test("plan: the arrow goes straight to where the task gets done", async () => {
      await page.goto(`${BASE}/athlete/roadmap`);
      await page.getByTestId("assignment").filter({ hasText: "Update your season statistics" }).getByTestId("assignment-go").click();
      await page.waitForURL(/\/athlete\/stats/);
      await page.getByTestId("stats-form").waitFor();
      await page.goto(`${BASE}/athlete/roadmap`);
      await page.getByTestId("milestone").filter({ hasText: "Update highlight films" }).getByTestId("milestone-go").click();
      await page.waitForURL(/\/athlete\/profile\?edit=recruiting/);
      await page.locator('input[id$="hudlUrl"]').waitFor();
    });

    await test("plan: rows open with steps, optional items don't count, finishing prompts schools and emails", async () => {
      await page.goto(`${BASE}/athlete/roadmap`);
      await page.getByTestId("optional-milestones").waitFor();
      const rows = page.getByTestId("required-milestones").getByTestId("milestone");
      const first = rows.first();
      await first.getByTestId("milestone-open").click();
      await first.getByTestId("milestone-steps").waitFor();
      assert((await page.getByText("Checklist done. Now get recruited.").count()) === 0, "not finished yet");
      const n = await rows.count();
      for (let i = 0; i < n; i++) {
        const r = rows.nth(i);
        if ((await r.getAttribute("data-done")) !== "true") await r.getByTestId("milestone-check").click();
      }
      await page.getByText("Checklist done. Now get recruited.").waitFor();
      // Unchecking an optional item doesn't change anything: the wheel stays at 100%.
      const opt = page.getByTestId("optional-milestones").locator('[data-testid="milestone-check"]:not([aria-disabled])').first();
      if ((await opt.getAttribute("aria-checked")) === "true") await opt.click();
      assert((await opt.getAttribute("aria-checked")) === "false", "optional item unchecked");
      await page.getByText("Checklist done. Now get recruited.").waitFor();
      await page.getByText("100%").first().waitFor();
      await page.getByTestId("recruit-step-email").click();
      await page.waitForURL(/\/athlete\/(email|tracker|colleges)/);
    });

    await test("social: checklist item shows a ready-made highlight caption; Social page has posts to copy", async () => {
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(BASE).origin });
      await page.goto(`${BASE}/athlete/roadmap`);
      const row = page.getByTestId("milestone").filter({ hasText: "Post your highlights on social media" });
      await row.getByTestId("milestone-open").click();
      const caption = row.getByTestId("caption-highlight");
      await caption.waitFor();
      const text = await caption.getByTestId("caption-text").innerText();
      assert(text.includes("Marcus Reed") && /Class of \d{4}/.test(text) && text.includes("Sunnyvale HS (TX)"), `caption filled in: ${text}`);
      await caption.getByTestId("copy-caption").click();
      const clip = await page.evaluate(() => navigator.clipboard.readText());
      assert(clip === text, "caption copied");
      await page.goto(`${BASE}/athlete/social`);
      await page.getByTestId("caption-highlight").waitFor();
      await page.getByTestId("caption-bio").waitFor();
      assert(!(await page.getByTestId("caption-bio").innerText()).includes("GPA"), "GPA stays private by default");
    });

    await test("profile: required fields first, optional ones folded, height is a dropdown", async () => {
      await page.goto(`${BASE}/athlete/profile?edit=recruiting`);
      const more = page.locator("#recruiting").getByTestId("more-optional");
      await more.waitFor();
      assert(!(await page.locator("#r-socialX").isVisible()), "social fields start folded");
      await more.locator("summary").click();
      await page.locator("#r-socialX").waitFor();
      await page.goto(`${BASE}/athlete/profile?edit=athletic`);
      await page.locator("#a-heightFt").selectOption("6");
      await page.locator("#a-heightIn").selectOption("2");
      // Jersey number and cell are right there, no digging.
      await page.goto(`${BASE}/athlete/profile?edit=basic`);
      await page.locator("#b-jerseyNumber").fill("4");
      await page.locator("#b-phone").fill("469 555 0123");
      await page.locator("#basic").getByRole("button", { name: /^Save/ }).click();
      await page.locator("#basic").getByText("(469) 555-0123").waitFor();
      await page.locator("#basic").getByText("#4").waitFor();
    });

    await test("me: player card, profile progress and more tools", async () => {
      await page.goto(`${BASE}/athlete/me`);
      await page.getByRole("heading", { name: "Marcus Reed" }).waitFor();
      await page.getByTestId("me-more").getByRole("link", { name: "Camps" }).waitFor();
      await page.getByRole("link", { name: "Edit profile" }).waitFor();
    });

    await test("notification bell counts unread and mark-all-read persists", async () => {
      await page.goto(`${BASE}/athlete`);
      const n = Number(await page.getByTestId("unread-count").innerText());
      assert(n >= 1, "expected unread notifications");
      await page.getByTestId("notification-bell").click();
      await page.getByRole("button", { name: "Mark all read" }).click();
      assert((await page.getByTestId("unread-count").count()) === 0, "badge should clear");
      await page.reload();
      await page.getByTestId("notification-bell").waitFor();
      assert((await page.getByTestId("unread-count").count()) === 0, "read state should persist");
    });

    await test("schools: list and board views, school detail with a write-email button", async () => {
      await page.goto(`${BASE}/athlete/tracker`);
      await page.getByTestId("tracker-list").waitFor();
      await page.getByRole("radio", { name: "Board" }).click();
      await page.getByTestId("tracker-pipeline").waitFor();
      await page.getByRole("button", { name: /Cedar Plains College/ }).first().click();
      await page.getByText("Communication history").waitFor();
      assert(page.url().includes("contact="), "contact should be in the URL");
      await page.getByTestId("write-email").waitFor();
      await page.keyboard.press("Escape");
    });

    await test("theme switches to dark and persists", async () => {
      await page.goto(`${BASE}/athlete/settings`);
      await page.getByRole("radio", { name: "Dark" }).click();
      assert((await page.locator("html").getAttribute("data-theme")) === "dark", "dark not applied");
      await page.reload();
      assert((await page.locator("html").getAttribute("data-theme")) === "dark", "dark not persisted");
      await page.getByRole("radio", { name: "Light" }).click();
    });

    await test("students cannot open the coordinator console", async () => {
      await page.goto(`${BASE}/coordinator`);
      await page.getByTestId("access-denied").waitFor();
    });

    await ctx.close();
  }

  // ---- New athlete setup → coordinator visibility ----------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await test("setup: one question per screen, validates, resumes after reload, completes", async () => {
      await signIn(page, "new_athlete");
      assert(page.url().endsWith("/onboarding"), "new athlete should start setup");
      assert(await page.getByTestId("onboarding-continue").isDisabled(), "name required");
      await page.locator("#ob-b-firstName").fill("Jordan");
      await page.locator("#ob-b-lastName").fill("Testcase");
      await page.getByTestId("onboarding-continue").click();
      await page.getByRole("heading", { name: "When do you graduate?" }).waitFor();
      await page.getByTestId("year-options").getByRole("button").nth(1).click();
      await page.getByRole("heading", { name: "What do you play?" }).waitFor();
      await page.getByTestId("position-options").getByRole("button", { name: /^ILB/ }).click();
      await page.getByRole("heading", { name: "How big are you?" }).waitFor();
      await page.getByLabel("Height feet").fill("6");
      await page.getByLabel("Height inches").fill("0");
      await page.getByLabel("Weight").fill("abc");
      await page.getByTestId("onboarding-continue").click();
      await page.getByText("Weight must be a number.").waitFor();
      await page.getByLabel("Weight").fill("205");
      await page.getByTestId("onboarding-continue").click();
      await page.getByRole("heading", { name: "Got film?" }).waitFor();
      await page.reload();
      await page.getByRole("heading", { name: "Got film?" }).waitFor();
      await page.getByTestId("onboarding-skip").click();
      await page.getByRole("heading", { name: "What's your GPA?" }).waitFor();
      await page.getByLabel("GPA").fill("4.5");
      await page.getByTestId("onboarding-continue").click();
      await page.getByText(/can't be higher than 4/).waitFor();
      await page.getByLabel("GPA").fill("3.4");
      await page.getByTestId("onboarding-continue").click();
      await page.getByRole("heading", { name: "Where do you want to play?" }).waitFor();
      await page.getByRole("button", { name: "D2" }).click();
      await page.getByTestId("onboarding-continue").click();
      await page.getByTestId("onboarding-finish").click();
      await page.waitForURL(`${BASE}/athlete`);
      await page.getByRole("heading", { name: /Jordan/ }).waitFor();
      // Right after setup the app points them at building a school list.
      await page.getByText("Add your first schools").first().waitFor();
      await page.getByTestId("week-strip").waitFor();
    });

    await test("coordinator sees the new athlete and a roster notification", async () => {
      await signIn(page, "coordinator");
      await page.goto(`${BASE}/coordinator/athletes`);
      await page.getByText("Jordan Testcase").first().waitFor();
      await page.goto(`${BASE}/coordinator/notifications`);
      await page.getByText("Jordan Testcase finished onboarding").waitFor();
    });
    await ctx.close();
  }

  // ---- Coordinator ---------------------------------------------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await signIn(page, "coordinator");

    await test("coordinator dashboard shows program totals and charts", async () => {
      await page.getByText("Program overview").waitFor();
      await page.getByText("Registered athletes").waitFor();
      await page.getByText("Athletes by class").waitFor();
      await page.getByRole("radio", { name: "Table" }).first().click();
      await page.getByRole("cell", { name: /Juniors/ }).waitFor();
    });

    await test("every coordinator destination renders", async () => {
      for (const p of COORD_PAGES) {
        const res = await page.goto(`${BASE}${p}`);
        assert(res && res.ok(), `${p} returned ${res && res.status()}`);
        await page.locator("main h1").first().waitFor();
      }
    });

    await test("athletes list filters from the URL", async () => {
      await page.goto(`${BASE}/coordinator/athletes?filter=inactive`);
      await page.getByTestId("athletes-table").waitFor();
      const rows = await page.getByTestId("athletes-table").locator("tbody tr").count();
      assert(rows === 4, `expected 4 inactive athletes, got ${rows}`);
    });

    await test("coordinator verifies a measurement and it is audit-logged", async () => {
      await page.goto(`${BASE}/coordinator/athletes/a_demo_marcus`);
      await page.getByTestId("athlete-name").waitFor();
      await page.getByRole("radio", { name: "Profile" }).click();
      await page.getByTestId("verify-shuttle").click();
      await page.getByText("Shuttle (5-10-5) verified").waitFor();
      assert((await page.getByTestId("verify-shuttle").count()) === 0, "verify button should disappear");
      await page.goto(`${BASE}/coordinator/settings`);
      await page.getByText("Shuttle (5-10-5): 4.31").waitFor();
    });

    await test("notification center counts recipients by class", async () => {
      await page.goto(`${BASE}/coordinator/notifications`);
      const btn = page.getByTestId("send-notification");
      assert(/Send to 24 athletes/.test(await btn.innerText()), `everyone: ${await btn.innerText()}`);
      await page.getByRole("group", { name: "Who gets it" }).getByRole("button", { name: "Senior" }).click();
      const seniors = await btn.innerText();
      assert(!/24/.test(seniors) && /Send to \d+ athlete/.test(seniors), `seniors: ${seniors}`);
    });

    await test("notification center picks players who haven't reached out in 14+ days", async () => {
      await page.goto(`${BASE}/coordinator/notifications`);
      await page.getByRole("button", { name: "Pick players" }).click();
      await page.getByTestId("pick-quiet").click();
      const label = await page.getByTestId("send-notification").innerText();
      assert(/Send to [1-9]\d* athlete/.test(label), `quiet players picked: ${label}`);
      await page.goto(`${BASE}/coordinator/reports`);
      await page.getByRole("columnheader", { name: /Last reached out/i }).waitFor();
    });

    await test("coordinators cannot open the athlete app", async () => {
      await page.goto(`${BASE}/athlete`);
      await page.getByTestId("access-denied").waitFor();
    });

    await test("reset demo data restores the original dataset", async () => {
      await page.goto(`${BASE}/coordinator/settings`);
      await page.getByTestId("reset-demo").click();
      await page.getByTestId("confirm-reset").click();
      await page.goto(`${BASE}/coordinator/athletes`);
      await page.getByTestId("athletes-table").waitFor();
      assert((await page.getByText("Jordan Testcase").count()) === 0, "reset should remove setup changes");
    });
    await ctx.close();
  }

  // ---- Accounts created on this device ----------------------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await test("accounts: create an athlete account, validate, and land in setup", async () => {
      await page.goto(`${BASE}/`);
      await page.getByTestId("start-create").click();
      await page.getByTestId("create-account").click();
      await page.getByText("First name is required.").waitFor();
      await page.locator("#su-first").fill("Riley");
      await page.locator("#su-last").fill("Device");
      await page.locator("#su-email").fill("Riley.Device@Example.com");
      await page.locator("#su-password").fill("password");
      await page.locator("#su-confirm").fill("password");
      await page.getByTestId("create-account").click();
      await page.getByText("Include at least one letter and one number.").waitFor();
      await page.locator("#su-password").fill("raiders2028");
      await page.locator("#su-confirm").fill("raiders2028");
      await page.getByTestId("create-account").click();
      await page.waitForURL(/\/onboarding/);
      await page.getByRole("heading", { name: "When do you graduate?" }).waitFor();
      const stored = await page.evaluate(() => localStorage.getItem("raiderrecruit.demo.state.v1"));
      assert(!stored.includes("raiders2028"), "password must never be stored");
    });

    await test("accounts: log out, wrong password is rejected, correct password logs in", async () => {
      await page.getByTestId("year-options").getByRole("button").first().click();
      await page.getByRole("heading", { name: "What do you play?" }).waitFor();
      await page.getByRole("link", { name: "Finish later" }).click();
      await page.waitForURL(/\/athlete$/);
      await page.goto(`${BASE}/athlete/me`);
      await page.getByRole("button", { name: "Log out" }).click();
      await page.waitForURL(`${BASE}/`);
      await page.getByTestId("start-login").click();
      await page.locator("#login-email").fill("riley.device@example.com");
      await page.locator("#login-password").fill("wrongpass1");
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await page.getByText("Email or password is incorrect.").waitFor();
      await page.locator("#login-password").fill("raiders2028");
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await page.waitForURL(/\/onboarding/);
    });

    await test("accounts: duplicate emails are rejected and coordinators see new athletes", async () => {
      await page.goto(`${BASE}/`);
      await page.getByTestId("start-create").click();
      await page.getByRole("radio", { name: /Coach/ }).click();
      await page.locator("#su-first").fill("Casey");
      await page.locator("#su-last").fill("Coach");
      await page.locator("#su-email").fill("riley.device@example.com");
      await page.locator("#su-password").fill("coach2026x");
      await page.locator("#su-confirm").fill("coach2026x");
      await page.getByTestId("create-account").click();
      await page.getByText(/already exists on this device/).waitFor();
      await page.locator("#su-email").fill("casey.coach@example.com");
      await page.getByTestId("create-account").click();
      await page.waitForURL(/\/coordinator$/);
      await page.goto(`${BASE}/coordinator/athletes?filter=not_onboarded`);
      await page.getByText("Riley Device").first().waitFor();
    });

    await test("accounts: change password and delete account", async () => {
      await page.goto(`${BASE}/coordinator/settings`);
      await page.locator("#pw-current").fill("coach2026x");
      await page.locator("#pw-next").fill("coach2027y");
      await page.getByRole("button", { name: "Update password" }).click();
      await page.getByText("Password changed").waitFor();
      await page.getByRole("button", { name: "Delete my account" }).click();
      await page.locator("#del-pw").fill("coach2027y");
      await page.getByRole("button", { name: "Delete permanently" }).click();
      await page.waitForURL(`${BASE}/`);
      await page.getByTestId("start-login").click();
      await page.locator("#login-email").fill("casey.coach@example.com");
      await page.locator("#login-password").fill("coach2027y");
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await page.getByText("Email or password is incorrect.").waitFor();
    });
    await ctx.close();
  }

  // ---- Email workflow (one browser, both roles) ------------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(BASE).origin });
    await signIn(page, "athlete");

    await test("email: Next Up opens a pre-filled, personalized follow-up", async () => {
      await page.getByTestId("next-up").getByRole("link").click();
      await page.getByTestId("draft-card").waitFor();
      const body = await page.getByLabel("Message").inputValue();
      assert(body.startsWith("Coach Whitfield,"), "greeting should use the coach's last name");
      assert(body.includes("Prairie Ridge University"), "body should name the school");
      assert(!body.includes("{{"), "no unfilled placeholders");
    });

    await test("email: looks good → ready → I sent it clears the overdue follow-up", async () => {
      await page.getByTestId("approve-draft").click();
      await page.getByTestId("email-done").waitFor();
      await page.getByRole("button", { name: "Go to Email" }).click();
      const ready = page.getByTestId("ready-email").filter({ hasText: "Prairie Ridge University" });
      // Gmail first: on a computer it opens a filled-in Gmail draft in a new tab (gmail.com is stubbed here).
      await page.context().route("https://mail.google.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>Gmail</title>" }));
      const [gmail] = await Promise.all([page.waitForEvent("popup"), ready.getByTestId("open-gmail").click()]);
      await gmail.waitForLoadState();
      const draftUrl = gmail.url();
      assert(draftUrl.startsWith("https://mail.google.com/mail/?view=cm") && draftUrl.includes("to=") && draftUrl.includes("su=Marcus%20Reed"), `Gmail draft, got ${draftUrl.slice(0, 80)}`);
      await gmail.close();
      // Copy and paste is still there for anyone who wants it.
      await ready.getByTestId("copy-instead").locator("summary").click();
      // Each piece copies cleanly on its own: no "Subject:" line and no %20 codes in the message.
      await ready.getByTestId("copy-message").click();
      const message = await page.evaluate(() => navigator.clipboard.readText());
      assert(message.startsWith("Coach Whitfield,"), `message starts with the greeting, got "${message.slice(0, 30)}"`);
      assert(!/Subject:|%20|%0A/.test(message), "copied message is plain text");
      await ready.getByTestId("copy-subject").click();
      const subject = await page.evaluate(() => navigator.clipboard.readText());
      assert(/^Marcus Reed \| 2028 WR/.test(subject), `subject copied, got "${subject}"`);
      const mailto = await ready.getByTestId("open-mail").getAttribute("href");
      assert(/^mailto:[^%?]+@[^%?]+\?subject=/.test(mailto) && mailto.includes("%0D%0A"), `mail link keeps the address readable, got ${mailto.slice(0, 60)}`);
      await ready.getByTestId("mark-sent").click();
      await page.getByText(/remind you to follow up/).waitFor();
      await page.goto(`${BASE}/athlete`);
      const next = await page.getByTestId("next-up").innerText();
      assert(!/Prairie Ridge/i.test(next), "Prairie Ridge should no longer be Next Up");
      await page.goto(`${BASE}/athlete/tracker`);
      await page.getByRole("button", { name: /Prairie Ridge University/ }).first().click();
      await page.getByText(/Follow-up email: "Marcus Reed \| 2028 WR \| Following up/).waitFor();
      await page.keyboard.press("Escape");
    });

    await test("email: duplicates are blocked, one email per coach, intros need approval", async () => {
      await page.goto(`${BASE}/athlete/email?compose=1`);
      await page.getByRole("button", { name: /Introduce yourself/ }).click();
      const picker = page.getByTestId("school-picker");
      assert(await picker.getByRole("checkbox", { name: "Ironwood State University" }).isDisabled(), "recent intro should be blocked");
      await picker.getByRole("checkbox", { name: "Harbor Point University" }).check({ force: true });
      await picker.getByRole("checkbox", { name: "Summit Valley University" }).check({ force: true });
      await page.getByTestId("schools-next").click();
      // Best play (remembered for next time), then one real reason per school.
      await page.locator("#x-clipTime").fill("0:42");
      await page.locator("#x-clipPlay").fill("I beat press coverage and take it 74 yards");
      await page.getByRole("button", { name: "Next", exact: true }).click();
      // No typing: reasons are picked. One is picked for them; unpicking it blocks the email.
      const why = page.getByTestId("why-picker");
      assert(!(await page.locator('textarea[id^="why-"]').count()), "no free-text reason box");
      assert((await why.getByTestId("why-develop").getAttribute("aria-pressed")) === "true", "a reason is picked to start");
      await why.getByTestId("why-develop").click();
      assert(await page.getByTestId("approve-draft").isDisabled(), "intro needs at least one reason");
      await why.getByTestId("why-compete").click();
      await why.getByTestId("why-watched").click();
      const first = await page.getByLabel("Message").inputValue();
      assert(first.includes("earn a spot at Harbor Point University"), "first email personalized");
      assert(first.includes("compete for championships") && first.includes("I've watched Harbor Point University play"), "the picked reasons are in the email");
      // Picking a third drops the oldest: at most two reasons.
      await why.getByTestId("why-culture").click();
      assert((await why.getByTestId("why-compete").getAttribute("aria-pressed")) === "false", "max two reasons");
      assert(first.split("\n\n").length >= 4, "greeting, two paragraphs and a sign-off");
      const subject1 = await page.getByLabel("Subject").inputValue();
      assert(/^Marcus Reed \| \d{4} WR \| /.test(subject1), `scannable subject, got "${subject1}"`);
      await page.getByTestId("approve-draft").click();
      await page.getByTestId("why-picker").getByTestId("why-academics").click();
      const second = await page.getByLabel("Message").inputValue();
      assert(second.includes("Summit Valley") && second !== first, "second email personalized");
      await page.getByTestId("approve-draft").click();
      await page.getByTestId("email-done").waitFor();
      await page.getByText(/coordinator will take a quick look/).waitFor();
    });

    await test("email: coordinator approves from the queue and edits a template", async () => {
      await signIn(page, "coordinator");
      await page.getByTestId("approval-alert").click();
      await page.getByTestId("approval-queue").waitFor();
      const item = page.getByTestId("queue-item").filter({ hasText: "Harbor Point University" });
      await item.getByTestId("approve-email").click();
      await page.getByText(/Approved/).first().waitFor();
      const summit = page.getByTestId("queue-item").filter({ hasText: "Summit Valley University" });
      await summit.getByTestId("return-email").click();
      await summit.locator("textarea").fill("Add why Summit Valley's kinesiology program interests you.");
      await summit.getByTestId("confirm-return").click();
      await page.getByRole("radio", { name: "Templates" }).click();
      await page.locator("#tpl").selectOption("thank_you");
      await page.locator("#tpl-subject").fill("Thank you, Coach {{coachLastName}} from {{athleteName}}");
      await page.getByTestId("save-template").click();
      await page.getByText("Template saved for the whole program").waitFor();
      await page.locator("#tpl-body").fill("Coach {{coachLastName}}, thanks {{notAVariable}}");
      await page.getByTestId("save-template").click();
      await page.getByText(/Unknown variable/).waitFor();
    });

    await test("email: athlete sees approved, returned and the coordinator's template", async () => {
      await signIn(page, "athlete");
      await page.goto(`${BASE}/athlete/email`);
      await page.getByTestId("ready-email").filter({ hasText: "Harbor Point University" }).waitFor();
      await page.getByText("Add why Summit Valley's kinesiology program interests you.").waitFor();
      await page.goto(`${BASE}/athlete/email?compose=1`);
      await page.getByRole("button", { name: /Say thanks/ }).click();
      await page.getByTestId("school-picker").getByRole("checkbox", { name: "Bluewater Community College" }).check({ force: true });
      await page.getByTestId("schools-next").click();
      await page.locator("#x-reason").fill("answering my questions about track");
      await page.getByRole("button", { name: "Next", exact: true }).click();
      const subject = await page.getByLabel("Subject").inputValue();
      assert(subject === "Thank you, Coach Marsh from Marcus Reed", `override subject, got "${subject}"`);
    });
    await ctx.close();
  }

  // ---- Season stats and adding schools ---------------------------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await signIn(page, "athlete");

    await test("stats: enter WR season stats and see them on Me", async () => {
      await page.goto(`${BASE}/athlete/me`);
      await page.getByTestId("season-stats-card").getByRole("link").click();
      await page.getByTestId("stats-form").waitFor();
      await page.locator("#stat-rec").fill("41");
      await page.locator("#stat-recYds").fill("688");
      await page.locator("#stat-recTd").fill("7");
      const preview = await page.getByTestId("stats-preview").innerText();
      assert(/41 rec/.test(preview) && /688 yds/.test(preview) && /16\.8 avg/.test(preview), `preview line, got "${preview}"`);
      await page.getByTestId("save-stats").click();
      await page.waitForURL(/\/athlete\/me/);
      const card = await page.getByTestId("season-stats-card").innerText();
      assert(/688/.test(card), "saved stats show on Me");
      await page.goto(`${BASE}/athlete/roadmap`);
      const done = await page.getByTestId("assignment").filter({ hasText: "Update your season statistics" }).getByTestId("assignment-check").getAttribute("aria-checked");
      assert(done === "true", "saving stats checks off the stats assignment");
    });

    // The live lookup reads real athletics sites, so the browser test answers it with a fictional school.
    const FAKE = {
      ok: true, query: "sample tech",
      school: { name: "Sample Tech University", program: "Sample Tech Owls football", division: "FCS", conference: "Example Conference", city: "Sampleton", state: "TX", website: "https://sampletech.example" },
      coaches: [
        { name: "Pat Example", title: "Head Coach", email: "pat@sampletech.example", roles: ["head"] },
        { name: "Jo Sample", title: "Wide Receivers", email: "jo@sampletech.example", roles: ["position"] },
        { name: "Lee Placeholder", title: "Recruiting Coordinator / Safeties", roles: ["recruiting"] },
        { name: "Sam Tester", title: "Offensive Analyst", roles: [] },
      ],
      bestIndex: 1,
      sources: [{ label: "Wikipedia", url: "https://en.wikipedia.org/wiki/Example" }, { label: "Official staff page", url: "https://sampletech.example/sports/football/coaches" }],
      notes: [], candidates: [{ title: "Sample Tech Rams football", label: "Sample Tech Rams" }], checkedAt: "2026-11-29",
    };
    let lookups = [];
    await page.route("**/api/schools/lookup**", (route) => {
      lookups.push(route.request().url());
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(FAKE) });
    });

    await test("schools: type a school, get the WR coach, add it", async () => {
      await page.goto(`${BASE}/athlete/tracker`);
      await page.getByTestId("add-school").click();
      await page.locator("#school-query").fill("sample tech");
      await page.getByTestId("find-school").click();
      await page.getByTestId("school-result").waitFor();
      const url = new URL(lookups[0]);
      assert(url.searchParams.get("q") === "sample tech" && url.searchParams.get("position") === "WR", `sends only school + position, got ${url.search}`);
      assert([...url.searchParams.keys()].sort().join() === "position,q", "no athlete data in the lookup request");
      const picked = page.getByTestId("coach-option").and(page.locator('[aria-checked="true"]'));
      assert((await picked.innerText()).includes("Jo Sample"), "the WR coach is picked by default");
      assert((await page.getByTestId("coach-option").count()) === 3, "staff without a role stay hidden until Show all");
      await page.getByTestId("add-school-confirm").click();
      const coach = page.getByTestId("coach-card");
      await coach.waitFor();
      const text = await coach.innerText();
      assert(text.includes("Jo Sample") && text.includes("jo@sampletech.example") && text.includes("sampletech.example"), "coach + source shown");
      assert(!/Sample contact/.test(text), "real records are not labeled as samples");
      await page.keyboard.press("Escape");
      await page.getByTestId("tracker-list").getByText("Sample Tech University").waitFor();
    });

    await test("schools: duplicates are refused and you can switch coaches", async () => {
      await page.getByTestId("add-school").click();
      await page.locator("#school-query").fill("sample tech");
      await page.getByTestId("find-school").click();
      await page.getByText("Already on your list · open it").click();
      await page.getByText("Other coaches at Sample Tech University").click();
      await page.getByRole("button", { name: "Email them" }).first().click();
      await page.getByText(/Emails will go to/).waitFor();
      await page.keyboard.press("Escape");
    });

    await test("schools: add a school by hand when the lookup can't", async () => {
      await page.getByTestId("add-school").click();
      await page.getByTestId("manual-school").click();
      await page.locator("#ms-school").fill("Example Valley College");
      await page.getByRole("radio", { name: "D3" }).click();
      await page.locator("#ms-coach").fill("Riley Example");
      await page.locator("#ms-title").fill("Wide Receivers Coach");
      await page.locator("#ms-email").fill("not-an-email");
      await page.getByTestId("manual-save").click();
      await page.getByText("That email doesn't look right.").waitFor();
      await page.locator("#ms-email").fill("riley@examplevalley.example");
      await page.getByTestId("manual-save").click();
      const text = await page.getByTestId("coach-card").innerText();
      assert(text.includes("Riley Example") && /Added by hand/.test(text), "manual record saved and labeled");
    });

    await test("email: introduce yourself to a school you just added", async () => {
      await page.getByTestId("write-email").click();
      await page.getByTestId("draft-card").waitFor();
      await page.getByTestId("why-picker").getByTestId("why-fit").click();
      const body = await page.getByLabel("Message").inputValue();
      assert(body.startsWith("Coach Example,"), `greeting, got "${body.slice(0, 30)}"`);
      assert(body.includes("Example Valley College") && /my game fits NCAA Division III football/.test(body), "school + picked reason in the email");
      await page.getByTestId("approve-draft").click();
      await page.getByTestId("email-done").waitFor();
    });
    await ctx.close();
  }

  // ---- Coach tools reach the team -------------------------------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await signIn(page, "coordinator");

    await test("coach tools: post an assignment, announcement, notification, camp and resource", async () => {
      await page.goto(`${BASE}/coordinator/assignments`);
      await page.getByTestId("new-assignment").click();
      await page.locator("#as-title").fill("Send film to 5 coaches");
      await page.locator("#as-desc").fill("Use the Email tab.");
      await page.getByTestId("save-assignment").click();
      await page.getByTestId("assignment-list").getByText("Send film to 5 coaches").waitFor();

      await page.goto(`${BASE}/coordinator/announcements`);
      await page.locator("#an-title").fill("Camp season is here");
      await page.locator("#an-body").fill("Check the Camps page this week.");
      await page.getByTestId("post-announcement").click();
      await page.getByTestId("announcement-list").getByText("Camp season is here").waitFor();

      await page.goto(`${BASE}/coordinator/notifications`);
      await page.locator("#nt-title").fill("Lift moved to 3:30");
      await page.getByRole("button", { name: "Pick players" }).click();
      await page.getByLabel(/Marcus Reed/).check();
      await page.getByTestId("send-notification").click();
      await page.getByText("Sent to 1 athlete").first().waitFor();

      await page.goto(`${BASE}/coordinator/camps`);
      await page.getByTestId("new-camp").click();
      await page.locator("#cp-name").fill("Test Prospect Camp");
      await page.locator("#cp-host").fill("Sample State");
      await page.locator("#cp-url").fill("https://camps.sample-state.example/prospect");
      await page.getByTestId("save-camp").click();
      await page.getByText("Test Prospect Camp").first().waitFor();

      await page.goto(`${BASE}/coordinator/resources`);
      await page.locator("#rs-title").fill("Team recruiting guide");
      await page.locator("#rs-url").fill("https://docs.example.com/guide");
      await page.getByTestId("add-resource").click();
      await page.getByTestId("resource-list").getByText("Team recruiting guide").waitFor();
    });

    await test("athlete gets it: announcement, notification, camp RSVP, resource, film review request", async () => {
      await signIn(page, "athlete");
      await page.getByText("Camp season is here").waitFor();
      await page.goto(`${BASE}/athlete/notifications`);
      await page.getByText("Lift moved to 3:30").first().waitFor();
      await page.goto(`${BASE}/athlete/camps`);
      const card = page.getByTestId("camp-card").filter({ hasText: "Test Prospect Camp" });
      await card.getByTestId("camp-registered").click();
      assert((await card.getByTestId("camp-registered").getAttribute("aria-pressed")) === "true", "registered should be selected");
      await page.goto(`${BASE}/athlete/resources`);
      await page.getByText("Team recruiting guide").waitFor();
      await page.goto(`${BASE}/athlete/highlights`);
      await page.getByTestId("film-url").fill("https://www.hudl.com/video/3/1/abc");
      await page.getByTestId("request-film-review").click();
      await page.getByTestId("film-pending").waitFor();
      await page.goto(`${BASE}/athlete/me`);
      await page.getByTestId("me-more").getByRole("link", { name: "Calendar" }).click();
      await page.waitForURL(/\/athlete\/calendar/);
      await page.getByTestId("agenda").getByText("Test Prospect Camp").first().waitFor();
      await page.getByTestId("agenda").getByText("Send film to 5 coaches").first().waitFor();
    });

    await test("coach sees the RSVP, reviews the film, and the athlete gets the feedback", async () => {
      await signIn(page, "coordinator");
      await page.goto(`${BASE}/coordinator/camps`);
      await page.getByText(/Marcus Reed \(registered\)/).waitFor();
      await page.goto(`${BASE}/coordinator/highlights`);
      await page.getByTestId("film-queue").getByText("Marcus Reed").waitFor();
      await page.getByTestId("review-film").first().click();
      await page.locator("#fr-working").fill("Your speed shows right away.");
      await page.locator("#fr-fix").fill("Put the 70-yard catch first.");
      await page.getByRole("radio", { name: "Ready to send coaches" }).click();
      await page.getByTestId("send-film-feedback").click();
      await page.getByText("All caught up").waitFor();
      await page.goto(`${BASE}/coordinator/reports`);
      await page.getByTestId("report-table").getByText("Marcus Reed").waitFor();
      await page.goto(`${BASE}/coordinator/pipeline`);
      await page.getByTestId("pipeline-players").getByText("Marcus Reed").waitFor();
      await signIn(page, "athlete");
      await page.goto(`${BASE}/athlete/highlights`);
      await page.getByTestId("film-feedback").getByText("Put the 70-yard catch first.").waitFor();
    });
    await ctx.close();
  }

  // ---- Coach sends players to colleges ---------------------------------------------------
  {
    const { ctx, page } = await fresh(browser, { acceptDownloads: true });
    await signIn(page, "coordinator");

    await test("send to colleges: recommend a player to the schools on his list", async () => {
      await page.goto(`${BASE}/coordinator/athletes/a_demo_marcus`);
      await page.getByTestId("recommend-player").click();
      await page.waitForURL(/\/coordinator\/outreach\?player=/);
      await page.getByTestId("select-all-colleges").click();
      await page.getByTestId("trait-leader").click();
      const subject = await page.getByTestId("outreach-subject").innerText();
      assert(/^Coach rec: Marcus Reed \| \d{4} WR/.test(subject), `subject: ${subject}`);
      const body = await page.getByTestId("outreach-body").innerText();
      assert(body.includes("I want to put Marcus Reed on your radar") && body.includes("a leader in our locker room"), "recommendation written from the coach");
      const bcc = await page.getByTestId("open-bcc").getAttribute("href");
      assert(bcc.startsWith("mailto:?bcc=") && bcc.includes("%40"), "one BCC email to every coach");
      assert((await page.getByTestId("outreach-emails").locator("li").count()) > 1, "one email per college too");
      await page.getByTestId("log-outreach").click();
      await page.getByTestId("outreach-history").getByText(/Recommended: Marcus Reed/).waitFor();
    });

    await test("send to colleges: prospect list with an Excel sheet", async () => {
      await page.getByTestId("kind-prospects").click();
      await page.getByTestId("select-shown-players").click();
      await page.getByTestId("select-all-colleges").click();
      const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-sheet").click()]);
      assert(dl.suggestedFilename().endsWith(".xlsx"), dl.suggestedFilename());
      const buf = require("fs").readFileSync(await dl.path());
      assert(buf[0] === 0x50 && buf[1] === 0x4b && buf.includes("xl/worksheets/sheet1.xml"), "a real .xlsx file");
      const subject = await page.getByTestId("outreach-subject").innerText();
      assert(/prospects \| .+ \| 24 players$/.test(subject), `subject: ${subject}`);
      await page.getByTestId("log-outreach").click();
      await page.getByTestId("outreach-history").getByText(/Prospect list/).waitFor();
    });

    await test("send to colleges: the player is told where their info went", async () => {
      await signIn(page, "athlete");
      await page.goto(`${BASE}/athlete/notifications`);
      await page.getByText(/Coach recommended you to/).first().waitFor();
      await page.getByText(/Coach sent your profile to/).first().waitFor();
    });
    await ctx.close();
  }

  // ---- Add to Home Screen walkthrough --------------------------------------------------
  await test("home screen walkthrough: shows on a phone's first visit, Skip remembers, Me brings it back", async () => {
    const { devices } = require("playwright");
    const { ctx, page } = await fresh(browser, { ...devices["iPhone 13"] });
    await page.goto(`${BASE}/`);
    await page.getByTestId("install-prompt").waitFor();
    await page.getByTestId("install-steps-ios").getByText("Add to Home Screen").waitFor();
    await page.getByTestId("install-skip").click();
    await page.reload();
    await page.waitForTimeout(1500);
    assert((await page.getByTestId("install-prompt").count()) === 0, "skipped stays skipped");
    await signIn(page, "athlete");
    await page.goto(`${BASE}/athlete/me`);
    await page.getByRole("button", { name: "Add to Home Screen" }).click();
    await page.getByTestId("install-prompt").waitFor();
    await ctx.close();
    const android = await fresh(browser, { ...devices["Pixel 7"] });
    await android.page.goto(`${BASE}/`);
    await android.page.getByTestId("install-steps-android").waitFor();
    await android.ctx.close();
  });

  // ---- Mobile --------------------------------------------------------------------------
  await test("mobile: five tabs and no horizontal overflow", async () => {
    const { ctx, page } = await fresh(browser, { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true });
    await signIn(page, "athlete");
    const tabs = page.getByTestId("mobile-nav").getByRole("link");
    assert((await tabs.count()) === 5, "five tabs");
    await tabs.filter({ hasText: "Schools" }).click();
    await page.waitForURL(/\/athlete\/tracker/);
    for (const p of ["/athlete", "/athlete/roadmap", "/athlete/tracker", "/athlete/email", "/athlete/email?compose=1", "/athlete/me", "/athlete/profile"]) {
      await page.goto(`${BASE}${p}`);
      await page.locator("main h1").first().waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(overflow <= 1, `${p} overflows horizontally by ${overflow}px`);
    }
    await signIn(page, "new_athlete");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overflow <= 1, `setup overflows by ${overflow}px`);
    await signIn(page, "coordinator");
    for (const p of ["/coordinator", "/coordinator/athletes", "/coordinator/athletes/a_demo_marcus"]) {
      await page.goto(`${BASE}${p}`);
      await page.locator("main h1").first().waitFor();
      const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(o <= 1, `${p} overflows horizontally by ${o}px`);
    }
    await ctx.close();
  });

  await test("no uncaught page errors during the run", async () => {
    assert(pageErrors.length === 0, pageErrors.join("\n"));
  });

  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} end-to-end checks passed`);
  process.exit(failed ? 1 : 0);
})();
