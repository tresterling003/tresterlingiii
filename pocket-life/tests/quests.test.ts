import { describe, expect, it } from 'vitest';
import { DAY, HOUR } from '../src/sim/clock';
import { WARES, bagOf, type PlayerAction } from '../src/sim/player';
import { CHAPTERS, FISH, SHELLS, dashCourse, favourReady, favourTo, finishDash, grant, tally, type Favour, type Notice } from '../src/sim/quests';
import { checkWorld } from '../src/sim/save';
import { stride } from '../src/sim/walk';
import { World } from '../src/sim/world';
import { body, make, reload } from './helpers';

const go = (w: World, action: PlayerAction) => w.execute({ do: 'live', action });
const settled = (seed?: string) => { const w = make(seed); expect(go(w, { act: 'arrive', name: 'Sam Reed', look: w.citizens()[0]!.citizen!.look }).ok).toBe(true); return w; };
const watch = (w: World) => { const seen: Notice[] = []; w.listener.notice = (n) => seen.push(n); return seen; };
const ask = (w: World, f: Partial<Favour> & Pick<Favour, 'kind'>): Favour => { const x: Favour = { id: `favour-t${w.quests.favours.length}`, from: w.citizens()[0]!.id, taken: false, since: w.time, until: w.time + DAY, cents: 900, ...f }; w.quests.favours.push(x); return x; };
const accounts = (w: World) => w.ledger.reduce((s, l) => s + (l.to === w.player!.id ? l.cents : 0) - (l.from === w.player!.id ? l.cents : 0), 0);

