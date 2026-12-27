// The whole game: starting, stopping, losing, sharing hints, running through all six rooms, and the ending. Rooms are finished by the program here;
// tools/rooms.mjs <room> <way> --night plays each one for real inside the game.
// node tools/night.mjs rules | end 1|2|3 [--shots dir] | vr    end 1: everybody let out, 2: nobody, 3: some, after two earlier nights
import { check, drive, finish, open } from './lib.mjs';
import { openXR } from './xrlib.mjs';
const args = process.argv.slice(2), part = args[0], only = args.find(a => /^[123]$/.test(a)), sa = args.indexOf('--shots'), shots = sa >= 0 ? args[sa + 1] : null, vr = part === 'vr';
const ORDER = ['room614', 'western', 'tech', 'funhouse', 'train', 'ward'], KIND = ['answered', 'honest', 'free', 'slide', 'ghost', 'dawn'], ALONE = ['walked', 'outlaw', 'dark', 'shop', 'brake', 'lift'];
const g = vr ? await openXR(5411, '', { size: [1000, 700] }) : await open(part === 'end' ? 5414 + Number(only ?? 1) : 5413, { size: shots ? [1280, 760] : [480, 320] }), { page } = g, E = (f, a) => page.evaluate(f, a);
const menu = () => E(() => (document.querySelector('#menu').hidden ? '' : document.querySelector('#menu').innerText)), night = () => E(() => JSON.parse(localStorage.getItem('blackbox.night') ?? 'null')), snap = async n => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const into = async id => { await page.waitForFunction(r => __game.id === r && __game.phase === 'play' && !__app.busy, id, { timeout: 60000 }); if (!vr) { await E(() => __game.r.setAnimationLoop(null)); if (await E(() => !window.reG)) await drive(page); else await E(() => reG()); await E(() => { const v = document.getElementById('view'); Object.defineProperty(document, 'pointerLockElement', { get: () => v, configurable: true }); __game.pause(false); }); } else await E(() => hook()); };
const step = s => E(s => { for (let i = 0; i < s * 60; i++) __game.update(1 / 60); }, s);
/** Out of this room, without solving it. */
const out = async route => { await E(r => { __game.elapsed = 61; __game.finish(r, 0.1); }, route); await step(3); };
const click = t => page.click('text=' + t);
if (part === 'rules') {
  check(/Play the game: six rooms, one night/.test(await menu()), 'the first line on the title card is the whole game'); await click('Play the game');
  await page.waitForSelector('#load .story'); check(/3 hints for the whole night/.test(await E(() => document.querySelector('#load').innerText)), 'the story explains itself'); await into('room614'); check(await menu() === '', 'no card before the first room');
  await page.keyboard.press('KeyH'); await step(0.3); check(await E(() => __game.hints.left) === 2, 'a hint is spent'); await step(1); check(/Room 1\/6/.test(await E(() => document.querySelector('#stat').innerText)), 'the corner says which room this is');
  await E(() => __game.pause(true)); check(/Room 1 of 6/.test(await menu()), 'so does the pause menu'); await click('Stop here'); await page.waitForFunction(() => __game.id === 'arcade' && !__app.busy); check(/Continue the game/.test(await menu()) && /Room 1 of 6/.test(await menu()), 'the arcade offers to go on');
  await g.go(''); await click('Continue the game'); await into('room614'); check(await E(() => __game.hints.left) === 2, 'the spent hint is still spent after closing the page'); await out('walked'); await into('western'); check(await E(() => __game.hints.left) === 2, 'and in the next room');
  await page.keyboard.press('KeyH'); await step(0.3); const paid = await E(() => [...__game.hints.paid]); await E(() => { __game.elapsed = 50; __game.lose('NOON', '', [], 'Try again'); }); const n = await night(); check(n.at === 1 && n.hints === 2 && Math.abs(n.seconds - 111 - 3.1) < 4, `losing a room costs its time and hints, not the night (${JSON.stringify([n.at, n.hints, n.seconds])})`);
  await click('Try again'); await into('western'); check(await E(() => __game.hints.left) === 1, 'one hint left'); await page.keyboard.press('KeyH'); await step(0.3); check(await E(p => __game.hints.left === 1 && __game.hints.paid.has(p), paid[0]), 'the step already paid for stays free');
  await E(() => __game.pause(true)); await click('Stop here'); await page.waitForFunction(() => __game.id === 'arcade' && !__app.busy); await click('Arcade: play').catch(() => click('Look around')); await page.waitForFunction(() => __game.phase === 'play');
  await E(() => void __app.go('western')); await page.waitForFunction(() => __game.id === 'western' && !__app.busy); check(/Begin/.test(await menu()) && await E(() => !__game.night), 'the same room on its own is a separate run'); await click('Begin'); await page.waitForFunction(() => __game.phase === 'play'); check(await E(() => __game.hints.left) === 3, 'with its own hints'); await E(() => __game.autosave()); check((await night()).at === 1, 'and the night is untouched');
  await g.go(''); await click('Start the game over'); check(/gives that up/.test(await menu()), 'starting over asks first'); await click('Yes, start over'); await into('room614'); check((await night()).hints === 0 && await E(() => __game.hints.left) === 3, 'a fresh night');
  await E(() => { localStorage.setItem('blackbox.night', '{"version":1,"at":4,"parts":[]}'); }); await g.go(''); check(/Play the game/.test(await menu()), 'a damaged save is ignored');
}
if (part === 'end') {
  const run = async (ways, title, words) => {
    for (const [i, r] of ORDER.entries()) { await into(r); await out(ways[i]); await page.waitForSelector('#load:not([hidden]) .story', { timeout: 20000 }); if (i === 1) { await page.waitForTimeout(700); await snap(title.slice(0, 3) + '-bridge'); } }
    await into('arcade'); check(await E(() => __game.lidGoal === 0), 'the box is shut again'); await step(9); const f = await E(() => face('box')); check(f.ok, 'can reach the box'); await E(() => { document.getElementById('view').dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); }); await step(0.1); await E(() => { dispatchEvent(new MouseEvent('mouseup', { button: 0 })); }); await step(3); check(await menu() === '', 'the box opens before anything is said about it'); await step(20);
    const m = await menu(); check(m.includes(title) && words.test(m) && /took 6:\d\d/.test(m), `ending: ${title}`); if (!m.includes(title)) console.log(m); if (shots) await E(() => { step(1, true); }); await snap('end-' + title.replace(/\W/g, '')); check(await night() === null, 'the night is over');
  };
  if (only === '2' || only === '3') { await E(k => { localStorage.setItem('blackbox.profile', JSON.stringify({ records: [], eggs: {}, boxOpened: true, nights: Array.from({ length: k }, () => ({ when: '', seconds: 9000, hints: 0, difficulty: 'medium', kind: 6, eggs: 0 })) })); }, Number(only) - 1); await g.go(''); }
  await snap('title'); await click('Play the game'); if (only === '2') { await page.waitForTimeout(500); check(await E(() => __app.night?.seed === 'night-1'), 'a second night shuffles Room 614'); }
  await (only === '2' ? run(ALONE, 'OUT, ALONE', /got out alone/) : only === '3' ? run([...KIND.slice(0, 3), ...ALONE.slice(3)], 'MORNING', /MIRA came out with you/) : run(KIND, 'EVERYBODY OUT', /all standing there/));
  if (only !== '1') check(/fastest night/.test(await menu()), 'a new best time is noticed'); await click('Play the whole game again'); await into('room614'); check((await night()).at === 0, 'and it can be played again'); const m = await E(() => __app.r.info.memory); console.log('     after a whole night and a bit:', JSON.stringify(m)); check(m.textures < 400, 'memory is given back');
}
if (vr) {
  await click('Enter VR'); await page.waitForFunction(() => __game.inXR); await E(() => fr(8)); check(await E(() => choose('Play the game')) === 'ok', 'started from the floating card');
  for (const [i, r] of ORDER.slice(0, 3).entries()) {
    await page.waitForFunction(() => __app.hud.capMesh.m.visible && __app.hud.over, null, { timeout: 20000 }); if (shots) { await E(() => { window.wantFrame = true; }); await page.waitForTimeout(1500); await snap('vr-bridge-' + i); await E(() => { window.wantFrame = false; }); }
    await into(r); check(await E(() => __game.inXR && !__game.paused && !__game.hud.menu), `${r}: straight in, still in the headset`); await E(() => fr(8)); check(await E(() => { const p = __game.xr.head; return Math.hypot(p.x - __game.startAt.x, p.z - __game.startAt.z) < 0.3; }), 'standing where the room begins'); if (i < 2) await out(KIND[i]);
  }
  await E(() => { __app.night = null; });
}
check(!g.errors.length, 'no errors' + (g.errors.length ? ': ' + g.errors.slice(0, 3).join(' | ') : '')); await g.close(); finish();
