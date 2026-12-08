/* MARKET STRIKE engine + question bank tests.  Run: node tests/engine.test.js */
'use strict';
const path = require('path');
const { QUESTION_BANK, TUTORIAL_QUESTIONS } = require(path.join(__dirname, '../src/questions.js'));
const MS = require(path.join(__dirname, '../src/engine.js'));
MS.loadBank(QUESTION_BANK, TUTORIAL_QUESTIONS);

let pass = 0, fail = 0;
const failures = [];
function ok(cond, msg) { if (cond) pass++; else { fail++; failures.push(msg); } }
function eq(a, b, msg) { ok(a === b, `${msg} (expected ${JSON.stringify(b)}, got ${JSON.stringify(a)})`); }
function section(name) { console.log('· ' + name); }

/* seeded RNG for reproducibility */
function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
MS.setRng(mulberry(12345));

/* ================= QUESTION BANK ================= */
section('question bank structure');
const ids = new Set();
const counts = {};
QUESTION_BANK.forEach(q => {
  ok(!ids.has(q.id), 'duplicate id ' + q.id); ids.add(q.id);
  counts[q.cat] = (counts[q.cat] || 0) + 1;
  ok(['vocab', 'stock', 'savings', 'gme', 'calc'].includes(q.cat), 'bad cat ' + q.id);
  ok(typeof q.q === 'string' && q.q.length > 20, 'question text ' + q.id);
  ok(typeof q.exp === 'string' && q.exp.length > 15, 'explanation ' + q.id);
  if (q.kind === 'num') {
    ok(typeof q.answer === 'number' && isFinite(q.answer), 'numeric answer ' + q.id);
    ok(typeof q.tol === 'number' && q.tol >= 0, 'tolerance ' + q.id);
    ok(typeof q.work === 'string' && q.work.length > 10, 'worked solution ' + q.id);
  } else {
    ok(Array.isArray(q.choices) && q.choices.length === 4, '4 choices ' + q.id);
    ok(new Set(q.choices).size === q.choices.length, 'unique choices ' + q.id);
    q.choices.forEach(c => ok(typeof c === 'string' && c.trim().length > 0, 'choice text ' + q.id));
  }
  if (q.kind === 'table' || q.table) {
    ok(q.table && Array.isArray(q.table.head) && q.table.rows.every(r => r.length === q.table.head.length), 'table shape ' + q.id);
  }
  if (q.cat === 'calc') ok(typeof q.work === 'string', 'calc work ' + q.id);
});
console.log('  counts', counts, 'total', QUESTION_BANK.length);
ok(QUESTION_BANK.length >= 100, 'at least 100 questions');
ok(counts.vocab >= 25, '>= 25 vocabulary');
ok(counts.savings >= 25, '>= 25 savings scenarios');
ok(counts.stock >= 20, '>= 20 stock concepts');
ok(counts.calc >= 20, '>= 20 calculations');
ok(counts.gme >= 10, '>= 10 GameStop/risk');
const numCalc = QUESTION_BANK.filter(q => q.cat === 'calc' && q.kind === 'num').length;
ok(numCalc / counts.calc > 0.75, 'most calculation questions are numeric entry');
ok(QUESTION_BANK.filter(q => (q.tags || []).includes('dividend')).length >= 5, 'enough dividend questions for the event');
ok(QUESTION_BANK.filter(q => MS.POOL_OF[q.cat] === 'tactical' && (q.tags || []).includes('risk')).length >= 8, 'enough risk questions for volatility');
ok(QUESTION_BANK.some(q => q.table), 'has account comparison tables');

section('distractor length balance (report)');
const lengthWarnings = [];
QUESTION_BANK.filter(q => q.kind !== 'num').forEach(q => {
  const L = q.choices.map(c => c.length);
  const correct = L[0], others = L.slice(1);
  const avg = others.reduce((a, b) => a + b, 0) / others.length;
  const longest = Math.max(...others);
  if (correct > avg * 1.3 && correct > longest + 6) lengthWarnings.push(`${q.id}: correct ${correct} vs distractor avg ${avg.toFixed(0)} / max ${longest}`);
});
console.log('  long-correct-answer warnings:', lengthWarnings.length ? lengthWarnings : 'none');
ok(lengthWarnings.length === 0, 'correct answers are not conspicuously longer than every distractor');

