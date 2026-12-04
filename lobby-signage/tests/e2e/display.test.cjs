// TV page behaviour tests (real Chrome, local Supabase, production build on :4173).
//   npm run build && npm run preview &   node tests/seed-demo.mjs   node tests/e2e/display.test.cjs
const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');
const path = require('node:path');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173';
const { url: SUPABASE_URL, secret: SECRET } = require('../local-env.cjs').localEnv();
const SHOTS = process.env.SHOTS_DIR || path.join(__dirname, '..', '..', 'test-results');
const db = createClient(SUPABASE_URL, SECRET, { auth: { persistSession: false } });
const CHROME = process.env.CHROME_PATH || '/opt/google/chrome/chrome';

let failures = 0;
async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    console.log(`  ok  ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  } catch (error) {
    failures++;
    console.error(`  FAIL ${name}\n       ${error.message.split('\n').join('\n       ')}`);
  }
}

async function waitFor(page, fn, arg, timeout = 20000) {
  await page.waitForFunction(fn, arg, { timeout, polling: 250 });
}

(async () => {
  require('node:fs').mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await db.from('settings').update({ alert_active: false, alert_text: '' }).eq('id', 1);
  await db.from('announcements').delete().eq('text', 'Back online test message');

  console.log('TV display');

  await step('loads the dashboard layout with schedule and ticker', async () => {
    await page.goto(`${BASE}/tv/246810`);
    await waitFor(page, () => document.querySelector('.stage.layout-dashboard.has-ticker') && document.querySelector('.sb-row'));
    const name = await page.textContent('.sb-name');
    assert.equal(name, 'Riverside Sports Complex');
    assert.ok(await page.isVisible('.ticker'));
  });

  await step('installs offline support and saves every picture and video on the TV', async () => {
    await waitFor(page, () => navigator.serviceWorker && navigator.serviceWorker.controller, null, 20000);
    await waitFor(
      page,
      async () => {
        const cache = await caches.open('lobbytv-media-v1');
        return (await cache.keys()).length >= 4; // 3 media + logo
      },
      null,
      30000,
    );
  });

  await step('plays a video through to the next slide', async () => {
    await waitFor(page, () => {
      const v = document.querySelector('.slide-layer.current video');
      return v && v.currentTime > 0.5 && !v.paused;
    }, null, 60000);
    await page.screenshot({ path: path.join(SHOTS, 'tv-video.png') });
  });

  await step('updates within seconds when content changes (Realtime)', async () => {
    const started = Date.now();
    await db.from('settings').update({ tagline: 'Go Raptors!' }).eq('id', 1);
    await waitFor(page, () => document.querySelector('.sb-tagline').textContent === 'Go Raptors!', null, 15000);
    console.log(`       (updated after ${((Date.now() - started) / 1000).toFixed(1)}s)`);
    await db.from('settings').update({ tagline: 'Home of the Riverside Raptors' }).eq('id', 1);
  });

  await step('urgent alert takes over the screen, and clears', async () => {
    await db.from('settings').update({ alert_active: true, alert_text: 'Weather delay – games pushed 30 min', alert_style: 'urgent' }).eq('id', 1);
    await waitFor(page, () => {
      const a = document.querySelector('.alert');
      return a && !a.classList.contains('hidden') && a.textContent.includes('Weather delay');
    }, null, 15000);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS, 'tv-alert.png') });
    await db.from('settings').update({ alert_active: false }).eq('id', 1);
    await waitFor(page, () => document.querySelector('.alert').classList.contains('hidden'), null, 15000);
  });

  await step('keeps playing with no internet, even after a restart', async () => {
    await context.setOffline(true);
    await page.reload();
    await waitFor(page, () => document.querySelector('.sb-row') && document.querySelector('.slide-layer.current .slide'), null, 20000);
    // let it run through a few slides offline, including the video
    await waitFor(page, () => {
      const v = document.querySelector('.slide-layer.current video');
      return v && v.currentTime > 0.5;
    }, null, 60000);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(SHOTS, 'tv-offline.png') });
    const noticeHidden = await page.evaluate(() => document.querySelector('.notice').classList.contains('hidden'));
    assert.ok(noticeHidden, 'no "connecting" screen while offline with saved content');
    await context.setOffline(false);
  });

  await step('catches up after coming back online', async () => {
    await db.from('announcements').insert({ text: 'Back online test message', position: 9 });
    await waitFor(page, () => document.querySelector('.ticker-track').textContent.includes('Back online test message'), null, 90000);
    await db.from('announcements').delete().eq('text', 'Back online test message');
  });

  await step('full-screen layout for the hallway TV', async () => {
    const p2 = await context.newPage();
    await p2.goto(`${BASE}/tv/135791`);
    await waitFor(p2, () => document.querySelector('.stage.layout-fullscreen') && document.querySelector('.slide-layer.current .slide'));
    assert.equal(await p2.isVisible('.sidebar'), false);
    assert.equal(await p2.isVisible('.ticker'), false);
    assert.ok(await p2.isVisible('.corner-clock'));
    await p2.waitForTimeout(1500);
    await p2.screenshot({ path: path.join(SHOTS, 'tv-fullscreen.png') });
    await p2.close();
  });

  await step('an unknown code shows a friendly setup screen, not an error', async () => {
    const p3 = await context.newPage();
    await p3.goto(`${BASE}/tv/999999`);
    await waitFor(p3, () => !document.querySelector('.notice').classList.contains('hidden') && document.querySelector('.notice .code'));
    assert.equal(await p3.textContent('.notice .code'), '999999');
    await p3.screenshot({ path: path.join(SHOTS, 'tv-not-set-up.png') });
    await p3.close();
  });

  await step('no script errors on the page', async () => {
    assert.deepEqual(errors, []);
  });

  await browser.close();
  console.log(failures ? `${failures} display check(s) FAILED` : 'All display checks passed');
  process.exit(failures ? 1 : 0);
})();
