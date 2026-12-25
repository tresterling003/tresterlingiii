import { remember } from './citizens';
import { DAY, calendar, formatTime } from './clock';
import { ENTERABLE, fixturesOf } from './fixtures';
import { FISH, cast, catchValue, finishDash, land, pickUp, tally } from './quests';
import { clamp, hashString } from './rng';
import { lotPoint } from './town';
import { danced, eatCake, nextFete } from './fete';
import { CROPS, gardenAct, type GardenAction } from './garden';
import { finishRound } from './round';
import { trade } from './trade';
import type { Entity, EntityId, Look } from './types';
import type { Result, World } from './world';

export interface Ware { name: string; cents: number; food: number; color: string }
export const WARES: Record<string, Ware> = {
  apple: { name: 'Apple', cents: 80, food: 0.14, color: '#d94f3d' }, bread: { name: 'Bread', cents: 240, food: 0.3, color: '#c98f4e' },
  cheese: { name: 'Cheese', cents: 320, food: 0.25, color: '#e8c04a' }, milk: { name: 'Milk', cents: 160, food: 0.15, color: '#f3f1ea' },
  carrots: { name: 'Carrots', cents: 120, food: 0.14, color: '#e8853a' }, cake: { name: 'Cake', cents: 450, food: 0.35, color: '#e9a3b2' },
  flowers: { name: 'Flowers', cents: 600, food: 0, color: '#c7669a' }, mug: { name: 'Mug', cents: 700, food: 0, color: '#3f7f8c' }, book: { name: 'Book', cents: 900, food: 0, color: '#6a4f8a' }, parcel: { name: 'Parcel', cents: 0, food: 0, color: '#b98b5a' },
  sardine: { name: 'Sardine', cents: 200, food: 0.2, color: '#9fb4c0' }, mackerel: { name: 'Mackerel', cents: 350, food: 0.28, color: '#4f8a9a' }, bream: { name: 'Sea bream', cents: 550, food: 0.3, color: '#d98a80' }, flounder: { name: 'Flounder', cents: 800, food: 0.32, color: '#a88a5a' }, moonfish: { name: 'Moonfish', cents: 1400, food: 0.35, color: '#8f8ad0' }, goldfin: { name: 'Goldfin', cents: 2500, food: 0.4, color: '#eab42e' },
  radishes: { name: 'Radishes', cents: 400, food: 0.12, color: '#d9486a' }, tomatoes: { name: 'Tomatoes', cents: 850, food: 0.2, color: '#dc4a34' }, strawberries: { name: 'Strawberries', cents: 1300, food: 0.22, color: '#d8344a' }, sunflowers: { name: 'Sunflowers', cents: 1600, food: 0, color: '#f3bd34' }, pumpkin: { name: 'Pumpkin', cents: 2400, food: 0.4, color: '#e8812c' },
};
/** Sold by post, wherever you are. */
export const CATALOGUE: Record<string, { name: string; cents: number; about: string }> = {
  bike: { name: 'Bicycle', cents: 9000, about: 'Twice as fast as running. Outdoors only' }, fireplace: { name: 'Fireplace', cents: 6000, about: 'Light it on cold nights' }, gramophone: { name: 'Gramophone', cents: 5000, about: 'Plays an old island tune' },
  piano: { name: 'Piano', cents: 12000, about: 'Sit and play' }, aquarium: { name: 'Fish tank', cents: 8000, about: 'Bright fish for the front window' }, trophies: { name: 'Trophy cabinet', cents: 7000, about: 'Shows your shells, medals and fish' },
};
export const PAPERS: { name: string; color: string }[] = [{ name: 'Sea glass', color: '#a9cdbf' }, { name: 'Butter', color: '#f0d98a' }, { name: 'Coral', color: '#e9a78f' }, { name: 'Dusk', color: '#9a9cc4' }];
export const PAPER_COST = 1500;
const LEDGER = 2000;
export const BAG = 12, WAGE = 550, START = 4000;
export const HOURS: Record<string, [number, number]> = { cafe: [7, 18], grocery: [8, 20] };
export const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export type Topic = 'hello' | 'day' | 'news' | 'friends' | 'work';
/** Everything you can do while living in the world. The same rules serve screen, touch and headset. */
export type PlayerAction =
  | { act: 'arrive'; name: string; look: Look }
  | { act: 'walk'; x: number; z: number; ry: number }
  | { act: 'enter'; id: EntityId } | { act: 'leave' }
  | { act: 'toggle'; spot: string }
  | { act: 'take'; item: EntityId } | { act: 'put'; item: EntityId; spot: string }
  | { act: 'buy'; ware: string } | { act: 'eat'; item: EntityId } | { act: 'cook' } | { act: 'sleep' }
  | { act: 'talk'; id: EntityId; topic: Topic } | { act: 'give'; id: EntityId; item: EntityId }
  | { act: 'bye'; id: EntityId } | { act: 'style'; name: string; look: Look }
  | { act: 'pet'; id: EntityId } | { act: 'serve'; right: boolean; seconds: number } | { act: 'finishShift'; orders: number }
  | { act: 'moveHome'; id: EntityId } | { act: 'pickup'; id: EntityId } | { act: 'cast' } | { act: 'land'; caught: boolean } | { act: 'sell' }
  | GardenAction | { act: 'trade'; id: EntityId } | { act: 'danced'; score: number } | { act: 'cake' } | { act: 'round'; drops: number; onTime: boolean }
  | { act: 'order'; what: string } | { act: 'dash'; seconds: number };

