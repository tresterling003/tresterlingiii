// Screenshots for visual review: node scripts/shot.mjs <out-dir> [scene ...]
import { chromium, serve } from './serve.mjs';
const [out, ...want] = process.argv.slice(2), { url, close } = await serve();
const at = (h) => `w.runUntil(Math.floor(w.time/86400)*86400+${h}*3600+(w.time%86400>${h}*3600?86400:0));p.stage.village.refreshLights();`;
const SCENES = {
  morning: { hour: 9 }, dusk: { hour: 18.4 }, night: { hour: 21 },
  green: { hour: 10.5, focus: [2, 8, 1 / 30], pitch: 0.5 }, shops: { hour: 12.5, focus: [20, 26, 1 / 26], pitch: 0.42, yaw: Math.PI }, houses: { hour: 9, focus: [2, -14, 1 / 24], pitch: 0.38 },
  street: { hour: 11.5, focus: [16, 22, 1 / 11], pitch: 0.25, yaw: 2.6 }, pier: { hour: 17.6, focus: [20, 58, 1 / 34], pitch: 0.4 }, light: { hour: 20.3, focus: [62, -4, 1 / 40], pitch: 0.25 }, phone: { hour: 10, phone: true },
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await Promise.all((want.length ? want : Object.keys(SCENES)).map(async (name) => {
  const s = SCENES[name], page = await b.newPage(s.phone ? { viewport: { width: 390, height: 844 }, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => { console.log(name, 'ERROR', e.message); process.exit(1); }); page.on('console', (m) => { if (m.type() === 'error') console.log(name, m.text()); });
  await page.goto(`${url}?seed=heron%20rock`); await page.waitForFunction('window.pocket', null, { timeout: 60000 });
  await page.evaluate(`{const p=window.pocket,w=p.stage.world;${at(s.hour)}w.speed=0;p.desktop.pitch=${s.pitch ?? 0.6};${s.yaw !== undefined ? `p.stage.place.yaw=${s.yaw};` : ''}${s.focus ? `p.desktop.focus(${s.focus});for(let i=0;i<80;i++)p.desktop.update(0.1)` : ''}}`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 60000 });
  await page.close();
}));
await b.close(); close();
