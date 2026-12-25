import { DAY, HOUR, MINUTE, calendar } from './clock';
import { clamp, hashString } from './rng';
import { feteSpots } from './fete';
import { spend, wage } from './trade';
import type { Activity, Entity, Memory } from './types';
import type { World } from './world';

/**
 * Walking speed in metres per simulated second. Days are compressed 30:1, so people cover ground at
 * about 2 m per real second at normal speed and a walk across the village takes roughly half an hour.
 */
export const WALK = 0.068;
const MAX_MEMORIES = 40, FRIENDS = 0.5;

/** Whether hour h falls in a window that may wrap past midnight. */
const within = (h: number, [a, b]: [number, number]) => (a < b ? h >= a && h < b : h >= a || h < b);
/** Next time the clock reads `hour`, strictly after t. */
const nextHour = (t: number, hour: number) => {
  const at = Math.floor(t / DAY) * DAY + hour * HOUR;
  return at > t ? at : at + DAY;
};

export function remember(c: Entity, m: Memory): void {
  const list = c.citizen!.memories;
  list.push(m);
  // Forget the least important first, then the oldest.
  while (list.length > MAX_MEMORIES) {
    let k = 0;
    for (let i = 1; i < list.length; i++) if (list[i]!.importance < list[k]!.importance) k = i;
    list.splice(k, 1);
  }
}

export function tickCitizen(world: World, e: Entity, dt: number): void {
  const c = e.citizen!;
  c.needs.food = clamp(c.needs.food - dt / (16 * HOUR), 0, 1);
  c.needs.company = clamp(c.needs.company - (dt / (20 * HOUR)) * (0.5 + c.traits.outgoing), 0, 1);
  if (c.heldUntil !== undefined) { if (world.time < c.heldUntil) return; delete c.heldUntil; }
  if (c.path.length) {
    let step = WALK * (0.85 + 0.3 * c.traits.active) * dt;
    while (step > 0 && c.path.length) {
      const dx = c.path[0]! - e.x, dz = c.path[1]! - e.z, d = Math.hypot(dx, dz);
      if (d > 1e-6) e.ry = Math.atan2(dx, dz);
      if (d <= step) { e.x = c.path[0]!; e.z = c.path[1]!; c.path.splice(0, 2); step -= d; }
      else { e.x += (dx / d) * step; e.z += (dz / d) * step; step = 0; }
    }
    e.y = world.standingHeight(e.x, e.z);
    world.entities.index(e);
    if (!c.path.length) arrive(world, e);
    return;
  }
  if (world.time >= c.activity.until) decide(world, e);
}

function arrive(world: World, e: Entity): void {
  const c = e.citizen!, goal = c.goal;
  c.goal = null;
  if (!goal) return;
  if (goal.insideId) {
    c.insideId = goal.insideId;
    const b = world.entities.get(goal.insideId);
    if (b) { e.x = b.x; e.z = b.z; e.y = b.y; world.entities.index(e); }
  } else e.ry = goal.ry;
  const type = c.activity.type;
  if (type === 'cafe' || type === 'groceries' || type === 'rest') c.needs.food = clamp(c.needs.food + 0.6, 0, 1);
  // Somewhere to spend it: the terrace belongs to the nearest café.
  if (type === 'cafe' || type === 'groceries') {
    const kind = type === 'cafe' ? 'cafe' : 'grocery', shop = world.entities.ofKind('building').filter((b) => b.building!.type === kind).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0];
    spend(world, e, shop, kind === 'cafe' ? 400 + world.rng.int(6) * 50 : 700 + world.rng.int(9) * 100, kind === 'cafe' ? 'Coffee' : 'Groceries');
  }
  if (type === 'work') wage(world, e);
  if (type !== 'sleep') mingle(world, e);
}

