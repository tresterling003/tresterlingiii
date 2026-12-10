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
  const POWER_RESET = { tv_hours_on: false, tv_on_time: '06:30', tv_off_time: '22:00', tv_days: '1111111', tv_power_override: '', tv_override_at: null, tv_override_until: null };
  await db.from('settings').update({ alert_active: false, alert_text: '', ...POWER_RESET }).eq('id', 1);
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
    await waitFor(
      page,
      () => {
        const v = document.querySelector('.slide-layer.current video');
        return v && v.currentTime > 0.5 && !v.paused;
      },
      null,
      60000,
    );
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
    await waitFor(
      page,
      () => {
        const a = document.querySelector('.alert');
        return a && !a.classList.contains('hidden') && a.textContent.includes('Weather delay');
      },
      null,
      15000,
    );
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
    await waitFor(
      page,
      () => {
        const v = document.querySelector('.slide-layer.current video');
        return v && v.currentTime > 0.5;
      },
      null,
      60000,
    );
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

  await step('clock box: weather in the panel, then moved onto the pictures and restyled', async () => {
    // A stand-in for the weather service, so the test doesn't depend on the internet.
    await context.route('https://api.weather.gov/**', (route) => {
      const url = route.request().url();
      const body = url.includes('/points/')
        ? {
            properties: {
              forecastHourly: 'https://api.weather.gov/gridpoints/FWD/89,104/forecast/hourly',
              relativeLocation: { properties: { city: 'Dallas', state: 'TX' } },
            },
          }
        : {
            properties: {
              periods: [
                {
                  startTime: new Date(Date.now() - 600000).toISOString(),
                  endTime: new Date(Date.now() + 3000000).toISOString(),
                  isDaytime: true,
                  temperature: 48,
                  temperatureUnit: 'F',
                  shortForecast: 'Mostly Clear',
                },
              ],
            },
          };
      return route.fulfill({
        status: 200,
        contentType: 'application/geo+json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(body),
      });
    });
    try {
      await db
        .from('settings')
        .update({ weather_lat: 32.7767, weather_lon: -96.797, weather_place: 'Dallas, TX', clock_position: 'panel' })
        .eq('id', 1);
      await waitFor(page, () => {
        const w = document.querySelector('.sb-weather');
        return w && !w.classList.contains('hidden') && /48°/.test(w.textContent) && /Mostly Clear/.test(w.textContent);
      });
      assert.equal(await page.isVisible('.clock-box'), false, 'no box on the pictures while it is in the panel');

      await db
        .from('settings')
        .update({
          clock_position: 'bottom-left',
          clock_arrangement: 'stack',
          clock_size: 'large',
          clock_bg_color: '#FFFFFF',
          clock_bg_opacity: 80,
          clock_text_color: '#0B1F3A',
          clock_shape: 'pill',
          panel_side: 'left',
        })
        .eq('id', 1);
      await waitFor(page, () => document.querySelector('.stage.panel-left .clock-box.at-bottom-left.arr-stack.size-large.shape-pill:not(.hidden)'));
      assert.equal(await page.isVisible('.sb-clock'), false, 'the panel gives the clock space to the schedule');
      const box = await page.evaluate(() => {
        const el = document.querySelector('.clock-box');
        const area = document.querySelector('.media-area').getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          text: el.textContent,
          bg: cs.backgroundColor,
          color: cs.color,
          inside: r.left >= area.left && r.bottom <= area.bottom && r.right <= area.right,
          areaLeft: area.left,
        };
      });
      assert.match(box.text, /48°/);
      assert.match(box.text, /Mostly Clear/);
      assert.match(box.text, /(AM|PM)/);
      assert.equal(box.bg, 'rgba(255, 255, 255, 0.8)');
      assert.equal(box.color, 'rgb(11, 31, 58)');
      assert.ok(box.inside, 'the box sits inside the picture area');
      assert.equal(box.areaLeft, 528, 'pictures move right when the panel is on the left');
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(SHOTS, 'tv-clock-box.png') });

      await db.from('settings').update({ clock_show_time: false, clock_show_date: false, clock_show_weather: false }).eq('id', 1);
      await waitFor(page, () => document.querySelector('.clock-box.hidden'));
    } finally {
      await db
        .from('settings')
        .update({
          clock_show_time: true,
          clock_show_date: true,
          clock_show_weather: true,
          clock_position: 'panel',
          clock_arrangement: 'row',
          clock_size: 'medium',
          clock_bg_color: '#000000',
          clock_bg_opacity: 60,
          clock_text_color: '#FFFFFF',
          clock_shape: 'rounded',
          panel_side: 'right',
          weather_lat: null,
          weather_lon: null,
          weather_place: '',
        })
        .eq('id', 1);
      await context.unroute('https://api.weather.gov/**');
    }
    await waitFor(page, () => document.querySelector('.stage:not(.panel-left)') && !document.querySelector('.sb-clock').classList.contains('hidden'));
  });

  await step('full-screen layout for the hallway TV', async () => {
    const p2 = await context.newPage();
    await p2.goto(`${BASE}/tv/135791`);
    await waitFor(p2, () => document.querySelector('.stage.layout-fullscreen') && document.querySelector('.slide-layer.current .slide'));
    assert.equal(await p2.isVisible('.sidebar'), false);
    assert.equal(await p2.isVisible('.ticker'), false);
    assert.ok(await p2.isVisible('.clock-box.at-top-right'), 'the clock box shows at the top right');
    assert.match(await p2.textContent('.clock-box'), /(AM|PM)/);
    await p2.waitForTimeout(1500);
    await p2.screenshot({ path: path.join(SHOTS, 'tv-fullscreen.png') });
    await p2.close();
  });

  await step('text on top: typewriter words, a ticker and end credits play over a slide', async () => {
    const { data: playlist } = await db.from('playlists').insert({ name: 'E2E Layers' }).select().single();
    const { data: screen } = await db
      .from('screens')
      .insert({ name: 'E2E Layers TV', playlist_id: playlist.id, layout: 'fullscreen' })
      .select()
      .single();
    const layers = [
      { id: 'a', text: 'E2E BIG WORDS', style: 'headline', anim: 'type', pos: 'ml', size: 100, delay: 0, box: 'none' },
      { id: 'b', text: 'Go Raiders  ·  Pack the gym', style: 'text', anim: 'ticker', pos: 'bc', size: 100, delay: 0, box: 'solid' },
      {
        id: 'c',
        text: 'Varsity:\nJordan Smith\nAlex Johnson\n\nCoaches:\nCoach Lee',
        style: 'credits',
        anim: 'credits',
        pos: 'mr',
        size: 100,
        delay: 0.5,
        box: 'none',
      },
      { id: 'd', text: 'Liquid', style: 'title', anim: 'liquid', pos: 'tc', size: 100, delay: 0, box: 'none' },
    ];
    await db.from('playlist_items').insert({
      playlist_id: playlist.id,
      kind: 'text',
      position: 0,
      title: 'E2E Layers',
      template: 'bigtype',
      duration_seconds: 20,
      design: { layers },
    });
    const p4 = await context.newPage();
    try {
      await p4.goto(`${BASE}/tv/${screen.code}`);
      // The liquid morph starts warped (an SVG filter)...
      await waitFor(p4, () => {
        const go = document.querySelector('.slide-layer.current .tl.go');
        return go && Array.from(go.querySelectorAll('.tl-box')).some((b) => b.style.filter.indexOf('url(') >= 0);
      });
      // Typewriter: one span per letter, all shown by the end.
      const letters = await p4.locator('.slide-layer.current .tl-c').count();
      assert.equal(letters, 'E2E BIG WORDS'.replace(/ /g, '').length + 2, 'a span per letter and space');
      // The ticker and the credits are moving.
      await waitFor(p4, () => {
        const track = document.querySelector('.slide-layer.current .tl-ticker-track');
        const roll = document.querySelector('.slide-layer.current .tl-roll-inner');
        return (
          track && roll && track.getAnimations().some((a) => a.playState === 'running') && roll.getAnimations().some((a) => a.playState === 'running')
        );
      });
      const x1 = await p4.evaluate(() => document.querySelector('.slide-layer.current .tl-ticker-track').getBoundingClientRect().left);
      await p4.waitForTimeout(800);
      const x2 = await p4.evaluate(() => document.querySelector('.slide-layer.current .tl-ticker-track').getBoundingClientRect().left);
      assert.ok(x2 < x1, `ticker moves left (${x1} -> ${x2})`);
      assert.equal(await p4.locator('.slide-layer.current .tl-roll-head').count(), 2);
      // ...then settles, and the filter is taken off so the words are sharp.
      await waitFor(p4, () => Array.from(document.querySelectorAll('.slide-layer.current .tl-box')).every((b) => !b.style.filter), null, 8000);
      await p4.screenshot({ path: path.join(SHOTS, 'tv-text-on-top.png') });
    } finally {
      await p4.close();
      await db.from('screens').delete().eq('id', screen.id);
      await db.from('playlists').delete().eq('id', playlist.id);
    }
  });

  await step('game day: a records board, a QR code, the live score box and a tornado warning', async () => {
    const { data: playlist } = await db.from('playlists').insert({ name: 'E2E Game Day' }).select().single();
    const { data: screen } = await db
      .from('screens')
      .insert({ name: 'E2E Game Day TV', playlist_id: playlist.id, layout: 'fullscreen' })
      .select()
      .single();
    const rows = Array.from({ length: 24 }, (_, i) => [`Event ${i + 1}`, `${10 + i}.41`, 'J. Smith', String(2000 + i)]);
    await db.from('playlist_items').insert({
      playlist_id: playlist.id,
      kind: 'text',
      position: 0,
      title: 'E2E School Records',
      template: 'records',
      duration_seconds: 30,
      design: {
        columns: ['Event', 'Record', 'Name', 'Year'],
        rows,
        layers: [
          {
            id: 'q',
            text: 'https://raiders.example.com/records\nScan for all records',
            style: 'qr',
            anim: 'zoom',
            pos: 'br',
            size: 100,
            delay: 0,
            box: 'none',
          },
        ],
      },
    });
    const scoreBefore = (await db.from('scoreboard').select('*').eq('id', 1).single()).data;
    const settingsBefore = (await db.from('settings').select('weather_lat, weather_lon, weather_place, weather_alerts').eq('id', 1).single()).data;
    // A stand-in for the National Weather Service: a tornado warning for the school's area.
    const soon = (min) => new Date(Date.now() + min * 60000).toISOString();
    const warning = {
      properties: {
        id: 'urn:e2e-tornado',
        event: 'Tornado Warning',
        status: 'Actual',
        messageType: 'Alert',
        severity: 'Extreme',
        areaDesc: 'Dallas, TX',
        expires: soon(30),
        ends: soon(30),
        instruction: 'TAKE COVER NOW! Move to an interior room on the lowest floor of a sturdy building.',
      },
    };
    let tornado = false;
    await context.route('https://api.weather.gov/**', (route) =>
      route.request().url().includes('/alerts/active')
        ? route.fulfill({
            status: 200,
            contentType: 'application/geo+json',
            headers: { 'access-control-allow-origin': '*' },
            body: JSON.stringify({ type: 'FeatureCollection', features: tornado ? [warning] : [] }),
          })
        : route.fulfill({ status: 404, body: '' }),
    );
    const p5 = await context.newPage();
    try {
      await db
        .from('settings')
        .update({ weather_lat: 32.7767, weather_lon: -96.797, weather_place: 'Dallas, TX', weather_alerts: 'warnings' })
        .eq('id', 1);
      await db
        .from('scoreboard')
        .update({
          active: true,
          sport: 'basketball',
          home_name: 'E2E Raiders',
          away_name: 'Wildcats',
          home_score: 52,
          away_score: 48,
          period: '4th Q',
          display: 'corner',
        })
        .eq('id', 1);
      await p5.goto(`${BASE}/tv/${screen.code}`);
      // Records board: every row, a header, and a long list scrolls by itself.
      await waitFor(
        p5,
        () =>
          document.querySelectorAll('.slide-layer.current .ts-rb-table .ts-rb-row').length === 24 &&
          document.querySelector('.slide-layer.current .ts-rb-th'),
      );
      await waitFor(p5, () => document.querySelector('.slide-layer.current .ts-rb-view.is-scrolling'));
      // QR code: a real code (an SVG) with its caption.
      await waitFor(
        p5,
        () =>
          document.querySelector('.slide-layer.current .tl-qr-card svg') &&
          /Scan for all records/.test(document.querySelector('.tl-qr-caption').textContent),
      );
      // The live score box sits on top of the slides.
      await waitFor(p5, () => {
        const bug = document.querySelector('.score-bug');
        return (
          bug &&
          !bug.classList.contains('hidden') &&
          /E2E Raiders/.test(bug.textContent) &&
          /52/.test(bug.textContent) &&
          /4th Q/.test(bug.textContent)
        );
      });
      await p5.waitForTimeout(1200);
      await p5.screenshot({ path: path.join(SHOTS, 'tv-game-day.png') });
      // A new basket shows up by itself.
      await db.from('scoreboard').update({ home_score: 55 }).eq('id', 1);
      await waitFor(p5, () => /55/.test(document.querySelector('.score-bug').textContent));
      // A tornado warning covers the whole screen (checked every few minutes; a reload checks now).
      tornado = true;
      await p5.reload();
      await waitFor(p5, () => {
        const t = document.querySelector('.wx-takeover');
        return t && !t.classList.contains('hidden') && /Tornado Warning/i.test(t.textContent) && /TAKE COVER/i.test(t.textContent);
      });
      await p5.waitForTimeout(1200);
      await p5.screenshot({ path: path.join(SHOTS, 'tv-tornado.png') });
      // Turning the score off takes the box away.
      await db.from('scoreboard').update({ active: false }).eq('id', 1);
      await waitFor(p5, () => document.querySelector('.score-bug').classList.contains('hidden'));
    } finally {
      await p5.close();
      await context.unroute('https://api.weather.gov/**');
      const { id: _id, updated_at: _u, ...score } = scoreBefore;
      await db.from('scoreboard').update(score).eq('id', 1);
      await db.from('settings').update(settingsBefore).eq('id', 1);
      await db.from('screens').delete().eq('id', screen.id);
      await db.from('playlists').delete().eq('id', playlist.id);
    }
  });

  await step('an unknown code shows a friendly setup screen, not an error', async () => {
    const p3 = await context.newPage();
    await p3.goto(`${BASE}/tv/999999`);
    await waitFor(p3, () => !document.querySelector('.notice').classList.contains('hidden') && document.querySelector('.notice .code'));
    assert.equal(await p3.textContent('.notice .code'), '999999');
    await p3.screenshot({ path: path.join(SHOTS, 'tv-not-set-up.png') });
    await p3.close();
  });

  await step('in a normal browser: a hint to click for full screen, which then hides', async () => {
    // A window smaller than the screen, like Chrome with its address bar showing.
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, screen: { width: 1920, height: 1080 } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`${BASE}/tv/246810`);
    await p.locator('.fs-hint:not(.hidden)').waitFor({ timeout: 10000 });
    assert.match(await p.textContent('.fs-hint'), /Click anywhere/);
    assert.match(await p.textContent('.fs-hint'), /F11/);
    await p.screenshot({ path: path.join(SHOTS, 'tv-fullscreen-hint.png') });
    await p.mouse.click(640, 360);
    await p.locator('.fs-hint.hidden').waitFor({ state: 'attached' });
    await p.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 5000 }).catch(() => undefined);

    // The page remembers its code: /tv/ goes straight back to this screen.
    await p.goto(`${BASE}/tv/`);
    await p.waitForURL(/\/tv\/246810$/);
    await p.goto(`${BASE}/tv/?change=1`);
    assert.equal(await p.inputValue('.code-entry input'), '246810');

    const manifest = await (await p.request.get(`${BASE}/tv/manifest.webmanifest`)).json();
    assert.equal(manifest.start_url, '/tv/');
    assert.equal(manifest.scope, '/tv/');
    assert.equal(manifest.display, 'fullscreen');
    assert.equal(await p.getAttribute('link[rel=manifest]', 'href'), '/tv/manifest.webmanifest');
    await ctx.close();
  });

  await step('no full-screen hint in the Fire TV app or the admin preview', async () => {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      screen: { width: 1920, height: 1080 },
      userAgent: 'Mozilla/5.0 (Linux; Android 9; AFTSS) AppleWebKit/537.36 Chrome/120 Safari/537.36 LobbyTV/1.0.0',
    });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/tv/246810`);
    await p.waitForSelector('.sb-name');
    await p.waitForTimeout(2500);
    assert.equal(await p.locator('.fs-hint:not(.hidden)').count(), 0, 'hint showed in the Fire TV app');
    await p.goto(`${BASE}/tv/246810?preview=1`);
    await p.waitForSelector('.sb-name');
    await p.waitForTimeout(2500);
    assert.equal(await p.locator('.fs-hint').count(), 0, 'hint showed in the preview');
    await ctx.close();
  });

  await step('TV power hours: goes dark, tells the Fire TV app when to wake, an alert turns it on', async () => {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      userAgent: 'Mozilla/5.0 (Linux; Android 9; AFTSS) AppleWebKit/537.36 Chrome/120 Safari/537.36 LobbyTV/1.1',
    });
    // Stand-in for the app's bridge: remember what the page tells it.
    await ctx.addInitScript(() => {
      window.__power = [];
      window.LobbyTVApp = { power: (on, at) => window.__power.push([on, at]) };
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const last = () => p.evaluate(() => window.__power[window.__power.length - 1] || null);
    try {
      await p.goto(`${BASE}/tv/246810`);
      await p.waitForSelector('.sb-name');
      await waitFor(p, () => window.__power.length > 0);
      assert.deepEqual(await last(), [true, '0']);
      assert.equal(await p.locator('.power-off:not(.hidden)').count(), 0);

      const until = Date.now() + 60 * 60_000;
      await db
        .from('settings')
        .update({ tv_power_override: 'off', tv_override_at: new Date().toISOString(), tv_override_until: new Date(until).toISOString() })
        .eq('id', 1);
      await p.locator('.power-off:not(.hidden)').waitFor({ timeout: 15000 });
      const [on, at] = await last();
      assert.equal(on, false);
      assert.ok(Math.abs(Number(at) - until) < 5000, `wake time ${at} should be about ${until}`);
      await p.screenshot({ path: path.join(SHOTS, 'tv-power-off.png') });

      // An urgent alert turns the TVs on, even when they were turned off.
      await db.from('settings').update({ alert_active: true, alert_text: 'Shelter in place' }).eq('id', 1);
      await waitFor(p, () => document.querySelector('.power-off').classList.contains('hidden') && !document.querySelector('.alert').classList.contains('hidden'), null, 15000);
      assert.deepEqual(await last(), [true, '0']);
      await db.from('settings').update({ alert_active: false, alert_text: '' }).eq('id', 1);
      await p.locator('.power-off:not(.hidden)').waitFor({ timeout: 15000 });

      // Usual times: on from midnight to 12:01 AM only, so it's off now and wakes tomorrow at midnight.
      await db
        .from('settings')
        .update({ tv_power_override: '', tv_override_until: null, tv_hours_on: true, tv_on_time: '00:00', tv_off_time: '00:01' })
        .eq('id', 1);
      await waitFor(
        p,
        (before) => {
          const e = window.__power[window.__power.length - 1];
          return e && e[0] === false && e[1] !== '0' && e[1] !== before;
        },
        String(at),
        15000,
      );
      const wake = Number((await last())[1]);
      const local = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(wake));
      assert.match(local, /^(00|24):00$/, `wakes at local midnight, got ${local}`);
      assert.ok(wake > Date.now() && wake - Date.now() <= 24 * 60 * 60_000);

      // Back to always on: the slides come back.
      await db.from('settings').update(POWER_RESET).eq('id', 1);
      await waitFor(p, () => document.querySelector('.power-off').classList.contains('hidden'), null, 15000);
      assert.deepEqual(await last(), [true, '0']);
      await p.waitForSelector('.slide-layer.current');
    } finally {
      await db.from('settings').update({ alert_active: false, alert_text: '', ...POWER_RESET }).eq('id', 1);
      await ctx.close();
    }
  });

  await step('no script errors on the page', async () => {
    assert.deepEqual(errors, []);
  });

  await browser.close();
  console.log(failures ? `${failures} display check(s) FAILED` : 'All display checks passed');
  process.exit(failures ? 1 : 0);
})();
