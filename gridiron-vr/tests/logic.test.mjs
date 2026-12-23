// Unit tests for the pure game logic (no browser, no three.js).
// Run from gridiron-vr/:  node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { YD, FIELD, zOfYard, yardOfZ, launchAngle, regressVelocity, downText, spotText, formatClock, angleWrap } from '../js/core/util.js';
import { simDrive, simPunt, simGame, fgChance } from '../js/game/sim.js';
import { TEAMS, PLAYS, PLAY_CATS, ROUTES, FORMATIONS, HOT_ROUTES, ROUTE_LABEL, ARCHETYPES, STATS, STAT_BUDGET, DIFFICULTY, defaultProfile } from '../js/game/data.js';
import { loadSave, defaultSeason, defaultSettings } from '../js/core/save.js';

test('yard lines map to field Z and back (your team drives toward -Z)', () => {
  assert.equal(zOfYard(0), FIELD.goalZ);
  assert.ok(Math.abs(zOfYard(50)) < 1e-9, 'midfield is z = 0');
  assert.ok(zOfYard(100) < zOfYard(0), 'downfield is -Z');
  for (const y of [0, 7.5, 25, 50, 99]) assert.ok(Math.abs(yardOfZ(zOfYard(y)) - y) < 1e-9);
  assert.ok(Math.abs(FIELD.goalZ - 50 * YD) < 1e-9);
});

test('launchAngle hits the target distance', () => {
  const g = 9.81;
  for (const [v, d, h] of [[18, 20, 0], [22, 40, -0.3], [15, 10, 0.5]]) {
    for (const low of [true, false]) {
      const a = launchAngle(v, d, h, g, low);
      assert.notEqual(a, null);
      const vx = v * Math.cos(a), vy = v * Math.sin(a);
      const t = d / vx;
      const y = vy * t - 0.5 * g * t * t;
      assert.ok(Math.abs(y - h) < 1e-6, `height at target ${y} vs ${h}`);
    }
  }
  assert.equal(launchAngle(5, 60, 0), null, 'out of range throws have no solution');
});

test('regressVelocity recovers a constant-velocity hand path', () => {
  const s = [];
  for (let i = 0; i < 6; i++) { const t = i / 72; s.push({ t, x: 1 + 2 * t, y: 1.5 + 0.5 * t, z: -6 * t }); }
  const v = regressVelocity(s);
  assert.ok(Math.abs(v.x - 2) < 1e-9 && Math.abs(v.y - 0.5) < 1e-9 && Math.abs(v.z + 6) < 1e-9);
  assert.deepEqual(regressVelocity([{ t: 0, x: 0, y: 0, z: 0 }]), { x: 0, y: 0, z: 0 });
});

test('text helpers', () => {
  assert.equal(formatClock(65), '1:05');
  assert.equal(formatClock(0), '0:00');
  assert.match(downText(1, 10, 25), /1st & 10/);
  assert.match(downText(3, 100 - 95, 95), /GOAL/i);
  assert.match(spotText(25), /25/);
  assert.match(spotText(50), /50/);
  assert.ok(Math.abs(angleWrap(Math.PI * 3) - Math.PI) < 1e-9 || Math.abs(angleWrap(Math.PI * 3) + Math.PI) < 1e-9);
});

test('simulated drives return valid, plausible results', () => {
  const results = new Set(['td', 'fg', 'missfg', 'punt', 'int', 'fumble', 'downs', 'safety', 'half']);
  let pts = 0;
  const N = 3000;
  for (let i = 0; i < N; i++) {
    const r = simDrive({ off: 82, def: 82, bonus: DIFFICULTY.pro.sim, startYard: 25, clockLeft: 1800 });
    assert.ok(results.has(r.result), `unknown result ${r.result}`);
    assert.ok(r.timeUsed >= 0 && r.plays >= 1);
    pts += r.result === 'td' ? 7 : r.result === 'fg' ? 3 : 0;
  }
  const perDrive = pts / N;
  assert.ok(perDrive > 0.6 && perDrive < 3.0, `points per drive ${perDrive.toFixed(2)}`);
  // harder difficulty means a better opponent offense
  let easy = 0, hard = 0;
  for (let i = 0; i < N; i++) {
    const a = simDrive({ off: 82, def: 82, bonus: DIFFICULTY.rookie.sim, startYard: 25, clockLeft: 1800 });
    const b = simDrive({ off: 82, def: 82, bonus: DIFFICULTY.legend.sim, startYard: 25, clockLeft: 1800 });
    easy += a.result === 'td' ? 7 : a.result === 'fg' ? 3 : 0;
    hard += b.result === 'td' ? 7 : b.result === 'fg' ? 3 : 0;
  }
  assert.ok(hard > easy, 'legend opponents score more than rookie ones');
});

