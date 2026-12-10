// Stacked: the app. Plain JS, no framework. State lives in localStorage on this device only.
import * as M from './money.js';
import * as C from './content.js';

const KEY = 'stacked:v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const today = () => M.ymd(new Date());
const nowIso = () => new Date().toISOString();
const clone = o => JSON.parse(JSON.stringify(o));
const num = v => Number(v) || 0;
const whole = n => M.money(n, false);
const usd = n => { const v = num(n); return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
const big = n => { const v = num(n); const [d, c] = Math.abs(v).toFixed(2).split('.'); return `${v < 0 ? '−' : ''}$${Number(d).toLocaleString('en-US')}<span class="cents">.${c}</span>`; };

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtDay = s => { const d = M.parseYmd(s); return `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`; };
const fmtMD = s => { const d = M.parseYmd(s); return `${MON[d.getMonth()]} ${d.getDate()}`; };
const fmtLong = s => { const d = M.parseYmd(s); return `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`; };
const fmtMonth = s => { const d = M.parseYmd(s); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
function countdown(iso) {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return 'Ready for a decision';
  const h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4);
  return h >= 48 ? `${Math.floor(h / 24)}d ${h % 24}h remaining` : h >= 1 ? `${h}h ${m}m remaining` : `${m}m remaining`;
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const holdLen = () => (state.rules.jailHours >= 168 ? '1 week' : state.rules.jailHours + ' hours');

const LOGO = '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><rect x="13" y="39" width="36" height="8" rx="2.5" fill="#4f86f7"/><rect x="17" y="28" width="36" height="8" rx="2.5" fill="#9ec1ff"/><rect x="11" y="17" width="36" height="8" rx="2.5" fill="#ffffff"/></svg>';
const I = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  home: I('<path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  hold: I('<path d="M6 3h12M6 21h12M8 3v2.5c0 1.6.8 2.7 2.2 3.6L12 10.5l1.8-1.4C15.2 8.2 16 7.1 16 5.5V3M8 21v-2.5c0-1.6.8-2.7 2.2-3.6L12 13.5l1.8 1.4c1.4.9 2.2 2 2.2 3.6V21"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  invest: I('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
  me: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  chev: I('<path d="M9 6l6 6-6 6"/>'),
  check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  x: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: I('<path d="M15 6l-6 6 6 6"/>'),
  cart: I('<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h2.6l2.3 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/>'),
  fuel: I('<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10"/><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-3-3"/>'),
  utensils: I('<path d="M5 3v8a2 2 0 0 0 4 0V3M7 13v8M17 21V3c-2 1.5-3 4-3 7v3h3"/>'),
  bag: I('<path d="M5 7h14l-1 13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>'),
  gift: I('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13M12 8C10.5 5 7 4 7 6.5S10 8 12 8zm0 0c1.5-3 5-4 5-1.5S14 8 12 8z"/>'),
  wallet: I('<path d="M3 7a2 2 0 0 1 2-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M16 13.5h2"/>'),
  bank: I('<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>'),
  alert: I('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'),
  receipt: I('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  clock: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  bulb: I('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  msg: I('<path d="M4 5h16v11H8l-4 4z"/>'),
  tag: I('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>'),
  transfer: I('<path d="M4 8h15l-3.5-3.5M20 16H5l3.5 3.5"/>'),
  target: I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  shield: I('<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/>'),
  calendar: I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  ext: I('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
};
const ENV_ICON = { groceries: 'cart', gas: 'fuel', food: 'utensils', fun: 'bag', gifts: 'gift' };
const envIcon = id => ICON[ENV_ICON[id] || 'wallet'];
const circ = (icon, tone = '') => `<span class="ico ${tone}">${ICON[icon] || icon}</span>`;

/* ---------------- state ---------------- */

function merge(fresh, saved) {
  const out = { ...fresh, ...saved };
  for (const k of ['pay', 'goal', 'savings', 'invest', 'rules', 'buddy', 'anti', 'setup', 'reminders', 'paydays']) out[k] = { ...fresh[k], ...(saved[k] || {}) };
  for (const k of ['tx', 'jail', 'penalties', 'bills', 'weak']) if (!Array.isArray(out[k])) out[k] = fresh[k];
  if (!Array.isArray(out.envelopes) || !out.envelopes.length) out.envelopes = fresh.envelopes;
  return out;
}
function load() {
  const fresh = M.freshState(today());
  try { const raw = localStorage.getItem(KEY); return raw ? merge(fresh, JSON.parse(raw)) : fresh; } catch { return fresh; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { toast('Couldn\'t save. Device storage may be full.', 'bad'); } }

let state = load();
const ui = {
  tab: 'save', sheet: null, wiz: null, showCalc: false,
  calc: { mode: 'hourly', rate: 0, hours: 40, salary: 0, taxPct: 18 },
  growth: null, habit: null,
};

function nextFriday() { const d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return M.ymd(d); }
const PRESET_BILLS = ['Rent / housing', 'Phone', 'Car payment', 'Car insurance', 'Subscriptions', 'Utilities & internet'];

const FLOWS = {
  onboard: ['welcome', 'name', 'pay', 'bills', 'everyday', 'goal', 'safety', 'weak', 'rules', 'plan'],
  edit: ['pay', 'bills', 'everyday', 'goal', 'safety', 'plan'],
  rules: ['weak', 'rules'],
};
function startWizard(mode) {
  const draft = clone(state);
  if (mode === 'onboard') {
    draft.pay.anchor = nextFriday();
    if (!draft.bills.length) draft.bills = PRESET_BILLS.map(name => ({ id: uid(), name, amount: 0, due: null, paid: {} }));
  } else if (!draft.bills.length) draft.bills.push({ id: uid(), name: '', amount: 0, due: null, paid: {} });
  ui.wiz = { mode, steps: FLOWS[mode], i: 0, draft };
}
if (!state.onboarded) startWizard('onboard');

/* ---------------- small builders ---------------- */

const dataRoot = root => (root ? ` data-root="${root}"` : '');
const moneyIn = (path, val, ph = '0', extra = '', root = '') =>
  `<label class="money"><span>$</span><input type="number" inputmode="decimal" step="any" min="0" data-bind="${path}" data-num${dataRoot(root)} value="${val ? esc(val) : ''}" placeholder="${ph}" ${extra}></label>`;
const chips = (path, opts, cur, root = '', cls = '') =>
  `<div class="chips ${cls}">${opts.map(([v, l]) => `<button type="button" class="chip ${cur === v ? 'on' : ''}" data-act="set" data-path="${path}" data-val="${esc(v)}" data-type="${typeof v}"${dataRoot(root)}>${l}</button>`).join('')}</div>`;
const bar = (pct, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></i></div>`;
const toLabel = s => s.rules.penaltyTo === 'buddy' ? (s.buddy.name || 'your accountability partner') : s.rules.penaltyTo === 'anti' ? (s.anti.name || 'your anti-charity') : 'your savings';
const facts = rows => `<dl class="facts">${rows.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

function setPath(obj, path, v) {
  const ks = path.split('.');
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = v;
}
const rootFor = r => (r === 'ui' ? ui : r === 'state' ? state : ui.wiz ? ui.wiz.draft : state);

/* ---------------- setup wizard ---------------- */

const STEP = {
  name: {
    head: () => ['Welcome', 'What\'s your first name?', 'Used only for your greeting. Optional.'],
    body: d => `<input class="in big" data-bind="name" value="${esc(d.name)}" placeholder="First name" autocomplete="given-name" maxlength="30">`,
  },
  pay: {
    head: () => ['Income', 'How do you get paid?', ''],
    body: d => {
      const p = d.pay;
      return `<div class="field"><div class="lbl">Pay frequency</div>${chips('pay.freq', [['weekly', 'Weekly'], ['biweekly', 'Every 2 weeks'], ['semimonthly', 'Twice a month'], ['monthly', 'Monthly']], p.freq, '', 'grid2')}</div>
      ${p.freq === 'semimonthly'
        ? `<div class="field"><div class="lbl">Pay dates</div>${chips('pay.semi', [['mid', '1st and 15th'], ['end', '15th and last day']], p.semi, '', 'grid2')}</div>`
        : `<div class="field"><label class="lbl" for="anchor">${p.freq === 'monthly' ? 'Next payday (same date each month)' : 'Next payday'}</label><input id="anchor" class="in" type="date" data-bind="pay.anchor" value="${esc(p.anchor)}"></div>`}
      <div class="field"><label class="lbl">Take-home pay per paycheck</label>${moneyIn('pay.amount', p.amount, '0.00')}<p class="hint">The amount deposited into your account after taxes.</p></div>
      <button class="link" data-act="toggleCalc">${ui.showCalc ? 'Hide calculator' : 'Not sure? Estimate it from your pay rate'}</button>
      ${ui.showCalc ? calcBox(d) : ''}`;
    },
  },
  bills: {
    head: () => ['Bills', 'Monthly bills', 'Rent, phone, car, subscriptions and minimum debt payments. Leave a bill at $0 to skip it.'],
    body: d => `<div class="bills">${d.bills.map((b, i) => `
        <div class="bill-row">
          <input class="in bare" data-bind="bills.${i}.name" value="${esc(b.name)}" placeholder="Bill name" aria-label="Bill name">
          <div class="bill-nums">
            ${moneyIn(`bills.${i}.amount`, b.amount, '0.00', 'aria-label="Amount per month"')}
            <label class="due"><span>Due day</span><input type="number" inputmode="numeric" min="1" max="31" data-bind="bills.${i}.due" data-num value="${b.due || ''}" placeholder="—" aria-label="Day of the month it's due"></label>
            <button class="icon-btn" data-act="rmBill" data-i="${i}" aria-label="Remove">${ICON.x}</button>
          </div>
        </div>`).join('')}
      </div>
      <button class="btn ghost wide" data-act="addBill">${ICON.plus} Add a bill</button>
      <div id="bills-total" class="summary">${billsTotal(d)}</div>`,
  },
  everyday: {
    head: () => ['Spending', 'Monthly spending', 'Your best estimate is fine. Each category is refilled every payday.'],
    body: d => `<button class="btn ghost wide" data-act="suggestEnv">Suggest amounts from my income</button>
      <div class="envs-in">${d.envelopes.map((e, i) => `
        <div class="env-in">
          <div class="env-name">${circ(envIcon(e.id))}<div><b>${esc(e.name)}</b><small id="pc-${e.id}">${pcHint(d, e)}</small></div></div>
          ${moneyIn(`envelopes.${i}.monthly`, e.monthly, '0', `aria-label="${esc(e.name)} per month"`)}
        </div>`).join('')}
      </div>
      <div id="every-sum" class="summary">${everySum(d)}</div>`,
  },
  goal: {
    head: () => ['Goal', 'Set a savings goal', 'Where do you want your savings balance to be this time next year?'],
    body: d => `${chips('goal.target', [[1000, '$1,000'], [2500, '$2,500'], [5000, '$5,000'], [10000, '$10,000']], num(d.goal.target), '', 'grid4')}
      <div class="field"><label class="lbl">Savings goal</label>${moneyIn('goal.target', d.goal.target, '5,000')}</div>
      <div class="field"><label class="lbl" for="gdate">Target date</label><input id="gdate" class="in" type="date" data-bind="goal.date" value="${esc(d.goal.date)}"></div>
      <div class="field"><label class="lbl">Current savings balance</label>${moneyIn('savings.balance', d.savings.balance, '0.00')}</div>
      <div id="goal-per" class="summary">${goalPer(d)}</div>`,
  },
  safety: {
    head: () => ['Debt & retirement', 'A few financial details', 'These decide where extra money goes on the Invest tab.'],
    body: d => {
      const v = d.invest;
      return `<div class="field"><label class="lbl">Credit card balance (total)</label>${moneyIn('invest.debt', v.debt, '0.00')}</div>
      ${num(v.debt) > 0 ? `<div class="field"><label class="lbl">Interest rate (APR)</label><label class="money"><input type="number" inputmode="decimal" data-bind="invest.debtApr" data-num value="${v.debtApr || ''}" placeholder="24"><span>%</span></label><p class="hint">Shown on your statement. Most cards charge 20–30%.</p></div>` : ''}
      <div class="field"><div class="lbl">Does your employer offer a 401(k)?</div>${chips('invest.k401', [['match', 'Yes, with a match'], ['nomatch', 'Yes, no match'], ['no', 'No'], ['unsure', 'Not sure']], v.k401, '', 'grid2')}</div>
      ${v.k401 === 'match' ? `<div class="field"><div class="lbl">Are you contributing enough to get the full match?</div>${chips('invest.gettingMatch', [[true, 'Yes'], [false, 'No / not sure']], !!v.gettingMatch, '', 'grid2')}</div>` : ''}
      ${v.k401 === 'unsure' ? '<p class="hint">Ask HR whether there is a 401(k) match. If there is, it\'s free money.</p>' : ''}
      <div class="field"><div class="lbl">Do you contribute to a Roth IRA?</div>${chips('invest.rothFunded', [[true, 'Yes'], [false, 'No']], !!v.rothFunded, '', 'grid2')}</div>
      <div class="field"><label class="lbl">Current investments (optional)</label>${moneyIn('invest.balance', v.balance, '0.00')}<p class="hint">401(k), IRA or brokerage balances combined.</p></div>`;
    },
  },
  weak: {
    head: () => ['Habits', 'Where does your money go?', 'Select all that apply. Your insights will be tailored to these.'],
    body: d => `<div class="checks pick">${C.WEAK_SPOTS.map(w => `<button class="check ${d.weak.includes(w.id) ? 'on' : ''}" data-act="toggleWeak" data-id="${w.id}"><span class="box">${ICON.check}</span><span><b>${esc(w.label)}</b></span></button>`).join('')}</div>`,
  },
  rules: {
    head: () => ['Rules', 'Spending rules', 'Stacked can\'t freeze your card, so these consequences come out of your real money.'],
    body: d => {
      const r = d.rules;
      const pen = r.penaltyMode === 'off' ? 'off' : r.penaltyMode === 'overage' ? 'overage' : 'flat' + r.penaltyAmount;
      const toHint = { savings: 'The money leaves your spending balance but still counts toward your goal.', buddy: 'Your partner keeps it. Choose someone who will actually collect.', anti: 'The strongest option: the money goes to something you would rather not support.' }[r.penaltyTo];
      return `<div class="field"><div class="lbl">Hold purchases over</div>${chips('rules.jailOver', [[10, '$10'], [20, '$20'], [50, '$50'], [100, '$100']], num(r.jailOver), '', 'grid4')}<p class="hint">Applies to fun and gift purchases.</p></div>
      <div class="field"><div class="lbl">Hold period</div>${chips('rules.jailHours', [[24, '24 hours'], [48, '48 hours'], [72, '3 days'], [168, '1 week']], num(r.jailHours), '', 'grid4')}</div>
      <div class="field"><div class="lbl">Penalty per broken rule</div>
        <div class="chips grid2">${[['flat5', '$5'], ['flat10', '$10'], ['flat20', '$20'], ['overage', 'Amount overspent'], ['off', 'No penalty']].map(([v, l]) => `<button class="chip ${pen === v ? 'on' : ''}" data-act="setPenalty" data-val="${v}">${l}</button>`).join('')}</div>
        <p class="hint">A rule is broken when you overspend a fun category, buy while spending is locked, or skip a hold.</p></div>
      ${r.penaltyMode !== 'off' ? `<div class="field"><div class="lbl">Penalty is paid to</div>${chips('rules.penaltyTo', [['savings', 'My savings'], ['buddy', 'Accountability partner'], ['anti', 'An anti-charity']], r.penaltyTo, '', 'grid3')}<p class="hint">${toHint}</p></div>` : ''}
      ${r.penaltyTo === 'anti' && r.penaltyMode !== 'off' ? `<div class="field"><label class="lbl">Anti-charity name</label><input class="in" data-bind="anti.name" value="${esc(d.anti.name)}" placeholder="e.g. a rival school's booster club"></div>
        <div class="field"><label class="lbl">Donation link</label><input class="in" type="url" inputmode="url" data-bind="anti.link" value="${esc(d.anti.link)}" placeholder="https://"></div>` : ''}
      <div class="field"><div class="lbl">Accountability partner</div>
        <div class="row2"><input class="in" data-bind="buddy.name" value="${esc(d.buddy.name)}" placeholder="Name"><input class="in" type="tel" inputmode="tel" data-bind="buddy.phone" value="${esc(d.buddy.phone)}" placeholder="Phone number"></div>
        ${r.penaltyTo === 'buddy' && r.penaltyMode !== 'off' ? `<input class="in mt" type="url" inputmode="url" data-bind="buddy.payLink" value="${esc(d.buddy.payLink)}" placeholder="Their Venmo, Cash App or PayPal.me link">` : ''}
        <p class="hint">Gets a text from you when you break a rule.</p></div>
      <div class="field"><div class="lbl">Three-strike rule</div>${chips('rules.strikes', [[3, 'On'], [0, 'Off']], num(r.strikes), '', 'grid2')}<p class="hint">Three broken rules in one pay period cuts your next fun money in half.</p></div>`;
    },
  },
  plan: {
    head: d => ['Review', 'Your paycheck plan', `How each ${whole(d.pay.amount)} paycheck is allocated.`],
    body: d => planView(d),
  },
};

function calcBox(d) {
  const c = ui.calc;
  return `<div class="calc">
    ${chips('calc.mode', [['hourly', 'Hourly'], ['salary', 'Salary']], c.mode, 'ui', 'grid2')}
    ${c.mode === 'hourly'
      ? `<div class="row2"><div class="field"><label class="lbl">Hourly rate</label>${moneyIn('calc.rate', c.rate, '15.00', '', 'ui')}</div><div class="field"><label class="lbl">Hours per week</label><input class="in" type="number" inputmode="decimal" data-root="ui" data-bind="calc.hours" data-num value="${c.hours || ''}" placeholder="40"></div></div>`
      : `<div class="field"><label class="lbl">Annual salary</label>${moneyIn('calc.salary', c.salary, '45,000', '', 'ui')}</div>`}
    <div class="field"><label class="lbl">Estimated taxes: <b id="tax-val">${c.taxPct}%</b></label><input type="range" min="5" max="35" step="1" data-root="ui" data-bind="calc.taxPct" data-num value="${c.taxPct}" aria-label="Tax percent">
      <p class="hint">Roughly 15–18% in states with no income tax (such as Texas or Florida), 20–25% elsewhere. A paystub is more accurate.</p></div>
    <div id="calc-result" class="calc-out">${calcResult(d)}</div>
  </div>`;
}
function calcResult(d) {
  const r = M.takeHome({ ...ui.calc, freq: d.pay.freq });
  return r.perCheck > 0 ? `<div><small>Estimated take-home</small><b>${usd(Math.round(r.perCheck))}</b><small>per paycheck · ${whole(r.perMonth)} per month</small></div><button class="btn sm primary" data-act="useCalc">Use</button>` : '<div class="muted">Enter your pay to see an estimate.</div>';
}
function billsTotal(d) {
  const t = d.bills.reduce((a, b) => a + num(b.amount), 0);
  return `<div class="math"><span>Monthly bills</span><b>${usd(t)}</b><span>Per paycheck</span><b>${usd(M.perCheck(t, d.pay.freq))}</b></div>`;
}
const pcHint = (d, e) => `${usd(M.perCheck(e.monthly, d.pay.freq))} per paycheck${e.jail ? ' · holds apply' : ''}`;
function everySum(d) {
  const incomeM = M.perMonth(d.pay.amount, d.pay.freq);
  const billsM = d.bills.reduce((a, b) => a + num(b.amount), 0);
  const everyM = d.envelopes.reduce((a, e) => a + num(e.monthly), 0);
  const left = incomeM - billsM - everyM;
  return `<div class="math"><span>Monthly income</span><b>${usd(incomeM)}</b><span>Bills</span><b>−${usd(billsM)}</b><span>Spending</span><b>−${usd(everyM)}</b><span class="tot">Available to save</span><b class="tot ${left < 0 ? 'neg' : 'pos'}">${usd(left)}</b></div>`;
}
function goalPer(d) {
  if (!num(d.goal.target)) return '<span class="muted">Enter a goal to see how much to save each paycheck.</span>';
  const plan = M.buildPlan(d, today());
  if (plan.needed <= 0) return 'Your current savings already meet this goal. Consider a larger one.';
  return `<div class="math"><span>Save per paycheck</span><b>${usd(Math.ceil(plan.goalPer))}</b><span>Paychecks until target date</span><b>${plan.checks}</b></div>${!plan.ok ? `<p class="warn mt">Your plan has ${usd(Math.max(0, plan.available))} available per paycheck. You can adjust this on the review step.</p>` : ''}`;
}

function planView(d) {
  const t = today();
  const plan = M.buildPlan(d, t);
  const extraName = { savings: 'Emergency fund', debt: 'Debt payoff', invest: 'Investing' }[plan.extraTo];
  const segs = [['Bills', plan.bills, 'c-bills'], ['Needs (groceries, gas)', plan.needs, 'c-needs'], ['Wants (dining, fun, gifts)', plan.wants, 'c-wants'], ['Savings goal', plan.save, 'c-save'], [extraName, plan.extra, 'c-extra']].filter(s => s[1] > 0.5);
  const total = Math.max(plan.income, segs.reduce((a, s) => a + s[1], 0)) || 1;
  let fix = '';
  if (!plan.ok) {
    const { cuts, stillShortM } = M.suggestCuts(d, plan);
    const fd = M.feasibleGoalDate(d, plan, t);
    fix = `<div class="notice amber">${circ('alert', 'amber')}<div>
      <b>${plan.available < 0 ? `Bills and spending exceed each paycheck by ${usd(-plan.available)}.` : `Reaching ${whole(d.goal.target)} by ${fmtLong(d.goal.date)} requires ${usd(plan.goalPer)} per paycheck. ${usd(plan.available)} is available.`}</b>
      <p>Choose an adjustment:</p>
      ${cuts.length ? `<button class="btn sm wide" data-act="applyCuts">Reduce ${cuts.map(c => `${esc(c.name)} by ${whole(c.cut)}/mo`).join(', ')}</button>` : ''}
      ${fd && plan.available > 0 ? `<button class="btn sm wide" data-act="applyDate" data-val="${fd}">Move target date to ${fmtMonth(fd)}</button>` : ''}
      ${stillShortM > 0.5 && plan.available < 0 ? '<p class="hint">Even with reductions this doesn\'t balance. Review your largest bills or look for additional income.</p>' : ''}
    </div></div>`;
  }
  const r = d.rules;
  return `<section class="card">
      <div class="split">${segs.map(s => `<i class="${s[2]}" style="width:${(s[1] / total * 100).toFixed(2)}%"></i>`).join('')}</div>
      <div class="legend">${segs.map(s => `<div><span class="dot ${s[2]}"></span>${s[0]}<b>${usd(s[1])}</b></div>`).join('')}</div>
    </section>
    ${fix}
    <section class="card">
      <h3>Each payday</h3>
      <ol class="steps">
        ${plan.save > 0 ? `<li>Transfer <b>${usd(plan.save)}</b> to savings first</li>` : ''}
        ${plan.wants > 0 ? `<li>Load <b>${usd(plan.wants)}</b> onto your spending card</li>` : ''}
        ${plan.extra >= 1 ? `<li>Send <b>${usd(plan.extra)}</b> to ${extraName.toLowerCase()}</li>` : ''}
        <li>Keep <b>${usd(plan.bills + plan.needs)}</b> in checking for bills and needs</li>
      </ol>
    </section>
    <section class="card">
      <h3>Your rules</h3>
      <div class="kv"><span>Hold purchases over</span><b>$${r.jailOver} for ${r.jailHours >= 168 ? '1 week' : r.jailHours + ' hours'}</b></div>
      <div class="kv"><span>When fun money reaches $0</span><b>Spending locked until payday</b></div>
      <div class="kv"><span>Penalty per broken rule</span><b>${r.penaltyMode === 'off' ? 'None' : `${r.penaltyMode === 'overage' ? 'Amount overspent' : '$' + r.penaltyAmount} to ${esc(toLabel(d))}`}</b></div>
      <div class="kv"><span>Overspending</span><b>Deducted from next fun money</b></div>
      ${num(r.strikes) ? '<div class="kv"><span>Three strikes in a pay period</span><b>Next fun money cut in half</b></div>' : ''}
    </section>`;
}

function viewWelcome() {
  return `<div class="welcome">
    <div class="welcome-top">
      <div class="brand-mark">${LOGO}</div>
      <h1>Stacked</h1>
      <p class="tagline">Your paycheck, planned.</p>
    </div>
    <ul class="features">
      <li>${circ('shield')}<div><b>No bank login</b><span>Your information stays on this device.</span></div></li>
      <li>${circ('wallet')}<div><b>A plan for every paycheck</b><span>Know what to transfer, when, and what's left to spend.</span></div></li>
      <li>${circ('hold')}<div><b>Purchase holds and real penalties</b><span>Consequences paid in real money, not points.</span></div></li>
      <li>${circ('invest')}<div><b>Investing guidance</b><span>Realistic steps toward long-term, passive income.</span></div></li>
    </ul>
    <div class="welcome-foot">
      <button class="btn white big wide" data-act="wizNext">Get started</button>
      <button class="link light" data-act="restore">Restore from a backup</button>
      <p class="fine">Setup takes about 3 minutes. Have a recent paystub handy.</p>
    </div>
  </div>`;
}

function viewWizard() {
  const w = ui.wiz, id = w.steps[w.i], d = w.draft;
  if (id === 'welcome') return viewWelcome();
  const steps = w.steps.filter(s => s !== 'welcome');
  const n = steps.indexOf(id) + 1;
  const last = w.i === w.steps.length - 1;
  const cta = last ? (w.mode === 'onboard' ? 'Create my plan' : 'Save changes') : id === 'name' && !d.name ? 'Skip' : 'Continue';
  const canBack = w.i > 0 || w.mode !== 'onboard';
  const [kicker, title, sub] = STEP[id].head(d);
  return `<div class="wiz" data-view="wiz-${id}">
    <header class="wiz-band">
      <div class="wiz-top">${canBack ? `<button class="icon-btn light" data-act="wizBack" aria-label="Back">${ICON.back}</button>` : '<span class="icon-btn"></span>'}<span class="wiz-count">Step ${n} of ${steps.length}</span>${w.mode !== 'onboard' ? `<button class="icon-btn light" data-act="wizClose" aria-label="Close">${ICON.x}</button>` : '<span class="icon-btn"></span>'}</div>
      <div class="prog"><i style="width:${(n / steps.length) * 100}%"></i></div>
      <p class="kicker">${kicker}</p><h1>${title}</h1>${sub ? `<p class="lead">${sub}</p>` : ''}
    </header>
    <div class="wiz-body">${STEP[id].body(d)}</div>
    <div class="wiz-foot"><button class="btn primary big wide" data-act="wizNext">${cta}</button></div>
  </div>`;
}

/* ---------------- main screens ---------------- */

const appbar = (title, sub = '') => `<header class="appbar"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</header>`;
const qa = (act, icon, label, extra = '') => `<button class="qa" data-act="${act}" ${extra}><span class="qa-ico">${ICON[icon]}</span><span>${label}</span></button>`;
const TODO_ICON = { payday: ['transfer', 'blue'], penalty: ['alert', 'red'], jail: ['hold', 'slate'], bill: ['receipt', 'amber'] };

function viewSave() {
  const t = today();
  const s = M.safeToSpend(state, t);
  const L = s.ledger, p = s.period;
  const todo = M.todos(state, t, nowIso());
  const owed = state.penalties.filter(x => !x.done && x.amount > 0);
  const funId = M.funEnvelopeId(state);
  const fun = L.envs.find(e => e.env.id === funId);
  const locked = fun && fun.left <= 0.005 && fun.base > 0;
  const maxS = num(state.rules.strikes);
  const plan = M.buildPlan(state, t);
  const g = state.goal, bal = num(state.savings.balance);
  const gp = num(g.target) ? Math.min(100, (bal / num(g.target)) * 100) : 0;
  const tips = [...state.weak.flatMap(w => C.TIPS[w] || []), ...C.TIPS.general];
  const tip = tips[M.daysBetween('2026-01-01', t) % tips.length];
  const items = [...state.tx.map(x => ({ ...x, k: 'tx' })), ...state.penalties.map(x => ({ ...x, k: 'pen' }))].sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 12);
  const envMap = Object.fromEntries(state.envelopes.map(e => [e.id, e]));
  const lt = s.leftToday;

  return `<section class="band">
    <div class="band-row"><span>${greeting()}${state.name ? `, ${esc(state.name)}` : ''}</span><span>${fmtDay(t)}</span></div>
    <div class="band-label">Available to spend today</div>
    <div class="band-bal">${big(Math.max(0, lt))}</div>
    <div class="band-sub">${lt < 0 ? `Over today's amount by ${usd(-lt)}. Tomorrow's amount is reduced.` : `${usd(Math.max(0, s.periodLeft))} left this pay period`}</div>
    ${locked ? `<div class="band-alert">${ICON.lock}<span>Fun money is used up. Spending is locked until payday.</span></div>` : ''}
    <div class="band-stats">
      <div><small>Next payday</small><b>${fmtMD(p.end)}</b></div>
      <div><small>Fun money</small><b>${fun ? usd(Math.max(0, fun.left)) : '—'}</b></div>
      ${maxS ? `<div><small>Strikes</small><b class="${L.strikes ? 'hot' : ''}">${L.strikes} of ${maxS}</b></div>` : `<div><small>Days left</small><b>${p.daysLeft}</b></div>`}
    </div>
  </section>
  <div class="pad">
    <div class="quick">
      ${qa('openHold', 'tag', 'Check a purchase')}
      ${qa('openLog', 'plus', 'Add transaction')}
      ${qa('openPayday', 'transfer', 'Payday transfers')}
      ${qa('tab', 'hold', 'Holds', 'data-tab="jail"')}
    </div>
    ${owed.length ? `<button class="notice red tap" data-act="openPenalty" data-id="${owed[0].id}">${circ('alert', 'red')}<span class="row-main"><b>Penalty due: ${usd(owed.reduce((a, x) => a + x.amount, 0))}</b><small>Already deducted from fun money. Pay it to clear this notice.</small></span>${ICON.chev}</button>` : ''}
    <section class="card">
      <div class="card-head"><h2>Action items</h2>${todo.length ? `<span class="count">${todo.length}</span>` : ''}</div>
      ${todo.length ? `<div class="list">${todo.map(x => {
        const [ic, tone] = TODO_ICON[x.kind];
        return `<button class="row" data-act="todo" data-kind="${x.kind}" data-id="${x.id || ''}">${circ(ic, x.kind === 'bill' && /ago/.test(x.title) ? 'red' : tone)}<span class="row-main"><b>${esc(x.title)}</b><small>${esc(x.detail)}</small></span>${ICON.chev}</button>`;
      }).join('')}</div>` : `<div class="empty-row">${circ('check', 'green')}<span>You're all caught up.</span></div>`}
    </section>
    <section class="card">
      <div class="card-head"><h2>Budget</h2><span class="muted sm">${fmtMD(p.start)} – ${fmtMD(M.addDays(p.end, -1))}</span></div>
      ${L.carryIn > 0.5 ? `<p class="inline-note red">${usd(L.carryIn)} deducted from fun money for last period's overspending.</p>` : ''}
      ${L.halved ? '<p class="inline-note red">Fun money cut in half: three strikes last period.</p>' : ''}
      <div class="list">${L.envs.filter(e => e.base > 0 || e.spent > 0).map(e => {
        const lv = M.envLevel(e);
        const pct = e.allowance > 0 ? (Math.max(0, e.left) / e.allowance) * 100 : 0;
        const status = (lv === 'out' || lv === 'over') && e.env.want ? '<span class="tag red">Locked</span>' : lv === 'over' ? '<span class="tag red">Over</span>' : lv === 'low' ? '<span class="tag amber">Low</span>' : '<small>left</small>';
        return `<button class="row bud lv-${lv}" data-act="openLog" data-env="${e.env.id}">${circ(envIcon(e.env.id))}
          <span class="row-main">
            <span class="line"><b>${esc(e.env.name)}</b><b class="amt">${lv === 'over' ? usd(e.left) : usd(Math.max(0, e.left))}</b></span>
            ${bar(pct)}
            <span class="line sub"><small>${usd(e.spent + e.penalties)} of ${usd(e.allowance)} spent${e.penalties ? ` · incl. ${usd(e.penalties)} penalties` : ''}</small>${status}</span>
          </span></button>`;
      }).join('') || '<p class="empty">No budget categories yet. Add amounts under Profile → Edit plan.</p>'}</div>
    </section>
    ${num(g.target) ? `<section class="card">
      <div class="card-head"><div class="head-ico">${circ('target', 'green')}<div><h2>Savings goal</h2><small>Target ${usd(g.target)} by ${fmtLong(g.date)}</small></div></div><button class="link sm" data-act="balanceSheet">Update</button></div>
      <div class="acct-bal">${big(bal)}</div>
      ${bar(gp, 'green')}
      <div class="line sub"><small>${gp.toFixed(0)}% of goal</small><small>${bal >= num(g.target) ? '<span class="pos">Goal reached</span>' : plan.short > 0.5 ? `<span class="warn">Behind: ${usd(plan.goalPer)} needed per paycheck</span>` : `${usd(Math.ceil(plan.goalPer))} per paycheck to stay on track`}</small></div>
    </section>` : ''}
    <section class="card insight">${circ('bulb', 'blue')}<div><b>Insight</b><p>${esc(tip)}</p></div></section>
    <section class="card">
      <div class="card-head"><h2>Recent activity</h2></div>
      ${items.length ? `<div class="list">${items.map(x => x.k === 'tx'
        ? `<button class="row tx" data-act="delItem" data-k="tx" data-id="${x.id}">${x.type === 'save' ? circ('bank', 'green') : circ(envIcon(x.env))}<span class="row-main"><b>${esc(x.note || envMap[x.env]?.name || 'Purchase')}</b><small>${x.type === 'save' ? 'Transfer to savings' : esc(envMap[x.env]?.name || '')} · ${fmtMD(x.day)}</small></span><b class="amt">${x.type === 'save' ? usd(x.amount) : '−' + usd(x.amount)}</b></button>`
        : `<div class="row tx">${circ('alert', 'red')}<span class="row-main"><b>${x.amount > 0 ? 'Penalty' : 'Strike'}: ${esc(x.reason)}</b><small>${x.amount > 0 ? (x.done ? 'Paid' : 'Due') : 'Recorded'} · ${fmtMD(x.day)}</small></span><b class="amt neg">${x.amount > 0 ? '−' + usd(x.amount) : ''}</b></div>`).join('')}</div><p class="hint">Tap a transaction to remove it.</p>` : '<p class="empty">No transactions yet. Use Add transaction after each purchase.</p>'}
    </section>
  </div>`;
}

function viewJail() {
  const now = nowIso();
  const active = state.jail.filter(j => j.status === 'jailed').sort((a, b) => a.until.localeCompare(b.until));
  const ready = active.filter(j => j.until <= now), held = active.filter(j => j.until > now);
  const done = state.jail.filter(j => j.status !== 'jailed').sort((a, b) => (b.decidedAt || '').localeCompare(a.decidedAt || ''));
  const kept = state.jail.filter(j => j.status === 'skipped').reduce((a, j) => a + num(j.price), 0);
  const envName = id => state.envelopes.find(e => e.id === id)?.name || '';
  const item = j => {
    const total = new Date(j.until) - new Date(j.at);
    const pct = total > 0 ? Math.min(100, ((Date.now() - new Date(j.at)) / total) * 100) : 100;
    return `<div class="hold">
      <div class="line"><b>${esc(j.name)}</b><b class="amt">${usd(j.price)}</b></div>
      <small>${esc(C.REASONS.find(r => r.id === j.reason)?.label || 'No reason given')} · ${esc(envName(j.env))}${j.link ? ` · <a href="${esc(j.link)}" target="_blank" rel="noopener noreferrer">View item</a>` : ''}</small>
      ${j.until <= now ? `<div class="hold-actions"><button class="btn sm primary" data-act="jailSkip" data-id="${j.id}">Skip and save ${usd(j.price)}</button><button class="btn sm" data-act="jailBuy" data-id="${j.id}">Buy it</button></div>`
        : `${bar(pct, 'slate')}<div class="line sub"><small class="with-ico">${ICON.clock}${countdown(j.until)}</small><button class="link sm danger" data-act="jailEarly" data-id="${j.id}">Release early</button></div>`}
    </div>`;
  };
  return `${appbar('Holds', `Purchases over $${state.rules.jailOver} wait ${holdLen()} before you can buy them.`)}
  <div class="pad">
    <section class="card stat">
      <small class="up">Saved by skipping purchases</small>
      <div class="acct-bal">${big(kept)}</div>
      <small>${kept > 0 ? `Invested for 10 years, that could be about ${whole(kept * Math.pow(1.07, 10))}.` : 'Each purchase you decide to skip is added here.'}</small>
    </section>
    <button class="btn primary big wide" data-act="openHold">Place a purchase on hold</button>
    ${ready.length ? `<section class="card"><div class="card-head"><h2>Ready for a decision</h2><span class="count">${ready.length}</span></div>${ready.map(item).join('')}</section>` : ''}
    <section class="card"><div class="card-head"><h2>On hold</h2></div>${held.length ? held.map(item).join('') : '<p class="empty">No purchases on hold.</p>'}</section>
    ${done.length ? `<section class="card"><div class="card-head"><h2>History</h2></div><div class="list">${done.slice(0, 20).map(j => `<div class="row tx">${circ(j.status === 'skipped' ? 'check' : 'bag', j.status === 'skipped' ? 'green' : '')}<span class="row-main"><b>${esc(j.name)}</b><small>${j.status === 'skipped' ? 'Skipped' : 'Purchased'}${j.decidedAt ? ' · ' + fmtMD(M.ymd(new Date(j.decidedAt))) : ''}</small></span><b class="amt ${j.status === 'skipped' ? 'pos' : ''}">${j.status === 'skipped' ? '+' : '−'}${usd(j.price)}</b></div>`).join('')}</div></section>` : ''}
  </div>`;
}

function viewInvest() {
  const t = today();
  const steps = M.ladder(state);
  const cur = steps.find(s => s.status === 'now') || steps[steps.length - 1];
  const how = C.LADDER_HOW[cur.id];
  const plan = M.buildPlan(state, t);
  const lim = M.limitsFor(M.parseYmd(t).getFullYear());
  const nextLim = M.LIMITS[lim.year + 1] ? { year: lim.year + 1, ...M.LIMITS[lim.year + 1] } : null;
  if (!ui.growth) ui.growth = { start: Math.round(num(state.invest.balance)), monthly: Math.max(100, Math.round(M.perMonth(plan.extra, state.pay.freq) / 25) * 25), years: 20, rate: 7 };
  if (!ui.habit) { const food = state.envelopes.find(e => e.id === 'food'); ui.habit = { weekly: Math.round(num(food?.monthly) * 12 / 52) || 25 }; }
  const limText = key => {
    const f = l => key === 'k401' ? l.k401 : key === 'ira' ? l.ira : l.hsaSelf;
    return `${lim.year}: $${f(lim).toLocaleString()}${nextLim ? ` · ${nextLim.year}: $${f(nextLim).toLocaleString()}` : ''}${key === 'hsa' ? ' (self-only)' : ''}`;
  };
  let progress = '';
  if (cur.id === 'starter' || cur.id === 'full') progress = `<div class="acct-bal sm">${big(cur.have)} <small class="inline">of ${usd(cur.target)}</small></div>${bar((cur.have / cur.target) * 100, 'green')}<button class="btn sm mt" data-act="balanceSheet">Update savings balance</button>`;
  else if (cur.id === 'debt') progress = `<div class="field mt"><label class="lbl">Remaining credit card balance</label>${moneyIn('invest.debt', state.invest.debt, '0.00', '', 'state')}<p class="hint">Update after each payment. This step completes at $0.</p></div>`;
  else if (['match', 'roth', 'more'].includes(cur.id)) progress = `<button class="btn primary mt" data-act="ladderDone" data-id="${cur.id}">${ICON.check} Mark as done</button>`;
  const presetOn = C.PRESETS.find(p => p.rate === ui.growth.rate);
  return `${appbar('Invest', 'Education, not financial advice. Returns are never guaranteed.')}
  <div class="pad">
    <section class="card feature">
      <small class="up">Your next step · ${steps.indexOf(cur) + 1} of ${steps.length}</small>
      <h2>${esc(cur.title)}</h2>
      <p class="muted">${esc(how.why)}</p>
      <h3>This week</h3>
      <ol class="steps">${how.do.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
      ${progress}
    </section>
    <section class="card">
      <div class="card-head"><h2>Recommended order</h2></div>
      <ol class="ladder">${steps.map((s, i) => `<li class="st-${s.status}"><button data-act="ladderDone" data-id="${s.id}" ${['match', 'roth', 'more'].includes(s.id) ? '' : 'disabled'}><span class="ln">${s.status === 'done' ? ICON.check : s.status === 'skip' ? '–' : i + 1}</span><span>${esc(s.title)}${s.status === 'skip' ? ' <small class="inline">(no employer match)</small>' : ''}</span></button></li>`).join('')}</ol>
      <p class="hint">Extra per paycheck in your plan: <b>${usd(plan.extra)}</b>${plan.extra >= 1 ? `, going to ${{ savings: 'your emergency fund', debt: 'debt payoff', invest: 'investing' }[plan.extraTo]}` : ''}.</p>
    </section>
    <section class="card">
      <div class="card-head"><h2>Growth projection</h2></div>
      <div class="row2">
        <div class="field"><label class="lbl">Starting amount</label>${moneyIn('growth.start', ui.growth.start, '0', '', 'ui')}</div>
        <div class="field"><label class="lbl">Monthly contribution</label>${moneyIn('growth.monthly', ui.growth.monthly, '100', '', 'ui')}</div>
      </div>
      <div class="field"><label class="lbl">Time horizon: <b id="yrs">${plural(ui.growth.years, 'year')}</b></label><input type="range" min="1" max="40" data-root="ui" data-bind="growth.years" data-num value="${ui.growth.years}" aria-label="Years"></div>
      <div class="field"><div class="lbl">Annual return assumption</div>${chips('growth.rate', C.PRESETS.map(p => [p.rate, `${p.label} · ${p.rate}%`]), ui.growth.rate, 'ui', 'grid2')}<p class="hint">${esc(presetOn?.note || '')}</p></div>
      <div id="growth-out">${growthOut()}</div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Cost of a habit</h2></div>
      <div class="field"><label class="lbl">Weekly spending on fast food or takeout</label>${moneyIn('habit.weekly', ui.habit.weekly, '25', '', 'ui')}</div>
      <div id="habit-out">${habitOut()}</div>
    </section>
    ${C.OPTIONS.map((g, gi) => `<section class="card">
      <div class="card-head"><h2>${esc(g.group)}</h2></div><p class="muted sm">${esc(g.blurb)}</p>
      ${g.items.map(o => `<details class="opt"><summary><span>${esc(o.name)}</span><span class="tag ${['green', 'blue', 'amber'][gi]}">${['Guaranteed', 'Account type', 'Market risk'][gi]}</span></summary>
        ${facts([['Safety', esc(o.safe)], ['Return', esc(o.ret)], ['Access', esc(o.access)], ['Best for', esc(o.best)], o.limit && ['Annual limit', limText(o.limit)], ['How to start', esc(o.how)]])}
      </details>`).join('')}
    </section>`).join('')}
    <section class="card">
      <div class="card-head"><h2>What to avoid</h2></div>
      <div class="list">${C.SKIP.map(x => `<div class="row">${circ('x', 'red')}<span class="row-main"><b>${esc(x.name)}</b><small>${esc(x.why)}</small></span></div>`).join('')}</div>
    </section>
    <p class="disclaimer">Guaranteed options (savings accounts, CDs, Treasuries) protect your money but grow slowly. Broad index funds have historically grown more over 10+ years but can lose significant value in any single year. Contribution limits are from IRS announcements for ${lim.year}${nextLim ? ` and ${nextLim.year}` : ''}. Rates change; verify before opening an account.</p>
  </div>`;
}

function growthOut() {
  const g = M.growth(ui.growth);
  const rows = g.rows.slice(1);
  const step = Math.ceil(rows.length / 20);
  const shown = rows.filter((_, i) => (i + 1) % step === 0 || i === rows.length - 1);
  const max = Math.max(1, ...shown.map(r => r.value));
  const w = 320, h = 120, bw = w / shown.length;
  const bars = shown.map((r, i) => {
    const vh = (r.value / max) * h, ch = (Math.min(r.contributed, r.value) / max) * h;
    const x = (i * bw + bw * 0.18).toFixed(1), bwid = (bw * 0.64).toFixed(1);
    return `<rect x="${x}" y="${(h - vh).toFixed(1)}" width="${bwid}" height="${vh.toFixed(1)}" rx="1.5" class="gb"/><rect x="${x}" y="${(h - ch).toFixed(1)}" width="${bwid}" height="${ch.toFixed(1)}" rx="1.5" class="cb"/>`;
  }).join('');
  return `<div class="proj"><small class="up">Projected value</small><div class="acct-bal">${big(g.value)}</div>
    <div class="math"><span>Total contributions</span><b>${usd(g.contributed)}</b><span>Investment growth</span><b class="pos">${usd(g.earned)}</b></div></div>
    <svg class="chart" viewBox="0 0 ${w} ${h + 16}" role="img" aria-label="Growth over ${ui.growth.years} years to ${whole(g.value)}"><line x1="0" y1="${h + 0.5}" x2="${w}" y2="${h + 0.5}" class="axis"/>${bars}<text x="2" y="${h + 13}">Year 1</text><text x="${w - 2}" y="${h + 13}" text-anchor="end">Year ${ui.growth.years}</text></svg>
    <div class="chart-key"><span><i class="cb"></i>Contributions</span><span><i class="gb"></i>Growth</span></div>
    <div class="notice blue">${circ('bank', 'blue')}<div><b>About ${whole(g.monthlyIncome)} per month in passive income</b><small>Based on the 4% rule: withdrawing about 4% of a diversified portfolio per year has historically lasted 30+ years. A guideline, not a guarantee.</small></div></div>`;
}
function habitOut() {
  const m = num(ui.habit.weekly) * 52 / 12;
  const v = y => M.growth({ monthly: m, years: y, rate: 7 }).value;
  return `<p class="muted sm">${usd(m * 12)} per year. If invested instead at 7% per year:</p><div class="habit"><div><small>10 years</small><b>${whole(v(10))}</b></div><div><small>20 years</small><b>${whole(v(20))}</b></div><div><small>30 years</small><b>${whole(v(30))}</b></div></div><p class="hint">You don't have to stop entirely. Cutting it in half and investing the difference adds up.</p>`;
}

function viewMe() {
  const t = today(), mk = M.monthKey(t);
  const plan = M.buildPlan(state, t);
  const r = state.rules;
  const setupDone = C.CUTOFF_STEPS.filter(s => state.setup[s.id]).length;
  return `${appbar('Profile', state.name ? esc(state.name) : '')}
  <div class="pad">
    <section class="card">
      <div class="card-head"><h2>Plan summary</h2><button class="btn sm" data-act="editPlan">Edit plan</button></div>
      <div class="kv"><span>Take-home pay</span><b>${usd(state.pay.amount)} ${M.FREQ_LABEL[state.pay.freq]}</b></div>
      <div class="kv"><span>Monthly bills</span><b>${usd(plan.billsM)}</b></div>
      <div class="kv"><span>Monthly spending budget</span><b>${usd(plan.everyM)}</b></div>
      <div class="kv"><span>Savings goal</span><b>${num(state.goal.target) ? `${usd(state.goal.target)} by ${fmtLong(state.goal.date)}` : '—'}</b></div>
      <div class="kv"><span>Savings per paycheck</span><b>${usd(plan.save)}</b></div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Balances</h2></div>
      <p class="hint top">Update these when you check your bank. Stacked never connects to your bank.</p>
      <div class="field"><label class="lbl">Savings account</label>${moneyIn('savings.balance', state.savings.balance, '0.00', '', 'state')}</div>
      <div class="field"><label class="lbl">Investments (401(k), IRA, brokerage)</label>${moneyIn('invest.balance', state.invest.balance, '0.00', '', 'state')}</div>
      <div class="field"><label class="lbl">Credit card balance</label>${moneyIn('invest.debt', state.invest.debt, '0.00', '', 'state')}</div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Make the cutoff real</h2><span class="muted sm">${setupDone} of ${C.CUTOFF_STEPS.length}</span></div>
      ${bar((setupDone / C.CUTOFF_STEPS.length) * 100)}
      <p class="hint top">Stacked can't freeze your card. These steps turn a locked budget into an actual limit, without connecting your bank.</p>
      <div class="checks">${C.CUTOFF_STEPS.map(s => `<button class="check ${state.setup[s.id] ? 'on' : ''}" data-act="toggleSetup" data-id="${s.id}"><span class="box">${ICON.check}</span><span><b>${esc(s.title)}</b><small>${esc(s.detail)}</small></span></button>`).join('')}</div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Spending rules</h2><button class="btn sm" data-act="editRules">Edit rules</button></div>
      <div class="kv"><span>Hold purchases over</span><b>$${r.jailOver} for ${r.jailHours >= 168 ? '1 week' : r.jailHours + ' hours'}</b></div>
      <div class="kv"><span>Penalty</span><b>${r.penaltyMode === 'off' ? 'None' : `${r.penaltyMode === 'overage' ? 'Amount overspent' : '$' + r.penaltyAmount} to ${esc(toLabel(state))}`}</b></div>
      <div class="kv"><span>Three-strike rule</span><b>${num(r.strikes) ? 'On' : 'Off'}</b></div>
      <div class="kv"><span>Accountability partner</span><b>${state.buddy.name ? esc(state.buddy.name) : 'Not set'}</b></div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Bills for ${MONTHS[M.parseYmd(t).getMonth()]}</h2></div>
      ${state.bills.length ? `<div class="checks">${state.bills.map(b => `<button class="check ${b.paid?.[mk] ? 'on' : ''}" data-act="toggleBillPaid" data-id="${b.id}"><span class="box">${ICON.check}</span><span><b>${esc(b.name)} · ${usd(b.amount)}</b><small>${b.due ? `Due on the ${ordinal(b.due)}` : 'No due date'} · ${b.paid?.[mk] ? 'Paid' : 'Unpaid'}</small></span></button>`).join('')}</div>` : '<p class="empty">No bills. Add them under Edit plan.</p>'}
    </section>
    <section class="card">
      <div class="card-head"><div class="head-ico">${circ('calendar', 'blue')}<h2>Reminders</h2></div></div>
      <p class="hint top">Adds payday transfers, bill due dates, a nightly reminder to add transactions, a weekly review and hold end times to your phone's calendar. Your calendar sends the notifications.</p>
      <div class="field"><label class="lbl" for="daily">Nightly reminder time</label><input id="daily" class="in" type="time" data-root="state" data-bind="reminders.daily" value="${esc(state.reminders.daily)}"></div>
      <button class="btn primary wide" data-act="ics">Add reminders to my calendar</button>
      <p class="hint">If you change your plan, delete the previous Stacked events first. On iPhone, open Stacked in Safari if the file doesn't open.</p>
    </section>
    <section class="card">
      <div class="card-head"><h2>Backup</h2></div>
      <p class="hint top">Your data is stored only on this device. Download a backup periodically and keep it somewhere safe.</p>
      <div class="row2"><button class="btn" data-act="backup">Download backup</button><button class="btn" data-act="restore">Restore</button></div>
    </section>
    <button class="btn danger wide" data-act="erase">Erase all data</button>
    <p class="disclaimer">Stacked is a budgeting tool, not a bank or financial advisor. Investing information is general education.</p>
  </div>`;
}
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

function nav() {
  const b = (id, icon, label) => `<button class="nav-btn ${ui.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}">${ICON[icon]}<span>${label}</span></button>`;
  const ready = state.jail.filter(j => j.status === 'jailed' && j.until <= nowIso()).length;
  return `<nav class="nav">${b('save', 'home', 'Home')}<span class="nav-wrap">${b('jail', 'hold', 'Holds')}${ready ? `<i class="dot-badge">${ready}</i>` : ''}</span><button class="nav-plus" data-act="openLog" aria-label="Add transaction">${ICON.plus}</button>${b('invest', 'invest', 'Invest')}${b('me', 'me', 'Profile')}</nav>`;
}

/* ---------------- sheets ---------------- */

const catGrid = (list, cur) => `<div class="cats">${list.map(e => `<button class="cat ${cur === e.id ? 'on' : ''}" data-act="sheetSet" data-k="env" data-v="${e.id}">${circ(envIcon(e.id))}<span>${esc(e.name)}</span></button>`).join('')}</div>`;

const SHEET = {
  log() {
    const sh = ui.sheet;
    return `<h2>Add transaction</h2>
      <label class="money xl"><span>$</span><input id="log-amt" type="number" inputmode="decimal" step="any" min="0" data-root="ui" data-bind="sheet.amount" data-num value="${sh.amount || ''}" placeholder="0.00" autofocus></label>
      <div class="lbl">Category</div>
      ${catGrid(state.envelopes, sh.env)}
      <input class="in" data-root="ui" data-bind="sheet.note" value="${esc(sh.note || '')}" placeholder="Description (optional)" maxlength="60">
      <div id="log-preview" class="preview">${logPreview()}</div>
      <button class="btn primary big wide" data-act="logSubmit">Add transaction</button>`;
  },
  planned() {
    const sh = ui.sheet;
    return `<div class="sheet-ico amber">${ICON.alert}</div>
      <h2 class="center">Above your $${state.rules.jailOver} hold limit</h2>
      <p class="center muted">${usd(sh.amount)} in ${esc(state.envelopes.find(e => e.id === sh.env)?.name)}. Was this purchase planned, or did it skip the ${holdLen()} hold?</p>
      <button class="btn wide" data-act="plannedYes">It was planned</button>
      <button class="btn danger wide" data-act="plannedNo">It was an impulse purchase</button>`;
  },
  holdup() {
    const sh = ui.sheet;
    if (sh.stage === 'verdict') return holdVerdict();
    const wants = state.envelopes.filter(e => e.want);
    return `<h2>Check a purchase</h2>
      <p class="muted">See whether it fits your budget before you buy.</p>
      <div class="field"><label class="lbl">Item</label><input class="in" data-root="ui" data-bind="sheet.name" value="${esc(sh.name || '')}" placeholder="What is it?" maxlength="60"></div>
      <div class="field"><label class="lbl">Price</label><label class="money"><span>$</span><input type="number" inputmode="decimal" step="any" min="0" data-root="ui" data-bind="sheet.price" data-num value="${sh.price || ''}" placeholder="0.00"></label></div>
      <div class="lbl">Pay from</div>
      ${catGrid(wants, sh.env)}
      <div class="lbl">Reason</div>
      <div class="chips grid2">${C.REASONS.map(r => `<button class="chip ${sh.reason === r.id ? 'on' : ''}" data-act="sheetSet" data-k="reason" data-v="${r.id}">${esc(r.label)}</button>`).join('')}</div>
      <div class="field mt"><label class="lbl">Link (optional)</label><input class="in" type="url" inputmode="url" data-root="ui" data-bind="sheet.link" value="${esc(sh.link || '')}" placeholder="https://"></div>
      <button class="btn primary big wide" data-act="holdCheck">Check purchase</button>`;
  },
  busted() {
    const p = state.penalties.find(x => x.id === ui.sheet.id);
    if (!p) return '';
    const n = M.strikesThisPeriod(state, today()), maxS = num(state.rules.strikes);
    return `<div class="sheet-ico red">${ICON.alert}</div>
      <h2 class="center">Spending rule broken</h2>
      <p class="center muted">${esc(p.reason)}</p>
      <ul class="notices">
        ${ui.sheet.over > 0 ? `<li><div class="line"><span>Overage</span><b>${usd(ui.sheet.over)}</b></div><small>Deducted from your next fun money allocation.</small></li>` : ''}
        ${p.amount > 0 ? `<li><div class="line"><span>Penalty</span><b>${usd(p.amount)}</b></div><small>Payable to ${esc(toLabel(state))}. Already deducted from fun money.</small></li>` : ''}
        ${maxS ? `<li><div class="line"><span>Strikes this pay period</span><b class="${n >= maxS ? 'neg' : ''}">${n} of ${maxS}</b></div><small>${n >= maxS ? 'Limit reached: your next fun money allocation is cut in half. Lock your spending card in your bank app.' : `At ${maxS}, your next fun money allocation is cut in half.`}</small></li>` : ''}
      </ul>
      ${p.amount > 0 ? `<button class="btn primary big wide" data-act="openPenalty" data-id="${p.id}">Pay ${usd(p.amount)} penalty</button>` : ''}
      ${confessBtn(p)}
      <button class="btn ghost wide" data-act="closeSheet">${p.amount > 0 ? 'Pay later' : 'Close'}</button>`;
  },
  penalty() {
    const p = state.penalties.find(x => x.id === ui.sheet.id);
    if (!p) return '';
    const to = p.to || state.rules.penaltyTo;
    const link = to === 'buddy' ? state.buddy.payLink : to === 'anti' ? state.anti.link : '';
    const who = to === 'buddy' ? (state.buddy.name || 'Accountability partner') : to === 'anti' ? (state.anti.name || 'Anti-charity') : 'Your savings account';
    return `<h2>Pay penalty</h2>
      <div class="sheet-amt">${big(p.amount)}</div>
      ${facts([['Reason', esc(p.reason)], ['Date', fmtLong(p.day)], ['Pay to', esc(who)], ['How', to === 'savings' ? 'Transfer from checking or your spending card to savings in your bank app' : link ? 'Use the payment link below' : 'Send the payment directly. No refunds.']])}
      ${link ? `<a class="btn wide" href="${esc(safeUrl(link))}" target="_blank" rel="noopener noreferrer">${ICON.ext} Open ${to === 'buddy' ? 'payment link' : 'donation page'}</a>` : ''}
      <button class="btn primary big wide" data-act="penaltyDone" data-id="${p.id}">Mark as paid</button>
      ${confessBtn(p)}
      <button class="btn ghost wide" data-act="closeSheet">Pay later</button>`;
  },
  payday() {
    const pd = M.paydaySteps(state, today());
    const left = pd.steps.filter(s => !s.done).length;
    return `<h2>Payday transfers</h2>
      <p class="muted">Pay period starting ${fmtDay(pd.period.start)}. Complete these in your bank app, then mark each as done.</p>
      <div class="checks">${pd.steps.map(s => `<button class="check ${s.done ? 'on' : ''}" data-act="paydayStep" data-id="${s.id}"><span class="box">${ICON.check}</span><span><b>${esc(s.title)}</b><small>${esc(s.detail)}</small></span></button>`).join('') || '<p class="empty">No transfers needed this pay period.</p>'}</div>
      <button class="btn ${left ? '' : 'primary'} big wide" data-act="closeSheet">${left ? `Finish later · ${left} remaining` : 'Done'}</button>`;
  },
  decide() {
    const j = state.jail.find(x => x.id === ui.sheet.id);
    if (!j) return '';
    const h = M.hourlyNet(state);
    return `<div class="sheet-ico slate">${ICON.hold}</div>
      <h2 class="center">Hold ended</h2>
      <p class="center muted">${esc(j.name)}</p>
      ${facts([['Price', usd(j.price)], h > 0 && ['Hours of work', (j.price / h).toFixed(1)], ['Value if invested 10 years', whole(j.price * Math.pow(1.07, 10))]])}
      <button class="btn primary big wide" data-act="jailSkip" data-id="${j.id}">Skip and save ${usd(j.price)}</button>
      <button class="btn wide" data-act="jailBuy" data-id="${j.id}">Buy it</button>`;
  },
  notEnough() {
    const j = state.jail.find(x => x.id === ui.sheet.id);
    const c = M.checkSpend(state, j.env, j.price, today());
    const payday = M.periodFor(state.pay, today()).end;
    return `<div class="sheet-ico red">${ICON.lock}</div>
      <h2 class="center">Insufficient fun money</h2>
      ${facts([['Item', esc(j.name)], ['Price', usd(j.price)], ['Available in ' + esc(c.env?.name || 'category'), usd(Math.max(0, c.left))], ['Next payday', fmtDay(payday)]])}
      <button class="btn primary big wide" data-act="keepLocked" data-id="${j.id}">Keep on hold until payday</button>
      <button class="btn danger wide" data-act="buyAnyway" data-id="${j.id}">Buy anyway (breaks a rule)</button>`;
  },
  stack() {
    const sh = ui.sheet;
    return `<div class="sheet-ico green">${ICON.check}</div>
      <h2 class="center">You saved ${usd(sh.price)}</h2>
      <p class="center muted">${sh.amount > 0 ? 'Transfer it to savings so it isn\'t spent later.' : 'Your fun money is already at $0, so there is nothing to transfer.'}</p>
      ${sh.amount > 0 ? `<button class="btn primary big wide" data-act="stackIt">Transfer ${usd(sh.amount)} to savings</button><p class="hint center">Make the transfer in your bank app. It's deducted from your fun money here.</p>` : ''}
      <button class="btn ghost wide" data-act="closeSheet">${sh.amount > 0 ? 'Keep it in fun money' : 'Close'}</button>`;
  },
  balance() {
    return `<h2>Update savings balance</h2><p class="muted">Enter the current balance of your savings account.</p>
      <label class="money xl"><span>$</span><input type="number" inputmode="decimal" step="any" min="0" data-root="ui" data-bind="sheet.val" data-num value="${ui.sheet.val || ''}" autofocus></label>
      <button class="btn primary big wide" data-act="saveBalance">Save</button>`;
  },
};

function safeUrl(u) { try { const x = new URL(u); return ['https:', 'http:'].includes(x.protocol) ? x.href : '#'; } catch { return '#'; } }
function confessBtn(p) {
  const b = state.buddy;
  const msg = `Hey${b.name ? ' ' + b.name : ''}, I broke my money rule (${p.reason}).${p.amount > 0 ? ` I owe ${usd(p.amount)} ${p.to === 'buddy' ? 'to you' : p.to === 'anti' ? 'to my anti-charity' : 'to my savings'}.` : ''} Hold me to it.`;
  if (b.phone) return `<a class="btn wide" href="sms:${esc(b.phone.replace(/[^\d+]/g, ''))}?&body=${encodeURIComponent(msg)}">${ICON.msg} Text ${esc(b.name || 'accountability partner')}</a>`;
  return `<button class="btn wide" data-act="share" data-msg="${esc(msg)}">${ICON.msg} Tell a friend</button>`;
}
function logPreview() {
  const sh = ui.sheet;
  if (!sh || !num(sh.amount) || !sh.env) return '';
  const c = M.checkSpend(state, sh.env, num(sh.amount), today());
  const n = esc(c.env?.name || '');
  return {
    ok: `<span class="muted">${n}: ${usd(c.left)} available, ${usd(c.after)} after this</span>`,
    'need-over': `<span class="warn">Exceeds ${n} by ${usd(c.over)}. The overage is deducted from next fun money.</span>`,
    jail: `<span class="warn">Above your $${state.rules.jailOver} hold limit. You'll be asked if it was planned.</span>`,
    over: `<span class="neg">Exceeds ${n} by ${usd(c.over)}. This breaks a rule (penalty and strike).</span>`,
    locked: `<span class="neg">${n} is locked. Adding this breaks a rule.</span>`,
  }[c.verdict];
}
function holdVerdict() {
  const sh = ui.sheet;
  const price = num(sh.price);
  const c = M.checkSpend(state, sh.env, price, today());
  const payday = M.periodFor(state.pay, today()).end;
  const h = M.hourlyNet(state);
  const name = esc(sh.name || 'This item');
  const table = facts([['Price', usd(price)], ['Available in ' + esc(c.env.name), usd(Math.max(0, c.left))], c.verdict === 'ok' && ['Remaining after purchase', usd(c.after)], h > 0 && ['Hours of work', (price / h).toFixed(1)], ['Value if invested 10 years', whole(price * Math.pow(1.07, 10))]]);
  const needNote = sh.reason === 'need' ? '<p class="hint center">If this is a genuine need (school, work, health), add it under a needs category instead.</p>' : '';
  const V = {
    ok: `<div class="sheet-ico green">${ICON.check}</div><h2 class="center">Within budget</h2><p class="center muted">${name} fits in your ${esc(c.env.name)} budget until ${fmtDay(payday)}.</p>${table}
      <button class="btn primary big wide" data-act="holdBuy">Buy and add transaction</button>
      <button class="btn wide" data-act="holdSkip">Skip it and save ${usd(price)}</button>`,
    jail: `<div class="sheet-ico slate">${ICON.hold}</div><h2 class="center">Hold for ${holdLen()}</h2><p class="center muted">${name} is above your $${state.rules.jailOver} limit. Place it on hold and decide when the hold ends.</p>${table}
      <button class="btn primary big wide" data-act="holdJail">Place on hold</button>
      <button class="btn wide" data-act="holdSkip">Skip it</button>
      <button class="btn danger wide" data-act="holdForce">Buy now (breaks a rule)</button>`,
    over: `<div class="sheet-ico red">${ICON.alert}</div><h2 class="center">Insufficient budget</h2><p class="center muted">${name} costs more than what's left in ${esc(c.env.name)} until ${fmtDay(payday)}.</p>${table}
      <button class="btn primary big wide" data-act="holdJail" data-payday="1">Hold until payday</button>
      <button class="btn wide" data-act="holdSkip">Skip it</button>
      <button class="btn danger wide" data-act="holdForce">Buy anyway (breaks a rule)</button>`,
    locked: `<div class="sheet-ico red">${ICON.lock}</div><h2 class="center">Spending locked</h2><p class="center muted">${esc(c.env.name)} is at $0 until payday on ${fmtDay(payday)} (${plural(M.daysBetween(today(), payday), 'day')}).</p>${table}
      <button class="btn primary big wide" data-act="holdJail" data-payday="1">Hold until payday</button>
      <button class="btn wide" data-act="holdSkip">Skip it</button>
      <button class="btn danger wide" data-act="holdForce">Buy anyway (breaks a rule)</button>`,
  };
  return (V[c.verdict] || V.ok) + needNote + '<button class="link center-block" data-act="holdBack">Edit details</button>';
}

/* ---------------- render ---------------- */

let lastView = '';
function render() {
  const app = $('#app');
  const view = ui.wiz ? `wiz-${ui.wiz.mode}-${ui.wiz.i}` : `tab-${ui.tab}`;
  const y = window.scrollY;
  app.innerHTML = ui.wiz ? viewWizard() : `<main class="main">${{ save: viewSave, jail: viewJail, invest: viewInvest, me: viewMe }[ui.tab]()}</main>${nav()}`;
  if (view === lastView) window.scrollTo(0, y); else window.scrollTo(0, 0);
  lastView = view;
  renderSheet();
  badge();
}
let lastSheet = '';
function renderSheet() {
  const el = $('#sheet');
  if (!ui.sheet) { el.innerHTML = ''; document.body.classList.remove('sheet-open'); lastSheet = ''; return; }
  const key = ui.sheet.type + (ui.sheet.stage || '');
  const prev = el.querySelector('.sheet-body');
  const y = prev && key === lastSheet ? prev.scrollTop : 0;
  el.innerHTML = `<div class="backdrop" data-act="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><button class="icon-btn sheet-x" data-act="closeSheet" aria-label="Close">${ICON.x}</button><div class="sheet-body">${SHEET[ui.sheet.type]()}</div></div>`;
  el.querySelector('.sheet-body').scrollTop = y;
  document.body.classList.add('sheet-open');
  if (key !== lastSheet) { const f = el.querySelector('[autofocus]'); if (f) f.focus({ preventScroll: true }); }
  lastSheet = key;
}
function openSheet(s) { ui.sheet = s; renderSheet(); }
function closeSheet() { ui.sheet = null; render(); }

const LIVE = {
  'calc-result': () => calcResult(ui.wiz.draft),
  'tax-val': () => ui.calc.taxPct + '%',
  'bills-total': () => billsTotal(ui.wiz.draft),
  'every-sum': () => everySum(ui.wiz.draft),
  'goal-per': () => goalPer(ui.wiz.draft),
  'growth-out': growthOut,
  'habit-out': habitOut,
  yrs: () => plural(ui.growth.years, 'year'),
  'log-preview': logPreview,
};
function live() {
  for (const [id, f] of Object.entries(LIVE)) { const el = document.getElementById(id); if (el) el.innerHTML = f(); }
  if (ui.wiz) for (const e of ui.wiz.draft.envelopes) { const el = document.getElementById('pc-' + e.id); if (el) el.textContent = pcHint(ui.wiz.draft, e); }
}

let toastTimer;
function toast(msg, kind = '') {
  const el = $('#toast');
  el.className = `toast show ${kind}`;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2800);
}
function badge() {
  if (!state.onboarded || !('setAppBadge' in navigator)) return;
  const n = M.todos(state, today(), nowIso()).length;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

/* ---------------- actions ---------------- */

function addTx(env, amount, note, extra = {}) {
  const tx = { id: uid(), day: today(), at: nowIso(), env, amount: M.round2(amount), note: note || '', type: 'spend', ...extra };
  state.tx.push(tx);
  return tx;
}
function ruleBreak(reason, over = 0) {
  const amount = M.penaltyFor(state, over);
  const p = { id: uid(), day: today(), at: nowIso(), amount, reason, to: state.rules.penaltyTo, done: amount === 0 };
  state.penalties.push(p);
  save();
  ui.sheet = { type: 'busted', id: p.id, over: M.round2(over) };
  render();
  if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
  return p;
}
function afterLog(env, amount) {
  const c = M.checkSpend(state, env, 0, today());
  toast(`Added ${usd(amount)}. ${c.env?.name || ''}: ${usd(Math.max(0, c.left))} left`);
}
function jailUntil(toPayday) {
  const hours = num(state.rules.jailHours) || 48;
  let until = new Date(Date.now() + hours * 3.6e6);
  if (toPayday) { const pd = M.parseYmd(M.periodFor(state.pay, today()).end); pd.setHours(9); if (pd > until) until = pd; }
  return until.toISOString();
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function validStep(id, d) {
  if (id === 'pay') {
    if (!(num(d.pay.amount) > 0)) return 'Enter your take-home pay, or use the calculator.';
    if (d.pay.freq !== 'semimonthly' && !/^\d{4}-\d{2}-\d{2}$/.test(d.pay.anchor || '')) return 'Select your next payday.';
  }
  if (id === 'goal' && num(d.goal.target) > 0 && !(d.goal.date > today())) return 'Choose a target date in the future.';
  if (id === 'rules' && d.rules.penaltyTo === 'buddy' && d.rules.penaltyMode !== 'off' && d.buddy.payLink && safeUrl(d.buddy.payLink) === '#') return 'The payment link should start with https://';
  return '';
}
function finishWizard() {
  const w = ui.wiz, d = w.draft;
  d.bills = d.bills.filter(b => num(b.amount) > 0).map(b => ({ ...b, id: b.id || uid(), name: (b.name || '').trim() || 'Bill', amount: num(b.amount), due: b.due ? Math.min(31, Math.max(1, Math.round(b.due))) : null, paid: b.paid || {} }));
  d.envelopes.forEach(e => { e.monthly = num(e.monthly); });
  if (w.mode === 'onboard') { d.onboarded = true; d.startedAt = today(); }
  state = d;
  save();
  ui.wiz = null; ui.growth = null; ui.habit = null;
  if (w.mode === 'onboard') ui.tab = 'save';
  if (w.mode === 'onboard') navigator.storage?.persist?.().catch(() => {});
  render();
  toast(w.mode === 'onboard' ? 'Your plan is ready.' : 'Changes saved.');
  if (w.mode === 'onboard') maybePayday(true);
}
function maybePayday(force) {
  const pd = M.paydaySteps(state, today());
  const rec = state.paydays[pd.period.start] || {};
  if (pd.steps.some(s => !s.done) && (force || (!rec._shown && M.daysBetween(pd.period.start, today()) <= 2))) {
    state.paydays[pd.period.start] = { ...rec, _shown: true };
    save();
    openSheet({ type: 'payday' });
  }
}

const ACT = {
  set(d) {
    let v = d.val;
    if (d.type === 'number') v = Number(v); else if (d.type === 'boolean') v = v === 'true';
    setPath(rootFor(d.root), d.path, v);
    if (d.root === 'state') save();
    render();
  },
  toggleCalc() { ui.showCalc = !ui.showCalc; render(); },
  useCalc() {
    const d = ui.wiz.draft;
    const r = M.takeHome({ ...ui.calc, freq: d.pay.freq });
    d.pay.amount = Math.round(r.perCheck);
    if (ui.calc.mode === 'hourly' && num(ui.calc.hours)) d.pay.hoursPerWeek = num(ui.calc.hours);
    ui.showCalc = false; render();
  },
  wizNext() {
    const w = ui.wiz, id = w.steps[w.i];
    const err = validStep(id, w.draft);
    if (err) { toast(err, 'bad'); return; }
    if (w.i === w.steps.length - 1) finishWizard(); else { w.i++; render(); }
  },
  wizBack() { const w = ui.wiz; if (w.i === 0) { ui.wiz = null; render(); } else { w.i--; render(); } },
  wizClose() { ui.wiz = null; render(); },
  addBill() { ui.wiz.draft.bills.push({ id: uid(), name: '', amount: 0, due: null, paid: {} }); render(); const ins = document.querySelectorAll('.bill-row input.in'); ins[ins.length - 1]?.focus(); },
  rmBill(d) { ui.wiz.draft.bills.splice(Number(d.i), 1); render(); },
  suggestEnv() {
    const d = ui.wiz.draft;
    const incomeM = M.perMonth(d.pay.amount, d.pay.freq), billsM = d.bills.reduce((a, b) => a + num(b.amount), 0);
    const s = M.suggestEnvelopes(incomeM, billsM);
    d.envelopes.forEach(e => { if (s[e.id] !== undefined) e.monthly = s[e.id]; });
    render(); toast('Suggested from your income and bills. Adjust as needed.');
  },
  toggleWeak(d) { const w = ui.wiz.draft.weak; const i = w.indexOf(d.id); if (i >= 0) w.splice(i, 1); else w.push(d.id); render(); },
  setPenalty(d) {
    const r = ui.wiz.draft.rules;
    if (d.val === 'off' || d.val === 'overage') { r.penaltyMode = d.val; if (d.val === 'overage') r.penaltyAmount = 10; } else { r.penaltyMode = 'flat'; r.penaltyAmount = Number(d.val.slice(4)); }
    render();
  },
  applyCuts() {
    const d = ui.wiz.draft;
    const { cuts } = M.suggestCuts(d, M.buildPlan(d, today()));
    for (const c of cuts) d.envelopes.find(e => e.id === c.id).monthly = c.to;
    render(); toast('Spending reduced.');
  },
  applyDate(d) { ui.wiz.draft.goal.date = d.val; render(); toast(`Target date moved to ${fmtMonth(d.val)}.`); },
  tab(d) { ui.tab = d.tab; render(); },
  editPlan() { startWizard('edit'); render(); },
  editRules() { startWizard('rules'); render(); },
  openPayday() { openSheet({ type: 'payday' }); },

  openLog(d) { openSheet({ type: 'log', env: d.env || ui.lastEnv || state.envelopes[0]?.id, amount: 0, note: '' }); },
  sheetSet(d) { ui.sheet[d.k] = d.v; renderSheet(); },
  logSubmit() {
    const sh = ui.sheet, amount = M.round2(num(sh.amount));
    if (!(amount > 0)) { toast('Enter an amount.', 'bad'); return; }
    if (!sh.env) { toast('Choose a category.', 'bad'); return; }
    ui.lastEnv = sh.env;
    const c = M.checkSpend(state, sh.env, amount, today());
    if (c.verdict === 'jail') { ui.sheet = { ...sh, type: 'planned' }; renderSheet(); return; }
    const tx = addTx(sh.env, amount, sh.note);
    if (c.verdict === 'over' || c.verdict === 'locked') {
      const p = ruleBreak(`${c.verdict === 'locked' ? 'Purchase while locked' : 'Overspent'}: ${c.env.name}${sh.note ? ` (${sh.note})` : ''}`, c.over);
      tx.penaltyId = p.id; save(); return;
    }
    save(); ui.sheet = null; render();
    if (c.verdict === 'need-over') toast(`${c.env.name} exceeded by ${usd(c.over)}. Deducted from next fun money.`, 'warn'); else afterLog(sh.env, amount);
  },
  plannedYes() { const sh = ui.sheet; addTx(sh.env, num(sh.amount), sh.note); save(); ui.sheet = null; render(); afterLog(sh.env, num(sh.amount)); },
  plannedNo() { const sh = ui.sheet; const tx = addTx(sh.env, num(sh.amount), sh.note); const p = ruleBreak(`Impulse purchase over $${state.rules.jailOver} without a hold${sh.note ? ` (${sh.note})` : ''}`, 0); tx.penaltyId = p.id; save(); },

  openHold() { openSheet({ type: 'holdup', stage: 'form', env: state.envelopes.find(e => e.jail)?.id || state.envelopes.find(e => e.want)?.id, reason: '', name: '', price: 0, link: '' }); },
  holdCheck() {
    const sh = ui.sheet;
    if (!(num(sh.price) > 0)) { toast('Enter the price.', 'bad'); return; }
    if (!sh.env) { toast('Choose where the money comes from.', 'bad'); return; }
    sh.stage = 'verdict'; renderSheet();
  },
  holdBack() { ui.sheet.stage = 'form'; renderSheet(); },
  holdBuy() { const sh = ui.sheet; addTx(sh.env, num(sh.price), sh.name); save(); ui.sheet = null; render(); afterLog(sh.env, num(sh.price)); },
  holdSkip() {
    const sh = ui.sheet;
    const j = { id: uid(), name: sh.name || 'Purchase', price: M.round2(num(sh.price)), env: sh.env, reason: sh.reason, link: sh.link, at: nowIso(), until: nowIso(), status: 'skipped', decidedAt: nowIso() };
    state.jail.push(j); save();
    stackSheet(j);
  },
  holdJail(d) {
    const sh = ui.sheet;
    const link = sh.link && safeUrl(sh.link) !== '#' ? safeUrl(sh.link) : '';
    state.jail.push({ id: uid(), name: sh.name || 'Purchase', price: M.round2(num(sh.price)), env: sh.env, reason: sh.reason, link, at: nowIso(), until: jailUntil(!!d.payday), status: 'jailed' });
    save(); ui.sheet = null; ui.tab = 'jail'; render(); toast('Placed on hold. Add hold reminders under Profile → Reminders.');
  },
  holdForce() {
    const sh = ui.sheet;
    const c = M.checkSpend(state, sh.env, num(sh.price), today());
    const tx = addTx(sh.env, num(sh.price), sh.name);
    const p = ruleBreak(c.verdict === 'jail' ? `Skipped the hold: ${sh.name || 'impulse purchase'}` : `${c.verdict === 'locked' ? 'Purchase while locked' : 'Overspent'}: ${sh.name || c.env.name}`, c.verdict === 'jail' ? 0 : c.over);
    tx.penaltyId = p.id; save();
  },

  jailBuy(d) {
    const j = state.jail.find(x => x.id === d.id);
    const c = M.checkSpend(state, j.env, j.price, today());
    if (c.verdict === 'over' || c.verdict === 'locked') { openSheet({ type: 'notEnough', id: j.id }); return; }
    addTx(j.env, j.price, j.name, { fromJail: j.id });
    j.status = 'bought'; j.decidedAt = nowIso(); save(); ui.sheet = null; render(); toast('Purchase added. You waited, so no penalty.');
  },
  jailSkip(d) {
    const j = state.jail.find(x => x.id === d.id);
    j.status = 'skipped'; j.decidedAt = nowIso(); save();
    stackSheet(j);
  },
  jailEarly(d) {
    const j = state.jail.find(x => x.id === d.id);
    if (!confirm(`Release ${j.name} early? This breaks a rule and adds a penalty and a strike.`)) return;
    const c = M.checkSpend(state, j.env, j.price, today());
    const tx = addTx(j.env, j.price, j.name, { fromJail: j.id });
    j.status = 'bought'; j.decidedAt = nowIso();
    const p = ruleBreak(`Released a hold early: ${j.name}`, c.over);
    tx.penaltyId = p.id; save();
  },
  keepLocked(d) { const j = state.jail.find(x => x.id === d.id); j.until = jailUntil(true); save(); ui.sheet = null; render(); toast('Kept on hold until payday.'); },
  buyAnyway(d) {
    const j = state.jail.find(x => x.id === d.id);
    const c = M.checkSpend(state, j.env, j.price, today());
    const tx = addTx(j.env, j.price, j.name, { fromJail: j.id });
    j.status = 'bought'; j.decidedAt = nowIso();
    const p = ruleBreak(`${c.verdict === 'locked' ? 'Purchase while locked' : 'Overspent'}: ${j.name}`, c.over);
    tx.penaltyId = p.id; save();
  },
  stackIt() {
    const sh = ui.sheet;
    addTx(sh.env, sh.amount, `Skipped: ${sh.name}`, { type: 'save' });
    state.savings.balance = M.round2(num(state.savings.balance) + sh.amount);
    save(); ui.sheet = null; render(); toast(`${usd(sh.amount)} added to savings.`);
  },

  todo(d) {
    if (d.kind === 'payday') openSheet({ type: 'payday' });
    else if (d.kind === 'penalty') openSheet({ type: 'penalty', id: d.id });
    else if (d.kind === 'jail') openSheet({ type: 'decide', id: d.id });
    else if (d.kind === 'bill') {
      const b = state.bills.find(x => x.id === d.id);
      if (!confirm(`Mark ${b.name} (${usd(b.amount)}) as paid for ${MONTHS[new Date().getMonth()]}?`)) return;
      (b.paid ||= {})[M.monthKey(today())] = true; save(); render(); toast(`${b.name} marked as paid.`);
    }
  },
  paydayStep(d) {
    const pd = M.paydaySteps(state, today());
    const st = pd.steps.find(s => s.id === d.id);
    const rec = (state.paydays[pd.period.start] ||= {});
    const sign = rec[d.id] ? -1 : 1;
    const amt = rec[d.id] ? Number(rec[d.id]) : M.round2(st.amount);
    const to = d.id === 'extra' ? (rec.extraTo || pd.extraTo) : d.id === 'save' || d.id === 'sweep' ? 'savings' : '';
    if (to === 'savings') state.savings.balance = M.round2(num(state.savings.balance) + sign * amt);
    if (to === 'invest') state.invest.balance = M.round2(num(state.invest.balance) + sign * amt);
    if (to === 'debt') state.invest.debt = M.round2(Math.max(0, num(state.invest.debt) - sign * amt));
    if (sign > 0) { rec[d.id] = amt; if (d.id === 'extra') rec.extraTo = to; } else { delete rec[d.id]; if (d.id === 'extra') delete rec.extraTo; }
    save(); render();
  },
  openPenalty(d) { openSheet({ type: 'penalty', id: d.id }); },
  penaltyDone(d) {
    const p = state.penalties.find(x => x.id === d.id);
    p.done = true; p.doneAt = nowIso();
    if ((p.to || 'savings') === 'savings') state.savings.balance = M.round2(num(state.savings.balance) + p.amount);
    save(); ui.sheet = null; render(); toast('Penalty marked as paid.');
  },
  share(d) {
    if (navigator.share) navigator.share({ text: d.msg }).catch(() => {});
    else { navigator.clipboard?.writeText(d.msg); toast('Message copied.'); }
  },
  closeSheet() { closeSheet(); },
  delItem(d) {
    const tx = state.tx.find(x => x.id === d.id);
    if (!tx) return;
    const pen = tx.penaltyId && state.penalties.find(p => p.id === tx.penaltyId);
    if (!confirm(pen ? `Remove this transaction and its broken rule${pen.amount ? ` (${usd(pen.amount)} penalty)` : ''}? Only do this if it was added by mistake.` : 'Remove this transaction?')) return;
    state.tx = state.tx.filter(x => x.id !== tx.id);
    if (pen) { state.penalties = state.penalties.filter(p => p.id !== pen.id); if (pen.done && (pen.to || 'savings') === 'savings') state.savings.balance = M.round2(num(state.savings.balance) - pen.amount); }
    if (tx.type === 'save') state.savings.balance = M.round2(num(state.savings.balance) - tx.amount);
    if (tx.fromJail) { const j = state.jail.find(x => x.id === tx.fromJail); if (j) { j.status = 'jailed'; j.until = nowIso(); } }
    save(); render(); toast('Transaction removed.');
  },
  balanceSheet() { openSheet({ type: 'balance', val: num(state.savings.balance) }); },
  saveBalance() { state.savings.balance = M.round2(num(ui.sheet.val)); save(); ui.sheet = null; render(); toast('Savings balance updated.'); },
  ladderDone(d) {
    const key = { match: 'gettingMatch', roth: 'rothFunded', more: 'fifteen' }[d.id];
    if (!key) return;
    if (d.id === 'match' && state.invest.k401 !== 'match') { state.invest.k401 = 'match'; }
    state.invest[key] = !state.invest[key]; save(); render();
    if (state.invest[key]) toast('Step completed.');
  },
  toggleSetup(d) { state.setup[d.id] = !state.setup[d.id]; save(); render(); },
  toggleBillPaid(d) { const b = state.bills.find(x => x.id === d.id); const mk = M.monthKey(today()); (b.paid ||= {}); b.paid[mk] = !b.paid[mk]; save(); render(); },
  ics() { download('stacked-reminders.ics', M.buildICS(state, today(), nowIso()), 'text/calendar'); toast('Open the file to add reminders to your calendar.'); },
  backup() { download(`stacked-backup-${today()}.json`, JSON.stringify(state, null, 1), 'application/json'); },
  restore() { $('#restore-file').click(); },
  erase() {
    if (!confirm('Erase all Stacked data on this device? This can\'t be undone. Download a backup first if you want to keep it.')) return;
    localStorage.removeItem(KEY); state = M.freshState(today()); ui.sheet = null; startWizard('onboard'); render();
  },
};
function stackSheet(j) {
  const L = M.ledger(state, today());
  const e = L.envs.find(x => x.env.id === j.env);
  const amount = M.round2(Math.max(0, Math.min(j.price, e ? e.left : 0)));
  ui.sheet = { type: 'stack', price: j.price, amount, env: j.env, name: j.name };
  render();
}

/* ---------------- events ---------------- */

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  if (el.tagName !== 'A') e.preventDefault();
  fn(el.dataset, el, e);
});
document.addEventListener('input', e => {
  const el = e.target;
  if (!el.dataset || !el.dataset.bind) return;
  let v = el.value;
  if ('num' in el.dataset) v = v === '' ? 0 : Number(v);
  const root = el.dataset.root === 'ui' ? ui : el.dataset.root === 'state' ? state : ui.wiz ? ui.wiz.draft : state;
  setPath(root, el.dataset.bind, v);
  if (root === state) save();
  live();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input') && !e.target.matches('[type=url]')) {
    if (ui.sheet?.type === 'log') { e.preventDefault(); ACT.logSubmit(); }
    else if (ui.sheet?.type === 'holdup' && ui.sheet.stage === 'form') { e.preventDefault(); ACT.holdCheck(); }
    else if (ui.wiz && !ui.sheet) { e.preventDefault(); e.target.blur(); ACT.wizNext(); }
  }
  if (e.key === 'Escape' && ui.sheet) closeSheet();
});
$('#restore-file').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || data.v !== 1 || !data.pay) throw new Error('bad');
    state = merge(M.freshState(today()), data); save();
    ui.wiz = state.onboarded ? null : ui.wiz; ui.sheet = null; ui.tab = 'save';
    render(); toast('Backup restored.');
  } catch { toast('That file isn\'t a Stacked backup.', 'bad'); }
});
// Keep countdowns and "today" fresh without interrupting typing.
let lastDay = today();
setInterval(() => {
  const busy = document.activeElement && document.activeElement.matches('input, textarea');
  if (ui.wiz || ui.sheet || busy) return;
  if (ui.tab === 'jail' || today() !== lastDay) { lastDay = today(); render(); }
}, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !ui.wiz && !ui.sheet) { lastDay = today(); render(); maybePayday(false); }
});

render();
if (state.onboarded) maybePayday(false);
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