/** Meeting people already at the same place slowly builds friendships, both ways. */
function mingle(world: World, e: Entity): void {
  const c = e.citizen!, place = world.entities.get(c.activity.placeId);
  if (!place) return;
  for (const o of world.entities.ofKind('citizen')) {
    const oc = o.citizen!;
    if (o === e || oc.path.length || oc.activity.placeId !== place.id || oc.activity.type === 'sleep') continue;
    const gain = 0.03 + 0.04 * (c.traits.outgoing + oc.traits.outgoing) / 2;
    const before = c.relations[o.id] ?? 0, after = clamp(Math.max(before, oc.relations[e.id] ?? 0) + gain, -1, 1);
    c.relations[o.id] = oc.relations[e.id] = after;
    c.needs.company = clamp(c.needs.company + 0.25, 0, 1);
    oc.needs.company = clamp(oc.needs.company + 0.25, 0, 1);
    const note = (who: Entity, other: Entity, type: string, text: string, importance: number) =>
      remember(who, { t: world.time, type, text, importance, with: [other.id], feeling: 0.5, source: 'experienced' });
    if (before === 0) {
      note(e, o, 'met', `Met ${o.name} at ${place.name}`, 0.5);
      note(o, e, 'met', `Met ${e.name} at ${place.name}`, 0.5);
    } else if (before < FRIENDS && after >= FRIENDS) {
      note(e, o, 'friendship', `Became friends with ${o.name}`, 0.9);
      note(o, e, 'friendship', `Became friends with ${e.name}`, 0.9);
      world.record('friendship', `${e.name} and ${o.name} became friends.`, [e.id, o.id]);
    }
  }
}

/** Choose what to do now from the clock, the job and the person's needs. */
export function decide(world: World, e: Entity): void {
  const c = e.citizen!, t = world.time, { hourF, weekday } = calendar(t), home = world.entities.get(c.homeId);
  const party = world.fete.on;
  // Nobody already up goes to bed in the middle of a party, and few with a free evening stay away.
  if (party && party.until - t > 15 * MINUTE && c.activity.type !== 'sleep' && !(c.shift && c.workdays.includes(weekday) && hourF >= c.shift[0] - 0.5 && hourF < c.shift[1]) && world.rng.next() < 0.6 + c.traits.outgoing * 0.35) {
    const green = world.entities.ofKind('place').find((p) => p.place!.type === 'park');
    if (green && go(world, e, { type: 'party', label: `At the ${party.name}`, placeId: green.id, until: Math.min(party.until, t + world.rng.range(0.7, 1.6) * HOUR) })) return;
  }
  if (home && within(hourF, c.sleep)) {
    // Everyone wakes a little earlier or later each day.
    const drift = ((hashString(`${e.id}:${Math.floor(t / DAY)}`) % 40) - 20) * MINUTE;
    go(world, e, { type: 'sleep', label: 'Asleep', placeId: home.id, until: Math.max(t + 10 * MINUTE, nextHour(t, c.sleep[1]) + drift) });
    return;
  }
  const work = world.entities.get(c.workId), LEAVE = 0.5;
  const onShift = !!(work && c.shift && c.workdays.includes(weekday) && hourF >= c.shift[0] - LEAVE && hourF < c.shift[1] - 0.05);
  if (onShift) {
    // Outdoor workers move between spots; indoor workers stay for the shift.
    const until = work!.place ? Math.min(t + world.rng.range(0.8, 2) * HOUR, nextHour(t, c.shift![1])) : nextHour(t, c.shift![1]);
    if (go(world, e, { type: 'work', label: `Working: ${c.occupation.toLowerCase()}`, placeId: work!.id, until })) return;
  }
  // Free time ends when the next shift or bedtime begins.
  let limit = nextHour(t, c.sleep[0]);
  if (c.shift && c.workdays.includes(weekday) && hourF < c.shift[0] - LEAVE) limit = Math.min(limit, nextHour(t, c.shift[0] - LEAVE));
  const free = (h: number) => Math.min(limit, t + h * HOUR), day = hourF > 7 && hourF < 20.5, r = () => world.rng.range(0, 0.45);
  const place = (type: string) => world.entities.ofKind('place').find((p) => p.place!.type === type);
  const shop = (type: string) => world.entities.ofKind('building').find((b) => b.building!.type === type);
  const options: { score: number; a: Activity }[] = [];
  const offer = (score: number, type: Activity['type'], label: string, p: Entity | undefined, hours: number) => {
    if (p) options.push({ score: score + r(), a: { type, label, placeId: p.id, until: free(hours) } });
  };
  offer(0.45 + (1 - c.traits.active) * 0.3 + (day ? 0 : 0.5), 'rest', 'Relaxing at home', home, world.rng.range(0.7, 2));
  if (hourF >= 7 && hourF < 18) offer((1 - c.needs.food) * 0.9 + (1 - c.needs.company) * 0.4, 'cafe', 'At the café', place('cafe') ?? shop('cafe'), 0.8);
  if (hourF >= 8 && hourF < 19.5) offer((1 - c.needs.food) * 1.1, 'groceries', 'Buying groceries', shop('grocery'), 0.4);
  // Nobody strolls about in bad weather.
  const damp = world.weather.type === 'storm' ? 1.2 : world.weather.type === 'rain' || world.weather.type === 'snow' ? 0.7 : 0;
  if (day) {
    offer(0.3 + (1 - c.needs.company) * 0.5 - damp, 'park', 'At Lantern Green', place('park'), 1);
    offer(0.2 + c.traits.active * 0.35 - damp, 'beach', 'On Shell Beach', place('beach'), 1.2);
    offer(0.1 + c.traits.active * 0.35 - damp, 'walk', 'Walking in the woods', place('woods'), 0.6);
    offer(0.1 + c.traits.active * 0.2 - damp, 'walk', 'Out on the pier', place('pier'), 0.6);
  }
  if (hourF > 9 && hourF < 21) {
    let friend: Entity | undefined, best = FRIENDS - 0.05;
    for (const [id, v] of Object.entries(c.relations)) {
      const o = world.entities.get(id);
      if (o?.citizen && o.citizen.homeId !== c.homeId && v > best && o.citizen.insideId === o.citizen.homeId && o.citizen.activity.type === 'rest') { friend = o; best = v; }
    }
    if (friend) offer(0.4 + (1 - c.needs.company) * 0.8, 'visit', `Visiting ${friend.name}`, world.entities.get(friend.citizen!.homeId), 1.2);
  }
  options.sort((a, b) => b.score - a.score);
  for (const o of options) if (go(world, e, o.a)) return;
  // Every route is cut off, for example by a moat the player dug.
  if (c.activity.type !== 'stuck') {
    remember(e, { t, type: 'stranded', text: 'Could not find a way anywhere', importance: 0.7, with: [], feeling: -0.6, source: 'experienced' });
  }
  c.activity = { type: 'stuck', label: 'Cut off, waiting for a way through', placeId: null, until: t + 30 * MINUTE };
}

