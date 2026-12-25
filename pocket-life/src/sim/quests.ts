import { remember } from './citizens';
import { DAY, HOUR, calendar } from './clock';
import { WARES, bagOf, money, pay, warm } from './player';
import { CROPS, bedsOf, ripe, thirsty } from './garden';
import { postSpot } from './round';
import { DEEDS } from './trade';
import { Rng, clamp } from './rng';
import { PARK, PIER } from './town';
import type { AnimalSpecies, BuildingType, Entity, EntityId } from './types';
import type { Result, World } from './world';

export const SHELLS = 12;
/** Something a resident asks for. */
export interface Favour {
  id: string; from: EntityId; kind: 'fetch' | 'parcel' | 'lost' | 'trees' | 'animal';
  taken: boolean; since: number; until: number; cents: number;
  ware?: string; to?: EntityId; thing?: string; species?: AnimalSpecies; itemId?: EntityId; found?: boolean; need?: number;
}
export interface Daily { day: number; tasks: { key: string; need: number; base: number; done: boolean }[]; bonus: boolean }
/** Everything earned and asked for. Saved with the world. */
export interface Quests {
  stars: number; /** Prize money waiting for you to move in. */ owed: number;
  counts: Record<string, number>; done: string[]; favours: Favour[]; nextFavour: number; nextId: number;
  daily: Daily; fish: Record<string, number>; line: { fish: string; cm: number } | null;
  dash: number | null; medals: string[]; rainbow: boolean; seeded: boolean;
}
export const freshQuests = (): Quests => ({ stars: 0, owed: 0, counts: {}, done: [], favours: [], nextFavour: 0, nextId: 1, daily: { day: -1, tasks: [], bonus: false }, fish: {}, line: null, dash: null, medals: [], rainbow: false, seeded: false });

export interface Notice { kind: 'goal' | 'chapter' | 'favour' | 'daily' | 'shell' | 'rank' | 'medal' | 'fish' | 'crop' | 'takings' | 'deed' | 'party' | 'round'; title: string; text: string }

// ---- goals ----

export interface Goal { id: string; text: string; how: string; need: number; cents: number; have: (w: World) => number; /** Tool on the miniature that does it, or none when you do it in person. */ tool?: string; pick?: BuildingType; aim?: 'cafe' | 'grocery' | 'home' | 'pier' | 'dash' | 'people' | 'shell' | 'favour' | 'garden' | 'post' | 'party' | 'deal' }
export interface Chapter { id: string; name: string; prize: string; unlocks: string; goals: Goal[] }
const n = (key: string) => (w: World) => w.quests.counts[key] ?? 0;
const friends = (w: World) => (w.player ? w.citizens().filter((c) => (c.citizen!.relations[w.player!.id] ?? 0) >= 0.5).length : 0);
const met = (w: World) => (w.player ? w.citizens().filter((c) => w.player!.id in c.citizen!.relations).length : 0);
const has = (type: BuildingType) => (w: World) => w.entities.ofKind('building').filter((b) => b.building!.type === type).length;

