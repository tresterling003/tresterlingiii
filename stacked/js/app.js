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
const cash = n => M.money(n, true);
const whole = n => M.money(n, false);
const num = v => Number(v) || 0;

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtDay = s => { const d = M.parseYmd(s); return `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`; };
const fmtLong = s => { const d = M.parseYmd(s); return `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`; };
const fmtMonth = s => { const d = M.parseYmd(s); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
function countdown(iso) {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return 'Ready to decide';
  const h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4);
  return h >= 48 ? `${Math.floor(h / 24)}d ${h % 24}h left` : h >= 1 ? `${h}h ${m}m left` : `${m}m left`;
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const LOGO = '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><rect x="13" y="39" width="36" height="9" rx="3" fill="#1c9a55"/><rect x="17" y="28" width="36" height="9" rx="3" fill="#27b968"/><rect x="11" y="17" width="36" height="9" rx="3" fill="#36e083"/></svg>';
const ICON = {
  save: '<svg viewBox="0 0 24 24"><path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  jail: '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M9 14v3M12 14v3M15 14v3"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  invest: '<svg viewBox="0 0 24 24"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>',
  me: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
};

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
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { toast('Couldn\'t save. Is storage full?', 'bad'); } }

let state = load();
const ui = {
  tab: 'save', sheet: null, wiz: null, showCalc: false,
  calc: { mode: 'hourly', rate: 0, hours: 40, salary: 0, taxPct: 18 },
  growth: null, habit: null,
};