section('calculation answers verified independently');
const money = x => Math.round(x * 100) / 100;
const expected = {
  C01: money(35 * 42.80), C02: money(60 * 18.45), C03: money(25 * 79.50 - 25 * 64.00), C04: money(80 * 12.75 - 80 * 9.40),
  C05: money(150 * 0.72), C06: money(45 * 96.20), C07: money(30 * 71.40 - 30 * 55.00), C08: 1872 / 52, C09: money(2260 / 40),
  C10: money(4215 / 75), C11: money(187 / 220), C12: 96 / 0.40, C13: money(30 * 35.10 - 30 * 28.60),
  C14: money(20 * 1.25 + (20 * 142 - 20 * 150)), C15: money((16 * 45.25 + 100) / 16), C16: 150 / 375, C17: money(2.5 * 96),
  C19: money(90 * 24 - 90 * 19.5), C20: money(300 * 0.55 * 4), C21: 3042 / 78, C22: money((50 * 23 - 5) - (50 * 20 + 5)),
  C24: money(2400 * 0.0425), C25: money(1200 * 0.005 - 2 * 12), C26: money(3000 * 0.043 - 3000 * 0.011), C28: money(5000 * 0.048 / 12 * 3),
  C29: money(1500 * 1.05), C30: (1260 - 300) / 80, C31: [620, 480, 510, 450, 390, 700].filter(b => b < 500).length * 4, C32: 11025 / 3150,
  C33: money(2000 * 1.04 * 1.04),
};
Object.keys(expected).forEach(id => {
  const q = MS.qById(id);
  ok(q && Math.abs(q.answer - expected[id]) < 1e-9, `${id} answer ${q && q.answer} vs recomputed ${expected[id]}`);
  if (['C08', 'C12', 'C21', 'C30'].includes(id)) ok(Number.isInteger(expected[id]), id + ' whole-number result');
});
// multiple-choice calculations
const c18A = 100 * (11 - 8), c18B = 10 * (112 - 90);
eq(MS.qById('C18').choices[0], `Investor ${c18A > c18B ? 'A' : 'B'}, by $${Math.abs(c18A - c18B)}`, 'C18 correct choice');
const c23S = 2000 * 0.045, c23D = 50 * 0.40 * 4;
eq(MS.qById('C23').choices[0], `The savings account, by $${c23S - c23D}`, 'C23 correct choice');
const c27S = 4000 * 0.038 - 5 * 12, c27R = 4000 * 0.034;
eq(MS.qById('C27').choices[0], `River Online Savings, by $${money(c27R - c27S)}`, 'C27 correct choice');
eq(MS.qById('B06').choices[0], `$${(2400 * 3).toLocaleString()} to $${(2400 * 6).toLocaleString()}`, 'B06 range');
eq(MS.qById('B13').choices[0], `$${(8 - 6) * 10}`, 'B13 fee');
ok(Math.abs(200 * 0.004 - 0.8) < 1e-9 && 6 * 12 === 72, 'B08 numbers');
ok(300 * 0.005 === 1.5 && 300 * 0.04 === 12 && 5 * 12 === 60, 'B07 numbers');
ok(10 * (300 - 40) === 2600 && 10 * (45 - 40) === 50, 'G05 numbers');

section('answer grading & numeric tolerance');
const C01 = MS.qById('C01');
['1498', '$1,498', '$1498.00', ' 1,498.00 ', '1498.0', '1498 dollars', '1498.01', '1497.99'].forEach(v => ok(MS.grade(C01, v), 'C01 accepts ' + JSON.stringify(v)));
['1498.02', '1497.98', '1,49', '14.98', 'abc', '', null, '-1498'].forEach(v => ok(!MS.grade(C01, v), 'C01 rejects ' + JSON.stringify(v)));
const C04 = MS.qById('C04');
['268', '$268.00', '-268', '-$268', '−268', '($268)'].forEach(v => ok(MS.grade(C04, v), 'C04 (absOk) accepts ' + v));
const C14 = MS.qById('C14');
['-135', '-$135.00', '−$135', '($135)', '$-135'].forEach(v => ok(MS.grade(C14, v), 'C14 accepts ' + v));
ok(!MS.grade(C14, '135'), 'C14 rejects the wrong sign');
const C16 = MS.qById('C16');
['0.4', '.4', '0.40', '.400'].forEach(v => ok(MS.grade(C16, v), 'C16 accepts ' + v));
ok(!MS.grade(C16, '0.41'), 'C16 rejects 0.41');
const C08 = MS.qById('C08');
ok(MS.grade(C08, '36') && MS.grade(C08, '36 shares') && !MS.grade(C08, '36.5'), 'C08 shares exact');
const V01 = MS.qById('V01');
ok(MS.grade(V01, 0) && MS.grade(V01, '0') && !MS.grade(V01, 1) && !MS.grade(V01, 3) && !MS.grade(V01, null), 'MC grading');
eq(MS.parseNumber('1,234.5'), 1234.5, 'parse commas'); eq(MS.parseNumber('$-5'), -5, 'parse $-5'); eq(MS.parseNumber('1.2.3'), null, 'reject 1.2.3'); eq(MS.parseNumber('$'), null, 'reject $');
eq(MS.formatAnswer(C14), '−$135.00', 'format negative money'); eq(MS.formatAnswer(C08), '36 shares', 'format shares');

/* ================= PLACEMENT ================= */
section('placement validity');
[[7, 'quick'], [7, 'standard'], [8, 'standard'], [8, 'quick'], [10, 'standard']].forEach(([n, ft]) => {
  let good = 0;
  for (let i = 0; i < 3000; i++) {
    const f = MS.randomizeFleet(MS.makeFleet(ft), n);
    if (MS.validateFleet(f, n)) good++;
    const seen = new Set(); let clean = true;
    f.forEach(a => MS.cellsOf(a).forEach(([r, c]) => { const k = r + ',' + c; if (seen.has(k) || r < 0 || c < 0 || r >= n || c >= n) clean = false; seen.add(k); }));
    if (!clean) { ok(false, 'random fleet overlap/out-of-bounds ' + n + ft); break; }
  }
  eq(good, 3000, `random placement always legal (${n}x${n} ${ft})`);
});
{
  const f = MS.makeFleet('standard');
  ok(!MS.canPlace(f, 0, 0, 4, 'h', 8), 'blue-chip 5 at E1 horizontal leaves 8x8');
  ok(MS.canPlace(f, 0, 0, 3, 'h', 8), 'blue-chip 5 at D1 fits');
  ok(!MS.canPlace(f, 0, 4, 0, 'v', 8), 'vertical out of bounds');
  ok(!MS.canPlace(f, 0, -1, 0, 'v', 8), 'negative row rejected');
  Object.assign(f[0], { r: 0, c: 0, dir: 'h', placed: true });
  ok(!MS.canPlace(f, 1, 0, 2, 'v', 8), 'overlap rejected');
  ok(MS.canPlace(f, 1, 1, 0, 'h', 8), 'adjacent placement allowed');
  ok(MS.canPlace(f, 0, 0, 0, 'v', 8), 'asset can be re-placed over its own cells');
  ok(!MS.validateFleet(f, 8), 'incomplete fleet invalid');
  Object.assign(f[1], { r: 1, c: 0, dir: 'h', placed: true });
  Object.assign(f[2], { r: 2, c: 0, dir: 'h', placed: true });
  Object.assign(f[3], { r: 3, c: 0, dir: 'h', placed: true });
  Object.assign(f[4], { r: 4, c: 0, dir: 'h', placed: true });
  ok(MS.validateFleet(f, 8), 'stacked adjacent fleet valid');
  Object.assign(f[4], { r: 3, c: 1 });
  ok(!MS.validateFleet(f, 8), 'overlapping fleet invalid');
  Object.assign(f[4], { r: 7, c: 7 });
  ok(!MS.validateFleet(f, 8), 'out-of-bounds fleet invalid');
}