export const CHAPTERS: Chapter[] = [
  { id: 'ch1', name: 'Make it yours', prize: 'Golden statue', unlocks: 'statue', goals: [
    { id: 'land', text: 'Raise new land from the sea', how: 'Land, then New land. Hold over the water.', need: 1, cents: 500, have: n('land'), tool: 'land' },
    { id: 'trees', text: 'Plant 15 trees', how: 'Nature, then Plant. Drag over open ground.', need: 15, cents: 500, have: n('tree'), tool: 'plant' },
    { id: 'house', text: 'Put up a building', how: 'Build, choose one, slide it into place and let go.', need: 1, cents: 1000, have: n('build'), tool: 'build' },
    { id: 'people', text: 'Welcome 2 newcomers', how: 'Life, then People. Tap the ground.', need: 2, cents: 1000, have: n('person'), tool: 'person' }] },
  { id: 'ch2', name: 'Move in', prize: 'Hot-air balloon you can ride', unlocks: 'balloon', goals: [
    { id: 'arrive', text: 'Step inside and move in', how: 'Press the green button and make your character.', need: 1, cents: 500, have: (w) => (w.player ? 1 : 0) },
    { id: 'meet', text: 'Meet 4 neighbours', how: 'Walk up to people and say hello.', need: 4, cents: 1000, have: met, aim: 'people' },
    { id: 'favour1', text: 'Do someone a favour', how: 'Look for people with a yellow mark over their head.', need: 1, cents: 1000, have: n('favour'), aim: 'favour' },
    { id: 'shift', text: 'Work a shift at the café', how: 'Go in between 7 am and 6 pm and use the till.', need: 1, cents: 1000, have: (w) => w.player?.player!.shifts ?? 0, aim: 'cafe' }] },
  { id: 'roots', name: 'Put down roots', prize: 'Carousel you can ride', unlocks: 'carousel', goals: [
    { id: 'dig', text: 'Dig 2 garden beds', how: 'Stand on open grass near your home, open your bag and choose Dig a garden bed.', need: 2, cents: 1000, have: n('dig'), aim: 'home' },
    { id: 'harvest', text: 'Harvest 3 crops', how: 'Plant seed, water it each day, and pick it when it is ripe. Radishes take one night.', need: 3, cents: 1500, have: n('harvest'), aim: 'garden' },
    { id: 'round', text: 'Finish a courier round', how: 'Start at the red post box by the pier.', need: 1, cents: 1000, have: n('round'), aim: 'post' },
    { id: 'dance', text: 'Dance at a party', how: 'Every Wednesday and Saturday from 6 pm on the green. Or throw one yourself: Weather, then Party.', need: 1, cents: 1500, have: n('dance'), aim: 'party' }] },
  { id: 'ch3', name: 'Island life', prize: 'Fireworks', unlocks: 'fireworks', goals: [
    { id: 'fish3', text: 'Catch 3 fish', how: 'Face the water from the pier or the shore and cast.', need: 3, cents: 1000, have: n('fish'), aim: 'pier' },
    { id: 'shell4', text: 'Find 4 golden shells', how: 'Twelve are hidden on the island. The counter tells you how near one is.', need: 4, cents: 1500, have: n('shell'), aim: 'shell' },
    { id: 'cook', text: 'Cook a meal at home', how: 'Bring two ingredients to your stove.', need: 1, cents: 800, have: n('cook'), aim: 'home' },
    { id: 'friend', text: 'Make a friend', how: 'Do favours, give gifts, and chat on different days.', need: 1, cents: 1500, have: friends, aim: 'people' },
    { id: 'dash', text: 'Finish the Lighthouse Dash', how: 'Start at the flag by the green. Run through every ring.', need: 1, cents: 1000, have: n('dash'), aim: 'dash' }] },
  { id: 'ch4', name: 'A growing town', prize: 'Ferris wheel you can ride', unlocks: 'ferris', goals: [
    { id: 'pop', text: 'Grow to 20 residents', how: 'Welcome people. Build houses or flats when homes run out.', need: 20, cents: 2000, have: (w) => w.citizens().length, tool: 'person' },
    { id: 'school', text: 'Build a school', how: 'Build, then School.', need: 1, cents: 1500, have: has('hall'), tool: 'build', pick: 'hall' },
    { id: 'roads', text: 'Lay 2 roads', how: 'Build, then Road. Drag along the ground.', need: 2, cents: 1500, have: n('road'), tool: 'road' },
    { id: 'favour5', text: 'Do 5 favours', how: 'Someone always needs a hand.', need: 5, cents: 2000, have: n('favour'), aim: 'favour' },
    { id: 'homey', text: 'Buy something for your home', how: 'Open your bag and order by post.', need: 1, cents: 1500, have: n('order'), aim: 'home' }] },
  { id: 'biz', name: 'Open for business', prize: 'Castle', unlocks: 'castle', goals: [
    { id: 'deed', text: 'Buy a place of your own to run', how: 'At a door, choose the second option. Or pick a building on the miniature.', need: 1, cents: 4000, have: n('deed'), aim: 'deal' },
    { id: 'takings', text: 'Take $60 from your businesses', how: 'Money arrives at 6 each morning. More residents and animals mean more of it.', need: 60, cents: 4000, have: (w) => Math.floor(n('takings')(w) / 100) },
    { id: 'improve', text: 'Improve one of your places', how: 'Go back to its door. Each step earns half as much again.', need: 1, cents: 4000, have: n('improve') },
    { id: 'fast', text: 'Finish a courier round on time', how: 'Run, or better, ride a bicycle.', need: 1, cents: 2000, have: n('roundFast'), aim: 'post' },
    { id: 'pumpkin', text: 'Grow a pumpkin', how: 'Three days with water. Much longer without.', need: 1, cents: 2000, have: n('pumpkin'), aim: 'garden' },
    { id: 'dance90', text: 'Hit 9 beats in 10 at a party', how: 'Tap as each ring closes on the gold one.', need: 1, cents: 2500, have: n('dance90'), aim: 'party' }] },
  { id: 'ch5', name: 'Island legend', prize: 'Rainbow, whenever you like', unlocks: 'rainbow', goals: [
    { id: 'shells', text: 'Find all 12 golden shells', how: 'Try the woods, the hills and the far beaches.', need: SHELLS, cents: 5000, have: n('shell'), aim: 'shell' },
    { id: 'kinds', text: 'Catch all 6 kinds of fish', how: 'One only bites at night.', need: 6, cents: 5000, have: (w) => Object.keys(w.quests.fish).length, aim: 'pier' },
    { id: 'gold', text: 'Win gold in the Lighthouse Dash', how: 'Hold run all the way and cut the corners.', need: 1, cents: 5000, have: (w) => (w.quests.medals.includes('gold') ? 1 : 0), aim: 'dash' },
    { id: 'friends', text: 'Have 4 friends', how: 'Favours make friends fastest.', need: 4, cents: 5000, have: friends, aim: 'people' },
    { id: 'favour15', text: 'Do 15 favours', how: 'Someone always needs a hand.', need: 15, cents: 5000, have: n('favour'), aim: 'favour' }] },
];
export const RANKS: [number, string][] = [[0, 'Newcomer'], [3, 'Neighbour'], [8, 'Islander'], [15, 'Local hero'], [25, 'Pillar of the island'], [40, 'Island legend']];
export const rank = (stars: number) => [...RANKS].reverse().find((r) => stars >= r[0])!;
export const nextRank = (stars: number) => RANKS.find((r) => stars < r[0]);
export const unlocked = (w: World, thing: string) => { const c = CHAPTERS.find((x) => x.unlocks === thing); return !c || w.quests.done.includes(c.id); };
export const lockedWhy = (thing: string) => `Finish the goals in “${CHAPTERS.find((c) => c.unlocks === thing)!.name}” to unlock this`;
export const chapterNow = (w: World) => CHAPTERS.find((c) => !w.quests.done.includes(c.id));

