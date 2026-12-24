// Screenshots for visual review: node scripts/shot.mjs <out-dir> [scene ...]
import { chromium, serve } from './serve.mjs';
const [out, ...want] = process.argv.slice(2), { url, close } = await serve();
const at = (h) => `w.runUntil(Math.floor(w.time/86400)*86400+${h}*3600+(w.time%86400>${h}*3600?86400:0));p.stage.village.refreshLights();`;
const SCENES = {
  morning: { hour: 9 }, dusk: { hour: 18.4 }, night: { hour: 21 },
  green: { hour: 10.5, focus: [2, 8, 1 / 30], pitch: 0.5 }, shops: { hour: 12.5, focus: [20, 26, 1 / 26], pitch: 0.42, yaw: Math.PI }, houses: { hour: 9, focus: [2, -14, 1 / 24], pitch: 0.38 },
  street: { hour: 11.5, focus: [16, 22, 1 / 11], pitch: 0.25, yaw: 2.6 }, pier: { hour: 17.6, focus: [20, 58, 1 / 34], pitch: 0.4 }, light: { hour: 20.3, focus: [62, -4, 1 / 40], pitch: 0.25 }, phone: { hour: 10, phone: true },
  zoo: { hour: 10, focus: [-40, 20, 1 / 16], pitch: 0.35, run: `['sheep','cow','horse','deer','dog','rabbit','chicken'].forEach((s,i)=>{for(let k=0;k<3;k++)w.execute({do:'animal',species:s,x:-46+i*2.6,z:16+k*3})});` },
  estate: { hour: 10, focus: [0, -96, 1 / 40], pitch: 0.4, run: `for(let i=0;i<16;i++)for(const dx of [-24,-8,8,24])w.execute({do:'sculpt',mode:'land',x:dx,z:-98,radius:17,amount:.5});['barn','windmill','hall','flats'].forEach((t,i)=>console.log(t,JSON.stringify(w.execute({do:'build',type:t,x:-24+i*15,z:-98,ry:0}))));` },
  snow: { hour: 11, run: `w.execute({do:'weather',type:'snow'});w.weather.snow=1;`, wait: 3500 }, storm: { hour: 14, run: `w.execute({do:'weather',type:'storm'});`, wait: 3500 }, fog: { hour: 9, run: `w.execute({do:'weather',type:'fog'});`, wait: 3500 },
  ui: { hour: 10, run: `document.querySelector('[data-group=build]').click()` }, who: { hour: 10, run: `document.querySelector('.live').click()` },
  home: { hour: 10, live: true, wait: 5000, in: 'home' }, homelit: { hour: 21, live: true, in: 'home' }, cafein: { hour: 10, live: true, in: 'cafe' }, shopin: { hour: 11, live: true, in: 'grocery' },
  walk: { hour: 10, live: true, at: [18, 14, 0.2] }, village: { hour: 16.5, live: true, at: [4, 20, 1.6] }, phonelive: { hour: 12, live: true, at: [6, 14, 0.4], phone: true },
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await Promise.all((want.length ? want : Object.keys(SCENES)).map(async (name) => {
  const s = SCENES[name], page = await b.newPage(s.phone ? { viewport: { width: 390, height: 844 }, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => { console.log(name, 'ERROR', e.message); process.exit(1); }); page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('{')) console.log(name, m.text()); });
  await page.goto(`${url}?seed=heron%20rock`); await page.waitForFunction('window.pocket', null, { timeout: 60000 });
  await page.evaluate(`{const p=window.pocket,w=p.stage.world;${at(s.hour)}w.speed=0;p.desktop.pitch=${s.pitch ?? 0.6};${s.yaw !== undefined ? `p.stage.place.yaw=${s.yaw};` : ''}${s.focus ? `p.desktop.focus(${s.focus});for(let i=0;i<80;i++)p.desktop.update(0.1)` : ''}}`);
  if (s.run) await page.evaluate(`{const p=window.pocket,w=p.stage.world;${s.run}}`);
  if (s.live) await page.evaluate(([where, at]) => { const p = window.pocket, w = p.stage.world, L = p.life; L.arrive('Sam Reed', { ...w.citizens()[2].citizen.look }); document.body.classList.add('living'); p.desktop.enabled = false; p.walker.dive(); for (let i = 0; i < 40; i++) p.walker.update(0.1);
    const live = (a) => w.execute({ do: 'live', action: a });
    if (where) { const b = where === 'home' ? w.entities.get(w.player.player.homeId) : w.entities.ofKind('building').find((b) => b.building.type === where); const r = live({ act: 'enter', id: b.id }); if (!r.ok) console.log(r.why); w.player.ry = b.ry + Math.PI; }
    else live({ act: 'walk', x: at[0], z: at[1], ry: at[2] }); L.turned = true; }, [s.in, s.at]);
  await page.waitForTimeout(s.wait ?? 2500);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 60000 });
  await page.close();
}));
await b.close(); close();
