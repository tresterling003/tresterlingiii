import { describe, expect, it } from 'vitest';
import { DAY, HOUR } from '../src/sim/clock';
import { feteSpots, nextFete } from '../src/sim/fete';
import { CROPS, bedsOf, digRefusal } from '../src/sim/garden';
import { WARES, bagOf, pay, remark, type PlayerAction } from '../src/sim/player';
import { planRound } from '../src/sim/round';
import { checkWorld } from '../src/sim/save';
import { dayIncome } from '../src/sim/trade';
import type { BuildingType } from '../src/sim/types';
import { World } from '../src/sim/world';
import { body, make, reload } from './helpers';

const go = (w: World, action: PlayerAction) => w.execute({ do: 'live', action });
const settled = (seed?: string) => { const w = make(seed); expect(go(w, { act: 'arrive', name: 'Sam Reed', look: w.citizens()[0]!.citizen!.look }).ok).toBe(true); return w; };
const at = (w: World, day: number, hour: number) => w.runUntil(Math.floor(w.time / DAY) * DAY + day * DAY + hour * HOUR);
const find = (w: World, type: BuildingType) => w.entities.ofKind('building').find((b) => b.building!.type === type)!;
const rich = (w: World, cents: number) => pay(w, 'outside', w.player!.id, cents, 'Test');
const dig = (w: World) => {
  const home = w.entities.get(w.player!.player!.homeId)!.building!;
  for (let r = 4; r < 40; r += 1.5) for (let a = 0; a < 6.28; a += 0.4) {
    const x = home.doorX + Math.sin(a) * r, z = home.doorZ + Math.cos(a) * r;
    if (digRefusal(w, x, z)) continue;
    w.player!.x = x + 1; w.player!.z = z; w.entities.index(w.player!);
    const got = go(w, { act: 'dig', x, z, ry: 0 });
    if (got.ok) return (got as { id: string }).id;
  }
  throw new Error('nowhere to dig');
};

