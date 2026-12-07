// Headless smoke + perf check. Usage: npm run build && npm run smoke
// Loads the built game in headless Chromium (SwiftShader software GL), waits for the world,
// walks, builds, breaks, and prints load time, mesher timings and render stats.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = process.env.SHOTS ?? 'test-results';
const PORT = 4321;
mkdirSync(OUT, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((r) => { server.stdout.on('data', (d) => { if (String(d).includes(String(PORT))) r(); }); setTimeout(r, 6000); });

const errors = [];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const mobile = process.env.MOBILE === '1';
const ctx = await browser.newContext(mobile
  ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }
  : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`console.${m.type()}: ${m.text()}`); });
const sleep = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const step = async (name, fn) => {
  try { await fn(); console.log('✓', name); }
  catch (e) { await shot(`FAIL-${name.replace(/\W+/g, '_')}`).catch(() => {}); errors.push(`${name}: ${e.message}`); console.log('✗', name, e.message); }
};
const extra = process.env.QS ?? '';
await page.addInitScript(() => localStorage.setItem('blocklife.settings.v1', JSON.stringify({ quality: 'med', showFps: true, autoLowered: true, autoRes: false })));
await page.goto(`http://localhost:${PORT}/?seed=maple-12345${extra}`);

await step('world loads', async () => {
  await page.waitForFunction(() => window.__bl && window.__bl.state === 'playing', null, { timeout: 60000 });
  const s = await page.evaluate(() => ({ loadMs: window.__bl.loadMs, stats: window.__bl.world.stats, counts: window.__bl.world.meshCounts() }));
  console.log('  load', Math.round(s.loadMs), 'ms; mesh jobs', s.stats.meshJobs, 'avg', (s.stats.meshMsTotal / s.stats.meshJobs).toFixed(2), 'ms max', s.stats.meshMsMax.toFixed(1), 'ms', JSON.stringify(s.counts));
  await sleep(1500);
  await shot('01-spawn');
});

// Plot only: build a room on the grass, put the free bed, fridge and desk in it, and the first
// story goal ("Move in") completes.
if (extra.includes('mode=plot')) await step('plot: room + free furniture', async () => {
  const r = await page.evaluate(() => new Promise((res) => {
    const g = window.__bl;
    g.setCreative(false);
    const out = { goal0: g.town.goals[0]?.kind, money0: g.econ.money };
    // flat spot 12 blocks north of the player, on top of the ground
    const px = Math.floor(g.player.x), pz = Math.floor(g.player.z) - 14;
    let gy = 90; while (gy > 1 && !g.world.isSolid(px, gy, pz)) gy--;
    g.player.yaw = 0; g.player.pitch = -0.4;
    g.hotbar[g.sel] = { kind: 'kit', id: 'room', mat: 9 };
    const ground = { hit: true, x: px, y: gy, z: pz, nx: 0, ny: 1, nz: 0, dist: 6, id: 1 };
    g.builder.update(g.hotbar[g.sel], 0, ground);
    const kp = { ...g.builder.plan };
    out.room = g.doBuild() ? 'ok' : kp.reason;
    const ax = kp.x, ay = kp.y, az = kp.z;
    // room interior for facing 0: x ax-4..ax+5, z az-10..az-1, floor at ay-1
    const place = (id, x, z) => {
      g.hotbar[g.sel] = { kind: 'prop', id };
      g.builder.update(g.hotbar[g.sel], 0, { hit: true, x, y: ay - 1, z, nx: 0, ny: 1, nz: 0, dist: 3, id: 5 });
      const plan = { ...g.builder.plan };
      return g.doBuild() ? `${id}:${plan.price}` : `${id}:${plan.reason}`;
    };
    out.placed = [place('bed', ax - 2, az - 7), place('fridge', ax + 4, az - 8), place('desk', ax + 3, az - 3)].join(',');
    out.owned = [...g.props.list.values()].filter((p) => p.owner === 'you').map((p) => p.type).join(',');
    out.spent = out.money0 - g.econ.money;
    g.town.rescan(g.absHours);
    g.town.checkGoals(g.absHours);
    const u = g.town.units.find((x) => x.mine);
    out.unit = u ? `${u.type} enclosed=${u.enclosed} missing=${u.missing}` : 'none';
    out.goalNow = g.town.goals[0]?.kind;
    out.money1 = g.econ.money;
    g.player.setPos(ax + 0.5, ay, az - 1.5); g.player.yaw = 0.3; g.player.pitch = -0.3;
    setTimeout(() => res(out), 800);
  }));
  console.log('  plot', JSON.stringify(r));
  await shot('07-plot-room');
  if (r.room !== 'ok') throw new Error('room kit failed');
  if (r.owned !== 'bed,fridge,desk') throw new Error('freebies not owned');
  if (r.goalNow === 'setup') throw new Error('setup goal did not complete');
  await page.evaluate(() => { const g = window.__bl; const s = g.spawn; g.player.setPos(s.x, s.y + 0.01, s.z); g.player.yaw = s.yaw; g.player.pitch = -0.12; });
  await sleep(300);
});