test('punts, field goals and league games', () => {
  for (let i = 0; i < 200; i++) {
    const p = simPunt(30);
    assert.ok(p.oppStart >= 1 && p.oppStart <= 99, `opp start ${p.oppStart}`);
  }
  assert.ok(fgChance(25) > fgChance(45) && fgChance(45) > fgChance(60));
  for (let i = 0; i < 200; i++) {
    const [a, b] = simGame(TEAMS[0], TEAMS[1]);
    assert.ok(a >= 0 && b >= 0 && a !== b, 'league games never end tied');
  }
});

test('play book data is consistent', () => {
  for (const pl of PLAYS) {
    if (pl.type === 'punt' || pl.type === 'fg') continue;
    const F = FORMATIONS[pl.form];
    assert.ok(F, `${pl.id}: unknown formation ${pl.form}`);
    for (const [slot, r] of Object.entries(pl.routes || {})) {
      assert.ok(F.skill[slot], `${pl.id}: slot ${slot} not in ${pl.form}`);
      assert.ok(ROUTES[r], `${pl.id}: unknown route ${r}`);
    }
  }
  const ids = PLAYS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'play ids are unique');
});

test('archetypes fit the stat budget and teams are fictional and complete', () => {
  for (const a of ARCHETYPES) {
    const sum = STATS.reduce((s, st) => s + a.stats[st.key], 0);
    assert.equal(sum, STAT_BUDGET, `${a.id} sums to ${sum}`);
  }
  assert.equal(TEAMS.length, 16);
  assert.equal(new Set(TEAMS.map((t) => t.id)).size, 16);
  const p = defaultProfile();
  assert.ok(TEAMS.some((t) => t.id === p.team));
});

test('save falls back to defaults without storage, and seasons are well formed', () => {
  const s = loadSave(); // no localStorage in Node: defaults
  assert.deepEqual(s.settings, defaultSettings());
  assert.equal(s.season, null);
  const S = defaultSeason('BLZ');
  assert.equal(S.schedule.length, 10);
  assert.ok(S.schedule.every((g) => g.opp !== 'BLZ'));
  assert.equal(new Set(S.schedule.map((g) => g.opp)).size, 10, 'no repeat opponents');
  assert.equal(Object.keys(S.standings).length, 16);
});

test('headset detection picks the right graphics profile', async () => {
  const { questModel, pickProfile, GFX } = await import('../js/core/gfx.js');
  const q1 = 'Mozilla/5.0 (X11; Linux x86_64; Quest) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/23.0 Chrome/104 VR Safari/537.36';
  const q2 = 'Mozilla/5.0 (X11; Linux x86_64; Quest 2) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/30.0 Chrome/116 VR Safari/537.36';
  const q3 = 'Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/33.0 Chrome/122 VR Safari/537.36';
  const pro = 'Mozilla/5.0 (X11; Linux x86_64; Quest Pro) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/30.0 Chrome/116 VR Safari/537.36';
  const pc = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  assert.equal(questModel(q1), 1);
  assert.equal(questModel(q2), 2);
  assert.equal(questModel(q3), 3);
  assert.equal(questModel(pro), 2);
  assert.equal(questModel(pc), 0);
  assert.equal(pickProfile('auto', 1), 'quest');
  assert.equal(pickProfile('auto', 2), 'quest');
  assert.equal(pickProfile('auto', 3), 'high');
  assert.equal(pickProfile('auto', 0), 'high');
  assert.equal(pickProfile('auto', 0, true), 'quest');
  assert.equal(pickProfile('low', 0, true), 'low');
  for (const g of Object.values(GFX)) assert.ok(g.mobilePixelRatio >= 1);
  assert.equal(pickProfile('medium', 0), 'quest');
  assert.equal(pickProfile('low', 3), 'low');
  // the Quest 1 profile must stay lighter than desktop
  assert.ok(GFX.quest.playerDetail < GFX.high.playerDetail && !GFX.quest.shadows && GFX.quest.fieldTex <= 2048);
  for (const g of Object.values(GFX)) for (const k of ['crowdStep', 'wideFrom', 'fieldTex', 'playerDetail', 'beams', 'haze', 'fbScale']) assert.ok(k in g, `${g.name}.${k}`);
});