/* ================= MATCH HELPERS ================= */
function mkMatch(over) {
  const s = MS.newMatch(Object.assign({
    mode: 1,
    teams: [{ name: 'Alpha', members: ['A1'] }, { name: 'Bravo', members: ['B1'] }],
    settings: Object.assign({ grid: 8, fleet: 'standard', matchMin: 45, events: false, firstTurn: '0', timers: { on: true, vocab: 25, scenario: 45, calc: 60, target: 45 } }, over || {}),
  }));
  return s;
}
function placeRows(s) {
  // side 0: assets on rows 0..4 starting col 0; side 1: same layout
  [0, 1].forEach(i => {
    s.phase = 'place'; s.placeSide = i;
    const f = MS.clone(s.sides[i].fleet);
    f.forEach((a, j) => Object.assign(a, { r: j, c: 0, dir: 'h', placed: true }));
    ok(MS.confirmPlacement(s, i, f), 'confirm placement side ' + i);
  });
}
function correctResp(s) { const q = MS.qById(s.turn.q.id); return q.kind === 'num' ? String(q.answer) : 0; }
function wrongResp(s) { const q = MS.qById(s.turn.q.id); return q.kind === 'num' ? String(q.answer + 1000) : 1; }
function clearQueue(s) { while (s.turn.step === 'queue') { const k = s.turn.queue[0].kind; if (k === 'offer') MS.offerDecline(s); else if (k === 'milestone') MS.chooseMilestone(s, 'intel'); else MS.queueAck(s); } }
function answer(s, type, right) {
  clearQueue(s);
  ok(MS.chooseType(s, type), 'choose ' + type);
  const r = MS.submitAnswer(s, right ? correctResp(s) : wrongResp(s));
  ok(r && r.correct === right, 'graded ' + type);
  MS.continueFeedback(s);
  while (s.turn.step === 'queue' && s.turn.queue[0].kind === 'milestone') MS.chooseMilestone(s, 'intel');
}

section('placement confirmation & battle start');
{
  const s = mkMatch();
  s.phase = 'place'; s.placeSide = 0;
  const bad = MS.clone(s.sides[0].fleet);
  ok(!MS.confirmPlacement(s, 0, bad), 'unplaced fleet rejected');
  const wrongIds = MS.clone(s.sides[0].fleet).reverse(); wrongIds.forEach((a, j) => Object.assign(a, { r: j, c: 0, dir: 'h', placed: true }));
  ok(!MS.confirmPlacement(s, 0, wrongIds), 'fleet with different assets rejected');
  ok(!MS.confirmPlacement(s, 1, bad), 'cannot confirm for side that is not deploying');
  placeRows(s);
  eq(s.phase, 'pass', 'battle starts at a privacy pass');
  eq(s.current, 0, 'first turn setting respected');
}

section('standard strike: hit, miss, legal targets');
{
  const s = mkMatch(); placeRows(s);
  ok(MS.beginTurn(s), 'begin turn');
  eq(s.turn.step, 'choose', 'choose step');
  ok(!MS.toggleTarget(s, 0, 0), 'cannot target before answering');
  ok(!MS.fire(s), 'cannot fire before answering');
  answer(s, 'standard', true);
  eq(s.turn.step, 'action', 'action after correct');
  eq(s.turn.attacks, 1, 'one attack');
  ok(MS.toggleTarget(s, 0, 0), 'select A1');
  ok(MS.toggleTarget(s, 7, 7), 'select replaces when only one allowed');
  eq(s.turn.targets.length, 1, 'still one target');
  eq(s.turn.targets[0].join(), '7,7', 'target replaced');
  const res = MS.fire(s);
  eq(res.length, 1, 'one result'); eq(res[0].type, 'miss', 'H8 miss');
  eq(s.sides[1].marks['7,7'], 'miss', 'miss mark');
  eq(s.turn.step, 'done', 'turn done');
  ok(!MS.fire(s), 'no second fire');
  ok(MS.endTurn(s), 'end turn');
  eq(s.current, 1, 'turn switches'); eq(s.phase, 'pass', 'privacy pass');
  MS.beginTurn(s);
  answer(s, 'standard', true);
  ok(MS.toggleTarget(s, 0, 0), 'bravo targets A1');
  const r2 = MS.fire(s);
  eq(r2[0].type, 'hit', 'A1 hit'); eq(s.sides[0].fleet[0].dmg[0], true, 'segment damaged');
  eq(MS.health(s.sides[0]).intact, 16, 'health 16/17');
  MS.endTurn(s);
  eq(s.round, 2, 'round increments after both turns');
  MS.beginTurn(s);
  eq(s.turn.queue[0] && s.turn.queue[0].kind, 'inbox', 'incoming report waits for alpha');
  MS.queueAck(s);
  answer(s, 'standard', true);
  ok(!MS.toggleTarget(s, 7, 7), 'cannot re-target a miss');
}

