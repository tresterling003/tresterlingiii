// Admin website tests: a real Chrome clicks through every page against local Supabase,
// and checks both the database and a TV page that is open at the same time.
//   npm run build && npm run preview &   node tests/seed-demo.mjs   node tests/e2e/admin.test.cjs
const { chromium, devices } = require('playwright');
const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173';
const { url: SUPABASE_URL, secret: SECRET } = require('../local-env.cjs').localEnv();
const SHOTS = process.env.SHOTS_DIR || path.join(__dirname, '..', '..', 'test-results');
const CHROME = process.env.CHROME_PATH || '/opt/google/chrome/chrome';
const FIXTURES = path.join(__dirname, '..', 'fixtures');
const EMAIL = 'secretary@example.com';
const PASSWORD = 'test-password-1';
const TV_CODE = '246810';
const db = createClient(SUPABASE_URL, SECRET, { auth: { persistSession: false } });

let failures = 0;
async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    console.log(`  ok  ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  } catch (error) {
    failures++;
    console.error(`  FAIL ${name}\n       ${String(error.message).split('\n').slice(0, 8).join('\n       ')}`);
  }
}

async function eventually(fn, timeout = 15000) {
  const until = Date.now() + timeout;
  let last;
  while (Date.now() < until) {
    try {
      const value = await fn();
      if (value !== false && value !== undefined && value !== null) return value;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw last ?? new Error('timed out waiting');
}

const one = async (q) => {
  const { data, error } = await q;
  if (error) throw error;
  return data;
};

async function cleanup() {
  const media = await one(db.from('media').select('*').like('file_name', 'e2e-%'));
  for (const m of media) {
    await db.from('media').delete().eq('id', m.id);
    await db.storage.from('media').remove([m.storage_path, m.thumb_path].filter(Boolean));
  }
  await db.from('playlist_items').delete().like('title', 'E2E%');
  await db.from('itinerary_items').delete().like('title', 'E2E%');
  await db.from('events').delete().like('title', 'E2E%');
  await db.from('announcements').delete().like('text', 'E2E%');
  await db.from('screens').delete().like('name', 'E2E%');
  await db.from('calendar_feeds').delete().like('name', 'E2E%');
  await db.from('playlist_items').delete().eq('template', 'score').eq('design->>home', 'E2E Raiders');
  await db.from('settings').update({ alert_active: false, alert_text: '' }).eq('id', 1);
  await db
    .from('settings')
    .update({ tv_hours_on: false, tv_on_time: '06:30', tv_off_time: '22:00', tv_days: '1111111', tv_power_override: '', tv_override_at: null, tv_override_until: null })
    .eq('id', 1);
}

async function signIn(page) {
  await page.goto(`${BASE}/`);
  await page.fill('input[type=email]', EMAIL);
  await page.fill('input[type=password]', PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForSelector('.shell', { timeout: 15000 });
}

const go = async (page, route) => {
  await page.goto(`${BASE}/#/${route}`);
  await page.waitForSelector('.page');
};