describe('goals', () => {
  it('pays for a goal once, keeps prizes until you move in, and unlocks the reward at the end of a chapter', () => {
    const w = make(), seen = watch(w);
    expect(w.execute({ do: 'build', type: 'statue', x: 0, z: 0, ry: 0 })).toMatchObject({ ok: false, why: expect.stringContaining('Make it yours') });
    w.beginStroke('x', 0, -100); w.execute({ do: 'sculpt', mode: 'land', x: 0, z: -100, radius: 12, amount: 1 }); w.endStroke();
    expect(w.quests.done).toContain('land');
    expect(w.quests.owed).toBe(500);
    w.beginStroke('x', 0, -100); w.execute({ do: 'sculpt', mode: 'land', x: 0, z: -100, radius: 12, amount: 1 }); w.endStroke();
    expect(w.quests.owed).toBe(500);
    tally(w, 'tree', 15); tally(w, 'build'); tally(w, 'person', 2);
    expect(w.quests.done).toContain('ch1');
    expect(seen.map((n) => n.kind)).toContain('chapter');
    expect(w.quests.stars).toBe(6);
    const owed = w.quests.owed;
    go(w, { act: 'arrive', name: 'Sam Reed', look: w.citizens()[0]!.citizen!.look });
    expect(w.quests.owed).toBe(0);
    expect(w.player!.player!.money).toBeGreaterThanOrEqual(4000 + owed);
    expect(accounts(w)).toBe(w.player!.player!.money);
  });
  it('every chapter can be finished, and each unlocks something', () => {
    const w = settled();
    for (const c of CHAPTERS) for (const g of c.goals) expect(g.have(w), g.id).toBeGreaterThanOrEqual(0);
    expect(new Set(CHAPTERS.map((c) => c.unlocks)).size).toBe(5);
    expect(w.execute({ do: 'fireworks' }).ok).toBe(false);
    w.quests.done.push('ch3', 'ch5');
    expect(w.execute({ do: 'fireworks' }).ok).toBe(true);
    expect(w.execute({ do: 'rainbow' }).ok).toBe(true);
    expect(reload(w).quests.rainbow).toBe(true);
  });
  it('sets three new tasks each day and pays a star for all of them', () => {
    const w = settled(), day = w.quests.daily.day;
    expect(w.quests.daily.tasks).toHaveLength(3);
    const stars = w.quests.stars;
    for (const t of w.quests.daily.tasks) if (!['favour'].includes(t.key)) tally(w, t.key, t.need); else tally(w, 'favour');
    expect(w.quests.daily.bonus).toBe(true);
    expect(w.quests.stars).toBeGreaterThan(stars);
    w.runUntil(w.time + DAY);
    expect(w.quests.daily.day).toBe(day + 1);
    expect(w.quests.daily.tasks.every((t) => !t.done)).toBe(true);
  });
});
describe('favours', () => {
  it('fetching, carrying and finding all end with thanks, pay and a memory', () => {
    const w = settled(), me = w.player!, [a, b] = w.citizens() as [typeof me, typeof me];
    for (const f of [ask(w, { kind: 'fetch', ware: 'bread' }), ask(w, { kind: 'parcel', to: b.id }), ask(w, { kind: 'lost', thing: 'door keys' })]) {
      const had = me.player!.money, bond = a.citizen!.relations[me.id] ?? 0;
      expect(w.execute({ do: 'quest', action: { act: 'accept', id: f.id } }).ok).toBe(true);
      if (f.kind !== 'parcel') { expect(favourReady(w, f)).toBe(false); expect(w.execute({ do: 'quest', action: { act: 'finish', id: f.id } }).ok).toBe(false); }
      if (f.kind === 'fetch') w.spawn('item', 0, 0, 0, { ownerId: me.id, item: { type: 'bread', at: { in: me.id, spot: 'bag' } } });
      if (f.kind === 'lost') { const keys = w.entities.get(f.itemId)!; go(w, { act: 'walk', x: keys.x, z: keys.z, ry: 0 }); expect(go(w, { act: 'pickup', id: keys.id }).ok).toBe(true); }
      expect(favourReady(w, f)).toBe(true);
      expect(favourTo(f)).toBe(f.kind === 'parcel' ? b.id : a.id);
      expect(w.execute({ do: 'quest', action: { act: 'finish', id: f.id } }).ok).toBe(true);
      expect(me.player!.money).toBeGreaterThanOrEqual(had + 900);
      expect(a.citizen!.relations[me.id]!).toBeGreaterThan(bond);
      expect(a.citizen!.memories.filter((m) => m.type === 'favour').length).toBe(w.quests.counts.favour);
      expect(bagOf(w).some((i) => i.item!.type === 'parcel')).toBe(false);
    }
    expect(w.quests.counts.favour).toBe(3);
    expect(checkWorld(w)).toEqual([]);
  });
  it('answers wishes from above, by the right door', () => {
    const w = make(), f = ask(w, { kind: 'animal', species: 'sheep', need: 1 }), home = w.entities.get(w.citizens()[0]!.citizen!.homeId)!.building!;
    expect(w.execute({ do: 'quest', action: { act: 'accept', id: f.id } }).ok).toBe(true);
    const add = (x: number, z: number) => { for (let i = 0; i < 40; i++) if (w.execute({ do: 'animal', species: 'sheep', x: x + (i % 7) - 3, z: z + Math.floor(i / 7) - 3 }).ok) return true; return false; };
    expect(add(home.doorX, home.doorZ)).toBe(true);
    expect(w.quests.counts.favour).toBe(1);
  });
  it('keeps arriving, never piles up, and survives months, removals and a reload', () => {
    const w = settled(), kinds = new Set<string>();
    for (let d = 0; d < 12; d++) { w.runUntil(w.time + 6 * HOUR); for (const f of w.quests.favours) kinds.add(f.kind); expect(w.quests.favours.length).toBeLessThanOrEqual(3); }
    expect(kinds.size).toBeGreaterThan(2);
    expect(w.quests.favours.length).toBeGreaterThan(0);
    const f = w.quests.favours[0]!;
    w.execute({ do: 'quest', action: { act: 'accept', id: f.id } });
    const v = reload(w);
    expect(body(v)).toBe(body(w));
    expect(v.execute({ do: 'remove', id: f.from }).ok).toBe(true);
    expect(v.quests.favours.some((x) => x.id === f.id)).toBe(false);
    expect(checkWorld(v)).toEqual([]);
  }, 30000);
});
describe('things to do', () => {
  it('hides twelve shells you can walk to, on many islands', () => {
    for (const seed of ['a', 'b', 'heron rock', 'zz', '7']) {
      const w = World.create('x', seed), open = w.nav.reachableFrom(20, 20), shells = w.entities.ofKind('find');
      expect(shells, seed).toHaveLength(SHELLS);
      for (const s of shells) expect(open[w.nav.cell(s.x, s.z)], `${seed} ${s.id}`).toBe(1);
      expect(dashCourse(w), seed).not.toBeNull();
    }
  });
  it('moves a shell that you flood', () => {
    const w = settled(), s = w.entities.ofKind('find')[0]!, { x, z } = s;
    for (let i = 0; i < 30; i++) w.execute({ do: 'sculpt', mode: 'lower', x, z, radius: 8, amount: 2 });
    w.runUntil(w.time + 2 * HOUR);
    if (w.terrain.heightAt(x, z) < 0) expect(Math.hypot(s.x - x, s.z - z)).toBeGreaterThan(1);
    expect(w.nav.walkable(s.x, s.z)).toBe(true);
  });
  it('fishes only by water, sells the catch, and keeps the best', () => {
    const w = settled();
    expect(go(w, { act: 'cast' }).ok).toBe(false);
    go(w, { act: 'walk', x: 20, z: 73, ry: 0 });
    for (let i = 0; i < 4; i++) { expect(go(w, { act: 'cast' }).ok).toBe(true); expect(go(w, { act: 'land', caught: i > 0 }).ok).toBe(true); }
    expect(go(w, { act: 'land', caught: true }).ok).toBe(false);
    const fish = bagOf(w).filter((i) => i.item!.type in FISH), worth = fish.reduce((s, i) => s + FISH[i.item!.type]!.cents, 0);
    expect(fish).toHaveLength(3);
    expect(go(w, { act: 'sell' }).ok).toBe(false);
    w.runUntil(Math.floor(w.time / DAY) * DAY + 11 * HOUR);
    expect(go(w, { act: 'enter', id: w.entities.ofKind('building').find((b) => b.building!.type === 'grocery')!.id }).ok).toBe(true);
    const had = w.player!.player!.money;
    expect(go(w, { act: 'sell' }).ok).toBe(true);
    expect(w.player!.player!.money).toBe(had + worth);
    for (const k of Object.keys(FISH)) expect(WARES[k]!.cents).toBe(FISH[k]!.cents);
  });
  it('lays a course you can run straight from ring to ring', () => {
    const slow: string[] = [];
    for (const seed of ['a', 'b', 'heron rock', 'zz', '7', 'q9', 'test', 'marlow']) {
      const w = World.create('x', seed), c = dashCourse(w)!;
      let { x, z } = c.start, t = 0;
      for (const [rx, rz] of c.rings) for (let k = 0; k < 400 && Math.hypot(rx - x, rz - z) > 2.2; k++) { const d = Math.hypot(rx - x, rz - z); [x, z] = stride(w, x, z, ((rx - x) / d) * 0.11, ((rz - z) / d) * 0.11, null); t += 0.025; if (k === 399) slow.push(`${seed}: stuck at ${x.toFixed(1)},${z.toFixed(1)} for ${rx.toFixed(1)},${rz.toFixed(1)}`); }
      if (t > c.length / 3.95) slow.push(`${seed}: ${t.toFixed(1)} s, gold is ${(c.length / 3.95).toFixed(1)}`);
    }
    expect(slow).toEqual([]);
  });
  it('times the dash, refuses impossible runs, and gives each medal once', () => {
    const w = settled(), c = dashCourse(w)!, pace = c.length / 4.2;
    expect(finishDash(w, 3).ok).toBe(false);
    const had = w.quests.stars;
    expect(finishDash(w, c.length / 2).ok).toBe(true);
    expect(finishDash(w, pace).ok).toBe(true);
    const stars = w.quests.stars;
    expect(stars).toBeGreaterThan(had);
    finishDash(w, pace);
    expect(w.quests.stars).toBe(stars);
    expect(w.quests.medals).toEqual(['bronze', 'gold']);
  });
  it('delivers furniture to your home, takes it along when you move, and lets you lay the wallpaper', () => {
    const w = settled(), p = w.player!.player!;
    expect(go(w, { act: 'order', what: 'piano' }).ok).toBe(false);
    grant(w, 0, 50000, 'test');
    expect(go(w, { act: 'order', what: 'piano' }).ok).toBe(true);
    expect(go(w, { act: 'order', what: 'piano' }).ok).toBe(false);
    expect(go(w, { act: 'order', what: 'Dusk' }).ok).toBe(true);
    expect(go(w, { act: 'order', what: 'bike' }).ok).toBe(true);
    const next = w.entities.ofKind('building').find((b) => b.building!.type === 'house' && b.id !== p.homeId)!;
    for (const c of w.citizens()) if (c.citizen!.homeId === next.id) w.execute({ do: 'remove', id: c.id });
    expect(go(w, { act: 'moveHome', id: next.id }).ok).toBe(true);
    expect(next.building!.extras).toContain('piano');
    expect(checkWorld(reload(w))).toEqual([]);
  });
});