const ok = (say?: string, id?: EntityId): Result => ({ ok: true, say, id }), no = (why: string): Result => ({ ok: false, why });
export const bagOf = (w: World) => w.itemsAt(w.player?.id ?? '', 'bag');

/** The only way money moves. Never lets a known account go below zero. */
export function pay(w: World, from: EntityId | 'outside', to: EntityId | 'outside', cents: number, what: string): boolean {
  if (!Number.isInteger(cents) || cents <= 0) return false;
  const a = w.entities.get(from), b = w.entities.get(to), purse = (e: Entity | undefined) => e?.player ? e.player.money : e?.citizen ? e.citizen.money ?? 0 : e?.building?.till ?? 0;
  if (a && purse(a) < cents) return false;
  const add = (e: Entity | undefined, v: number) => { if (e?.player) e.player.money += v; else if (e?.citizen) e.citizen.money = (e.citizen.money ?? 0) + v; else if (e?.building) e.building.till = (e.building.till ?? 0) + v; };
  add(a, -cents); add(b, cents);
  // Only your own dealings are written down one by one. What others spend shows in purses and tills.
  if (!a?.player && !b?.player) return true;
  w.ledger.push({ id: (w.ledger.at(-1)?.id ?? 0) + 1, t: w.time, from, to, cents, what });
  if (w.ledger.length > LEDGER) {
    // Fold the oldest half into one line that comes to the same amount.
    const me = (a?.player ? a : b)!.id, old = w.ledger.splice(0, LEDGER / 2), sum = old.reduce((s, l) => s + (l.to === me ? l.cents : 0) - (l.from === me ? l.cents : 0), 0), last = old.at(-1)!;
    if (sum) w.ledger.unshift({ id: last.id, t: last.t, from: sum > 0 ? 'outside' : me, to: sum > 0 ? me : 'outside', cents: Math.abs(sum), what: 'Earlier accounts' });
  }
  return true;
}
export function isOpen(w: World, b: Entity): boolean {
  const h = HOURS[b.building!.type], t = calendar(w.time).hourF;
  return !h || (t >= h[0] && t < h[1]);
}
/** Why a door will not open, or null when it will. */
export function doorRefusal(w: World, b: Entity): string | null {
  if (!ENTERABLE.includes(b.building!.type)) return 'This one has no inside yet';
  if (!isOpen(w, b)) { const h = HOURS[b.building!.type]!; return `Closed. Open ${h[0]} am to ${h[1] - 12} pm`; }
  if (b.building!.type === 'house' && w.player?.player!.homeId !== b.id) {
    const lives = w.citizens().filter((c) => c.citizen!.homeId === b.id);
    if (lives.length && !lives.some((c) => c.citizen!.insideId === b.id && c.citizen!.activity.type !== 'sleep')) return lives.some((c) => c.citizen!.insideId === b.id) ? 'Everyone is asleep' : 'Nobody is home';
  }
  return null;
}
function emptyHome(w: World): Entity | undefined {
  const houses = w.entities.ofKind('building').filter((b) => b.building!.type === 'house'), count = (b: Entity) => w.citizens().filter((c) => c.citizen!.homeId === b.id).length;
  return houses.sort((a, b) => count(a) - count(b))[0];
}
export function warm(w: World, c: Entity, gain: number): void {
  const p = w.player!, v = clamp(Math.max(c.citizen!.relations[p.id] ?? 0, 0) + gain, 0, 1), before = c.citizen!.relations[p.id] ?? 0;
  c.citizen!.relations[p.id] = v;
  if (before < 0.5 && v >= 0.5) {
    remember(c, { t: w.time, type: 'friendship', text: `Became friends with ${p.name}`, importance: 0.95, with: [p.id], feeling: 0.8, source: 'experienced' });
    w.record('friendship', `${p.name} and ${c.name} became friends.`, [p.id, c.id]);
  }
}
const note = (w: World, c: Entity, type: string, text: string, importance: number, feeling = 0.5) =>
  remember(c, { t: w.time, type, text, importance, with: [w.player!.id], feeling, source: 'experienced' });