section('wrong answer & duplicate submission');
{
  const s = mkMatch(); placeRows(s); MS.beginTurn(s);
  ok(MS.chooseType(s, 'double'), 'choose double');
  ok(!MS.chooseType(s, 'standard'), 'cannot switch type mid-question');
  const r = MS.submitAnswer(s, wrongResp(s));
  eq(r.correct, false, 'wrong');
  eq(MS.submitAnswer(s, correctResp(s)), null, 'second submission ignored');
  eq(s.sides[0].stats.answered, 1, 'answered counted once');
  MS.continueFeedback(s);
  eq(s.turn.step, 'done', 'turn ends with no attack');
  eq(s.turn.attacks, 0, 'no attacks');
  ok(!MS.chooseType(s, 'standard'), 'no second question in the same turn');
  // invalid numeric input does not count as a submission
  const s2 = mkMatch(); placeRows(s2); MS.beginTurn(s2); MS.chooseType(s2, 'double');
  const q = MS.qById(s2.turn.q.id);
  if (q.kind === 'num') { ok(MS.submitAnswer(s2, 'abc').invalid, 'invalid numeric rejected'); eq(s2.sides[0].stats.answered, 0, 'invalid not counted'); }
  // time-out counts as wrong
  const before = s2.sides[0].stats.answered;
  let evs = [];
  for (let i = 0; i < 70; i++) evs = evs.concat(MS.tick(s2, 1000));
  ok(evs.includes('qTimeout'), 'question timeout fires');
  MS.submitAnswer(s2, null, true);
  eq(s2.turn.q.timedOut, true, 'marked timed out'); eq(s2.sides[0].stats.answered, before + 1, 'timeout counted as answered');
  eq(s2.turn.q.correct, false, 'timeout is incorrect');
}

section('double strike: two different targets, resolves independently, stops on win');
{
  const s = mkMatch({ grid: 7, fleet: 'quick' }); placeRows(s);
  MS.beginTurn(s); answer(s, 'double', true);
  eq(s.turn.attacks, 2, 'two attacks');
  ok(MS.toggleTarget(s, 0, 0) && MS.toggleTarget(s, 0, 1), 'two targets');
  ok(MS.toggleTarget(s, 0, 1), 'toggle same cell deselects');
  eq(s.turn.targets.length, 1, 'deselected');
  ok(!MS.fire(s), 'cannot fire with one of two selected');
  MS.toggleTarget(s, 0, 1);
  const res = MS.fire(s);
  eq(res.length, 2, 'two results'); ok(res.every(x => x.type === 'hit'), 'both hit');
  // set up a near-win: sink everything except one cell, then double strike
  const s2 = mkMatch({ grid: 7, fleet: 'quick' }); placeRows(s2);
  s2.sides[1].fleet.forEach(a => { a.dmg = a.dmg.map(() => true); a.sunk = true; MS.cellsOf(a).forEach(([r, c]) => { s2.sides[1].marks[r + ',' + c] = 'hit'; }); });
  const last = s2.sides[1].fleet[3]; last.dmg[1] = false; last.sunk = false; delete s2.sides[1].marks[MS.cellsOf(last)[1].join(',')];
  MS.beginTurn(s2); answer(s2, 'double', true);
  const lc = MS.cellsOf(last)[1];
  MS.toggleTarget(s2, lc[0], lc[1]); MS.toggleTarget(s2, 6, 6);
  const r2 = MS.fire(s2);
  eq(r2.length, 1, 'second attack skipped after win');
  ok(r2[0].win && r2[0].sunk === last.id, 'winning hit sinks last asset');
  eq(s2.phase, 'gameover', 'game over'); eq(s2.result.winner, 0, 'alpha wins'); eq(s2.result.reason, 'fleet', 'fleet destroyed');
  eq(s2.sides[1].marks['6,6'], undefined, 'second coordinate untouched');
}

section('shield behavior');
{
  const s = mkMatch(); placeRows(s);
  MS.beginTurn(s);
  ok(MS.armShield(s), 'arm shield (free action)');
  ok(!MS.armShield(s), 'cannot arm twice');
  eq(s.sides[0].ab.shield, 0, 'token consumed on arming'); eq(s.sides[0].ab.shieldArmed, true, 'armed');
  answer(s, 'standard', false); MS.endTurn(s);
  MS.beginTurn(s); answer(s, 'double', true);
  MS.toggleTarget(s, 7, 7); MS.toggleTarget(s, 0, 0);
  const r = MS.fire(s);
  eq(r[0].type, 'miss', 'miss does not use the shield');
  eq(r[1].type, 'blocked', 'shield blocks hit');
  eq(s.sides[0].ab.shieldArmed, false, 'shield consumed');
  eq(s.sides[0].fleet[0].dmg[0], false, 'no damage');
  eq(s.sides[0].marks['0,0'], 'blocked', 'blocked mark');
  ok(MS.isLegalTarget(s, 1, 0, 0), 'blocked cell remains a legal target');
  ok(s.sides[0].inbox.some(x => x.kind === 'blocked'), 'defender is told');
  ok(s.log.some(l => l.kind === 'shield' && l.vis === 'all'), 'both players told via public log');
  MS.endTurn(s); MS.beginTurn(s); while (s.turn.step === 'queue') MS.queueAck(s); answer(s, 'standard', false); MS.endTurn(s);
  MS.beginTurn(s); answer(s, 'standard', true); MS.toggleTarget(s, 0, 0);
  eq(MS.fire(s)[0].type, 'hit', 'second strike on blocked cell hits');
}

section('repair behavior');
{
  const s = mkMatch(); placeRows(s);
  s.sides[0].fleet[1].dmg[0] = true; s.sides[0].marks['1,0'] = 'hit';
  MS.beginTurn(s);
  ok(!MS.canRepair(s), 'no repair without a kit');
  s.sides[0].ab.repair = 1;
  ok(MS.canRepair(s), 'repair available');
  ok(MS.setMode(s, 'repair'), 'enter repair mode');
  ok(!MS.repairAt(s, 0, 0), 'cannot repair undamaged segment');
  ok(MS.repairAt(s, 1, 0), 'repair damaged segment');
  eq(s.sides[0].fleet[1].dmg[0], false, 'segment restored');
  eq(s.sides[0].marks['1,0'], 'repaired', 'repaired mark');
  ok(MS.isLegalTarget(s, 1, 1, 0), 'repaired cell targetable again');
  eq(s.sides[0].ab.repairUsed, true, 'repair used');
  ok(!MS.canRepair(s), 'only once per match');
  ok(!MS.milestoneOptions(s, 0).find(o => o.id === 'repair').ok, 'cannot earn another repair');
  // sunk assets cannot be repaired
  const s2 = mkMatch(); placeRows(s2);
  const pen = s2.sides[0].fleet[4]; pen.dmg = [true, true]; pen.sunk = true;
  s2.sides[0].ab.repair = 1; MS.beginTurn(s2);
  ok(!MS.canRepair(s2), 'no repairable segments when only sunk assets are damaged');
  s2.turn.mode = 'repair';
  ok(!MS.repairAt(s2, 4, 0), 'cannot resurrect sunk asset');
}

