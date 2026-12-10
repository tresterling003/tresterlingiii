// Stacked: all the money math. Pure functions, no DOM, so it can be tested in Node.
// Dates are local calendar days written as 'YYYY-MM-DD'.

export const PPY = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
export const FREQ_LABEL = { weekly: 'every week', biweekly: 'every 2 weeks', semimonthly: 'twice a month', monthly: 'once a month' };

// IRS limits (2026: IR-2025-111 / Rev. Proc. 2025-19; 2027: IR-2026-136 / Rev. Proc. 2026-24)
export const LIMITS = {
  2026: { k401: 24500, ira: 7500, hsaSelf: 4400, hsaFamily: 8750 },
  2027: { k401: 25500, ira: 7500, hsaSelf: 4500, hsaFamily: 9000 },
};
export function limitsFor(year) {
  const years = Object.keys(LIMITS).map(Number).sort((a, b) => a - b);
  const y = years.filter(v => v <= year).pop() ?? years[0];
  return { year: y, ...LIMITS[y] };
}

/* ---------------- dates ---------------- */

const pad = n => String(n).padStart(2, '0');
export function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(s, n) { const d = parseYmd(s); return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); }
export function addMonths(s, n) {
  const d = parseYmd(s);
  const y = d.getFullYear(), m = d.getMonth() + n;
  return ymd(new Date(y, m, Math.min(d.getDate(), daysInMonth(y, m))));
}
export function daysBetween(a, b) { return Math.round((parseYmd(b) - parseYmd(a)) / 86400000); }
export function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
export function monthKey(s) { return s.slice(0, 7); }

/* ---------------- pay periods ---------------- */

// Paydays that fall in the months around `s` (for twice-a-month and monthly pay).
function monthlyCandidates(pay, s) {
  const d = parseYmd(s);
  const out = [];
  for (let k = -2; k <= 2; k++) {
    const y = new Date(d.getFullYear(), d.getMonth() + k, 1).getFullYear();
    const m = new Date(d.getFullYear(), d.getMonth() + k, 1).getMonth();
    const last = daysInMonth(y, m);
    let days;
    if (pay.freq === 'semimonthly') days = pay.semi === 'end' ? [15, last] : [1, 15];
    else days = [Math.min(parseYmd(pay.anchor).getDate(), last)];
    for (const day of days) out.push(ymd(new Date(y, m, day)));
  }
  return out.sort();
}

// The pay period that contains day `s`: start = last payday on or before s, end = next payday.
export function periodFor(pay, s) {
  let start, end;
  if (pay.freq === 'weekly' || pay.freq === 'biweekly') {
    const step = pay.freq === 'weekly' ? 7 : 14;
    const k = Math.floor(daysBetween(pay.anchor, s) / step);
    start = addDays(pay.anchor, k * step);
    end = addDays(start, step);
  } else {
    const c = monthlyCandidates(pay, s);
    start = c.filter(x => x <= s).pop();
    end = c.find(x => x > s);
  }
  const days = daysBetween(start, end);
  return { start, end, days, daysLeft: daysBetween(s, end), dayIndex: daysBetween(start, s) };
}
export function prevPeriod(pay, period) { return periodFor(pay, addDays(period.start, -1)); }
export function nextPeriod(pay, period) { return periodFor(pay, period.end); }

// Paydays p with from <= p <= to.
export function paydaysBetween(pay, from, to) {
  const out = [];
  let p = periodFor(pay, from);
  let day = p.start < from ? p.end : p.start;
  for (let i = 0; i < 800 && day <= to; i++) { out.push(day); day = periodFor(pay, day).end; }
  return out;
}

export const perCheck = (monthly, freq) => (Number(monthly) || 0) * 12 / PPY[freq];
export const perMonth = (amount, freq) => (Number(amount) || 0) * PPY[freq] / 12;

/* ---------------- take-home calculator ---------------- */

