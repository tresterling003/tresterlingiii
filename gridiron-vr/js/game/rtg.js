// Road to Glory: a career as one player at any position. It starts with a senior season at a
// small-town high school, then a showcase camp (40-yard dash and a shuttle, plus a throwing test
// for quarterbacks) that earns college offers. Sign as a starter, or as a backup and climb the
// depth chart by earning the coach's trust. Every game you only play your own snaps. Good games
// earn XP; levels give upgrade points to spend on your attributes.
import { TEAMS, HS_TEAMS, HS_GAMES, defaultProfile, teamById } from './data.js';
import { gameBucket, filmScore } from './grade.js';

export const RTG_POS = [
  { id: 'QB', label: 'Quarterback', role: 'QB', blurb: 'Every snap goes through you. Read it and rip it.', attrs: ['power', 'accuracy', 'speed', 'agility', 'strength', 'stamina'] },
  { id: 'RB', label: 'Running Back', role: 'RB', blurb: 'Take the handoff, hit the hole, make them miss.', attrs: ['speed', 'agility', 'strength', 'hands', 'stamina'] },
  { id: 'WR', label: 'Wide Receiver', role: 'WR', blurb: 'Run your route, get open, and go get the ball.', attrs: ['speed', 'agility', 'hands', 'strength', 'stamina'] },
  { id: 'LB', label: 'Linebacker', role: 'DEF', slot: 'MLB', blurb: 'Shed blocks, blitz the QB and fill the hole.', attrs: ['tackle', 'strength', 'speed', 'agility', 'hands'] },
  { id: 'CB', label: 'Cornerback', role: 'DEF', slot: 'CB2', blurb: 'Lock up receivers and jump the route.', attrs: ['speed', 'agility', 'hands', 'tackle', 'stamina'] },
  { id: 'S', label: 'Safety', role: 'DEF', slot: 'FS', blurb: 'Patrol the deep middle and punish every catch.', attrs: ['speed', 'tackle', 'hands', 'agility', 'strength'] },
];
export const RTG_ATTR_LABEL = { speed: 'Speed', agility: 'Agility', strength: 'Strength', power: 'Throw Power', accuracy: 'Accuracy', stamina: 'Stamina', hands: 'Hands', tackle: 'Tackling' };
export const RTG_ATTR_HELP = {
  speed: 'Top sprint speed', agility: 'Cuts, jukes and spins', strength: 'Trucks, stiff arms, shedding blocks', power: 'How far and fast you throw',
  accuracy: 'Where your throws land', stamina: 'How long you can sprint', hands: 'Catching and interceptions', tackle: 'Bringing ball carriers down',
};

// Rookie ratings by position (about 72 overall)
const START = {
  QB: { speed: 70, agility: 70, strength: 66, power: 76, accuracy: 74, stamina: 70, hands: 60, tackle: 45 },
  RB: { speed: 78, agility: 76, strength: 70, power: 55, accuracy: 50, stamina: 72, hands: 68, tackle: 50 },
  WR: { speed: 80, agility: 76, strength: 60, power: 55, accuracy: 50, stamina: 72, hands: 74, tackle: 45 },
  LB: { speed: 72, agility: 68, strength: 76, power: 50, accuracy: 50, stamina: 72, hands: 60, tackle: 76 },
  CB: { speed: 80, agility: 78, strength: 60, power: 50, accuracy: 50, stamina: 72, hands: 68, tackle: 66 },
  S: { speed: 77, agility: 72, strength: 66, power: 50, accuracy: 50, stamina: 72, hands: 66, tackle: 72 },
};

export const RTG_GAMES = 10;
export const RTG_STAT_KEYS = ['att', 'comp', 'passYds', 'passTD', 'ints', 'car', 'rushYds', 'rushTD', 'rec', 'recYds', 'recTD', 'tkl', 'sacks', 'defInt', 'pbu'];

export function posInfo(id) { return RTG_POS.find((p) => p.id === id) || RTG_POS[0]; }
export function isDefense(id) { return posInfo(id).role === 'DEF'; }

