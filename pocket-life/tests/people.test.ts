import { describe, expect, it } from 'vitest';
import type { World } from '../src/sim/world';
import { DAY, calendar } from '../src/sim/clock';
import { checkWorld } from '../src/sim/save';
import { make } from './helpers';

describe('people', () => {
  it('sleep at night, work by day, meet, and stay on walkable ground', () => {
    const w = make(), did = new Map<string, Set<string>>(), start = w.time;
    for (; w.time < start + 7 * DAY;) {
      w.tick();
      if (w.time % 600) continue;
      const h = calendar(w.time).hourF;
      for (const e of w.citizens()) {
        const c = e.citizen!;
        (did.get(e.id) ?? did.set(e.id, new Set()).get(e.id)!).add(c.activity.type);
        expect(c.activity.type).not.toBe('stuck');
        if (!c.insideId) expect(w.nav.walkable(e.x, e.z), `${e.name} at ${e.x},${e.z}`).toBe(true);
        if (h > 2 && h < 4) expect(c.activity.type, e.name).toBe('sleep');
      }
    }
    for (const e of w.citizens()) {
      expect(did.get(e.id)!.size, e.name).toBeGreaterThanOrEqual(3);
      if (e.citizen!.workId) expect(did.get(e.id)!.has('work'), e.name).toBe(true);
      expect(e.citizen!.memories.length, e.name).toBeGreaterThan(0);
    }
    expect(w.history.some((h) => h.type === 'friendship')).toBe(true);
    expect(checkWorld(w)).toEqual([]);
  }, 60000);
  it('get out of the water when the ground sinks under them', () => {
    const w = make();
    let e = undefined as ReturnType<World['citizens']>[number] | undefined;
    for (let i = 0; i < 20000 && !e; i++) {
      w.tick();
      e = w.citizens().find((p) => !p.citizen!.insideId && w.terrain.hold[Math.round(p.z + 128) * 257 + Math.round(p.x + 128)] === 0 && w.nav.fixed[w.nav.cell(p.x, p.z)] === 0);
    }
    expect(e).toBeDefined();
    for (let i = 0; i < 8; i++) w.execute({ do: 'sculpt', mode: 'lower', x: e!.x, z: e!.z, radius: 7, amount: 3 });
    expect(w.nav.walkable(e!.x, e!.z)).toBe(true);
    w.runUntil(w.time + DAY);
    expect(checkWorld(w)).toEqual([]);
  }, 60000);
});