const TASKS: Record<string, { text: (n: number) => string; need: number; god?: boolean; aim?: Goal['aim']; tool?: string }> = {
  tree: { text: (k) => `Plant ${k} trees`, need: 8, god: true, tool: 'plant' }, animal: { text: (k) => `Add ${k} animals`, need: 3, god: true, tool: 'animal' }, stone: { text: (k) => `Place ${k} stones`, need: 5, god: true, tool: 'stone' },
  talk: { text: (k) => `Chat with ${k} people`, need: 4, aim: 'people' }, pet: { text: (k) => `Stroke ${k} animals`, need: 3 }, fish: { text: (k) => `Catch ${k} fish`, need: 2, aim: 'pier' }, served: { text: (k) => `Serve ${k} right orders at the café`, need: 5, aim: 'cafe' },
  round: { text: () => 'Finish a courier round', need: 1, aim: 'post' }, walk: { text: (k) => `Walk ${k} metres`, need: 500 }, cook: { text: () => 'Cook a meal at home', need: 1, aim: 'home' }, favour: { text: () => 'Do a favour', need: 1, aim: 'favour' }, shop: { text: (k) => `Buy ${k} things at the grocer`, need: 2, aim: 'grocery' },
};
export const taskInfo = (key: string) => TASKS[key]!;

