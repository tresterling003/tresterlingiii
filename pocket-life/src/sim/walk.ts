import { fixturesOf, roomOf } from './fixtures';
import { TABLE } from './fete';
import { PARK, nearLot, lotPoint } from './town';
import type { Entity } from './types';
import type { World } from './world';

/** World metres to a building's own frame. The inverse of lotPoint. */
export function intoLot(l: { x: number; z: number; ry: number }, x: number, z: number): [number, number] {
  const c = Math.cos(l.ry), s = Math.sin(l.ry), dx = x - l.x, dz = z - l.z;
  return [dx * c - dz * s, dx * s + dz * c];
}
const BODY = 0.24;

/** Whether your body cannot be at this point. */
export function blocked(w: World, x: number, z: number, inside: Entity | null): boolean {
  if (inside) {
    const b = inside.building!, r = roomOf(b), [lx, lz] = intoLot(inside, x, z);
    if (lx < r.x0 + BODY || lx > r.x1 - BODY || lz < r.z0 + BODY || lz > r.z1 - BODY) return true;
    return fixturesOf(b).some((f) => !f.flat && nearLot(f, lx, lz) < BODY * 0.8);
  }
  if (w.nav.fixed[w.nav.cell(x, z)] === 4) return false;
  if (w.fete.on && nearLot({ x: TABLE.x, z: TABLE.z, ry: Math.atan2(PARK.x - TABLE.x, PARK.z - TABLE.z), w: 2.6, d: 0.95 }, x, z) < BODY) return true;
  // Wade in to the knees, no further.
  if (w.terrain.heightAt(x, z) < -0.55) return true;
  for (const e of w.entities.near(x, z, 11)) {
    if (e.building && nearLot({ x: e.x, z: e.z, ry: e.ry, w: e.building.w - 0.7, d: e.building.d - 0.7 }, x, z) < BODY) return true;
    const d = Math.hypot(e.x - x, e.z - z);
    if (e.tree && e.tree.species !== 'bush' && d < 0.22 * e.tree.size + BODY) return true;
    if (e.rock && d < 0.7 * e.rock.size) return true;
    if (e.prop && d < (e.prop.type === 'fountain' ? 2.1 : e.prop.type === 'lamp' ? 0.36 : e.prop.type === 'table' ? 0.75 : e.prop.type === 'bench' ? 0.6 : 0)) return true;
  }
  return false;
}
/** Move by a step, sliding along whatever is in the way. */
export function stride(w: World, x: number, z: number, dx: number, dz: number, inside: Entity | null): [number, number] {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
  // Something may have been built where you stand: step out to the nearest free ground.
  if (blocked(w, x, z, inside)) {
    if (inside) return lotPoint(inside, 0, inside.building!.d / 2 - 1.6);
    const free = w.nav.nearest(x, z, 40);
    return free ? [free.x, free.z] : [x + dx, z + dz];
  }
  const climb = (ax: number, az: number, bx: number, bz: number) => !inside && w.standingHeight(bx, bz) - w.standingHeight(ax, az) > Math.hypot(bx - ax, bz - az) * 1.5 + 0.12;
  for (let i = 0; i < n; i++) {
    const ux = dx / n, uz = dz / n, veer = (a: number) => [ux * Math.cos(a) - uz * Math.sin(a), ux * Math.sin(a) + uz * Math.cos(a)] as const;
    // Straight on, then slipping round posts and trunks, then along walls.
    for (const [sx, sz] of [[ux, uz], veer(0.7), veer(-0.7), veer(1.2), veer(-1.2), [ux, 0], [0, uz]] as const) {
      if (Math.hypot(sx, sz) < 1e-6 || blocked(w, x + sx, z + sz, inside) || climb(x, z, x + sx, z + sz)) continue;
      x += sx; z += sz;
      break;
    }
  }
  return [x, z];
}