section('radar behavior');
{
  const s = mkMatch(); placeRows(s);
  MS.beginTurn(s); answer(s, 'tactical', true);
  ok(s.turn.radarOK, 'tactical grants radar option');
  ok(MS.setMode(s, 'radar'), 'radar mode');
  MS.setRadarSel(s, 6, 6);
  const r1 = MS.radarScan(s);
  eq(r1.contact, false, 'empty area: no contact');
  eq(s.sides[0].ab.radar, 1, 'charge used'); eq(s.turn.attacks, 0, 'scan consumed the tactical attack');
  eq(s.turn.step, 'done', 'turn done after scan');
  ok(!MS.toggleTarget(s, 0, 0), 'no attack after scan');
  MS.endTurn(s); MS.beginTurn(s); answer(s, 'standard', false); MS.endTurn(s);
  MS.beginTurn(s); while (s.turn.step === 'queue') MS.queueAck(s); answer(s, 'tactical', true);
  MS.setMode(s, 'radar'); MS.setRadarSel(s, 7, 7);
  eq(s.turn.radarSel.join(), '6,6', 'scanner clamped inside the grid');
  MS.setRadarSel(s, 0, 0);
  eq(MS.radarScan(s).contact, true, 'occupied area: contact');
  // damaged segments don't count
  const s2 = mkMatch(); placeRows(s2);
  // penny stock at row 4 cols 0-1, hysa row 3 cols 0-2: damage all cells in area rows 3-4 cols 0-1
  [[3, 0], [3, 1], [4, 0], [4, 1]].forEach(([r, c]) => { const h = MS.assetAt(s2.sides[1], r, c); h.asset.dmg[h.seg] = true; });
  MS.beginTurn(s2); answer(s2, 'tactical', true); MS.setMode(s2, 'radar'); MS.setRadarSel(s2, 3, 0);
  eq(MS.radarScan(s2).contact, false, 'only damaged segments: no contact');
  // no charges -> no radar option
  const s3 = mkMatch(); placeRows(s3); s3.sides[0].ab.radar = 0; MS.beginTurn(s3); answer(s3, 'tactical', true);
  ok(!s3.turn.radarOK && !MS.setMode(s3, 'radar'), 'no radar without charges');
  // free scan (earnings) uses no charge and no attack
  const s4 = mkMatch(); placeRows(s4); MS.beginTurn(s4); s4.turn.freeScan = true;
  ok(MS.setMode(s4, 'radar-free'), 'free scan mode'); MS.setRadarSel(s4, 0, 0);
  ok(MS.radarScan(s4).contact, 'free scan result'); eq(s4.sides[0].ab.radar, 2, 'free scan keeps charges'); eq(s4.turn.step, 'choose', 'turn continues');
  ok(!MS.setMode(s4, 'radar-free'), 'free scan only once');
}

section('supply drops, market intelligence offers');
{
  const s = mkMatch(); placeRows(s);
  let milestones = 0;
  for (let i = 0; i < 6; i++) {
    MS.beginTurn(s); while (s.turn.step === 'queue') { const k = s.turn.queue[0].kind; if (k === 'offer') MS.offerDecline(s); else MS.queueAck(s); }
    if (s.current === 0) {
      MS.chooseType(s, 'standard'); MS.submitAnswer(s, correctResp(s)); MS.continueFeedback(s);
      if (s.turn.step === 'queue' && s.turn.queue[0].kind === 'milestone') { milestones++; ok(MS.chooseMilestone(s, 'radar'), 'take radar drop'); }
      MS.toggleTarget(s, 7, 7 - i); MS.fire(s);
    } else { MS.chooseType(s, 'standard'); MS.submitAnswer(s, wrongResp(s)); MS.continueFeedback(s); }
    MS.endTurn(s);
  }
  eq(milestones, 1, 'supply drop after 3 correct answers');
  eq(s.sides[0].ab.radar, 3, 'radar charge added');
  ok(!MS.milestoneOptions(s, 0).find(o => o.id === 'radar').ok, 'radar capped at max');
  // intel offer on 4th turn of a side
  const s2 = mkMatch(); placeRows(s2);
  let offered = -1;
  for (let i = 0; i < 8; i++) {
    MS.beginTurn(s2);
    if (s2.current === 0 && s2.turn.queue.some(x => x.kind === 'offer' && x.bonus === 'intel')) offered = s2.sides[0].turns + 1;
    while (s2.turn.step === 'queue') {
      const it = s2.turn.queue[0];
      if (it.kind === 'offer') { MS.offerAccept(s2); MS.submitAnswer(s2, correctResp(s2)); MS.continueFeedback(s2); }
      else if (it.kind === 'milestone') MS.chooseMilestone(s2, 'intel'); else MS.queueAck(s2);
    }
    MS.chooseType(s2, 'standard'); MS.submitAnswer(s2, wrongResp(s2)); MS.continueFeedback(s2); MS.endTurn(s2);
  }
  eq(offered, 4, 'intel offered on the 4th turn');
  ok(s2.sides[0].ab.intel && s2.sides[0].ab.intel.items.length === 5, 'intel report received');
  ok(s2.sides[0].ab.intel.items.every(x => !('r' in x) && !('c' in x)), 'intel has no coordinates');
}

