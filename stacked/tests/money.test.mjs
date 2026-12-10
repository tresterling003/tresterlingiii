import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/money.js';

function base(over = {}) {
  const s = M.freshState('2026-12-01');
  s.onboarded = true;
  s.pay = { freq: 'biweekly', amount: 1200, anchor: '2026-12-04', semi: 'mid', hoursPerWeek: 40 };
  s.bills = [{ id: 'rent', name: 'Rent', amount: 900, due: 1, paid: {} }, { id: 'phone', name: 'Phone', amount: 65, due: 15, paid: {} }];
  const amounts = { groceries: 300, gas: 150, food: 120, fun: 130, gifts: 52 };
  s.envelopes.forEach(e => { e.monthly = amounts[e.id]; });
  s.goal = { target: 3000, date: '2027-12-01' };
  s.savings.balance = 400;
  return Object.assign(s, over);
}

test('date helpers', () => {
  assert.equal(M.addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(M.addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(M.daysBetween('2026-03-07', '2026-03-09'), 2); // across a DST change
});

test('biweekly periods anchor to the payday, before and after it', () => {
  const pay = { freq: 'biweekly', anchor: '2026-12-04' };
  assert.deepEqual(M.periodFor(pay, '2026-12-10'), { start: '2026-12-04', end: '2026-12-18', days: 14, daysLeft: 8, dayIndex: 6 });
  assert.equal(M.periodFor(pay, '2026-12-03').start, '2026-11-20');
  assert.equal(M.periodFor(pay, '2026-12-18').start, '2026-12-18');
});

test('twice-a-month and monthly periods', () => {
  assert.deepEqual([M.periodFor({ freq: 'semimonthly', semi: 'mid' }, '2026-12-10').start, M.periodFor({ freq: 'semimonthly', semi: 'mid' }, '2026-12-10').end], ['2026-12-01', '2026-12-15']);
  const end = M.periodFor({ freq: 'semimonthly', semi: 'end' }, '2027-02-20');
  assert.deepEqual([end.start, end.end], ['2027-02-15', '2027-02-28']);
  const mo = M.periodFor({ freq: 'monthly', anchor: '2026-01-31' }, '2027-02-10');
  assert.deepEqual([mo.start, mo.end], ['2027-01-31', '2027-02-28']);
});

test('paydaysBetween counts inclusive paydays', () => {
  const pay = { freq: 'weekly', anchor: '2026-12-04' };
  assert.deepEqual(M.paydaysBetween(pay, '2026-12-04', '2026-12-25'), ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']);
  assert.deepEqual(M.paydaysBetween(pay, '2026-12-05', '2026-12-17'), ['2026-12-11']);
});

test('take-home calculator', () => {
  const r = M.takeHome({ mode: 'hourly', rate: 15, hours: 40, taxPct: 20, freq: 'biweekly' });
  assert.equal(Math.round(r.perCheck), 960);
});

test('plan splits a paycheck and finds the goal per check', () => {
  const s = base();
  const p = M.buildPlan(s, '2026-12-10');
  assert.equal(Math.round(p.bills), Math.round(965 * 12 / 26));
  assert.ok(p.goalPer > 0 && p.goalPer < 120, `goalPer ${p.goalPer}`);
  assert.ok(p.ok);
  assert.ok(Math.abs(p.income - p.bills - p.every - p.save - p.extra) < 0.01);
});

test('plan reports a shortfall and suggests cuts', () => {
  const s = base({ goal: { target: 20000, date: '2027-12-01' } });
  const p = M.buildPlan(s, '2026-12-10');
  assert.equal(p.ok, false);
  assert.ok(p.short > 0);
  const { cuts } = M.suggestCuts(s, p);
  assert.ok(cuts.length > 0);
  assert.ok(M.feasibleGoalDate(s, p, '2026-12-10') > '2027-12-01');
});

test('safe to spend spreads what is left over the days to payday', () => {
  const s = base();
  const r = M.safeToSpend(s, '2026-12-10');
  const total = (300 + 150 + 120 + 130 + 52) * 12 / 26;
  assert.ok(Math.abs(r.total - total) < 0.01);
  assert.equal(r.daysLeft, 8);
  assert.ok(Math.abs(r.todayBudget - total / 8) < 0.01);
  s.tx.push({ id: 'a', day: '2026-12-10', env: 'food', amount: 12 });
  const r2 = M.safeToSpend(s, '2026-12-10');
  assert.ok(Math.abs(r2.leftToday - (total / 8 - 12)) < 0.01);
});

test('rules: jail, over, locked', () => {
  const s = base();
  const funPer = 130 * 12 / 26; // 60
  assert.equal(M.checkSpend(s, 'fun', 10, '2026-12-10').verdict, 'ok');
  assert.equal(M.checkSpend(s, 'fun', 25, '2026-12-10').verdict, 'jail');
  assert.equal(M.checkSpend(s, 'fun', funPer + 5, '2026-12-10').verdict, 'over');
  s.tx.push({ id: 'a', day: '2026-12-09', env: 'fun', amount: funPer });
  assert.equal(M.checkSpend(s, 'fun', 3, '2026-12-10').verdict, 'locked');
  assert.equal(M.checkSpend(s, 'groceries', 500, '2026-12-10').verdict, 'need-over');
  assert.equal(M.checkSpend(s, 'food', 30, '2026-12-10').verdict, 'ok'); // eating out never jails
});

test('overspending comes out of next period fun money', () => {
  const s = base();
  s.tx.push({ id: 'a', day: '2026-12-05', env: 'food', amount: 80 }); // food allowance ~55.38
  const now = M.ledger(s, '2026-12-10');
  const foodOver = 80 - 120 * 12 / 26;
  assert.ok(Math.abs(now.envs.find(e => e.env.id === 'food').left + foodOver) < 0.01);
  const next = M.ledger(s, '2026-12-19');
  assert.ok(Math.abs(next.carryIn - foodOver) < 0.01);
  const fun = next.envs.find(e => e.env.id === 'fun');
  assert.ok(Math.abs(fun.allowance - (130 * 12 / 26 - foodOver)) < 0.01);
});

test('three strikes halves next period fun money; penalties come out of fun', () => {
  const s = base();
  for (let i = 0; i < 3; i++) s.penalties.push({ id: 'p' + i, day: '2026-12-06', amount: 0, reason: 'x', done: true });
  const next = M.ledger(s, '2026-12-19');
  assert.equal(next.halved, true);
  assert.ok(Math.abs(next.envs.find(e => e.env.id === 'fun').allowance - 30) < 0.01);
  const s2 = base();
  s2.penalties.push({ id: 'p', day: '2026-12-06', amount: 10, reason: 'x', done: false });
  assert.ok(Math.abs(M.ledger(s2, '2026-12-10').envs.find(e => e.env.id === 'fun').left - 50) < 0.01);
});

test('penalty amounts', () => {
  const s = base();
  assert.equal(M.penaltyFor(s, 30), 10);
  s.rules.penaltyMode = 'overage';
  assert.equal(M.penaltyFor(s, 30), 30);
  assert.equal(M.penaltyFor(s, 2), 5);
  s.rules.penaltyMode = 'off';
  assert.equal(M.penaltyFor(s, 30), 0);
});

test('payday steps and to-dos', () => {
  const s = base();
  const pd = M.paydaySteps(s, '2026-12-04');
  assert.deepEqual(pd.steps.map(x => x.id).slice(0, 3), ['bills', 'save', 'fun']);
  assert.deepEqual(pd.billsDue.map(b => b.id), ['phone']);
  s.penalties.push({ id: 'p', day: '2026-12-06', amount: 10, reason: 'Bought while locked', done: false });
  s.jail.push({ id: 'j', name: 'Hoodie', price: 45, status: 'jailed', until: '2026-12-09T12:00:00.000Z' });
  const t = M.todos(s, '2026-12-14', '2026-12-14T12:00:00.000Z');
  assert.deepEqual(t.map(x => x.kind), ['payday', 'penalty', 'bill', 'jail', 'bill']); // overdue rent outranks the jail decision
  assert.match(t[2].title, /Rent \$900 was due 13 days ago/);
  s.bills[0].paid = { '2026-12': true };
  assert.deepEqual(M.todos(s, '2026-12-14', '2026-12-14T12:00:00.000Z').map(x => x.kind), ['payday', 'penalty', 'jail', 'bill']);
});

test('investing ladder picks the first unfinished step', () => {
  const s = base();
  assert.equal(M.ladder(s).find(x => x.status === 'now').id, 'starter');
  s.savings.balance = 1500;
  s.invest.debt = 2000; s.invest.debtApr = 24;
  assert.equal(M.ladder(s).find(x => x.status === 'now').id, 'debt');
  s.invest.debt = 0;
  assert.equal(M.ladder(s).find(x => x.status === 'now').id, 'full');
});

test('growth and passive income', () => {
  const g = M.growth({ start: 0, monthly: 100, years: 10, rate: 0 });
  assert.equal(g.value, 12000);
  const g2 = M.growth({ start: 1000, monthly: 0, years: 1, rate: 12 });
  assert.ok(Math.abs(g2.value - 1000 * Math.pow(1.01, 12)) < 1e-6);
  assert.ok(Math.abs(g2.monthlyIncome - g2.value * 0.04 / 12) < 1e-9);
});

test('limits by year', () => {
  assert.equal(M.limitsFor(2026).k401, 24500);
  assert.equal(M.limitsFor(2027).k401, 25500);
  assert.equal(M.limitsFor(2031).year, 2027);
  assert.equal(M.limitsFor(2027).ira, 7500);
});

test('calendar file is valid-looking iCalendar', () => {
  const s = base();
  s.jail.push({ id: 'j', name: 'Hoodie, the good one', price: 45, status: 'jailed', until: '2026-12-12T18:00:00.000Z' });
  const ics = M.buildICS(s, '2026-12-10', '2026-12-10T15:00:00.000Z');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, (ics.match(/END:VEVENT/g) || []).length);
  assert.ok(ics.includes('RRULE:FREQ=WEEKLY;INTERVAL=2'));
  assert.ok(ics.includes('DTSTART:20261218T090000'));
  assert.ok(ics.includes('RRULE:FREQ=MONTHLY;BYMONTHDAY=15'));
  assert.ok(ics.includes('Hoodie\\, the good one'));
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line);
});
