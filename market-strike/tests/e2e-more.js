/* Second browser pass for MARKET STRIKE: tutorial, teacher tools, 3v3 / 10x10 / quick layouts
   at a windowed Chromebook height, touch placement, repair, intel, shield block, supply drops,
   market events and sudden death.
   Usage: node tests/e2e-more.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const OUT = process.argv[2] || path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + path.resolve(__dirname, '../index.html');

let pass = 0, fail = 0; const fails = [];
function ok(c, m) { if (c) pass++; else { fail++; fails.push(m); console.log('  ✗ ' + m); } }

function helpers(page) {
  const h = {};
  h.shot = name => page.screenshot({ path: path.join(OUT, name + '.png') });
  h.S = () => page.evaluate(() => JSON.parse(JSON.stringify(App.debug.S)));
  h.settle = async ms => { await page.waitForTimeout(ms || 150); await page.waitForFunction(() => !App.debug.busy, null, { timeout: 20000 }); };
  h.hold = async sel => {
    const el = await page.waitForSelector(sel || '[data-hold]');
    const b = await el.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down(); await page.waitForTimeout(1050); await page.mouse.up();
    await h.settle(200);
  };
  h.clearQueue = async (keepKinds) => {
    for (let i = 0; i < 6; i++) {
      const st = await h.S();
      if (st.phase !== 'turn' || st.turn.step !== 'queue') return;
      const k = st.turn.queue[0].kind;
      if (keepKinds && keepKinds.includes(k)) return k;
      if (k === 'offer') await page.click('[data-act="offerNo"]');
      else if (k === 'milestone') await page.click('[data-act="drop"]:not([disabled])');
      else await page.click('[data-act="qack"]');
      await h.settle(120);
    }
  };
  h.answer = async correct => {
    const st = await h.S();
    const q = st.phase === 'turn' ? st.turn.q : st.sd.q;
    const Q = await page.evaluate(id => MS.qById(id) || TUTORIAL_QUESTIONS.find(x => x.id === id), q.id);
    if (Q.kind === 'num') { await page.fill('#numIn', String(correct ? Q.answer : Q.answer + 777)); }
    else await page.click(`.choice[data-i="${correct ? 0 : 1}"]`);
    await page.click('[data-act="lockin"]');
    await h.settle(150);
    return Q;
  };
  h.cont = async keep => {
    await page.waitForSelector('#contBtn:not([disabled])', { timeout: 5000 });
    await page.click('#contBtn'); await h.settle(150);
    return h.clearQueue(keep);
  };
  h.legal = n => page.evaluate(n => { const s = App.debug.S; return MS.shuffle(MS.legalTargets(s, s.turn.side)).slice(0, n); }, n);
  h.clickTgt = async (r, c) => { await page.click(`.board[data-board="tgt"] .cell[data-r="${r}"][data-c="${c}"]`); await h.settle(60); };
  h.randomDeployBoth = async () => {
    for (let i = 0; i < 2; i++) { await h.hold(); await page.click('[data-act="plRandom"]'); await page.click('[data-act="plConfirm"]'); await h.settle(); }
  };
  h.setup = async ({ mode, preset, grid, fleet, events, matchMin }) => {
    await page.click('[data-act="newMatch"]'); await h.settle();
    await page.click(`[data-act="setMode"][data-v="${mode}"]`);
    if (preset) await page.click(`[data-act="preset"][data-v="${preset}"]`);
    if (grid) await page.selectOption('select[data-bind="grid"]', String(grid));
    if (fleet) await page.selectOption('select[data-bind="fleet"]', fleet);
    if (matchMin !== undefined) await page.selectOption('select[data-bind="matchMin"]', String(matchMin));
    if (events) await page.check('input[data-bind="events"]');
    await h.settle(60);
  };
  h.noOverflow = () => page.evaluate(() => {
    const de = document.documentElement;
    const offenders = [];
    document.querySelectorAll('.board, .pnl, .hud, .fire-btn, .modal, .terminal').forEach(e => {
      const r = e.getBoundingClientRect();
      if (r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1)) offenders.push(e.className + ' ' + Math.round(r.right) + 'x' + Math.round(r.bottom));
    });
    return { scroll: de.scrollHeight > innerHeight + 1 || de.scrollWidth > innerWidth + 1, offenders };
  });
  return h;
}

async function newPage(browser, viewport, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport }, opts || {}));
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', e => page.errors.push('PAGEERROR ' + e.message));
  await page.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  return page;
}

async function tutorial(browser) {
  console.log('· tutorial');
  const page = await newPage(browser, { width: 1366, height: 768 });
  const h = helpers(page);
  const t0 = Date.now();
  await page.click('[data-act="tutorial"]'); await h.settle();
  await h.shot('40-tutorial-place');
  ok((await h.S()).tutorial, 'tutorial match created');
  await page.click('[data-act="plRandom"]'); await page.click('[data-act="plConfirm"]'); await h.settle();
  let st = await h.S();
  if (st.phase === 'pass') await h.hold();
  await h.clearQueue();
  ok(await page.$('#coach') !== null, 'coach panel visible');
  await h.shot('41-tutorial-step1');
  await page.click('#coach [data-act="tutNext"]'); await h.settle();
  ok(await page.$('.tut-hl[data-type="standard"]') !== null, 'standard strike highlighted');
  // a disallowed strike type is refused during the tutorial
  ok(await page.$eval('[data-act="choose"][data-type="double"]', b => b.disabled), 'tutorial restricts strike types');
  await page.keyboard.press('3'); await h.settle();
  ok((await h.S()).turn.step === 'choose', 'keyboard shortcut cannot bypass the restriction');
  await page.click('[data-act="choose"][data-type="standard"]'); await h.settle();
  st = await h.S(); ok(st.turn.q.id === 'T1', 'tutorial question T1');
  await h.shot('42-tutorial-question');
  await h.answer(true); await h.cont();
  await h.shot('43-tutorial-target');
  await h.clickTgt(2, 2); await page.click('.fire-btn'); await h.settle(400);
  await page.click('[data-act="endTurn"]'); await h.settle(300);
  st = await h.S();
  // practice opponent's turn is automatic; continue until our choose step
  for (let i = 0; i < 10 && !(st.phase === 'turn' && st.turn.side === 0 && st.turn.step === 'choose'); i++) {
    if (st.phase === 'pass' || st.phase === 'gate') await h.hold();
    else if (st.phase === 'turn' && st.turn.step === 'queue') await h.clearQueue();
    else await page.waitForTimeout(400);
    st = await h.S();
  }
  ok(st.phase === 'turn' && st.turn.side === 0, 'back to trainee after the practice enemy');
  await h.shot('44-tutorial-step3');
  await page.click('[data-act="choose"][data-type="tactical"]'); await h.settle();
  await h.answer(true); await h.cont();
  await page.click('[data-act="modeRadar"]'); await h.settle();
  await h.clickTgt(1, 1); await page.click('[data-act="scan"]'); await h.settle(500);
  await page.click('[data-act="endTurn"]'); await h.settle(300);
  st = await h.S();
  for (let i = 0; i < 10 && !(st.phase === 'turn' && st.turn.side === 0 && st.turn.step === 'choose'); i++) {
    if (st.phase === 'pass' || st.phase === 'gate') await h.hold();
    else if (st.phase === 'turn' && st.turn.step === 'queue') await h.clearQueue();
    else await page.waitForTimeout(400);
    st = await h.S();
  }
  await page.click('[data-act="choose"][data-type="double"]'); await h.settle();
  st = await h.S(); ok(st.turn.q.id === 'T3', 'tutorial numeric question T3');
  await h.answer(true); await h.cont();
  const two = await h.legal(2); await h.clickTgt(...two[0]); await h.clickTgt(...two[1]);
  await page.click('.fire-btn'); await h.settle(500);
  await h.shot('45-tutorial-shield');
  ok(await page.$('.tut-hl[data-act="shield"]') !== null, 'shield highlighted in step 5');
  await page.click('[data-act="shield"]'); await h.settle(300);
  await h.shot('46-tutorial-done');
  await page.click('#coach [data-act="tutFinish"]'); await h.settle();
  ok(await page.$('.modal') !== null, 'tutorial completion message');
  await h.shot('47-tutorial-finish-modal');
  const secs = (Date.now() - t0) / 1000;
  console.log('  tutorial automated run:', secs.toFixed(1) + 's (excludes reading time)');
  ok(page.errors.length === 0, 'tutorial: no console errors ' + page.errors.join(' | '));
  await page.context().close();
}

async function teacher(browser) {
  console.log('· teacher tools');
  const page = await newPage(browser, { width: 1366, height: 768 });
  const h = helpers(page);
  await page.click('[data-act="teacher"]'); await h.settle();
  ok(await page.$('.modal [data-act="modalOk"]') !== null, 'answer-visibility warning before teacher tools');
  await page.click('.modal [data-act="modalOk"]'); await h.settle();
  await h.shot('50-teacher-bank');
  ok((await page.$$('.bq')).length >= 100, 'bank viewer lists 100+ questions');
  await page.click('[data-act="tfilter"][data-v="calc"]'); await h.settle();
  const nCalc = (await page.$$('.bq')).length;
  ok(nCalc >= 20, 'calc filter: ' + nCalc);
  await page.check('input[data-act="tshow"]'); await h.settle();
  ok(await page.$('.bq .bw') !== null, 'answers visible when toggled');
  await page.fill('#bankSearch', 'compound'); await h.settle(300);
  const nSearch = (await page.$$('.bq')).length;
  ok(nSearch > 0 && nSearch < nCalc, 'search narrows list: ' + nSearch);
  await h.shot('51-teacher-calc-answers');
  await page.click('[data-act="tfilter"][data-v="gme"]'); await page.fill('#bankSearch', ''); await h.settle(300);
  await h.shot('52-teacher-gme');
  await page.click('[data-act="ttab"][data-v="key"]'); await h.settle();
  await page.click('[data-act="printKey"]'); await page.waitForTimeout(200);
  const keyInfo = await page.evaluate(() => ({ printed: window.__printed, n: document.querySelectorAll('#printArea .pq').length }));
  ok(keyInfo.printed === 1 && keyInfo.n === QUESTION_BANK_LEN(), 'answer key prints every question');
  await page.click('[data-act="ttab"][data-v="settings"]'); await h.settle();
  await page.fill('#pinSet', '4321'); await page.click('[data-act="pinSave"]'); await h.settle();
  await h.shot('53-teacher-settings');
  await page.click('[data-act="home"]'); await h.settle();
  await page.click('[data-act="teacher"]'); await h.settle();
  ok(await page.$('.modal') !== null, 'PIN prompt appears');
  await h.shot('54-pin-prompt');
  await page.fill('#pinIn', '1111'); await page.click('[data-act="pinOk"]'); await h.settle();
  ok(await page.$('.page-head') === null && /Incorrect/.test(await page.textContent('#pinMsg')), 'wrong PIN rejected');
  await page.fill('#pinIn', '4321'); await page.click('[data-act="pinOk"]'); await h.settle();
  ok(/Teacher Tools/i.test(await page.textContent('.page-head h1').catch(() => '')), 'correct PIN opens teacher tools');
  await page.click('[data-act="home"]'); await h.settle();
  await page.click('[data-act="quick"]'); await h.settle();
  await h.shot('55-quick-start');
  ok(page.errors.length === 0, 'teacher: no console errors ' + page.errors.join(' | '));
  await page.context().close();
}

async function bigMatch(browser) {
  console.log('· 3v3, 10x10, events on, windowed 1366x657');
  const page = await newPage(browser, { width: 1366, height: 657 });
  const h = helpers(page);
  await h.setup({ mode: 3, preset: 'classic', events: true });
  await h.shot('60-setup-3v3-windowed');
  await page.click('[data-act="launch"]'); await h.settle();
  let st = await h.S();
  ok(st.teams[0].members.length === 3 && st.settings.grid === 10 && st.settings.events, '3v3 classic with events');
  await h.hold();
  await h.shot('61-place-10x10-windowed');
  let of = await h.noOverflow(); ok(!of.scroll && !of.offenders.length, 'placement fits 1366x657: ' + JSON.stringify(of));
  await page.click('[data-act="plRandom"]'); await page.click('[data-act="plConfirm"]'); await h.settle();
  await h.hold(); await page.click('[data-act="plRandom"]'); await page.click('[data-act="plConfirm"]'); await h.settle();
  await h.hold(); await h.clearQueue();
  await h.shot('62-console-10x10-windowed');
  of = await h.noOverflow(); ok(!of.scroll && !of.offenders.length, 'console fits 1366x657: ' + JSON.stringify(of));
  st = await h.S();
  ok(/Commander on deck/.test(await page.textContent('.hud')), 'commander rotation shown');

  // shield blocks the next hit: arm the defender's shield then hit one of its cells
  const me = st.turn.side, opp = 1 - me;
  const cell = await page.evaluate(opp => { const s = App.debug.S; s.sides[opp].ab.shieldArmed = true; s.sides[opp].ab.shield = 0; const a = s.sides[opp].fleet[0]; return MS.cellsOf(a)[0]; }, opp);
  await page.click('[data-act="choose"][data-type="standard"]'); await h.settle();
  await h.answer(true); await h.cont();
  await h.clickTgt(...cell); await page.click('.fire-btn');
  await page.waitForTimeout(1300); await h.shot('63-shield-blocked'); await h.settle(300);
  st = await h.S();
  ok(st.sides[opp].marks[cell.join(',')] === 'blocked', 'shield absorbed the hit');
  ok(MS_isLegal(await page.evaluate(c => MS.isLegalTarget(App.debug.S, App.debug.S.turn.side, c[0], c[1]), cell)), 'blocked square remains targetable');
  await page.click('[data-act="endTurn"]'); await h.settle();

  // defender sees the shield report; then test repair on the defender's turn
  await h.hold();
  st = await h.S();
  if (st.turn.step === 'queue') { await h.shot('64-incoming-shield-report'); }
  await h.clearQueue();
  const me2 = st.turn.side;
  const dmg = await page.evaluate(me2 => {
    const s = App.debug.S, side = s.sides[me2], a = side.fleet.find(x => x.size >= 3);
    a.dmg[1] = true; const [r, c] = MS.cellsOf(a)[1]; side.marks[r + ',' + c] = 'hit'; side.ab.repair = 1; App.debug.render(); return [r, c];
  }, me2);
  await page.click('[data-act="repair"]'); await h.settle();
  await h.shot('65-repair-mode');
  await page.click(`.board[data-board="own"] .cell[data-r="${dmg[0]}"][data-c="${dmg[1]}"]`); await h.settle(400);
  st = await h.S();
  ok(st.sides[me2].marks[dmg.join(',')] === 'repaired' && st.sides[me2].ab.repair === 0, 'repair restored the segment');
  await h.shot('66-repaired');

  // intel: grant and open
  await page.evaluate(me2 => { const s = App.debug.S; s.sides[me2].ab.intel = MS.makeIntel(s, me2); App.debug.render(); }, me2);
  await page.click('[data-act="intel"]'); await h.settle();
  await h.shot('67-intel');
  const intelTxt = await page.textContent('.modal');
  ok(!/[A-J]\d/.test(intelTxt.replace(/\b(A|B|C|D)\b/g, '')), 'intel shows no coordinates');
  await page.click('[data-act="modalClose"]').catch(() => page.click('[data-act="modalOk"]')); await h.settle();

  // supply drop + market event: force the next milestone and event
  await page.evaluate(me2 => { const s = App.debug.S; s.sides[me2].stats.correct = 2; }, me2);
  await page.click('[data-act="choose"][data-type="standard"]'); await h.settle();
  await h.answer(true);
  await page.waitForSelector('#contBtn:not([disabled])'); await page.click('#contBtn'); await h.settle();
  st = await h.S();
  ok(st.turn.step === 'queue' && st.turn.queue[0].kind === 'milestone', 'supply drop after 3 correct answers');
  await h.shot('68-supply-drop');
  await page.click('[data-act="drop"]:not([disabled])'); await h.settle();
  await h.clearQueue();
  const [tt] = await h.legal(1); await h.clickTgt(...tt); await page.click('.fire-btn'); await h.settle(400);
  // make an event due at the start of the next turn
  await page.evaluate(() => { const s = App.debug.S; s.round = 2; });
  await page.click('[data-act="endTurn"]'); await h.settle();
  await h.hold(); await h.settle();
  st = await h.S();
  const kinds = st.turn && st.turn.queue ? st.turn.queue.map(q => q.kind) : [];
  if (kinds.includes('event')) {
    while ((await h.S()).turn.queue[0].kind !== 'event') { await h.clearQueue(['event']); }
    await h.shot('69-market-event');
    ok(true, 'market event shown');
  } else ok(false, 'market event expected at round 3; queue: ' + kinds.join(','));
  await h.clearQueue();
  ok(page.errors.length === 0, 'big match: no console errors ' + page.errors.join(' | '));
  await page.context().close();
}

async function suddenDeath(browser) {
  console.log('· quick 1v1 at 1366x657, touch placement, sudden death');
  const page = await newPage(browser, { width: 1366, height: 657 }, { hasTouch: true });
  const h = helpers(page);
  await h.setup({ mode: 1, preset: 'quick' });
  await page.fill('#tn0', 'Ava'); await page.fill('#tn1', 'Ben');
  await page.click('[data-act="launch"]'); await h.settle();
  await h.hold();
  // touch: tap dock item 2, tap cell C3
  await page.tap('.dock-item[data-dock="1"]'); await h.settle(60);
  await page.tap('.board[data-board="place"] .cell[data-r="2"][data-c="2"]'); await h.settle();
  let st = await h.S();
  ok(await page.$$eval('.board[data-board="place"] .ship', e => e.length) === 1, 'tap-to-place works with touch');
  await h.shot('70-quick-place-touch');
  await page.click('[data-act="plRandom"]'); await page.click('[data-act="plConfirm"]'); await h.settle();
  await h.hold(); await page.click('[data-act="plRandom"]'); await page.click('[data-act="plConfirm"]'); await h.settle();
  await h.hold(); await h.clearQueue();
  await h.shot('71-quick-console-windowed');
  const of = await h.noOverflow(); ok(!of.scroll && !of.offenders.length, 'quick console fits 1366x657: ' + JSON.stringify(of));
  // terminal fits too
  await page.click('[data-act="choose"][data-type="double"]'); await h.settle();
  await h.shot('72-calc-terminal-windowed');
  const tb = await page.$eval('.terminal', e => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= -1; });
  ok(tb, 'question terminal fits 1366x657');
  await h.answer(false); await h.cont();
  // force a fully tied end: expire the clock at the second side's turn so the round completes
  await h.hold(); await h.clearQueue();
  await page.evaluate(() => { const s = App.debug.S; s.clock.elapsed = s.clock.limit + 1; });
  await page.waitForTimeout(500);
  await page.click('[data-act="choose"][data-type="standard"]'); await h.settle();
  await h.answer(false); await h.cont();
  st = await h.S();
  ok(st.phase === 'sdPass', 'full tie leads to sudden death: ' + st.phase);
  await h.shot('73-sudden-death-pass');
  await h.hold();
  await h.shot('74-sudden-death-question');
  st = await h.S();
  ok(st.phase === 'sdQuestion', 'sudden-death question');
  await h.answer(true);
  await page.waitForSelector('#contBtn:not([disabled])'); await page.click('#contBtn'); await h.settle();
  st = await h.S();
  if (st.phase === 'sdPass') { await h.hold(); await h.answer(false); await page.waitForSelector('#contBtn:not([disabled])'); await page.click('#contBtn'); await h.settle(); st = await h.S(); }
  ok(st.phase === 'gameover' && st.result.reason === 'suddenDeath', 'sudden death decided: ' + (st.result && st.result.reason));
  await h.shot('75-sudden-death-result');
  ok(page.errors.length === 0, 'quick match: no console errors ' + page.errors.join(' | '));
  await page.context().close();
}

function MS_isLegal(v) { return v === true; }
function QUESTION_BANK_LEN() { return require('../src/questions.js').QUESTION_BANK.length; }

(async () => {
  const browser = await chromium.launch();
  try {
    await tutorial(browser);
    await teacher(browser);
    await bigMatch(browser);
    await suddenDeath(browser);
  } catch (e) { console.error(e); fail++; fails.push('exception: ' + e.message.split('\n')[0]); }
  await browser.close();
  console.log(`\nE2E-more: ${pass} passed, ${fail} failed`);
  if (fail) { console.log(fails.join('\n')); process.exit(1); }
})();