const today = () => {
  // Facility time zone, same as the app.
  return new Intl.DateTimeFormat('en-CA', { timeZone: settingsTz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
};
let settingsTz = 'America/Chicago';
const plusDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await cleanup();
  const settingsBefore = await one(db.from('settings').select('*').eq('id', 1).single());
  settingsTz = settingsBefore.timezone;
  const playlist = await one(db.from('screens').select('playlist_id').eq('code', TV_CODE).single());
  const playlistId = playlist.playlist_id;
  const orderBefore = (await one(db.from('playlist_items').select('id').eq('playlist_id', playlistId).order('position'))).map((r) => r.id);

  const browser = await chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.dismiss());

  // A TV, open the whole time, to see that changes arrive.
  const tvContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const tv = await tvContext.newPage();
  await tv.goto(`${BASE}/tv/${TV_CODE}`);
  const tvPayload = () => tv.evaluate((code) => JSON.parse(localStorage.getItem(`lobbytv.payload.${code}`) || 'null'), TV_CODE);

  console.log('Admin website');

  await step('wrong password shows a plain-English message', async () => {
    await page.goto(`${BASE}/`);
    await page.fill('input[type=email]', EMAIL);
    await page.fill('input[type=password]', 'nope-nope');
    await page.click('button[type=submit]');
    await page.waitForSelector('.note-error');
    assert.match(await page.textContent('.note-error'), /don't match/);
    await page.screenshot({ path: path.join(SHOTS, 'admin-login.png') });
  });

  await step('signs in and shows the home page with a live TV preview', async () => {
    await signIn(page);
    await page.waitForSelector('.tv-preview iframe');
    const frame = page.frameLocator('.tv-preview iframe');
    await frame.locator('.sb-name').waitFor({ timeout: 15000 });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(SHOTS, 'admin-home.png') });
  });

  let photoId;
  await step('uploads a big phone photo and a video with progress, and explains a PDF', async () => {
    await go(page, 'slides');
    await page.getByRole('button', { name: 'Add photos & videos' }).first().click();
    // A 4032x3024 "phone photo", made in the browser.
    const photo = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 4032;
      c.height = 3024;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 4032, 3024);
      grad.addColorStop(0, '#0b3d91');
      grad.addColorStop(1, '#ff8c00');
      g.fillStyle = grad;
      g.fillRect(0, 0, 4032, 3024);
      for (let i = 0; i < 4000; i++) {
        g.fillStyle = `hsl(${i % 360},70%,${30 + (i % 40)}%)`;
        g.fillRect((i * 97) % 4032, (i * 61) % 3024, 40, 40);
      }
      g.fillStyle = '#fff';
      g.font = 'bold 300px sans-serif';
      g.fillText('PHONE PHOTO', 600, 1600);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    });
    const photoBuffer = Buffer.from(photo, 'base64');
    await page.setInputFiles('.drop-zone input[type=file]', [
      { name: 'e2e-phone-photo.jpg', mimeType: 'image/jpeg', buffer: photoBuffer },
      { name: 'e2e-clip.mp4', mimeType: 'video/mp4', buffer: fs.readFileSync(path.join(FIXTURES, 'highlights.mp4')) },
      { name: 'e2e-menu.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') },
    ]);
    await page.waitForSelector('.upload-item.uploading, .upload-item.done', { timeout: 20000 });
    await page.waitForFunction(() => document.querySelectorAll('.upload-item.done').length === 2, null, { timeout: 60000 });
    const err = await page.textContent('.upload-item.error');
    assert.match(err, /PDF files can't be shown/);
    assert.match(err, /Canva/);
    await page.screenshot({ path: path.join(SHOTS, 'admin-upload.png') });
    await page.getByRole('button', { name: 'Done' }).click();

    const rows = await one(db.from('media').select('*').like('file_name', 'e2e-%').order('file_name'));
    assert.equal(rows.length, 2, 'two files saved');
    const img = rows.find((r) => r.kind === 'image');
    const vid = rows.find((r) => r.kind === 'video');
    photoId = img.id;
    assert.ok(img.width <= 1920 && img.height <= 1080, `photo resized (${img.width}x${img.height})`);
    assert.ok(img.size_bytes < photoBuffer.length / 2, `photo compressed ${photoBuffer.length} -> ${img.size_bytes}`);
    assert.ok(img.thumb_path && img.blur && img.blur.startsWith('data:image/jpeg'));
    assert.ok(vid.duration_seconds > 7 && vid.duration_seconds < 9, 'video length read');
    const slides = await one(db.from('playlist_items').select('media_id').eq('playlist_id', playlistId).in('media_id', [img.id, vid.id]));
    assert.equal(slides.length, 2, 'both added to the slideshow');
  });

  await step('the open TV gets the new slides by itself', async () => {
    await eventually(async () => {
      const p = await tvPayload();
      return p && p.items.some((i) => i.media && i.media.id === photoId);
    }, 20000);
  });

  await step('reorders slides with the arrow buttons and by dragging', async () => {
    await page.waitForSelector('.slide-row');
    const order = async () => (await one(db.from('playlist_items').select('id').eq('playlist_id', playlistId).order('position'))).map((r) => r.id);
    const before = await order();
    await page.locator('.slide-row').nth(0).getByRole('button', { name: 'Move down' }).click();
    await eventually(async () => (await order())[1] === before[0]);

    const now = await order();
    const handle = page.locator('.slide-row .drag-handle').nth(0);
    const target = page.locator('.slide-row').nth(2);
    const a = await handle.boundingBox();
    const b = await target.boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, a.y + 20, { steps: 4 });
    await page.mouse.move(a.x + a.width / 2, b.y + b.height / 2 + 10, { steps: 12 });
    await page.mouse.up();
    await eventually(async () => (await order())[2] === now[0]);
  });

  await step('edits a slide: seconds, picture size and dates', async () => {
    const row = page.locator('.slide-row', { hasText: 'e2e-phone-photo' });
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.locator('.modal .stepper input').fill('20');
    await page.getByRole('radio', { name: /Fill the screen/ }).click();
    await page.getByText('Only show between certain dates').click();
    const start = plusDays(today(), 3);
    await page.locator('.modal input[type=date]').first().fill(start);
    await page.screenshot({ path: path.join(SHOTS, 'admin-slide-edit.png') });
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const item = await eventually(async () => {
      const r = await one(db.from('playlist_items').select('*').eq('media_id', photoId).single());
      return r.duration_seconds === 20 ? r : null;
    });
    assert.equal(item.fit, 'cover');
    assert.equal(item.start_date, start);
    await row.locator('.date-tag.waiting').waitFor();
  });

  await step('turns a slide off and on', async () => {
    const row = page.locator('.slide-row', { hasText: 'e2e-clip' });
    await row.locator('.toggle').click();
    await eventually(
      async () =>
        (
          await one(
            db
              .from('playlist_items')
              .select('enabled')
              .in(
                'media_id',
                (await one(db.from('media').select('id').eq('file_name', 'e2e-clip.mp4'))).map((m) => m.id),
              )
              .single(),
          )
        ).enabled === false,
    );
    await row.locator('.toggle').click();
    await eventually(
      async () =>
        (
          await one(
            db
              .from('playlist_items')
              .select('enabled')
              .in(
                'media_id',
                (await one(db.from('media').select('id').eq('file_name', 'e2e-clip.mp4'))).map((m) => m.id),
              )
              .single(),
          )
        ).enabled === true,
    );
  });

  await step('adds a text slide, and it reaches the TV', async () => {
    await page.getByRole('button', { name: 'Add other slide' }).click();
    await page.getByRole('menuitem', { name: /text slide/i }).click();
    await page.getByRole('textbox', { name: /^Headline/ }).fill('E2E Headline');
    await page.getByLabel('Message (optional)').fill('Testing from the admin');
    await page.frameLocator('.slide-preview iframe').locator('.ts-title', { hasText: 'E2E Headline' }).waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: 'Add slide' }).click();
    await page.locator('.slide-row', { hasText: 'E2E Headline' }).waitFor();
    const saved = await eventually(async () => (await one(db.from('playlist_items').select('*').eq('title', 'E2E Headline'))).at(0));
    assert.equal(saved.template, 'classic');
    await eventually(async () => {
      const p = await tvPayload();
      return p && p.items.some((i) => i.title === 'E2E Headline');
    }, 20000);
    await page.screenshot({ path: path.join(SHOTS, 'admin-slideshow.png'), fullPage: true });
  });

  await step('designs a Game Day slide with an icon and colors, copies it, and the TV shows it', async () => {
    await page.getByRole('button', { name: 'Add other slide' }).click();
    await page.getByRole('menuitem', { name: /text slide/i }).click();
    await page.getByRole('radio', { name: /Game Day/ }).click();
    await page.getByLabel('Opponent').fill('Wildcats');
    await page.getByLabel('Team or sport (optional)').fill('E2E Varsity Basketball');
    await page.getByLabel('When').fill('Fri · 7:00 PM');
    await page.locator('.icon-current').click();
    await page.getByRole('button', { name: 'Trophy', exact: true }).click();
    await page.locator('.bg-choice', { hasText: 'Dark' }).click();
    await page.getByText('Pick my own text and highlight colors').click();
    const highlight = page.locator('.color-field', { has: page.locator('input[aria-label^="Highlight"]') }).locator('.hex-input');
    await highlight.fill('#22c55e');
    const preview = page.frameLocator('.slide-preview iframe');
    await preview.locator('.ts-game', { hasText: 'Wildcats' }).waitFor({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOTS, 'admin-designer.png') });
    await page.getByRole('button', { name: 'Add slide' }).click();
    const item = await eventually(async () => (await one(db.from('playlist_items').select('*').eq('title', 'E2E Varsity Basketball'))).at(0));
    assert.equal(item.template, 'game');
    assert.equal(item.design.away, 'Wildcats');
    assert.equal(item.design.icon, 'trophy');
    assert.equal(item.design.background, 'dark');
    assert.equal(item.design.accent_color, '#22C55E');
    const row = page.locator('.slide-row', { hasText: 'vs Wildcats' });
    await row.waitFor();
    assert.match(await row.textContent(), /Game Day/);

    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Make a copy' }).click();
    await eventually(async () => (await one(db.from('playlist_items').select('id').eq('title', 'E2E Varsity Basketball'))).length === 2);
    await page.locator('.modal').getByRole('button', { name: 'Cancel' }).click();

    await eventually(async () => {
      const p = await tvPayload();
      const shown = p && p.items.find((i) => i.id === item.id);
      return shown && shown.template === 'game' && shown.design.away === 'Wildcats';
    }, 20000);
  });

  await step('puts animated text and end credits on top of a photo, and the TV gets them', async () => {
    const row = page.locator('.slide-row', { hasText: 'e2e-phone-photo' });
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const preview = page.frameLocator('.slide-preview iframe');
    await preview.locator('.slide img, .slide-image img, img').first().waitFor({ timeout: 15000 });
    await page.locator('.preset-chip', { hasText: 'Big headline' }).click();
    await page.locator('.layer-body textarea').fill('E2E PACK\nTHE GYM');
    await page.locator('.layer-body').getByLabel('Animation').selectOption('liquid');
    await page.getByRole('radio', { name: 'Top right' }).click();
    await page.getByRole('radio', { name: 'Dark box' }).click();
    await preview.locator('.tl-zone.c-r.r-t .tl-box', { hasText: 'E2E PACK' }).waitFor({ timeout: 15000 });
    await page.locator('.preset-chip', { hasText: 'End credits' }).click();
    await preview.locator('.tl-roll .tl-roll-head', { hasText: 'Varsity Basketball' }).waitFor({ timeout: 15000 });
    assert.equal(await page.locator('.layer-card').count(), 2);
    await page.screenshot({ path: path.join(SHOTS, 'admin-text-on-top.png') });
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.locator('.modal').waitFor({ state: 'detached' });

    const item = await eventually(async () => {
      const r = await one(db.from('playlist_items').select('*').eq('media_id', photoId).single());
      return r.design && r.design.layers && r.design.layers.length === 2 ? r : null;
    });
    const [headline, credits] = item.design.layers;
    assert.equal(headline.text, 'E2E PACK\nTHE GYM');
    assert.equal(headline.anim, 'liquid');
    assert.equal(headline.pos, 'tr');
    assert.equal(headline.box, 'glass');
    assert.ok(!('color' in headline), 'empty colors are not saved');
    assert.equal(credits.anim, 'credits');
    assert.equal(item.fit, 'cover', 'the rest of the slide is unchanged');
    await eventually(async () => {
      const p = await tvPayload();
      const shown = p && p.items.find((i) => i.media && i.media.id === photoId);
      return shown && shown.design.layers && shown.design.layers.length === 2;
    }, 20000);

    // Removing the words takes them off again.
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Remove this text' }).first().click();
    await page.getByRole('button', { name: 'Remove this text' }).first().click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await eventually(async () => {
      const r = await one(db.from('playlist_items').select('design').eq('media_id', photoId).single());
      return !r.design.layers;
    });
  });

  await step("today's schedule: add, edit and delete an entry", async () => {
    await go(page, 'today');
    await page.locator('.add-item input[type=time]').nth(0).fill('09:00');
    await page.locator('.add-item input[type=time]').nth(1).fill('10:15');
    await page.locator('.add-item').getByLabel('What').fill('E2E Morning Swim');
    await page.locator('.add-item').getByLabel('Where (optional)').fill('Pool');
    await page.locator('.add-item').getByRole('button', { name: 'Add' }).click();
    const li = page.locator('.itinerary-list li', { hasText: 'E2E Morning Swim' });
    await li.waitFor();
    assert.match(await li.textContent(), /9:00/);
    const row = await one(db.from('itinerary_items').select('*').eq('title', 'E2E Morning Swim').single());
    assert.equal(row.item_date, today());
    assert.equal(row.start_time.slice(0, 5), '09:00');
    assert.equal(row.end_time.slice(0, 5), '10:15');
    assert.ok(await page.locator('.tv-schedule li', { hasText: 'E2E Morning Swim' }).isVisible());
    await page.screenshot({ path: path.join(SHOTS, 'admin-today.png'), fullPage: true });

    await li.getByRole('button', { name: /Edit/ }).click();
    await page.locator('.modal').getByLabel('What').fill('E2E Morning Swim (Lanes 1-4)');
    await page.locator('.modal').getByRole('button', { name: 'Save' }).click();
    await page.locator('.itinerary-list li', { hasText: 'Lanes 1-4' }).waitFor();
    await page
      .locator('.itinerary-list li', { hasText: 'Lanes 1-4' })
      .getByRole('button', { name: /Delete/ })
      .click();
    await eventually(async () => (await one(db.from('itinerary_items').select('id').like('title', 'E2E%'))).length === 0);
  });

  await step('calendar: weekly event, skip one week, delete the series', async () => {
    await go(page, 'calendar');
    await page.getByRole('button', { name: 'Add event' }).click();
    await page.getByLabel('Event name').fill('E2E Weekly Practice');
    await page.locator('.modal input[type=time]').nth(0).fill('16:00');
    await page.locator('.modal input[type=time]').nth(1).fill('17:30');
    await page.getByLabel('Where (optional)').fill('Court 4');
    await page.locator('.modal .cat-select select').selectOption({ label: 'Practice' });
    await page.getByText('Repeats every week').click();
    // Today's weekday is on by default: end up with just Tuesday and Thursday.
    const dow = new Date(`${today()}T12:00:00Z`).getUTCDay();
    const dayButton = (n) => page.locator('.day-picker button', { hasText: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][n] });
    if (dow !== 2) await dayButton(2).click();
    if (dow !== 4) await dayButton(4).click();
    if (dow !== 2 && dow !== 4) await dayButton(dow).click();
    await page.screenshot({ path: path.join(SHOTS, 'admin-event.png') });
    await page.getByRole('button', { name: 'Add event', exact: true }).last().click();
    const ev = await eventually(async () => (await one(db.from('events').select('*').eq('title', 'E2E Weekly Practice'))).at(0));
    assert.deepEqual([...ev.repeat_days].sort(), [2, 4]);
    assert.equal(ev.repeat_weekly, true);
    assert.equal(ev.location, 'Court 4');

    await page.getByRole('radio', { name: 'List' }).click();
    const items = page.locator('.agenda-list li', { hasText: 'E2E Weekly Practice' });
    await items.first().waitFor();
    assert.ok((await items.count()) >= 8, 'shows every week for 60 days');
    const firstDate = (await one(db.from('events').select('*').eq('id', ev.id).single())).event_date;
    await items.first().click();
    await page.getByRole('button', { name: 'Skip this day' }).click();
    await page.locator('.modal').getByRole('button', { name: 'Skip this day' }).last().click();
    const skipped = await eventually(async () => {
      const r = await one(db.from('events').select('skip_dates').eq('id', ev.id).single());
      return r.skip_dates.length === 1 ? r.skip_dates : null;
    });
    assert.ok(skipped[0] >= firstDate);

    await items.first().click();
    await page.getByRole('button', { name: 'Delete all' }).click();
    await page.locator('.modal').getByRole('button', { name: 'Delete', exact: true }).click();
    await eventually(async () => (await one(db.from('events').select('id').eq('id', ev.id))).length === 0);
  });

  await step('scrolling messages: add, turn off, delete', async () => {
    await go(page, 'messages');
    await page.getByLabel('New message').fill('E2E Pool closes at 8 tonight');
    await page.locator('.inline-form').getByRole('button', { name: 'Add' }).click();
    const li = page.locator('.message-list li', { hasText: 'E2E Pool closes' });
    await li.waitFor();
    await eventually(async () => {
      const p = await tvPayload();
      return p && p.announcements.some((a) => a.text === 'E2E Pool closes at 8 tonight');
    }, 20000);
    await li.locator('.toggle').click();
    await eventually(
      async () => (await one(db.from('announcements').select('enabled').eq('text', 'E2E Pool closes at 8 tonight').single())).enabled === false,
    );
    await li.getByRole('button', { name: 'Delete' }).click();
    await eventually(async () => (await one(db.from('announcements').select('id').like('text', 'E2E%'))).length === 0);
  });

  await step('urgent alert covers the TV, then turns off', async () => {
    await page.getByRole('button', { name: 'Urgent alert' }).click();
    await page.locator('.chip', { hasText: 'Severe weather' }).click();
    await page.getByRole('button', { name: 'Show it now' }).click();
    await page.locator('.alert-live').waitFor();
    await tv.waitForFunction(
      () => {
        const a = document.querySelector('.alert');
        return a && !a.classList.contains('hidden') && a.textContent.includes('Severe weather');
      },
      null,
      { timeout: 15000 },
    );
    await page.screenshot({ path: path.join(SHOTS, 'admin-alert-on.png') });
    await page.getByRole('button', { name: 'Turn off alert' }).click();
    await page.locator('.modal').getByRole('button', { name: 'Turn off alert' }).click();
    await tv.waitForFunction(() => document.querySelector('.alert').classList.contains('hidden'), null, { timeout: 15000 });
  });

  await step('live score: keep score from the phone page; the open TV shows it; save a Final Score slide', async () => {
    const before = await one(db.from('scoreboard').select('*').eq('id', 1).single());
    try {
      await db
        .from('scoreboard')
        .update({ active: false, sport: 'basketball', home_score: 0, away_score: 0, period: '', note: '', display: 'corner' })
        .eq('id', 1);
      await go(page, 'score');
      await page.locator('.score-pad').waitFor();
      for (const [label, value] of [
        ['Home team', 'E2E Raiders'],
        ['Visitors', 'Wildcats'],
      ]) {
        const box = page.getByRole('textbox', { name: label, exact: true });
        await box.fill(value);
        await box.press('Tab');
      }
      await page.getByRole('button', { name: 'Show on TVs' }).click();
      for (const pts of ['+3', '+2']) await page.locator('.score-side.home .score-add', { hasText: pts }).click();
      await page.locator('.score-side.away .score-add', { hasText: '+2' }).click();
      await page.locator('.period-chips .chip', { hasText: '2nd Q' }).click();
      await eventually(async () => {
        const sb = await one(db.from('scoreboard').select('*').eq('id', 1).single());
        return (
          sb.active &&
          sb.home_name === 'E2E Raiders' &&
          sb.away_name === 'Wildcats' &&
          sb.home_score === 5 &&
          sb.away_score === 2 &&
          sb.period === '2nd Q'
        );
      });
      await tv.waitForFunction(
        () => {
          const bug = document.querySelector('.score-bug');
          return bug && !bug.classList.contains('hidden') && /E2E Raiders/.test(bug.textContent) && /2nd Q/.test(bug.textContent);
        },
        null,
        { timeout: 20000 },
      );
      await page.screenshot({ path: path.join(SHOTS, 'admin-live-score.png') });

      await page.getByRole('button', { name: 'Make a Final Score slide' }).click();
      await page.locator('.modal').getByRole('button', { name: 'Add the slide' }).click();
      const final = await eventually(
        async () => (await one(db.from('playlist_items').select('*').eq('template', 'score').eq('design->>home', 'E2E Raiders')))[0],
      );
      assert.equal(final.design.home_score, '5');
      assert.equal(final.design.away, 'Wildcats');
      assert.ok(final.end_date, 'the Final Score slide turns itself off');

      await page.getByRole('button', { name: 'Hide from TVs' }).click();
      await tv.waitForFunction(() => document.querySelector('.score-bug').classList.contains('hidden'), null, { timeout: 20000 });
    } finally {
      const { id: _id, updated_at: _u, ...restore } = before;
      await db.from('scoreboard').update(restore).eq('id', 1);
      await db.from('playlist_items').delete().eq('template', 'score').eq('design->>home', 'E2E Raiders');
    }
  });

  await step('slides from a roster: paste a roster, get a roster slide', async () => {
    await go(page, 'slides');
    await page.getByRole('button', { name: 'Add other slide' }).click();
    await page.getByRole('menuitem', { name: /Slides from a roster/ }).click();
    await page
      .locator('.modal textarea')
      .fill(['No.\tName\tPos.\tGr.', '3\tJordan Smith\tGuard\t12', '23\tChris Lee\tCenter\t11', '4\tSam Patel\tGuard\t9'].join('\n'));
    await page.getByRole('textbox', { name: /^Team/ }).fill('E2E Varsity');
    await page.getByRole('button', { name: 'Add the roster slide' }).click();
    const slide = await eventually(async () => (await one(db.from('playlist_items').select('*').eq('title', 'E2E Varsity Roster')))[0]);
    assert.equal(slide.template, 'records');
    assert.deepEqual(slide.design.columns, ['#', 'Name', 'Position', 'Class']);
    assert.deepEqual(slide.design.rows[1], ['23', 'Chris Lee', 'Center', 'Jr.']);
  });

  await step('calendar links: check a link, add it, and its games appear (read-only here)', async () => {
    // A small calendar served from this computer, with dates near today.
    const http = require('node:http');
    const day = (n) => plusDays(today(), n).replace(/-/g, '');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:e2e-game@raiders',
      'SUMMARY:E2E Varsity vs. Lakeside',
      'LOCATION:Main Gym',
      `DTSTART;TZID=${settingsTz}:${day(2)}T190000`,
      `DTEND;TZID=${settingsTz}:${day(2)}T203000`,
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:e2e-practice@raiders',
      'SUMMARY:E2E Practice',
      `DTSTART;TZID=${settingsTz}:${day(1)}T160000`,
      `DTEND;TZID=${settingsTz}:${day(1)}T173000`,
      'RRULE:FREQ=WEEKLY;COUNT=3',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const server = http.createServer((req, res) => {
      res.writeHead(req.url === '/raiders.ics' ? 200 : 404, { 'Content-Type': 'text/calendar' });
      res.end(req.url === '/raiders.ics' ? ics : '');
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const link = `http://127.0.0.1:${server.address().port}/raiders.ics`;
    try {
      await go(page, 'calendar');
      await page.getByRole('button', { name: 'Calendar links' }).click();
      await page.getByRole('textbox', { name: /Calendar link/ }).fill(`${link.replace('raiders', 'missing')}`);
      await page.getByRole('button', { name: 'Check the link' }).click();
      const problem = await page.locator('.modal .note-error').innerText();
      if (/not on the public internet/.test(problem)) {
        console.log('       (skipped: start the preview with LOBBY_ALLOW_LOCAL_CALENDARS=1 to test calendar links)');
        return;
      }
      assert.match(problem, /404/);
      await page.getByRole('textbox', { name: /Calendar link/ }).fill(link);
      await page.getByRole('button', { name: 'Check the link' }).click();
      await page.locator('.feed-preview', { hasText: 'Found 4 events' }).waitFor();
      await page.getByRole('textbox', { name: 'Name', exact: true }).fill('E2E Raider Athletics');
      await page.screenshot({ path: path.join(SHOTS, 'admin-calendar-link.png') });
      await page.getByRole('button', { name: 'Add this calendar' }).click();
      await page.locator('.feed-status', { hasText: '4 events' }).waitFor({ timeout: 20000 });
      const feed = (await one(db.from('calendar_feeds').select('*').eq('name', 'E2E Raider Athletics')))[0];
      const events = await one(db.from('events').select('title, event_date, start_time').eq('feed_id', feed.id).order('event_date'));
      assert.equal(events.length, 4);
      assert.ok(events.some((e) => e.title === 'E2E Varsity vs. Lakeside' && e.start_time.startsWith('19:00')));
      await page.keyboard.press('Escape');
      await page.getByRole('radio', { name: 'List' }).click();
      await page.getByText('E2E Varsity vs. Lakeside').click();
      await page.locator('.modal', { hasText: 'This comes from' }).waitFor();
      await page.keyboard.press('Escape');
      await eventually(async () => {
        const p = await tvPayload();
        return p && p.events.some((e) => e.title === 'E2E Varsity vs. Lakeside');
      }, 20000);
    } finally {
      server.close();
    }
  });

  await step('automatic weather warnings can be turned off and on', async () => {
    await go(page, 'messages');
    const group = page.getByRole('radiogroup', { name: 'Weather warnings on the TVs' });
    await group.getByRole('radio', { name: 'Off' }).click();
    await eventually(async () => (await one(db.from('settings').select('weather_alerts').eq('id', 1).single())).weather_alerts === 'off');
    await group.getByRole('radio', { name: 'Warnings', exact: true }).click();
    await eventually(async () => (await one(db.from('settings').select('weather_alerts').eq('id', 1).single())).weather_alerts === 'warnings');
  });

  await step('TVs: add one, see its code, change it, restart it, remove it', async () => {
    await go(page, 'tvs');
    await page.getByRole('button', { name: 'Add a TV' }).click();
    await page.getByLabel(/Where is this TV/).fill('E2E Court TV');
    await page.getByRole('button', { name: 'Get code' }).click();
    await page.locator('.big-code').waitFor();
    const screen = await one(db.from('screens').select('*').eq('name', 'E2E Court TV').single());
    assert.equal((await page.textContent('.big-code')).replace(/\s/g, ''), screen.code);
    assert.equal(screen.playlist_id, playlistId);
    await page.screenshot({ path: path.join(SHOTS, 'admin-tv-code.png') });
    await page.locator('.modal').getByRole('button', { name: 'Done' }).click();

    const card = page.locator('.tv-card').last(); // newest TV is listed last
    assert.equal(await card.locator('.tv-name').inputValue(), 'E2E Court TV');
    await card.locator('select').nth(1).selectOption('fullscreen');
    await eventually(async () => (await one(db.from('screens').select('layout').eq('id', screen.id).single())).layout === 'fullscreen');
    await card.getByRole('button', { name: 'Restart TV' }).click();
    await eventually(async () => (await one(db.from('screens').select('reload_requested_at').eq('id', screen.id).single())).reload_requested_at);
    await card.getByRole('button', { name: 'Remove' }).click();
    await page.locator('.modal').getByRole('button', { name: 'Remove TV' }).click();
    await eventually(async () => (await one(db.from('screens').select('id').eq('id', screen.id))).length === 0);
    // The real TV shows up as on.
    await page.locator('.tv-card.online').first().waitFor({ timeout: 20000 });
  });

  await step('TV power: turn all TVs off and on from the phone, then set times and days', async () => {
    await go(page, 'tvs');
    const card = page.locator('.power-card');
    await card.getByText('On all the time').waitFor();
    await card.getByRole('button', { name: 'Turn all TVs off now' }).click();
    await card.getByText('Turned off until you turn them on').waitFor();
    assert.equal((await one(db.from('settings').select('tv_power_override').eq('id', 1).single())).tv_power_override, 'off');
    await page.locator('.tv-card .status-pill.sleep').first().waitFor();
    await page.screenshot({ path: path.join(SHOTS, 'admin-tv-power-off.png'), fullPage: true });
    await card.getByRole('button', { name: 'Turn all TVs on now' }).click();
    await card.getByText('On all the time').waitFor();
    assert.equal((await one(db.from('settings').select('tv_power_override').eq('id', 1).single())).tv_power_override, '');

    // The same button is on Home (the first screen on a phone).
    await go(page, '');
    await page.locator('.power-block.compact').getByRole('button', { name: 'Turn all TVs off now' }).waitFor();
    await go(page, 'tvs');

    await card.getByText('Turn the TVs on and off by themselves').click();
    await eventually(async () => (await one(db.from('settings').select('tv_hours_on').eq('id', 1).single())).tv_hours_on === true);
    await card.getByLabel('On at').fill('07:15');
    await card.getByLabel('Off at').fill('21:30');
    await eventually(async () => {
      const s = await one(db.from('settings').select('tv_on_time, tv_off_time').eq('id', 1).single());
      return s.tv_on_time === '07:15:00' && s.tv_off_time === '21:30:00';
    });
    await card.getByRole('button', { name: 'Sunday' }).click();
    await card.getByRole('button', { name: 'Saturday' }).click();
    await eventually(async () => (await one(db.from('settings').select('tv_days').eq('id', 1).single())).tv_days === '0111110');
    await card.getByText(/(On · they turn off at 9:30 PM|Off until 7:15 AM)/).waitFor();
    // An off time before the on time isn't saved.
    await card.getByLabel('Off at').fill('05:00');
    await card.getByText('The off time has to be later').waitFor();
    await page.waitForTimeout(1200);
    assert.equal((await one(db.from('settings').select('tv_off_time').eq('id', 1).single())).tv_off_time, '21:30:00');
    await page.screenshot({ path: path.join(SHOTS, 'admin-tv-power.png'), fullPage: true });
    await card.getByText('Turn the TVs on and off by themselves').click();
    await eventually(async () => (await one(db.from('settings').select('tv_hours_on').eq('id', 1).single())).tv_hours_on === false);
    await db.from('settings').update({ tv_on_time: '06:30', tv_off_time: '22:00', tv_days: '1111111' }).eq('id', 1);
  });

  await step('look & logo: preview before saving, undo, then save colors and a new logo', async () => {
    await go(page, 'look');
    const frame = page.frameLocator('.look-preview iframe');
    await frame.locator('.sb-name').waitFor({ timeout: 15000 });
    await page.getByLabel('Facility name').fill('E2E Arena');
    await eventually(async () => (await frame.locator('.sb-name').textContent()) === 'E2E Arena', 10000);
    assert.equal(
      (await one(db.from('settings').select('facility_name').eq('id', 1).single())).facility_name,
      settingsBefore.facility_name,
      'not saved yet',
    );
    await page.getByRole('button', { name: 'Undo' }).click();
    assert.equal(await page.getByLabel('Facility name').inputValue(), settingsBefore.facility_name);

    await page.locator('.preset', { hasText: 'Red & Black' }).click();
    await page.setInputFiles('.logo-row input[type=file]', path.join(FIXTURES, 'logo.png'));
    await page.locator('.logo-box img[src*="branding/logo-"]').waitFor({ timeout: 15000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(SHOTS, 'admin-look.png') });
    await page.locator('.save-bar').getByRole('button', { name: 'Save' }).click();
    const saved = await eventually(async () => {
      const s = await one(db.from('settings').select('*').eq('id', 1).single());
      return s.primary_color === '#1A1A1A' ? s : null;
    });
    assert.match(saved.logo_path, /^branding\/logo-/);
    await eventually(async () => {
      const p = await tvPayload();
      return p && p.settings.primary_color === '#1A1A1A';
    }, 20000);
  });

  await step('clock, date & weather: find a ZIP, move the box, restyle it, save', async () => {
    const fake = (body) => ({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
    await context.route('https://api.zippopotam.us/**', (route) =>
      route.fulfill(fake({ places: [{ 'place name': 'Dallas', latitude: '32.7904', longitude: '-96.8044', 'state abbreviation': 'TX' }] })),
    );
    await context.route('https://api.weather.gov/**', (route) =>
      route.fulfill(
        fake(
          route.request().url().includes('/points/')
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
                      startTime: new Date(Date.now() - 6e5).toISOString(),
                      endTime: new Date(Date.now() + 3e6).toISOString(),
                      isDaytime: true,
                      temperature: 61,
                      temperatureUnit: 'F',
                      shortForecast: 'Sunny',
                    },
                  ],
                },
              },
        ),
      ),
    );
    try {
      await go(page, 'look');
      await page.getByLabel('ZIP code').fill('75201');
      await page.getByRole('button', { name: 'Find' }).click();
      await page.getByText('Right now: 61°F, Sunny').waitFor();
      await page.getByRole('button', { name: 'Bottom middle' }).click();
      await page.getByRole('radio', { name: 'Stacked' }).click();
      await page.getByRole('radio', { name: 'Round', exact: true }).click();
      await page.locator('.style-preset', { hasText: 'Light' }).click();
      await page.getByRole('radio', { name: 'Left', exact: true }).click();
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      // (An earlier "Saved." toast may still be showing, so wait for the database itself.)
      const data = await eventually(async () => {
        const row = await one(db.from('settings').select('*').eq('id', 1).single());
        return row.weather_place === 'Dallas, TX' && row;
      });
      assert.equal(data.weather_place, 'Dallas, TX');
      assert.equal(data.weather_lat, 32.7904);
      assert.equal(data.clock_position, 'bottom-center');
      assert.equal(data.clock_arrangement, 'stack');
      assert.equal(data.clock_shape, 'pill');
      assert.equal(data.clock_bg_color, '#FFFFFF');
      assert.equal(data.panel_side, 'left');
    } finally {
      await db
        .from('settings')
        .update({
          clock_position: 'panel',
          clock_arrangement: 'row',
          clock_shape: 'rounded',
          clock_bg_color: '#000000',
          clock_bg_opacity: 60,
          clock_text_color: '#FFFFFF',
          panel_side: 'right',
          weather_lat: null,
          weather_lon: null,
          weather_place: '',
        })
        .eq('id', 1);
      await context.unroute('https://api.zippopotam.us/**');
      await context.unroute('https://api.weather.gov/**');
    }
  });

  await step('photos & videos: shows the best picture sizes', async () => {
    await go(page, 'media');
    const guide = await page.textContent('.size-guide');
    assert.match(guide, /1392 × 1080 px/);
    assert.match(guide, /1920 × 1080 px/);
  });

  await step('photos & videos: shows space used, deletes a file everywhere', async () => {
    await go(page, 'media');
    await page.locator('.storage-meter').waitFor();
    assert.match(await page.textContent('.storage-meter'), /of 1 GB/);
    await page.screenshot({ path: path.join(SHOTS, 'admin-media.png'), fullPage: true });
    const media = await one(db.from('media').select('*').eq('id', photoId).single());
    await page.locator('.media-tile', { hasText: 'e2e-phone-photo' }).click();
    await page.locator('.modal').getByRole('button', { name: 'Delete' }).click();
    await page.locator('.modal').getByRole('button', { name: 'Delete', exact: true }).last().click();
    await eventually(async () => (await one(db.from('media').select('id').eq('id', photoId))).length === 0);
    // The admin deletes the row first, then the files, so give storage a moment.
    await eventually(async () => (await db.storage.from('media').download(media.storage_path)).data === null);
    await eventually(async () => (await db.storage.from('media').download(media.thumb_path)).data === null);
    assert.equal((await one(db.from('playlist_items').select('id').eq('media_id', photoId))).length, 0, 'slide removed too');
  });

  await step('look: fonts, panel style, labels, transitions and the frame layout reach the TV', async () => {
    await go(page, 'look');
    await page.locator('.font-grid').first().waitFor();
    await page.getByRole('button', { name: /^Go Raiders\s*Graduate/ }).click();
    await page.locator('.layout-card', { hasText: 'Frame' }).click();
    await page.locator('button.choice', { hasText: 'Light' }).click();
    await page.getByRole('button', { name: /Block$/ }).click();
    await page.getByLabel('Label on the scrolling messages').fill('Raider News');
    await page.getByRole('button', { name: /^Team sweep/ }).click();
    await page.getByRole('radio', { name: 'Fast' }).click();
    await page.locator('.save-bar').getByRole('button', { name: 'Save' }).click();
    const saved = await eventually(async () => {
      const s = await one(db.from('settings').select('*').eq('id', 1).single());
      return s.layout === 'frame' ? s : null;
    });
    assert.equal(saved.font_heading, 'graduate');
    assert.equal(saved.panel_style, 'light');
    assert.equal(saved.heading_style, 'block');
    assert.equal(saved.ticker_label, 'Raider News');
    assert.equal(saved.transition, 'sweep');
    assert.equal(saved.transition_speed, 'fast');
    await tv.waitForFunction(
      () => {
        const stage = document.querySelector('.stage');
        return stage && stage.classList.contains('layout-frame') && stage.classList.contains('panel-light') && stage.classList.contains('hs-block');
      },
      null,
      { timeout: 20000, polling: 250 },
    );
    assert.match(await tv.evaluate(() => getComputedStyle(document.querySelector('.stage')).getPropertyValue('--font-head')), /Graduate/);
    assert.equal(
      await tv
        .locator('.media-area')
        .evaluate((el) => el.getBoundingClientRect().width / el.getBoundingClientRect().height)
        .then((r) => Math.round(r * 100) / 100),
      1.78,
    );
    assert.ok(await tv.locator('.info-bar').isVisible(), 'today shows along the bottom');
    await tv.waitForTimeout(1500);
    await tv.screenshot({ path: path.join(SHOTS, 'tv-frame.png') });
    // Back to the usual look for the steps after this one.
    const back = {};
    for (const key of ['layout', 'font_heading', 'panel_style', 'heading_style', 'ticker_label', 'transition', 'transition_speed'])
      back[key] = settingsBefore[key];
    await db.from('settings').update(back).eq('id', 1);
  });

  await step('menu is grouped, and Schedule holds both Today and Calendar', async () => {
    await go(page, '');
    const titles = await page.locator('.side-nav .nav-group-title').allTextContents();
    assert.deepEqual(titles, ["What's on the TVs", 'Setup']);
    await page.locator('.side-nav a', { hasText: 'Schedule' }).click();
    await page.waitForURL(/#\/today$/);
    await page.locator('.sub-tabs a', { hasText: 'Calendar' }).click();
    await page.waitForURL(/#\/calendar$/);
    assert.equal(await page.locator('.side-nav a.active').textContent(), 'Schedule');
    await page.locator('.sub-tabs a', { hasText: "Today's list" }).click();
    await page.waitForURL(/#\/today$/);
  });

  await step('getting started checklist on Home can be hidden', async () => {
    await go(page, '');
    const card = page.locator('.getting-started');
    await card.waitFor();
    assert.match(await card.textContent(), /of 6 done/);
    assert.ok(await card.locator('li.done', { hasText: 'Add your TV' }).isVisible());
    assert.ok(await card.locator('li:not(.done)', { hasText: 'Put Lobby TV on your phone' }).isVisible());
    await card.getByRole('button', { name: 'How?' }).click();
    await page.locator('.modal').getByText('Add to Home Screen', { exact: true }).waitFor();
    await page.locator('.modal').getByRole('button', { name: 'Later' }).click();
    await page.screenshot({ path: path.join(SHOTS, 'admin-home-checklist.png') });
    await card.getByRole('button', { name: 'Hide this list' }).click();
    await card.waitFor({ state: 'detached' });
    await page.reload();
    await page.waitForSelector('.quick-actions');
    assert.equal(await page.locator('.getting-started').count(), 0);
  });

  await step('TVs: "Put it on a screen" explains each kind of device', async () => {
    await go(page, 'tvs');
    await page.locator('.tv-card').first().getByRole('button', { name: 'Put it on a screen' }).click();
    const modal = page.locator('.modal');
    await modal.getByText('Vega OS', { exact: false }).first().waitFor();
    await modal.getByText('HDMI CEC Device Control', { exact: false }).first().waitFor();
    await modal.getByRole('tab', { name: 'Computer' }).click();
    await modal.getByText('Install page as app').waitFor();
    await modal.getByText('Keep the computer awake').waitFor();
    assert.match(await modal.locator('.guide-command').textContent(), /chrome\.exe" --kiosk --noerrdialogs http:\/\/127\.0\.0\.1:4173\/tv\/\d{6}$/);
    await page.screenshot({ path: path.join(SHOTS, 'admin-screen-guide.png') });
    await modal.getByRole('tab', { name: 'Smart TV browser' }).click();
    await modal.getByText('Web Browser').waitFor();
    await modal.getByRole('tab', { name: /Roku/ }).click();
    await modal.getByText('Fire TV stick', { exact: false }).first().waitFor();
    await modal.getByRole('button', { name: 'Done' }).click();
  });

  await step('People: invite by link, join with a password, reset it, remove', async () => {
    const NEWBIE = 'e2e-coach@example.com';
    const dropUser = async () => {
      const users = await db.auth.admin.listUsers({ perPage: 200 });
      const old = users.data.users.find((u) => u.email === NEWBIE);
      if (old) await db.auth.admin.deleteUser(old.id);
      await db.from('admin_emails').delete().eq('email', NEWBIE);
    };
    await dropUser();
    try {
      await go(page, 'people');
      await page.getByLabel('Their email').fill(NEWBIE);
      await page.getByRole('button', { name: 'Make invite link' }).click();
      const message = await page.locator('.invite-message').inputValue();
      const link = /(http\S+#\/join\/[0-9a-f]{40})/.exec(message)[1];
      assert.match(message, new RegExp(`sign-in email is ${NEWBIE}`));
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOTS, 'admin-invite-ready.png') });
      await page.locator('.modal').getByRole('button', { name: 'Done' }).click();
      await page
        .locator('.people-list li', { hasText: NEWBIE })
        .getByText(/Invited · link works until/)
        .waitFor();

      // The new person opens the link on their phone.
      const ctx = await browser.newContext({ ...devices['iPhone 13'] });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(link);
      await p.getByText(`Choose a password for ${NEWBIE}`).waitFor();
      await p.screenshot({ path: path.join(SHOTS, 'admin-join.png') });
      const pw = p.locator('input[autocomplete=new-password]');
      await pw.nth(0).fill('short');
      await pw.nth(1).fill('short');
      assert.ok(await p.getByRole('button', { name: 'Join Lobby TV' }).isDisabled());
      await pw.nth(0).fill('coach-password-1');
      await pw.nth(1).fill('coach-password-1');
      await p.getByRole('button', { name: 'Join Lobby TV' }).click();
      await p.waitForSelector('.shell', { timeout: 15000 });
      await p.locator('.home .page-header h1').waitFor();
      await p.goto(link);
      await p.getByText('This link has already been used').waitFor();
      await ctx.close();

      await page.reload();
      await page
        .locator('.people-list li', { hasText: NEWBIE })
        .getByText(/Joined/)
        .waitFor();

      // Forgot the password: anyone on the list can make a reset link.
      await page.locator('.people-list li', { hasText: NEWBIE }).getByRole('button', { name: 'Password reset link' }).click();
      const reset = /(http\S+#\/join\/[0-9a-f]{40})/.exec(await page.locator('.invite-message').inputValue())[1];
      await page.locator('.modal').getByRole('button', { name: 'Done' }).click();
      const ctx2 = await browser.newContext();
      const p2 = await ctx2.newPage();
      await p2.goto(reset);
      await p2.getByText(`Choose a new password for ${NEWBIE}`).waitFor();
      await p2.locator('input[autocomplete=new-password]').nth(0).fill('coach-password-2');
      await p2.locator('input[autocomplete=new-password]').nth(1).fill('coach-password-2');
      await p2.getByRole('button', { name: 'Save and sign in' }).click();
      await p2.waitForSelector('.shell', { timeout: 15000 });
      await ctx2.close();

      // Removing them takes their access away.
      await page.locator('.people-list li', { hasText: NEWBIE }).getByRole('button', { name: 'Remove' }).click();
      await page.locator('.modal').getByRole('button', { name: 'Remove' }).click();
      await page.locator('.people-list li', { hasText: NEWBIE }).waitFor({ state: 'detached' });
      assert.equal((await one(db.from('admin_emails').select('email').eq('email', NEWBIE))).length, 0);
      assert.equal(await page.locator('.people-list li', { hasText: EMAIL }).getByRole('button', { name: 'Remove' }).count(), 0);
    } finally {
      await dropUser();
    }
  });

  await step('changing the password works (and back)', async () => {
    await go(page, 'account');
    await page.getByLabel('New password').fill('another-password-2');
    await page.getByLabel('Type it again').fill('another-password-2');
    await page.getByRole('button', { name: 'Change password' }).click();
    await page.locator('.toast', { hasText: 'Password changed' }).waitFor();
    const users = await db.auth.admin.listUsers({ perPage: 200 });
    const user = users.data.users.find((u) => u.email === EMAIL);
    await db.auth.admin.updateUserById(user.id, { password: PASSWORD });
  });

  await step('someone who is not on the admin list cannot get in', async () => {
    const helper = 'helper@example.com';
    const users = await db.auth.admin.listUsers({ perPage: 200 });
    const old = users.data.users.find((u) => u.email === helper);
    if (old) await db.auth.admin.deleteUser(old.id);
    await db.auth.admin.createUser({ email: helper, password: 'helper-password-1', email_confirm: true });
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.goto(`${BASE}/`);
    await p.fill('input[type=email]', helper);
    await p.fill('input[type=password]', 'helper-password-1');
    await p.click('button[type=submit]');
    await p.getByText("isn't on the list of people who can change the TVs").waitFor({ timeout: 15000 });
    await ctx.close();
  });

  await step('works on a phone: bottom tabs and the More menu', async () => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await signIn(p);
    assert.ok(await p.isVisible('.tab-bar'));
    assert.equal(await p.isVisible('.side-nav'), false);
    const tabs = await p.locator('.tab-bar a').allTextContents();
    assert.deepEqual(tabs, ['Home', 'Slideshow', 'Schedule', 'Messages']);
    await p.getByRole('button', { name: 'More' }).click();
    await p.locator('.more-sheet a', { hasText: 'People' }).waitFor();
    await p.waitForTimeout(400); // let the sheet finish sliding up
    await p.screenshot({ path: path.join(SHOTS, 'admin-phone-more.png') });
    await p.locator('.more-sheet a', { hasText: 'TVs' }).click();
    await p.locator('.top-bar', { hasText: 'TVs' }).waitFor();
    await p.goto(`${BASE}/#/slides`);
    await p.locator('.slide-row').first().waitFor();
    await p.screenshot({ path: path.join(SHOTS, 'admin-phone-slideshow.png') });
    await p.goto(`${BASE}/#/`);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(SHOTS, 'admin-phone-home.png') });
    await ctx.close();
  });

  await step('no script errors in the admin', async () => {
    assert.deepEqual(errors, []);
  });

  // Put the demo back the way it was.
  await cleanup();
  const restore = { ...settingsBefore };
  delete restore.id;
  delete restore.updated_at;
  delete restore.alert_started_at;
  const { error: logoError } = await db.storage
    .from('media')
    .upload(settingsBefore.logo_path, fs.readFileSync(path.join(FIXTURES, 'logo.png')), { contentType: 'image/png', upsert: true });
  if (logoError) console.warn('could not restore the demo logo:', logoError.message);
  const after = await one(db.from('settings').select('logo_path').eq('id', 1).single());
  await db.from('settings').update(restore).eq('id', 1);
  if (after.logo_path && after.logo_path !== settingsBefore.logo_path) await db.storage.from('media').remove([after.logo_path]);
  for (const [i, id] of orderBefore.entries()) await db.from('playlist_items').update({ position: i }).eq('id', id);

  await browser.close();
  console.log(failures ? `${failures} admin check(s) FAILED` : 'All admin checks passed');
  process.exit(failures ? 1 : 0);
})();
