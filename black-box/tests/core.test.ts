import { describe, expect, it } from 'vitest';
import { PuzzleEngine } from '../src/core/engine';
import { BUDGET, Hints, whereabouts, type Hint } from '../src/core/hints';
import { ending, leftRoom, lostAttempt, MEMORY, newNight, nightBudget, readNight, STUCK_THERE, trusts } from '../src/core/night';
import { MORSE, WORD } from '../src/core/cases/western';
import { TARGET, WEIGHTS } from '../src/core/cases/funhouse';
import { ROOMS, unlocked } from '../src/core/rooms';
import { Rng } from '../src/core/rng';
import { SaveFile, type Profile } from '../src/core/save';
import { findDeadEnds, routes, solve, validate, validatePuzzle, withoutSecrets } from '../src/core/solver';
import { BIRDS, GAUGES, HOTEL } from '../src/core/cases/hotel';
import { copyOf, LEVELS, STAIR, stairHeight } from '../src/core/story';
import { buildRoom614, ROOM_614 } from '../src/core/cases/room614';
import { generate614, propose614 } from '../src/core/cases/generate614';

const { actions: _a, code: _c, goal: _g, format: _f, ...truth } = ROOM_614;

describe('Room 614, handcrafted', () => {
  it('has the designed combination and time', () => {
    expect(ROOM_614.code).toBe('2497');
    expect(ROOM_614.time).toEqual({ hour: 8, minute: 35, pm: true });
  });
  it('is fair, solvable and has no softlocks in any reachable state', () => {
    const v = validate(ROOM_614);
    expect(v.problems).toEqual([]);
    expect(v.states).toBeGreaterThan(100);
  });
  it('solves in the designed order', () => {
    const ids = solve(withoutSecrets(ROOM_614)).plan.map(a => a.id);
    const order = ['phone.answer', 'reservation.read', 'clock.set', 'take.key', 'suitcase.unlock', 'mirror.reveal', 'safe.open', 'photo.place', 'tape.play', 'exit.unlock', 'exit.leave'];
    expect(ids.filter(i => order.includes(i))).toEqual(order);
  });
  it('refuses actions whose requirements are missing', () => {
    const e = new PuzzleEngine(ROOM_614);
    for (const id of ['suitcase.unlock', 'photo.place', 'tape.play', 'exit.unlock', 'exit.leave', 'take.key']) expect(e.perform(id)).toBe(false);
    expect(e.facts.size).toBe(0);
  });
  it('allows skipping ahead with a known code', () => {
    const e = new PuzzleEngine(ROOM_614);
    expect(e.perform('safe.open')).toBe(true);
    expect(e.perform('take.keycard')).toBe(true);
    expect(e.perform('exit.unlock')).toBe(false); // the reader is still dead
    expect(solve(e.data, e.facts, e.done, false).solvable).toBe(true);
  });
});

describe('validator catches broken cases', () => {
  it('key locked in its own suitcase', () => {
    const v = validate(buildRoom614({ ...truth, contents: { drawer: [], suitcase: ['uv', 'photo', 'message', 'key'], safe: ['keycard', 'cassette', 'photo2'] } }));
    expect(v.ok).toBe(false);
    expect(v.problems.join()).toMatch(/Not solvable/);
  });
  it('missing item', () => {
    expect(validate(buildRoom614({ ...truth, contents: { ...truth.contents, drawer: [] } })).ok).toBe(false);
  });
  it('contradictory combination', () => { expect(validate({ ...ROOM_614, code: '1111' }).problems.join()).toMatch(/contradicts/); });
  it('painting missing from the walls', () => {
    expect(validate(buildRoom614({ ...truth, paintings: { ...truth.paintings, desk: 'moon' } })).ok).toBe(false);
  });
  it('consumable that can be wasted', () => {
    const bad = { ...ROOM_614, actions: [...ROOM_614.actions, { id: 'burn', label: 'Burn it', requires: ['have:photo'], adds: ['ash'], consumes: ['have:photo'], hints: ['', '', ''] as [string, string, string] }] };
    expect(findDeadEnds(withoutSecrets(bad), false).deadEnds.length).toBeGreaterThan(0);
    expect(validate(bad).problems.join()).toMatch(/Not solvable|Softlock/);
  });
});