test('road to glory: high school season, camp, offers and the depth chart', async () => {
  const { HS_TEAMS, HS_GAMES, teamById } = await import('../js/game/data.js');
  const R = await import('../js/game/rtg.js');
  const base = defaultProfile();
  const r = R.newCareer(base, 'WR', HS_TEAMS[0].id);
  assert.equal(r.stage, 'hs');
  assert.equal(r.schedule.length, HS_GAMES);
  for (const g of r.schedule) assert.ok(teamById(g.opp).hs, 'high schools only play high schools');
  assert.equal(R.enterQuarter(r), 1, 'in high school you start');
  // play the season out
  const line = { rec: 5, recYds: 80, recTD: 1 };
  while (R.nextGame(r)) R.recordGame(r, line, true, false, R.nextGame(r).opp, { user: 28, opp: 14 });
  assert.equal(r.record.w, HS_GAMES);
  R.finishHighSchool(r);
  assert.equal(r.stage, 'camp');
  // better camps, better offers
  let n = 0;
  const roles = (score) => { const o = R.makeOffers(score, () => ((n = (n * 9301 + 49297) % 233280) / 233280)); return o; };
  for (const score of [5, 50, 95]) {
    const o = roles(score);
    assert.ok(o.length >= 3 && o.length <= 5, `${o.length} offers`);
    for (const x of o) assert.ok(x.depth >= 0 && x.depth <= 2 && !teamById(x.team).hs);
  }
  const avg = (score) => { let s = 0, k = 0; for (let i = 0; i < 20; i++) for (const x of roles(score)) { s += x.depth; k++; } return s / k; };
  assert.ok(avg(95) > avg(50) && avg(50) > avg(5), 'a stronger camp earns bigger roles');
  const c = R.recordCamp(r, { forty: 4.5, shuttle: 4.3 });
  assert.equal(r.stage, 'offers');
  assert.ok(c.score >= 0 && c.score <= 100 && c.stars >= 1 && c.stars <= 5);
  assert.ok(R.campScore(r, { forty: 4.35, shuttle: 4.1 }).score > R.campScore(r, { forty: 5.2, shuttle: 5.3 }).score);
  // sign as a backup and earn the job
  R.signOffer(r, { team: TEAMS[0].id, depth: 0 });
  assert.equal(r.stage, 'college');
  assert.equal(r.profile.team, TEAMS[0].id);
  assert.equal(R.enterQuarter(r), 4, '3rd string goes in for the 4th quarter');
  let promos = 0;
  for (let i = 0; i < 6 && R.nextGame(r); i++) {
    const L = R.recordGame(r, { rec: 3, recYds: 60, recTD: 1 }, true, false, R.nextGame(r).opp, { user: 24, opp: 10 });
    assert.ok(L.trust > 0);
    if (L.promoted) promos++;
  }
  assert.ok(promos >= 1 && r.depth >= 1, 'good games move you up the depth chart');
  // old saves keep working
  const old = R.migrateCareer({ v: 1, pos: 'QB', profile: { ...base, stats: { ...r.profile.stats } }, season: 2, week: 3, schedule: [], record: { w: 1, l: 1 } });
  assert.equal(old.stage, 'college');
  assert.equal(R.enterQuarter(old), 1);
});