function nextFriday() { const d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return M.ymd(d); }
const PRESET_BILLS = ['Rent / housing', 'Phone', 'Car payment', 'Car insurance', 'Subscriptions (Netflix, Spotify…)', 'Utilities & internet'];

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
const head = (kicker, title, sub = '') => `<p class="kicker">${kicker}</p><h1>${title}</h1>${sub ? `<p class="lead">${sub}</p>` : ''}`;
const bar = (pct, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></i></div>`;
const toLabel = s => s.rules.penaltyTo === 'buddy' ? (s.buddy.name || 'your buddy') : s.rules.penaltyTo === 'anti' ? (s.anti.name || 'your anti-charity') : 'your savings';

function setPath(obj, path, v) {
  const ks = path.split('.');
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = v;
}
const rootFor = r => (r === 'ui' ? ui : r === 'state' ? state : ui.wiz ? ui.wiz.draft : state);

/* ---------------- wizard ---------------- */

const STEP = {
  welcome: () => `
    <div class="welcome">
      <div class="hero-logo">${LOGO}</div>
      <h1 class="display">Stacked</h1>
      <p class="lead">Your money coach. It tells you what to do with every paycheck, how much you can spend today, and cuts you off when you're done.</p>
      <ul class="bullets">
        <li><span>🔒</span><div><b>No bank login. Ever.</b> Your numbers stay on this phone.</div></li>
        <li><span>⛓️</span><div><b>Impulse Jail</b> for TikTok finds and bored buys.</div></li>
        <li><span>💸</span><div><b>Real penalties</b> paid in real money, not points.</div></li>
        <li><span>📈</span><div><b>An invest side</b> with realistic ways to build passive income.</div></li>
      </ul>
      <p class="fine">Takes about 3 minutes. Have a recent paycheck handy.</p>
      <button class="link" data-act="restore">Restore from a backup</button>
    </div>`,
  name: d => `${head('Hi 👋', 'What should I call you?', 'Just for the greeting. You can skip it.')}
    <input class="in big" data-bind="name" value="${esc(d.name)}" placeholder="Your first name" autocomplete="given-name" maxlength="30">`,
  pay: d => {
    const p = d.pay;
    return `${head('Paycheck', 'How do you get paid?')}
    <div class="field"><div class="lbl">How often?</div>${chips('pay.freq', [['weekly', 'Every week'], ['biweekly', 'Every 2 weeks'], ['semimonthly', 'Twice a month'], ['monthly', 'Once a month']], p.freq, '', 'grid2')}</div>
    ${p.freq === 'semimonthly'
      ? `<div class="field"><div class="lbl">Which days?</div>${chips('pay.semi', [['mid', '1st & 15th'], ['end', '15th & last day']], p.semi)}</div>`
      : `<div class="field"><label class="lbl" for="anchor">${p.freq === 'monthly' ? 'Next payday (same day every month)' : 'Next payday'}</label><input id="anchor" class="in" type="date" data-bind="pay.anchor" value="${esc(p.anchor)}"></div>`}
    <div class="field"><label class="lbl">Take-home pay per paycheck <span class="hint">what actually lands in your account</span></label>${moneyIn('pay.amount', p.amount, '0')}</div>
    <button class="link" data-act="toggleCalc">${ui.showCalc ? 'Hide the calculator' : 'Not sure? Calculate it →'}</button>
    ${ui.showCalc ? calcBox(d) : ''}`;
  },
  bills: d => `${head('Bills', 'What do you have to pay every month?', 'Rent, phone, car, subscriptions, minimum debt payments. Leave a row at $0 to skip it.')}
    <div class="bills">${d.bills.map((b, i) => `
      <div class="bill-row">
        <input class="in" data-bind="bills.${i}.name" value="${esc(b.name)}" placeholder="Bill name" aria-label="Bill name">
        <div class="bill-nums">
          ${moneyIn(`bills.${i}.amount`, b.amount, '0', 'aria-label="Amount per month"')}
          <label class="due"><span>Due day</span><input type="number" inputmode="numeric" min="1" max="31" data-bind="bills.${i}.due" data-num value="${b.due || ''}" placeholder="—" aria-label="Day of month it's due"></label>
          <button class="icon-btn" data-act="rmBill" data-i="${i}" aria-label="Remove">${ICON.x}</button>
        </div>
      </div>`).join('')}
    </div>
    <button class="btn ghost" data-act="addBill">+ Add a bill</button>
    <div id="bills-total" class="summary">${billsTotal(d)}</div>`,
  everyday: d => `${head('Everyday spending', 'What do you spend in a month?', 'Your best guess is fine. These become your envelopes: each paycheck fills them and they reset on payday.')}
    <button class="btn ghost" data-act="suggestEnv">✨ Suggest amounts for me</button>
    <div class="envs-in">${d.envelopes.map((e, i) => `
      <div class="env-in">
        <div class="env-name"><span class="emo">${e.emoji}</span><div><b>${esc(e.name)}</b><small id="pc-${e.id}">${pcHint(d, e)}</small></div></div>
        ${moneyIn(`envelopes.${i}.monthly`, e.monthly, '0', `aria-label="${esc(e.name)} per month"`)}
      </div>`).join('')}
    </div>
    <div id="every-sum" class="summary">${everySum(d)}</div>`,
  goal: d => `${head('Your goal', 'Where do you want your savings to be?', 'Think "this time next year." Pick a number that would feel amazing.')}
    ${chips('goal.target', [[1000, '$1,000'], [2500, '$2,500'], [5000, '$5,000'], [10000, '$10,000']], num(d.goal.target), '', 'grid4')}
    <div class="field"><label class="lbl">Savings goal</label>${moneyIn('goal.target', d.goal.target, '5000')}</div>
    <div class="field"><label class="lbl" for="gdate">By</label><input id="gdate" class="in" type="date" data-bind="goal.date" value="${esc(d.goal.date)}"></div>
    <div class="field"><label class="lbl">How much is in savings right now?</label>${moneyIn('savings.balance', d.savings.balance, '0')}</div>
    <div id="goal-per" class="summary">${goalPer(d)}</div>`,
  safety: d => {
    const v = d.invest;
    return `${head('Safety net', 'A few quick money questions', 'These decide what your extra money does on the Invest side.')}
    <div class="field"><label class="lbl">Credit card debt (total)</label>${moneyIn('invest.debt', v.debt, '0')}</div>
    ${num(v.debt) > 0 ? `<div class="field"><label class="lbl">Interest rate (APR) <span class="hint">on your statement; most cards are 20–30%</span></label><label class="money"><input type="number" inputmode="decimal" data-bind="invest.debtApr" data-num value="${v.debtApr || ''}" placeholder="24"><span>%</span></label></div>` : ''}
    <div class="field"><div class="lbl">Does your job offer a 401(k)?</div>${chips('invest.k401', [['match', 'Yes, with a match'], ['nomatch', 'Yes, no match'], ['no', 'No'], ['unsure', 'Not sure']], v.k401, '', 'grid2')}</div>
    ${v.k401 === 'match' ? `<div class="field"><div class="lbl">Are you putting in enough to get the whole match?</div>${chips('invest.gettingMatch', [[true, 'Yes'], [false, 'No / not sure']], !!v.gettingMatch)}</div>` : ''}
    ${v.k401 === 'unsure' ? '<p class="hint">Ask HR this week: "Do we have a 401(k) match?" It\'s free money if so.</p>' : ''}
    <div class="field"><div class="lbl">Do you have a Roth IRA you put money in?</div>${chips('invest.rothFunded', [[true, 'Yes'], [false, 'No']], !!v.rothFunded)}</div>
    <div class="field"><label class="lbl">Already invested anywhere? <span class="hint">401(k), IRA, stocks. Optional.</span></label>${moneyIn('invest.balance', v.balance, '0')}</div>`;
  },
  weak: d => `${head('Weak spots', 'Where does your money leak?', 'Pick all that apply. Your coaching tips will match.')}
    <div class="weak">${C.WEAK_SPOTS.map(w => `<button class="weak-btn ${d.weak.includes(w.id) ? 'on' : ''}" data-act="toggleWeak" data-id="${w.id}"><span>${w.emoji}</span>${esc(w.label)}<i>${ICON.check}</i></button>`).join('')}</div>`,
  rules: d => {
    const r = d.rules;
    const pen = r.penaltyMode === 'off' ? 'off' : r.penaltyMode === 'overage' ? 'overage' : 'flat' + r.penaltyAmount;
    const toHint = { savings: 'It leaves your spending money, so you feel it, but it still counts toward your goal.', buddy: 'They keep it. Real loss. Pick someone who will actually take your money.', anti: 'The strongest one: your money goes to something you\'d hate to support, like a rival school\'s booster club.' }[r.penaltyTo];
    return `${head('Rules & penalties', 'How strict should I be?', 'The app can\'t freeze your card, but these hit your real wallet. Make them sting a little.')}
    <div class="field"><div class="lbl">Impulse Jail: anything over</div>${chips('rules.jailOver', [[10, '$10'], [20, '$20'], [50, '$50'], [100, '$100']], num(r.jailOver), '', 'grid4')}<p class="hint">Fun and gift buys this big wait in jail before you can buy them.</p></div>
    <div class="field"><div class="lbl">Jail time</div>${chips('rules.jailHours', [[24, '24 hours'], [48, '48 hours'], [72, '3 days'], [168, '1 week']], num(r.jailHours), '', 'grid4')}</div>
    <div class="field"><div class="lbl">Break a rule and you pay</div>
      <div class="chips grid2">${[['flat5', '$5'], ['flat10', '$10'], ['flat20', '$20'], ['overage', 'What I overspent'], ['off', 'No money penalty']].map(([v, l]) => `<button class="chip ${pen === v ? 'on' : ''}" data-act="setPenalty" data-val="${v}">${l}</button>`).join('')}</div>
      <p class="hint">Rules: overspending a want envelope, buying while cut off, or skipping Jail.</p></div>
    ${r.penaltyMode !== 'off' ? `<div class="field"><div class="lbl">Penalty money goes to</div>${chips('rules.penaltyTo', [['savings', 'My savings'], ['buddy', 'My accountability buddy'], ['anti', 'A cause I can\'t stand']], r.penaltyTo)}<p class="hint">${toHint}</p></div>` : ''}
    ${r.penaltyTo === 'anti' && r.penaltyMode !== 'off' ? `<div class="field"><label class="lbl">Anti-charity name</label><input class="in" data-bind="anti.name" value="${esc(d.anti.name)}" placeholder="e.g. Rival High booster club"></div>
      <div class="field"><label class="lbl">Donation link</label><input class="in" type="url" inputmode="url" data-bind="anti.link" value="${esc(d.anti.link)}" placeholder="https://…"></div>` : ''}
    <div class="field"><div class="lbl">Accountability buddy <span class="hint">gets your "I broke my rule" text</span></div>
      <div class="row2"><input class="in" data-bind="buddy.name" value="${esc(d.buddy.name)}" placeholder="Their name"><input class="in" type="tel" inputmode="tel" data-bind="buddy.phone" value="${esc(d.buddy.phone)}" placeholder="Phone number"></div>
      ${r.penaltyTo === 'buddy' && r.penaltyMode !== 'off' ? `<input class="in mt" type="url" inputmode="url" data-bind="buddy.payLink" value="${esc(d.buddy.payLink)}" placeholder="Their Venmo / Cash App / PayPal.me link">` : ''}
    </div>
    <div class="field"><div class="lbl">3 strikes rule</div>${chips('rules.strikes', [[3, '3 strikes = half fun money next paycheck'], [0, 'Off']], num(r.strikes))}</div>`;
  },
  plan: d => planView(d),
};

function calcBox(d) {
  const c = ui.calc;
  return `<div class="calc">
    ${chips('calc.mode', [['hourly', 'Hourly'], ['salary', 'Salary']], c.mode, 'ui')}
    ${c.mode === 'hourly'
      ? `<div class="row2"><div class="field"><label class="lbl">Pay per hour</label>${moneyIn('calc.rate', c.rate, '15', '', 'ui')}</div><div class="field"><label class="lbl">Hours a week</label><input class="in" type="number" inputmode="decimal" data-root="ui" data-bind="calc.hours" data-num value="${c.hours || ''}" placeholder="40"></div></div>`
      : `<div class="field"><label class="lbl">Yearly salary</label>${moneyIn('calc.salary', c.salary, '45000', '', 'ui')}</div>`}
    <div class="field"><label class="lbl">Taxes taken out: <b id="tax-val">${c.taxPct}%</b></label><input type="range" min="5" max="35" step="1" data-root="ui" data-bind="calc.taxPct" data-num value="${c.taxPct}" aria-label="Tax percent">
      <p class="hint">Rough guide: 15–18% in states with no income tax (like Texas or Florida), 20–25% elsewhere. A real paystub beats a guess.</p></div>
    <div id="calc-result" class="calc-out">${calcResult(d)}</div>
  </div>`;
}
function calcResult(d) {
  const r = M.takeHome({ ...ui.calc, freq: d.pay.freq });
  return r.perCheck > 0 ? `<div>≈ <b>${cash(Math.round(r.perCheck))}</b> per paycheck<small>${whole(r.perMonth)} a month after tax</small></div><button class="btn sm primary" data-act="useCalc">Use this</button>` : '<div class="muted">Fill in your pay to see your take-home.</div>';
}
function billsTotal(d) {
  const t = d.bills.reduce((a, b) => a + num(b.amount), 0);
  return `Bills: <b>${whole(t)}/month</b> · ${whole(M.perCheck(t, d.pay.freq))} from each paycheck`;
}
const pcHint = (d, e) => `${whole(M.perCheck(e.monthly, d.pay.freq))} per paycheck${e.jail ? ' · Jail rules' : ''}`;
function everySum(d) {
  const incomeM = M.perMonth(d.pay.amount, d.pay.freq);
  const billsM = d.bills.reduce((a, b) => a + num(b.amount), 0);
  const everyM = d.envelopes.reduce((a, e) => a + num(e.monthly), 0);
  const left = incomeM - billsM - everyM;
  return `<div class="math"><span>Pay per month</span><b>${whole(incomeM)}</b><span>− Bills</span><b>${whole(billsM)}</b><span>− Everyday</span><b>${whole(everyM)}</b><span class="tot">Left to save</span><b class="tot ${left < 0 ? 'neg' : 'pos'}">${whole(left)}</b></div>`;
}
function goalPer(d) {
  if (!num(d.goal.target)) return 'Add a goal to see what to save each paycheck.';
  const plan = M.buildPlan(d, today());
  if (plan.needed <= 0) return 'You\'re already there! 🎉 Try a bigger goal.';
  return `That's <b>${whole(Math.ceil(plan.goalPer))} every paycheck</b> for ${plural(plan.checks, 'paycheck')}.${!plan.ok ? `<br><span class="warn">Your plan only has ${whole(Math.max(0, plan.available))} left per paycheck. We'll fix that on the last step.</span>` : ''}`;
}