describe('generated variations', () => {
  it('the raw proposer does make unsolvable rooms, so validation matters', () => {
    const rng = new Rng('raw');
    const bad = Array.from({ length: 200 }, () => propose614(rng, 'x')).filter(c => !validate(c, false).ok).length;
    expect(bad).toBeGreaterThan(20);
  });
  it('300 seeds are all valid, fair and never fall back', () => {
    const structures = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const g = generate614(`s${i}`);
      expect(g.fallback).toBe(false);
      expect(validate(g.data, i % 20 === 0).problems).toEqual([]);
      structures.add(JSON.stringify(Object.values(g.data.contents).map(c => [...c].sort())));
    }
    expect(structures.size).toBeGreaterThan(20);
  }, 60_000);
  it('the same seed gives the same room', () => { expect(generate614('daily-2026-12-24')).toEqual(generate614('daily-2026-12-24')); });
});

describe('hints', () => {
  it('follow progress all the way out, one paid hint per step', () => {
    for (const data of [ROOM_614, generate614('hint').data, HOTEL, ...ROOMS.slice(1).map(r => r.puzzle)]) {
      const e = new PuzzleEngine(data), h = new Hints(e, Infinity); let steps = 0;
      for (; steps < 40 && !e.has(data.goal); steps++) { const n = h.next() as Hint; expect(n.text.length).toBeGreaterThan(10); expect(e.perform(n.action.id)).toBe(true); for (const a of data.actions) if (!a.hints[0]) e.perform(a.id); }
      expect(e.has(data.goal)).toBe(true); expect(h.used).toBe(steps); expect(h.next()).toBeNull();
    }
  });
  it('cost one each, asking again is free, and run out', () => {
    expect(BUDGET).toEqual({ easy: 5, medium: 3, hard: 0 });
    const e = new PuzzleEngine(ROOM_614), h = new Hints(e, BUDGET.medium), first = h.next() as Hint, again = h.next() as Hint;
    expect([first.left, again.left, again.again]).toEqual([2, 2, true]); expect(again.text).not.toBe(first.text);
    for (let i = 0; i < 2; i++) { e.perform((h.next() as Hint).action.id); h.next(); } expect(h.left).toBe(0);
    e.perform(h.target()!.id); expect(h.next()).toBe('empty'); expect(h.used).toBe(3);
  });
  it('do not give away the hidden way out, until it has been found', () => {
    const e = new PuzzleEngine(ROOM_614); for (const a of solve(ROOM_614).plan) if (!['shaft.open', 'shaft.leave', 'photo.place', 'tape.play', 'exit.unlock', 'exit.leave'].includes(a.id)) e.perform(a.id);
    e.perform('safe.open'); expect(new Hints(e, 9).target()!.id).not.toMatch(/shaft/); e.perform('shaft.open'); expect(new Hints(e, 9).target()!.id).toBe('shaft.leave');
  });
  it('say where to look from where the player stands', () => {
    const eye = { x: 0, y: 1.6, z: 0 };
    expect(whereabouts(eye, 0, { x: 0, y: 1, z: -3 })).toMatch(/^Straight ahead, 4 steps/); expect(whereabouts(eye, 0, { x: -2, y: 1, z: 0 })).toMatch(/^To your left/);
    expect(whereabouts(eye, 0, { x: 0.1, y: 0.2, z: 3 })).toMatch(/^Right behind you.*low down/); expect(whereabouts(eye, Math.PI / 2, { x: 0, y: 1, z: -2 })).toMatch(/^To your right/);
  });
});

