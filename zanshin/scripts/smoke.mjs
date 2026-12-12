// Browser smoke test for ZANSHIN. Builds nothing: run `npm run build` first, then `npm run smoke`.
// Plays the built game in headless Chromium three ways (keyboard & mouse, phone touch, simulated
// gamepad), checks that the core loops work and that no errors are thrown, and saves screenshots.
// SHOTS=docs npm run smoke  -> writes the README screenshots (JPEG) into docs/.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const OUT = process.env.SHOTS ?? 'test-results';
// README screenshots are JPEG (rendered 3D compresses far better that way); test artefacts stay PNG
const snap = (page, name) => page.screenshot(process.env.SHOTS ? { path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 82 } : { path: `${OUT}/${name}.png` });
const DIR = process.env.DIST ?? 'dist';
mkdirSync(OUT, { recursive: true });
const PORT = 4319;
// run vite's own entry with node (not through npx) so server.kill() really stops it
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--outDir', DIR, '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((r) => { server.stdout.on('data', (d) => { if (String(d).includes(String(PORT))) r(); }); setTimeout(r, 8000); });
const URL = `http://localhost:${PORT}/`;

const failures = [];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

async function session(label, ctxOpts, fn, init) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.addInitScript(() => localStorage.clear());
  if (init) await page.addInitScript(init);
  await page.goto(URL);
  await page.waitForFunction(() => window.__ready, null, { timeout: 90000 });
  await page.waitForTimeout(1200);
  const check = async (name, f) => {
    try { await f(); console.log(`  ✓ ${label}: ${name}`); }
    catch (e) {
      failures.push(`${label}: ${name}: ${e.message}`);
      console.log(`  ✗ ${label}: ${name}: ${e.message}`);
      await page.screenshot({ path: `${OUT}/FAIL-${label}-${name.replace(/\W+/g, '_')}.png` }).catch(() => {});
    }
  };
  await fn(page, check);
  for (const e of errors) failures.push(`${label}: ${e}`);
  if (errors.length) console.log(`  ✗ ${label}: ${errors.length} page error(s)\n    ` + errors.slice(0, 5).join('\n    '));
  await ctx.close();
}

const G = (page, f, a) => page.evaluate(f, a);
const state = (page) => G(page, () => window.__game.state);
const waitPlay = (page) => page.waitForFunction(() => window.__game.state === 'play', null, { timeout: 90000 });