function planView(d) {
  const t = today();
  const plan = M.buildPlan(d, t);
  const extraName = { savings: 'Emergency fund', debt: 'Debt payoff', invest: 'Investing' }[plan.extraTo];
  const segs = [['Bills', plan.bills, 'c-bills'], ['Needs (groceries, gas)', plan.needs, 'c-needs'], ['Wants (food out, fun, gifts)', plan.wants, 'c-wants'], ['Savings goal', plan.save, 'c-save'], [extraName, plan.extra, 'c-extra']].filter(s => s[1] > 0.5);
  const total = Math.max(plan.income, segs.reduce((a, s) => a + s[1], 0)) || 1;
  let fix = '';
  if (!plan.ok) {
    const { cuts, stillShortM } = M.suggestCuts(d, plan);
    const fd = M.feasibleGoalDate(d, plan, t);
    fix = `<div class="card warn-card">
      <b>${plan.available < 0 ? `Your bills and spending are ${whole(-plan.available)} more than each paycheck.` : `To hit ${whole(d.goal.target)} by ${fmtLong(d.goal.date)} you need ${whole(plan.goalPer)} per paycheck, but only ${whole(plan.available)} is left.`}</b>
      <p>Pick a fix:</p>
      ${cuts.length ? `<button class="btn" data-act="applyCuts">Cut wants: ${cuts.map(c => `${esc(c.name)} −${whole(c.cut)}/mo`).join(', ')}</button>` : ''}
      ${fd && plan.available > 0 ? `<button class="btn" data-act="applyDate" data-val="${fd}">Move my goal to ${fmtMonth(fd)}</button>` : ''}
      ${stillShortM > 0.5 && plan.available < 0 ? '<p class="hint">Even with cuts it doesn\'t fit. Look hard at the biggest bills (phone plan, car, subscriptions) or ways to add hours. It\'s fixable; it just has to be honest.</p>' : ''}
    </div>`;
  }
  const r = d.rules;
  return `${head('Your plan', `Each paycheck, your ${whole(plan.income)} gets split like this`)}
    <div class="split">${segs.map(s => `<i class="${s[2]}" style="width:${(s[1] / total * 100).toFixed(2)}%"></i>`).join('')}</div>
    <div class="legend">${segs.map(s => `<div><span class="dot ${s[2]}"></span>${s[0]}<b>${whole(s[1])}</b></div>`).join('')}</div>
    ${fix}
    <div class="card">
      <h3>Every payday, Stacked tells you to:</h3>
      <ol class="steps">
        ${plan.save > 0 ? `<li>Move <b>${whole(plan.save)}</b> to savings first</li>` : ''}
        ${plan.wants > 0 ? `<li>Put <b>${whole(plan.wants)}</b> of fun money on your spending card</li>` : ''}
        ${plan.extra >= 1 ? `<li>Send <b>${whole(plan.extra)}</b> extra to ${extraName.toLowerCase()}</li>` : ''}
        <li>Leave <b>${whole(plan.bills + plan.needs)}</b> for bills and needs</li>
      </ol>
    </div>
    <div class="card">
      <h3>Your rules</h3>
      <ul class="rules-sum">
        <li>⛓️ Fun or gift buys over <b>$${r.jailOver}</b> wait <b>${r.jailHours >= 168 ? '1 week' : r.jailHours + ' hours'}</b> in Impulse Jail.</li>
        <li>🔒 Fun money hits $0 → you're cut off until payday.</li>
        <li>💸 ${r.penaltyMode === 'off' ? 'No money penalty, but overspending still comes out of your next paycheck.' : `Break a rule → <b>${r.penaltyMode === 'overage' ? 'what you overspent' : '$' + r.penaltyAmount}</b> goes to ${esc(toLabel(d))}.`}</li>
        ${num(r.strikes) ? '<li>⚾ 3 strikes in one paycheck → next paycheck\'s fun money is cut in half.</li>' : ''}
      </ul>
    </div>`;
}

function viewWizard() {
  const w = ui.wiz, id = w.steps[w.i], d = w.draft;
  const pct = ((w.i + 1) / w.steps.length) * 100;
  const last = w.i === w.steps.length - 1;
  const cta = id === 'welcome' ? 'Let\'s go' : last ? (w.mode === 'onboard' ? 'Start stacking 🚀' : 'Save') : id === 'name' && !d.name ? 'Skip' : 'Next';
  const canBack = w.i > 0 || w.mode !== 'onboard';
  return `<div class="wiz" data-view="wiz-${id}">
    ${id === 'welcome' ? '' : `<div class="wiz-top">${canBack ? `<button class="icon-btn" data-act="wizBack" aria-label="Back">${ICON.back}</button>` : '<span class="icon-btn"></span>'}<div class="prog"><i style="width:${pct}%"></i></div>${w.mode !== 'onboard' ? `<button class="icon-btn" data-act="wizClose" aria-label="Close">${ICON.x}</button>` : '<span class="icon-btn"></span>'}</div>`}
    <div class="wiz-body">${STEP[id](d)}</div>
    <div class="wiz-foot"><button class="btn primary big wide" data-act="wizNext">${cta}</button></div>
  </div>`;
}

/* ---------------- main screens ---------------- */

function header(title) {
  return `<header class="top"><div class="brand">${LOGO}<span>${title}</span></div><div class="date">${fmtDay(today())}</div></header>`;
}