describe('every room in the arcade', () => {
  for (const r of ROOMS) it(`${r.title}: every way out works and nothing can get stuck`, () => {
    expect(validatePuzzle(r.puzzle).problems).toEqual([]);
    expect(routes(r.puzzle).map(x => x.end.route).filter(Boolean).sort()).toEqual(r.routes.map(x => x.id).filter(x => r.id !== 'room614' || x === 'service').sort());
    if (r.id === 'room614') expect([...routes(r.puzzle), ...routes(HOTEL)].map(x => x.end.route).filter(Boolean).sort()).toEqual(r.routes.map(x => x.id).sort());
    expect(r.routes.length).toBeGreaterThan(1); expect(r.eggs.length).toBe(3);
  });
  it('unlock one after another', () => {
    const p: Profile = { records: [], eggs: {} }; expect(ROOMS.filter(r => unlocked(p, r.id)).map(r => r.id)).toEqual(['room614']);
    for (const [i, r] of ROOMS.entries()) { p.records.push({ when: '', seconds: 60, hints: 0, ending: '', seed: null, room: r.id, difficulty: 'medium', free: false }); expect(ROOMS.filter(x => unlocked(p, x.id)).length).toBe(Math.min(ROOMS.length, i + 2)); }
  });
  it('the western word really is what the tape says', () => { expect([...WORD].map(c => MORSE[c]).join(' ')).toBe('-.-. .-. --- .--'); });
  it('only one set of things balances the scale', () => {
    const k = Object.keys(WEIGHTS), hits = []; for (let m = 1; m < 1 << k.length; m++) { const s = k.filter((_, i) => m & (1 << i)); if (s.reduce((t, x) => t + WEIGHTS[x], 0) === TARGET) hits.push(s); } expect(hits).toEqual([['elephant', 'cake', 'bananas']]);
  });
});

describe('saves', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
  it('restores a run by replaying it, in any order', () => {
    const a = new PuzzleEngine(ROOM_614);
    ['phone.answer', 'clock.set', 'take.key', 'suitcase.unlock', 'take.photo', 'photo.place'].forEach(i => expect(a.perform(i)).toBe(true));
    const b = new PuzzleEngine(ROOM_614);
    b.restore([...a.done].reverse());
    expect([...b.facts].sort()).toEqual([...a.facts].sort());
  });
  it('carries on a game and records from the first release', () => {
    const s = store(); s.setItem('blackbox.game', JSON.stringify({ version: 1, seed: null, done: ['phone.answer'], items: {}, clock: 515, lamps: { bed: false }, elapsed: 5, hintsUsed: 1, player: [0, 0, 0] })); s.setItem('blackbox.profile', JSON.stringify({ records: [{ when: 'x', seconds: 9, hints: 0, ending: 'answered', seed: null }] }));
    const f = new SaveFile(s), g = f.loadGame('room614')!; expect(g.done).toEqual(['phone.answer']); expect(g.extra.clock).toBe(515); expect(unlocked(f.loadProfile(), 'western')).toBe(true); expect(unlocked(f.loadProfile(), 'tech')).toBe(false);
    f.saveGame('room614', g); f.clearGame('room614'); expect(f.loadGame('room614')).toBeNull();
  });
  it('ignores impossible progress and damaged data', () => {
    const e = new PuzzleEngine(ROOM_614);
    e.restore(['exit.leave', 'nonsense']);
    expect(e.facts.size).toBe(0);
    const s = store(); s.setItem('blackbox.game', '{broken'); s.setItem('blackbox.settings', '{"textSize":1.5}');
    const f = new SaveFile(s);
    expect(f.loadGame('room614')).toBeNull();
    expect(f.loadSettings().textSize).toBe(1.5);
    expect(f.loadSettings().captions).toBe(true);
  });
});