export function overall(rtg) {
  const P = posInfo(rtg.pos), st = rtg.profile.stats;
  const w = P.attrs.map((k, i) => (i < 2 ? 1.5 : 1));
  const sum = P.attrs.reduce((s, k, i) => s + (st[k] || 50) * w[i], 0);
  return Math.round(sum / w.reduce((a, b) => a + b, 0));
}

export function xpToNext(level) { return 400 + level * 120; }

function emptyTotals() { const t = { games: 0, w: 0, l: 0 }; for (const k of RTG_STAT_KEYS) t[k] = 0; return t; }

// Your place on a college depth chart. enterQ: the quarter the coach puts you in.
export const DEPTH = [
  { id: '3', label: '3rd String', enterQ: 4, blurb: 'You get the 4th quarter. Play well to earn the coach\'s trust.' },
  { id: '2', label: '2nd String', enterQ: 3, blurb: 'You play the second half. Keep earning trust to start.' },
  { id: 'S', label: 'Starter', enterQ: 1, blurb: 'You start every game. Earn more trust to become a veteran starter.' },
  { id: 'S+', label: 'Veteran Starter', enterQ: 1, blurb: 'The coach counts on you. Keep it up to be named captain.' },
  { id: 'C', label: 'Captain', enterQ: 1, blurb: 'You lead the team.' },
];
export const TRUST_MAX = 1000;
const TRUST_GAIN = { 'A+': 450, A: 360, B: 260, C: 150, D: 60 };

export function makeSchedule(teamId) {
  const hs = !!teamById(teamId).hs;
  const others = (hs ? HS_TEAMS : TEAMS).filter((t) => t.id !== teamId).map((t) => t.id);
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const n = hs ? HS_GAMES : RTG_GAMES;
  const weeks = others.slice(0, n).map((opp, i) => ({ opp, home: i % 2 === 0 }));
  // the high school district has five other schools: after one game each, rematches at the other field
  for (let i = 0; weeks.length < n && others.length; i++) weeks.push({ opp: weeks[i].opp, home: !weeks[i].home });
  return weeks.map((w, i) => ({ week: i + 1, opp: w.opp, home: w.home, result: null }));
}

// A new career, starting as a high school senior. base: the look/name to start from (your
// main player). hsId: your high school.
export function newCareer(base, pos, hsId) {
  const def = defaultProfile();
  const stats = {};
  for (const [k, v] of Object.entries(START[pos])) stats[k] = v - 6; // a senior, not yet a college player
  const profile = {
    ...def,
    first: base.first, last: base.last, number: base.number, skin: base.skin, gloves: base.gloves, cleats: base.cleats,
    visor: base.visor, hand: base.hand, heightCm: base.heightCm, team: hsId,
    sleeves: base.sleeves, sleeveColor: base.sleeveColor, neck: base.neck, tattoo: base.tattoo, brand: base.brand,
    stats, archetype: 'rtg',
  };
  if (pos !== 'QB' && profile.number < 10) profile.number = pos === 'WR' || pos === 'CB' ? 80 + profile.number : pos === 'RB' ? 20 + profile.number : pos === 'S' ? 30 + profile.number : 50 + profile.number;
  return {
    v: 2, pos, profile, stage: 'hs', hsTeam: hsId, year: 0, depth: 2, trust: 0, camp: null, offers: null,
    xp: 0, level: 1, points: 2, season: 1, week: 0, schedule: makeSchedule(hsId), record: { w: 0, l: 0 },
    seasonTotals: emptyTotals(), totals: emptyTotals(), hsTotals: null, last: null, history: [],
  };
}

// Careers saved before the high school stage: carry on as a college starter.
export function migrateCareer(r) {
  if (!r || !r.profile || !r.profile.stats) return null;
  if (r.v === 2) return r;
  if (r.v !== 1) return null;
  return { ...r, v: 2, stage: 'college', hsTeam: null, year: r.season || 1, depth: 2, trust: 0, camp: null, offers: null, hsTotals: null };
}

