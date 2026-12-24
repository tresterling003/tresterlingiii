import { calendar } from './clock';
import type { AnimalSpecies, Entity } from './types';
import type { World } from './world';

/** Walking speed (m per simulated second), roaming distance and usual rest in simulated seconds. */
const HABITS: Record<AnimalSpecies, [number, number, number]> = {
  sheep: [0.02, 9, 1500], cow: [0.018, 9, 1900], horse: [0.05, 16, 1200], deer: [0.05, 18, 900], dog: [0.07, 16, 400], rabbit: [0.05, 8, 500], chicken: [0.022, 5, 400], duck: [0.02, 9, 700],
};
export const swims = (s: AnimalSpecies) => s === 'duck';
export function suits(world: World, s: AnimalSpecies, x: number, z: number): boolean {
  if (swims(s)) return world.terrain.heightAt(x, z) < -0.35;
  return world.nav.walkable(x, z) && world.terrain.heightAt(x, z) > 0.1;
}
export const animalHeight = (world: World, e: Entity) => (swims(e.animal!.species) && world.terrain.heightAt(e.x, e.z) < 0 ? 0 : world.terrain.heightAt(e.x, e.z));

export function tickAnimal(world: World, e: Entity, dt: number): void {
  const a = e.animal!, [speed, roam, rest] = HABITS[a.species];
  if (world.time < a.rest) return;
  const dx = a.tx - e.x, dz = a.tz - e.z, d = Math.hypot(dx, dz), step = speed * dt;
  if (d > step) {
    const nx = e.x + (dx / d) * step, nz = e.z + (dz / d) * step;
    if (suits(world, a.species, nx, nz)) {
      e.x = nx; e.z = nz; e.ry = Math.atan2(dx, dz); e.y = animalHeight(world, e);
      world.entities.index(e);
      return;
    }
  }
  // Arrived, or something is in the way: pause, then wander somewhere else near home.
  const h = calendar(world.time).hourF, asleep = h > 20.5 || h < 5.5;
  a.rest = world.time + rest * world.rng.range(0.3, 1.7) * (asleep ? 6 : 1);
  for (let i = 0; i < 6; i++) {
    const x = a.homeX + world.rng.range(-roam, roam), z = a.homeZ + world.rng.range(-roam, roam);
    if (suits(world, a.species, x, z)) { a.tx = x; a.tz = z; return; }
  }
  a.tx = e.x; a.tz = e.z;
}
/** After the land changes, find footing again. False if there is none nearby. */
export function resettle(world: World, e: Entity): boolean {
  const a = e.animal!;
  if (!suits(world, a.species, e.x, e.z)) {
    let spot: { x: number; z: number } | null = null;
    if (swims(a.species)) {
      for (let r = 1; r < 24 && !spot; r++) for (let k = 0; k < 12 && !spot; k++) { const x = e.x + Math.cos(k * 0.524) * r, z = e.z + Math.sin(k * 0.524) * r; if (suits(world, a.species, x, z)) spot = { x, z }; }
    } else spot = world.nav.nearest(e.x, e.z);
    if (!spot) return false;
    e.x = a.homeX = a.tx = spot.x; e.z = a.homeZ = a.tz = spot.z;
    world.entities.index(e);
  }
  e.y = animalHeight(world, e);
  return true;
}
