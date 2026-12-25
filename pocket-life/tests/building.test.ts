import { describe, expect, it } from 'vitest';
import { DAY } from '../src/sim/clock';
import { checkWorld } from '../src/sim/save';
import { ANIMALS, BUILDING_TYPES, WEATHERS } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { body, make, reload } from './helpers';

/** Raise a fresh island in the empty sea and return its centre. */
function newLand(w: World) {
  const x = 0, z = -100;
  for (let i = 0; i < 12; i++) for (const dx of [-12, 0, 12]) expect(w.execute({ do: 'sculpt', mode: 'land', x: x + dx, z, radius: 15, amount: 0.5 }).ok).toBe(true);
  return { x, z };
}
describe('adding to the world', () => {
  it('raises new land from the sea and never lowers what exists', () => {
    const w = make(), was = w.terrain.heights.slice(), { x, z } = newLand(w);
    expect(w.terrain.heightAt(x, z)).toBeGreaterThan(1.8);
    for (let i = 0; i < was.length; i++) expect(w.terrain.heights[i]!).toBeGreaterThanOrEqual(was[i]! - 1e-5);
  });
  it('builds every kind of building on it, level and reachable, and undoes them exactly', () => {
    for (const type of BUILDING_TYPES) {
      const w = make();
      w.quests.done.push('ch1', 'ch2', 'ch4', 'roots', 'biz');
      const { x, z } = newLand(w), n = w.entities.size, land = w.terrain.heights.slice(), r = w.execute({ do: 'build', type, x, z, ry: 0.7 });
      expect(r, type).toMatchObject({ ok: true });
      const b = w.entities.get((r as { id: string }).id)!;
      expect(w.nav.walkable(b.building!.doorX, b.building!.doorZ), type).toBe(true);
      expect(w.nav.walkable(b.x, b.z)).toBe(false);
      expect(checkWorld(w)).toEqual([]);
      expect(w.undo()).toBe(true);
      expect(w.entities.size).toBe(n);
      expect(w.terrain.heights).toEqual(land);
    }
  }, 60000);
  it('refuses water, overlaps and roads', () => {
    const w = make(), house = w.entities.ofKind('building')[0]!;
    expect(w.execute({ do: 'build', type: 'house', x: 0, z: -110, ry: 0 }).ok).toBe(false);
    expect(w.execute({ do: 'build', type: 'house', x: house.x + 3, z: house.z, ry: 0 }).ok).toBe(false);
    expect(w.execute({ do: 'build', type: 'house', x: 20, z: 5, ry: 0 }).ok).toBe(false);
  });
  it('lays a road people can use, and undo removes it', () => {
    const w = make(), roads = w.roads, before = w.terrain.heights.slice();
    expect(w.execute({ do: 'road', points: [[-15, 20], [-22, 28], [-24, 36], [-22, 44]] })).toMatchObject({ ok: true });
    expect(w.roads.length).toBe(roads.length + 1);
    expect(w.nav.path(-22, 44, 20, 20)).not.toBeNull();
    expect(body(reload(w))).toBe(body(w));
    w.undo();
    expect(w.roads).toBe(roads);
    expect(w.terrain.heights).toEqual(before);
  });
  it('welcomes people who find a home and live there', () => {
    const w = make(), ids: string[] = [];
    for (let i = 0; i < 12; i++) { const r = w.execute({ do: 'person', x: 5, z: 12 }); if (r.ok) ids.push(r.id!); }
    expect(ids.length).toBe(12);
    w.runUntil(w.time + 2 * DAY);
    for (const id of ids) { const c = w.entities.get(id)!.citizen!; expect(w.entities.get(c.homeId)?.building).toBeDefined(); expect(c.activity.type).not.toBe('stuck'); }
    expect(checkWorld(w)).toEqual([]);
    expect(body(reload(w))).toBe(body(w));
  }, 60000);
  it('rehomes people when their house comes down, and undo sends them back', () => {
    const w = make(), house = w.entities.get(w.citizens()[0]!.citizen!.homeId)!, lived = w.citizens().filter((c) => c.citizen!.homeId === house.id), cafe = w.entities.ofKind('building').find((b) => b.building!.type === 'cafe')!;
    expect(w.execute({ do: 'remove', id: house.id }).ok).toBe(true);
    for (const c of lived) { expect(c.citizen!.homeId).not.toBe(house.id); expect(c.citizen!.memories.some((m) => m.type === 'lost-home')).toBe(true); }
    expect(checkWorld(w)).toEqual([]);
    w.undo();
    for (const c of lived) expect(c.citizen!.homeId).toBe(house.id);
    const staff = w.citizens().filter((c) => c.citizen!.workId === cafe.id);
    expect(staff.length).toBeGreaterThan(0);
    w.execute({ do: 'remove', id: cafe.id });
    for (const c of staff) expect(c.citizen!.workId).toBeNull();
    w.runUntil(w.time + 2 * DAY);
    expect(checkWorld(w)).toEqual([]);
  }, 60000);
  it('removing a person leaves no dangling ties', () => {
    const w = make(), gone = w.citizens()[1]!;
    w.runUntil(w.time + DAY);
    expect(w.execute({ do: 'remove', id: gone.id }).ok).toBe(true);
    expect(checkWorld(w)).toEqual([]);
    w.undo();
    expect(w.entities.get(gone.id)).toBe(gone);
    expect(checkWorld(w)).toEqual([]);
  });
  it('keeps every animal on ground it can stand on', () => {
    const w = make();
    for (const species of ANIMALS) for (let i = 0; i < 40; i++) w.execute({ do: 'animal', species, x: -60 + i * 3, z: species === 'duck' ? 78 : -14 });
    expect(new Set(w.animals().map((a) => a.animal!.species)).size).toBe(ANIMALS.length);
    w.runUntil(w.time + DAY);
    for (const a of w.animals()) expect(a.animal!.species === 'duck' ? w.terrain.heightAt(a.x, a.z) < -0.3 : w.nav.walkable(a.x, a.z), a.id).toBe(true);
    expect(body(reload(w))).toBe(body(w));
  }, 60000);
  it('settles snow, melts it, and keeps people in when it pours', () => {
    const w = make();
    for (const type of WEATHERS) expect(w.execute({ do: 'weather', type }).ok).toBe(true);
    w.execute({ do: 'weather', type: 'snow' }); w.runUntil(w.time + 4 * 3600);
    expect(w.weather.snow).toBe(1);
    const strolls = (type: 'clear' | 'storm') => { const v = make(); v.runUntil(9 * 3600 + Math.floor(v.time / DAY) * DAY); let n = 0; for (let i = 0; i < 48; i++) { v.execute({ do: 'weather', type }); v.runUntil(v.time + 600); n += v.citizens().filter((c) => ['park', 'beach', 'walk'].includes(c.citizen!.activity.type)).length; } return n; };
    expect(strolls('storm')).toBeLessThan(strolls('clear') * 0.6);
  }, 60000);
});