export function depthInfo(rtg) { return DEPTH[Math.max(0, Math.min(DEPTH.length - 1, rtg.depth | 0))]; }
// The quarter you come in this game (1 = you start).
export function enterQuarter(rtg) { return rtg.stage === 'college' ? depthInfo(rtg).enterQ : 1; }
export function classLabel(rtg) {
  if (rtg.stage !== 'college') return 'HS Senior';
  return ['Freshman', 'Sophomore', 'Junior', 'Senior'][Math.min(3, (rtg.year || 1) - 1)];
}

export function nextGame(rtg) { return rtg.schedule.find((g) => !g.result) || null; }

// XP for one game from your stat line.
export function gameXP(s, won) {
  let xp = 120 + (won ? 150 : 0);
  xp += (s.passYds || 0) * 0.8 + (s.passTD || 0) * 60 - (s.ints || 0) * 35;
  xp += (s.rushYds || 0) * 1.6 + (s.rushTD || 0) * 70 + (s.car || 0) * 4;
  xp += (s.rec || 0) * 18 + (s.recYds || 0) * 1.3 + (s.recTD || 0) * 70;
  xp += (s.tkl || 0) * 28 + (s.sacks || 0) * 60 + (s.defInt || 0) * 100 + (s.pbu || 0) * 35;
  return Math.max(50, Math.round(xp));
}

// Grade A+..D from XP earned.
export function grade(xp) {
  return xp >= 900 ? 'A+' : xp >= 700 ? 'A' : xp >= 520 ? 'B' : xp >= 360 ? 'C' : 'D';
}

// Record a finished game. Returns { xp, levels, grade, trust, promoted }.
export function recordGame(rtg, s, won, tie, oppId, score, goals = null) {
  const g = nextGame(rtg);
  const met = goals ? goals.map((G) => ({ text: G.text, done: goalMet(G, s, score, true) })) : [];
  const gstars = met.filter((m) => m.done).length;
  if (g) { g.result = { us: score.user, them: score.opp, won, tie }; }
  rtg.week = rtg.schedule.filter((x) => x.result).length;
  if (won) rtg.record.w++; else if (!tie) rtg.record.l++;
  for (const T of [rtg.totals, rtg.seasonTotals]) {
    T.games++; if (won) T.w++; else if (!tie) T.l++;
    for (const k of RTG_STAT_KEYS) T[k] = Math.round((T[k] || 0) + (s[k] || 0));
  }
  // the film grade: every snap you played, ball or no ball (grade.js). With enough snaps it's the
  // game grade, and a good one is worth XP on top of the stat line.
  const snapAvg = (s.snaps || 0) >= 6 ? filmScore(s.gradeSum, s.snaps) : null;
  const filmXP = snapAvg === null ? 0 : Math.round(Math.max(-40, Math.min(120, (snapAvg - 77) * 6)));
  const xp = Math.max(50, gameXP(s, won) + gstars * 50 + filmXP);
  rtg.xp += xp;
  if (rtg.stage !== 'college' && goals) {
    rtg.recruit = rtg.recruit || { stars: 0, max: 0 };
    rtg.recruit.stars += gstars; rtg.recruit.max += goals.length;
  }
  let levels = 0;
  while (rtg.xp >= xpToNext(rtg.level)) { rtg.xp -= xpToNext(rtg.level); rtg.level++; rtg.points += 3; levels++; }
  // a backup is graded on the snaps they got: a strong 4th quarter counts like a strong game
  const share = (5 - enterQuarter(rtg)) / 4;
  const gr = snapAvg !== null ? gameBucket(snapAvg) : grade(Math.round(gameXP(s, won) / share - (share < 1 ? 120 * (1 / share - 1) : 0)));
  let trust = 0, promoted = null;
  if (rtg.stage === 'college') {
    trust = TRUST_GAIN[gr] + (won ? 40 : 0) + gstars * 70;
    rtg.trust += trust;
    while (rtg.trust >= TRUST_MAX && rtg.depth < DEPTH.length - 1) { rtg.trust -= TRUST_MAX; rtg.depth++; promoted = depthInfo(rtg).label; }
    if (rtg.depth >= DEPTH.length - 1) rtg.trust = Math.min(rtg.trust, TRUST_MAX);
  }
  rtg.last = { opp: oppId, score, won, tie, stats: { ...s }, xp, levels, grade: gr, film: snapAvg, filmXP, snaps: s.snaps || 0, trust, promoted, share, goals: met, gstars,
    recruit: rtg.stage !== 'college' && goals ? recruitStars(rtg) : null };
  rtg.history.push({ season: rtg.season, week: rtg.week, opp: oppId, us: score.user, them: score.opp, xp, hs: rtg.stage === 'hs' });
  if (rtg.history.length > 40) rtg.history.shift();
  return rtg.last;
}

