// Road to Glory: a career as one player at any position. You create him, he's drafted by a
// team, and every game you only play your own snaps. Good games earn XP; levels give
// upgrade points to spend on your attributes.
import { TEAMS, defaultProfile, teamById } from './data.js';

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

export function makeSchedule(teamId) {
  const others = TEAMS.filter((t) => t.id !== teamId).map((t) => t.id);
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  return others.slice(0, RTG_GAMES).map((opp, i) => ({ week: i + 1, opp, home: i % 2 === 0, result: null }));
}

// A new career. base: the look/name to start from (your main player).
export function newCareer(base, pos, teamId) {
  const def = defaultProfile();
  const profile = {
    ...def,
    first: base.first, last: base.last, number: base.number, skin: base.skin, gloves: base.gloves, cleats: base.cleats,
    visor: base.visor, hand: base.hand, heightCm: base.heightCm, team: teamId,
    stats: { ...START[pos] }, archetype: 'rtg',
  };
  if (pos !== 'QB' && profile.number < 10) profile.number = pos === 'WR' || pos === 'CB' ? 80 + profile.number : pos === 'RB' ? 20 + profile.number : pos === 'S' ? 30 + profile.number : 50 + profile.number;
  return { v: 1, pos, profile, xp: 0, level: 1, points: 2, season: 1, week: 0, schedule: makeSchedule(teamId), record: { w: 0, l: 0 }, seasonTotals: emptyTotals(), totals: emptyTotals(), last: null, history: [] };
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

// Record a finished game. Returns { xp, levels, grade }.
export function recordGame(rtg, s, won, tie, oppId, score) {
  const g = nextGame(rtg);
  if (g) { g.result = { us: score.user, them: score.opp, won, tie }; }
  rtg.week = rtg.schedule.filter((x) => x.result).length;
  if (won) rtg.record.w++; else if (!tie) rtg.record.l++;
  for (const T of [rtg.totals, rtg.seasonTotals]) {
    T.games++; if (won) T.w++; else if (!tie) T.l++;
    for (const k of RTG_STAT_KEYS) T[k] = Math.round((T[k] || 0) + (s[k] || 0));
  }
  const xp = gameXP(s, won);
  rtg.xp += xp;
  let levels = 0;
  while (rtg.xp >= xpToNext(rtg.level)) { rtg.xp -= xpToNext(rtg.level); rtg.level++; rtg.points += 3; levels++; }
  rtg.last = { opp: oppId, score, won, tie, stats: { ...s }, xp, levels, grade: grade(xp) };
  rtg.history.push({ season: rtg.season, week: rtg.week, opp: oppId, us: score.user, them: score.opp, xp });
  if (rtg.history.length > 40) rtg.history.shift();
  return rtg.last;
}

export function seasonDone(rtg) { return !nextGame(rtg); }

export function startNextSeason(rtg) {
  rtg.season++;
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