export function takeHome({ mode, rate, hours, salary, taxPct, freq }) {
  const yearly = mode === 'salary' ? Number(salary) || 0 : (Number(rate) || 0) * (Number(hours) || 0) * 52;
  const net = yearly * (1 - (Number(taxPct) || 0) / 100);
  return { grossYear: yearly, perCheck: net / PPY[freq], perMonth: net / 12 };
}

// What an hour of your work pays, after tax (used to price things in hours).
export function hourlyNet(state) {
  const yearNet = (state.pay.amount || 0) * PPY[state.pay.freq];
  const hours = (state.pay.hoursPerWeek || 40) * 52;
  return hours > 0 ? yearNet / hours : 0;
}

/* ---------------- envelopes ---------------- */

export const DEFAULT_ENVELOPES = [
  { id: 'groceries', name: 'Groceries', emoji: '🛒', monthly: 0, want: false, jail: false },
  { id: 'gas', name: 'Gas & rides', emoji: '⛽', monthly: 0, want: false, jail: false },
  { id: 'food', name: 'Eating out & fast food', emoji: '🍔', monthly: 0, want: true, jail: false },
  { id: 'fun', name: 'Fun & shopping', emoji: '🛍️', monthly: 0, want: true, jail: true },
  { id: 'gifts', name: 'Gifts', emoji: '🎁', monthly: 0, want: true, jail: true },
];

const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
export const round2 = n => Math.round(n * 100) / 100;

// The envelope that absorbs carry-over debt and penalties: fun money.
export function funEnvelopeId(state) {
  return (state.envelopes.find(e => e.id === 'fun') || state.envelopes.find(e => e.want) || state.envelopes[0] || {}).id;
}

const inPeriod = (day, p) => day >= p.start && day < p.end;

function periodRaw(state, period, carryIn, halved) {
  const funId = funEnvelopeId(state);
  const tx = state.tx.filter(t => inPeriod(t.day, period));
  const pen = state.penalties.filter(p => inPeriod(p.day, period));
  const strikes = pen.length;
  let carryLeft = carryIn;
  const envs = state.envelopes.map(env => {
    let base = perCheck(env.monthly, state.pay.freq);
    let allowance = base;
    let cut = 0, carryUsed = 0;
    if (env.id === funId) {
      if (halved) { cut = base / 2; allowance -= cut; }
      carryUsed = Math.min(allowance, carryLeft);
      allowance -= carryUsed;
      carryLeft -= carryUsed;
    }
    const spent = sum(tx.filter(t => t.env === env.id), t => t.amount);
    const penalties = env.id === funId ? sum(pen, p => p.amount) : 0;
    const left = allowance - spent - penalties;
    return { env, base, cut, carryUsed, allowance, spent, penalties, left };
  });
  const overspend = sum(envs, e => Math.max(0, -e.left));
  return { period, envs, strikes, carryOut: overspend + carryLeft };
}

// Walks every pay period since the plan started, carrying overspending forward into fun money
// and halving fun money after a pay period with too many strikes. Returns the period holding `today`.
export function ledger(state, today) {
  const pay = state.pay;
  let p = periodFor(pay, state.startedAt && state.startedAt < today ? state.startedAt : today);
  const target = periodFor(pay, today);
  let carry = 0, halved = false, prev = null;
  for (let i = 0; i < 400; i++) {
    const r = periodRaw(state, p, carry, halved);
    if (p.start === target.start) return { ...r, carryIn: carry, halved, prev, period: { ...target } };
    carry = r.carryOut;
    halved = state.rules.strikes > 0 && r.strikes >= state.rules.strikes;
    prev = r;
    p = nextPeriod(pay, p);
  }
  return { ...periodRaw(state, target, 0, false), carryIn: 0, halved: false, prev: null, period: target };
}

export function envLevel(e) {
  if (e.left < -0.005) return 'over';
  if (e.left <= 0.005) return e.allowance > 0 || e.spent > 0 ? 'out' : 'none';
  if (e.allowance > 0 && e.left / e.allowance < 0.25) return 'low';
  return 'ok';
}

