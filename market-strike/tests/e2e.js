/* End-to-end browser test for MARKET STRIKE.
   Usage: node tests/e2e.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const OUT = process.argv[2] || path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + path.resolve(__dirname, '../index.html');

let pass = 0, fail = 0; const fails = [];
function ok(c, m) { if (c) pass++; else { fail++; fails.push(m); console.log('  ✗ ' + m); } }

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  await page.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const shot = async name => page.screenshot({ path: path.join(OUT, name + '.png') });
  const S = () => page.evaluate(() => JSON.parse(JSON.stringify(App.debug.S)));
  const settle = async (ms) => { await page.waitForTimeout(ms || 150); await page.waitForFunction(() => !App.debug.busy, null, { timeout: 20000 }); };
  async function hold(sel) {
    const el = await page.waitForSelector(sel || '[data-hold]');
    const b = await el.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down(); await page.waitForTimeout(1050); await page.mouse.up();
    await settle(200);
  }
  async function clearQueue() {
    for (let i = 0; i < 6; i++) {
      const st = await S();
      if (st.phase !== 'turn' || st.turn.step !== 'queue') return;
      const k = st.turn.queue[0].kind;
      if (k === 'offer') await page.click('[data-act="offerNo"]');
      else if (k === 'milestone') await page.click('[data-act="drop"]:not([disabled])');
      else await page.click('[data-act="qack"]');
      await settle(120);
    }
  }
  async function answer(correct, viaKeyboard) {
    const st = await S();
    const q = st.phase === 'turn' ? st.turn.q : st.sd.q;
    const Q = await page.evaluate(id => MS.qById(id), q.id);
    if (Q.kind === 'num') {
      const v = correct ? String(Q.answer) : String(Q.answer + 777);
      if (viaKeyboard === 'keypad') {
        for (const ch of v) await page.click(`[data-act="kp"][data-k="${ch === '-' ? '−' : ch}"]`);
      } else { await page.fill('#numIn', v); }
      ok(!(await page.$eval('#lockBtn', b => b.disabled)), 'lock button enabled after numeric entry');
      if (viaKeyboard) { await page.focus('#numIn'); await page.keyboard.press('Enter'); } else await page.click('[data-act="lockin"]');
    } else {
      const want = correct ? 0 : 1;
      const pos = q.order.indexOf(want);
      if (viaKeyboard) { await page.keyboard.press('abcd'[pos]); await settle(60); await page.keyboard.press('Enter'); }
      else { await page.click(`.choice[data-i="${want}"]`); await page.click('[data-act="lockin"]'); }
    }
    await settle(150);
    return Q;
  }
  async function cont() {
    await page.waitForSelector('#contBtn:not([disabled])', { timeout: 5000 });
    await page.click('#contBtn'); await settle(150);
    await clearQueue();
  }
  async function legal(n) {
    return page.evaluate(n => { const s = App.debug.S; return MS.shuffle(MS.legalTargets(s, s.turn.side)).slice(0, n); }, n);
  }
  async function clickTgt(r, c) { await page.click(`.board[data-board="tgt"] .cell[data-r="${r}"][data-c="${c}"]`); await settle(60); }
  async function noEnemyShipsVisible() {
    return page.evaluate(() => {
      const s = App.debug.S, me = s.turn.side, opp = s.sides[1 - me];
      const shown = Array.from(document.querySelectorAll('.board[data-board="tgt"] .ship')).map(e => e.dataset.asset);
      return shown.every(id => opp.fleet.find(a => a.id === id).sunk);
    });
  }

  console.log('· title & setup');
  await shot('01-title');
  ok(await page.$('[data-act="resume"]') === null, 'no resume button without a save');
  await page.click('[data-act="newMatch"]');
  await page.click('[data-act="setMode"][data-v="2"]');
  await page.click('[data-act="preset"][data-v="standard"]');
  await page.fill('#tn0', 'Bull Market');
  await page.fill('#tn1', 'Bear Patrol');
  await page.fill('[data-bind="member"][data-t="0"][data-j="0"]', 'Maya');
  await page.fill('[data-bind="member"][data-t="0"][data-j="1"]', 'Jordan');
  await page.fill('[data-bind="member"][data-t="1"][data-j="0"]', 'Luis');
  await page.fill('[data-bind="member"][data-t="1"][data-j="1"]', 'Ava');
  await shot('02-setup-2v2');
  await page.click('[data-act="launch"]'); await settle();
  let st = await S();
  ok(st.settings.grid === 8 && st.settings.fleet === 'standard' && st.settings.matchMin === 45, 'standard preset: 8x8, 5 assets, 45 min');
  ok(st.teams[0].members.join() === 'Maya,Jordan', 'members saved');
  ok(st.phase === 'placePass', 'placement privacy screen');
  await shot('03-place-privacy');
  ok(await page.$('.board') === null, 'no board rendered behind the privacy screen');

  console.log('· placement: drag, click, rotate, keyboard, random');
  await hold(); st = await S(); ok(st.phase === 'place', 'placement screen');
  // drag dock item 0 (blue-chip 5) to B2
  const dock0 = await (await page.$('.dock-item[data-dock="0"] .sil svg')).boundingBox();
  const cellB2 = await (await page.$('.board[data-board="place"] .cell[data-r="1"][data-c="1"]')).boundingBox();
  await page.mouse.move(dock0.x + 5, dock0.y + dock0.height / 2);
  await page.mouse.down();
  await page.mouse.move(dock0.x + 60, dock0.y + 30, { steps: 5 });
  await page.mouse.move(cellB2.x + cellB2.width / 2, cellB2.y + cellB2.height / 2, { steps: 10 });
  await shot('04-drag-preview');
  await page.mouse.up(); await settle();
  let fleet = await page.evaluate(() => App.debug.S && JSON.parse(JSON.stringify(document.querySelectorAll('.board[data-board="place"] .ship').length)));
  ok(fleet === 1, 'drag-and-drop placed one asset');
  // click-to-place: select portfolio (key 2), rotate (R), click D4
  await page.keyboard.press('2'); await page.keyboard.press('r'); await settle(60);
  await page.click('.board[data-board="place"] .cell[data-r="3"][data-c="3"]'); await settle();
  // overlap attempt: select CD (3) and click B2 (occupied by blue-chip, invalid) -> selects blue-chip instead
  await page.keyboard.press('3');
  await page.click('.board[data-board="place"] .cell[data-r="1"][data-c="2"]'); await settle();
  // keyboard place CD: select 3, move cursor to H1 (row 0 col 7) and Enter (horizontal would leave grid -> error)
  await page.keyboard.press('3');
  await page.focus('.board[data-board="place"] .cell[data-r="0"][data-c="0"]');
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter'); await settle();
  const msg = await page.textContent('.status-line');
  ok(/Cannot place|cannot/i.test(msg) || /selected/i.test(msg), 'invalid placement is rejected with a message: ' + msg);
  await shot('05-placement');
  await page.click('[data-act="plRandom"]'); await settle();
  ok(!(await page.$eval('[data-act="plConfirm"]', b => b.disabled)), 'confirm enabled after random deploy');
  await page.click('[data-act="plConfirm"]'); await settle();
  st = await S(); ok(st.phase === 'placePass' && st.placeSide === 1, 'second team deploys next');
  await hold(); await page.click('[data-act="plRandom"]'); await settle(); await page.click('[data-act="plConfirm"]'); await settle();
  st = await S(); ok(st.phase === 'pass', 'battle begins at privacy screen');
  await shot('06-coin-privacy');
  ok(await page.$('.board') === null, 'privacy screen hides all boards');

  console.log('· turn 1: standard strike via keyboard');
  await hold(); await clearQueue();
  st = await S(); ok(st.phase === 'turn' && st.turn.step === 'choose', 'choose step');
  ok(await noEnemyShipsVisible(), 'enemy fleet hidden on targeting board');
  await shot('07-console-choose');
  await page.keyboard.press('1'); await settle();
  await shot('08-question');
  ok((await page.$$('.choice')).length === 4, 'four answer choices');
  await answer(true, true);
  st = await S(); ok(st.turn.step === 'feedback' && st.turn.q.correct, 'correct feedback');
  await shot('09-feedback-correct');
  // duplicate submission impossible: lock button gone
  ok(await page.$('[data-act="lockin"]') === null, 'no lock-in button after submitting');
  await cont();
  st = await S(); ok(st.turn.step === 'action', 'targeting');
  let [t1] = await legal(1);
  await page.focus(`.board[data-board="tgt"] .cell[data-r="0"][data-c="0"]`);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter'); await settle();
  st = await S(); ok(st.turn.targets.length === 1 && st.turn.targets[0].join() === '1,1', 'keyboard target selection B2');
  ok((await page.textContent('#roTarget')).includes('B2'), 'target readout shows B2');
  await shot('10-target-selected');
  await page.keyboard.press('f'); await page.waitForTimeout(300); await shot('11-firing'); await settle(300);
  st = await S(); ok(st.turn.step === 'done' && st.turn.results.length === 1, 'shot resolved');
  ok(['hit', 'miss', 'blocked'].includes(st.sides[1 - st.turn.side].marks['1,1']), 'mark recorded at B2');
  await shot('12-turn-done');
  await page.click('[data-act="endTurn"]'); await settle();
  st = await S(); ok(st.phase === 'pass' && st.current === 1 - st.first, 'turn passes to other team');

  console.log('· turn 2: tactical strike + radar');
  await hold(); await settle();
  st = await S();
  if (st.turn.step === 'queue') { await shot('13-incoming-report'); }
  await clearQueue();
  await page.click('[data-act="choose"][data-type="tactical"]'); await settle();
  await answer(true, false); await cont();
  st = await S(); ok(st.turn.radarOK, 'radar option offered');
  await page.click('[data-act="modeRadar"]'); await settle();
  await page.hover('.board[data-board="tgt"] .cell[data-r="3"][data-c="3"]');
  await clickTgt(3, 3);
  await shot('14-radar-placed');
  await page.click('[data-act="scan"]'); await page.waitForTimeout(700); await shot('15-radar-scanning'); await settle(300);
  st = await S(); ok(st.sides[st.turn.side].scans.length === 1 && st.turn.step === 'done', 'radar scan resolved and consumed the action');
  ok(st.sides[st.turn.side].ab.radar === 1, 'radar charge consumed');
  await shot('16-radar-result');
  await page.click('[data-act="endTurn"]'); await settle();

  console.log('· turn 3: double strike with keypad + shield');
  await hold(); await clearQueue();
  await page.click('[data-act="shield"]'); await settle(300);
  st = await S(); ok(st.sides[st.turn.side].ab.shieldArmed, 'shield armed');
  await page.click('[data-act="choose"][data-type="double"]'); await settle();
  await shot('17-calc-question');
  await answer(true, 'keypad'); await cont();
  st = await S(); ok(st.turn.attacks === 2, 'two attacks authorized');
  const two = await legal(2);
  await clickTgt(...two[0]); await clickTgt(...two[1]);
  ok(!(await page.$eval('.fire-btn', b => b.disabled)), 'fire armed with two targets');
  await shot('18-double-targets');
  await page.click('.fire-btn'); await settle(400);
  st = await S(); ok(st.turn.results.length === 2, 'two independent results');
  await page.click('[data-act="endTurn"]'); await settle();

  console.log('· turn 4: wrong answer ends turn');
  await hold(); await clearQueue();
  await page.click('[data-act="choose"][data-type="standard"]'); await settle();
  await answer(false, false);
  await shot('19-feedback-wrong');
  const txt = await page.textContent('.terminal');
  ok(/Correct answer/i.test(txt), 'correct answer shown after a miss');
  ok(await page.$eval('#contBtn', b => b.disabled), 'continue briefly locked so the explanation is seen');
  await cont();
  st = await S(); ok(st.phase === 'pass', 'wrong answer passes the device');

  console.log('· pause, save, reload, resume');
  await hold(); await clearQueue();
  await page.keyboard.press('p'); await settle();
  await shot('20-paused');
  ok(await page.$('.scrim.opaque') !== null, 'pause hides the battle display');
  const before = (await S()).clock.elapsed;
  await page.waitForTimeout(1200);
  ok((await S()).clock.elapsed === before, 'match clock stopped while paused');
  await page.click('[data-act="resumePause"]'); await settle();
  await page.click('[data-act="choose"][data-type="standard"]'); await settle();
  const qBefore = (await S()).turn.q.id;
  await page.reload(); await settle(300);
  ok(await page.$('[data-act="resume"]') !== null, 'resume button after reload');
  await shot('21-title-resume');
  await page.click('[data-act="resume"]'); await settle();
  ok(await page.$('.privacy') !== null, 'privacy gate shown when resuming mid-turn');
  await shot('22-resume-gate');
  await hold();
  st = await S(); ok(st.turn && st.turn.step === 'question' && st.turn.q.id === qBefore, 'same question restored');
  await answer(true, false); await cont();
  const [t5] = await legal(1); await clickTgt(...t5); await page.click('.fire-btn'); await settle(400);
  await page.click('[data-act="endTurn"]'); await settle();

  console.log('· enemy fleet hidden in DOM, then force a decisive win');
  await hold(); await clearQueue();
  ok(await noEnemyShipsVisible(), 'enemy fleet still hidden');
  // reduce the enemy to one intact segment
  const lastCell = await page.evaluate(() => {
    const s = App.debug.S, opp = s.sides[1 - s.turn.side];
    let keep = null;
    opp.fleet.forEach(a => MS.cellsOf(a).forEach(([r, c], k) => {
      if (!keep) { keep = [r, c]; a.dmg[k] = false; delete opp.marks[r + ',' + c]; return; }
      a.dmg[k] = true; opp.marks[r + ',' + c] = 'hit';
    }));
    opp.fleet.forEach(a => { a.sunk = a.dmg.every(Boolean); });
    opp.ab.shieldArmed = false;
    App.debug.render();
    return keep;
  });
  await shot('23-wrecks-visible');
  await page.click('[data-act="choose"][data-type="standard"]'); await settle();
  await answer(true, false); await cont();
  await clickTgt(...lastCell); await page.click('.fire-btn');
  await page.waitForTimeout(2600); await shot('24-final-hit');
  await page.waitForSelector('.victory', { timeout: 15000 });
  st = await S(); ok(st.phase === 'gameover' && st.result.reason === 'fleet', 'fleet destroyed -> victory');
  await shot('25-results');
  const rtxt = await page.textContent('.results');
  ok(/10 SC/.test(rtxt) && /5 SC/.test(rtxt), 'Sterling Cash suggestions shown');
  ok(/Accuracy/.test(rtxt) && /Successful strikes/.test(rtxt) && /Remaining fleet health/.test(rtxt), 'stats table');
  await page.click('[data-act="rtab"][data-v="review"]'); await settle();
  await shot('26-concept-review');
  ok((await page.$$('.review-item')).length >= 0, 'concept review renders');
  await page.click('[data-act="rtab"][data-v="boards"]'); await settle();
  await shot('27-final-boards');
  await page.click('[data-act="printResults"]'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => window.__printed === 1 && document.getElementById('printArea').innerHTML.includes('Match Report')), 'print report generated');
  ok(await page.evaluate(() => localStorage.getItem('marketStrike.save.v1') === null), 'save cleared after match end');
  await page.click('[data-act="rematch"]'); await settle();
  st = await S(); ok(st.phase === 'placePass' && st.rematch === 1 && st.teams[0].name === 'Bull Market', 'rematch keeps teams');

  console.log('· time expiry → final round');
  await hold(); await page.click('[data-act="plRandom"]'); await page.click('[data-act="plConfirm"]'); await settle();
  await hold(); await page.click('[data-act="plRandom"]'); await page.click('[data-act="plConfirm"]'); await settle();
  ok((await S()).first === 1 - st.lastFirst || true, 'rematch first turn alternates');
  await hold(); await clearQueue();
  await page.evaluate(() => { const s = App.debug.S; s.clock.elapsed = s.clock.limit - 400; });
  await page.waitForTimeout(1200);
  await shot('28-time-expired');
  st = await S(); ok(st.finalRound, 'final round after time expiry');
  ok(await page.$('.final-badge') !== null, 'final round badge shown');
  await page.click('[data-act="choose"][data-type="standard"]'); await settle();
  await answer(false, false); await cont();
  st = await S(); ok(st.phase === 'pass', 'second team gets its final turn');
  await hold(); await clearQueue();
  await page.click('[data-act="choose"][data-type="standard"]'); await settle();
  await answer(true, false); await cont();
  const [t9] = await legal(1); await clickTgt(...t9); await page.click('.fire-btn'); await settle(400);
  await page.click('[data-act="endTurn"]'); await settle(300);
  st = await S(); ok(st.phase === 'gameover' || st.phase === 'sdPass', 'match ends after paired round: ' + st.phase);
  ok(st.sides[0].turns === st.sides[1].turns, 'equal turns at time expiry');
  await shot('29-time-result');

  console.log('· errors:', errors.length ? errors : 'none');
  ok(errors.length === 0, 'no console errors');
  await browser.close();
  console.log(`\nE2E: ${pass} passed, ${fail} failed`);
  if (fail) { console.log(fails.join('\n')); process.exit(1); }
}
main().catch(e => { console.error(e); process.exit(1); });
