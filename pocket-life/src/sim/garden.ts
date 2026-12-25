import { groundMoved } from './citizens';
import { DAY } from './clock';
import { BAG, WARES, bagOf, money, pay } from './player';
import { tally } from './quests';
import type { Entity, EntityId } from './types';
import type { Result, World } from './world';

/** What grows, how many watered days it needs, what seed costs and what the grocer pays. */
export const CROPS: Record<string, { seed: number; days: number; sells: number }> = {
  radishes: { seed: 100, days: 0.6, sells: 400 }, tomatoes: { seed: 250, days: 1.2, sells: 850 }, strawberries: { seed: 400, days: 1.8, sells: 1300 },
  sunflowers: { seed: 500, days: 2.2, sells: 1600 }, pumpkin: { seed: 700, days: 3, sells: 2400 },
};
export const BEDS = 12, NEAR_HOME = 45;
/** Dry soil still grows, but slowly. */
const DRY = 0.4;
const around = (e: Entity) => ({ x0: Math.floor(e.x) - 2, z0: Math.floor(e.z) - 2, x1: Math.ceil(e.x) + 2, z1: Math.ceil(e.z) + 2 });
const no = (why: string): Result => ({ ok: false, why }), low = (crop: string) => WARES[crop]!.name.toLowerCase();

export const bedsOf = (w: World) => w.entities.ofKind('bed');
export const ripe = (e: Entity) => !!e.bed!.crop && e.bed!.grown >= 1;
export const thirsty = (w: World, e: Entity) => !!e.bed!.crop && !ripe(e) && e.bed!.wet <= w.time;

export function digRefusal(w: World, x: number, z: number): string | null {
  const home = w.entities.get(w.player?.player!.homeId)?.building, near = w.entities.near(x, z, 2.2);
  if (!home || Math.hypot(home.doorX - x, home.doorZ - z) > NEAR_HOME) return `Dig within ${NEAR_HOME} metres of your front door`;
  if (bedsOf(w).length >= BEDS) return `${BEDS} beds is as many as you can look after`;
  if (near.some((e) => e.bed)) return 'Too close to another bed';
  if ([0, 1, 2, 3, 4, 5, 6, 7].some((i) => w.nav.fixed[w.nav.cell(x + Math.sin(i * 0.785) * 1.15, z + Math.cos(i * 0.785) * 1.15)]) || w.nav.fixed[w.nav.cell(x, z)] || w.terrain.heightAt(x, z) < 0.7 || w.terrain.slopeAt(x, z) > 0.45) return 'Find some open, level grass';
  if (near.some((e) => (e.tree || e.rock) && Math.hypot(e.x - x, e.z - z) < 1.4)) return 'There is something growing here already';
  if (near.some((e) => e.prop)) return 'Something is in the way';
  return null;
}
export type GardenAction = { act: 'dig'; x: number; z: number; ry: number } | { act: 'sow'; id: EntityId; crop: string } | { act: 'water' | 'harvest' | 'fill'; id: EntityId };
export function gardenAct(w: World, a: GardenAction): Result {
  const me = w.player!;
  if (me.player!.insideId) return no('Go outside first');
  if (a.act === 'dig') {
    if (![a.x, a.z, a.ry].every(Number.isFinite) || Math.hypot(a.x - me.x, a.z - me.z) > 5) return no('Too far away');
    const why = digRefusal(w, a.x, a.z);
    if (why) return no(why);
    const e = w.spawn('bed', a.x, a.z, a.ry, { ownerId: me.id, bed: { crop: null, grown: 0, wet: 0 } });
    w.markBed(e);
    const area = around(e);
    w.nav.rebuild(w.terrain, area);
    w.listener.terrain?.(area);
    for (const c of w.entities.near(a.x, a.z, 3)) if (c.citizen) groundMoved(w, c);
    w.touch('tree');
    tally(w, 'dig');
    return { ok: true, id: e.id, say: 'A fresh bed. Now plant something' };
  }
  const e = w.entities.get(a.id), b = e?.bed;
  if (!e || !b || Math.hypot(e.x - me.x, e.z - me.z) > 5) return no('Too far away');
  switch (a.act) {
    case 'sow': {
      const c = CROPS[a.crop];
      if (!c) return no('No such seed');
      if (b.crop) return no('Something is growing here');
      if (!pay(w, me.id, 'outside', c.seed, `Seed: ${low(a.crop)}`)) return no(`You need ${money(c.seed)}`);
      b.crop = a.crop; b.grown = 0;
      return { ok: true, say: `Planted ${low(a.crop)}. Water keeps them growing` };
    }
    case 'water':
      if (!b.crop) return no('Plant something first');
      b.wet = w.time + DAY;
      tally(w, 'water');
      return { ok: true };
    case 'harvest': {
      if (!ripe(e)) return no('Not ripe yet');
      if (bagOf(w).length >= BAG) return no('Your bag is full');
      const crop = b.crop!;
      w.spawn('item', me.x, me.z, 0, { ownerId: me.id, item: { type: crop, at: { in: me.id, spot: 'bag' } } });
      b.crop = null; b.grown = 0;
      w.announce({ kind: 'crop', title: `${WARES[crop]!.name} picked`, text: `The grocer pays ${money(CROPS[crop]!.sells)}` });
      if (crop === 'pumpkin') tally(w, 'pumpkin');
      tally(w, 'harvest');
      return { ok: true };
    }
    case 'fill':
      if (b.crop) return no('Something is growing here');
      w.entities.remove(e.id);
      w.refreshGround();
      w.listener.terrain?.(around(e));
      w.touch('tree');
      return { ok: true, say: 'Back to grass' };
  }
}
/** Once a simulated minute. */
export function tickGarden(w: World): void {
  const rain = w.weather.type === 'rain' || w.weather.type === 'storm';
  for (const e of bedsOf(w)) {
    const b = e.bed!, c = b.crop && CROPS[b.crop];
    if (!c) continue;
    if (rain) b.wet = Math.max(b.wet, w.time + DAY / 6);
    if (b.grown >= 1) continue;
    b.grown = Math.min(1, b.grown + (60 / (c.days * DAY)) * (b.wet > w.time ? 1 : DRY));
    if (b.grown >= 1) w.announce({ kind: 'crop', title: `Your ${low(b.crop!)} ${/s$/.test(b.crop!) ? 'are' : 'is'} ripe`, text: 'Ready to pick in your garden' });
  }
}