// Daily number: what's left of the flexible money, spread over the days to payday.
export function safeToSpend(state, today) {
  const L = ledger(state, today);
  const { period } = L;
  const funId = funEnvelopeId(state);
  const total = sum(L.envs, e => e.allowance);
  const txP = state.tx.filter(t => inPeriod(t.day, period));
  const penP = state.penalties.filter(p => inPeriod(p.day, period));
  const before = sum(txP.filter(t => t.day < today), t => t.amount) + sum(penP.filter(p => p.day < today), p => p.amount);
  const todaySpent = sum(txP.filter(t => t.day === today), t => t.amount) + sum(penP.filter(p => p.day === today), p => p.amount);
  const daysLeft = Math.max(1, period.daysLeft);
  const todayBudget = Math.max(0, total - before) / daysLeft;
  const fun = L.envs.find(e => e.env.id === funId);
  const wantsLeft = sum(L.envs.filter(e => e.env.want), e => Math.max(0, e.left));
  return {
    ledger: L, period, total, daysLeft,
    todayBudget, leftToday: todayBudget - todaySpent, todaySpent,
    periodLeft: total - before - todaySpent,
    funLeft: fun ? fun.left : 0, wantsLeft,
  };
}

/* ---------------- rules ---------------- */

// What happens if you spend `amount` from envelope `envId` today.
export function checkSpend(state, envId, amount, today) {
  const L = ledger(state, today);
  const e = L.envs.find(x => x.env.id === envId);
  if (!e) return { verdict: 'ok', left: 0, after: 0, over: 0 };
  const left = e.left, after = left - amount, over = Math.max(0, amount - Math.max(0, left));
  if (!e.env.want) return { verdict: over > 0 ? 'need-over' : 'ok', left, after, over, env: e.env };
  if (left <= 0.005) return { verdict: 'locked', left, after, over: amount, env: e.env };
  if (amount > left + 0.005) return { verdict: 'over', left, after, over, env: e.env };
  if (e.env.jail && amount >= (state.rules.jailOver || 0)) return { verdict: 'jail', left, after, over: 0, env: e.env };
  return { verdict: 'ok', left, after, over: 0, env: e.env };
}

export function penaltyFor(state, over) {
  const r = state.rules;
  if (r.penaltyMode === 'off') return 0;
  if (r.penaltyMode === 'overage' && over > 0) return round2(Math.max(5, over));
  return Number(r.penaltyAmount) || 0;
}

export function strikesThisPeriod(state, today) {
  const p = periodFor(state.pay, today);
  return state.penalties.filter(x => inPeriod(x.day, p)).length;
}

/* ---------------- the plan ---------------- */

export function essentialsMonthly(state) {
  return sum(state.bills, b => b.amount) + sum(state.envelopes.filter(e => !e.want), e => e.monthly);
}

export function buildPlan(state, today) {
  const f = state.pay.freq;
  const income = Number(state.pay.amount) || 0;
  const billsM = sum(state.bills, b => b.amount);
  const everyM = sum(state.envelopes, e => e.monthly);
  const wantsM = sum(state.envelopes.filter(e => e.want), e => e.monthly);
  const bills = perCheck(billsM, f), every = perCheck(everyM, f), wants = perCheck(wantsM, f);
  const period = periodFor(state.pay, today);
  const done = state.paydays?.[period.start]?.save;
  const goal = state.goal;
  const needed = Math.max(0, (Number(goal.target) || 0) - (Number(state.savings.balance) || 0));
  const from = done ? period.end : period.start;
  const checks = goal.date ? paydaysBetween(state.pay, from, addDays(goal.date, -1)).length : 0;
  const goalPer = needed <= 0 ? 0 : checks > 0 ? needed / checks : needed;
  const available = income - bills - every;
  const save = Math.max(0, Math.min(goalPer, available));
  const short = Math.max(0, goalPer - save);
  const extra = Math.max(0, available - save);
  const step = ladder(state).find(s => s.status === 'now');
  const extraTo = step && ['starter', 'full'].includes(step.id) ? 'savings' : step && step.id === 'debt' ? 'debt' : 'invest';
  return {
    income, bills, every, wants, needs: every - wants, billsM, everyM, available,
    goalPer, save, short, extra, extraTo, checks, needed,
    incomeM: perMonth(income, f), ok: available >= 0 && short < 0.5,
  };
}

