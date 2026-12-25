import { describe, expect, it } from 'vitest';
import { DAY, HOUR } from '../src/sim/clock';
import { bagOf, WARES, type PlayerAction } from '../src/sim/player';
import { fixturesOf } from '../src/sim/fixtures';
import { PIER, lotPoint } from '../src/sim/town';
import { blocked, stride } from '../src/sim/walk';
import { checkWorld } from '../src/sim/save';
import type { World } from '../src/sim/world';
import { body, make, reload } from './helpers';

const go = (w: World, action: PlayerAction) => w.execute({ do: 'live', action });
const at = (w: World, hour: number) => w.runUntil(Math.floor(w.time / DAY) * DAY + hour * HOUR + (w.time % DAY >= hour * HOUR ? DAY : 0));
const find = (w: World, type: string) => w.entities.ofKind('building').find((b) => b.building!.type === type)!;
function settled() {
  const w = make();
  // Prize money has its own tests; here only the thing being tested should move money.
  w.quests.done.push('arrive', 'meet', 'shift', 'cook', 'friend');
  expect(go(w, { act: 'arrive', name: 'Sam Reed', look: w.citizens()[0]!.citizen!.look }).ok).toBe(true);
  return { w, me: w.player!, p: w.player!.player! };
}
describe('living in the world', () => {
  it('gives you an empty home, savings and a few belongings', () => {
    const { w, me, p } = settled();
    expect(w.citizens().some((c) => c.citizen!.homeId === p.homeId)).toBe(false);
    expect(w.entities.get(p.homeId)!.ownerId).toBe(me.id);
    expect(p.money).toBe(4000);
    expect(checkWorld(w)).toEqual([]);
  });
  it('keeps a mug in a drawer through days, god-mode changes and a reload', () => {
    const { w, p } = settled(), home = p.homeId;
    go(w, { act: 'enter', id: home });
    const mug = w.itemsAt(home, 'table')[0]!;
    expect(go(w, { act: 'take', item: mug.id }).ok).toBe(true);
    expect(go(w, { act: 'put', item: mug.id, spot: 'drawers' }).ok).toBe(false);
    go(w, { act: 'toggle', spot: 'drawers' });
    expect(go(w, { act: 'put', item: mug.id, spot: 'drawers' }).ok).toBe(true);
    go(w, { act: 'leave' });
    w.runUntil(w.time + DAY);
    const other = w.entities.ofKind('building').find((b) => b.building!.type === 'house' && b.id !== home)!;
    expect(w.execute({ do: 'remove', id: other.id }).ok).toBe(true);
    const v = reload(w);
    expect(body(v)).toBe(body(w));
    expect(v.itemsAt(home, 'drawers').map((i) => i.id)).toEqual([mug.id]);
    expect(v.entities.get(mug.id)!.ownerId).toBe(v.player!.id);
  }, 30000);
  it('moves money and ownership together when you shop', () => {
    const { w, me, p } = settled(), shop = find(w, 'grocery');
    at(w, 10);
    expect(go(w, { act: 'buy', ware: 'bread' }).ok).toBe(false);
    expect(go(w, { act: 'enter', id: shop.id }).ok).toBe(true);
    const r = go(w, { act: 'buy', ware: 'bread' }) as { id: string };
    expect(p.money).toBe(4000 - WARES.bread!.cents);
    expect(shop.building!.till).toBe(WARES.bread!.cents);
    expect(w.entities.get(r.id)!.ownerId).toBe(me.id);
    while (go(w, { act: 'buy', ware: 'book' }).ok);
    expect(p.money).toBeGreaterThanOrEqual(0);
    expect(go(w, { act: 'buy', ware: 'book' }).ok).toBe(false);
    expect(checkWorld(w)).toEqual([]);
  });
  it('pays for work, and only for right orders', () => {
    const { w, p } = settled(), cafe = find(w, 'cafe');
    at(w, 9);
    go(w, { act: 'enter', id: cafe.id });
    go(w, { act: 'serve', right: false, seconds: 5 });
    expect(p.money).toBe(4000);
    go(w, { act: 'serve', right: true, seconds: 10 });
    expect(p.money).toBeGreaterThan(4000);
    const before = p.money;
    go(w, { act: 'finishShift', orders: 1 });
    expect(p.money).toBe(before + 550);
    expect(checkWorld(w)).toEqual([]);
  });
  it('shuts shops at night and lets you sleep until morning', () => {
    const { w, p } = settled();
    at(w, 22);
    expect(go(w, { act: 'enter', id: find(w, 'grocery').id }).ok).toBe(false);
    expect(go(w, { act: 'sleep' }).ok).toBe(false);
    go(w, { act: 'enter', id: p.homeId });
    expect(go(w, { act: 'sleep' }).ok).toBe(true);
    expect((w.time % DAY) / HOUR).toBe(7);
    expect(p.energy).toBe(1);
  });
  it('is remembered by the people you meet, and friendship takes days', () => {
    const { w, me } = settled();
    at(w, 12);
    const c = w.citizens().find((x) => x.citizen!.activity.type !== 'sleep')!;
    go(w, { act: 'talk', id: c.id, topic: 'hello' });
    expect(c.citizen!.memories.some((m) => m.type === 'met' && m.with.includes(me.id))).toBe(true);
    const bond = c.citizen!.relations[me.id]!;
    for (let i = 0; i < 20; i++) go(w, { act: 'talk', id: c.id, topic: 'day' });
    expect(c.citizen!.relations[me.id]).toBe(bond);
    w.runUntil(w.time + DAY);
    go(w, { act: 'talk', id: c.id, topic: 'hello' });
    expect(c.citizen!.relations[me.id]).toBeGreaterThan(bond);
    expect(reload(w).entities.get(c.id)!.citizen!.memories).toEqual(c.citizen!.memories);
  });
  it('eats, cooks and refuses to eat a book', () => {
    const { w, p } = settled();
    p.food = 0.1;
    go(w, { act: 'enter', id: p.homeId });
    expect(go(w, { act: 'cook' }).ok).toBe(false);
    at(w, 10); go(w, { act: 'leave' }); go(w, { act: 'enter', id: find(w, 'grocery').id });
    for (const ware of ['bread', 'cheese', 'book']) go(w, { act: 'buy', ware });
    const book = bagOf(w).find((i) => i.item!.type === 'book')!;
    expect(go(w, { act: 'eat', item: book.id }).ok).toBe(false);
    go(w, { act: 'leave' }); go(w, { act: 'enter', id: p.homeId });
    const f = p.food;
    expect(go(w, { act: 'cook' }).ok).toBe(true);
    expect(p.food).toBeGreaterThan(f + 0.5);
    expect(w.execute({ do: 'remove', id: p.homeId }).ok).toBe(false);
  });
  it('lets you reach every piece of furniture, walk through no wall, and cross the pier', () => {
    const { w, me, p } = settled(), home = w.entities.get(p.homeId)!;
    for (const type of ['house', 'cafe', 'grocery']) {
      const b = type === 'house' ? home : find(w, type), [sx, sz] = lotPoint(b, 0, b.building!.d / 2 - 1.6), seen = new Map([['0,0', [sx, sz]]]), todo = [[0, 0]];
      while (todo.length) {
        const [i, j] = todo.pop()!;
        for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = `${i! + a!},${j! + c!}`, x = sx + (i! + a!) * 0.2, z = sz + (j! + c!) * 0.2;
          if (!seen.has(k) && !blocked(w, x, z, b)) { seen.set(k, [x, z]); todo.push([i! + a!, j! + c!]); }
        }
      }
      for (const f of fixturesOf(b.building!)) { const [x, z] = lotPoint(b, f.x, f.z); expect([...seen.values()].some((s) => Math.hypot(s[0]! - x, s[1]! - z) < 1.8), `${type} ${f.id}`).toBe(true); }
    }
    // Straight at your own front wall from outside.
    const [ax, az] = lotPoint(home, 3, home.building!.d / 2 + 2), [ix, iz] = lotPoint(home, 3, 0), [x, z] = stride(w, ax, az, ix - ax, iz - az, null);
    expect(Math.hypot(x - ix, z - iz)).toBeGreaterThan(2);
    expect(me.id).toBeTruthy();
    expect(blocked(w, PIER.x, PIER.z1 - 3, null)).toBe(false);
    expect(blocked(w, PIER.x + 12, PIER.z1 - 3, null)).toBe(true);
  });
  it('turns the light on when you come home after dark, and people stop to talk', () => {
    const { w, p } = settled();
    at(w, 21);
    go(w, { act: 'enter', id: p.homeId });
    expect(w.entities.get(p.homeId)!.building!.lightsOn).toBe(true);
    at(w, 12);
    const c = w.citizens().find((x) => x.citizen!.path.length > 4) ?? w.citizens().find((x) => !x.citizen!.insideId)!;
    go(w, { act: 'talk', id: c.id, topic: 'hello' });
    const x = c.x;
    w.runUntil(w.time + 300);
    if (!c.citizen!.insideId) expect(c.x).toBe(x);
    go(w, { act: 'bye', id: c.id });
    expect(c.citizen!.heldUntil).toBeUndefined();
  });
});