describe('money in the town', () => {
  it('residents earn, spend what they have, and never go below nothing', () => {
    const w = make(), cafe = find(w, 'cafe');
    w.runUntil(w.time + 3 * DAY);
    expect(w.citizens().some((c) => (c.citizen!.money ?? 0) > 0)).toBe(true);
    expect((cafe.building!.till ?? 0) + (find(w, 'grocery').building!.till ?? 0)).toBeGreaterThan(0);
    for (const c of w.citizens()) expect(c.citizen!.money ?? 0).toBeGreaterThanOrEqual(0);
    expect(w.ledger).toEqual([]);
    expect(checkWorld(w)).toEqual([]);
  }, 30000);
  it('sells you a business that pays each morning, and more once improved', () => {
    const w = settled(), boats = find(w, 'boathouse');
    expect(go(w, { act: 'trade', id: boats.id }).ok).toBe(false);
    rich(w, 200000);
    expect(go(w, { act: 'trade', id: boats.id }).ok).toBe(true);
    expect(boats.ownerId).toBe(w.player!.id);
    at(w, 1, 6.5);
    const first = boats.building!.yours!.last;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(1400);
    at(w, 1, 6.5);
    expect(boats.building!.yours!.last).toBe(1400);
    expect(go(w, { act: 'trade', id: boats.id }).ok).toBe(true);
    expect(dayIncome(w, boats)).toBe(2100);
    expect(checkWorld(w)).toEqual([]);
    expect(body(reload(w))).toBe(body(w));
  }, 30000);
  it('folds old accounts together without losing a cent', () => {
    const w = settled();
    for (let i = 0; i < 5000; i++) pay(w, i % 3 ? 'outside' : w.player!.id, i % 3 ? w.player!.id : 'outside', 7 + (i % 50), 'x');
    expect(w.ledger.length).toBeLessThan(2001);
    expect(checkWorld(w)).toEqual([]);
  });
});
describe('garden', () => {
  it('grows radishes overnight when watered, and sells them', () => {
    const w = settled();
    at(w, 0, 17);
    const id = dig(w), bed = w.entities.get(id)!;
    expect(go(w, { act: 'sow', id, crop: 'radishes' }).ok).toBe(true);
    expect(go(w, { act: 'harvest', id }).ok).toBe(false);
    expect(go(w, { act: 'water', id }).ok).toBe(true);
    const v = reload(w);
    expect(body(v)).toBe(body(w));
    w.runUntil(w.time + 15 * HOUR);
    expect(bed.bed!.grown).toBe(1);
    expect(go(w, { act: 'harvest', id }).ok).toBe(true);
    expect(bagOf(w).some((i) => i.item!.type === 'radishes')).toBe(true);
    at(w, 0, 11);
    expect(go(w, { act: 'enter', id: find(w, 'grocery').id }).ok).toBe(true);
    const had = w.player!.player!.money;
    expect(go(w, { act: 'sell' }).ok).toBe(true);
    expect(w.player!.player!.money).toBe(had + CROPS.radishes!.sells);
    for (const k of Object.keys(CROPS)) expect(WARES[k]).toBeDefined();
    expect(checkWorld(w)).toEqual([]);
  }, 30000);
  it('goes back to grass, and nothing can be built on a bed', () => {
    const w = settled(), id = dig(w), e = w.entities.get(id)!;
    expect(w.execute({ do: 'build', type: 'house', x: e.x, z: e.z, ry: 0 }).ok).toBe(false);
    expect(go(w, { act: 'fill', id }).ok).toBe(true);
    expect(bedsOf(w)).toHaveLength(0);
  });
});
describe('parties', () => {
  it('happen on Wednesday and Saturday, and people come', () => {
    const w = settled();
    expect(feteSpots(w).length).toBeGreaterThan(30);
    expect(nextFete(w)).toContain('Wednesday');
    at(w, 2, 17.9);
    expect(w.fete.on).toBeNull();
    at(w, 0, 19.5);
    expect(w.fete.on?.name).toBe('Blossom Fair');
    const there = w.citizens().filter((c) => c.citizen!.activity.type === 'party').length;
    expect(there).toBeGreaterThan(w.citizens().length / 3);
    const v = reload(w);
    expect(body(v)).toBe(body(w));
    w.runUntil(w.time + 4 * HOUR);
    expect(w.fete.on).toBeNull();
    expect(checkWorld(w)).toEqual([]);
  }, 30000);
  it('pays for a good dance once, and gives one slice of cake', () => {
    const w = settled();
    expect(w.execute({ do: 'party' }).ok).toBe(false);
    at(w, 0, 12);
    expect(w.execute({ do: 'party' }).ok).toBe(true);
    expect(w.execute({ do: 'party' }).ok).toBe(false);
    expect(go(w, { act: 'danced', score: 1 }).ok).toBe(false);
    go(w, { act: 'walk', x: 2, z: 10, ry: 0 });
    w.player!.x = 2; w.player!.z = 10; w.entities.index(w.player!);
    const had = w.player!.player!.money;
    expect(go(w, { act: 'danced', score: 1 }).ok).toBe(true);
    const after = w.player!.player!.money;
    expect(after).toBeGreaterThanOrEqual(had + 1000);
    go(w, { act: 'danced', score: 1 });
    expect(w.player!.player!.money).toBe(after);
    expect(go(w, { act: 'cake' }).ok).toBe(true);
    expect(go(w, { act: 'cake' }).ok).toBe(false);
    expect(remark(w, w.citizens()[0]!).length).toBeGreaterThan(3);
  });
});
describe('courier round', () => {
  it('plans doors that can be reached, on many islands', () => {
    for (let i = 0; i < 8; i++) {
      const w = make(`round-${i}`), r = planRound(w, () => (i * 0.13) % 1)!;
      expect(r.stops.length).toBe(5);
      expect(new Set(r.stops.map((s) => s.id)).size).toBe(5);
      expect(r.seconds).toBeGreaterThan(20);
      expect(r.seconds).toBeLessThan(260);
    }
  }, 30000);
});