// ------------------------------------------------------------------ keyboard & mouse
console.log('Desktop (keyboard & mouse)');
await session('desktop', { viewport: { width: 1280, height: 720 } }, async (page, check) => {
  const shot = (n) => snap(page, n);
  await check('title screen', async () => { await page.waitForSelector('.title-menu .btn'); await shot('title'); });
  await check('character creator', async () => {
    await page.locator('.title-menu .btn').first().click();
    await page.waitForSelector('.creator');
    await page.waitForTimeout(800);
    await shot('creator');
    for (let i = 0; i < 6; i++) { await page.locator('.cr-foot .btn.primary').click(); await page.waitForTimeout(250); }
    await page.locator('.name-in').fill('Kaito');
    await page.locator('.cr-foot .btn.primary').click();
    await waitPlay(page);
    await page.waitForTimeout(2500);
  });
  await check('movement', async () => {
    const p0 = await G(page, () => window.__game.player.pos.toArray());
    const moved = () => G(page, (a) => Math.hypot(window.__game.player.pos.x - a[0], window.__game.player.pos.z - a[2]), p0);
    await page.keyboard.down('w');
    let d = 0;
    for (let i = 0; i < 25 && d < 2; i++) { await page.waitForTimeout(200); d = await moved(); }
    await page.keyboard.up('w');
    if (d < 2) throw new Error(`player only moved ${d.toFixed(1)} m`);
  });
  await check('melee combo + jutsu on a training dummy', async () => {
    await page.waitForFunction(() => !document.querySelector('.sfx-banner.on'), null, { timeout: 15000 }).catch(() => {});
    await G(page, () => { const g = window.__game; const d = g.enemies.find((e) => e.def.id === 'dummy'); const p = d.pos.clone(); p.z -= 1.5; g.player.resetForSpawn(p, 0); g.cam.snapBehind(0); });
    await page.waitForTimeout(400);
    // keep the chain going (headless software rendering can be very slow, so poll rather than time it)
    let combo = 0;
    for (let i = 0; i < 60 && combo < 3; i++) {
      await G(page, () => window.__game.input.tap('light'));
      await page.waitForTimeout(150);
      combo = await G(page, () => window.__game.player.bestCombo);
    }
    if (combo < 3) throw new Error(`best combo only ${combo}`);
    await page.keyboard.press('1');
    let cd = 0;
    for (let i = 0; i < 30 && !(cd > 0); i++) { await page.waitForTimeout(150); cd = await G(page, () => window.__game.player.cds[0]); }
    await page.waitForTimeout(300);
    await shot('combat');
    if (!(cd > 0)) throw new Error('jutsu 1 did not go on cooldown');
  });
  await check('talk to mentor (quest dialog)', async () => {
    await G(page, () => { const g = window.__game; const n = g.npcs.find((n) => n.def.id === 'mentor'); const p = n.pos.clone(); p.z += 1.6; g.player.resetForSpawn(p, Math.PI); });
    await page.waitForTimeout(500);
    await G(page, () => window.__game.doInteract());
    await page.waitForSelector('.dialog');
    await shot('dialog');
    for (let i = 0; i < 20 && (await page.locator('.dialog').count()); i++) { await page.locator('.dlg-next').click({ force: true }); await page.waitForTimeout(150); }
    const step = await G(page, () => window.__game.save.quest.step);
    if (step < 1) throw new Error('quest did not advance after talking');
  });
  await check('pause hub tabs', async () => {
    await page.keyboard.press('Escape');
    await page.waitForSelector('.hub');
    for (const t of ['Inventory', 'Jutsu', 'Quests', 'Map', 'Feats', 'Settings', 'Character']) {
      await page.locator('.hub-tabs .tab', { hasText: t }).click();
      await page.waitForTimeout(200);
      if (t === 'Map') await shot('map');
      if (t === 'Character') await shot('hub');
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    if ((await state(page)) !== 'play') throw new Error('hub did not close');
  });
  await check('forge and market', async () => {
    await G(page, () => window.__game.openMenu('forge'));
    await page.waitForSelector('.forge');
    await shot('forge');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await G(page, () => window.__game.openMenu('market'));
    await page.waitForSelector('.market');
    const mon0 = await G(page, () => window.__game.save.mon);
    await page.locator('.mk-card .btn.buy:not(.dim)').first().click();
    const mon1 = await G(page, () => window.__game.save.mon);
    if (!(mon1 < mon0)) throw new Error('buying did not spend Mon');
    await shot('market');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  });
  await check('travel to Rainspire', async () => {
    await G(page, () => window.__game.travel('rain'));
    await waitPlay(page);
    await page.waitForTimeout(1500);
    if ((await G(page, () => window.__game.zoneId)) !== 'rain') throw new Error('did not arrive');
    await page.waitForFunction(() => !document.querySelector('.sfx-banner.on'), null, { timeout: 15000 }).catch(() => {});
    await G(page, () => { window.__game.cam.pitch = 0.12; });
    await page.waitForTimeout(800);
    await shot('rain');
  });
  await check('night siege of the village', async () => {
    await G(page, () => window.__game.travel('village', { night: true }));
    await waitPlay(page);
    if (!(await G(page, () => window.__game.night))) throw new Error('not night');
    await page.waitForFunction(() => !document.querySelector('.sfx-banner.on'), null, { timeout: 15000 }).catch(() => {});
    // the test character is level 1 and the night siege is a level 23+ area: keep it alive for the photo
    await G(page, () => { const g = window.__game; g.player.invuln = 60; g.player.hp = g.player.maxHp; g.cam.pitch = 0.1; });
    await page.waitForTimeout(2500);
    await shot('night');
    if ((await G(page, () => window.__game.player.hp)) <= 0) throw new Error('player died despite invulnerability');
  });
});

// ------------------------------------------------------------------ phone (touch)
console.log('Phone (touch, landscape + portrait)');
for (const dev of ['Pixel 7 landscape', 'iPhone 13']) {
  const d = { ...devices[dev] };
  delete d.defaultBrowserType;
  const label = dev.includes('landscape') ? 'phone-landscape' : 'phone-portrait';
  await session(label, d, async (page, check) => {
    await check('start a game by tapping', async () => {
      await page.locator('.title-menu .btn').first().tap();
      await page.waitForSelector('.creator');
      for (let i = 0; i < 7; i++) { await page.locator('.cr-foot .btn.primary').tap(); await page.waitForTimeout(200); }
      await waitPlay(page);
      await page.waitForTimeout(2000);
      if (!(await page.locator('.touch').isVisible())) throw new Error('touch controls not shown');
    });
    await check('virtual stick moves the player', async () => {
      const vp = page.viewportSize();
      const cdp = await page.context().newCDPSession(page);
      const sx = vp.width * 0.18, sy = vp.height * 0.72;
      const z0 = await G(page, () => window.__game.player.pos.z);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 1 }] });
      for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - i * 12, id: 1 }] }); await page.waitForTimeout(30); }
      await page.waitForTimeout(1200);
      await snap(page, label);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const z1 = await G(page, () => window.__game.player.pos.z);
      if (Math.abs(z1 - z0) < 2) throw new Error('stick did not move the player');
    });
    await check('attack button', async () => {
      for (let i = 0; i < 3; i++) { await page.locator('.b-light').tap(); await page.waitForTimeout(200); }
      const st = await G(page, () => window.__game.player.state);
      if (!['attack', 'free'].includes(st)) throw new Error(`unexpected state ${st}`);
    });
    await check('menu button opens the hub', async () => {
      await page.locator('.topbtn').first().tap();
      await page.waitForSelector('.hub');
      await page.locator('.hub .close').tap();
      await page.waitForTimeout(300);
      if ((await state(page)) !== 'play') throw new Error('hub did not close');
    });
  });
}