// City only: your furnished house, working at the desk, furnishing the house next door for a
// resident, then the morning report and the Town panel.
if (!extra.includes('mode=plot')) await step('town: work, resident, report', async () => {
  const r = await page.evaluate(() => new Promise((res) => {
    const g = window.__bl;
    g.setCreative(false);
    g.player.flying = false;
    const out = {};
    const mine = [...g.props.list.values()].filter((p) => p.owner === 'you');
    out.starter = mine.map((p) => p.type).join(',');
    const myUnit = g.town.units.find((u) => u.mine);
    out.myHome = myUnit ? `${myUnit.type} enclosed=${myUnit.enclosed} valid=${myUnit.valid} q=${myUnit.quality} missing=${myUnit.missing}` : 'none';
    const bed = mine.find((p) => p.type === 'bed');
    const X0 = bed.x - 1, Z1 = bed.z + 4, Z0 = Z1 - 13, y = bed.y;
    // stand inside, looking at the bed
    g.player.setPos(X0 + 7.5, y, Z0 + 3.5); g.player.yaw = Math.PI * 0.85; g.player.pitch = -0.35;
    // work one hour at the desk
    const desk = mine.find((p) => p.type === 'desk');
    const m0 = g.econ.money, h0 = g.absHours;
    Object.assign(g.hit, { hit: true, id: 65536 + desk.id });
    g['doUse']();
    out.working = !!g.doing;
    const t0 = performance.now();
    const waitWork = () => {
      if (g.doing && performance.now() - t0 < 15000) return setTimeout(waitWork, 200);
      out.earned = g.econ.money - m0;
      out.hoursPassed = +(g.absHours - h0).toFixed(2);
      // furnish the house next door (31 blocks east)
      const nx = X0 + 31;
      const place = (id, x, z) => {
        g.hotbar[g.sel] = { kind: 'prop', id };
        g.builder.update(g.hotbar[g.sel], 0, { hit: true, x, y: y - 1, z, nx: 0, ny: 1, nz: 0, dist: 3, id: 5 });
        const plan = { ...g.builder.plan };
        return g.doBuild() ? 'ok' : plan.reason;
      };
      out.placed = [place('bed', nx + 3, Z0 + 9), place('toilet', nx + 10, Z0 + 3), place('fridge', nx + 10, Z0 + 9)].join(',');
      g.skipHours(3);
      const u = g.town.units.find((x) => !x.mine && x.type === 'home');
      out.nextDoor = u ? `valid=${u.valid} beds=${u.beds} missing=${u.missing}` : 'none';
      out.pop = g.town.population;
      out.goals = g.town.goals.map((x) => x.text).join(' | ');
      setTimeout(() => res(out), 600);
    };
    setTimeout(waitWork, 500);
  }));
  console.log('  town', JSON.stringify(r));
  await shot('07-home');
  if (!r.starter.includes('bed') || !r.myHome.startsWith('home')) throw new Error('starter home missing');
  if (!(r.earned > 0)) throw new Error('work paid nothing');
  if (r.pop < 1) throw new Error('nobody moved in');
  // jump to the next morning: the report shows and the clock stops
  const rep = await page.evaluate(() => new Promise((res) => {
    const g = window.__bl;
    const h = g.absHours, next = Math.ceil((h - 6) / 24) * 24 + 6;
    g.skipHours(next - h + 0.01);
    setTimeout(() => res({ ui: g.ui, money: g.econ.money, day: g.day }), 500);
  }));
  console.log('  report', JSON.stringify(rep));
  await shot('08-report');
  if (rep.ui !== 'report') throw new Error('no morning report');
  await page.evaluate(() => { window.__bl.closeUi(); window.__bl.openTown('people'); });
  await sleep(500);
  await shot('09-town-people');
  await page.evaluate(() => { window.__bl.townPanel.open('buildings'); });
  await sleep(300);
  await shot('09b-town-buildings');
  // back outside for the movement tests
  await page.evaluate(() => { const g = window.__bl; g.closeUi(); const s = g.spawn; g.player.setPos(s.x, s.y + 0.01, s.z); g.player.yaw = s.yaw; g.player.pitch = -0.12; });
  await sleep(300);
});

await step('walk + jump', async () => {
  const before = await page.evaluate(() => [window.__bl.player.x, window.__bl.player.z]);
  await page.keyboard.down('KeyW'); await sleep(1200); await page.keyboard.press('Space'); await sleep(600); await page.keyboard.up('KeyW');
  const after = await page.evaluate(() => [window.__bl.player.x, window.__bl.player.z]);
  const moved = Math.hypot(after[0] - before[0], after[1] - before[1]);
  console.log('  moved', moved.toFixed(2), 'blocks');
  if (moved < 2) throw new Error('player did not move');
  await shot('02-walk');
});