// If the goal doesn't fit, cut wants (biggest first, at most half of each) to close the gap.
export function suggestCuts(state, plan) {
  let gapM = perMonth(plan.short + Math.max(0, -plan.available), state.pay.freq);
  const cuts = [];
  for (const e of [...state.envelopes].filter(e => e.want).sort((a, b) => b.monthly - a.monthly)) {
    if (gapM <= 0.5) break;
    const c = Math.min(gapM, Math.floor(e.monthly / 2));
    if (c >= 1) { cuts.push({ id: e.id, name: e.name, cut: c, to: e.monthly - c }); gapM -= c; }
  }
  return { cuts, stillShortM: Math.max(0, gapM) };
}

// The earliest goal date that fits what's left over each paycheck.
export function feasibleGoalDate(state, plan, today) {
  if (plan.available <= 0 || plan.needed <= 0) return null;
  const checks = Math.ceil(plan.needed / plan.available);
  let day = periodFor(state.pay, today).end;
  for (let i = 1; i < checks; i++) day = periodFor(state.pay, day).end;
  return addDays(day, 1);
}

// Suggested monthly envelopes from what's left after bills.
export function suggestEnvelopes(incomeM, billsM) {
  const left = Math.max(0, incomeM - billsM);
  const saveFirst = Math.min(incomeM * 0.2, left / 3);
  const pool = Math.max(0, left - saveFirst);
  const split = { groceries: 0.33, gas: 0.2, food: 0.15, fun: 0.2, gifts: 0.12 };
  const out = {};
  for (const [k, v] of Object.entries(split)) out[k] = Math.floor(pool * v / 5) * 5;
  return out;
}

/* ---------------- investing ladder ---------------- */

export function ladder(state) {
  const s = state.savings.balance || 0;
  const inv = state.invest || {};
  const essentials = essentialsMonthly(state);
  const fullTarget = Math.max(1000, Math.round(essentials * 3 / 50) * 50);
  const debt = Number(inv.debt) || 0, apr = Number(inv.debtApr) || 0;
  const highDebt = debt > 0 && apr >= 8;
  const steps = [
    { id: 'starter', title: '$1,000 starter emergency fund', target: 1000, have: s, done: s >= 1000 },
    { id: 'match', title: 'Get your full 401(k) match', done: inv.k401 === 'match' ? !!inv.gettingMatch : true, skip: inv.k401 !== 'match' },
    { id: 'debt', title: 'Pay off high-interest debt', target: debt, have: 0, done: !highDebt },
    { id: 'full', title: `Full emergency fund (3 months ≈ $${fullTarget.toLocaleString()})`, target: fullTarget, have: s, done: s >= fullTarget },
    { id: 'roth', title: 'Open and fund a Roth IRA', done: !!inv.rothFunded },
    { id: 'more', title: 'Save 15% for retirement (401(k), HSA)', done: !!inv.fifteen },
    { id: 'brokerage', title: 'Invest extra in a brokerage account', done: false },
  ];
  let found = false;
  for (const st of steps) {
    if (st.skip && st.id === 'match') { st.status = 'skip'; continue; }
    if (st.done) st.status = 'done';
    else if (!found) { st.status = 'now'; found = true; }
    else st.status = 'next';
  }
  return steps;
}

/* ---------------- growth ---------------- */