function viewSave() {
  const t = today();
  const s = M.safeToSpend(state, t);
  const L = s.ledger, p = s.period;
  const todo = M.todos(state, t, nowIso());
  const owed = state.penalties.filter(x => !x.done && x.amount > 0);
  const funId = M.funEnvelopeId(state);
  const fun = L.envs.find(e => e.env.id === funId);
  const locked = fun && fun.left <= 0.005 && (fun.base > 0);
  const maxS = num(state.rules.strikes);
  const plan = M.buildPlan(state, t);
  const g = state.goal, bal = num(state.savings.balance);
  const gp = num(g.target) ? (bal / num(g.target)) * 100 : 0;
  const tips = [...state.weak.flatMap(w => C.TIPS[w] || []), ...C.TIPS.general];
  const tip = tips[Math.floor(M.daysBetween('2026-01-01', t)) % tips.length];
  const items = [...state.tx.map(x => ({ ...x, k: 'tx' })), ...state.penalties.map(x => ({ ...x, k: 'pen' }))].sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 12);
  const envMap = Object.fromEntries(state.envelopes.map(e => [e.id, e]));
  const lt = s.leftToday;

  return `${header(state.name ? `Hey ${esc(state.name)}` : 'Stacked')}
  ${owed.length ? `<button class="banner bad" data-act="openPenalty" data-id="${owed[0].id}"><b>🚨 You owe ${cash(owed.reduce((a, x) => a + x.amount, 0))} in penalties</b><span>It's already out of your fun money. Pay it to clear this. ${ICON.chev}</span></button>` : ''}
  <section class="hero ${lt < 0 ? 'neg' : locked ? 'locked' : ''}">
    <div class="hero-row"><span class="pill">Payday ${fmtDay(p.end)} · ${plural(p.daysLeft, 'day')}</span>${maxS ? `<span class="strikes" title="Strikes this paycheck">${Array.from({ length: maxS }, (_, i) => `<i class="${i < L.strikes ? 'on' : ''}"></i>`).join('')}</span>` : ''}</div>
    <div class="label">Safe to spend today</div>
    <div class="big">${whole(Math.max(0, Math.floor(lt)))}</div>
    <div class="sub">${lt < 0 ? `Over today by ${cash(-lt)}. Tomorrow's number shrinks.` : `${whole(Math.max(0, s.periodLeft))} left until payday`}</div>
    ${locked ? '<div class="lockline">🔒 Fun money is gone. You\'re cut off until payday.</div>' : fun ? `<div class="subline">Fun money left: <b>${cash(Math.max(0, fun.left))}</b></div>` : ''}
  </section>
  <div class="actions">
    <button class="act-btn hold" data-act="openHold"><span>🤔</span>Want to buy<br>something?</button>
    <button class="act-btn log" data-act="openLog"><span>＋</span>Log<br>spending</button>
  </div>
  <section class="card">
    <h2>Do this now</h2>
    ${todo.length ? `<div class="todos">${todo.map(x => `<button class="todo k-${x.kind}" data-act="todo" data-kind="${x.kind}" data-id="${x.id || ''}"><span class="ti">${{ payday: '💰', penalty: '🚨', jail: '⛓️', bill: '🧾' }[x.kind]}</span><span class="tt"><b>${esc(x.title)}</b><small>${esc(x.detail)}</small></span>${ICON.chev}</button>`).join('')}</div>` : '<p class="empty">✅ All caught up. Nothing to do right now.</p>'}
  </section>
  <section class="card">
    <div class="card-head"><h2>This paycheck</h2><span class="muted">${fmtDay(p.start).replace(/^\w+, /, '')} – ${fmtDay(M.addDays(p.end, -1)).replace(/^\w+, /, '')}</span></div>
    ${L.carryIn > 0.5 ? `<p class="note bad">−${cash(L.carryIn)} from fun money: paying back last paycheck's overspending.</p>` : ''}
    ${L.halved ? '<p class="note bad">Fun money cut in half: 3 strikes last paycheck.</p>' : ''}
    <div class="envs">${L.envs.filter(e => e.base > 0 || e.spent > 0).map(e => {
      const lv = M.envLevel(e);
      const pct = e.allowance > 0 ? (Math.max(0, e.left) / e.allowance) * 100 : 0;
      return `<button class="env lv-${lv}" data-act="openLog" data-env="${e.env.id}">
        <div class="env-top"><span>${e.env.emoji} ${esc(e.env.name)}</span><b>${lv === 'over' ? `${cash(-e.left)} over` : `${cash(Math.max(0, e.left))} left`}</b></div>
        ${bar(pct)}
        <div class="env-sub">${cash(e.spent + e.penalties)} of ${cash(e.allowance)} used${e.penalties ? ` (incl. ${cash(e.penalties)} penalties)` : ''}${(lv === 'out' || lv === 'over') && e.env.want ? '<span class="tag red">LOCKED</span>' : ''}</div>
      </button>`;
    }).join('') || '<p class="empty">No envelopes yet. Add amounts in Me → Edit my plan.</p>'}</div>
  </section>
  ${num(g.target) ? `<section class="card goal">
    <div class="card-head"><h2>🎯 Savings goal</h2><button class="link sm" data-act="balanceSheet">Update</button></div>
    <div class="goal-nums"><b>${whole(bal)}</b><span>of ${whole(g.target)} by ${fmtLong(g.date)}</span></div>
    ${bar(gp, 'green')}
    <p class="muted">${bal >= num(g.target) ? 'Goal hit! 🎉 Time to set a new one in Me.' : plan.short > 0.5 ? `<span class="warn">Behind: you need ${whole(plan.goalPer)} per paycheck but your plan has ${whole(plan.save)}.</span>` : `Save <b>${whole(Math.ceil(plan.goalPer))}</b> each paycheck to hit it.`}</p>
  </section>` : ''}
  <section class="card tip"><h2>Coach says</h2><p>${esc(tip)}</p></section>
  <section class="card">
    <h2>Recent</h2>
    ${items.length ? `<div class="activity">${items.map(x => x.k === 'tx'
      ? `<div class="act-row"><span class="ai">${x.type === 'save' ? '🏦' : envMap[x.env]?.emoji || '💳'}</span><span class="at"><b>${esc(x.note || envMap[x.env]?.name || 'Spending')}</b><small>${fmtDay(x.day)}${x.type === 'save' ? ' · moved to savings' : ''}</small></span><b class="${x.type === 'save' ? 'pos' : ''}">${x.type === 'save' ? '' : '−'}${cash(x.amount)}</b><button class="icon-btn sm" data-act="delItem" data-k="tx" data-id="${x.id}" aria-label="Delete">${ICON.x}</button></div>`
      : `<div class="act-row pen"><span class="ai">🚨</span><span class="at"><b>${esc(x.reason)}</b><small>${fmtDay(x.day)} · ${x.amount > 0 ? (x.done ? 'penalty paid' : 'penalty owed') : 'strike'}</small></span><b class="neg">${x.amount > 0 ? '−' + cash(x.amount) : ''}</b><span class="icon-btn sm"></span></div>`).join('')}</div>` : '<p class="empty">Nothing logged yet. Tap ＋ after you buy something.</p>'}
  </section>`;
}

function viewJail() {
  const now = nowIso();
  const active = state.jail.filter(j => j.status === 'jailed').sort((a, b) => a.until.localeCompare(b.until));
  const ready = active.filter(j => j.until <= now), locked = active.filter(j => j.until > now);
  const done = state.jail.filter(j => j.status !== 'jailed').sort((a, b) => (b.decidedAt || '').localeCompare(a.decidedAt || ''));
  const kept = state.jail.filter(j => j.status === 'skipped').reduce((a, j) => a + num(j.price), 0);
  const envName = id => state.envelopes.find(e => e.id === id)?.name || '';
  const row = j => {
    const total = new Date(j.until) - new Date(j.at);
    const pct = total > 0 ? Math.min(100, ((Date.now() - new Date(j.at)) / total) * 100) : 100;
    return `<div class="jail-item">
      <div class="ji-top"><b>${esc(j.name)}</b><b>${cash(j.price)}</b></div>
      <div class="ji-sub">${esc(C.REASONS.find(r => r.id === j.reason)?.label || '')}${j.reason ? ' · ' : ''}${esc(envName(j.env))}${j.link ? ` · <a href="${esc(j.link)}" target="_blank" rel="noopener noreferrer">link</a>` : ''}</div>
      ${j.until <= now ? `<div class="ji-actions"><button class="btn sm" data-act="jailBuy" data-id="${j.id}">Still want it: buy</button><button class="btn sm primary" data-act="jailSkip" data-id="${j.id}">Skip it, keep ${cash(j.price)}</button></div>`
        : `${bar(pct, 'purple')}<div class="ji-foot"><span>🔒 ${countdown(j.until)}</span><button class="link sm danger" data-act="jailEarly" data-id="${j.id}">Let out early</button></div>`}
    </div>`;
  };
  return `${header('Impulse Jail')}
  <section class="hero jail-hero">
    <div class="label">Real money you didn't spend</div>
    <div class="big">${whole(kept)}</div>
    <div class="sub">${kept > 0 ? `If that went into an index fund for 10 years: ≈ ${whole(kept * Math.pow(1.07, 10))}` : 'Every skipped buy adds up here.'}</div>
  </section>
  <button class="btn primary big wide" data-act="openHold">⛓️ Put something in jail</button>
  <p class="center muted">See it on TikTok? Bored? Lock it up for ${state.rules.jailHours >= 168 ? 'a week' : state.rules.jailHours + ' hours'}. Most of the time you won't want it anymore.</p>
  ${ready.length ? `<section class="card"><h2>Time's up. Decide</h2>${ready.map(row).join('')}</section>` : ''}
  <section class="card"><h2>Locked up</h2>${locked.length ? locked.map(row).join('') : '<p class="empty">Jail\'s empty.</p>'}</section>
  ${done.length ? `<section class="card"><h2>History</h2><div class="activity">${done.slice(0, 20).map(j => `<div class="act-row"><span class="ai">${j.status === 'skipped' ? '✅' : '🛍️'}</span><span class="at"><b>${esc(j.name)}</b><small>${j.status === 'skipped' ? 'Skipped' : 'Bought'}${j.decidedAt ? ' · ' + fmtDay(M.ymd(new Date(j.decidedAt))) : ''}</small></span><b class="${j.status === 'skipped' ? 'pos' : ''}">${j.status === 'skipped' ? '+' : '−'}${cash(j.price)}</b></div>`).join('')}</div></section>` : ''}`;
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
  if (cur.id === 'starter' || cur.id === 'full') progress = `<div class="goal-nums"><b>${whole(cur.have)}</b><span>of ${whole(cur.target)}</span></div>${bar((cur.have / cur.target) * 100, 'green')}<button class="btn sm" data-act="balanceSheet">Update savings balance</button>`;
  else if (cur.id === 'debt') progress = `<div class="field"><label class="lbl">Card debt left</label>${moneyIn('invest.debt', state.invest.debt, '0', '', 'state')}</div><p class="hint">Update it after each payment. This step clears at $0.</p>`;
  else if (['match', 'roth', 'more'].includes(cur.id)) progress = `<button class="btn primary" data-act="ladderDone" data-id="${cur.id}">${ICON.check} I did this</button>`;
  const presetOn = C.PRESETS.find(p => p.rate === ui.growth.rate);
  return `${header('Invest')}
  <p class="disclaimer">Education, not financial advice. Nothing here is a promise of returns.</p>
  <section class="card next-move">
    <p class="kicker">Your next move · step ${steps.indexOf(cur) + 1} of ${steps.length}</p>
    <h2>${esc(cur.title)}</h2>
    <p>${esc(how.why)}</p>
    <h3>Do this week</h3>
    <ol class="steps">${how.do.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
    ${progress}
  </section>
  <section class="card">
    <h2>The order that works</h2>
    <ol class="ladder">${steps.map((s, i) => `<li class="st-${s.status}"><button data-act="ladderDone" data-id="${s.id}" ${['match', 'roth', 'more'].includes(s.id) ? '' : 'disabled'}><span class="ln">${s.status === 'done' ? ICON.check : s.status === 'skip' ? '–' : i + 1}</span><span>${esc(s.title)}${s.status === 'skip' ? ' <small>(no match at your job)</small>' : ''}</span></button></li>`).join('')}</ol>
    <p class="hint">Plan extra per paycheck right now: <b>${whole(plan.extra)}</b>${plan.extra >= 1 ? ` → ${{ savings: 'emergency fund', debt: 'debt payoff', invest: 'investing' }[plan.extraTo]}` : ''}.</p>
  </section>
  <section class="card">
    <h2>💤 Money while you sleep</h2>
    <p class="muted">What steady investing could grow into.</p>
    <div class="row2">
      <div class="field"><label class="lbl">Start with</label>${moneyIn('growth.start', ui.growth.start, '0', '', 'ui')}</div>
      <div class="field"><label class="lbl">Add each month</label>${moneyIn('growth.monthly', ui.growth.monthly, '100', '', 'ui')}</div>
    </div>
    <div class="field"><label class="lbl">For <b id="yrs">${ui.growth.years} years</b></label><input type="range" min="1" max="40" data-root="ui" data-bind="growth.years" data-num value="${ui.growth.years}" aria-label="Years"></div>
    <div class="field"><div class="lbl">Growth rate</div>${chips('growth.rate', C.PRESETS.map(p => [p.rate, `${p.label} ${p.rate}%`]), ui.growth.rate, 'ui', 'grid2')}<p class="hint">${esc(presetOn?.note || '')}</p></div>
    <div id="growth-out">${growthOut()}</div>
  </section>
  <section class="card">
    <h2>🍟 Habit → wealth</h2>
    <div class="field"><label class="lbl">What you spend a week on fast food / takeout</label>${moneyIn('habit.weekly', ui.habit.weekly, '25', '', 'ui')}</div>
    <div id="habit-out">${habitOut()}</div>
  </section>
  ${C.OPTIONS.map((g, gi) => `<section class="card">
    <h2>${esc(g.group)}</h2><p class="muted">${esc(g.blurb)}</p>
    ${g.items.map(o => `<details class="opt"><summary><span>${esc(o.name)}</span><span class="tag ${['green', 'blue', 'amber'][gi]}">${['Guaranteed', 'Account', 'Market risk'][gi]}</span></summary>
      <dl>
        <dt>Safety</dt><dd>${esc(o.safe)}</dd>
        <dt>Return</dt><dd>${esc(o.ret)}</dd>
        <dt>Getting money out</dt><dd>${esc(o.access)}</dd>
        <dt>Best for</dt><dd>${esc(o.best)}</dd>
        ${o.limit ? `<dt>Yearly limit</dt><dd>${limText(o.limit)}</dd>` : ''}
        <dt>How to start</dt><dd>${esc(o.how)}</dd>
      </dl></details>`).join('')}
  </section>`).join('')}
  <section class="card">
    <h2>🚫 Skip these</h2>
    <div class="skips">${C.SKIP.map(x => `<div><b>${esc(x.name)}</b><p>${esc(x.why)}</p></div>`).join('')}</div>
  </section>
  <p class="disclaimer">"For sure" money (savings, CDs, Treasuries) is guaranteed but grows slowly. Index funds have historically grown much more over 10+ years, but they can drop a lot in any single year. Limits: IRS announcements for ${lim.year}${nextLim ? ` and ${nextLim.year}` : ''}. Rates change; check before you open anything.</p>`;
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
    return `<rect x="${(i * bw + bw * 0.15).toFixed(1)}" y="${(h - vh).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${vh.toFixed(1)}" rx="2" class="gb"/><rect x="${(i * bw + bw * 0.15).toFixed(1)}" y="${(h - ch).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${ch.toFixed(1)}" rx="2" class="cb"/>`;
  }).join('');
  return `<div class="g-big">${whole(g.value)}</div>
    <div class="g-sub">after ${plural(ui.growth.years, 'year')}. You put in <b>${whole(g.contributed)}</b>; growth added <b class="pos">${whole(g.earned)}</b>.</div>
    <svg class="chart" viewBox="0 0 ${w} ${h + 16}" role="img" aria-label="Growth over ${ui.growth.years} years to ${whole(g.value)}">${bars}<text x="2" y="${h + 13}">Year 1</text><text x="${w - 2}" y="${h + 13}" text-anchor="end">Year ${ui.growth.years}</text></svg>
    <div class="chart-key"><span><i class="cb"></i>What you put in</span><span><i class="gb"></i>Growth</span></div>
    <div class="g-inc">≈ <b>${whole(g.monthlyIncome)}/month</b> of passive income after that, using the 4% rule<small>The 4% rule: you can usually take out about 4% of a broad, diversified portfolio each year without running out over 30 years. A rule of thumb, not a guarantee.</small></div>`;
}
function habitOut() {
  const m = num(ui.habit.weekly) * 52 / 12;
  const v = y => M.growth({ monthly: m, years: y, rate: 7 }).value;
  return `<p>That's <b>${whole(m * 12)} a year</b>. Invested instead at 7%:</p><div class="habit"><div><small>10 years</small><b>${whole(v(10))}</b></div><div><small>20 years</small><b>${whole(v(20))}</b></div><div><small>30 years</small><b>${whole(v(30))}</b></div></div><p class="hint">Not "never eat out." Cut it in half and invest the difference.</p>`;
}

