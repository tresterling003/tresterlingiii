import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { DAY, HOUR } from '../src/sim/clock';
import { SaveError, checkWorld, loadWorld, saveWorld } from '../src/sim/save';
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
    const { world } = loadWorld(s, { 3: (b) => ({ ...b, name: `${b.name}!` }), 4: (b) => ({ ...b, name: `${b.name}?` }) }, 5);
    expect(world.name).toBe('Test Isle!?');
  });
  it('opens an island saved by the first release, hill and all', () => {
    const file = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/save-v1.json.gz', import.meta.url))).toString());
    expect(file.version).toBe(1);
    const { world } = loadWorld(file);
    expect(checkWorld(world)).toEqual([]);
    expect(world.terrain.heightAt(-40, 8)).toBeGreaterThan(8);
    for (const e of world.entities.ofKind('tree')) expect(e.y).toBeCloseTo(world.terrain.heightAt(e.x, e.z), 3);
    world.runUntil(world.time + DAY);
    expect(world.execute({ do: 'live', action: { act: 'arrive', name: 'Me', look: world.citizens()[0]!.citizen!.look } }).ok).toBe(true);
    expect(checkWorld(world)).toEqual([]);
  }, 60000);
});