await step('break + build', async () => {
  const r = await page.evaluate(() => {
    const g = window.__bl; g.player.pitch = -0.9; return new Promise((res) => setTimeout(() => {
      const h = { ...g.hit }; const before = g.world.getBlock(h.x, h.y, h.z);
      g['doBreak'](); const after = g.world.getBlock(h.x, h.y, h.z);
      res({ h, before, after });
    }, 200));
  });
  console.log('  broke', JSON.stringify(r));
  if (!r.h.hit || r.after !== 0) throw new Error('break failed');
  await sleep(300);
  const b = await page.evaluate(() => { const g = window.__bl; g.hotbar[g.sel] = { kind: 'block', id: 9 }; return new Promise((res) => setTimeout(() => res(g['doBuild']()), 100)); });
  if (!b) throw new Error('build failed');
  await sleep(400);
  await shot('03-built');
});

await step('kits: money, undo, stack', async () => {
  const r = await page.evaluate(() => new Promise((res) => {
    const g = window.__bl;
    g.setCreative(false);
    g.player.yaw += Math.PI; g.player.pitch = -0.75; g.hotbar[g.sel] = { kind: 'kit', id: 'wall', mat: 9 };
    setTimeout(() => {
      const out = { plan: { ...g.builder.plan } };
      const m0 = g.econ.money;
      out.built = g.doBuild();
      out.spent = m0 - g.econ.money;
      const e = g.builder.history.undoStack.at(-1);
      out.cells = e ? e.blocks.length / 5 : 0;
      g['undo']();
      out.refunded = g.econ.money === m0;
      const b = e.blocks; let restored = true;
      for (let i = 0; i < b.length; i += 5) if (g.world.getBlock(b[i], b[i + 1], b[i + 2]) !== b[i + 3]) restored = false;
      out.restored = restored;
      g.setCreative(true);
      // tower: place one, then aim at it and check the next floor snaps on top
      g.hotbar[g.sel] = { kind: 'kit', id: 'tower', mat: 11 };
      setTimeout(() => {
        const p0 = { ...g.builder.plan };
        out.tower = g.doBuild();
        const fake = { hit: true, x: p0.x, y: p0.y + 3, z: p0.z, nx: 0, ny: 0, nz: -1, dist: 5, id: 11 };
        g.builder.update(g.hotbar[g.sel], g.player.yaw, fake);
        out.stack = { stacked: g.builder.plan.stacked, dy: g.builder.plan.y - p0.y };
        out.tower2 = g.doBuild();
        res(out);
      }, 150);
    }, 200);
  }));
  console.log('  kit', JSON.stringify(r));
  if (!r.built || !(r.spent > 0) || !r.refunded || !r.restored) throw new Error('kit build/undo/money failed');
  if (!r.tower || !r.stack.stacked || r.stack.dy !== 8 || !r.tower2) throw new Error('tower stacking failed');
  await sleep(600);
  await shot('03b-kits');
});

await step('catalog', async () => {
  await page.evaluate(() => window.__bl.openCatalog('kits'));
  await sleep(800);
  const n = await page.evaluate(() => [...document.querySelectorAll('.cat-card img')].filter((i) => i.src.startsWith('data:image')).length);
  console.log('  kit thumbnails', n);
  if (n < 10) throw new Error('missing thumbnails');
  await shot('06-catalog');
  await page.evaluate(() => window.__bl.openCatalog('home'));
  await sleep(800);
  await shot('06b-catalog-home');
  await page.evaluate(() => window.__bl.closeUi());
});

await step('perf sample', async () => {
  await page.evaluate(() => { window.__bl.player.pitch = -0.05; });
  await sleep(2500);
  const p = await page.evaluate(() => ({ fps: window.__bl.fps, cpu: window.__bl.frameMs, info: window.__bl.renderer.info.render, counts: window.__bl.world.meshCounts() }));
  console.log('  fps(swiftshader)', p.fps.toFixed(1), 'cpu/frame', p.cpu.toFixed(2), 'ms draws', p.info.calls, 'tris', p.info.triangles, JSON.stringify(p.counts));
  await shot('04-view');
});

await step('fly up and look', async () => {
  await page.evaluate(() => { const g = window.__bl; g.player.flying = true; g.player.y += 25; g.player.py = g.player.y; g.player.pitch = -0.5; });
  await sleep(1500);
  await shot('05-aerial');
});

console.log(errors.length ? `\n${errors.length} problem(s):\n` + errors.join('\n') : '\nno errors');
await browser.close();
server.kill();
process.exit(errors.filter((e) => !e.includes('GPU stall') && !e.includes('swiftshader')).length ? 1 : 0);
