import { describe, expect, it } from 'vitest';
import { DAY, HOUR } from '../src/sim/clock';
import { SaveError, loadWorld, saveWorld } from '../src/sim/save';
import { make, body, reload } from './helpers';

describe('persistence', () => {
  it('reloads to exactly the same world, which then lives on identically', () => {
    const a = make();
    a.runUntil(a.time + 5 * HOUR);
    a.execute({ do: 'sculpt', mode: 'raise', x: -20, z: -40, radius: 9, amount: 5 });
    a.execute({ do: 'paint', x: 4, z: -30, radius: 5, surface: 'meadow' });
    const b = reload(a);
    expect(body(b)).toBe(body(a));
    a.runUntil(a.time + 2 * DAY); b.runUntil(a.time);
    expect(body(b)).toBe(body(a));
  }, 60000);
  it('never reuses an id, even across a save', () => {
    const w = make();
    const first = w.execute({ do: 'rock', x: 10, z: 12 }) as { id: string };
    w.execute({ do: 'clear', x: 10, z: 12, radius: 1 });
    const v = reload(w);
    const second = v.execute({ do: 'rock', x: 10, z: 12 }) as { id: string };
    expect(second.id).not.toBe(first.id);
  });
  it('refuses damaged, foreign and newer saves', () => {
    const s = saveWorld(make());
    expect(() => loadWorld({ ...s, body: { ...s.body, time: 5 } })).toThrow(SaveError);
    expect(() => loadWorld({ hello: 1 })).toThrow(SaveError);
    expect(() => loadWorld({ ...s, version: 99 })).toThrow(/newer/);
  });
  it('upgrades old saves step by step', () => {
    const s = saveWorld(make());
    const { world } = loadWorld(s, { 1: (b) => ({ ...b, name: `${b.name}!` }), 2: (b) => ({ ...b, name: `${b.name}?` }) }, 3);
    expect(world.name).toBe('Test Isle!?');
  });
});