export function growth({ start = 0, monthly = 0, years = 10, rate = 7 }) {
  const r = rate / 100 / 12;
  let value = Number(start) || 0, contributed = value;
  const rows = [{ year: 0, value, contributed }];
  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) { value = value * (1 + r) + (Number(monthly) || 0); contributed += Number(monthly) || 0; }
    rows.push({ year: y, value, contributed });
  }
  const last = rows[rows.length - 1];
  return { rows, value: last.value, contributed: last.contributed, earned: last.value - last.contributed, monthlyIncome: last.value * 0.04 / 12 };
}

/* ---------------- to-dos ---------------- */

export function billDueDate(bill, monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  return ymd(new Date(y, m - 1, Math.min(bill.due, daysInMonth(y, m - 1))));
}

export function paydaySteps(state, today) {
  const L = ledger(state, today);
  const plan = buildPlan(state, today);
  const period = L.period;
  const funCard = L.envs.filter(e => e.env.want).reduce((a, e) => a + Math.max(0, e.allowance), 0);
  const billsDue = state.bills.filter(b => b.due).map(b => {
    let due = billDueDate(b, monthKey(period.start));
    if (due < period.start) due = billDueDate(b, monthKey(addMonths(period.start, 1)));
    return { ...b, dueDate: due };
  }).filter(b => b.dueDate < period.end);
  const sweep = L.prev ? L.prev.envs.reduce((a, e) => a + Math.max(0, e.left), 0) : 0;
  const done = state.paydays?.[period.start] || {};
  const steps = [];
  const add = (id, amount, title, detail) => {
    const rec = Number(done[id]);
    const a = done[id] ? rec : amount;
    if (a > 0.5 || done[id]) steps.push({ id, amount: a, title: title(a), detail, done: !!done[id] });
  };
  add('bills', plan.bills, a => `Set aside $${fmt0(a)} for bills`, billsDue.length ? 'Due before next payday: ' + billsDue.map(b => `${b.name} $${fmt0(b.amount)}`).join(', ') : 'Leave it in your main account for bills.');
  add('save', plan.save, a => `Move $${fmt0(a)} to savings`, 'Do this first, before you spend anything. That\'s how you hit your goal.');
  add('fun', funCard, a => `Put $${fmt0(a)} on your spending card`, L.carryIn > 0 || L.halved ? `Smaller this time: ${L.carryIn > 0 ? `$${fmt0(L.carryIn)} pays back last period's overspending` : ''}${L.carryIn > 0 && L.halved ? ' and ' : ''}${L.halved ? 'fun money is cut in half for 3 strikes' : ''}.` : 'Fun, eating out and gifts. When it\'s gone, you\'re done until payday.');
  const extraTo = done.extraTo || plan.extraTo;
  const dest = extraTo === 'savings' ? 'your emergency fund (savings)' : extraTo === 'debt' ? 'your credit card debt' : 'your Roth IRA / investing';
  add('extra', plan.extra, a => `Send $${fmt0(a)} extra to ${dest}`, 'Every dollar gets a job. This is your next step on the Invest tab.');
  add('sweep', sweep, a => `Sweep $${fmt0(a)} you didn't spend last time to savings`, 'Leftovers don\'t roll over into more spending.');
  return { period, steps, billsDue, extraTo };
}

export function todos(state, today, nowIso) {
  const out = [];
  const pd = paydaySteps(state, today);
  const open = pd.steps.filter(s => !s.done);
  if (open.length) out.push({ kind: 'payday', priority: 0, title: pd.period.start === today ? 'It\'s payday. Do your money moves' : 'Finish your payday money moves', detail: `${open.length} step${open.length > 1 ? 's' : ''} left` });
  for (const p of state.penalties.filter(p => !p.done && p.amount > 0)) out.push({ kind: 'penalty', id: p.id, priority: 1, title: `Penalty owed: move $${fmt2(p.amount)}`, detail: p.reason });
  for (const j of state.jail.filter(j => j.status === 'jailed' && j.until <= nowIso)) out.push({ kind: 'jail', id: j.id, priority: 2, title: `Decide: ${j.name} ($${fmt2(j.price)})`, detail: 'Its jail time is up. Still want it?' });
  const mk = monthKey(today);
  for (const b of state.bills.filter(b => b.due && b.amount > 0)) {
    const due = billDueDate(b, mk);
    const paid = b.paid?.[mk];
    const d = daysBetween(today, due);
    if (state.startedAt && due < state.startedAt) continue; // due before you started using Stacked: assume it's handled
    if (!paid && d <= 5) out.push({ kind: 'bill', id: b.id, priority: d < 0 ? 1 : 3, title: `${b.name} $${fmt0(b.amount)} ${d < 0 ? `was due ${-d} day${d === -1 ? '' : 's'} ago` : d === 0 ? 'is due today' : `due in ${d} day${d === 1 ? '' : 's'}`}`, detail: 'Tap when it\'s paid' });
  }
  return out.sort((a, b) => a.priority - b.priority);
}