test('playbook: every play uses real slots, routes and categories; hot routes are valid', () => {
  assert.ok(PLAYS.length >= 40, 'a full playbook');
  const ids = new Set();
  for (const p of PLAYS) {
    assert.ok(!ids.has(p.id), `duplicate play id ${p.id}`); ids.add(p.id);
    assert.ok(PLAY_CATS.includes(p.cat), `${p.id} category`);
    const F = FORMATIONS[p.form];
    assert.ok(F, `${p.id} formation ${p.form}`);
    assert.equal(Object.keys(F.skill).length, 5, `${p.form}: five skill players (11 on the field)`);
    for (const [slot, r] of Object.entries(p.routes)) {
      assert.ok(F.skill[slot], `${p.id}: slot ${slot} is in ${p.form}`);
      assert.ok(ROUTES[r], `${p.id}: route ${r}`);
    }
    if (p.type === 'run' || p.type === 'option') assert.ok(p.run && p.run.path.length >= 2, `${p.id} run path`);
  }
  for (const c of PLAY_CATS) assert.ok(PLAYS.some((p) => p.cat === c), `plays in ${c}`);
  for (const r of HOT_ROUTES) { assert.ok(ROUTES[r], `hot route ${r}`); assert.ok(ROUTE_LABEL[r], `label for ${r}`); }
  for (const r of Object.keys(ROUTES)) assert.ok(ROUTE_LABEL[r], `label for ${r}`);
});

test('road to glory: game goals earn recruiting stars and better camps', async () => {
  const { HS_TEAMS } = await import('../js/game/data.js');
  const R = await import('../js/game/rtg.js');
  let n = 7;
  const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  for (const pos of ['QB', 'RB', 'WR', 'LB', 'CB', 'S']) {
    const r = R.newCareer(defaultProfile(), pos, HS_TEAMS[0].id);
    for (let k = 0; k < 20; k++) {
      const G = R.makeGoals(r, 3, rnd);
      assert.equal(G.length, 3);
      assert.equal(new Set(G.map((x) => x.text)).size, 3, `${pos}: three different goals`);
      for (const x of G) {
        assert.ok(x.text && !x.text.includes('{n}') && (x.stat || x.final), `${pos}: ${x.text}`);
        if (x.stat) assert.ok(x.n >= 1);
      }
    }
    // shorter quarters ask for less
    const big = R.makeGoals(r, 8, () => 0.1)[0], small = R.makeGoals(r, 2, () => 0.1)[0];
    assert.ok(big.n >= small.n, `${pos}: ${big.text} vs ${small.text}`);
  }
  // goals check off from the stat line; final ones only at the whistle
  assert.ok(R.goalMet({ stat: 'recYds', n: 50 }, { recYds: 62 }, { user: 0, opp: 0 }, false));
  assert.ok(!R.goalMet({ final: 'win' }, {}, { user: 21, opp: 7 }, false));
  assert.ok(R.goalMet({ final: 'win' }, {}, { user: 21, opp: 7 }, true));
  assert.ok(R.goalMet({ final: 'noInt' }, { att: 12, ints: 0 }, { user: 0, opp: 0 }, true));
  assert.ok(!R.goalMet({ final: 'noInt' }, { att: 2 }, { user: 0, opp: 0 }, true), 'no credit for not throwing');
  assert.ok(R.goalMet({ stat: 'stops', n: 2 }, { pbu: 1, sacks: 1 }, { user: 0, opp: 0 }, false));
  // two players, same games: the one who hits their goals is the better recruit
  const play = (hit) => {
    const r = R.newCareer(defaultProfile(), 'WR', HS_TEAMS[0].id);
    while (R.nextGame(r)) {
      const goals = [{ stat: 'rec', n: 3, text: 'a' }, { stat: 'recYds', n: 50, text: 'b' }, { final: 'win', text: 'c' }];
      const L = R.recordGame(r, hit ? { rec: 4, recYds: 70 } : { rec: 2, recYds: 30 }, true, false, R.nextGame(r).opp, { user: 21, opp: 14 }, goals);
      assert.equal(L.gstars, hit ? 3 : 1);
      assert.equal(L.goals.length, 3);
    }
    R.finishHighSchool(r);
    return r;
  };
  const star = play(true), meh = play(false);
  assert.equal(R.recruitStars(star), 5);
  assert.ok(R.recruitStars(meh) < R.recruitStars(star));
  assert.ok(R.schoolsInterested(star) > R.schoolsInterested(meh));
  const cs = R.campScore(star, { forty: 4.8, shuttle: 4.6 }), cm = R.campScore(meh, { forty: 4.8, shuttle: 4.6 });
  assert.ok(cs.score > cm.score && cs.goals.stars > cm.goals.stars, 'goal stars lift the camp score');
});
