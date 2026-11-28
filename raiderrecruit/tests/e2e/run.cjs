/**
 * End-to-end browser tests for RaiderRecruit Phase 1.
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

async function signIn(page, account) {
  await page.goto(`${BASE}/`);
  await page.getByTestId(`demo-${account}`).click();
  await page.waitForURL(/\/(athlete|coordinator|onboarding)/);
}

const ATHLETE_PAGES = ["/athlete", "/athlete/roadmap", "/athlete/profile", "/athlete/colleges", "/athlete/tracker", "/athlete/email", "/athlete/highlights", "/athlete/social", "/athlete/camps", "/athlete/calendar", "/athlete/eligibility", "/athlete/resources", "/athlete/notifications", "/athlete/settings"];
const COORD_PAGES = ["/coordinator", "/coordinator/athletes", "/coordinator/pipeline", "/coordinator/assignments", "/coordinator/announcements", "/coordinator/notifications", "/coordinator/colleges", "/coordinator/email", "/coordinator/highlights", "/coordinator/camps", "/coordinator/resources", "/coordinator/reports", "/coordinator/settings"];

(async () => {
  const browser = await chromium.launch();

  await test("login screen shows labeled demonstration access and disabled school sign-in", async () => {
    const { ctx, page } = await fresh(browser);
    await page.goto(`${BASE}/`);
    assert(await page.getByText("Demonstration access").isVisible(), "demo access label missing");
    assert(await page.getByRole("button", { name: /Sign in with school account/ }).isDisabled(), "school sign-in should be disabled");
    assert((await page.getByTestId(/^demo-/).count()) === 3, "expected three demo accounts");
    await ctx.close();
  });

  await test("signed-out visitors are sent to sign-in", async () => {
    const { ctx, page } = await fresh(browser);
    await page.goto(`${BASE}/athlete/profile`);
    await page.waitForURL(`${BASE}/`);
    await ctx.close();
  });

  // ---- Student-athlete -----------------------------------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await signIn(page, "athlete");

    await test("student dashboard leads with What You Need To Do Next", async () => {
      assert(page.url().endsWith("/athlete"), `landed on ${page.url()}`);
      await page.getByText("What You Need To Do Next").waitFor();
      const items = await page.getByTestId("next-actions").locator("li").count();
      assert(items >= 3, `expected next actions, got ${items}`);
      assert(await page.getByTestId("demo-strip").isVisible(), "demo mode strip missing");
      const first = await page.getByTestId("next-actions").locator("li").first().innerText();
      assert(/Prairie Ridge/.test(first) && /overdue/i.test(first), "overdue follow-up should be first");
    });

    await test("every athlete navigation destination renders", async () => {
      for (const p of ATHLETE_PAGES) {
        const res = await page.goto(`${BASE}${p}`);
        assert(res && res.ok(), `${p} returned ${res && res.status()}`);
        await page.locator("main h1").first().waitFor();
      }
    });

    await test("profile edit validates, saves, persists after reload and updates next actions", async () => {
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
      await page.getByText("What You Need To Do Next").waitFor();
      assert((await page.getByText("Add your Hudl profile link").count()) === 0, "Hudl action should disappear");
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

    await test("tracker switches list, table and pipeline views and deep-links a contact", async () => {
      await page.goto(`${BASE}/athlete/tracker`);
      await page.getByTestId("tracker-list").waitFor();
      await page.getByRole("radio", { name: "Table" }).click();
      await page.getByTestId("tracker-table").waitFor();
      await page.getByRole("radio", { name: "Pipeline" }).click();
      await page.getByTestId("tracker-pipeline").waitFor();
      await page.getByRole("button", { name: /Cedar Plains College/ }).first().click();
      await page.getByText("Communication history").waitFor();
      assert(page.url().includes("contact="), "contact should be in the URL");
      await page.keyboard.press("Escape");
    });

    await test("theme toggle switches to dark and persists", async () => {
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

  // ---- New athlete onboarding → coordinator visibility --------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await test("new athlete onboarding validates, saves each step, and completes", async () => {
      await signIn(page, "new_athlete");
      assert(page.url().endsWith("/onboarding"), "new athlete should start at onboarding");
      await page.getByTestId("onboarding-continue").click();
      await page.getByText("First name is required.").waitFor();
      await page.locator("#ob-b-firstName").fill("Jordan");
      await page.locator("#ob-b-lastName").fill("Testcase");
      await page.locator("#ob-b-gradYear").selectOption({ index: 2 });
      await page.locator("#ob-b-primaryPosition").selectOption("LB" === "LB" ? "ILB" : "ILB");
      await page.getByTestId("onboarding-continue").click();
      await page.getByText("Athletic information", { exact: true }).waitFor();
      await page.getByTestId("onboarding-skip").click();
      await page.getByRole("heading", { name: "Academic information" }).waitFor();
      await page.locator("#ob-ac-gpa").fill("4.5");
      await page.getByTestId("onboarding-continue").click();
      await page.getByText(/can't be higher than 4/).waitFor();
      await page.locator("#ob-ac-gpa").fill("3.4");
      await page.getByTestId("onboarding-continue").click();
      await page.getByRole("heading", { name: "Recruiting information" }).waitFor();
      // Leave mid-step and come back: progress and draft survive a reload.
      await page.locator("#ob-r-goals").fill("Play at a school with a strong engineering program.");
      await page.reload();
      await page.getByRole("heading", { name: "Recruiting information" }).waitFor();
      assert((await page.locator("#ob-r-goals").inputValue()).includes("engineering"), "draft should persist");
      await page.getByTestId("onboarding-continue").click();
      await page.getByRole("heading", { name: "Review and finish" }).waitFor();
      await page.getByTestId("onboarding-finish").click();
      await page.waitForURL(`${BASE}/athlete`);
      await page.getByRole("heading", { name: /Jordan/ }).waitFor();
    });

    await test("coordinator sees the newly onboarded athlete and a roster notification", async () => {
      await page.goto(`${BASE}/`);
      await page.getByRole("button", { name: /Recruiting Coordinator/ }).click();
      await page.waitForURL(/\/coordinator/);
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

    await test("every coordinator navigation destination renders", async () => {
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

    await test("notification composer previews recipients without sending", async () => {
      await page.goto(`${BASE}/coordinator/notifications`);
      await page.getByRole("radio", { name: "Send to athletes" }).click();
      const all = Number(await page.getByTestId("recipient-count").innerText());
      await page.locator("#aud").selectOption("inactive");
      const inactive = Number(await page.getByTestId("recipient-count").innerText());
      assert(all === 24 && inactive === 4, `recipient counts ${all}/${inactive}`);
      assert(await page.getByRole("button", { name: "Review and send" }).isDisabled(), "send must be disabled");
    });

    await test("coordinators cannot open the athlete console", async () => {
      await page.goto(`${BASE}/athlete`);
      await page.getByTestId("access-denied").waitFor();
    });

    await test("reset demo data restores the original dataset", async () => {
      await page.goto(`${BASE}/coordinator/settings`);
      await page.getByTestId("reset-demo").click();
      await page.getByTestId("confirm-reset").click();
      await page.goto(`${BASE}/coordinator/athletes`);
      await page.getByTestId("athletes-table").waitFor();
      assert((await page.getByText("Jordan Testcase").count()) === 0, "reset should remove onboarding changes");
    });
    await ctx.close();
  }

  // ---- Email Center workflow (one browser, both roles) -------------------------------
  {
    const { ctx, page } = await fresh(browser);
    await signIn(page, "athlete");

    await test("email: overdue follow-up opens a pre-filled, personalized draft", async () => {
      await page.getByRole("link", { name: /Write follow-up/ }).first().click();
      await page.getByTestId("draft-card").first().waitFor();
      const body = await page.getByTestId("draft-card").first().locator("textarea").inputValue();
      assert(body.startsWith("Coach Whitfield,"), "greeting should use the coach's last name");
      assert(body.includes("Prairie Ridge University"), "body should name the school");
      assert(!body.includes("{{"), "no unfilled placeholders");
    });

    await test("email: reviewed follow-up is prepared, logged as sent, and clears the overdue action", async () => {
      await page.getByTestId("approve-draft").first().check();
      await page.getByTestId("prepare-emails").click();
      await page.getByTestId("outbox").waitFor();
      const ready = page.getByTestId("ready-email").filter({ hasText: "Prairie Ridge University" });
      await ready.getByTestId("mark-sent").click();
      await ready.getByTestId("confirm-sent").click();
      await page.getByText(/Follow-up reminder set/).waitFor();
      await page.goto(`${BASE}/athlete`);
      await page.getByText("What You Need To Do Next").waitFor();
      const first = await page.getByTestId("next-actions").locator("li").first().innerText();
      assert(!/Prairie Ridge/.test(first), "Prairie Ridge follow-up should no longer be first");
      await page.goto(`${BASE}/athlete/tracker?contact=`);
      await page.getByRole("button", { name: /Prairie Ridge University/ }).first().click();
      await page.getByText(/Follow-up email: "Following up/).waitFor();
      await page.keyboard.press("Escape");
    });

    await test("email: duplicates are blocked and introductions need coordinator approval", async () => {
      await page.goto(`${BASE}/athlete/email`);
      await page.getByTestId("template-select").selectOption("intro");
      const picker = page.getByTestId("school-picker");
      assert(await picker.getByRole("checkbox", { name: "Ironwood State University" }).isDisabled(), "recent intro should be blocked");
      await picker.getByRole("checkbox", { name: "Harbor Point University" }).check();
      await picker.getByRole("checkbox", { name: "Summit Valley University" }).check();
      assert((await page.getByTestId("draft-card").count()) === 2, "one draft per school");
      const bodies = await page.getByTestId("draft-card").locator("textarea").evaluateAll((els) => els.map((el) => el.value));
      assert(bodies[0] !== bodies[1] && bodies.some((b) => b.includes("Harbor Point")) && bodies.some((b) => b.includes("Summit Valley")), "each email personalized");
      await page.getByRole("button", { name: "Review all" }).click();
      await page.getByTestId("prepare-emails").click();
      await page.getByText("Waiting for coordinator approval").waitFor();
    });

    await test("email: coordinator approves from the queue and edits a template", async () => {
      await page.goto(`${BASE}/`);
      await page.getByRole("button", { name: /Recruiting Coordinator/ }).click();
      await page.waitForURL(/\/coordinator/);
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
      await page.locator("#tpl-subject").fill("Thank you, Coach {{coachLastName}} — {{athleteName}}");
      await page.getByTestId("save-template").click();
      await page.getByText("Template saved for the whole program").waitFor();
      await page.locator("#tpl-body").fill("Coach {{coachLastName}}, thanks {{notAVariable}}");
      await page.getByTestId("save-template").click();
      await page.getByText(/Unknown variable/).waitFor();
    });

    await test("email: athlete sees approved, returned and customized results", async () => {
      await page.goto(`${BASE}/`);
      await page.getByTestId("demo-athlete").click();
      await page.waitForURL(/\/athlete/);
      await page.goto(`${BASE}/athlete/email?tab=outbox`);
      await page.getByTestId("ready-email").filter({ hasText: "Harbor Point University" }).waitFor();
      await page.getByText("Add why Summit Valley's kinesiology program interests you.").waitFor();
      await page.goto(`${BASE}/athlete/email?tab=templates`);
      await page.getByText("Customized by your coordinator").waitFor();
    });
    await ctx.close();
  }

  // ---- Mobile --------------------------------------------------------------------------
  await test("mobile: bottom navigation, More menu, and no horizontal overflow", async () => {
    const { ctx, page } = await fresh(browser, { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true });
    await signIn(page, "athlete");
    await page.getByTestId("mobile-nav").waitFor();
    await page.getByTestId("mobile-nav").getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Camp Finder" }).click();
    await page.waitForURL(/\/athlete\/camps/);
    for (const p of ["/athlete", "/athlete/profile", "/athlete/tracker", "/athlete/roadmap", "/onboarding"]) {
      await page.goto(`${BASE}${p}`);
      await page.locator("main h1").first().waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(overflow <= 1, `${p} overflows horizontally by ${overflow}px`);
    }
    await signIn(page, "coordinator");
    for (const p of ["/coordinator", "/coordinator/athletes", "/coordinator/athletes/a_demo_marcus"]) {
      await page.goto(`${BASE}${p}`);
      await page.locator("main h1").first().waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(overflow <= 1, `${p} overflows horizontally by ${overflow}px`);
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