function viewMe() {
  const t = today(), mk = M.monthKey(t);
  const plan = M.buildPlan(state, t);
  const r = state.rules;
  const setupDone = C.CUTOFF_STEPS.filter(s => state.setup[s.id]).length;
  return `${header('Me')}
  <section class="card">
    <div class="card-head"><h2>My plan</h2><button class="btn sm" data-act="editPlan">Edit</button></div>
    <div class="kv"><span>Paid</span><b>${whole(state.pay.amount)} ${M.FREQ_LABEL[state.pay.freq]}</b></div>
    <div class="kv"><span>Bills</span><b>${whole(plan.billsM)}/mo</b></div>
    <div class="kv"><span>Everyday envelopes</span><b>${whole(plan.everyM)}/mo</b></div>
    <div class="kv"><span>Savings goal</span><b>${num(state.goal.target) ? `${whole(state.goal.target)} by ${fmtLong(state.goal.date)}` : '—'}</b></div>
    <div class="kv"><span>To savings each paycheck</span><b>${whole(plan.save)}</b></div>
  </section>
  <section class="card">
    <h2>Balances</h2>
    <p class="hint">Update these when you check your bank. Stacked never sees your bank.</p>
    <div class="field"><label class="lbl">Savings account</label>${moneyIn('savings.balance', state.savings.balance, '0', '', 'state')}</div>
    <div class="field"><label class="lbl">Invested (401(k), IRA, brokerage)</label>${moneyIn('invest.balance', state.invest.balance, '0', '', 'state')}</div>
    <div class="field"><label class="lbl">Credit card debt</label>${moneyIn('invest.debt', state.invest.debt, '0', '', 'state')}</div>
  </section>
  <section class="card">
    <div class="card-head"><h2>Make the cutoff real</h2><span class="muted">${setupDone}/${C.CUTOFF_STEPS.length}</span></div>
    <p class="hint">Stacked can't freeze your card. These steps make "cut off" actually mean cut off, no bank login needed.</p>
    <div class="checks">${C.CUTOFF_STEPS.map(s => `<button class="check ${state.setup[s.id] ? 'on' : ''}" data-act="toggleSetup" data-id="${s.id}"><span class="box">${ICON.check}</span><span><b>${esc(s.title)}</b><small>${esc(s.detail)}</small></span></button>`).join('')}</div>
  </section>
  <section class="card">
    <div class="card-head"><h2>Rules & penalties</h2><button class="btn sm" data-act="editRules">Change</button></div>
    <ul class="rules-sum">
      <li>⛓️ Over <b>$${r.jailOver}</b> → Jail for <b>${r.jailHours >= 168 ? '1 week' : r.jailHours + 'h'}</b></li>
      <li>💸 ${r.penaltyMode === 'off' ? 'No money penalty' : `Penalty: <b>${r.penaltyMode === 'overage' ? 'what you overspent' : '$' + r.penaltyAmount}</b> → ${esc(toLabel(state))}`}</li>
      <li>⚾ 3 strikes rule: <b>${num(r.strikes) ? 'on' : 'off'}</b></li>
      <li>📱 Buddy: <b>${state.buddy.name ? esc(state.buddy.name) : 'not set'}</b></li>
    </ul>
  </section>
  <section class="card">
    <h2>Bills this month</h2>
    ${state.bills.length ? `<div class="checks">${state.bills.map(b => `<button class="check ${b.paid?.[mk] ? 'on' : ''}" data-act="toggleBillPaid" data-id="${b.id}"><span class="box">${ICON.check}</span><span><b>${esc(b.name)} · ${whole(b.amount)}</b><small>${b.due ? `Due the ${ordinal(b.due)}` : 'No due day'} · ${b.paid?.[mk] ? 'paid' : 'not paid yet'}</small></span></button>`).join('')}</div>` : '<p class="empty">No bills. Add them in Edit my plan.</p>'}
  </section>
  <section class="card">
    <h2>⏰ Reminders</h2>
    <p class="hint">Adds payday money moves, bill due dates, a nightly "log your spending" nudge, a Sunday check-in and your Jail decisions to your phone's calendar. Your calendar sends the notifications, so no account or server is needed.</p>
    <div class="field"><label class="lbl" for="daily">Nightly nudge time</label><input id="daily" class="in" type="time" data-root="state" data-bind="reminders.daily" value="${esc(state.reminders.daily)}"></div>
    <button class="btn primary wide" data-act="ics">📅 Add reminders to my calendar</button>
    <p class="hint">Changed your plan? Delete the old "Stacked" events first, then add them again. On iPhone, if nothing happens, open this page in Safari and tap again.</p>
  </section>
  <section class="card">
    <h2>Backup</h2>
    <p class="hint">Your data lives only on this phone. Save a backup file now and then (AirDrop or email it to yourself).</p>
    <div class="row2"><button class="btn" data-act="backup">Download backup</button><button class="btn" data-act="restore">Restore</button></div>
  </section>
  <button class="btn danger wide" data-act="erase">Erase everything</button>
  <p class="disclaimer">Stacked is a coach, not a bank or a financial advisor. Investing info is general education.</p>`;
}
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

