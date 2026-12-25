// Drives the built game with real mouse, keyboard and touch input: npm run build:live && npm run smoke
import { chromium, serve } from './serve.mjs';
const { url, close } = await serve(), start = Date.now(), shot = process.argv[2];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', `${((Date.now() - start) / 1000).toFixed(0)}s`, name, ok ? '' : info); if (!ok) failed++; };
const watch = (page) => { const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); return errors; };
// Software drawing takes most of the time here, so draw one frame in five. Everything else runs every frame.
const ready = async (page) => { await page.waitForFunction('window.pocket', null, { timeout: 25000 }); await page.evaluate(() => { const r = window.pocket.renderer, draw = r.render.bind(r); let n = 0; r.render = (a, b) => { if (n++ % 5 === 0) draw(a, b); }; }); };

async function shape() {
  const ctx = await b.newContext({ viewport: { width: 800, height: 500 } }), page = await ctx.newPage(), errors = watch(page); page.setDefaultTimeout(8000);
  await page.goto(`${url}?quality=low`); await ready(page);
  // Aim at an open bit of ground by asking where it is on screen.
  const screen = (x, z) => page.evaluate(([x, z]) => { const p = window.pocket, w = p.stage.world, cam = p.stage.scene.children.find((c) => c.isCamera), v = p.stage.toRoom(x, Math.max(0, w.terrain.heightAt(x, z)), z).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, [x, z]);
  const height = (x, z) => page.evaluate(([x, z]) => window.pocket.stage.world.terrain.heightAt(x, z), [x, z]);
  const count = (k) => page.evaluate((k) => window.pocket.stage.world.entities.ofKind(k).length, k);
  const tool = async (t, group) => { await page.click(`[data-group=${group}]`); if (t !== 'look') await page.click(`[data-tool=${t}]`); };
  await page.click('[aria-label=Paused]');
  await page.waitForTimeout(400);
  const X = -40, Z = 8, h0 = await height(X, Z);
  await tool('pull', 'land');
  let [x, y] = await screen(X, Z);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 50, { steps: 6 }); await page.waitForTimeout(500); await page.mouse.up();
  const h1 = await height(X, Z);
  check('dragging up with Pull lifts a hill', h1 > h0 + 3, `${h0} -> ${h1}`);
  await tool('plant', 'nature');
  const t0 = await count('tree');
  [x, y] = await screen(X + 6, Z + 6);
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(1200); await page.mouse.up();
  const t1 = await count('tree');
  check('holding Plant scatters seedlings', t1 > t0 + 1, `${t0} -> ${t1}`);
  if (shot) await page.screenshot({ path: `${shot}/hill.png` });
  await page.keyboard.press('Control+z');
  check('undo removes that planting', (await count('tree')) === t0);
  await tool('dig', 'land');
  [x, y] = await screen(-44, 24);
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up();
  check('digging goes below sea level', (await height(-44, 24)) < 0, String(await height(-44, 24)));
  await tool('land', 'land');
  await page.evaluate(() => { const d = window.pocket.desktop; d.focus(-40, 20, d.homeScale()); }); await page.waitForTimeout(1500);
  const S = [-84, 40], sea = await height(...S);
  [x, y] = await screen(...S);
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForFunction(([x, z]) => window.pocket.stage.world.terrain.heightAt(x, z) > 0.6, S, { timeout: 12000 }).catch(() => {}); await page.mouse.up();
  check('holding New land raises an island from the sea', sea < 0 && (await height(...S)) > 0.5, `${sea} -> ${await height(...S)}`);
  await page.click('[data-group=build]'); await page.click('[data-pick=barn]');
  const b0 = await count('building');
  const plot = await page.evaluate(() => { const w = window.pocket.stage.world; for (let x = -60; x < -20; x += 3) for (let z = -20; z < 45; z += 3) if ([0, 0.8, 1.6].every((r) => [-2, 0, 2].every((d) => !w.buildRefusal('barn', x + d, z + d, r)))) return [x, z]; });
  [x, y] = await screen(...plot);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 3, y); await page.waitForTimeout(200); await page.mouse.up(); await page.waitForTimeout(300);
  check('letting go puts up a barn', (await count('building')) === b0 + 1, await page.textContent('.toast'));
  if (shot) await page.screenshot({ path: `${shot}/barn.png` });
  const c0 = await count('citizen'), a0 = await count('animal');
  await tool('person', 'life'); [x, y] = await screen(8, 5); await page.mouse.click(x, y);
  await tool('animal', 'life'); await page.click('[data-pick=cow]'); await page.mouse.click(x + 12, y);
  check('a tap welcomes a person and a cow', (await count('citizen')) === c0 + 1 && (await count('animal')) === a0 + 1, await page.textContent('.toast'));
  await tool('road', 'build'); const roads = () => page.evaluate(() => window.pocket.stage.world.roads.length), r0 = await roads(), line = [await screen(-14, 21), await screen(-22, 28), await screen(-24, 36)];
  await page.mouse.move(...line[0]); await page.mouse.down(); for (const q of line.slice(1)) { await page.mouse.move(...q, { steps: 5 }); await page.waitForTimeout(150); } await page.waitForTimeout(150); await page.mouse.up();
  check('dragging lays a road', (await roads()) === r0 + 1, await page.textContent('.toast'));
  await page.click('[data-group=weather]'); await page.click('[data-pick=snow]'); await page.waitForTimeout(400);
  check('the weather changes on request', (await page.evaluate(() => window.pocket.stage.world.weather.type)) === 'snow');
  check('no errors while shaping', !errors.length, errors.join('; '));
}
async function saves() {
  const ctx = await b.newContext({ viewport: { width: 800, height: 500 } }), page = await ctx.newPage(), errors = watch(page); page.setDefaultTimeout(8000);
  await page.goto(`${url}?quality=low`); await ready(page);
  await page.click('[aria-label=Paused]');
  await page.evaluate(() => { const w = window.pocket.stage.world; w.execute({ do: 'sculpt', mode: 'raise', x: -40, z: 8, radius: 8, amount: 5 }); w.execute({ do: 'plant', species: 'oak', x: -38, z: 10 }); w.execute({ do: 'animal', species: 'cow', x: 5, z: 5 }); w.execute({ do: 'weather', type: 'rain' }); });
  const yaw = () => page.evaluate(() => window.pocket.stage.place.yaw), scale = () => page.evaluate(() => window.pocket.stage.place.scale);
  const y0 = await yaw(), s0 = await scale();
  await page.mouse.move(320, 190); await page.mouse.down(); await page.mouse.move(470, 190, { steps: 5 }); await page.mouse.up();
  check('dragging turns the island', Math.abs((await yaw()) - y0) > 0.4);
  await page.mouse.wheel(0, -600); await page.waitForTimeout(300);
  check('the wheel resizes the island', (await scale()) > s0 * 1.2);
  await page.click('[aria-label=Residents]'); await page.click('dialog li:nth-child(3) button'); await page.waitForTimeout(1200);
  check('picking a resident opens their card', (await page.textContent('.card h2')) === 'Imani Reyes', await page.textContent('.card h2'));
  if (shot) await page.screenshot({ path: `${shot}/card.png` });
  await page.click('[aria-label="Islands and saving"]');
  if (shot) await page.screenshot({ path: `${shot}/menu.png` });
  await page.click('text=Save now'); await page.waitForTimeout(500);
  const print = () => page.evaluate(() => { const { savedOn, view, ...rest } = window.pocket.snapshot().body; return JSON.stringify(rest); });
  const before = await print();
  await page.reload(); await ready(page);
  const after = await print();
  check('closing and reopening restores exactly the same world', before === after, `${before.length} vs ${after.length}`);
  await page.click('[aria-label="Islands and saving"]'); await page.fill('[aria-label="Island name"]', 'Second'); await page.fill('[aria-label=Seed]', 'abc'); await page.click('text=Create'); await page.waitForTimeout(900);
  check('a new island opens', (await page.evaluate(() => window.pocket.stage.world.name)) === 'Second');
  await page.click('[aria-label="Islands and saving"]'); await page.waitForTimeout(200); await page.click('dialog .list button:has-text("Heron Rock")'); await page.waitForTimeout(900);
  check('the first island is still intact', (await print()) === before);
  await page.keyboard.press('F2'); await page.waitForTimeout(700);
  const stats = await page.textContent('.dev pre');
  check('developer panel reports a healthy world', stats.includes('healthy'), stats);
  console.log('     ' + stats.split('\n').join(' | '));
  check('no errors on the page', !errors.length, errors.join('; '));
}
async function living() {
  const ctx = await b.newContext({ viewport: { width: 640, height: 400 } }), page = await ctx.newPage(), errors = watch(page); page.setDefaultTimeout(8000);
  await page.goto(`${url}?quality=low`); await ready(page);
  await page.click('.live'); await page.fill('[aria-label="Your name"]', 'Sam Reed'); await page.click('[aria-label="Top 3"]');
  if (shot) await page.screenshot({ path: `${shot}/wardrobe.png` });
  await page.click('.go');
  await page.waitForFunction("window.pocket.walker.mode === 'walk'", null, { timeout: 20000 });
  check('stepping inside puts you on the same island at full size', await page.evaluate(() => { const p = window.pocket; return p.stage.place.scale === 1 && p.stage.world.player.name === 'Sam Reed' && document.querySelector('.hud').offsetParent !== undefined; }));
  // Prize money is checked in its own run; here only wages and shopping should move the balance.
  await page.evaluate(() => { const q = window.pocket.stage.world.quests; q.daily.tasks = []; q.done.push('arrive', 'meet', 'shift', 'cook', 'friend'); });
  const m = await page.evaluate(() => window.pocket.stage.world.player.player.money);
  const me = () => page.evaluate(() => { const e = window.pocket.stage.world.player; return { x: e.x, z: e.z, ...e.player }; });
  const m0 = await me(); await page.keyboard.down('w'); await page.waitForFunction(([x, z]) => { const e = window.pocket.stage.world.player; return Math.hypot(e.x - x, e.z - z) > 0.6; }, [m0.x, m0.z], { timeout: 6000 }).catch(() => {}); await page.keyboard.up('w'); const m1 = await me();
  check('the keyboard walks you about', Math.hypot(m1.x - m0.x, m1.z - m0.z) > 0.4, JSON.stringify([m0.x, m0.z, m1.x, m1.z]));
  // Walk up to a thing, look at it, and see what the game offers.
  const go = async (spot, want) => {
    await page.evaluate(([spot]) => { const p = window.pocket, L = p.life; const T = L.targets(), t = spot === 'first' ? T[0] : T.find((x) => x.first.label.includes(spot) || x.second?.label.includes(spot)); if (!t) throw new Error(`nothing offers ${spot}: ${T.map((x) => x.first.label)}`);
      const e = L.me, w = p.stage.world; let best = null; for (let r = 0.9; r < 2 && !best; r += 0.3) for (let a = 0; a < 6.28; a += 0.4) { const x = t.at.x + Math.sin(a) * r, z = t.at.z + Math.cos(a) * r, o = p.stride(w, x, z, 0, 0, L.here); if (Math.hypot(o[0] - x, o[1] - z) < 0.01) { best = [x, z]; break; } }
      if (!best) throw new Error(`cannot stand near ${spot}`);
      w.execute({ do: 'live', action: { act: 'walk', x: best[0], z: best[1], ry: Math.atan2(t.at.x - best[0], t.at.z - best[1]) } }); L.turned = true; p.walker.tilt(Math.atan2(t.at.y - L.floor - L.eye, Math.hypot(t.at.x - best[0], t.at.z - best[1]))); }, [spot]);
    await page.waitForTimeout(450);
    const text = await page.textContent('.prompt'); if (!text.includes(want ?? spot)) console.log('     prompt was', text);
    return text.includes(want ?? spot);
  };
  const key = async (k, ms = 450) => { await page.keyboard.press(k); await page.waitForTimeout(ms); };
  const toDoor = (type) => page.evaluate((type) => { const p = window.pocket, w = p.stage.world, b = type === 'home' ? w.entities.get(w.player.player.homeId) : w.entities.ofKind('building').find((x) => x.building.type === type); w.execute({ do: 'live', action: { act: 'walk', x: b.building.doorX, z: b.building.doorZ, ry: b.ry + Math.PI } }); p.life.turned = true; }, type);
  const time = (h) => page.evaluate((h) => { const w = window.pocket.stage.world; w.runUntil(Math.floor(w.time / 86400) * 86400 + h * 3600 + (w.time % 86400 > h * 3600 ? 86400 : 0)); }, h);
  await toDoor('home'); await page.waitForTimeout(400); await key('e', 1200);
  check('your front door opens', (await me()).insideId === m0.homeId);
  check('your mug is on the table', await go('Take the mug')); await key('e');
  check('drawers open', await go('Kitchen drawer'.toLowerCase(), 'Open the kitchen drawer')); await key('e'); await key('e');
  check('the mug goes in the drawer', await page.evaluate(() => { const w = window.pocket.stage.world, l = w.itemsAt(w.player.player.homeId, 'drawers'); return l.length === 1 && l[0].item.type === 'mug'; }), await page.textContent('.toast'));
  if (shot) await page.screenshot({ path: `${shot}/drawer.png` });
  await go('Go outside'); await key('e', 1200);
  await time(10); await toDoor('grocery'); await page.waitForTimeout(400); await key('e', 1200);
  await go('Buy: bread'); await key('e');
  check('shopping costs money and fills the bag', (await me()).money === m - 240, String((await me()).money));
  await go('Go outside'); await key('e', 1200); await toDoor('cafe'); await page.waitForTimeout(400); await key('e', 1200);
  await go('Start a shift'); await key('e', 2600);
  const paid = (await me()).money;
  for (let i = 0; i < 5; i++) {
    const o = await page.waitForFunction(() => window.pocket.life.job?.order && { drink: window.pocket.life.job.order.drink, pastry: window.pocket.life.job.order.pastry }).then((q) => q.jsonValue());
    await go('Take a cup'); await key('e', 150); await go(`Pour ${o.drink}`); await key('e', 150);
    if (o.pastry) { await go('Take a pastry'); await key('e', 150); }
    if (shot && i === 1) { await go('Serve the order'); await page.screenshot({ path: `${shot}/cafe.png` }); }
    await go('Serve the order'); await key('e', 150);
  }
  await page.waitForTimeout(400);
  const after = await me();
  check('a shift of five right orders pays wages and tips', after.shifts === 1 && after.perfect === 5 && after.money >= paid + 2750, `${paid} -> ${after.money}, ${after.perfect} right`);
  check('people inside can be talked to', await go('Talk to')); await key('e');
  check('they answer', (await page.textContent('.talk header p')).length > 8);
  if (shot) await page.screenshot({ path: `${shot}/talk.png` });
  await key('2'); await key('Escape');
  await page.click('.side .chunky:last-child'); await page.waitForFunction("window.pocket.walker.mode === 'off'", null, { timeout: 20000 });
  check('leaving returns to the same miniature', await page.evaluate(() => window.pocket.stage.place.scale < 0.05 && window.pocket.desktop.enabled));
  await page.evaluate(() => window.pocket.save());
  await page.reload(); await ready(page);
  const back = await me();
  check('your life survives closing the game', back.money === after.money && await page.evaluate(() => { const w = window.pocket.stage.world; return w.itemsAt(w.player.player.homeId, 'drawers').length === 1 && w.citizens().some((c) => c.citizen.memories.some((m) => m.with.includes(w.player.id))); }));
  check('no errors while living', !errors.length, errors.join('; '));
}
/** Goals, a favour, treasure, fishing, the race and the catalogue, played with real clicks and keys. */
async function fun() {
  const ctx = await b.newContext({ viewport: { width: 800, height: 520 } }), page = await ctx.newPage(), errors = watch(page); page.setDefaultTimeout(8000);
  await page.goto(`${url}?quality=low`); await ready(page);
  const q = () => page.evaluate(() => structuredClone(window.pocket.stage.world.quests)), until = (f, a, t = 15000) => page.waitForFunction(f, a, { timeout: t }).then(() => true, () => false);
  await page.click('.goal:has-text("Plant 15 trees")');
  check('clicking a goal opens the right tool', await page.evaluate(() => window.pocket.tools.tool === 'plant'));
  const [px, py] = await page.evaluate(() => { const p = window.pocket, w = p.stage.world, cam = p.stage.scene.children.find((c) => c.isCamera), v = p.stage.toRoom(-34, w.terrain.heightAt(-34, 14), 14).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
  await page.mouse.move(px, py); await page.mouse.down(); const grown = await until(() => window.pocket.stage.world.quests.done.includes('trees')); await page.mouse.up();
  check('planting finishes the goal, with a star and a cheer', grown && (await q()).stars === 1 && (await until(() => document.querySelector('.win')?.textContent.includes('Plant 15 trees'))));
  if (shot) await page.screenshot({ path: `${shot}/goal.png` });
  // Two requests of a known kind, from known people.
  const names = await page.evaluate(() => { const w = window.pocket.stage.world, [a, c, d] = w.citizens(), f = { taken: false, since: w.time, until: w.time + 5e5, cents: 900 }; w.quests.favours = [{ ...f, id: 'favour-a', from: a.id, kind: 'trees', need: 4 }, { ...f, id: 'favour-b', from: c.id, kind: 'parcel', to: d.id }]; return [c.name, d.name]; });
  await page.click('[data-group=look]'); await page.click('.ask'); await page.click('dialog button:has-text("Say yes")'); await page.click('dialog [aria-label=Close]');
  await page.evaluate(() => { const w = window.pocket.stage.world, h = w.entities.get(w.entities.get(w.quests.favours[0].from).citizen.homeId).building; for (let r = 4; r < 15; r++) for (let a = 0; a < 6; a++) w.execute({ do: 'plant', species: 'bush', x: h.doorX + Math.sin(a) * r, z: h.doorZ + Math.cos(a) * r }); });
  check('a wish for trees can be granted from above', (await q()).counts.favour === 1);
  await page.click('.live'); await page.fill('[aria-label="Your name"]', 'Robin Vale'); await page.click('.go'); await until(() => window.pocket.walker.mode === 'walk');
  const face = (id) => page.evaluate((id) => { const p = window.pocket, w = p.stage.world, L = p.life, c = w.entities.get(id); w.execute({ do: 'speed', speed: 0 }); c.citizen.insideId = null; c.citizen.path = []; c.x = 7; c.z = 17; w.entities.index(c); L.act({ act: 'walk', x: 6.6, z: 15, ry: 0.15 }); L.turned = true; p.walker.tilt(-0.05); }, id);
  const who = await page.evaluate(() => { const f = window.pocket.stage.world.quests.favours.find((x) => x.id === 'favour-b'); return [f.from, f.to]; });
  const say = async (t) => { await page.click(`.talk button:has-text("${t}")`); await page.waitForTimeout(150); };
  await face(who[0]); await page.waitForTimeout(2500); await page.keyboard.press('e'); await page.waitForTimeout(300);
  await say('Is there anything you need?'); if (shot) await page.screenshot({ path: `${shot}/ask.png` }); await say('Leave it to me'); await say('Goodbye');
  check('saying yes puts the parcel in your bag', await page.evaluate(() => window.pocket.stage.world.entities.ofKind('item').some((i) => i.item.type === 'parcel')), names[0]);
  check('the goal line now leads to the right person', await until((n) => document.querySelector('.track b').textContent.includes(n), names[1].split(' ')[0]));
  await page.evaluate((id) => { const c = window.pocket.stage.world.entities.get(id); c.x = -30; c.z = 30; window.pocket.stage.world.entities.index(c); }, who[0]);
  await face(who[1]); await page.waitForTimeout(2500); await page.keyboard.press('e'); await page.waitForTimeout(300); await say('Hand over'); await say('Goodbye');
  check('handing it over finishes the favour', (await q()).counts.favour === 2);
  await page.evaluate(() => { const p = window.pocket, w = p.stage.world, s = w.entities.ofKind('find')[0]; w.execute({ do: 'speed', speed: 1 }); p.life.act({ act: 'walk', x: s.x, z: s.z, ry: 0 }); });
  check('walking over a golden shell collects it', await until(() => window.pocket.stage.world.quests.counts.shell === 1));
  // Fish the way a person would: wait for the dip, then tap whenever the patch drops below the fish.
  await page.evaluate(() => { const p = window.pocket; p.life.act({ act: 'walk', x: 20, z: 72.5, ry: 0 }); p.life.turned = true; });
  await page.waitForTimeout(400); await page.keyboard.press('e');
  check('you can cast from the pier', await until(() => window.pocket.life.line, null, 3000));
  await page.evaluate(() => { const L = window.pocket.life, tap = () => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key: 'e' })); }; let last = 0; window.tapper = setInterval(() => { const l = L.line; if (!l) return; if (l.stage === 'bite' || (l.stage === 'reel' && l.mark + l.speed * 0.2 < l.fish && performance.now() - last > 170)) { last = performance.now(); tap(); } }, 30); });
  let caught = false; for (let i = 0; i < 4 && !caught; i++) { caught = await until(() => !window.pocket.life.line, null, 30000) && ((await q()).counts.fish ?? 0) > 0; if (!caught) { await page.waitForTimeout(300); await page.keyboard.press('e'); await page.waitForTimeout(200); } }
  await page.evaluate(() => clearInterval(window.tapper));
  check('steady tapping lands a fish', caught);
  const s0 = (await q()).stars;
  await page.evaluate(() => { const p = window.pocket, L = p.life; L.startRace(); L.race.t = 0; });
  // Run it with the keyboard: hold W and Shift, and keep looking at the next ring.
  await page.evaluate(() => { const p = window.pocket, L = p.life; window.steer = setInterval(() => { const r = L.race; if (!r) return; const [x, z] = r.rings[r.next]; L.me.ry = Math.atan2(x - L.me.x, z - L.me.z); L.turned = true; }, 60); });
  await page.keyboard.down('Shift'); await page.keyboard.down('W');
  const ran = await until(() => window.pocket.stage.world.quests.dash !== null, null, 110000);
  await page.keyboard.up('W'); await page.keyboard.up('Shift'); const best = await q();
  check('the race can be run on foot and wins a medal', ran && best.medals.length === 1 && best.stars > s0, JSON.stringify([best.dash, best.medals])); console.log(`     dash ${best.dash} s, ${best.medals}`);
  await page.evaluate(() => { clearInterval(window.steer); const w = window.pocket.stage.world; w.quests.owed = 0; const p = w.player; w.ledger.push({ t: w.time, from: 'outside', to: p.id, cents: 9000, what: 'test' }); p.player.money += 9000; });
  await page.keyboard.press('b'); await say('Order by post'); if (shot) await page.screenshot({ path: `${shot}/post.png` }); await say('Fireplace'); await say('Close');
  check('furniture ordered by post is in your home', await page.evaluate(() => { const w = window.pocket.stage.world; return w.entities.get(w.player.player.homeId).building.extras?.includes('fireplace'); }));
  await page.keyboard.press('g'); check('G opens the journal', await until(() => document.querySelector('dialog[open] .standing'), null, 3000)); await page.click('dialog [aria-label=Close]');
  await page.evaluate(() => window.pocket.save()); const was = await q(); await page.reload(); await ready(page);
  const now = await q();
  check('stars, medals and fish survive closing the game', now.stars === was.stars && now.medals.length === 1 && Object.keys(now.fish).length > 0 && now.done.length === was.done.length);
  check('no errors while playing', !errors.length, errors.join('; '));
}
/** The garden, a party, the courier round and owning a business, with real clicks and keys. */
async function town() {
  const ctx = await b.newContext({ viewport: { width: 800, height: 520 } }), page = await ctx.newPage(), errors = watch(page); page.setDefaultTimeout(8000);
  await page.goto(`${url}?quality=low`); await ready(page);
  const until = (f, a, t = 15000) => page.waitForFunction(f, a, { timeout: t }).then(() => true, () => false), say = async (t) => { await page.click(`.talk button:has-text("${t}")`); await page.waitForTimeout(150); };
  await page.click('.live'); await page.fill('[aria-label="Your name"]', 'Robin Vale'); await page.click('.go'); await until(() => window.pocket.walker.mode === 'walk');
  // Stand on open grass near home, then dig from the bag.
  await page.evaluate(() => { const p = window.pocket, w = p.stage.world, L = p.life, me = w.player, h = w.entities.get(me.player.homeId).building; w.execute({ do: 'speed', speed: 0 }); L.passing = () => {}; for (const c of w.citizens()) { c.x = -40; c.z = -20; w.entities.index(c); }
    for (let r = 5; r < 30; r++) for (let a = 0; a < 6.2; a += 0.4) { const x = h.doorX + Math.sin(a) * r, z = h.doorZ + Math.cos(a) * r, ry = a; if (w.nav.walkable(x, z) && [[2, 0]].every(([d]) => { const X = x + Math.sin(ry) * d, Z = z + Math.cos(ry) * d; return [-1.6, 0, 1.6].every((i) => [-1.6, 0, 1.6].every((j) => !w.nav.fixed[w.nav.cell(X + i, Z + j)])) && w.terrain.slopeAt(X, Z) < 0.3 && w.entities.near(X, Z, 3).filter((e) => e.kind !== 'player').length === 0 && w.terrain.heightAt(X, Z) > 1; })) { me.x = x; me.z = z; me.ry = ry; w.entities.index(me); L.turned = true; return; } } });
  await page.waitForTimeout(300); await page.keyboard.press('b'); await say('Dig a garden bed');
  const beds = () => page.evaluate(() => window.pocket.stage.world.entities.ofKind('bed').map((e) => ({ ...e.bed })));
  check('you can dig a garden bed near home', (await beds()).length === 1);
  const look = () => page.evaluate(() => { const p = window.pocket, w = p.stage.world, me = w.player, e = w.entities.ofKind('bed')[0]; me.ry = Math.atan2(e.x - me.x, e.z - me.z); p.walker.tilt(-0.6); p.life.turned = true; });
  await look(); await page.waitForTimeout(300); await page.keyboard.press('e'); await say('Radishes');
  await page.waitForTimeout(300); await page.keyboard.press('e');
  check('you can plant and water it', await until(() => { const w = window.pocket.stage.world, b = w.entities.ofKind('bed')[0].bed; return b.crop === 'radishes' && b.wet > w.time; }, null, 3000));
  await page.evaluate(() => { const w = window.pocket.stage.world; w.runUntil(w.time + 16 * 3600); }); await look(); await page.waitForTimeout(400);
  await page.keyboard.press('e');
  check('it ripens overnight and can be picked', await until(() => window.pocket.stage.world.quests.counts.harvest === 1, null, 3000));
  // The party: tap every beat as its ring closes.
  await page.evaluate(() => { const p = window.pocket, w = p.stage.world, L = p.life; w.runUntil(Math.floor(w.time / 86400) * 86400 + 86400 + 19 * 3600); if (!w.fete.on) w.execute({ do: 'party' }); w.runUntil(w.time + 1800); L.act({ act: 'walk', x: 4.6, z: 11, ry: 4 }); L.turned = true; });
  check('a party brings people to the green', await page.evaluate(() => window.pocket.stage.world.citizens().filter((c) => c.citizen.activity.type === 'party').length >= 4));
  await page.waitForTimeout(400); await page.evaluate(() => { const p = window.pocket, L = p.life; for (const c of p.stage.world.citizens()) if (Math.hypot(c.x - 4.6, c.z - 11) < 4) { c.x = -40; c.z = -20; p.stage.world.entities.index(c); } L.act({ act: 'walk', x: 4.6, z: 11, ry: Math.atan2(0.5 - 4.6, 6 - 11) }); L.turned = true; });
  await page.waitForTimeout(500); if (shot) await page.screenshot({ path: `${shot}/party.png` });
  const asked = await page.textContent('.prompt'); await page.keyboard.press('e');
  check('you can join the dance', await until(() => window.pocket.life.dance, null, 3000), asked);
  await page.evaluate(() => { const L = window.pocket.life, due = new Set(); window.tapper = setInterval(() => { const d = L.dance; if (!d) return; for (const x of d.beats) if (!x.hit && !due.has(x) && performance.now() / 1000 >= x.at - 0.03) { due.add(x); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' })); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e' })); } }, 10); });
  const danced = await until(() => window.pocket.stage.world.quests.counts.dance === 1, null, 40000); await page.evaluate(() => clearInterval(window.tapper));
  check('tapping on the beat wins the dance', danced && await page.evaluate(() => window.pocket.stage.world.quests.counts.dance90 === 1));
  // The courier round, run with the keyboard along real footpaths.
  await page.evaluate(() => { const p = window.pocket, w = p.stage.world, L = p.life; w.fete.on = null; w.runUntil(Math.floor(w.time / 86400) * 86400 + 86400 + 10 * 3600); L.act({ act: 'walk', x: 20, z: 45, ry: 0 }); L.startRound(); let path = [], goal = null; window.steer = setInterval(() => { const r = L.round, me = L.me; if (!r) return; const s = r.stops[r.next]; if (goal !== s) { goal = s; path = [...(w.nav.path(me.x, me.z, s.x, s.z) ?? [])]; } while (path.length > 2 && Math.hypot(path[0] - me.x, path[1] - me.z) < 1.2) path.splice(0, 2); const x = path[0] ?? s.x, z = path[1] ?? s.z; me.ry = Math.atan2(x - me.x, z - me.z); L.turned = true; }, 60); });
  const limit = await page.evaluate(() => window.pocket.life.round?.limit);
  await page.keyboard.down('Shift'); await page.keyboard.down('W');
  const done = await until(() => window.pocket.stage.world.quests.counts.round === 1, null, 100000);
  await page.keyboard.up('W'); await page.keyboard.up('Shift'); await page.evaluate(() => clearInterval(window.steer));
  check('a courier round can be run on foot, inside the time', done && await page.evaluate(() => window.pocket.stage.world.quests.counts.roundFast === 1), await page.evaluate((l) => JSON.stringify([l, window.pocket.life.round]), limit)); console.log(`     courier limit ${limit} s`);
  // Buy the café from the miniature.
  await page.evaluate(() => { const w = window.pocket.stage.world, p = w.player; w.ledger.push({ id: 1e6, t: w.time, from: 'outside', to: p.id, cents: 90000, what: 'test' }); p.player.money += 90000; });
  await page.click('.side .chunky:last-child'); await until(() => window.pocket.walker.mode === 'off', null, 20000);
  await page.evaluate(() => { const p = window.pocket; p.stage.world.execute({ do: 'speed', speed: 1 }); p.stage.selected = p.stage.world.entities.ofKind('building').find((x) => x.building.type === 'cafe').id; });
  await page.click('.card button:has-text("Buy it")'); await page.click('.card button:has-text("Improve it")');
  const cafe = () => page.evaluate(() => { const w = window.pocket.stage.world, c = w.entities.ofKind('building').find((x) => x.building.type === 'cafe'); return { ...c.building.yours, mine: c.ownerId === w.player.id }; }), own = await cafe();
  check('you can buy and improve the café', own.mine && own.level === 2, JSON.stringify(own));
  await page.evaluate(() => { const w = window.pocket.stage.world; w.runUntil((Math.floor(w.time / 86400) + 1) * 86400 + 6.5 * 3600); });
  check('its takings arrive in the morning', (await cafe()).last > 0 && await page.evaluate(() => window.pocket.stage.world.quests.counts.takings > 0));
  if (shot) await page.screenshot({ path: `${shot}/owner.png` });
  await page.evaluate(() => window.pocket.save()); await page.reload(); await ready(page);
  check('garden and business survive closing the game', (await cafe()).level === 2 && (await beds()).length === 1);
  check('no errors in town', !errors.length, errors.join('; '));
}
async function touch() {
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true }), page = await ctx.newPage(), errors = watch(page); page.setDefaultTimeout(8000);
  await page.goto(`${url}?quality=low`); await ready(page);
  const cdp = await ctx.newCDPSession(page), send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const place = () => page.evaluate(() => ({ ...window.pocket.stage.place })), a = await place();
  await send('touchStart', [[150, 400], [240, 400]]);
  for (let i = 1; i <= 6; i++) await send('touchMove', [[150 - i * 8, 400 - i * 6], [240 + i * 8, 400 + i * 6]]);
  await send('touchEnd', []); await page.waitForTimeout(200);
  const c = await place();
  check('two fingers resize the island on a phone', c.scale > a.scale * 1.4, `${a.scale} -> ${c.scale}`);
  check('two fingers turn the island on a phone', Math.abs(c.yaw - a.yaw) > 0.2, `${a.yaw} -> ${c.yaw}`);
  check('nothing overflows a phone screen', await page.evaluate(() => [...document.querySelectorAll('.plate, .corner, .options, .speeds button, .goals')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })));
  check('no errors on a phone', !errors.length, errors.join('; '));
}
await Promise.all((process.argv[3] ? [{ shape, saves, touch, living, fun, town }[process.argv[3]]] : [shape, saves, touch, living, fun, town]).map((f) => f().catch((e) => check(`${f.name} ran to the end`, false, e.message.split('\n').slice(0, 6).join(' '))))).catch((e) => check("ran to the end", false, e.message.split("\n")[0]));
await b.close(); close();
process.exit(failed ? 1 : 0);
