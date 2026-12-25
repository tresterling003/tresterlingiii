import { DAY, HOUR, WEEKDAYS, calendar } from './clock';
import { money, warm } from './player';
import { grant, tally } from './quests';
import { PARK } from './town';
import type { Entity } from './types';
import type { Result, World } from './world';

/** A party on the green. Two evenings a week, or whenever you throw one. */
export interface Fete { on: { from: number; until: number; name: string; season: string; bang: boolean; cake: boolean; danced: boolean } | null; lastDay: number }
export const freshFete = (): Fete => ({ on: null, lastDay: -1 });
export const FETES: Record<string, string> = { Spring: 'Blossom Fair', Summer: 'Lantern Night', Autumn: 'Harvest Supper', Winter: 'Winter Lights' };
const EVENINGS = [2, 5], START = 18, LONG = 4 * HOUR;
export const GREEN = 15;

/** Rings of standing room round the fountain, as flat x, z, facing triples. */
export function feteSpots(w: World): number[] {
  const out: number[] = [];
  for (const [r, n] of [[3.5, 9], [6.9, 15], [8.6, 18]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r, x = PARK.x + Math.sin(a) * r, z = PARK.z + Math.cos(a) * r;
    if (w.nav.walkable(x, z) && !w.entities.near(x, z, 1.1).some((e) => e.prop || e.tree)) out.push(x, z, a + Math.PI);
  }
  return out;
}
/** Where the band and cake table go: the open side of the green. */
export const TABLE = { x: PARK.x - 7.4, z: PARK.z - 4.6 };

function begin(w: World): void {
  const c = calendar(w.time), name = FETES[c.season]!;
  w.fete = { on: { from: w.time, until: w.time + LONG, name, season: c.season, bang: false, cake: false, danced: false }, lastDay: c.day };
  // Anyone with a free evening makes their way over during the first half hour.
  for (const e of w.citizens()) { const z = e.citizen!; if (z.activity.type !== 'sleep' && z.activity.type !== 'work' && !z.path.length) z.activity.until = Math.min(z.activity.until, w.time + w.rng.range(0, 0.5) * HOUR); }
  w.record('fete', `The ${name} began on the green.`);
  w.announce({ kind: 'party', title: `The ${name} has begun`, text: 'Music, cake and dancing on the green' });
}
export function throwParty(w: World): Result {
  if (w.fete.on) return { ok: false, why: `The ${w.fete.on.name} is already under way` };
  if (w.fete.lastDay === Math.floor(w.time / DAY)) return { ok: false, why: 'Everyone is partied out. Try again tomorrow' };
  const h = calendar(w.time).hourF;
  if (h < 10 || h >= 21) return { ok: false, why: 'Too many people are asleep. Try between 10 am and 9 pm' };
  if (feteSpots(w).length < 12) return { ok: false, why: 'There is no room left on the green for a party' };
  begin(w);
  return { ok: true };
}
/** Once a simulated minute. */
export function tickFete(w: World): void {
  const f = w.fete.on, c = calendar(w.time);
  if (f) {
    if (!f.bang && w.time >= f.until - 0.4 * HOUR) { f.bang = true; if (c.hourF > 18.5 || c.hourF < 5) w.listener.fireworks?.(); }
    if (w.time >= f.until) { w.fete.on = null; w.record('fete', `The ${f.name} came to an end.`); }
  } else if (EVENINGS.includes(c.weekday) && c.hourF >= START && c.hourF < START + 1 && w.fete.lastDay !== c.day && feteSpots(w).length >= 12) begin(w);
}
/** When the next one is, in words. */
export function nextFete(w: World): string {
  if (w.fete.on) return `${w.fete.on.name}, on now`;
  const c = calendar(w.time);
  for (let k = 0; k < 8; k++) {
    const day = (c.weekday + k) % 7;
    if (!EVENINGS.includes(day) || (k === 0 && (c.hourF >= START || w.fete.lastDay === c.day))) continue;
    return `${FETES[calendar(w.time + k * DAY).season]}, ${k === 0 ? 'today' : k === 1 ? 'tomorrow' : WEEKDAYS[day]} at 6 pm`;
  }
  return '';
}
const there = (w: World) => { const me = w.player!; return !!w.fete.on && !me.player!.insideId && Math.hypot(me.x - PARK.x, me.z - PARK.z) < GREEN; };
/** `score` is the share of beats you hit. */
export function danced(w: World, score: number): Result {
  const me = w.player!, f = w.fete.on;
  if (!there(w) || !(score >= 0 && score <= 1)) return { ok: false, why: 'The party is over' };
  const crowd = w.entities.near(me.x, me.z, 14).filter((e): e is Entity => !!e.citizen && !e.citizen.insideId), first = !f!.danced, prize = first ? Math.round(score * 10) * 100 : 0;
  if (first) for (const c of crowd) warm(w, c, 0.02 + 0.06 * score);
  f!.danced = true;
  w.announce({ kind: 'party', title: score >= 0.9 ? 'What a dancer!' : score >= 0.6 ? 'Lovely footwork' : 'You gave it a go', text: `${Math.round(score * 100)} in 100 on the beat${prize ? `. Prize: ${money(prize)}` : ''}` });
  if (prize) grant(w, 0, prize, 'Dancing prize');
  tally(w, 'dance');
  if (score >= 0.9) tally(w, 'dance90');
  return { ok: true };
}
export function eatCake(w: World): Result {
  if (!there(w)) return { ok: false, why: 'The party is over' };
  const f = w.fete.on!, p = w.player!.player!;
  if (f.cake) return { ok: false, why: 'One slice each. Leave some for the others' };
  f.cake = true;
  p.food = Math.min(1, p.food + 0.5);
  return { ok: true, say: 'A large slice of cake. Delicious' };
}