export function seasonDone(rtg) { return !nextGame(rtg); }

// ---------- game goals: three challenges a week, a star apiece ----------
// In high school the stars are your recruiting rating (they feed the camp score and the offers);
// in college each star earns coach trust and bonus XP.
// kind 'count': done as soon as the stat gets there. 'final': judged at the final whistle.
const GOALS = {
  QB: [
    { stat: 'passYds', text: 'Throw for {n} yards', n: [120, 170, 220] },
    { stat: 'passTD', text: 'Throw {n} touchdown passes', n: [1, 2, 2], one: 'Throw a touchdown pass' },
    { stat: 'comp', text: 'Complete {n} passes', n: [9, 12, 15] },
    { stat: 'rushYds', text: 'Run for {n} yards', n: [15, 25, 35] },
    { final: 'noInt', text: 'Throw no interceptions' },
    { final: 'pct', text: 'Complete {n}% of your passes', n: [55, 60, 65] },
  ],
  RB: [
    { stat: 'rushYds', text: 'Run for {n} yards', n: [50, 70, 90] },
    { stat: 'rushTD', text: 'Score {n} rushing touchdowns', n: [1, 1, 2], one: 'Score a rushing touchdown' },
    { stat: 'car', text: 'Carry the ball {n} times', n: [6, 8, 10] },
    { stat: 'scrim', text: 'Gain {n} yards from scrimmage', n: [60, 85, 110] },
    { final: 'ypc', text: 'Average {n} yards a carry', n: [4, 4.5, 5] },
  ],
  WR: [
    { stat: 'rec', text: 'Catch {n} passes', n: [2, 3, 4] },
    { stat: 'recYds', text: 'Get {n} receiving yards', n: [35, 50, 70] },
    { stat: 'recTD', text: 'Catch {n} touchdown passes', n: [1, 1, 1], one: 'Catch a touchdown pass' },
    { stat: 'long', text: 'Make a catch of {n}+ yards', n: [15, 20, 25] },
    { final: 'film', text: 'Grade out at B or better on film', n: [80, 82, 84] },
  ],
  DEF: [
    { stat: 'tkl', text: 'Make {n} tackles', n: [3, 4, 6] },
    { stat: 'stops', text: 'Make {n} plays on the ball (INT, PD or sack)', n: [1, 1, 2], one: 'Make a play on the ball (INT, PD or sack)' },
    { stat: 'defInt', text: 'Intercept a pass', n: [1, 1, 1] },
    { final: 'hold', text: 'Hold them to {n} points or fewer', n: [21, 17, 14] },
    { final: 'film', text: 'Grade out at B or better on film', n: [80, 82, 84] },
  ],
  team: [
    { final: 'win', text: 'Win the game' },
  ],
};
const GOAL_STAT = {
  scrim: (s) => (s.rushYds || 0) + (s.recYds || 0),
  stops: (s) => (s.defInt || 0) + (s.pbu || 0) + (s.sacks || 0),
};
export function goalValue(goal, s) { return (GOAL_STAT[goal.stat] || ((x) => x[goal.stat] || 0))(s); }

