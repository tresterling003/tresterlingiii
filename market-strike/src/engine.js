/* ============================================================
   MARKET STRIKE — Engine
   Pure game logic. No DOM access, so it can be tested in Node.
   The whole match lives in one JSON-serializable `state` object.
   ============================================================ */
const MS = (function () {
  'use strict';

  /* ---------- constants ---------- */
  const ASSETS = {
    bluechip:  { id: 'bluechip',  name: 'Blue-Chip Stock',            short: 'Blue-Chip' },
    portfolio: { id: 'portfolio', name: 'Diversified Portfolio',      short: 'Portfolio' },
    cd:        { id: 'cd',        name: 'Certificate of Deposit',     short: 'CD' },
    hysa:      { id: 'hysa',      name: 'High-Yield Savings Account', short: 'HYSA' },
    penny:     { id: 'penny',     name: 'Penny Stock',                short: 'Penny' },
  };
  const FLEETS = {
    standard: [['bluechip', 5], ['portfolio', 4], ['cd', 3], ['hysa', 3], ['penny', 2]],
    quick:    [['bluechip', 4], ['portfolio', 3], ['cd', 2], ['hysa', 2]],
  };
  const PRESETS = {
    quick:    { grid: 7,  fleet: 'quick',    matchMin: 30 },
    standard: { grid: 8,  fleet: 'standard', matchMin: 45 },
    classic:  { grid: 10, fleet: 'standard', matchMin: 60 },
  };
  const DEFAULT_TIMERS = { on: true, vocab: 25, scenario: 45, calc: 60, target: 45 };
  const LIMITS = {
    radarStart: 2, radarMax: 3,
    shieldStart: 1, shieldEarnMax: 2,
    milestoneEvery: 3, intelEvery: 4, eventEvery: 3,
  };
  const TYPES = {
    standard: { label: 'Standard Strike', cat: 'Vocabulary',         pool: 'standard', timer: 'vocab',    reward: '1 attack' },
    tactical: { label: 'Tactical Strike', cat: 'Financial Scenario', pool: 'tactical', timer: 'scenario', reward: 'Attack or radar scan' },
    double:   { label: 'Double Strike',   cat: 'Calculation',        pool: 'calc',     timer: 'calc',     reward: '2 attacks' },
  };
  const BONUS = {
    intel:      { label: 'Market Intelligence', pool: 'standard', tag: null,       timer: 'vocab' },
    dividend:   { label: 'Dividend Payment',    pool: 'calc',     tag: 'dividend', timer: 'calc' },
    volatility: { label: 'Market Volatility',   pool: 'tactical', tag: 'risk',     timer: 'scenario' },
  };
  const CAT_LABEL = {
    vocab: 'Vocabulary & Terms', stock: 'Stock Market Concepts', savings: 'Savings & Banking Scenario',
    gme: 'GameStop Case Study & Risk', calc: 'Financial Calculation',
  };
  const POOL_OF = { vocab: 'standard', stock: 'standard', savings: 'tactical', gme: 'tactical', calc: 'calc' };
  const ABILITY_NAME = { radar: 'Radar Scan', shield: 'Shield', repair: 'Repair', intel: 'Market Intelligence' };
  const EVENTS = {
    earnings: {
      title: 'Strong Earnings Report',
      headline: 'NORTHWIND ROBOTICS POSTS RECORD QUARTERLY PROFIT; SHARES JUMP AT THE OPENING BELL',
      effect: 'Bonus radar opportunity: each commander may run one FREE radar scan this round. It uses no radar charge and no attack.',
    },
    expense: {
      title: 'Unexpected Expense',
      headline: 'SURPRISE EQUIPMENT REPAIRS STRAIN BUDGETS ACROSS THE HARBOR DISTRICT',
      effect: '', // filled with the disabled ability
    },
    dividend: {
      title: 'Dividend Payment',
      headline: 'HARBORLINE UTILITIES DECLARES QUARTERLY DIVIDEND FOR ELIGIBLE SHAREHOLDERS',
      effect: 'Optional dividend calculation: answer it correctly to earn one extra attack this turn. A wrong answer costs nothing.',
    },
    volatility: {
      title: 'Market Volatility',
      headline: 'PRICES SWING SHARPLY AS INVESTORS REACT TO UNCERTAIN GLOBAL NEWS',
      effect: 'Optional risk challenge: answer correctly to earn a Shield token (or a Radar charge if you already hold a Shield). A wrong answer costs nothing.',
    },
  };

  let rng = Math.random;
  function setRng(fn) { rng = fn || Math.random; }
  function rint(n) { return Math.floor(rng() * n); }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- question bank access ---------- */
  let BANK = [], TUT = [], BY_ID = {};
  function loadBank(bank, tut) {
    BANK = bank || []; TUT = tut || [];
    BY_ID = {};
    BANK.concat(TUT).forEach(q => { BY_ID[q.id] = q; });
  }
  function qById(id) { return BY_ID[id]; }
  function poolIds(pool) { return BANK.filter(q => POOL_OF[q.cat] === pool).map(q => q.id); }

  function buildPools() {
    const p = {};
    ['standard', 'tactical', 'calc'].forEach(k => { p[k] = { order: shuffle(poolIds(k)), used: [] }; });
    return p;
  }

  /* Draw the next unused question from a pool. A pool is reshuffled only
     after every question in it has been used. `tag` narrows the draw. */
  function drawQuestion(s, pool, tag) {
    if (s.tutorial) {
      const id = { standard: 'T1', tactical: 'T2', calc: 'T3' }[pool];
      return id;
    }
    const P = s.pools[pool];
    const matches = id => !tag || ((qById(id).tags || []).indexOf(tag) >= 0);
    let id = P.order.find(x => P.used.indexOf(x) < 0 && matches(x));
    if (!id) {
      if (tag) {
        // every tagged question has been seen; repeat a tagged one at random
        const tagged = P.order.filter(matches);
        id = tagged[rint(tagged.length)];
      } else {
        // pool exhausted: start a new cycle, avoiding an immediate repeat
        const last = P.used[P.used.length - 1];
        P.order = shuffle(poolIds(pool));
        if (P.order.length > 1 && P.order[0] === last) P.order.push(P.order.shift());
        P.used = [];
        id = P.order[0];
      }
    }
    if (P.used.indexOf(id) < 0) P.used.push(id);
    return id;
  }

  /* ---------- answer grading ---------- */
  function parseNumber(str) {
    if (str === null || str === undefined) return null;
    let t = String(str).trim().toLowerCase();
    if (!t) return null;
    let neg = false;
    t = t.replace(/[−–—]/g, '-');           // unicode minus / dashes
    if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
    t = t.replace(/dollars?|shares?|weeks?|months?|usd|share/g, '');
    t = t.replace(/[$,\s]/g, '');
    if (t.startsWith('-')) { neg = !neg; t = t.slice(1); }
    if (t.startsWith('$')) t = t.slice(1);
    if (t.startsWith('-')) { neg = !neg; t = t.slice(1); }
    if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
    const v = parseFloat(t);
    if (!isFinite(v)) return null;
    return neg ? -v : v;
  }

  function grade(q, response) {
    if (response === null || response === undefined || response === '') return false;
    if (q.kind === 'num') {
      const v = parseNumber(response);
      if (v === null) return false;
      const tol = (q.tol === undefined ? 0.01 : q.tol) + 1e-9;
      if (Math.abs(v - q.answer) <= tol) return true;
      if (q.absOk && Math.abs(Math.abs(v) - Math.abs(q.answer)) <= tol) return true;
      return false;
    }
    return Number(response) === 0; // choices[0] is always the correct choice
  }

  function correctText(q) {
    if (q.kind === 'num') return formatAnswer(q);
    return q.choices[0];
  }
  function formatAnswer(q) {
    const v = q.answer;
    if (q.unit === '$') {
      const neg = v < 0; const a = Math.abs(v);
      const s = a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return (neg ? '−$' : '$') + s;
    }
    const s = String(v);
    return q.unit ? s + ' ' + q.unit : s;
  }

  /* ---------- fleets & placement ---------- */
  function makeFleet(type) {
    return FLEETS[type].map(([id, size]) => ({ id, size, r: -1, c: -1, dir: 'h', placed: false, dmg: Array(size).fill(false), sunk: false }));
  }
  function cellsFor(r, c, size, dir) {
    const out = [];
    for (let i = 0; i < size; i++) out.push(dir === 'h' ? [r, c + i] : [r + i, c]);
    return out;
  }
  function cellsOf(a) { return cellsFor(a.r, a.c, a.size, a.dir); }
  function key(r, c) { return r + ',' + c; }
  function coord(r, c) { return String.fromCharCode(65 + c) + (r + 1); }
  function inBounds(n, r, c) { return r >= 0 && c >= 0 && r < n && c < n; }

  function canPlace(fleet, idx, r, c, dir, n) {
    const a = fleet[idx];
    const cells = cellsFor(r, c, a.size, dir);
    if (!cells.every(([rr, cc]) => inBounds(n, rr, cc))) return false;
    const occ = {};
    fleet.forEach((b, j) => { if (j !== idx && b.placed) cellsOf(b).forEach(([rr, cc]) => { occ[key(rr, cc)] = 1; }); });
    return cells.every(([rr, cc]) => !occ[key(rr, cc)]);
  }

  function randomizeFleet(fleet, n) {
    for (let attempt = 0; attempt < 200; attempt++) {
      fleet.forEach(a => { a.placed = false; a.r = -1; a.c = -1; });
      let ok = true;
      const order = fleet.map((a, i) => i).sort((i, j) => fleet[j].size - fleet[i].size);
      for (const i of order) {
        let placed = false;
        for (let t = 0; t < 400 && !placed; t++) {
          const dir = rng() < 0.5 ? 'h' : 'v';
          const r = rint(n), c = rint(n);
          if (canPlace(fleet, i, r, c, dir, n)) { Object.assign(fleet[i], { r, c, dir, placed: true }); placed = true; }
        }
        if (!placed) { ok = false; break; }
      }
      if (ok && validateFleet(fleet, n)) return fleet;
    }
    throw new Error('Could not place fleet');
  }

  function validateFleet(fleet, n) {
    const occ = {};
    for (const a of fleet) {
      if (!a.placed) return false;
      if (a.dir !== 'h' && a.dir !== 'v') return false;
      for (const [r, c] of cellsOf(a)) {
        if (!inBounds(n, r, c)) return false;
        if (occ[key(r, c)]) return false;
        occ[key(r, c)] = 1;
      }
    }
    return true;
  }

  function assetAt(side, r, c) {
    for (const a of side.fleet) {
      const cells = cellsOf(a);
      for (let i = 0; i < cells.length; i++) if (cells[i][0] === r && cells[i][1] === c) return { asset: a, seg: i };
    }
    return null;
  }

  function health(side) {
    let intact = 0, total = 0;
    side.fleet.forEach(a => { total += a.size; intact += a.dmg.filter(d => !d).length; });
    return { intact, total };
  }

  /* ---------- match creation ---------- */
  function newSide(fleetType) {
    return {
      fleet: makeFleet(fleetType),
      marks: {},            // incoming fire on THIS side's waters: hit | miss | blocked | repaired
      scans: [],            // radar scans this side ran on the enemy
      ab: { shield: LIMITS.shieldStart, shieldArmed: false, shieldsGained: 0, radar: LIMITS.radarStart,
            repair: 0, repairUsed: false, intel: null, intelDue: false },
      stats: { answered: 0, correct: 0, shots: 0, hits: 0, destroyed: 0, blocked: 0, scans: 0, repairs: 0,
               missed: [], cat: {} },
      member: 0, turns: 0, inbox: [],
    };
  }

  function normalizeSettings(st) {
    const s = Object.assign({ preset: 'quick', events: false, firstTurn: 'coin' }, PRESETS.quick, st || {});
    s.timers = Object.assign({}, DEFAULT_TIMERS, (st && st.timers) || {});
    s.grid = [7, 8, 10].indexOf(Number(s.grid)) >= 0 ? Number(s.grid) : 8;
    if (!FLEETS[s.fleet]) s.fleet = 'standard';
    s.matchMin = Math.max(0, Number(s.matchMin) || 0);
    return s;
  }

  function newMatch(cfg) {
    const settings = normalizeSettings(cfg.settings);
    const teams = cfg.teams.map((t, i) => ({
      name: (t.name || '').trim() || (i ? 'Team Bravo' : 'Team Alpha'),
      members: (t.members && t.members.length ? t.members : ['']).map((m, j) => (m || '').trim() || ('Player ' + (j + 1))),
    }));
    const s = {
      v: 1, id: Date.now().toString(36) + rint(1e6).toString(36),
      created: Date.now(),
      settings, teams, mode: cfg.mode || teams[0].members.length,
      sides: [newSide(settings.fleet), newSide(settings.fleet)],
      phase: 'placePass', placeSide: 0,
      current: 0, first: 0, round: 1, turnNo: 0,
      clock: { elapsed: 0, limit: settings.matchMin * 60000, expired: false },
      finalRound: false,
      pools: buildPools(),
      log: [], turn: null, event: null, lastEvent: null,
      result: null, sd: null, paused: false,
      tutorial: cfg.tutorial || null,
      rematch: cfg.rematch || 0, lastFirst: cfg.lastFirst,
      coin: null,
    };
    return s;
  }

  function log(s, text, vis, kind) {
    s.log.push({ round: s.round, text, vis: vis === undefined ? 'all' : vis, kind: kind || 'info' });
    if (s.log.length > 120) s.log.splice(0, s.log.length - 120);
  }

  /* ---------- placement ---------- */
  function confirmPlacement(s, sideIdx, fleet) {
    if (s.phase !== 'place' || s.placeSide !== sideIdx) return false;
    if (!validateFleet(fleet, s.settings.grid)) return false;
    const ok = fleet.length === s.sides[sideIdx].fleet.length &&
      fleet.every((a, i) => a.id === s.sides[sideIdx].fleet[i].id && a.size === s.sides[sideIdx].fleet[i].size);
    if (!ok) return false;
    s.sides[sideIdx].fleet = fleet.map(a => ({ id: a.id, size: a.size, r: a.r, c: a.c, dir: a.dir, placed: true, dmg: Array(a.size).fill(false), sunk: false }));
    if (s.tutorial) { startBattle(s); return true; }
    if (sideIdx === 0) { s.placeSide = 1; s.phase = 'placePass'; }
    else startBattle(s);
    return true;
  }

  function startBattle(s) {
    let first;
    const ft = s.settings.firstTurn;
    if (ft === '0' || ft === 0) first = 0;
    else if (ft === '1' || ft === 1) first = 1;
    else if (typeof s.lastFirst === 'number') first = 1 - s.lastFirst; // rematch alternates
    else first = rint(2);
    if (s.tutorial) first = 0;
    s.first = first; s.current = first; s.round = 1;
    s.coin = { first, method: (ft === 'coin' && typeof s.lastFirst !== 'number') ? 'coin' : (ft === 'coin' ? 'alternate' : 'setting'), shown: false };
    s.phase = 'pass';
    log(s, 'Battle stations. ' + s.teams[first].name + ' fires first.', 'all', 'sys');
  }

  /* ---------- turn flow ---------- */
  function timerMs(s, key) {
    const T = s.settings.timers;
    if (!T.on || s.tutorial) return 0;
    return Math.max(0, Number(T[key]) || 0) * 1000;
  }

  function beginTurn(s) {
    if (s.phase !== 'pass') return false;
    if (s.coin) s.coin.shown = true;
    const sideIdx = s.current, side = s.sides[sideIdx];
    const t = {
      side: sideIdx, step: 'choose', queue: [], type: null, q: null, lastQ: null,
      mainDone: false, mainCorrect: null, attacks: 0, bonus: 0, radarOK: false,
      mode: null, targets: [], radarSel: null, results: [], scanResult: null,
      targetMs: null, freeScan: false, disabled: null, pendingMilestone: false,
    };
    if (side.inbox.length) t.queue.push({ kind: 'inbox', items: side.inbox.splice(0) });
    if (s.event && s.event.round === s.round && !s.tutorial) {
      const ev = s.event;
      t.queue.push({ kind: 'event', id: ev.id, ability: ev.ability || null });
      if (ev.id === 'earnings') t.freeScan = true;
      if (ev.id === 'expense') t.disabled = ev.ability;
      if (ev.id === 'dividend') t.queue.push({ kind: 'offer', bonus: 'dividend' });
      if (ev.id === 'volatility') t.queue.push({ kind: 'offer', bonus: 'volatility' });
    }
    if (!s.tutorial && (side.turns + 1) % LIMITS.intelEvery === 0) side.ab.intelDue = true;
    if (side.ab.intelDue && !t.queue.some(x => x.kind === 'offer')) {
      t.queue.push({ kind: 'offer', bonus: 'intel' });
      side.ab.intelDue = false;
    }
    s.turn = t; s.phase = 'turn';
    advance(s);
    return true;
  }

  function advance(s) {
    const t = s.turn;
    if (!t) return;
    if (t.queue.length) { t.step = 'queue'; return; }
    if (!t.mainDone) { t.step = 'choose'; return; }
    if (t.attacks + t.bonus > 0) {
      t.step = 'action';
      if (!t.mode || t.mode === 'repair' || t.mode === 'radar-free') t.mode = 'attack';
      if (t.targetMs === null) t.targetMs = timerMs(s, 'target');
      return;
    }
    t.step = 'done'; t.mode = null; t.targets = [];
  }

  function queueAck(s) {
    const t = s.turn;
    if (!t || t.step !== 'queue' || !t.queue.length) return false;
    const k = t.queue[0].kind;
    if (k !== 'inbox' && k !== 'event') return false;
    t.queue.shift(); advance(s); return true;
  }

  function offerDecline(s) {
    const t = s.turn;
    if (!t || t.step !== 'queue' || !t.queue.length || t.queue[0].kind !== 'offer') return false;
    log(s, s.teams[t.side].name + ' declined the ' + BONUS[t.queue[0].bonus].label + ' challenge.', t.side, 'info');
    t.queue.shift(); advance(s); return true;
  }

  function offerAccept(s) {
    const t = s.turn;
    if (!t || t.step !== 'queue' || !t.queue.length || t.queue[0].kind !== 'offer') return false;
    const b = BONUS[t.queue[0].bonus];
    startQuestion(s, b.pool, b.tag, t.queue[0].bonus, b.timer);
    return true;
  }

  function chooseType(s, type) {
    const t = s.turn;
    if (!t || t.step !== 'choose' || t.mainDone || !TYPES[type]) return false;
    if (t.mode && t.mode !== 'attack') return false;
    if (s.tutorial && s.tutorial.allow && s.tutorial.allow.indexOf(type) < 0) return false;
    t.type = type;
    startQuestion(s, TYPES[type].pool, null, null, TYPES[type].timer);
    return true;
  }

  function startQuestion(s, pool, tag, bonus, timerKey) {
    const t = s.turn;
    const id = drawQuestion(s, pool, tag);
    const q = qById(id);
    const ms = timerMs(s, timerKey);
    t.q = {
      id, bonus: bonus || null,
      order: q.kind === 'num' ? null : shuffle(q.choices.map((_, i) => i)),
      limit: ms, remaining: ms, response: null, correct: null, timedOut: false, done: false,
    };
    t.mode = null;
    t.step = 'question';
  }

  function submitAnswer(s, response, timedOut) {
    const t = s.turn;
    if (!t || t.step !== 'question' || !t.q || t.q.done) return null;
    const q = qById(t.q.id);
    if (!timedOut && q.kind === 'num' && parseNumber(response) === null) return { invalid: true };
    if (!timedOut && q.kind !== 'num' && (response === null || response === undefined || response === '')) return { invalid: true };
    const ok = !timedOut && grade(q, response);
    Object.assign(t.q, { done: true, response: timedOut ? null : response, correct: ok, timedOut: !!timedOut });
    const side = s.sides[t.side], st = side.stats;
    st.answered++; if (ok) st.correct++;
    const c = st.cat[q.cat] || (st.cat[q.cat] = { a: 0, c: 0 });
    c.a++; if (ok) c.c++;
    if (!ok) st.missed.push({ id: q.id, given: timedOut ? null : response, timedOut: !!timedOut, bonus: t.q.bonus });
    const who = s.teams[t.side].name;
    const label = t.q.bonus ? BONUS[t.q.bonus].label : TYPES[t.type].label;
    log(s, who + ' — ' + label + ': ' + (ok ? 'CORRECT' : (timedOut ? 'TIME EXPIRED' : 'INCORRECT')), 'all', ok ? 'good' : 'bad');

    if (!t.q.bonus) {
      t.mainDone = true; t.mainCorrect = ok;
      if (ok) {
        if (t.type === 'standard') t.attacks = 1;
        if (t.type === 'tactical') { t.attacks = 1; t.radarOK = side.ab.radar > 0 && t.disabled !== 'radar'; }
        if (t.type === 'double') t.attacks = 2;
      }
    } else if (ok) {
      applyBonus(s, t.side, t.q.bonus);
    }
    if (ok && st.correct % LIMITS.milestoneEvery === 0) t.pendingMilestone = true;
    t.step = 'feedback';
    return { correct: ok };
  }

  function applyBonus(s, sideIdx, kind) {
    const t = s.turn, ab = s.sides[sideIdx].ab, who = s.teams[sideIdx].name;
    if (kind === 'intel') {
      ab.intel = makeIntel(s, sideIdx);
      t.bonusResult = 'Intel report received. Open INTEL any time this match to review it.';
      log(s, 'Intel report received on the enemy fleet.', sideIdx, 'good');
    } else if (kind === 'dividend') {
      t.bonus += 1;
      t.bonusResult = 'Bonus attack earned. It will be added to your targeting phase this turn.';
      log(s, who + ' earned a dividend bonus attack.', 'all', 'good');
    } else if (kind === 'volatility') {
      if (ab.shield === 0 && !ab.shieldArmed && ab.shieldsGained < LIMITS.shieldEarnMax) {
        ab.shield = 1; ab.shieldsGained++;
        t.bonusResult = 'Shield token earned. Arm it from the Abilities panel when you want protection.';
      } else {
        ab.radar = Math.min(LIMITS.radarMax, ab.radar + 1);
        t.bonusResult = 'Radar charge earned (you already hold a shield).';
      }
      log(s, who + ' passed the volatility challenge.', 'all', 'good');
    }
  }

  function continueFeedback(s) {
    const t = s.turn;
    if (!t || t.step !== 'feedback') return false;
    const wasBonus = t.q.bonus;
    t.lastQ = t.q; t.q = null;
    if (wasBonus && t.queue.length && t.queue[0].kind === 'offer') t.queue.shift();
    if (t.pendingMilestone) { t.queue.unshift({ kind: 'milestone' }); t.pendingMilestone = false; }
    advance(s);
    return true;
  }

  /* ---------- supply drops (every 3 correct answers) ---------- */
  function milestoneOptions(s, sideIdx) {
    const ab = s.sides[sideIdx].ab;
    return [
      { id: 'radar', ok: ab.radar < LIMITS.radarMax, why: ab.radar >= LIMITS.radarMax ? 'Radar charges full' : '' },
      { id: 'shield', ok: ab.shield === 0 && ab.shieldsGained < LIMITS.shieldEarnMax,
        why: ab.shield > 0 ? 'Already holding a shield' : (ab.shieldsGained >= LIMITS.shieldEarnMax ? 'Shield limit reached' : '') },
      { id: 'repair', ok: ab.repair === 0 && !ab.repairUsed, why: ab.repairUsed ? 'Repair already used' : (ab.repair ? 'Already holding a repair kit' : '') },
      { id: 'intel', ok: true, why: '' },
    ];
  }

  function chooseMilestone(s, id) {
    const t = s.turn;
    if (!t || t.step !== 'queue' || !t.queue.length || t.queue[0].kind !== 'milestone') return false;
    const opt = milestoneOptions(s, t.side).find(o => o.id === id);
    if (!opt || !opt.ok) return false;
    const ab = s.sides[t.side].ab;
    if (id === 'radar') ab.radar++;
    if (id === 'shield') { ab.shield = 1; ab.shieldsGained++; }
    if (id === 'repair') ab.repair = 1;
    if (id === 'intel') ab.intel = makeIntel(s, t.side);
    log(s, 'Supply drop: ' + ABILITY_NAME[id] + (id === 'radar' ? ' charge' : id === 'intel' ? ' report' : ' token') + ' acquired.', t.side, 'good');
    t.queue.shift();
    // the tactical radar option depends on holding a charge
    if (t.type === 'tactical' && t.mainCorrect && t.attacks > 0 && !t.scanned && ab.radar > 0 && t.disabled !== 'radar') t.radarOK = true;
    advance(s);
    return true;
  }

  function makeIntel(s, sideIdx) {
    const opp = s.sides[1 - sideIdx];
    return { round: s.round, items: opp.fleet.map(a => ({ id: a.id, size: a.size, intact: a.dmg.filter(d => !d).length, sunk: a.sunk })) };
  }

  /* ---------- targeting ---------- */
  function isLegalTarget(s, sideIdx, r, c) {
    const n = s.settings.grid;
    if (!inBounds(n, r, c)) return false;
    const m = s.sides[1 - sideIdx].marks[key(r, c)];
    return !m || m === 'blocked' || m === 'repaired';
  }
  function legalTargets(s, sideIdx) {
    const out = [], n = s.settings.grid;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (isLegalTarget(s, sideIdx, r, c)) out.push([r, c]);
    return out;
  }
  function targetsNeeded(s) {
    const t = s.turn;
    return Math.min(t.attacks + t.bonus, legalTargets(s, t.side).length);
  }

  function setMode(s, mode) {
    const t = s.turn;
    if (!t) return false;
    if (mode === 'radar') {
      if (t.step !== 'action' || !t.radarOK || t.attacks < 1) return false;
      t.mode = 'radar'; t.radarSel = null; return true;
    }
    if (mode === 'radar-free') {
      if (!t.freeScan || ['choose', 'action', 'done'].indexOf(t.step) < 0 || t.disabled === 'radar') return false;
      t.mode = 'radar-free'; t.radarSel = null; return true;
    }
    if (mode === 'repair') {
      if (!canRepair(s) || ['choose', 'action', 'done'].indexOf(t.step) < 0) return false;
      t.mode = 'repair'; return true;
    }
    if (mode === 'attack' || mode === null) {
      t.mode = t.step === 'action' ? 'attack' : null; t.radarSel = null; return true;
    }
    return false;
  }

  function toggleTarget(s, r, c) {
    const t = s.turn;
    if (!t || t.step !== 'action' || t.mode !== 'attack') return false;
    const i = t.targets.findIndex(([a, b]) => a === r && b === c);
    if (i >= 0) { t.targets.splice(i, 1); return true; }
    if (!isLegalTarget(s, t.side, r, c)) return false;
    const need = targetsNeeded(s);
    if (need <= 0) return false;
    if (t.targets.length >= need) t.targets.pop();
    t.targets.push([r, c]);
    return true;
  }

  function setRadarSel(s, r, c) {
    const t = s.turn, n = s.settings.grid;
    if (!t || (t.mode !== 'radar' && t.mode !== 'radar-free')) return false;
    t.radarSel = [Math.max(0, Math.min(n - 2, r)), Math.max(0, Math.min(n - 2, c))];
    return true;
  }

  function resolveAttack(s, att, r, c) {
    const def = s.sides[1 - att], A = s.sides[att];
    const k = key(r, c);
    const prev = def.marks[k];
    if (prev === 'hit' || prev === 'miss') return { r, c, type: 'illegal' };
    A.stats.shots++;
    const hit = assetAt(def, r, c);
    const who = s.teams[att].name, at = coord(r, c);
    if (!hit) {
      def.marks[k] = 'miss';
      log(s, who + ' fired at ' + at + ' — MISS', 'all', 'miss');
      def.inbox.push({ kind: 'miss', text: 'Enemy fire at ' + at + ' missed.' });
      return { r, c, type: 'miss' };
    }
    if (def.ab.shieldArmed) {
      def.ab.shieldArmed = false;
      def.marks[k] = 'blocked';
      A.stats.blocked++;
      log(s, who + ' fired at ' + at + ' — BLOCKED by an enemy shield. No damage; ' + at + ' can be targeted again.', 'all', 'shield');
      def.inbox.push({ kind: 'blocked', text: 'Your shield absorbed a strike at ' + at + ' on your ' + ASSETS[hit.asset.id].name + '. The shield is used up.' });
      return { r, c, type: 'blocked' };
    }
    hit.asset.dmg[hit.seg] = true;
    def.marks[k] = 'hit';
    A.stats.hits++;
    let sunk = null;
    if (hit.asset.dmg.every(Boolean)) { hit.asset.sunk = true; sunk = hit.asset.id; A.stats.destroyed++; }
    log(s, who + ' fired at ' + at + ' — HIT' + (sunk ? '. ' + ASSETS[sunk].name.toUpperCase() + ' DESTROYED' : ''), 'all', 'hit');
    def.inbox.push({ kind: 'hit', text: 'Enemy HIT your ' + ASSETS[hit.asset.id].name + ' at ' + at + (sunk ? ' — it was DESTROYED.' : '.') });
    const win = def.fleet.every(a => a.sunk);
    return { r, c, type: 'hit', sunk, win };
  }

  /* Fire every selected target. Each attack resolves independently;
     if one ends the match, the remaining attacks are not performed. */
  function fire(s) {
    const t = s.turn;
    if (!t || t.step !== 'action' || t.mode !== 'attack') return null;
    const need = targetsNeeded(s);
    if (need < 1 || t.targets.length !== need) return null;
    if (!t.targets.every(([r, c]) => isLegalTarget(s, t.side, r, c))) return null;
    const results = [];
    const targets = t.targets.slice();
    t.targets = [];
    for (const [r, c] of targets) {
      const res = resolveAttack(s, t.side, r, c);
      results.push(res);
      if (t.attacks > 0) t.attacks--; else if (t.bonus > 0) t.bonus--;
      if (res.win) {
        s.result = { winner: t.side, reason: 'fleet' };
        log(s, s.teams[t.side].name + ' destroyed the entire enemy fleet!', 'all', 'sys');
        s.phase = 'gameover'; t.step = 'over';
        t.results.push(...results);
        return results;
      }
    }
    t.attacks = 0; t.bonus = 0; t.radarOK = false;
    t.results.push(...results);
    t.targetMs = null;
    advance(s);
    return results;
  }

  function radarScan(s) {
    const t = s.turn;
    if (!t || !t.radarSel) return null;
    const free = t.mode === 'radar-free';
    if (!free && !(t.mode === 'radar' && t.step === 'action' && t.radarOK && t.attacks > 0)) return null;
    if (free && !t.freeScan) return null;
    const ab = s.sides[t.side].ab;
    if (!free && ab.radar < 1) return null;
    const [r, c] = t.radarSel;
    const opp = s.sides[1 - t.side];
    let contact = false;
    for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 2; dc++) {
      const h = assetAt(opp, r + dr, c + dc);
      if (h && !h.asset.dmg[h.seg]) contact = true;
    }
    const scan = { r, c, contact, round: s.round };
    s.sides[t.side].scans.push(scan);
    s.sides[t.side].stats.scans++;
    if (free) t.freeScan = false;
    else { ab.radar--; t.attacks--; t.radarOK = false; t.scanned = true; }
    const area = coord(r, c) + '–' + coord(r + 1, c + 1);
    log(s, 'Radar sweep ' + area + ': ' + (contact ? 'CONTACT — undamaged asset segment detected.' : 'NO CONTACT.'), t.side, 'radar');
    log(s, s.teams[t.side].name + ' ran a radar scan.', 1 - t.side, 'radar');
    opp.inbox.push({ kind: 'radar', text: 'Enemy radar swept part of your waters.' });
    t.scanResult = scan;
    t.radarSel = null;
    t.mode = null;
    if (free) { t.mode = t.step === 'action' ? 'attack' : null; }
    else advance(s);
    return scan;
  }

  /* ---------- free actions ---------- */
  function canArmShield(s) {
    const t = s.turn; if (!t) return false;
    const ab = s.sides[t.side].ab;
    return ['choose', 'action', 'done'].indexOf(t.step) >= 0 && ab.shield > 0 && !ab.shieldArmed && t.disabled !== 'shield';
  }
  function armShield(s) {
    if (!canArmShield(s)) return false;
    const t = s.turn, ab = s.sides[t.side].ab;
    ab.shield--; ab.shieldArmed = true;
    log(s, 'Shield ARMED. It will absorb the next enemy hit on your fleet.', t.side, 'shield');
    return true;
  }
  function repairableCells(s, sideIdx) {
    const out = [];
    s.sides[sideIdx].fleet.forEach(a => { if (!a.sunk) cellsOf(a).forEach(([r, c], i) => { if (a.dmg[i]) out.push([r, c]); }); });
    return out;
  }
  function canRepair(s) {
    const t = s.turn; if (!t) return false;
    const ab = s.sides[t.side].ab;
    return ab.repair > 0 && !ab.repairUsed && t.disabled !== 'repair' && repairableCells(s, t.side).length > 0;
  }
  function repairAt(s, r, c) {
    const t = s.turn;
    if (!t || t.mode !== 'repair' || !canRepair(s)) return false;
    const side = s.sides[t.side];
    const h = assetAt(side, r, c);
    if (!h || h.asset.sunk || !h.asset.dmg[h.seg]) return false;
    h.asset.dmg[h.seg] = false;
    side.marks[key(r, c)] = 'repaired';
    side.ab.repair--; side.ab.repairUsed = true; side.stats.repairs++;
    const at = coord(r, c);
    log(s, s.teams[t.side].name + ' REPAIRED a damaged segment at ' + at + '. ' + at + ' can be targeted again.', 'all', 'repair');
    s.sides[1 - t.side].inbox.push({ kind: 'repair', text: 'The enemy repaired a damaged segment at ' + at + '. That coordinate can be targeted again.' });
    t.mode = t.step === 'action' ? 'attack' : null;
    return true;
  }

  /* Auto-resolve when the targeting timer runs out: unselected attacks are
     aimed at random legal coordinates so the turn can never stall. */
  function autoTarget(s) {
    const t = s.turn;
    if (!t || t.step !== 'action') return null;
    t.mode = 'attack'; t.radarSel = null;
    const need = targetsNeeded(s);
    const pool = legalTargets(s, t.side).filter(([r, c]) => !t.targets.some(([a, b]) => a === r && b === c));
    const pick = shuffle(pool);
    while (t.targets.length < need && pick.length) t.targets.push(pick.pop());
    log(s, 'Targeting time expired — remaining attacks were fired automatically.', 'all', 'sys');
    return fire(s);
  }

  function endTurn(s) {
    const t = s.turn;
    if (!t || s.phase !== 'turn' || t.step !== 'done') return false;
    const side = s.sides[t.side];
    side.turns++;
    side.member = (side.member + 1) % s.teams[t.side].members.length;
    s.turnNo++;
    s.turn = null;
    if (s.tutorial) { s.phase = 'pass'; return true; }
    const second = 1 - s.first;
    if (s.finalRound && t.side === second) { timeEnd(s); return true; }
    s.current = 1 - t.side;
    if (s.current === s.first) { s.round++; maybeEvent(s); }
    s.phase = 'pass';
    return true;
  }

  function maybeEvent(s) {
    if (!s.settings.events || s.tutorial) return;
    if (s.round % LIMITS.eventEvery !== 0) return;
    const ids = Object.keys(EVENTS).filter(id => id !== s.lastEvent);
    const id = ids[rint(ids.length)];
    const ev = { id, round: s.round };
    if (id === 'expense') ev.ability = ['radar', 'shield', 'repair'][rint(3)];
    s.event = ev; s.lastEvent = id;
    log(s, 'MARKET EVENT — ' + EVENTS[id].title.toUpperCase() + ': ' + eventEffect(ev), 'all', 'event');
  }
  function eventEffect(ev) {
    if (ev.id === 'expense') {
      const what = { radar: 'Radar Scan is offline (no scans of any kind)', shield: 'Shield arming is offline (shields already armed stay active)', repair: 'Repair is offline' }[ev.ability];
      return what + ' for both commanders this round.';
    }
    return EVENTS[ev.id].effect;
  }

  /* ---------- clock & timers ---------- */
  function tick(s, dt) {
    const ev = [];
    if (!s || s.paused) return ev;
    const battle = s.phase === 'pass' || s.phase === 'turn';
    if (battle && !s.tutorial) {
      s.clock.elapsed += dt;
      if (s.clock.limit && !s.clock.expired && s.clock.elapsed >= s.clock.limit) {
        s.clock.expired = true;
        ev.push('expired');
        onExpire(s);
      }
    }
    if (s.phase === 'turn' && s.turn) {
      const t = s.turn;
      if (t.step === 'question' && t.q && !t.q.done && t.q.limit > 0) {
        t.q.remaining -= dt;
        if (t.q.remaining <= 0) { t.q.remaining = 0; ev.push('qTimeout'); }
      }
      if (t.step === 'action' && t.targetMs) {
        t.targetMs -= dt;
        if (t.targetMs <= 0) { t.targetMs = 0; ev.push('targetTimeout'); }
      }
    }
    if (s.phase === 'sdQuestion' && s.sd && s.sd.q && !s.sd.q.done && s.sd.q.limit > 0) {
      s.sd.q.remaining -= dt;
      if (s.sd.q.remaining <= 0) { s.sd.q.remaining = 0; ev.push('sdTimeout'); }
    }
    return ev;
  }

  function onExpire(s) {
    if (s.phase === 'pass' && s.current === s.first) {
      log(s, 'MATCH TIME EXPIRED at the end of a full round.', 'all', 'sys');
      timeEnd(s);
    } else {
      s.finalRound = true;
      log(s, 'MATCH TIME EXPIRED — FINAL ROUND. ' + s.teams[1 - s.first].name + ' takes the last turn so both sides get equal turns.', 'all', 'sys');
    }
  }

  function accuracy(side) { return side.stats.answered ? side.stats.correct / side.stats.answered : null; }

  function decideTiebreak(s) {
    const h0 = health(s.sides[0]).intact, h1 = health(s.sides[1]).intact;
    if (h0 !== h1) return { winner: h0 > h1 ? 0 : 1, reason: 'health' };
    const A = s.sides.map(x => x.stats);
    const q0 = A[0].answered > 0, q1 = A[1].answered > 0;
    if (q0 && q1) {
      const l = A[0].correct * A[1].answered, r = A[1].correct * A[0].answered; // exact fraction compare
      if (l !== r) return { winner: l > r ? 0 : 1, reason: 'accuracy' };
    } else if (q0 !== q1) {
      return { winner: q0 ? 0 : 1, reason: 'accuracy' };
    }
    return { winner: null, reason: 'tie' };
  }

  function timeEnd(s, early) {
    s.turn = null;
    const d = decideTiebreak(s);
    if (d.winner !== null) {
      s.result = { winner: d.winner, reason: d.reason, early: !!early };
      s.phase = 'gameover';
    } else {
      startSuddenDeath(s, early);
    }
  }

  function endMatchEarly(s) {
    if (['pass', 'turn'].indexOf(s.phase) < 0) return false;
    log(s, 'Match ended early by command.', 'all', 'sys');
    timeEnd(s, true);
    return true;
  }

  /* ---------- sudden death ---------- */
  function startSuddenDeath(s, early) {
    s.sd = { round: 1, side: s.first, answers: [null, null], q: null, early: !!early, history: [] };
    s.phase = 'sdPass';
    log(s, 'Fleet health and accuracy are tied. SUDDEN-DEATH FINANCIAL CHALLENGE!', 'all', 'sys');
  }
  function sdReady(s) {
    if (s.phase !== 'sdPass') return false;
    const id = drawQuestion(s, 'calc', null);
    const ms = Math.max(timerMs(s, 'calc'), s.settings.timers.on ? 0 : 0);
    s.sd.q = { id, order: qById(id).kind === 'num' ? null : shuffle(qById(id).choices.map((_, i) => i)), limit: ms, remaining: ms, done: false, response: null, correct: null, timedOut: false };
    s.phase = 'sdQuestion';
    return true;
  }
  function sdSubmit(s, response, timedOut) {
    if (s.phase !== 'sdQuestion' || !s.sd.q || s.sd.q.done) return null;
    const q = qById(s.sd.q.id);
    if (!timedOut && q.kind === 'num' && parseNumber(response) === null) return { invalid: true };
    if (!timedOut && q.kind !== 'num' && (response === null || response === undefined || response === '')) return { invalid: true };
    const ok = !timedOut && grade(q, response);
    Object.assign(s.sd.q, { done: true, response: timedOut ? null : response, correct: ok, timedOut: !!timedOut });
    s.sd.answers[s.sd.side] = ok;
    s.sd.history.push({ round: s.sd.round, side: s.sd.side, id: q.id, correct: ok });
    if (!ok) s.sides[s.sd.side].stats.missed.push({ id: q.id, given: timedOut ? null : response, timedOut: !!timedOut, bonus: 'suddenDeath' });
    log(s, 'Sudden death — ' + s.teams[s.sd.side].name + ': ' + (ok ? 'CORRECT' : 'INCORRECT'), 'all', ok ? 'good' : 'bad');
    s.phase = 'sdFeedback';
    return { correct: ok };
  }
  function sdContinue(s) {
    if (s.phase !== 'sdFeedback') return false;
    const sd = s.sd;
    sd.q = null;
    if (sd.answers[0] !== null && sd.answers[1] !== null) {
      if (sd.answers[0] !== sd.answers[1]) {
        s.result = { winner: sd.answers[0] ? 0 : 1, reason: 'suddenDeath', early: sd.early };
        s.phase = 'gameover';
        return true;
      }
      sd.round++; sd.answers = [null, null]; sd.side = s.first;
    } else {
      sd.side = 1 - sd.side;
    }
    s.phase = 'sdPass';
    return true;
  }
  function sdDraw(s) {
    if (!s.sd || s.phase === 'gameover') return false;
    s.result = { winner: null, reason: 'draw', early: s.sd.early };
    s.phase = 'gameover';
    return true;
  }

  /* ---------- results ---------- */
  function summary(s, i) {
    const side = s.sides[i], st = side.stats, h = health(side);
    return {
      name: s.teams[i].name, members: s.teams[i].members,
      answered: st.answered, correct: st.correct,
      accuracy: st.answered ? Math.round(100 * st.correct / st.answered) : 0,
      hits: st.hits, shots: st.shots, destroyed: st.destroyed,
      health: h.intact, total: h.total,
    };
  }

  function rematchConfig(s) {
    return {
      settings: clone(s.settings), teams: clone(s.teams), mode: s.mode,
      rematch: (s.rematch || 0) + 1, lastFirst: s.first,
    };
  }

  return {
    ASSETS, FLEETS, PRESETS, DEFAULT_TIMERS, LIMITS, TYPES, BONUS, CAT_LABEL, POOL_OF, ABILITY_NAME, EVENTS,
    setRng, shuffle, clone, loadBank, qById, poolIds, buildPools, drawQuestion, parseNumber, grade, correctText, formatAnswer,
    makeFleet, cellsFor, cellsOf, key, coord, canPlace, randomizeFleet, validateFleet, assetAt, health,
    newMatch, normalizeSettings, confirmPlacement, startBattle, beginTurn, advance, queueAck, offerDecline, offerAccept,
    chooseType, submitAnswer, continueFeedback, milestoneOptions, chooseMilestone, makeIntel,
    isLegalTarget, legalTargets, targetsNeeded, setMode, toggleTarget, setRadarSel, resolveAttack, fire, radarScan,
    canArmShield, armShield, repairableCells, canRepair, repairAt, autoTarget, endTurn, maybeEvent, eventEffect,
    tick, decideTiebreak, timeEnd, endMatchEarly, accuracy, startSuddenDeath, sdReady, sdSubmit, sdContinue, sdDraw,
    summary, rematchConfig, log,
  };
})();

if (typeof module !== 'undefined') module.exports = MS;