/** Pay out prizes. Before you live here they are kept for you. */
export function grant(w: World, stars: number, cents: number, what: string): void {
  const q = w.quests, was = rank(q.stars);
  q.stars += stars;
  if (cents && !(w.player && pay(w, 'outside', w.player.id, cents, what))) q.owed += cents;
  const now = rank(q.stars);
  if (now !== was) { w.record('rank', `You are now known as: ${now[1]}.`, w.player ? [w.player.id] : []); w.announce({ kind: 'rank', title: now[1], text: `New rank at ${now[0]} stars` }); }
}
/** Count something the player did, and see whether it finished anything. */
export function tally(w: World, key: string, by = 1): void {
  w.quests.counts[key] = (w.quests.counts[key] ?? 0) + by;
  if (key !== 'walk' || Math.floor(w.quests.counts.walk! / 10) !== Math.floor((w.quests.counts.walk! - by) / 10)) judge(w);
}
export function judge(w: World): void {
  const q = w.quests;
  for (const c of CHAPTERS) {
    for (const g of c.goals) if (!q.done.includes(g.id) && g.have(w) >= g.need) {
      q.done.push(g.id);
      w.record('goal', `Goal reached: ${g.text}.`, w.player ? [w.player.id] : []);
      w.announce({ kind: 'goal', title: g.text, text: `1 star and ${money(g.cents)}` });
      grant(w, 1, g.cents, `Goal: ${g.text}`);
    }
    if (!q.done.includes(c.id) && c.goals.every((g) => q.done.includes(g.id))) {
      q.done.push(c.id);
      w.record('goal', `Chapter finished: ${c.name}. Unlocked: ${c.prize}.`, w.player ? [w.player.id] : []);
      w.announce({ kind: 'chapter', title: `${c.name} complete`, text: `Unlocked: ${c.prize}. Plus 2 stars` });
      grant(w, 2, 0, '');
    }
  }
  for (const t of q.daily.tasks) if (!t.done && (q.counts[t.key] ?? 0) - t.base >= t.need) {
    t.done = true;
    w.announce({ kind: 'daily', title: taskInfo(t.key).text(t.need), text: `Done for today: ${money(400)}` });
    grant(w, 0, 400, 'Daily task');
  }
  if (!q.daily.bonus && q.daily.tasks.length && q.daily.tasks.every((t) => t.done)) {
    q.daily.bonus = true;
    w.announce({ kind: 'daily', title: 'All of today’s tasks done', text: `1 star and ${money(1000)}` });
    grant(w, 1, 1000, 'Daily bonus');
  }
  for (const f of [...q.favours]) if (f.taken && (f.kind === 'trees' || f.kind === 'animal') && favourHave(w, f) >= f.need!) finish(w, f);
}

// ---- favours ----

const LOST = ['door keys', 'reading glasses', 'silver locket', 'lucky pebble', 'sketchbook', 'left glove'];
const first = (e: Entity | undefined) => e?.name?.split(' ')[0] ?? 'someone';
export const inPerson = (f: Favour) => f.kind === 'fetch' || f.kind === 'parcel' || f.kind === 'lost';
const door = (w: World, person: EntityId) => { const h = w.entities.get(w.entities.get(person)?.citizen?.homeId)!; return { x: h.building!.doorX, z: h.building!.doorZ }; };
/** How they put it. */
export function favourAsk(w: World, f: Favour): string {
  const it = f.ware ? WARES[f.ware]!.name.toLowerCase() : '';
  switch (f.kind) {
    case 'fetch': return `I am right out of ${it}, and I can't get to the shop. Would you bring me some? ${money(f.cents)} for your trouble.`;
    case 'parcel': return `This parcel is for ${w.entities.get(f.to)?.name}. Could you take it to them? There is ${money(f.cents)} in it for you.`;
    case 'lost': return `I have lost my ${f.thing} somewhere outdoors. If you find it, I'll give you ${money(f.cents)}.`;
    case 'trees': return `My home looks so bare. I wish ${f.need} trees would grow around it.`;
    case 'animal': return `It is too quiet at home. I wish there were a ${f.species} living near my door.`;
  }
}
export function favourText(w: World, f: Favour): string {
  const who = first(w.entities.get(f.from));
  switch (f.kind) {
    case 'fetch': return holding(w, f) ? `Take the ${WARES[f.ware!]!.name.toLowerCase()} to ${who}` : `Buy ${WARES[f.ware!]!.name.toLowerCase()} for ${who}`;
    case 'parcel': return `Take ${who}’s parcel to ${first(w.entities.get(f.to))}`;
    case 'lost': return f.found ? `Take the ${f.thing} back to ${who}` : `Find ${who}’s ${f.thing}`;
    case 'trees': return `Plant ${f.need} trees by ${who}’s home`;
    case 'animal': return `Put a ${f.species} by ${who}’s home`;
  }
}
const holding = (w: World, f: Favour) => bagOf(w).find((i) => (f.kind === 'parcel' ? i.id === f.itemId : i.item!.type === f.ware));
export function favourHave(w: World, f: Favour): number {
  if (f.kind === 'lost') return f.found ? 1 : 0;
  if (f.kind === 'fetch' || f.kind === 'parcel') return holding(w, f) ? 1 : 0;
  const d = door(w, f.from);
  return w.entities.near(d.x, d.z, 20).filter((e) => e.createdAt >= f.since && (f.kind === 'trees' ? e.tree : e.animal?.species === f.species)).length;
}
/** The person to go to when a favour is ready to hand over. */
export const favourTo = (f: Favour): EntityId => (f.kind === 'parcel' ? f.to! : f.from);
export const favourReady = (w: World, f: Favour) => f.taken && inPerson(f) && favourHave(w, f) >= 1;