section('market events');
{
  const s = mkMatch({ events: true }); placeRows(s);
  const seen = [];
  for (let i = 0; i < 24; i++) {
    MS.beginTurn(s);
    const ev = s.turn.queue.find(x => x.kind === 'event');
    if (ev) seen.push(s.round + ':' + s.current + ':' + ev.id);
    while (s.turn.step === 'queue') {
      const it = s.turn.queue[0];
      if (it.kind === 'offer') { MS.offerAccept(s); MS.submitAnswer(s, correctResp(s)); MS.continueFeedback(s); }
      else if (it.kind === 'milestone') MS.chooseMilestone(s, 'intel'); else MS.queueAck(s);
    }
    MS.chooseType(s, 'standard'); MS.submitAnswer(s, wrongResp(s)); MS.continueFeedback(s);
    if (s.turn.step === 'action') { const lt = MS.legalTargets(s, s.turn.side); while (s.turn.targets.length < MS.targetsNeeded(s)) MS.toggleTarget(s, ...lt[s.turn.targets.length]); MS.fire(s); }
    MS.endTurn(s);
  }
  ok(seen.length >= 6, 'events appear every 3 rounds for both sides: ' + seen.join(' '));
  const rounds = [...new Set(seen.map(x => +x.split(':')[0]))];
  ok(rounds.every(r => r % 3 === 0), 'events on rounds 3, 6, 9...');
  ok(rounds.every(r => seen.filter(x => +x.split(':')[0] === r).length === 2), 'both sides see each event');
  const off = mkMatch({ events: false }); placeRows(off);
  for (let i = 0; i < 10; i++) { MS.beginTurn(off); while (off.turn.step === 'queue') { const it = off.turn.queue[0]; if (it.kind === 'offer') MS.offerDecline(off); else MS.queueAck(off); } ok(!off.event, 'no events when disabled'); MS.chooseType(off, 'standard'); MS.submitAnswer(off, wrongResp(off)); MS.continueFeedback(off); MS.endTurn(off); }
  // unexpected expense disables the chosen ability
  const ex = mkMatch({ events: true }); placeRows(ex); ex.round = 3; ex.event = { id: 'expense', round: 3, ability: 'shield' };
  MS.beginTurn(ex); while (ex.turn.step === 'queue') MS.queueAck(ex);
  ok(!MS.canArmShield(ex), 'shield arming offline during expense');
  // dividend bonus attack survives a wrong main answer
  const dv = mkMatch({ events: true }); placeRows(dv); dv.round = 3; dv.event = { id: 'dividend', round: 3 };
  MS.beginTurn(dv); MS.queueAck(dv);
  eq(dv.turn.queue[0].bonus, 'dividend', 'dividend offer');
  MS.offerAccept(dv);
  ok((MS.qById(dv.turn.q.id).tags || []).includes('dividend'), 'dividend calculation drawn');
  MS.submitAnswer(dv, correctResp(dv)); MS.continueFeedback(dv);
  eq(dv.turn.bonus, 1, 'bonus attack banked');
  MS.chooseType(dv, 'standard'); MS.submitAnswer(dv, wrongResp(dv)); MS.continueFeedback(dv);
  eq(dv.turn.step, 'action', 'bonus attack still available after wrong main answer');
  MS.toggleTarget(dv, 0, 0); eq(MS.fire(dv)[0].type, 'hit', 'bonus attack fires');
}

section('match clock & equal turns');
function playTurn(s, right) {
  MS.beginTurn(s);
  while (s.turn.step === 'queue') { const it = s.turn.queue[0]; if (it.kind === 'offer') MS.offerDecline(s); else if (it.kind === 'milestone') MS.chooseMilestone(s, 'intel'); else MS.queueAck(s); }
  MS.chooseType(s, 'standard'); MS.submitAnswer(s, right ? correctResp(s) : wrongResp(s)); MS.continueFeedback(s);
  while (s.turn.step === 'queue') MS.chooseMilestone(s, 'intel');
  if (s.turn.step === 'action') { const lt = MS.legalTargets(s, s.turn.side); MS.toggleTarget(s, ...lt[0]); MS.fire(s); }
  if (s.phase === 'turn') MS.endTurn(s);
}
{
  // expires during first side's turn -> second side still plays
  const s = mkMatch({ matchMin: 1 }); placeRows(s);
  MS.beginTurn(s); MS.tick(s, 61000);
  ok(s.clock.expired && s.finalRound, 'final round flagged');
  MS.chooseType(s, 'standard'); MS.submitAnswer(s, wrongResp(s)); MS.continueFeedback(s); MS.endTurn(s);
  eq(s.phase, 'pass', 'second side gets a final turn'); eq(s.current, 1, 'bravo to play');
  playTurn(s, false);
  ok(s.phase === 'sdPass', 'match ends after the paired round (all tied -> sudden death)');
  eq(s.sides[0].turns, s.sides[1].turns, 'equal turns');
  // expires during second side's turn
  const s2 = mkMatch({ matchMin: 1 }); placeRows(s2); playTurn(s2, false);
  MS.beginTurn(s2); MS.tick(s2, 61000); ok(s2.finalRound, 'final round during second turn');
  MS.chooseType(s2, 'standard'); MS.submitAnswer(s2, wrongResp(s2)); MS.continueFeedback(s2); MS.endTurn(s2);
  ok(s2.phase === 'gameover' || s2.phase === 'sdPass', 'ends immediately after second side');
  eq(s2.sides[0].turns, s2.sides[1].turns, 'equal turns (2)');
  // expires at a round boundary (privacy pass to first side)
  const s3 = mkMatch({ matchMin: 1 }); placeRows(s3); playTurn(s3, true); playTurn(s3, false);
  eq(s3.phase, 'pass', 'at pass'); eq(s3.current, s3.first, 'first side next');
  MS.tick(s3, 61000);
  eq(s3.phase, 'gameover', 'ends immediately at round boundary');
  eq(s3.result.reason, 'health', 'decided by health'); eq(s3.result.winner, 0, 'alpha had more health');
  // clock pauses
  const s4 = mkMatch({ matchMin: 1 }); placeRows(s4); s4.paused = true; MS.tick(s4, 120000); ok(!s4.clock.expired, 'paused clock does not run');
  s4.paused = false; s4.phase = 'place'; MS.tick(s4, 120000); ok(!s4.clock.expired, 'clock does not run during deployment');
}