// ------------------------------------------------------------------ gamepad
console.log('Controller (simulated standard gamepad)');
await session('gamepad', { viewport: { width: 1280, height: 720 } }, async (page, check) => {
  const setBtn = (i, v) => G(page, ([i, v]) => { const b = window.__pad.buttons[i]; b.pressed = v; b.value = v ? 1 : 0; }, [i, v]);
  const press = async (i, hold = 120) => { await setBtn(i, true); await page.waitForTimeout(hold); await setBtn(i, false); await page.waitForTimeout(180); };
  const A = 0, B = 1, X = 2, RB = 5, START = 9;
  await check('menus with the pad only', async () => {
    await press(A); await page.waitForTimeout(300);
    if ((await state(page)) === 'title') await press(A);
    await page.waitForTimeout(800);
    for (let i = 0; i < 8 && (await state(page)) === 'creator'; i++) { await press(A); await page.waitForTimeout(400); }
    await waitPlay(page);
    await page.waitForTimeout(2000);
  });
  await check('stick movement, attacks and RB+X jutsu', async () => {
    await G(page, () => { window.__pad.axes = [0, -1, 0, 0]; });
    await page.waitForTimeout(1200);
    await G(page, () => { window.__pad.axes = [0, 0, 0, 0]; });
    for (let i = 0; i < 3; i++) await press(X, 80);
    await setBtn(RB, true); await page.waitForTimeout(80); await press(X, 80); await setBtn(RB, false);
    await page.waitForTimeout(800);
    const cd = await G(page, () => window.__game.player.cds[0]);
    if (!(cd > 0)) throw new Error('RB + X did not cast jutsu 1');
    await snap(page, 'gamepad');
  });
  await check('Start opens the hub, B closes it', async () => {
    await press(START); await page.waitForTimeout(400);
    if ((await state(page)) !== 'menu') throw new Error('Start did not open the hub');
    await press(RB); await page.waitForTimeout(200);
    await press(B); await page.waitForTimeout(400);
    if ((await state(page)) !== 'play') throw new Error('B did not close the hub');
  });
}, () => {
  const pad = { id: 'Smoke Pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), axes: [0, 0, 0, 0] };
  window.__pad = pad;
  navigator.getGamepads = () => [pad, null, null, null];
});

await browser.close();
server.kill();
if (failures.length) {
  console.log(`\n${failures.length} failure(s):\n- ` + failures.join('\n- '));
  process.exit(1);
}
console.log('\nAll smoke checks passed.');