function askSomething(w: World): void {
  const q = w.quests, r = w.rng, busy = new Set(q.favours.map((f) => f.from)), people = w.citizens().filter((c) => !busy.has(c.id) && c.citizen!.activity.type !== 'sleep' && w.entities.get(c.citizen!.homeId)?.building);
  if (!people.length || w.citizens().length < 2) return;
  const from = r.pick(people), kinds: Favour['kind'][] = ['fetch', 'parcel', 'lost', 'trees', 'animal'], used = q.favours.map((f) => f.kind), kind = r.pick(kinds.filter((k) => !used.includes(k)));
  const f: Favour = { id: `favour-${q.nextId++}`, from: from.id, kind, taken: false, since: w.time, until: w.time + 1.5 * DAY, cents: 800 + r.int(7) * 100 };
  if (kind === 'fetch') { f.ware = r.pick(['apple', 'bread', 'cheese', 'milk', 'carrots', 'cake', 'flowers']); f.cents = WARES[f.ware]!.cents + 600 + r.int(5) * 100; }
  if (kind === 'parcel') f.to = r.pick(w.citizens().filter((c) => c.id !== from.id)).id;
  if (kind === 'lost') f.thing = r.pick(LOST);
  if (kind === 'trees') f.need = 4 + r.int(4);
  if (kind === 'animal') { f.species = r.pick(['dog', 'sheep', 'rabbit', 'chicken', 'horse'] as const); f.need = 1; }
  q.favours.push(f);
}
export function dropFavour(w: World, f: Favour): void {
  w.quests.favours = w.quests.favours.filter((x) => x !== f);
  if (f.itemId) w.entities.remove(f.itemId);
}
export function forgetFavours(w: World, person: EntityId): void { for (const f of [...w.quests.favours]) if (f.from === person || f.to === person) dropFavour(w, f); }

function finish(w: World, f: Favour): void {
  const c = w.entities.get(f.from)!, me = w.player, what = favourText(w, f);
  w.quests.favours = w.quests.favours.filter((x) => x !== f);
  if (f.kind === 'fetch') { const i = holding(w, f)!; w.entities.remove(i.id); c.citizen!.needs.food = clamp(c.citizen!.needs.food + WARES[f.ware!]!.food, 0, 1); }
  if (f.kind === 'parcel') w.entities.remove(f.itemId!);
  const did = { fetch: `brought me ${WARES[f.ware ?? '']?.name.toLowerCase()} when I had none`, parcel: 'delivered a parcel for me', lost: `found my ${f.thing}`, trees: '', animal: '' }[f.kind];
  remember(c, { t: w.time, type: 'favour', text: did && me ? `${me.name} ${did}` : f.kind === 'trees' ? 'Wished for trees, and they grew' : `Wished for a ${f.species}, and one came`, importance: 0.9, with: me ? [me.id] : [], feeling: 0.9, source: 'experienced' });
  if (me) { warm(w, c, 0.22); if (f.kind === 'parcel') warm(w, w.entities.get(f.to)!, 0.1); }
  w.record('favour', `Favour done for ${c.name}: ${what}.`, [c.id, ...(me ? [me.id] : [])]);
  w.announce({ kind: 'favour', title: `${first(c)} is delighted`, text: `1 star and ${money(f.cents)}` });
  grant(w, 1, f.cents, `Favour for ${c.name}`);
  tally(w, 'favour');
}
export type QuestAction = { act: 'accept' | 'drop' | 'finish'; id: string };
export function questAct(w: World, a: QuestAction): Result {
  const f = w.quests.favours.find((x) => x.id === a.id);
  if (!f) return { ok: false, why: 'That favour is over' };
  if (a.act === 'drop') { dropFavour(w, f); return { ok: true }; }
  if (a.act === 'accept') {
    if (f.taken) return { ok: false, why: 'You already said yes' };
    if (inPerson(f) && !w.player) return { ok: false, why: 'Step inside first. This needs doing in person' };
    if (f.kind === 'parcel') {
      if (bagOf(w).length >= 12) return { ok: false, why: 'Your bag is full' };
      f.itemId = w.spawn('item', w.player!.x, w.player!.z, 0, { ownerId: w.player!.id, item: { type: 'parcel', at: { in: w.player!.id, spot: 'bag' } } }).id;
    }
    if (f.kind === 'lost') { const s = hidingSpot(w, w.rng, 45); f.itemId = w.spawn('find', s.x, s.z, 0, { find: { type: 'lost', name: f.thing! } }).id; }
    f.taken = true; f.since = w.time; f.until = w.time + 4 * DAY;
    return { ok: true, say: `New favour: ${favourText(w, f)}` };
  }
  if (!favourReady(w, f)) return { ok: false, why: 'Not finished yet' };
  finish(w, f);
  return { ok: true, say: f.kind === 'fetch' ? 'You are a lifesaver. Thank you!' : f.kind === 'parcel' ? 'For me? Thank you for bringing it all this way!' : 'You found it! I thought it was gone for good.' };
}