section('tiebreakers & sudden death');
{
  const s = mkMatch(); placeRows(s);
  s.sides[0].stats.answered = 4; s.sides[0].stats.correct = 3;
  s.sides[1].stats.answered = 2; s.sides[1].stats.correct = 1;
  let d = MS.decideTiebreak(s); eq(d.reason, 'accuracy', 'accuracy tiebreak'); eq(d.winner, 0, '75% beats 50%');
  s.sides[1].stats.answered = 0; s.sides[1].stats.correct = 0;
  d = MS.decideTiebreak(s); eq(d.winner, 0, 'side with zero answers does not qualify');
  s.sides[0].stats.answered = 0; s.sides[0].stats.correct = 0;
  d = MS.decideTiebreak(s); eq(d.winner, null, 'nobody qualifies -> tie');
  s.sides[0].stats = Object.assign(s.sides[0].stats, { answered: 2, correct: 1 }); s.sides[1].stats = Object.assign(s.sides[1].stats, { answered: 4, correct: 2 });
  d = MS.decideTiebreak(s); eq(d.winner, null, 'equal accuracy -> tie');
  s.sides[1].fleet[0].dmg[0] = true;
  d = MS.decideTiebreak(s); eq(d.reason, 'health', 'health first'); eq(d.winner, 0, 'more health wins');
  s.sides[1].fleet[0].dmg[0] = false;
  // sudden death
  s.phase = 'pass'; MS.endMatchEarly(s);
  eq(s.phase, 'sdPass', 'sudden death starts');
  MS.sdReady(s); eq(s.phase, 'sdQuestion', 'sd question');
  const q1 = MS.qById(s.sd.q.id); eq(q1.cat, 'calc', 'sd uses calculation');
  MS.sdSubmit(s, q1.kind === 'num' ? String(q1.answer) : 0); MS.sdContinue(s);
  MS.sdReady(s); const q2 = MS.qById(s.sd.q.id);
  MS.sdSubmit(s, q2.kind === 'num' ? String(q2.answer) : 0); MS.sdContinue(s);
  eq(s.phase, 'sdPass', 'both correct -> another round'); eq(s.sd.round, 2, 'round 2');
  MS.sdReady(s); const q3 = MS.qById(s.sd.q.id); MS.sdSubmit(s, q3.kind === 'num' ? String(q3.answer) : 0); MS.sdContinue(s);
  MS.sdReady(s); MS.sdSubmit(s, null, true); MS.sdContinue(s);
  eq(s.phase, 'gameover', 'decided'); eq(s.result.winner, s.first, 'correct side wins'); eq(s.result.reason, 'suddenDeath', 'reason');
}

section('save / restore round trip');
{
  const s = mkMatch({ events: true }); placeRows(s);
  playTurn(s, true); playTurn(s, true);
  MS.beginTurn(s); while (s.turn.step === 'queue') { const it = s.turn.queue[0]; if (it.kind === 'offer') MS.offerDecline(s); else MS.queueAck(s); }
  MS.chooseType(s, 'tactical');
  const json = JSON.stringify(s);
  const r = JSON.parse(json);
  eq(JSON.stringify(r), json, 'state is JSON-stable');
  eq(r.turn.step, 'question', 'restored mid-question');
  const resp = correctResp(r);
  eq(MS.submitAnswer(r, resp).correct, true, 'restored state answers correctly');
  MS.continueFeedback(r);
  eq(r.turn.step === 'action' || r.turn.step === 'queue', true, 'flow continues after restore');
}

section('rematch alternates first turn');
{
  const s = mkMatch({ firstTurn: 'coin' }); placeRows(s);
  const f = s.first;
  const s2 = MS.newMatch(MS.rematchConfig(s)); placeRows(s2);
  eq(s2.first, 1 - f, 'rematch alternates');
  eq(s2.rematch, 1, 'rematch count');
  eq(s2.teams[0].name, 'Alpha', 'teams kept');
}

section('question pools do not repeat until exhausted');
{
  const s = mkMatch();
  ['standard', 'tactical', 'calc'].forEach(pool => {
    const size = MS.poolIds(pool).length, seen = new Set();
    for (let i = 0; i < size; i++) seen.add(MS.drawQuestion(s, pool));
    eq(seen.size, size, pool + ' pool: no repeats in first cycle');
    const nxt = MS.drawQuestion(s, pool);
    ok(MS.poolIds(pool).includes(nxt), pool + ' pool reshuffles after exhaustion');
  });
  const s2 = mkMatch();
  const used = [];
  for (let i = 0; i < 8; i++) used.push(MS.drawQuestion(s2, 'calc', 'dividend'));
  ok(used.every(id => (MS.qById(id).tags || []).includes('dividend')), 'tagged draws respect tag');
}

