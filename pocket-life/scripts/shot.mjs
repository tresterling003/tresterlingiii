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
  goals: { hour: 10 }, journal: { hour: 10, run: `document.querySelector('.rank').click()` }, prizes: { hour: 10, focus: [0, -96, 1 / 36], pitch: 0.35, run: `w.quests.done.push('ch1','ch2','ch3','ch4','ch5');for(let i=0;i<16;i++)for(const dx of [-24,-8,8,24])w.execute({do:'sculpt',mode:'land',x:dx,z:-98,radius:17,amount:.5});['statue','balloon','ferris'].forEach((t,i)=>console.log(t,JSON.stringify(w.execute({do:'build',type:t,x:-16+i*16,z:-98,ry:0}))));w.execute({do:'rainbow'})`, wait: 6000 },
  fireworks: { hour: 21, run: `w.quests.done.push('ch3');w.execute({do:'fireworks'})`, wait: 5200 },
  fishing: { hour: 10, live: true, at: [20, 72, 0], then: `L.cast(20,78);L.line.t=0;L.fishing(.01);L.strike();L.fishing=()=>{}` }, race: { hour: 10, live: true, at: [10, 14, 0], then: `L.startRace();L.race.t=5` }, bike: { hour: 10, live: true, at: [6, 14, 0.4], then: `w.player.player.bike=true;L.riding=true;p.walker.tilt(-.45)` },
  ride: { hour: 10, live: true, at: [6, 14, 0.4], then: `w.quests.done.push('ch2');for(let i=0;i<16;i++)for(const dx of [-8,8])w.execute({do:'sculpt',mode:'land',x:dx,z:-98,radius:17,amount:.5});const r=w.execute({do:'build',type:'balloon',x:0,z:-98,ry:0});L.ride={id:r.id,t:26,cabin:0};L.me.ry=1;L.turned=true;p.walker.tilt(-.4)`, wait: 4000 },
  favour: { hour: 11, live: true, at: [6, 14, 0.4], then: `const f=w.quests.favours[0],c=w.entities.get(f.from);c.citizen.insideId=null;c.citizen.path=[];c.x=7;c.z=17;w.entities.index(c);L.act({act:'walk',x:6.5,z:14.6,ry:.2});L.turned=true;w.speed=0` },
  furnished: { hour: 20, live: true, in: 'home', then: `const b=w.entities.get(w.player.player.homeId).building;b.extras=['fireplace','piano','aquarium','gramophone','trophies'];b.open=['fireplace'];w.quests.counts.shell=9;w.quests.medals=['bronze','gold'];w.quests.fish={sardine:20,bream:40,goldfin:90}` },
  funfair: { hour: 10, focus: [0, -96, 1 / 36], pitch: 0.35, run: `w.quests.done.push('ch1','ch2','roots','biz');for(let i=0;i<16;i++)for(const dx of [-24,-8,8,24])w.execute({do:'sculpt',mode:'land',x:dx,z:-98,radius:17,amount:.5});['castle','carousel'].forEach((t,i)=>console.log(t,JSON.stringify(w.execute({do:'build',type:t,x:-12+i*22,z:-98,ry:0}))));` },
  carousel: { hour: 10, live: true, at: [6, 14, 0.4], then: `w.quests.done.push('roots');for(let i=0;i<16;i++)for(const dx of [-24,-8,8,24])w.execute({do:'sculpt',mode:'land',x:dx,z:-98,radius:17,amount:.5});const r=w.execute({do:'build',type:'carousel',x:0,z:-98,ry:0});L.board(w.entities.get(r.id));setTimeout(()=>p.walker.tilt(-.3),2500)`, wait: 5000 },
  party: { hour: 20.6, focus: [0.5, 6, 1 / 22], pitch: 0.45, run: `w.execute({do:'party'});w.runUntil(w.time+3000);w.speed=1;`, wait: 6000 },
  dance: { hour: 20.6, live: true, at: [3, 14.5, 3.4], then: `w.execute({do:'party'});w.runUntil(w.time+3000);w.speed=1;L.startDance();`, wait: 4200 }, cake: { hour: 19, live: true, at: [-4, 3.5, 4.2], then: `w.execute({do:'party'});w.runUntil(w.time+3000);`, wait: 3000 },
  garden: { hour: 11, live: true, at: [6, 14, 0.4], then: `const pl=w.player,hm=w.entities.get(pl.player.homeId),ids=[];for(let r=5;r<30&&ids.length<5;r+=1)for(let a=0;a<6.28&&ids.length<5;a+=.35){const x=hm.building.doorX+Math.sin(a)*r,z=hm.building.doorZ+Math.cos(a)*r;pl.x=x;pl.z=z;const g=w.execute({do:'live',action:{act:'dig',x,z,ry:.3}});if(g.ok)ids.push(g.id)}ids.forEach((id,i)=>{const b=w.entities.get(id).bed;b.crop=['radishes','tomatoes','strawberries','sunflowers','pumpkin'][i];b.grown=1;b.wet=w.time+9e4});const m=w.entities.get(ids[2]);L.act({act:'walk',x:m.x+2.6,z:m.z+2.6,ry:3.9});pl.x=m.x+2.4;pl.z=m.z+2.4;pl.ry=3.93;L.turned=true;p.walker.tilt(-.35)` },
  post: { hour: 10, live: true, at: [17, 40, 0], then: `L.startRound();` }, owned: { hour: 11, focus: [20, 26, 1 / 22], pitch: 0.42, yaw: Math.PI, run: `p.life.arrive('Sam Reed',{...w.citizens()[2].citizen.look});w.ledger.push({id:9e3,t:w.time,from:'outside',to:w.player.id,cents:2e5,what:'t'});w.player.player.money+=2e5;const c=w.entities.ofKind('building').find(b=>b.building.type==='cafe');for(let i=0;i<3;i++)w.execute({do:'live',action:{act:'trade',id:c.id}});p.stage.selected=c.id;`, wait: 4500 },
  deal: { hour: 11, live: true, at: [6, 14, 0.4], phone: true, then: `const c=w.entities.ofKind('building').find(b=>b.building.type==='cafe');L.dealing(c)` },
  hello: { hour: 11, live: true, at: [6, 14, 0.4], then: `const c=w.citizens()[1];c.citizen.insideId=null;c.citizen.path=[];c.citizen.activity={type:'walk',label:'Out for a walk',placeId:null,until:w.time+9e4};c.x=7.6;c.z=18.4;w.entities.index(c);L.hush=0` },
  rainbow: { hour: 10, run: `w.quests.rainbow=true;`, wait: 7000 },
  forest: { hour: 9, live: true, at: [-34, -10, 2.6] }, beach: { hour: 17.8, live: true, at: [30, 58, 0.6] }, face: { hour: 10, live: true, at: [6, 14, 0.4], then: `const c=w.citizens()[1];c.citizen.insideId=null;c.citizen.path=[];c.x=6.7;c.z=15.8;c.ry=3.5;w.entities.index(c)` }, mountain: { hour: 11, focus: [-12, -46, 1 / 40], pitch: 0.35 },
  walk: { hour: 10, live: true, at: [18, 14, 0.2] }, village: { hour: 16.5, live: true, at: [4, 20, 1.6] }, phonelive: { hour: 12, live: true, at: [6, 14, 0.4], phone: true },
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const queue = want.length ? want : Object.keys(SCENES);
const shoot = async (name) => {
  const s = SCENES[name], page = await b.newPage(s.phone ? { viewport: { width: 390, height: 844 }, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => { console.log(name, 'ERROR', e.message); process.exit(1); }); page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('{')) console.log(name, m.text()); });
  await page.goto(`${url}?seed=heron%20rock&quality=${s.phone ? 'medium' : process.env.QUALITY ?? 'high'}`); await page.waitForFunction('window.pocket', null, { timeout: 60000 });
  await page.evaluate(`{const p=window.pocket,w=p.stage.world;${at(s.hour)}w.speed=0;p.desktop.pitch=${s.pitch ?? 0.6};${s.yaw !== undefined ? `p.stage.place.yaw=${s.yaw};` : ''}${s.focus ? `p.desktop.focus(${s.focus});for(let i=0;i<80;i++)p.desktop.update(0.1)` : ''}}`);
  if (s.run) await page.evaluate(`{const p=window.pocket,w=p.stage.world;${s.run}}`);
  if (s.live) await page.evaluate(([where, at]) => { const p = window.pocket, w = p.stage.world, L = p.life; L.arrive('Sam Reed', { ...w.citizens()[2].citizen.look }); document.body.classList.add('living'); p.desktop.enabled = false; p.walker.dive(); for (let i = 0; i < 40; i++) p.walker.update(0.1);
    const live = (a) => w.execute({ do: 'live', action: a });
    if (where) { const b = where === 'home' ? w.entities.get(w.player.player.homeId) : w.entities.ofKind('building').find((b) => b.building.type === where); const r = live({ act: 'enter', id: b.id }); if (!r.ok) console.log(r.why); w.player.ry = b.ry + Math.PI; }
    else live({ act: 'walk', x: at[0], z: at[1], ry: at[2] }); L.turned = true; }, [s.in, s.at]);
  if (s.then) await page.evaluate(`{const p=window.pocket,w=p.stage.world,L=p.life;${s.then}}`);
  await page.waitForTimeout(s.wait ?? 2500);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120000 });
  await page.close();
};
// A few at a time: drawing here is done without a graphics card.
await Promise.all([0, 1, 2].map(async () => { for (let n; (n = queue.shift());) await shoot(n); }));
await b.close(); close();
