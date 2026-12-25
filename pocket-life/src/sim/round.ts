import { grant, tally } from './quests';
import { PIER } from './town';
import type { Result, World } from './world';

/** The courier round: parcels from the pier to front doors. */
export interface Stop { id: string; name: string; x: number; z: number }
export const DROPS = 5, PER_DROP = 350, ON_TIME = 800;
export const postSpot = (w: World) => w.nav.nearest(PIER.x + 3.4, PIER.z0 - 5, 14);
/** Doors in a sensible order, and how long a brisk runner needs. */
export function planRound(w: World, pick: () => number = Math.random): { stops: Stop[]; seconds: number } | null {
  const from = postSpot(w);
  if (!from) return null;
  const open = w.nav.reachableFrom(from.x, from.z), doors = w.entities.ofKind('building').filter((b) => !['statue', 'castle', 'balloon', 'ferris', 'carousel'].includes(b.building!.type)).map((b): Stop => ({ id: b.id, name: b.name!, x: b.building!.doorX, z: b.building!.doorZ })).filter((d) => { const n = w.nav.nearest(d.x, d.z, 2); return n && open[w.nav.cell(n.x, n.z)]; });
  const stops: Stop[] = [];
  let x = from.x, z = from.z, length = 0;
  while (stops.length < DROPS && doors.length) {
    // One of the nearer doors, so the route wanders but never doubles back far.
    doors.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    const d = doors.splice(Math.floor(pick() * Math.min(3, doors.length)), 1)[0]!, path = w.nav.path(x, z, d.x, d.z);
    if (path) for (let i = 0, px = x, pz = z; i < path.length; i += 2) { length += Math.hypot(path[i]! - px, path[i + 1]! - pz); px = path[i]!; pz = path[i + 1]!; }
    stops.push(d);
    x = d.x; z = d.z;
  }
  return stops.length < 2 ? null : { stops, seconds: Math.ceil(length / 3.1 + 10) };
}
export function finishRound(w: World, drops: number, onTime: boolean): Result {
  const n = Math.floor(drops);
  if (!(n >= 1 && n <= DROPS)) return { ok: false, why: 'Nothing was delivered' };
  const cents = n * PER_DROP + (onTime ? ON_TIME : 0);
  w.announce({ kind: 'round', title: onTime ? 'All delivered, on time' : 'All delivered', text: `Pay: $${(cents / 100).toFixed(2)}${onTime ? ', bonus included' : ''}` });
  grant(w, 0, cents, 'Courier round');
  tally(w, 'round');
  if (onTime) tally(w, 'roundFast');
  return { ok: true };
}