section('simulated full matches (all formats)');
{
  let games = 0, finished = 0, totalTurns = 0, maxTurns = 0, reasons = {};
  const configs = [[7, 'quick'], [8, 'standard'], [10, 'standard'], [7, 'standard']];
  for (const [n, ft] of configs) for (const ev of [false, true]) for (const mode of [1, 2, 3]) for (let g = 0; g < 6; g++) {
    games++;
    const s = MS.newMatch({ mode, teams: [{ name: 'A', members: Array(mode).fill('x') }, { name: 'B', members: Array(mode).fill('y') }],
      settings: { grid: n, fleet: ft, matchMin: g % 2 ? 0 : 20, events: ev, firstTurn: 'coin', timers: { on: true, vocab: 25, scenario: 45, calc: 60, target: 45 } } });
    [0, 1].forEach(i => { s.phase = 'place'; s.placeSide = i; MS.confirmPlacement(s, i, MS.randomizeFleet(MS.clone(s.sides[i].fleet), n)); });
    let guard = 0;
    while (s.phase !== 'gameover' && guard++ < 2000) {
      if (s.phase === 'pass') { MS.tick(s, 20000); if (s.phase !== 'pass') continue; MS.beginTurn(s); }
      if (s.phase === 'sdPass') {
        MS.sdReady(s); const q = MS.qById(s.sd.q.id);
        ok(MS.sdSubmit(s, null, false).invalid, 'blank sudden-death answer is refused unless time ran out');
        const r = Math.random();
        if (r < 0.45) MS.sdSubmit(s, q.kind === 'num' ? String(q.answer) : 0, false);
        else if (r < 0.75) MS.sdSubmit(s, q.kind === 'num' ? String(q.answer + 1000) : 1, false);
        else MS.sdSubmit(s, null, true);
        ok(MS.sdContinue(s) !== false, 'sudden-death continue');
        continue;
      }
      if (s.phase !== 'turn') break;
      const t = s.turn;
      let steps = 0;
      while (s.phase === 'turn' && t.step !== 'done' && steps++ < 60) {
        if (t.step === 'queue') {
          const it = t.queue[0];
          if (it.kind === 'offer') { if (Math.random() < 0.6) { MS.offerAccept(s); MS.submitAnswer(s, Math.random() < 0.6 ? correctResp(s) : wrongResp(s)); MS.continueFeedback(s); } else MS.offerDecline(s); }
          else if (it.kind === 'milestone') { const o = MS.milestoneOptions(s, t.side).filter(x => x.ok); MS.chooseMilestone(s, o[Math.floor(Math.random() * o.length)].id); }
          else MS.queueAck(s);
        } else if (t.step === 'choose') {
          if (Math.random() < 0.2) MS.armShield(s);
          if (MS.canRepair(s) && Math.random() < 0.5) { MS.setMode(s, 'repair'); const rc = MS.repairableCells(s, t.side)[0]; ok(MS.repairAt(s, rc[0], rc[1]), 'sim repair'); }
          if (t.freeScan && Math.random() < 0.5) { MS.setMode(s, 'radar-free'); MS.setRadarSel(s, Math.floor(Math.random() * n), Math.floor(Math.random() * n)); MS.radarScan(s); }
          MS.chooseType(s, ['standard', 'tactical', 'double'][Math.floor(Math.random() * 3)]);
          if (Math.random() < 0.15) { MS.submitAnswer(s, null, true); } else MS.submitAnswer(s, Math.random() < 0.65 ? correctResp(s) : wrongResp(s));
          MS.continueFeedback(s);
        } else if (t.step === 'action') {
          if (t.radarOK && Math.random() < 0.3) { MS.setMode(s, 'radar'); MS.setRadarSel(s, Math.floor(Math.random() * n), Math.floor(Math.random() * n)); ok(MS.radarScan(s), 'sim radar'); continue; }
          if (Math.random() < 0.1) { MS.autoTarget(s); continue; }
          const lt = MS.shuffle(MS.legalTargets(s, t.side));
          const need = MS.targetsNeeded(s);
          for (let i = 0; i < need; i++) MS.toggleTarget(s, lt[i][0], lt[i][1]);
          const res = MS.fire(s);
          ok(res && res.length >= 1, 'sim fire');
        } else if (t.step === 'question' || t.step === 'feedback') { ok(false, 'stuck in ' + t.step); break; }
      }
      if (s.phase === 'turn') {
        // invariants
        [0, 1].forEach(i => {
          const side = s.sides[i], h = MS.health(side);
          let dmg = 0; side.fleet.forEach(a => { dmg += a.dmg.filter(Boolean).length; ok(a.sunk === a.dmg.every(Boolean), 'sunk flag consistent'); });
          eq(h.intact + dmg, h.total, 'health accounting');
          side.fleet.forEach(a => MS.cellsOf(a).forEach(([r, c], k) => { const m = side.marks[r + ',' + c]; if (a.dmg[k]) eq(m, 'hit', 'damaged segment marked hit'); else ok(m !== 'hit' && m !== 'miss', 'intact segment not marked hit/miss'); }));
          Object.keys(side.marks).forEach(key => { if (side.marks[key] === 'miss') { const [r, c] = key.split(',').map(Number); ok(!MS.assetAt(side, r, c), 'miss mark on empty water'); } });
        });
        MS.endTurn(s);
      }
      if (s.phase === 'turn' && s.turn.step !== 'done') break;
    }
    if (s.phase === 'gameover') finished++;
    reasons[s.result ? s.result.reason : 'unfinished'] = (reasons[s.result ? s.result.reason : 'unfinished'] || 0) + 1;
    totalTurns += s.turnNo; maxTurns = Math.max(maxTurns, s.turnNo);
    if (s.result && s.result.reason === 'fleet') ok(s.sides[1 - s.result.winner].fleet.every(a => a.sunk), 'fleet win means every enemy asset sunk');
    if (s.result && s.clock.limit && s.result.reason !== 'fleet') eq(s.sides[0].turns, s.sides[1].turns, 'time-limit results give equal turns');
  }
  eq(finished, games, `all ${games} simulated matches finished`);
  console.log(`  ${games} matches · avg ${Math.round(totalTurns / games)} turns · max ${maxTurns} · outcomes`, reasons);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log(failures.slice(0, 40).join('\n')); process.exit(1); }