// Build this week's three goals. Targets get tougher in college and as a starter, and shrink
// for short quarters or when you only come in for part of the game.
export function makeGoals(rtg, quarterMin = 3, rnd = Math.random) {
  const P = posInfo(rtg.pos);
  const pool = (GOALS[P.role === 'DEF' ? 'DEF' : rtg.pos] || GOALS.QB).slice();
  const tier = rtg.stage === 'college' ? Math.min(2, 1 + (rtg.depth >= 3 ? 1 : 0)) : 0;
  const share = (5 - enterQuarter(rtg)) / 4;
  const scale = Math.max(0.35, Math.min(1.6, (quarterMin / 3) ** 0.8 * share));
  const pick = () => pool.splice(Math.floor(rnd() * pool.length), 1)[0];
  // the headline stat for the position, one more, then sometimes the team goal
  const out = [pool.shift(), pick(), share >= 1 && rnd() < 0.45 ? GOALS.team[0] : pick()];
  return out.map((G) => {
    let n = G.n ? G.n[tier] : 0;
    if (G.stat && n > 1) n = Math.max(1, Math.round(n * (G.stat.endsWith('Yds') || G.stat === 'scrim' || G.stat === 'long' ? Math.max(0.7, scale) : scale)));
    if (G.stat && /Yds|scrim/.test(G.stat)) n = Math.max(10, Math.round(n / 5) * 5);
    const text = (n === 1 && G.one ? G.one : G.text).replace('{n}', n);
    return { stat: G.stat || null, final: G.final || null, n, text };
  });
}

// Is the goal met? s: your stat line; score: { user, opp } (needed for the final ones).
export function goalMet(goal, s, score, final) {
  if (goal.stat) return goalValue(goal, s) >= goal.n;
  if (!final) return false;
  switch (goal.final) {
    case 'win': return score.user > score.opp;
    case 'noInt': return (s.att || 0) >= 5 && !(s.ints > 0);
    case 'pct': return (s.att || 0) >= 6 && (s.comp || 0) / s.att * 100 >= goal.n;
    case 'ypc': return (s.car || 0) >= 5 && (s.rushYds || 0) / s.car >= goal.n;
    case 'hold': return score.opp <= goal.n;
    case 'film': return (s.snaps || 0) >= 6 && filmScore(s.gradeSum, s.snaps) >= goal.n;
    default: return false;
  }
}

// Recruiting rating (1-5 stars) from the goal stars earned so far in high school.
export function recruitStars(rtg) {
  const R = rtg.recruit;
  if (!R || !R.max) return 2;
  return Math.max(1, Math.min(5, Math.round(1 + (R.stars / R.max) * 4)));
}
// How many programs are keeping an eye on you, for the hub.
export function schoolsInterested(rtg) {
  const R = rtg.recruit;
  if (!R || !R.max) return 2;
  return Math.max(1, Math.min(TEAMS.length, Math.round(2 + R.stars * 0.75)));
}

export function startNextSeason(rtg) {
  rtg.season++;
  if (rtg.stage === 'college') rtg.year = (rtg.year || 1) + 1;
  rtg.week = 0;
  rtg.record = { w: 0, l: 0 };
  rtg.seasonTotals = emptyTotals();
  rtg.schedule = makeSchedule(rtg.profile.team);
  rtg.points += 2; // offseason training
}

export function upgrade(rtg, key) {
  const st = rtg.profile.stats;
  if (rtg.points < 1 || (st[key] || 0) >= 99) return false;
  st[key] = Math.min(99, (st[key] || 50) + 2);
  rtg.points--;
  return true;
}

// One-line stat summary for your position.
export function statLine(pos, s) {
  const r = (v) => Math.round(v || 0);
  if (pos === 'QB') return `${r(s.comp)}/${r(s.att)} · ${r(s.passYds)} YDS · ${r(s.passTD)} TD · ${r(s.ints)} INT · ${r(s.rushYds)} RUSH`;
  if (pos === 'RB') return `${r(s.car)} CAR · ${r(s.rushYds)} YDS · ${r(s.rushTD)} TD · ${r(s.rec)} REC ${r(s.recYds)} YDS`;
  if (pos === 'WR') return `${r(s.rec)} REC · ${r(s.recYds)} YDS · ${r(s.recTD)} TD`;
  return `${r(s.tkl)} TKL · ${r(s.sacks)} SACK · ${r(s.defInt)} INT · ${r(s.pbu)} PD`;
}

