import { DAY, HOUR } from './clock';
import { money, pay } from './player';
import { tally } from './quests';
import type { BuildingType, Entity, EntityId } from './types';
import type { Result, World } from './world';

/** Places you can own, and where their money comes from. */
export const DEEDS: Partial<Record<BuildingType, { cents: number; about: string }>> = {
  cafe: { cents: 25000, about: 'Half of what residents spend there, and more from visitors' }, grocery: { cents: 30000, about: 'Half of what residents spend there' },
  flats: { cents: 30000, about: '$3 a day from everyone who lives there' }, barn: { cents: 18000, about: '$10 a day, and $1 for each farm animal within 45 metres' },
  windmill: { cents: 15000, about: '$12 a day, and $6 more for each barn' }, boathouse: { cents: 16000, about: '$14 a day from repairs' },
  balloon: { cents: 24000, about: '$1 a day for each resident' }, ferris: { cents: 36000, about: '$1.50 a day for each resident' }, carousel: { cents: 28000, about: '$1.20 a day for each resident' },
};
export const TOP = 3;
const FARM = ['sheep', 'cow', 'horse', 'chicken'];
export const upgradeCost = (b: Entity) => Math.round((DEEDS[b.building!.type]!.cents * 0.5 * (b.building!.yours?.level ?? 1)) / 100) * 100;
export const owned = (w: World) => w.entities.ofKind('building').filter((b) => b.building!.yours);

/** What a day brings in at level one, given what was sold today. */
function takings(w: World, e: Entity): number {
  const b = e.building!, people = w.citizens().length;
  switch (b.type) {
    case 'cafe': return 600 + Math.round((b.sold ?? 0) / 2);
    case 'grocery': return Math.round((b.sold ?? 0) / 2);
    case 'flats': return 300 * w.citizens().filter((c) => c.citizen!.homeId === e.id).length;
    case 'barn': return 1000 + 100 * Math.min(25, w.entities.near(e.x, e.z, 45).filter((a) => a.animal && FARM.includes(a.animal.species)).length);
    case 'windmill': return 1200 + 600 * w.entities.ofKind('building').filter((x) => x.building!.type === 'barn').length;
    case 'boathouse': return 1400;
    case 'balloon': return 100 * people;
    case 'ferris': return 150 * people;
    case 'carousel': return 120 * people;
    default: return 0;
  }
}
/** Each step up adds half as much again. */
export const dayIncome = (w: World, e: Entity) => Math.round(takings(w, e) * (1 + 0.5 * ((e.building!.yours?.level ?? 1) - 1)));

/** A resident pays for something. They only spend what they have. */
export function spend(w: World, c: Entity, shop: Entity | undefined, cents: number, what: string): void {
  if (!shop?.building || !pay(w, c.id, shop.id, cents, what)) return;
  shop.building.sold = (shop.building.sold ?? 0) + cents;
}
/** Yesterday's money, counted at six in the morning. */
export function closeBooks(w: World): void {
  let sum = 0, n = 0;
  for (const e of w.entities.ofKind('building')) {
    const b = e.building!;
    if (b.yours && w.player) {
      // A place bought during the day has only earned since then.
      const due = Math.round(dayIncome(w, e) * Math.min(1, (w.time - b.yours.since) / DAY));
      b.yours.last = due;
      if (due > 0) { pay(w, 'outside', w.player.id, due, `Takings: ${e.name}`); sum += due; n++; }
    }
    delete b.sold;
  }
  if (!sum) return;
  w.announce({ kind: 'takings', title: `${money(sum)} in takings`, text: n === 1 ? 'From the place you own' : `From the ${n} places you own` });
  tally(w, 'takings', sum);
}
/** Payday, on starting work. */
export function wage(w: World, c: Entity): void {
  const z = c.citizen!, day = Math.floor(w.time / DAY);
  if (z.paid === day) return;
  z.paid = day;
  // Nobody hoards: past a few weeks' wages the rest goes to savings on the mainland.
  if ((z.money ?? 0) < 30000) pay(w, 'outside', c.id, 4200, 'Wages');
}
export function tradeRefusal(w: World, e: Entity | undefined): string | null {
  const b = e?.building, deed = b && DEEDS[b.type];
  if (!w.player) return 'Move in first';
  if (!b || !deed) return 'This is not for sale';
  if (b.yours && b.yours.level >= TOP) return 'This is as fine as it gets';
  const cost = b.yours ? upgradeCost(e!) : deed.cents;
  return w.player.player!.money < cost ? `You need ${money(cost)}` : null;
}
/** Buy a place, or improve one that is already yours. */
export function trade(w: World, id: EntityId): Result {
  const e = w.entities.get(id), why = tradeRefusal(w, e);
  if (why) return { ok: false, why };
  const b = e!.building!, me = w.player!, was = w.entities.get(e!.ownerId);
  if (b.yours) {
    pay(w, me.id, 'outside', upgradeCost(e!), `Improved ${e!.name}`);
    b.yours.level++;
    w.record('trade', `${me.name} improved ${e!.name}.`, [me.id, e!.id]);
    tally(w, 'improve');
    return { ok: true, say: `${e!.name} now earns about ${money(dayIncome(w, e!))} a day` };
  }
  pay(w, me.id, was?.citizen ? was.id : 'outside', DEEDS[b.type]!.cents, `Bought ${e!.name}`);
  b.yours = { level: 1, last: 0, since: w.time };
  e!.ownerId = me.id;
  w.record('trade', `${me.name} bought ${e!.name}.`, [me.id, e!.id]);
  w.announce({ kind: 'deed', title: `${e!.name} is yours`, text: 'Takings arrive every morning at 6' });
  tally(w, 'deed');
  return { ok: true };
}
export const booksDue = (t: number) => t % DAY === 6 * HOUR;