// ---- treasure ----

/** Dry, reachable, off the roads and away from doors. */
function hidingSpot(w: World, r: Rng, reach = 88): { x: number; z: number } {
  const from = w.nav.nearest(20, 20, 60) ?? { x: 0, z: 0 }, open = w.nav.reachableFrom(from.x, from.z);
  for (let k = 0; k < 3000; k++) {
    const a = r.range(0, 6.283), d = reach * Math.sqrt(r.next()), x = Math.cos(a) * d, z = Math.sin(a) * d, c = w.nav.cell(x, z);
    if (c < 0 || !open[c] || w.nav.fixed[c] || w.terrain.heightAt(x, z) < 0.3 || w.entities.near(x, z, 1.2).some((e) => e.tree || e.rock)) continue;
    if (w.entities.near(x, z, 22).some((e) => e.find?.type === 'shell')) continue;
    return { x, z };
  }
  return from;
}
/** Hide the shells and let the first requests in. Runs once for every island, old or new. */
export function seedQuests(w: World): void {
  const q = w.quests;
  if (q.seeded) return;
  q.seeded = true;
  const r = new Rng(w.seed ^ 0x5e11);
  for (let i = 0; i < SHELLS; i++) { const s = hidingSpot(w, r); w.spawn('find', s.x, s.z, 0, { find: { type: 'shell', name: 'golden shell' } }); }
  q.nextFavour = w.time;
}
export function pickUp(w: World, id: EntityId): Result {
  const e = w.entities.get(id), me = w.player!;
  if (!e?.find || Math.hypot(e.x - me.x, e.z - me.z) > 3) return { ok: false, why: 'Too far away' };
  w.entities.remove(id);
  if (e.find.type === 'lost') {
    const f = w.quests.favours.find((x) => x.itemId === id);
    if (f) { f.found = true; delete f.itemId; }
    return { ok: true, say: `You found the ${e.find.name}. Take it back to ${first(w.entities.get(f?.from))}` };
  }
  const k = (w.quests.counts.shell ?? 0) + 1;
  w.announce({ kind: 'shell', title: `Golden shell ${k} of ${SHELLS}`, text: money(500) });
  grant(w, 0, 500, 'Golden shell');
  tally(w, 'shell');
  return { ok: true };
}

// ---- fishing ----

export const FISH: Record<string, { name: string; cents: number; odds: number; cm: [number, number]; hard: number; night?: boolean }> = {
  sardine: { name: 'Sardine', cents: 200, odds: 34, cm: [12, 22], hard: 0 }, mackerel: { name: 'Mackerel', cents: 350, odds: 27, cm: [24, 45], hard: 0.2 },
  bream: { name: 'Sea bream', cents: 550, odds: 18, cm: [25, 60], hard: 0.4 }, flounder: { name: 'Flounder', cents: 800, odds: 12, cm: [28, 65], hard: 0.55 },
  moonfish: { name: 'Moonfish', cents: 1400, odds: 22, cm: [40, 90], hard: 0.75, night: true }, goldfin: { name: 'Goldfin', cents: 2500, odds: 5, cm: [50, 120], hard: 1 },
};
export function cast(w: World): Result {
  const me = w.player!, q = w.quests;
  let wet = false;
  for (let a = 0; a < 6.28; a += 0.5) wet ||= w.terrain.heightAt(me.x + Math.sin(a) * 4.5, me.z + Math.cos(a) * 4.5) < -0.3;
  if (me.player!.insideId || !wet) return { ok: false, why: 'You need to be by the water' };
  const h = calendar(w.time).hourF, night = h > 19 || h < 5.5, list = Object.entries(FISH).filter(([, f]) => !f.night || night);
  let r = w.rng.next() * list.reduce((s, [, f]) => s + f.odds, 0);
  const [id, f] = list.find(([, x]) => (r -= x.odds) < 0) ?? list[0]!;
  q.line = { fish: id, cm: Math.round(w.rng.range(...f.cm)) };
  return { ok: true };
}
export function land(w: World, caught: boolean): Result {
  const q = w.quests, l = q.line, me = w.player!;
  q.line = null;
  if (!l) return { ok: false, why: 'Your line is not in the water' };
  if (!caught) return { ok: true, say: 'It got away' };
  const f = FISH[l.fish]!, best = q.fish[l.fish], fresh = best === undefined;
  if (fresh || l.cm > best) q.fish[l.fish] = l.cm;
  const kept = bagOf(w).length < 12;
  if (kept) w.spawn('item', me.x, me.z, 0, { ownerId: me.id, item: { type: l.fish, at: { in: me.id, spot: 'bag' } } });
  w.announce({ kind: 'fish', title: `${f.name}, ${l.cm} cm`, text: `${fresh ? 'New kind! ' : l.cm > best! ? 'Your biggest yet! ' : ''}${kept ? `The grocer pays ${money(f.cents)}` : 'Your bag is full, so you let it go'}` });
  tally(w, 'fish');
  return { ok: true };
}
export const catchValue = (w: World) => bagOf(w).reduce((s, i) => s + (FISH[i.item!.type]?.cents ?? CROPS[i.item!.type]?.sells ?? 0), 0);

