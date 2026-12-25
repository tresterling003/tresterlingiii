// Plays the built game inside an emulated Quest 3 (IWER). This is emulation, not a headset test.
import { existsSync, readFileSync } from 'node:fs';
import { chromium, serve } from './serve.mjs';
const { url, close } = await serve(), shot = process.argv[2], lib = ['node_modules/iwer/build/iwer.min.js', 'node_modules/iwer/build/iwer.js'].find(existsSync);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : info); if (!ok) failed++; };

async function run(kind) {
  const page = await b.newPage({ viewport: { width: 900, height: 600 } }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript({ content: readFileSync(lib, 'utf8') });
  await page.addInitScript(() => { const I = window.IWER; window.xr = new I.XRDevice(I.metaQuest3); window.xr.installRuntime({ forceInstall: true }); window.xr.stereoEnabled = false; window.xr.position.set(0, 1.6, 0); });
  page.setDefaultTimeout(8000);
  await page.goto(`${url}?seed=vr&quality=low`); await page.waitForFunction('window.pocket', null, { timeout: 25000 });
  await page.click(kind === 'vr' ? 'text=Enter VR' : 'text=Place in my room');
  await page.waitForFunction('window.pocket.headset.mode !== "none"', null, { timeout: 10000 });
  await page.waitForTimeout(900);
  const place = () => page.evaluate(() => ({ ...window.pocket.stage.place }));
  const put = (hand, x, y, z) => page.evaluate(([h, x, y, z]) => { const c = window.xr.controllers[h]; c.position.set(x, y, z); }, [hand, x, y, z]);
  const btn = (hand, id, v) => page.evaluate(([h, id, v]) => window.xr.controllers[h].updateButtonValue(id, v), [hand, id, v]);
  const wait = (ms = 350) => page.waitForTimeout(ms);
  const p0 = await place();
  check(`${kind}: the island is at table height within reach`, p0.y > 0.5 && p0.y < 1.2 && Math.hypot(p0.x, p0.z) < 1.1, JSON.stringify(p0));
  check(`${kind}: the tool board is in the left hand`, await page.evaluate(() => { const o = window.pocket.headset.palette.board; return o.visible && !!o.parent && o.parent !== window.pocket.headset.rig; }));
  check(`${kind}: sky ${kind === 'vr' ? 'shown' : 'hidden for passthrough'}`, (await page.evaluate(() => window.pocket.stage.sky.dome.visible)) === (kind === 'vr'));

  await put('left', -0.2, 1.1, -0.3); await put('right', 0.2, 1.1, -0.3); await wait();
  await btn('left', 'squeeze', 1); await btn('right', 'squeeze', 1); await wait();
  await put('left', -0.35, 1.1, -0.3); await put('right', 0.35, 1.1, -0.3); await wait();
  const p1 = await place();
  check(`${kind}: pulling two grips apart enlarges the island`, p1.scale > p0.scale * 1.4, `${p0.scale} -> ${p1.scale}`);
  await put('left', -0.3, 1.1, -0.5); await put('right', 0.3, 1.1, -0.1); await wait();
  check(`${kind}: twisting two grips turns it`, Math.abs((await place()).yaw - p1.yaw) > 0.3);
  await btn('left', 'squeeze', 0); await wait(); const p2 = await place();
  await put('right', 0.3, 1.25, -0.1); await wait(); await btn('right', 'squeeze', 0); await wait();
  check(`${kind}: one grip carries it`, Math.abs((await place()).y - p2.y - 0.15) < 0.03, String((await place()).y - p2.y));

  // Put the island back, point straight down at open ground, and pull a hill up by hand.
  await page.evaluate(() => { const p = window.pocket; p.headset.palette.onRecentre(); p.tools.set({ tool: 'pull', radius: 9 }); }); await put('left', -0.4, 1.0, -0.2); await wait();
  const spot = await page.evaluate(() => { const p = window.pocket, w = p.stage.world, x = -40, z = 8, v = p.stage.toRoom(x, w.terrain.heightAt(x, z), z); return [v.x, v.y, v.z, w.terrain.heightAt(x, z)]; });
  await page.evaluate(() => window.xr.controllers.right.quaternion.set(-0.7071, 0, 0, 0.7071));
  await put('right', spot[0], spot[1] + 0.25, spot[2]); await wait();
  await page.evaluate(() => { const p = window.pocket, o = p.headset.hands.find((h) => h.source?.handedness === 'right').ray, V = o.position.constructor, at = new V().setFromMatrixPosition(o.matrixWorld), d = new V(0, 0, -1).transformDirection(o.matrixWorld); window.aim = p.stage.ground(at, d); });
  const aim = await page.evaluate(() => window.aim);
  const height = () => page.evaluate((a) => window.pocket.stage.world.terrain.heightAt(a.x, a.z), aim), h0 = aim ? await height() : NaN;
  await btn('right', 'trigger', 1); await wait(); await put('right', spot[0], spot[1] + 0.31, spot[2]); await wait(500); await btn('right', 'trigger', 0); await wait();
  check(`${kind}: lifting a hand pulls up a hill`, !!aim && (await height()) > h0 + 4, `${JSON.stringify(aim)} ${h0} -> ${aim && (await height())}`);

  // Press a button on the board by pointing at it.
  const pressed = await page.evaluate(() => { const { headset: H, tools } = window.pocket, P = H.palette, b = P.buttons.find((x) => x.id === 'Nature'), f = P.face, V = f.position.constructor, W = 768, HH = 640; f.updateWorldMatrix(true, false);
    const at = new V(((b.x + b.w / 2) / W - 0.5) * 0.27, (0.5 - (b.y + b.h / 2) / HH) * 0.225, 0).applyMatrix4(f.matrixWorld), n = new V(0, 0, 1).transformDirection(f.matrixWorld);
    const ray = H.aim(H.hands[0]); ray.origin.copy(at).addScaledVector(n, 0.2); ray.direction.copy(n).negate(); const d = P.hover(ray), ok = P.press(); return [d, ok, tools.tool]; });
  check(`${kind}: the board switches tools`, pressed[1] && pressed[2] === 'plant', JSON.stringify(pressed));
  await page.evaluate(() => window.pocket.headset.palette.onLive()); await page.waitForFunction('window.pocket.life.active', null, { timeout: 8000 }); await wait(900);
  const stand = () => page.evaluate(() => { const p = window.pocket, e = p.stage.world.player, w = p.stage.world, eye = p.stage.toWorld(window.xr.position.x, window.xr.position.y, window.xr.position.z); return { x: e.x, z: e.z, scale: p.stage.place.scale, off: Math.hypot(eye.x - e.x, eye.z - e.z), up: eye.y - w.standingHeight(e.x, e.z), yaw: p.stage.place.yaw }; });
  const l0 = await stand();
  check(`${kind}: stepping inside stands you on the island at full size`, l0.scale === 1 && l0.off < 0.1 && Math.abs(l0.up - 1.6) < 0.15, JSON.stringify(l0));
  await page.evaluate(() => window.xr.controllers.left.updateAxes('thumbstick', 0, 1)); await page.waitForFunction(([x, z]) => { const e = window.pocket.stage.world.player; return Math.hypot(e.x - x, e.z - z) > 0.6; }, [l0.x, l0.z], { timeout: 8000 }).catch(() => {}); await page.evaluate(() => window.xr.controllers.left.updateAxes('thumbstick', 0, 0));
  await wait(); const l1 = await stand();
  check(`${kind}: the left stick walks`, Math.hypot(l1.x - l0.x, l1.z - l0.z) > 0.5 && l1.off < 0.1, JSON.stringify([l0, l1]));
  await page.evaluate(() => window.xr.controllers.right.updateAxes('thumbstick', 1, 0)); await wait(); await page.evaluate(() => window.xr.controllers.right.updateAxes('thumbstick', 0, 0)); await wait();
  check(`${kind}: the right stick snap turns`, Math.abs(Math.abs((await stand()).yaw - l1.yaw) - Math.PI / 6) < 0.02, String((await stand()).yaw - l1.yaw));
  await page.evaluate(() => { const p = window.pocket, w = p.stage.world, b = w.entities.get(w.player.player.homeId); w.execute({ do: 'live', action: { act: 'enter', id: b.id } }); w.player.ry = b.ry + Math.PI; p.life.turned = true; }); await wait(600);
  check(`${kind}: the board shows life indoors`, await page.evaluate(() => window.pocket.headset.palette.buttons.some((b) => b.id === 'Bag')));
  await page.evaluate(() => { const P = window.pocket.headset.palette; P.buttons.find((b) => b.id === 'Goals').run(); P.refresh(); }); await wait();
  check(`${kind}: the board lists goals to follow`, await page.evaluate(() => { const p = window.pocket, o = p.life.panel?.choices ?? []; const ok = o.length > 3 && p.headset.palette.buttons.some((b) => b.id === o[0].label); o[0]?.run(); return ok && !!p.life.chosen; }));
  if (shot) await page.screenshot({ path: `${shot}/${kind}-home.png` });
  await page.evaluate(() => window.pocket.headset.palette.onLive()); await page.waitForFunction('!window.pocket.life.active', null, { timeout: 8000 }); await wait(500);
  check(`${kind}: stepping out gives the miniature back`, (await place()).scale < 0.1);
  if (shot) { await page.evaluate(() => { const x = window.xr; x.position.set(0, 1.62, 0.1); x.quaternion.set(-0.22, 0, 0, 0.975); x.controllers.left.position.set(-0.2, 1.22, -0.33); x.controllers.left.quaternion.set(0.1, 0.1, 0, 0.99); x.controllers.right.quaternion.set(-0.35, 0, 0, 0.94); x.controllers.right.position.set(0.22, 1.25, -0.4); }); await wait(900); await page.screenshot({ path: `${shot}/${kind}.png` }); }
  await page.evaluate(() => window.pocket.renderer.xr.getSession().end()); await wait(600);
  check(`${kind}: leaving returns to the desktop view`, await page.evaluate(() => window.pocket.headset.mode === 'none' && window.pocket.desktop.enabled));
  check(`${kind}: the hill is still there`, !!aim && (await height()) > h0 + 4);
  check(`${kind}: no errors`, !errors.length, [...new Set(errors)].slice(0, 3).join('; '));
  await page.close();
}
await Promise.all([run('vr'), run('mr')]).catch((e) => check("ran to the end", false, e.message.split("\n")[0]));
await b.close(); close();
process.exit(failed ? 1 : 0);