function nav() {
  const b = (id, label) => `<button class="nav-btn ${ui.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}" aria-label="${label}">${ICON[id]}<span>${label}</span></button>`;
  const ready = state.jail.filter(j => j.status === 'jailed' && j.until <= nowIso()).length;
  return `<nav class="nav">${b('save', 'Save')}<span class="nav-wrap">${b('jail', 'Jail')}${ready ? `<i class="dot-badge">${ready}</i>` : ''}</span><button class="nav-plus" data-act="openLog" aria-label="Log spending">${ICON.plus}</button>${b('invest', 'Invest')}${b('me', 'Me')}</nav>`;
}

/* ---------------- sheets ---------------- */

const SHEET = {
  log() {
    const sh = ui.sheet;
    return `<h2>Log spending</h2>
      <label class="money xl"><span>$</span><input id="log-amt" type="number" inputmode="decimal" step="any" min="0" data-root="ui" data-bind="sheet.amount" data-num value="${sh.amount || ''}" placeholder="0" autofocus></label>
      <div class="chips wrap">${state.envelopes.map(e => `<button class="chip ${sh.env === e.id ? 'on' : ''}" data-act="sheetSet" data-k="env" data-v="${e.id}">${e.emoji} ${esc(e.name)}</button>`).join('')}</div>
      <input class="in" data-root="ui" data-bind="sheet.note" value="${esc(sh.note || '')}" placeholder="What was it? (optional)" maxlength="60">
      <div id="log-preview" class="preview">${logPreview()}</div>
      <button class="btn primary big wide" data-act="logSubmit">Log it</button>`;
  },
  planned() {
    const sh = ui.sheet;
    return `<h2>Over your $${state.rules.jailOver} impulse limit</h2>
      <p>${cash(sh.amount)} on ${esc(state.envelopes.find(e => e.id === sh.env)?.name)}. Was this planned, or did it skip Impulse Jail?</p>
      <button class="btn wide" data-act="plannedYes">It was planned (I waited)</button>
      <button class="btn danger wide" data-act="plannedNo">It was an impulse buy</button>
      <p class="hint center">Honest answers only. Lying to an app that only you use is a special kind of sad.</p>`;
  },
  holdup() {
    const sh = ui.sheet;
    if (sh.stage === 'verdict') return holdVerdict();
    const wants = state.envelopes.filter(e => e.want);
    return `<h2>🤔 Hold up. What do you want?</h2>
      <input class="in" data-root="ui" data-bind="sheet.name" value="${esc(sh.name || '')}" placeholder="What is it?" maxlength="60">
      <label class="money"><span>$</span><input type="number" inputmode="decimal" step="any" min="0" data-root="ui" data-bind="sheet.price" data-num value="${sh.price || ''}" placeholder="Price"></label>
      <div class="lbl">Which money would it come from?</div>
      <div class="chips wrap">${wants.map(e => `<button class="chip ${sh.env === e.id ? 'on' : ''}" data-act="sheetSet" data-k="env" data-v="${e.id}">${e.emoji} ${esc(e.name)}</button>`).join('')}</div>
      <div class="lbl">Why now?</div>
      <div class="chips wrap">${C.REASONS.map(r => `<button class="chip ${sh.reason === r.id ? 'on' : ''}" data-act="sheetSet" data-k="reason" data-v="${r.id}">${esc(r.label)}</button>`).join('')}</div>
      <input class="in" type="url" inputmode="url" data-root="ui" data-bind="sheet.link" value="${esc(sh.link || '')}" placeholder="Link (optional)">
      <button class="btn primary big wide" data-act="holdCheck">Check it</button>`;
  },
  busted() {
    const p = state.penalties.find(x => x.id === ui.sheet.id);
    if (!p) return '';
    const n = M.strikesThisPeriod(state, today()), maxS = num(state.rules.strikes);
    return `<div class="busted"><div class="siren">🚨</div><h2>Busted.</h2><p class="lead">${esc(p.reason)}</p></div>
      <ul class="consequences">
        ${ui.sheet.over > 0 ? `<li>📉 The <b>${cash(ui.sheet.over)}</b> you went over comes out of your <b>next paycheck's fun money</b>.</li>` : ''}
        ${p.amount > 0 ? `<li>💸 Penalty: <b>${cash(p.amount)}</b> to ${esc(toLabel(state))}. It's already been taken out of your fun money.</li>` : ''}
        ${maxS ? `<li>⚾ Strike <b>${n}</b> of ${maxS} this paycheck.${n >= maxS ? ' <b>3 strikes: next paycheck\'s fun money is cut in half.</b> Lock your spending card in your bank app now.' : ''}</li>` : ''}
      </ul>
      ${p.amount > 0 ? `<button class="btn primary big wide" data-act="openPenalty" data-id="${p.id}">Pay the ${cash(p.amount)} penalty now</button>` : ''}
      ${confessBtn(p)}
      <button class="btn ghost wide" data-act="closeSheet">${p.amount > 0 ? 'I\'ll pay it later' : 'Got it'}</button>`;
  },
  penalty() {
    const p = state.penalties.find(x => x.id === ui.sheet.id);
    if (!p) return '';
    const to = p.to || state.rules.penaltyTo;
    const link = to === 'buddy' ? state.buddy.payLink : to === 'anti' ? state.anti.link : '';
    const who = to === 'buddy' ? (state.buddy.name || 'your buddy') : to === 'anti' ? (state.anti.name || 'your anti-charity') : 'savings';
    return `<h2>Pay your penalty</h2>
      <div class="pen-amt">${cash(p.amount)}</div>
      <p class="center">${esc(p.reason)} · ${fmtDay(p.day)}</p>
      <ol class="steps">
        ${to === 'savings' ? '<li>Open your bank app.</li><li>Move <b>' + cash(p.amount) + '</b> from your spending card or checking into savings.</li>' : `<li>Send <b>${cash(p.amount)}</b> to <b>${esc(who)}</b>${link ? ' with the button below' : ''}.</li><li>No take-backs.</li>`}
      </ol>
      ${link ? `<a class="btn wide" href="${esc(safeUrl(link))}" target="_blank" rel="noopener noreferrer">Open ${to === 'buddy' ? 'pay link' : 'donation page'}</a>` : ''}
      <button class="btn primary big wide" data-act="penaltyDone" data-id="${p.id}">${ICON.check} Done, I moved it</button>
      ${confessBtn(p)}
      <button class="btn ghost wide" data-act="closeSheet">Later (the red banner stays)</button>`;
  },
  payday() {
    const pd = M.paydaySteps(state, today());
    const left = pd.steps.filter(s => !s.done).length;
    return `<h2>💰 Payday money moves</h2>
      <p class="muted">Paycheck of ${fmtDay(pd.period.start)}. Do these in your bank app, then check them off.</p>
      <div class="checks">${pd.steps.map(s => `<button class="check ${s.done ? 'on' : ''}" data-act="paydayStep" data-id="${s.id}"><span class="box">${ICON.check}</span><span><b>${esc(s.title)}</b><small>${esc(s.detail)}</small></span></button>`).join('') || '<p class="empty">Nothing to move this paycheck.</p>'}</div>
      <button class="btn ${left ? '' : 'primary'} big wide" data-act="closeSheet">${left ? `Finish later (${left} left)` : 'All done 🎉'}</button>`;
  },
  decide() {
    const j = state.jail.find(x => x.id === ui.sheet.id);
    if (!j) return '';
    return `<h2>⛓️ Time's up: ${esc(j.name)}</h2>
      <div class="pen-amt">${cash(j.price)}</div>
      <p class="center">${hoursOfWork(j.price)}Still want it?</p>
      <button class="btn primary big wide" data-act="jailSkip" data-id="${j.id}">Skip it and keep the money</button>
      <button class="btn wide" data-act="jailBuy" data-id="${j.id}">Yes, buy it</button>`;
  },
  notEnough() {
    const j = state.jail.find(x => x.id === ui.sheet.id);
    const c = M.checkSpend(state, j.env, j.price, today());
    const payday = M.periodFor(state.pay, today()).end;
    return `<h2>Not enough fun money</h2>
      <p>${esc(j.name)} is ${cash(j.price)}, and you have ${cash(Math.max(0, c.left))} left in ${esc(c.env?.name || 'that envelope')} until payday (${fmtDay(payday)}).</p>
      <button class="btn primary big wide" data-act="keepLocked" data-id="${j.id}">Keep it locked until payday</button>
      <button class="btn danger wide" data-act="buyAnyway" data-id="${j.id}">Buy it anyway (rule break)</button>`;
  },
  stack() {
    const sh = ui.sheet;
    return `<div class="busted"><div class="siren">✅</div><h2>You kept ${cash(sh.price)}.</h2><p class="lead">That's real money you didn't spend. Lock it in?</p></div>
      ${sh.amount > 0 ? `<button class="btn primary big wide" data-act="stackIt">Move ${cash(sh.amount)} to savings</button><p class="hint center">Do the transfer in your bank app. It comes out of your fun money here so it can't sneak back out.</p>` : '<p class="center muted">Your fun money is already at $0, so there\'s nothing extra to move.</p>'}
      <button class="btn ghost wide" data-act="closeSheet">${sh.amount > 0 ? 'Leave it in fun money' : 'Nice'}</button>`;
  },
  balance() {
    return `<h2>Savings balance</h2><p class="muted">What's in your savings account right now?</p>
      <label class="money xl"><span>$</span><input type="number" inputmode="decimal" step="any" min="0" data-root="ui" data-bind="sheet.val" data-num value="${ui.sheet.val || ''}" autofocus></label>
      <button class="btn primary big wide" data-act="saveBalance">Save</button>`;
  },
};

function safeUrl(u) { try { const x = new URL(u); return ['https:', 'http:'].includes(x.protocol) ? x.href : '#'; } catch { return '#'; } }
function hoursOfWork(price) {
  const h = M.hourlyNet(state);
  return h > 0 ? `That's about <b>${(price / h).toFixed(1)} hours</b> of your work. ` : '';
}
function confessBtn(p) {
  const b = state.buddy;
  const msg = `Hey${b.name ? ' ' + b.name : ''}, confession: I broke my money rule (${p.reason}).${p.amount > 0 ? ` I owe ${cash(p.amount)} ${p.to === 'buddy' ? 'to you' : p.to === 'anti' ? 'to my anti-charity' : 'to my savings'}.` : ''} Hold me to it.`;
  if (b.phone) return `<a class="btn wide" href="sms:${esc(b.phone.replace(/[^\d+]/g, ''))}?&body=${encodeURIComponent(msg)}">📱 Text ${esc(b.name || 'my buddy')} and confess</a>`;
  return `<button class="btn wide" data-act="share" data-msg="${esc(msg)}">📱 Confess to a friend</button>`;
}
function logPreview() {
  const sh = ui.sheet;
  if (!sh || !num(sh.amount) || !sh.env) return '';
  const c = M.checkSpend(state, sh.env, num(sh.amount), today());
  const n = c.env?.name || '';
  return {
    ok: `<span class="pos">${esc(n)}: ${cash(c.left)} left → ${cash(c.after)}</span>`,
    'need-over': `<span class="warn">Goes over ${esc(n)} by ${cash(c.over)}. That comes out of next paycheck's fun money.</span>`,
    jail: `<span class="warn">Over your $${state.rules.jailOver} impulse limit. I'll ask if it was planned.</span>`,
    over: `<span class="neg">Over ${esc(n)} by ${cash(c.over)}. Rule break: penalty + strike.</span>`,
    locked: `<span class="neg">🔒 ${esc(n)} is locked. Logging this is a rule break.</span>`,
  }[c.verdict];
}
function holdVerdict() {
  const sh = ui.sheet;
  const c = M.checkSpend(state, sh.env, num(sh.price), today());
  const payday = M.periodFor(state.pay, today()).end;
  const worth = `${hoursOfWork(num(sh.price))}Invested for 10 years instead: ≈ ${whole(num(sh.price) * Math.pow(1.07, 10))}.`;
  const name = esc(sh.name || 'This');
  const needNote = sh.reason === 'need' ? '<p class="hint">If you truly need it (school, work, health), it isn\'t an impulse buy. Log it under a needs envelope instead.</p>' : '';
  const hours = state.rules.jailHours >= 168 ? '1 week' : state.rules.jailHours + ' hours';
  const V = {
    ok: `<div class="verdict ok"><div class="vi">👍</div><h2>You can afford it.</h2><p>${name} is ${cash(sh.price)}. You'd have ${cash(c.after)} left in ${esc(c.env.name)} until ${fmtDay(payday)}.</p><p class="hint">${worth}</p></div>
      <button class="btn primary big wide" data-act="holdBuy">I'm buying it (log it)</button>
      <button class="btn wide" data-act="holdSkip">Nah, skip it and keep ${cash(sh.price)}</button>`,
    jail: `<div class="verdict jail"><div class="vi">⛓️</div><h2>Impulse Jail: ${hours}.</h2><p>${name} is over your $${state.rules.jailOver} limit. Lock it up and decide after the wait. If you still want it then, you can buy it guilt-free.</p><p class="hint">${worth}</p></div>
      <button class="btn primary big wide" data-act="holdJail">Lock it up</button>
      <button class="btn ghost wide" data-act="holdSkip">Actually, skip it</button>
      <button class="btn danger wide" data-act="holdForce">Buy it now anyway (rule break)</button>`,
    over: `<div class="verdict over"><div class="vi">✋</div><h2>Not enough.</h2><p>${name} is ${cash(sh.price)}, but you only have ${cash(c.left)} left in ${esc(c.env.name)} until ${fmtDay(payday)}.</p><p class="hint">${worth}</p></div>
      <button class="btn primary big wide" data-act="holdJail" data-payday="1">Jail it until payday</button>
      <button class="btn ghost wide" data-act="holdSkip">Skip it</button>
      <button class="btn danger wide" data-act="holdForce">Buy anyway (rule break)</button>`,
    locked: `<div class="verdict locked"><div class="vi">🔒</div><h2>You're cut off.</h2><p>${esc(c.env.name)} is at $0 until payday (${fmtDay(payday)}, ${plural(M.daysBetween(today(), payday), 'day')}).</p><p class="hint">${worth}</p></div>
      <button class="btn primary big wide" data-act="holdJail" data-payday="1">Jail it until payday</button>
      <button class="btn ghost wide" data-act="holdSkip">Skip it</button>
      <button class="btn danger wide" data-act="holdForce">Buy anyway (rule break)</button>`,
  };
  return (V[c.verdict] || V.ok) + needNote + '<button class="link center-block" data-act="holdBack">← Change details</button>';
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
  toast(`Logged ${cash(amount)}. ${c.env?.name || ''}: ${cash(Math.max(0, c.left))} left`);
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
    if (!(num(d.pay.amount) > 0)) return 'Enter your take-home pay (or use the calculator).';
    if (d.pay.freq !== 'semimonthly' && !/^\d{4}-\d{2}-\d{2}$/.test(d.pay.anchor || '')) return 'Pick your next payday.';
  }
  if (id === 'goal' && num(d.goal.target) > 0 && !(d.goal.date > today())) return 'Pick a goal date in the future.';
  if (id === 'rules' && d.rules.penaltyTo === 'buddy' && d.rules.penaltyMode !== 'off' && d.buddy.payLink && safeUrl(d.buddy.payLink) === '#') return 'That pay link doesn\'t look right. It should start with https://';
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
  toast(w.mode === 'onboard' ? 'Plan saved. Let\'s stack. 💪' : 'Saved.');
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
    if (d.path === 'growth.rate') { render(); return; }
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
    render(); toast('Suggested from your pay and bills. Tweak anything.');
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
    render(); toast('Cuts applied.');
  },
  applyDate(d) { ui.wiz.draft.goal.date = d.val; render(); toast(`Goal moved to ${fmtMonth(d.val)}.`); },
  tab(d) { ui.tab = d.tab; render(); },
  editPlan() { startWizard('edit'); render(); },
  editRules() { startWizard('rules'); render(); },

  openLog(d) { openSheet({ type: 'log', env: d.env || ui.lastEnv || state.envelopes[0]?.id, amount: 0, note: '' }); },
  sheetSet(d) { ui.sheet[d.k] = d.v; renderSheet(); },
  logSubmit() {
    const sh = ui.sheet, amount = M.round2(num(sh.amount));
    if (!(amount > 0)) { toast('Enter an amount.', 'bad'); return; }
    if (!sh.env) { toast('Pick an envelope.', 'bad'); return; }
    ui.lastEnv = sh.env;
    const c = M.checkSpend(state, sh.env, amount, today());
    if (c.verdict === 'jail') { ui.sheet = { ...sh, type: 'planned' }; renderSheet(); return; }
    const tx = addTx(sh.env, amount, sh.note);
    if (c.verdict === 'over' || c.verdict === 'locked') {
      const p = ruleBreak(`${c.verdict === 'locked' ? 'Spent while cut off' : 'Overspent'}: ${c.env.name}${sh.note ? ` (${sh.note})` : ''}`, c.over);
      tx.penaltyId = p.id; save(); return;
    }
    save(); ui.sheet = null; render();
    if (c.verdict === 'need-over') toast(`Over ${c.env.name} by ${cash(c.over)}. Comes out of next paycheck's fun money.`, 'warn'); else afterLog(sh.env, amount);
  },
  plannedYes() { const sh = ui.sheet; addTx(sh.env, num(sh.amount), sh.note); save(); ui.sheet = null; render(); afterLog(sh.env, num(sh.amount)); },
  plannedNo() { const sh = ui.sheet; const tx = addTx(sh.env, num(sh.amount), sh.note); const p = ruleBreak(`Impulse buy over $${state.rules.jailOver} without Jail${sh.note ? ` (${sh.note})` : ''}`, 0); tx.penaltyId = p.id; save(); },

  openHold() { openSheet({ type: 'holdup', stage: 'form', env: state.envelopes.find(e => e.jail)?.id || state.envelopes.find(e => e.want)?.id, reason: '', name: '', price: 0, link: '' }); },
  holdCheck() {
    const sh = ui.sheet;
    if (!(num(sh.price) > 0)) { toast('Enter the price.', 'bad'); return; }
    if (!sh.env) { toast('Pick which money it comes from.', 'bad'); return; }
    sh.stage = 'verdict'; renderSheet();
  },
  holdBack() { ui.sheet.stage = 'form'; renderSheet(); },
  holdBuy() { const sh = ui.sheet; addTx(sh.env, num(sh.price), sh.name); save(); ui.sheet = null; render(); afterLog(sh.env, num(sh.price)); },
  holdSkip() {
    const sh = ui.sheet;
    const j = { id: uid(), name: sh.name || 'Something', price: M.round2(num(sh.price)), env: sh.env, reason: sh.reason, link: sh.link, at: nowIso(), until: nowIso(), status: 'skipped', decidedAt: nowIso() };
    state.jail.push(j); save();
    stackSheet(j);
  },
  holdJail(d) {
    const sh = ui.sheet;
    const link = sh.link && safeUrl(sh.link) !== '#' ? safeUrl(sh.link) : '';
    state.jail.push({ id: uid(), name: sh.name || 'Something', price: M.round2(num(sh.price)), env: sh.env, reason: sh.reason, link, at: nowIso(), until: jailUntil(!!d.payday), status: 'jailed' });
    save(); ui.sheet = null; ui.tab = 'jail'; render(); toast('Locked up. ⛓️ Add Jail reminders from Me → Reminders.');
  },
  holdForce() {
    const sh = ui.sheet;
    const c = M.checkSpend(state, sh.env, num(sh.price), today());
    const tx = addTx(sh.env, num(sh.price), sh.name);
    const p = ruleBreak(c.verdict === 'jail' ? `Skipped Impulse Jail: ${sh.name || 'impulse buy'}` : `${c.verdict === 'locked' ? 'Bought while cut off' : 'Overspent'}: ${sh.name || c.env.name}`, c.verdict === 'jail' ? 0 : c.over);
    tx.penaltyId = p.id; save();
  },

  jailBuy(d) {
    const j = state.jail.find(x => x.id === d.id);
    const c = M.checkSpend(state, j.env, j.price, today());
    if (c.verdict === 'over' || c.verdict === 'locked') { openSheet({ type: 'notEnough', id: j.id }); return; }
    addTx(j.env, j.price, j.name, { fromJail: j.id });
    j.status = 'bought'; j.decidedAt = nowIso(); save(); ui.sheet = null; render(); toast('Waited it out, so no guilt. Enjoy it.');
  },
  jailSkip(d) {
    const j = state.jail.find(x => x.id === d.id);
    j.status = 'skipped'; j.decidedAt = nowIso(); save();
    stackSheet(j);
  },
  jailEarly(d) {
    const j = state.jail.find(x => x.id === d.id);
    if (!confirm(`Let ${j.name} out early? That's a rule break: penalty + strike.`)) return;
    const c = M.checkSpend(state, j.env, j.price, today());
    const tx = addTx(j.env, j.price, j.name, { fromJail: j.id });
    j.status = 'bought'; j.decidedAt = nowIso();
    const p = ruleBreak(`Broke ${j.name} out of Impulse Jail early`, c.over);
    tx.penaltyId = p.id; save();
  },
  keepLocked(d) { const j = state.jail.find(x => x.id === d.id); j.until = jailUntil(true); save(); ui.sheet = null; render(); toast('Still locked. Decide after payday.'); },
  buyAnyway(d) {
    const j = state.jail.find(x => x.id === d.id);
    const c = M.checkSpend(state, j.env, j.price, today());
    const tx = addTx(j.env, j.price, j.name, { fromJail: j.id });
    j.status = 'bought'; j.decidedAt = nowIso();
    const p = ruleBreak(`${c.verdict === 'locked' ? 'Bought while cut off' : 'Overspent'}: ${j.name}`, c.over);
    tx.penaltyId = p.id; save();
  },
  stackIt() {
    const sh = ui.sheet;
    addTx(sh.env, sh.amount, `Skipped ${sh.name}`, { type: 'save' });
    state.savings.balance = M.round2(num(state.savings.balance) + sh.amount);
    save(); ui.sheet = null; render(); toast(`${cash(sh.amount)} stacked. 🏦`);
  },

  todo(d) {
    if (d.kind === 'payday') openSheet({ type: 'payday' });
    else if (d.kind === 'penalty') openSheet({ type: 'penalty', id: d.id });
    else if (d.kind === 'jail') openSheet({ type: 'decide', id: d.id });
    else if (d.kind === 'bill') {
      const b = state.bills.find(x => x.id === d.id);
      if (!confirm(`Mark ${b.name} (${whole(b.amount)}) as paid for ${MONTHS[new Date().getMonth()]}?`)) return;
      (b.paid ||= {})[M.monthKey(today())] = true; save(); render(); toast(`${b.name} marked paid ✓`);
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
    save(); ui.sheet = null; render(); toast('Penalty paid. Clean slate. 🧾');
  },
  share(d) {
    if (navigator.share) navigator.share({ text: d.msg }).catch(() => {});
    else { navigator.clipboard?.writeText(d.msg); toast('Copied. Paste it to a friend.'); }
  },
  closeSheet() { closeSheet(); },
  delItem(d) {
    const tx = state.tx.find(x => x.id === d.id);
    if (!tx) return;
    const pen = tx.penaltyId && state.penalties.find(p => p.id === tx.penaltyId);
    if (!confirm(pen ? `Delete this and its rule break${pen.amount ? ` (${cash(pen.amount)} penalty)` : ''}? Only if you logged it by mistake.` : 'Delete this entry?')) return;
    state.tx = state.tx.filter(x => x.id !== tx.id);
    if (pen) { state.penalties = state.penalties.filter(p => p.id !== pen.id); if (pen.done && (pen.to || 'savings') === 'savings') state.savings.balance = M.round2(num(state.savings.balance) - pen.amount); }
    if (tx.type === 'save') state.savings.balance = M.round2(num(state.savings.balance) - tx.amount);
    if (tx.fromJail) { const j = state.jail.find(x => x.id === tx.fromJail); if (j) { j.status = 'jailed'; j.until = nowIso(); } }
    save(); render(); toast('Deleted.');
  },
  balanceSheet() { openSheet({ type: 'balance', val: num(state.savings.balance) }); },
  saveBalance() { state.savings.balance = M.round2(num(ui.sheet.val)); save(); ui.sheet = null; render(); toast('Savings updated.'); },
  ladderDone(d) {
    const key = { match: 'gettingMatch', roth: 'rothFunded', more: 'fifteen' }[d.id];
    if (!key) return;
    if (d.id === 'match' && state.invest.k401 !== 'match') { state.invest.k401 = 'match'; }
    state.invest[key] = !state.invest[key]; save(); render();
    if (state.invest[key]) toast('Step done. Next move unlocked. 📈');
  },
  toggleSetup(d) { state.setup[d.id] = !state.setup[d.id]; save(); render(); },
  toggleBillPaid(d) { const b = state.bills.find(x => x.id === d.id); const mk = M.monthKey(today()); (b.paid ||= {}); b.paid[mk] = !b.paid[mk]; save(); render(); },
  ics() { download('stacked-reminders.ics', M.buildICS(state, today(), nowIso()), 'text/calendar'); toast('Open the file to add the reminders to your calendar.'); },
  backup() { download(`stacked-backup-${today()}.json`, JSON.stringify(state, null, 1), 'application/json'); },
  restore() { $('#restore-file').click(); },
  erase() {
    if (!confirm('Erase all your Stacked data on this phone? This can\'t be undone. Download a backup first if you want one.')) return;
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