// ---- the dash ----

export const dashStart = (w: World) => w.nav.nearest(PARK.x + 9, PARK.z + 8, 20);
/** Rings from the green, along the pier and up to the lighthouse, along ground people can really walk. */
export function dashCourse(w: World): { start: { x: number; z: number }; rings: [number, number][]; length: number } | null {
  const start = dashStart(w), towers = w.entities.ofKind('building'), end = towers.find((b) => b.building!.type === 'lighthouse') ?? towers.sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z))[0];
  if (!start || !end) return null;
  // Out along the pier first, on and off by its landward end, then up to the light.
  const px0 = PIER.x, pz0 = PIER.z1 - 4, foot = PIER.z0 - 1.5, out = w.nav.fixed[w.nav.cell(px0, pz0)] === 4 && w.nav.walkable(px0, foot) ? w.nav.path(start.x, start.z, px0, foot) : null, last = out ? w.nav.path(px0, foot, end.building!.doorX, end.building!.doorZ) : null;
  const path = out && last ? [...out, px0, foot, px0, pz0, px0, foot, ...last] : w.nav.path(start.x, start.z, end.building!.doorX, end.building!.doorZ);
  if (!path) return null;
  const rings: [number, number][] = [];
  let { x, z } = start, length = 0, since = 0;
  for (let i = 0; i < path.length; i += 2) {
    const px = path[i]!, pz = path[i + 1]!, d = Math.hypot(px - x, pz - z);
    for (let t = 1; t <= Math.ceil(d); t++) if ((since += d / Math.ceil(d)) >= 13) { rings.push([x + ((px - x) * t) / Math.ceil(d), z + ((pz - z) * t) / Math.ceil(d)]); since = 0; }
    length += d; x = px; z = pz;
    // A ring on every bend, so running straight from ring to ring never meets a wall.
    if (since > 2.5) { rings.push([x, z]); since = 0; }
  }
  if (since > 0.5 || !rings.length) rings.push([x, z]);
  return { start, rings, length };
}
export const medalTimes = (length: number) => ({ gold: length / 3.95, silver: length / 3.2 });
export function finishDash(w: World, seconds: number): Result {
  const c = dashCourse(w), q = w.quests;
  if (!c || !(seconds > c.length / 6)) return { ok: false, why: 'That run does not count' };
  const t = medalTimes(c.length), medal = seconds <= t.gold ? 'gold' : seconds <= t.silver ? 'silver' : 'bronze', prize = { gold: 2000, silver: 1000, bronze: 500 }[medal], fresh = !q.medals.includes(medal), best = q.dash === null || seconds < q.dash;
  if (best) q.dash = Math.round(seconds * 10) / 10;
  if (fresh) q.medals.push(medal);
  w.announce({ kind: 'medal', title: `${medal[0]!.toUpperCase()}${medal.slice(1)}! ${seconds.toFixed(1)} seconds`, text: fresh ? `Prize: ${money(prize)}` : best ? 'Your best time yet' : `Your best is ${q.dash!.toFixed(1)} seconds` });
  if (fresh) grant(w, medal === 'gold' ? 2 : 1, prize, `Lighthouse Dash, ${medal}`);
  tally(w, 'dash');
  return { ok: true };
}

// ---- time ----