describe('the whole game', () => {
  it('the hotel: either way out, nothing gets stuck, and the valves can always be solved', () => {
    for (const r of routes(HOTEL)) expect(r.solvable).toBe(true); expect(HOTEL.actions.filter(a => a.route).every(a => a.hints[2])).toBe(true); expect(BIRDS).toHaveLength(3);
    expect(HOTEL.actions.find(a => a.id === 'take.staffkey')!.requires).toEqual(['lured']); // he looks after it until a telephone rings
    expect(HOTEL.actions.find(a => a.id === 'bill.stamp')!.requires).toContain('power:lift'); // so nobody can stroll down the stairs, pay and leave without the case in 613
    const key = (s: number[]) => s.join(), seen = new Set([key(GAUGES.start)]), q = [GAUGES.start], turn = (s: number[], i: number) => s.map((v, k) => (GAUGES.moves[i].includes(k) ? (v + 1) % GAUGES.steps : v)); while (q.length) { const s = q.pop()!; for (let i = 0; i < 3; i++) { const n = turn(s, i); if (!seen.has(key(n))) { seen.add(key(n)); q.push(n); } } }
    const goal = key([GAUGES.green, GAUGES.green, GAUGES.green]); expect(seen.has(goal)).toBe(true); for (const s0 of seen) { const s2 = new Set([s0]), q2 = [s0.split(',').map(Number)]; while (q2.length) { const s = q2.pop()!; for (let i = 0; i < 3; i++) { const n = turn(s, i); if (!s2.has(key(n))) { s2.add(key(n)); q2.push(n); } } } expect(s2.has(goal)).toBe(true); }
    let g = GAUGES.start; for (const i of [0, 1, 1, 2]) g = turn(g, i); expect(key(g)).toBe(goal);
  });
  it('the hotel stairs join up without a step out of place', () => {
    const { w, d, main, mid, rise } = STAIR; for (const x of [0.5, 1.7]) { expect(stairHeight(x, main)).toBe(0); expect(Math.abs(stairHeight(x, mid))).toBeCloseTo(rise); expect(stairHeight(x, d)).toBe(stairHeight(x, mid)); for (let z = 0; z < d; z += 0.05) expect(Math.abs(stairHeight(x, z + 0.05) - stairHeight(x, z))).toBeLessThan(0.05); }
    expect(stairHeight(w / 2 - 0.01, d) - stairHeight(w / 2 + 0.01, d)).toBeCloseTo(2 * rise); expect(LEVELS.map((_, i) => copyOf(i))).toEqual([0, 0, 0, 0, 0, 1, 2]);
  });
  it('has a memory for every room and a way out that saves somebody', () => { for (const r of ROOMS) { expect(r.routes.some(q => q.id === STUCK_THERE[r.id].route)).toBe(true); expect(MEMORY[r.id].length).toBeGreaterThan(40); } });
  it('gives every room its own hints, and losing gives nothing back', () => {
    let n = newNight('medium'); expect(nightBudget(n)).toBe(3); n = leftRoom(n, 'walked', 100, 1); n = lostAttempt(n, 50, 1, ['a']); expect([n.at, n.seconds, n.hints, nightBudget(n)]).toEqual([1, 150, 2, 2]); expect(n.paid).toEqual(['a']); n = leftRoom(n, 'honest', 10, 5); expect(nightBudget(n)).toBe(3); expect(n.paid).toEqual([]);
  });
  it('ends according to who came along', () => { const play = (f: (i: number) => boolean) => ROOMS.reduce((n, r, i) => leftRoom(n, f(i) ? STUCK_THERE[r.id].route : r.routes.find(q => q.id !== STUCK_THERE[r.id].route)!.id, 60, 0), newNight('easy')); expect(ending(play(() => true)).kind).toBe(6); expect(ending(play(() => false)).title).toBe('OUT, ALONE'); const m = ending(play(i => i === 2)); expect(m.kind).toBe(1); expect(m.lines[0]).toContain('MIRA came out'); expect(m.lines[2]).toContain('6:00'); expect(ending(play(() => true), 'together').title).toBe('EVERYBODY OUT'); expect(ending(play(() => false), 'stay').title).toBe('PLAYER TWO'); expect([trusts(play(i => i < 4)), trusts(play(i => i < 3))]).toEqual([true, false]); });
  it('rejects damaged saves', () => { const n = leftRoom(newNight('easy'), 'answered', 5, 0); expect(readNight(n)).toEqual(n); expect(readNight({ ...n, at: 3 })).toBeNull(); expect(readNight({ ...n, parts: [{ ...n.parts[0], route: 'x' }] })).toBeNull(); expect(readNight({} as never)).toBeNull(); });
});
