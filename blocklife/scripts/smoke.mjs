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
await page.addInitScript(() => localStorage.setItem('blocklife.settings.v1', JSON.stringify({ quality: 'med', showFps: true, autoLowered: true })));
await page.goto(`http://localhost:${PORT}/?seed=maple-12345${extra}`);

await step('world loads', async () => {
  await page.waitForFunction(() => window.__bl && window.__bl.state === 'playing', null, { timeout: 60000 });
  const s = await page.evaluate(() => ({ loadMs: window.__bl.loadMs, stats: window.__bl.world.stats, counts: window.__bl.world.meshCounts() }));
  console.log('  load', Math.round(s.loadMs), 'ms; mesh jobs', s.stats.meshJobs, 'avg', (s.stats.meshMsTotal / s.stats.meshJobs).toFixed(2), 'ms max', s.stats.meshMsMax.toFixed(1), 'ms', JSON.stringify(s.counts));
  await sleep(1500);
  await shot('01-spawn');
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
  const b = await page.evaluate(() => { const g = window.__bl; g.selectSlot(7); return new Promise((res) => setTimeout(() => res(g['doBuild']()), 100)); });
  if (!b) throw new Error('build failed');
  await sleep(400);
  await shot('03-built');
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