export function teamOf(rtg) { return teamById(rtg.profile.team); }

// ---------- the showcase camp and offers ----------

// Camp result: drill times plus how your senior season went, as a 0-100 score and a star rating.
// res: { forty, shuttle, acc } (seconds, seconds, and for quarterbacks 0-1 throwing accuracy).
export function campScore(rtg, res) {
  const lin = (v, a, b) => Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100));
  const forty = lin(res.forty, 5.4, 4.3);
  const shuttle = lin(res.shuttle, 5.2, 4.0);
  const T = rtg.hsTotals || rtg.seasonTotals;
  const games = Math.max(1, T.games || 0);
  const avgXP = rtg.history.filter((h) => h.hs).reduce((a, h) => a + h.xp, 0) / games;
  // the season: how you played, how the team did, and the game goals you hit (your recruiting stars)
  const R = rtg.recruit;
  const goalPct = R && R.max ? R.stars / R.max : null;
  const season = goalPct == null ? Math.min(100, lin(avgXP, 250, 950) * 0.8 + ((T.w || 0) / games) * 20)
    : Math.min(100, lin(avgXP, 250, 950) * 0.45 + ((T.w || 0) / games) * 15 + goalPct * 40);
  const drills = rtg.pos === 'QB' ? forty * 0.25 + shuttle * 0.25 + lin(res.acc || 0, 0.1, 0.8) * 0.5 : forty * 0.55 + shuttle * 0.45;
  const score = Math.round(drills * 0.55 + season * 0.45);
  const stars = Math.max(1, Math.min(5, Math.round(score / 20 + 0.5)));
  return { ...res, drills: Math.round(drills), season: Math.round(season), score, stars, goals: R && R.max ? { stars: R.stars, max: R.max } : null };
}

// College offers from a camp score: better prospects hear from better programs, and earn a
// higher spot on the depth chart.
export function makeOffers(score, rnd = Math.random) {
  // Your prospect rating against each program: the big schools want you as a backup who
  // earns the job, smaller ones will start you right away. That trade-off is the choice.
  const R = 62 + score * 0.3; // about 62 to 92
  const ovr = (t) => (t.off + t.def) / 2;
  const roleFor = (t) => { const d = R - ovr(t); return d >= -1 ? 2 : d >= -7 ? 1 : 0; };
  const sorted = [...TEAMS].sort((a, b) => ovr(b) - ovr(a));
  const want = sorted.filter((t) => rnd() < Math.max(0.12, Math.min(0.9, 0.9 - Math.max(0, ovr(t) - R) * 0.07)));
  for (let i = sorted.length - 1; want.length < 3 && i >= 0; i--) if (!want.includes(sorted[i])) want.push(sorted[i]);
  want.sort((a, b) => ovr(b) - ovr(a));
  let offers = want.slice(0, 5);
  // always keep the best school that would start you, if any wants you
  const starter = want.find((t) => roleFor(t) === 2);
  if (starter && !offers.includes(starter)) offers = offers.slice(0, 4).concat(starter);
  return offers.map((t) => ({ team: t.id, depth: roleFor(t) }));
}

export function finishHighSchool(rtg) {
  rtg.hsTotals = { ...rtg.seasonTotals };
  rtg.stage = 'camp';
}

export function recordCamp(rtg, res) {
  rtg.camp = campScore(rtg, res);
  rtg.offers = makeOffers(rtg.camp.score);
  rtg.stage = 'offers';
  rtg.points += 1 + Math.floor(rtg.camp.score / 34); // what the camp coaches taught you
  return rtg.camp;
}

// Sign with a school: your college career starts at its depth-chart spot.
export function signOffer(rtg, offer) {
  rtg.stage = 'college';
  rtg.profile.team = offer.team;
  rtg.depth = offer.depth;
  rtg.trust = 0;
  rtg.year = 1;
  rtg.season = 1;
  rtg.week = 0;
  rtg.record = { w: 0, l: 0 };
  rtg.seasonTotals = emptyTotals();
  rtg.schedule = makeSchedule(offer.team);
  rtg.offers = null;
}

