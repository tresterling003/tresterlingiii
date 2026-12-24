import { describe, expect, it } from 'vitest';
import { PuzzleEngine } from '../src/core/engine';
import { Hints } from '../src/core/hints';
import { Rng } from '../src/core/rng';
import { SaveFile } from '../src/core/save';
import { findDeadEnds, solve, validate } from '../src/core/solver';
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
    const ids = solve(ROOM_614).plan.map(a => a.id);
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
    expect(findDeadEnds(bad, false).deadEnds.length).toBeGreaterThan(0);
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
  it('escalate, then follow progress all the way out', () => {
    for (const data of [ROOM_614, generate614('hint').data]) {
      const e = new PuzzleEngine(data), h = new Hints(e);
      expect([h.next()!.level, h.next()!.level, h.next()!.level, h.next()!.level]).toEqual([1, 2, 3, 3]);
      for (let i = 0; i < 40 && !e.has(data.goal); i++) expect(e.perform(h.next()!.step)).toBe(true);
      expect(e.has(data.goal)).toBe(true);
      expect(h.next()).toBeNull();
    }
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
  it('ignores impossible progress and damaged data', () => {
    const e = new PuzzleEngine(ROOM_614);
    e.restore(['exit.leave', 'nonsense']);
    expect(e.facts.size).toBe(0);
    const s = store(); s.setItem('blackbox.game', '{broken'); s.setItem('blackbox.settings', '{"textSize":1.5}');
    const f = new SaveFile(s);
    expect(f.loadGame()).toBeNull();
    expect(f.loadSettings().textSize).toBe(1.5);
    expect(f.loadSettings().captions).toBe(true);
  });
});