/** Conversation built only from what the person has actually lived through. */
function reply(w: World, c: Entity, topic: Topic, first: boolean): string {
  const z = c.citizen!, me = w.player!, name = me.name!.split(' ')[0]!, bond = z.relations[me.id] ?? 0, h = calendar(w.time).hour, pick = (a: string[]) => a[hashString(c.id + topic + Math.floor(w.time / DAY)) % a.length]!;
  const ago = (t: number) => { const d = Math.floor(w.time / DAY) - Math.floor(t / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
  if (topic === 'hello') {
    const past = z.memories.filter((m) => m.with.includes(me.id) && m.type !== 'chat').at(-1), greet = h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening';
    if (first) return `${greet}. I don't think we've met. I'm ${c.name!.split(' ')[0]}, ${/^[aeiou]/i.test(z.occupation) ? 'an' : 'a'} ${z.occupation.toLowerCase()} here.`;
    if (past?.type === 'gift') return `${greet}, ${name}! I haven't forgotten: ${past.text.toLowerCase().replace(`${me.name!.toLowerCase()} gave me`, 'you gave me')} ${ago(past.t)}.`;
    return bond > 0.5 ? pick([`${name}! Good to see you.`, `There you are, ${name}. I was hoping I'd run into you.`]) : pick([`${greet}, ${name}.`, `Hello again, ${name}.`]);
  }
  if (topic === 'day') {
    const w0 = w.weather.type, sky = w0 === 'rain' || w0 === 'storm' ? ' Not much of a day to be out.' : w0 === 'snow' ? ' Look at that snow.' : '';
    if (z.needs.food < 0.3) return `Honestly, I'm starving.${sky}`;
    if (z.needs.company < 0.25) return `A bit lonely lately, if I'm truthful. I'm glad you stopped.${sky}`;
    return (z.activity.type === 'work' ? 'Busy, but good. Working until this shift is done.' : pick(['Can\'t complain. Taking it slowly.', 'Good, thanks. Nowhere I need to be.'])) + sky;
  }
  if (topic === 'news') {
    const m = z.memories.filter((x) => !x.with.includes(me.id)).sort((a, b) => b.importance - a.importance || b.t - a.t)[0];
    if (m?.type === 'wonder') return `You won't believe this. I ${m.text.charAt(0).toLowerCase() + m.text.slice(1)} ${ago(m.t)}. The ground itself!`;
    if (m) return `Let me think. I ${m.text.charAt(0).toLowerCase() + m.text.slice(1)}, ${ago(m.t)}.`;
    return 'Very quiet, which is how I like it.';
  }
  if (topic === 'friends') {
    const best = Object.entries(z.relations).filter(([id]) => id !== me.id).sort((a, b) => b[1] - a[1])[0], f = w.entities.get(best?.[0]);
    if (!f) return 'I keep to myself, mostly.';
    return f.citizen?.homeId === z.homeId ? `I live with ${f.name}. We look after each other.` : `I see a lot of ${f.name}. ${best![1] > 0.5 ? 'A real friend.' : 'Nice enough.'}`;
  }
  const job = w.entities.get(z.workId);
  return job && z.shift ? `I'm at ${job.name} from ${formatTime(z.shift[0] * 3600)} to ${formatTime(z.shift[1] * 3600)}.` : `I'm ${/^[aeiou]/i.test(z.occupation) ? 'an' : 'a'} ${z.occupation.toLowerCase()}, so my hours are my own.`;
}

/** Something a person calls out as you pass. Drawn from what is really going on. */
export function remark(w: World, c: Entity): string {
  const z = c.citizen!, me = w.player!, name = me.name!.split(' ')[0]!, bond = z.relations[me.id] ?? 0, h = calendar(w.time).hour, hi = h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening', lines: string[] = [];
  if (w.fete.on) lines.push('What a night!', 'Have you had some cake?', bond > 0.12 ? `Come and dance, ${name}!` : 'Come and dance!');
  else if (/today/.test(nextFete(w))) lines.push(`See you at the ${nextFete(w).split(',')[0]} tonight?`);
  if (w.quests.favours.some((f) => f.from === c.id && !f.taken)) return bond > 0.12 ? `${name}! Have you got a minute?` : 'Excuse me, could you help me?';
  if (z.memories.some((m) => m.type === 'favour' && m.with.includes(me.id) && w.time - m.t < 3 * DAY)) lines.push(`Thanks again, ${name}!`);
  const mine = w.entities.ofKind('building').find((b) => b.building!.yours);
  if (mine) lines.push(`I hear ${mine.name} is yours now.`);
  if (z.needs.food < 0.3) lines.push('I could eat a horse.');
  const sky = w.weather.type;
  lines.push(sky === 'rain' || sky === 'storm' ? 'Lovely weather for ducks.' : sky === 'snow' ? 'Look at all this snow!' : sky === 'fog' ? 'Can\'t see a thing today.' : 'Beautiful day.', bond >= 0.5 ? `${hi}, ${name}! Good to see you.` : bond > 0 ? `${hi}, ${name}.` : `${hi}!`);
  return lines[(hashString(c.id) + Math.floor(w.time / 900)) % lines.length]!;
}

export function act(w: World, a: PlayerAction): Result {
  if (a.act === 'arrive') {
    if (w.player) return no('You already live here');
    const name = a.name.trim().slice(0, 28) || 'Robin Vale', home = emptyHome(w);
    if (!home) return no('Build a house first, so you have somewhere to live');
    const b = home.building!, e = w.spawn('player', b.doorX, b.doorZ, home.ry, { name, player: { look: a.look, homeId: home.id, insideId: null, money: 0, food: 0.8, energy: 1, talked: {}, shifts: 0, served: 0, perfect: 0 } });
    w.forgetPlayer();
    if (!w.citizens().some((c) => c.citizen!.homeId === home.id)) home.ownerId = e.id;
    pay(w, 'outside', e.id, START, 'Savings brought from the mainland');
    for (const [type, spot] of [['mug', 'table'], ['book', 'dresser'], ['apple', 'fridge']] as const) w.spawn('item', home.x, home.z, 0, { ownerId: e.id, item: { type, at: { in: home.id, spot } } });
    if (w.quests.owed) { pay(w, 'outside', e.id, w.quests.owed, 'Prizes kept for you'); w.quests.owed = 0; }
    w.record('arrival', `${name} moved into ${home.name}.`, [e.id, home.id]);
    return ok(`Welcome home to ${home.name}`, e.id);
  }
  const e = w.player, p = e?.player;
  if (!e || !p) return no('You do not live here yet');
  const here = w.entities.get(p.insideId), item = 'item' in a ? w.entities.get(a.item) : undefined;
  const carried = !!item?.item && item.item.at.in === e.id;
  switch (a.act) {
    case 'walk':
      if (![a.x, a.z, a.ry].every(Number.isFinite)) return no('That is not a place');
      if (!here && Math.hypot(a.x - e.x, a.z - e.z) < 2) tally(w, 'walk', Math.hypot(a.x - e.x, a.z - e.z));
      e.x = a.x; e.z = a.z; e.ry = a.ry; e.y = here ? here.y : w.standingHeight(a.x, a.z);
      w.entities.index(e);
      return ok();
    case 'enter': {
      const b = w.entities.get(a.id);
      if (!b?.building) return no('There is no door here');
      const why = doorRefusal(w, b);
      if (why) return no(why);
      p.insideId = b.id;
      [e.x, e.z] = lotPoint(b, 0, b.building.d / 2 - 1.6);
      e.y = b.y;
      w.entities.index(e);
      w.updateLights();
      return ok();
    }
    case 'leave': {
      if (!here) return no('You are already outside');
      p.insideId = null;
      e.x = here.building!.doorX; e.z = here.building!.doorZ; e.y = w.standingHeight(e.x, e.z);
      w.entities.index(e);
      w.updateLights();
      return ok();
    }
    case 'toggle': {
      const f = here && fixturesOf(here.building!).find((x) => x.id === a.spot);
      if (!f) return no('Nothing there');
      const b = here!.building!;
      if (f.type === 'switch') { b.lights = b.lightsOn ? 'off' : 'on'; b.lightsOn = b.lights === 'on'; w.touch('building'); return ok(); }
      if (!f.closes && f.type !== 'fireplace' && f.type !== 'gramophone') return no('That does not open');
      const open = (b.open ??= []), k = open.indexOf(f.id);
      if (k >= 0) open.splice(k, 1); else open.push(f.id);
      return ok();
    }
    case 'take':
      if (!item?.item || carried) return no('Nothing to take');
      if (item.ownerId !== e.id) return no('That is not yours');
      if (item.item.at.in !== p.insideId) return no('Too far away');
      if (bagOf(w).length >= BAG) return no('Your bag is full');
      item.item.at = { in: e.id, spot: 'bag' };
      return ok(`Picked up the ${WARES[item.item.type]!.name.toLowerCase()}`);
    case 'put': {
      const f = here && fixturesOf(here.building!).find((x) => x.id === a.spot);
      if (!carried || !f?.holds) return no('Nothing to put away');
      if (here!.building!.type !== 'house') return no('Better keep it with you');
      if (f.closes && !here!.building!.open?.includes(f.id)) return no('Open it first');
      if (w.itemsAt(here!.id, f.id).length >= f.holds) return no(`The ${f.name.toLowerCase()} is full`);
      item!.item!.at = { in: here!.id, spot: f.id };
      item!.x = here!.x; item!.z = here!.z; w.entities.index(item!);
      return ok(`Put the ${WARES[item!.item!.type]!.name.toLowerCase()} ${f.closes ? 'in' : 'on'} the ${f.name.toLowerCase()}`);
    }
    case 'buy': {
      const ware = WARES[a.ware];
      if (!ware || here?.building?.type !== 'grocery' || !fixturesOf(here.building).some((f) => f.ware === a.ware)) return no('Not for sale here');
      if (bagOf(w).length >= BAG) return no('Your bag is full');
      if (!pay(w, e.id, here.id, ware.cents, ware.name)) return no(`You need ${money(ware.cents)}`);
      const bought = w.spawn('item', e.x, e.z, 0, { ownerId: e.id, item: { type: a.ware, at: { in: e.id, spot: 'bag' } } });
      tally(w, 'shop');
      return ok(`Bought: ${ware.name.toLowerCase()}, ${money(ware.cents)}`, bought.id);
    }
    case 'eat': {
      const ware = item?.item && WARES[item.item.type];
      if (!carried || !ware?.food) return no('You cannot eat that');
      p.food = clamp(p.food + ware.food, 0, 1);
      w.entities.remove(item!.id);
      return ok(`You ate the ${ware.name.toLowerCase()}`);
    }
    case 'cook': {
      if (p.insideId !== p.homeId) return no('Cook at home');
      const food = [...bagOf(w), ...w.itemsAt(p.homeId, 'fridge')].filter((i) => WARES[i.item!.type]!.food > 0 && i.item!.type !== 'cake').slice(0, 2);
      if (food.length < 2) return no('You need two ingredients, in your bag or the fridge');
      for (const f of food) w.entities.remove(f.id);
      p.food = clamp(p.food + 0.75, 0, 1); p.energy = clamp(p.energy + 0.1, 0, 1);
      tally(w, 'cook');
      return ok(`You cooked ${food.map((f) => WARES[f.item!.type]!.name.toLowerCase()).join(' and ')}. Delicious`);
    }
    case 'sleep': {
      if (p.insideId !== p.homeId) return no('You can only sleep at home');
      const h = calendar(w.time).hourF;
      if (h >= 7 && h < 18 && p.energy > 0.35) return no('You are not tired yet');
      w.advanceToMorning();
      p.energy = 1;
      return ok('You slept well. Good morning');
    }
    case 'talk': case 'give': {
      const c = w.entities.get(a.id), z = c?.citizen;
      if (!c || !z) return no('Nobody there');
      if (z.activity.type === 'sleep' && !z.path.length) return no(`${c.name} is asleep`);
      // Stop and turn to you. They wander off again if you walk away.
      if (!z.insideId) { z.heldUntil = w.time + 600; c.ry = Math.atan2(e.x - c.x, e.z - c.z); }
      const place = w.describe(e.x, e.z), first = !(e.id in z.relations);
      if (a.act === 'give') {
        const ware = item?.item && WARES[item.item.type];
        if (!carried || !ware) return no('You are not holding anything');
        if (item!.item!.type === 'parcel') return no('That parcel is for someone else');
        w.entities.remove(item!.id);
        warm(w, c, a.item && item!.item!.type === 'flowers' ? 0.3 : 0.18);
        note(w, c, 'gift', `${e.name} gave me ${/s$/.test(ware.name) ? 'some' : 'a'} ${ware.name.toLowerCase()}`, 0.9, 0.9);
        if (ware.food) z.needs.food = clamp(z.needs.food + ware.food, 0, 1);
        return ok(`For me? That's so kind of you. Thank you, ${e.name!.split(' ')[0]}.`);
      }
      const say = reply(w, c, a.topic, first), day = Math.floor(w.time / DAY);
      if (p.talked[c.id] !== day) tally(w, 'talk');
      if (first) { note(w, c, 'met', `Met ${e.name} near ${place}`, 0.7); warm(w, c, 0.1); p.talked[c.id] = day; }
      else if (p.talked[c.id] !== day) { p.talked[c.id] = day; warm(w, c, 0.1); note(w, c, 'chat', `Chatted with ${e.name} near ${place}`, 0.3); }
      z.needs.company = clamp(z.needs.company + 0.1, 0, 1);
      return ok(say);
    }
    case 'bye': {
      const z = w.entities.get(a.id)?.citizen;
      if (z) delete z.heldUntil;
      return ok();
    }
    case 'style':
      p.look = a.look;
      e.name = a.name.trim().slice(0, 28) || e.name!;
      return ok('Looking good');
    case 'pet': {
      const c = w.entities.get(a.id);
      if (!c?.animal) return no('Nothing to stroke');
      c.animal.rest = Math.max(c.animal.rest, w.time + 240);
      c.ry = Math.atan2(e.x - c.x, e.z - c.z);
      tally(w, 'pet');
      const s = c.animal.species;
      return ok({ dog: 'The dog leans into your hand, tail going', sheep: 'Warm and woolly', cow: 'The cow huffs and lets you', horse: 'The horse lowers its head to you', deer: 'The deer holds very still, then sniffs your hand', rabbit: 'The rabbit twitches its nose at you', chicken: 'The chicken puts up with it', duck: 'The duck gives you a look' }[s]);
    }
    case 'serve': {
      if (here?.building?.type !== 'cafe') return no('You are not at work');
      const price = 480, tip = a.right ? Math.round(clamp(1 - a.seconds / 60, 0, 1) * 30) * 10 : 0;
      p.served++;
      p.energy = clamp(p.energy - 0.03, 0, 1);
      if (!a.right) return ok('That is not what they ordered. They left without paying');
      p.perfect++;
      tally(w, 'served');
      pay(w, 'outside', here.id, price, 'Café order');
      if (tip) pay(w, 'outside', e.id, tip, 'Tip');
      return ok(tip ? `Just right. They left you ${money(tip)}` : 'Just right');
    }
    case 'finishShift': {
      if (here?.building?.type !== 'cafe') return no('You are not at work');
      const orders = Math.floor(clamp(a.orders, 0, 12)), due = orders * WAGE;
      if (!orders) return ok('You put the apron back');
      if (!pay(w, here.id, e.id, due, `Wages, ${orders} orders`)) pay(w, 'outside', e.id, due, `Wages, ${orders} orders`);
      p.shifts++;
      w.record('work', `${e.name} worked a shift at ${here.name}, serving ${orders}.`, [e.id, here.id]);
      for (const c of w.citizens()) if (c.citizen!.workId === here.id && c.citizen!.insideId === here.id) {
        warm(w, c, 0.06);
        note(w, c, 'work', `Worked alongside ${e.name}`, 0.6);
      }
      return ok(`Shift done. ${money(due)} paid into your account`);
    }
    case 'moveHome': {
      const b = w.entities.get(a.id);
      if (b?.building?.type !== 'house') return no('That is not a home');
      // Your own things come with you.
      const old = w.entities.get(p.homeId)?.building;
      if (old && b.id !== p.homeId) { b.building.extras = [...new Set([...(b.building.extras ?? []), ...(old.extras ?? [])])]; delete old.extras; for (const i of w.entities.ofKind('item')) if (i.item!.at.in === p.homeId) i.item!.at.in = b.id; }
      p.homeId = b.id;
      if (!w.citizens().some((c) => c.citizen!.homeId === b.id)) b.ownerId = e.id;
      w.record('moved', `${e.name} moved to ${b.name}.`, [e.id, b.id]);
      return ok(`${b.name} is home now`);
    }
    case 'pickup': return here ? no('Too far away') : pickUp(w, a.id);
    case 'cast': return cast(w);
    case 'land': return land(w, a.caught);
    case 'dig': case 'sow': case 'water': case 'harvest': case 'fill': return gardenAct(w, a);
    case 'trade': return trade(w, a.id);
    case 'danced': return danced(w, a.score);
    case 'cake': return eatCake(w);
    case 'round': return finishRound(w, a.drops, a.onTime);
    case 'dash': return finishDash(w, a.seconds);
    case 'sell': {
      const due = catchValue(w), fish = bagOf(w).filter((i) => i.item!.type in FISH || i.item!.type in CROPS);
      if (here?.building?.type !== 'grocery') return no('The grocer buys fish and garden produce');
      if (!due) return no('You have nothing to sell');
      for (const f of fish) w.entities.remove(f.id);
      pay(w, 'outside', e.id, due, 'Sold to the grocer');
      return ok(`Sold ${fish.length} ${fish.length === 1 ? 'thing' : 'things'} for ${money(due)}`);
    }
    case 'order': {
      const home = w.entities.get(p.homeId)!.building!, paper = PAPERS.find((x) => x.name === a.what), thing = CATALOGUE[a.what], cents = paper ? PAPER_COST : thing?.cents;
      if (!cents) return no('Not in the catalogue');
      if (a.what === 'bike' ? p.bike : home.extras?.includes(a.what)) return no('You already have one');
      if (!pay(w, e.id, 'outside', cents, (paper ?? thing)!.name)) return no(`You need ${money(cents)}`);
      if (paper) home.paper = paper.color; else if (a.what === 'bike') p.bike = true; else (home.extras ??= []).push(a.what);
      tally(w, 'order');
      return ok(a.what === 'bike' ? 'Your bicycle is here. Press R outdoors to ride' : `${paper ? `${paper.name} wallpaper` : thing!.name}: delivered to your home`);
    }
  }
}