/** Start an activity, walking there if needed. False when there is no route. */
function go(world: World, e: Entity, a: Activity): boolean {
  const c = e.citizen!, p = world.entities.get(a.placeId);
  if (!p) return false;
  if (p.building && c.insideId === p.id) { c.activity = a; return true; }
  let x: number, z: number, ry = 0, inside: string | null = null;
  if (p.building) { x = p.building.doorX; z = p.building.doorZ; inside = p.id; }
  else {
    const s = a.type === 'party' ? feteSpots(world) : p.place!.spots, n = s.length / 3;
    if (!n) return false;
    let k = world.rng.int(n);
    const taken = (i: number) => world.entities.near(s[i * 3]!, s[i * 3 + 1]!, 0.6).some((o) => o.citizen && o !== e);
    for (let tries = 0; tries < n && taken(k); tries++) k = (k + 1) % n;
    x = s[k * 3]!; z = s[k * 3 + 1]!; ry = s[k * 3 + 2]!;
  }
  let sx = e.x, sz = e.z;
  const from = world.entities.get(c.insideId)?.building;
  if (from) { sx = from.doorX; sz = from.doorZ; }
  const path = world.nav.path(sx, sz, x, z);
  if (!path) return false;
  if (from) { e.x = sx; e.z = sz; e.y = world.standingHeight(sx, sz); c.insideId = null; world.entities.index(e); }
  c.activity = a; c.path = path; c.goal = { x, z, ry, insideId: inside };
  return true;
}

/** The land moved: get people out of the water and give walkers a new route. */
export function groundMoved(world: World, e: Entity): void {
  const c = e.citizen!;
  if (c.insideId) return;
  if (!world.nav.walkable(e.x, e.z)) {
    const safe = world.nav.nearest(e.x, e.z);
    if (safe) { e.x = safe.x; e.z = safe.z; world.entities.index(e); }
  }
  e.y = world.standingHeight(e.x, e.z);
  if (c.goal) {
    const path = world.nav.path(e.x, e.z, c.goal.x, c.goal.z);
    if (path) c.path = path;
    else { c.path = []; c.goal = null; c.activity = { ...c.activity, until: world.time }; }
  }
}