/** Once a simulated minute. */
export function tickQuests(w: World): void {
  const q = w.quests, day = Math.floor(w.time / DAY);
  if (!q.seeded) return;
  if (q.daily.day !== day) {
    const keys = Object.keys(TASKS), god = keys.filter((k) => TASKS[k]!.god), own = keys.filter((k) => !TASKS[k]!.god), a = w.rng.pick(own), b = w.rng.pick(own.filter((k) => k !== a));
    q.daily = { day, bonus: false, tasks: [w.rng.pick(god), a, b].map((key) => ({ key, need: TASKS[key]!.need, base: q.counts[key] ?? 0, done: false })) };
  }
  for (const f of [...q.favours]) if (w.time > f.until || !w.entities.get(f.from) || (f.to && !w.entities.get(f.to))) dropFavour(w, f);
  if (q.favours.length < 3 && w.time >= q.nextFavour) { askSomething(w); q.nextFavour = w.time + (q.favours.length < 2 ? 0.2 : w.rng.range(1.5, 3.5)) * HOUR; }
  if (w.time % HOUR === 0) for (const e of w.entities.ofKind('find')) {
    const c = w.nav.cell(e.x, e.z);
    // Flooded or built over: it turns up somewhere else.
    if (w.nav.fixed[c] !== 3 && w.nav.walkable(e.x, e.z)) continue;
    const s = hidingSpot(w, w.rng);
    e.x = s.x; e.z = s.z; e.y = w.terrain.heightAt(s.x, s.z);
    w.entities.index(e);
  }
  judge(w);
}
/** Where to walk for something, or null when it is up to you to look. */
export function whereTo(w: World, aim: Goal['aim']): { x: number; z: number; id?: EntityId } | null {
  const me = w.player, of = (t: BuildingType) => { const b = w.entities.ofKind('building').find((x) => x.building!.type === t); return b ? { x: b.building!.doorX, z: b.building!.doorZ, id: b.id } : null; };
  if (!me) return null;
  const nearest = (list: Entity[]) => { const e = list.filter((c) => c.citizen!.activity.type !== 'sleep').sort((a, b) => +!!a.citizen!.insideId - +!!b.citizen!.insideId || Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; return e ? { x: e.x, z: e.z, id: e.id } : null; };
  switch (aim) {
    case 'cafe': case 'grocery': return of(aim);
    case 'home': { const b = w.entities.get(me.player!.homeId)!.building!; return { x: b.doorX, z: b.doorZ, id: me.player!.homeId }; }
    case 'pier': { const p = w.entities.ofKind('prop').find((x) => x.prop!.type === 'pier'); return p ? { x: PIER.x, z: PIER.z1 - 3 } : null; }
    case 'dash': return dashStart(w);
    case 'party': return w.fete.on ? { x: PARK.x + 3.5, z: PARK.z + 3.5 } : null;
    case 'post': return postSpot(w);
    case 'garden': { const b = bedsOf(w), e = b.find(ripe) ?? b.find((x) => thirsty(w, x)) ?? b.find((x) => !x.bed!.crop) ?? b[0]; return e ? { x: e.x, z: e.z, id: e.id } : null; }
    case 'deal': { const b = w.entities.ofKind('building').filter((x) => DEEDS[x.building!.type] && !x.building!.yours).sort((p, q) => DEEDS[p.building!.type]!.cents - DEEDS[q.building!.type]!.cents)[0]; return b ? { x: b.building!.doorX, z: b.building!.doorZ, id: b.id } : null; }
    case 'people': return nearest(w.citizens().filter((c) => (c.citizen!.relations[me.id] ?? 0) < 0.5 && me.player!.talked[c.id] !== Math.floor(w.time / DAY)));
    case 'favour': return nearest(w.quests.favours.filter((f) => !f.taken).map((f) => w.entities.get(f.from)!).filter(Boolean));
    default: return null;
  }
}
export function favourWhere(w: World, f: Favour): { x: number; z: number; id?: EntityId } | null {
  if (f.kind === 'trees' || f.kind === 'animal') return door(w, f.from);
  if (f.kind === 'fetch' && !favourReady(w, f)) return whereTo(w, 'grocery');
  if (f.kind === 'lost' && !f.found) return null;
  const e = w.entities.get(favourTo(f));
  return e ? { x: e.x, z: e.z, id: e.id } : null;
}
/** Metres to the nearest hidden thing of a kind. */
export function howNear(w: World, type: 'shell' | 'lost'): number | null {
  const me = w.player;
  let best = Infinity;
  if (me) for (const e of w.entities.ofKind('find')) if (e.find!.type === type) best = Math.min(best, Math.hypot(e.x - me.x, e.z - me.z));
  return best < Infinity ? best : null;
}