/* ---------------- calendar reminders (.ics) ---------------- */

function icsEscape(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function icsFold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 74) return line;
  const out = []; let cur = ''; let curLen = 0;
  for (const ch of line) {
    const l = new TextEncoder().encode(ch).length;
    if (curLen + l > (out.length ? 73 : 74)) { out.push(cur); cur = ''; curLen = 0; }
    cur += ch; curLen += l;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const icsDate = s => s.replace(/-/g, '');
const icsDT = (s, hhmm) => `${icsDate(s)}T${hhmm.replace(':', '')}00`;

export function buildICS(state, today, nowIso) {
  const plan = buildPlan(state, today);
  const stamp = nowIso.replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stacked//Money Coach//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Stacked money reminders'];
  const ev = ({ uid, start, end, allDay, rrule, title, desc, alarm }) => {
    lines.push('BEGIN:VEVENT', `UID:${uid}@stacked.app`, `DTSTAMP:${stamp}`);
    if (allDay) lines.push(`DTSTART;VALUE=DATE:${icsDate(start)}`, `DTEND;VALUE=DATE:${icsDate(addDays(start, 1))}`);
    else lines.push(`DTSTART:${start}`, `DTEND:${end}`);
    if (rrule) lines.push(`RRULE:${rrule}`);
    lines.push(`SUMMARY:${icsEscape(title)}`);
    if (desc) lines.push(`DESCRIPTION:${icsEscape(desc)}`);
    if (alarm !== undefined) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(title)}`, `TRIGGER:${alarm}`, 'END:VALARM');
    lines.push('END:VEVENT');
  };
  const pay = state.pay;
  const next = periodFor(pay, today).end;
  const first = periodFor(pay, today).start === today ? today : next;
  let rrule;
  if (pay.freq === 'weekly') rrule = 'FREQ=WEEKLY';
  else if (pay.freq === 'biweekly') rrule = 'FREQ=WEEKLY;INTERVAL=2';
  else if (pay.freq === 'semimonthly') rrule = pay.semi === 'end' ? 'FREQ=MONTHLY;BYMONTHDAY=15,-1' : 'FREQ=MONTHLY;BYMONTHDAY=1,15';
  else { const d = parseYmd(pay.anchor).getDate(); rrule = `FREQ=MONTHLY;BYMONTHDAY=${d >= 29 ? -1 : d}`; }
  const moves = [];
  if (plan.save > 0) moves.push(`1. Move $${fmt0(plan.save)} to savings FIRST`);
  if (plan.wants > 0) moves.push(`${moves.length + 1}. Put your fun money on your spending card (open Stacked for the exact amount)`);
  if (plan.extra >= 1) moves.push(`${moves.length + 1}. Send $${fmt0(plan.extra)} extra to ${plan.extraTo === 'savings' ? 'your emergency fund' : plan.extraTo === 'debt' ? 'your card debt' : 'your Roth IRA'}`);
  ev({ uid: 'payday', start: icsDT(first, '09:00'), end: icsDT(first, '09:15'), rrule, title: '💰 Payday: do your money moves in Stacked', desc: moves.join('\n') + '\nOpen Stacked and check off each step.', alarm: 'PT0M' });
  for (const b of state.bills.filter(b => b.due && b.amount > 0)) {
    let due = billDueDate(b, monthKey(today));
    if (due < today) due = billDueDate(b, monthKey(addMonths(today, 1)));
    ev({ uid: `bill-${b.id}`, start: icsDT(due, '10:00'), end: icsDT(due, '10:15'), rrule: `FREQ=MONTHLY;BYMONTHDAY=${b.due >= 29 ? -1 : b.due}`, title: `🧾 ${b.name} due ($${fmt0(b.amount)})`, desc: 'Pay it, then mark it paid in Stacked.', alarm: '-P1D' });
  }
  const t = state.reminders?.daily || '20:30';
  const [hh, mm] = t.split(':').map(Number);
  const endT = `${pad(hh)}:${pad(Math.min(59, mm + 5))}`;
  ev({ uid: 'daily-log', start: icsDT(today, t), end: icsDT(today, endT), rrule: 'FREQ=DAILY', title: '✍️ Log today\'s spending (30 sec)', desc: 'Open Stacked and log anything you bought today. Check your safe-to-spend for tomorrow.', alarm: 'PT0M' });
  const sun = addDays(today, (7 - parseYmd(today).getDay()) % 7);
  ev({ uid: 'weekly-review', start: icsDT(sun, '18:00'), end: icsDT(sun, '18:15'), rrule: 'FREQ=WEEKLY;BYDAY=SU', title: '📊 Weekly money check-in', desc: 'How did the week go? Check your envelopes, Impulse Jail and goal progress in Stacked.', alarm: 'PT0M' });
  if (state.goal.date && state.goal.target) ev({ uid: 'goal', start: state.goal.date, allDay: true, title: `🎯 Savings goal day: $${fmt0(state.goal.target)}`, desc: 'Did you hit it? Open Stacked.' });
  for (const j of state.jail.filter(j => j.status === 'jailed' && j.until > nowIso)) {
    const d = new Date(j.until);
    const s = `${icsDate(ymd(d))}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
    const e = `${icsDate(ymd(d))}T${pad(d.getHours())}${pad(Math.min(59, d.getMinutes() + 5))}00`;
    ev({ uid: `jail-${j.id}`, start: s, end: e, title: `⛓️ Impulse Jail: decide on ${j.name}`, desc: `Jail time is up for ${j.name} ($${fmt2(j.price)}). Still want it? Decide in Stacked.`, alarm: 'PT0M' });
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

/* ---------------- formatting ---------------- */

export function fmt0(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
export function fmt2(n) {
  const v = Number(n) || 0;
  return Math.abs(v - Math.round(v)) < 0.005 ? Math.round(v).toLocaleString('en-US') : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function money(n, cents = true) { const v = Number(n) || 0; return (v < 0 ? '−$' : '$') + (cents ? fmt2(Math.abs(v)) : fmt0(Math.abs(v))); }

/* ---------------- state ---------------- */

export function freshState(today) {
  return {
    v: 1,
    onboarded: false,
    startedAt: today,
    name: '',
    pay: { freq: 'biweekly', amount: 0, anchor: today, semi: 'mid', hoursPerWeek: 40 },
    bills: [],
    envelopes: DEFAULT_ENVELOPES.map(e => ({ ...e })),
    goal: { target: 0, date: addMonths(today, 12) },
    savings: { balance: 0 },
    invest: { debt: 0, debtApr: 24, k401: 'unsure', matchPct: 0, gettingMatch: false, rothFunded: false, fifteen: false, balance: 0 },
    weak: [],
    rules: { jailOver: 20, jailHours: 48, penaltyMode: 'flat', penaltyAmount: 10, penaltyTo: 'savings', strikes: 3 },
    buddy: { name: '', phone: '', payLink: '' },
    anti: { name: '', link: '' },
    tx: [], jail: [], penalties: [], paydays: {},
    setup: {}, reminders: { daily: '20:30' },
  };
}
