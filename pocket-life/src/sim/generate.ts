import { FOUNDERS, makeCitizen, makeLook } from './people';
import { Rng, clamp, fbm, lerp, noise2, smoothstep } from './rng';
import { HALF, MAX_H, N, RIM_H } from './terrain';
import { LOTS, PARK, PIER, PROPS, ROADS, lotPoint, nearLot, nearRoad } from './town';
import type { AnimalSpecies, Entity, TreeSpecies } from './types';
import type { World } from './world';

/** Fill an empty world from its seed. The same seed always gives the same island. */
export function generate(world: World): void {
  const rng = new Rng(world.seed);
  shapeLand(world, rng);
  world.roads = structuredClone(ROADS);
  placeVillage(world, rng);
  world.refreshGround();
  growWoods(world, rng);
  world.refreshGround();
  settle(world, rng);
  wildlife(world, rng);
}

function shapeLand(world: World, rng: Rng): void {
  const { heights } = world.terrain, seed = world.seed;
  const j = (v: number, r: number) => v + rng.range(-r, r);
  const hills = [
    { x: j(-36, 5), z: j(-36, 5), r: rng.range(27, 33), h: rng.range(23, 31) },
    { x: j(-14, 5), z: j(-53, 4), r: rng.range(17, 23), h: rng.range(10, 17) },
    { x: j(-56, 4), z: j(-2, 6), r: rng.range(15, 20), h: rng.range(6, 11) },
    { x: j(48, 4), z: j(-30, 4), r: rng.range(15, 20), h: rng.range(5, 10) },
    { x: j(-44, 4), z: j(34, 4), r: rng.range(12, 17), h: rng.range(3, 6) },
  ];
  const lake: [number, number] = [j(22, 3), j(-39, 3)], lakeR = rng.range(8, 11);
  const river: [number, number, number][] = [[lake[0], lake[1], -1.6], [lake[0] + 7, lake[1] - 11, -1.4], [j(24, 4), -66, -1.6], [j(32, 4), -90, -3]];
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const x = ix - HALF, z = iz - HALF, r = Math.hypot(x, z), a = Math.atan2(z, x), i = iz * N + ix;
    let coast = 73 + 7 * noise2(Math.cos(a) * 1.7, Math.sin(a) * 1.7, seed + 7) + 3 * noise2(Math.cos(a) * 5, Math.sin(a) * 5, seed + 8);
    // A headland for the lighthouse and a bay for the pier.
    coast = Math.max(coast, 82 - 60 * Math.abs(a + 0.06));
    coast = lerp(coast, 60, Math.exp(-(((a - 1.3) / 0.32) ** 2)));
    const inland = coast - r;
    let h = inland > 0 ? 2.5 * (1 - Math.exp(-inland / 6)) + 0.5 * fbm(x / 22, z / 22, seed + 3) * smoothstep(0, 12, inland) * 2 : Math.max(RIM_H, inland * 0.3);
    const land = smoothstep(2, 20, inland);
    for (const m of hills) {
      const d = Math.hypot(x - m.x, z - m.z) / m.r;
      if (d < 1.6) h += m.h * Math.exp(-d * d * 2.4) * (1 + 0.55 * fbm(x / 13, z / 13, seed + 5)) * land;
    }
    // Villages need level ground: ease towards the planned level near roads and buildings.
    let near = Infinity, sum = 0, total = 0;
    const pull = (d: number, level: number) => { const w = 1 / (0.2 + d * d); near = Math.min(near, d); sum += w * level; total += w; };
    for (const road of ROADS) { const q = nearRoad(road.points, x, z); pull(Math.max(0, q.d - 3.4), q.level); }
    for (const lot of LOTS) pull(Math.max(0, nearLot(lot, x, z) - 2), lot.level);
    pull(Math.max(0, Math.hypot(x - PARK.x, z - PARK.z) - 12), 2.3);
    h = lerp(sum / total, h, smoothstep(0, 9, near));
    // Lake, stream and pier water.
    const wobble = 1.6 * noise2(x / 5, z / 5, seed + 9);
    h = lerp(-2.2, h, smoothstep(lakeR - 4, lakeR + 4, Math.hypot(x - lake[0], z - lake[1]) + wobble));
    const q = nearRoad(river, x, z);
    h = lerp(Math.min(h, q.level), h, smoothstep(1.4, 6.5, q.d + wobble * 0.5));
    if (z > 57) h = lerp(h, Math.min(h, -1.2 - (z - 57) * 0.12), 1 - smoothstep(4, 14, Math.abs(x - PIER.x)));
    heights[i] = clamp(lerp(h, RIM_H, smoothstep(84, 89, r)), RIM_H, MAX_H);
  }
}

function placeVillage(world: World, rng: Rng): void {
  for (const [k, lot] of LOTS.entries()) {
    const [doorX, doorZ] = lotPoint(lot, 0, lot.d / 2 + 1);
    world.spawn('building', lot.x, lot.z, lot.ry, {
      name: lot.name,
      building: { type: lot.type, w: lot.w, d: lot.d, style: rng.int(1e6) + k, doorX, doorZ, lightsOn: false },
    });
  }
  for (const p of PROPS) world.spawn('prop', p.x, p.z, p.ry, { prop: { type: p.type, on: false } });
  world.spawn('prop', PIER.x, (PIER.z0 + PIER.z1) / 2, 0, { name: 'Harbour Pier', prop: { type: 'pier' } });

  const ring = (cx: number, cz: number, r: number, n: number) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + 0.4;
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))];
  }).flat();
  world.spawn('place', PARK.x, PARK.z, 0, { name: 'Lantern Green', place: { type: 'park', spots: ring(PARK.x, PARK.z, 3.4, 9) } });
  world.spawn('place', 9, 25.2, 0, { name: 'Kettle terrace', place: { type: 'cafe', spots: [3.5, 25.2, 1.57, 5.7, 25.2, -1.57, 12.1, 25.2, 1.57, 14.3, 25.2, -1.57, 8, 25.3, 0.6, 9.6, 25.5, -0.9] } });
  world.spawn('place', PIER.x, 68, 0, { name: 'Harbour Pier', place: { type: 'pier', spots: [19.4, 74, 0, 20.6, 73.4, 0.4, 19.2, 66, -1.57, 20.8, 62, 1.57] } });
}

function growWoods(world: World, rng: Rng): void {
  const { terrain, seed } = world;
  const clearOf = (x: number, z: number, lots: number, roads: number) =>
    LOTS.every((l) => nearLot(l, x, z) > lots) && ROADS.every((r) => nearRoad(r.points, x, z).d > roads) && (z < 48 || Math.abs(x - PIER.x) > 5);
  for (let gz = -84; gz < 84; gz += 3.4) for (let gx = -84; gx < 84; gx += 3.4) {
    const x = gx + rng.range(-1.5, 1.5), z = gz + rng.range(-1.5, 1.5), roll = rng.next(), h = terrain.heightAt(x, z), slope = terrain.slopeAt(x, z);
    if (h < 0.7 || slope > 0.95) continue;
    const inPark = Math.hypot(x - PARK.x, z - PARK.z) < 15;
    const wild = noise2(x / 17, z / 17, seed + 21) + (z < -14 || x < -36 ? 0.42 : -0.42);
    const p = inPark ? 0.16 : h < 1.7 ? 0.1 : clamp(0.24 + wild * 0.62, 0.05, 0.8);
    if (roll > p || !clearOf(x, z, 2.6, 4.6) || (inPark && Math.hypot(x - PARK.x, z - PARK.z) < 7.5)) continue;
    let species: TreeSpecies;
    const s = rng.next();
    if (h < 1.75) species = s < 0.8 ? 'palm' : 'bush';
    else if (inPark) species = s < 0.6 ? 'blossom' : 'birch';
    else if (h > 9 || noise2(x / 24, z / 24, seed + 31) > 0.12) species = s < 0.86 ? 'pine' : 'bush';
    else species = s < 0.55 ? 'oak' : s < 0.75 ? 'birch' : s < 0.8 ? 'blossom' : 'bush';
    world.spawn('tree', x, z, rng.range(0, 6.28), { tree: { species, size: rng.range(0.75, 1.25), plantedAt: world.time - 40 * 336 * 86400, mature: true } });
  }
  for (let k = 0; k < 420; k++) {
    const a = rng.range(0, 6.28), r = 84 * Math.sqrt(rng.next()), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = terrain.heightAt(x, z), slope = terrain.slopeAt(x, z), good = slope > 0.55 || (h > -0.9 && h < 0.6);
    if (h < -1.2 || !rng.chance(good ? 0.42 : 0.05) || !clearOf(x, z, 2.5, 4.5)) continue;
    world.spawn('rock', x, z, rng.range(0, 6.28), { rock: { size: rng.range(0.35, 1.5) * (slope > 0.55 ? 1.35 : 1), shape: rng.int(3) } });
  }
  const open = world.nav.reachableFrom(20, 20), reachable = (x: number, z: number) => open[world.nav.cell(x, z)] === 1;
  const spots: number[] = [];
  for (let k = 0; k < 400 && spots.length < 24; k++) {
    const x = rng.range(-48, 14), z = rng.range(-46, -24);
    if (terrain.slopeAt(x, z) < 0.5 && reachable(x, z)) spots.push(x, z, rng.range(0, 6.28));
  }
  world.spawn('place', spots[0] ?? -10, spots[1] ?? -28, 0, { name: 'North Woods', place: { type: 'woods', spots } });
  const sand: number[] = [];
  for (let k = 0; k < 4000 && sand.length < 24; k++) {
    const a = rng.range(0.9, 2.4), r = rng.range(48, 80), x = Math.cos(a) * r, z = Math.sin(a) * r, h = terrain.heightAt(x, z);
    if (h > 0.35 && h < 1.2 && Math.abs(x - PIER.x) > 6 && reachable(x, z)) sand.push(x, z, Math.atan2(x, z) + rng.range(-0.5, 0.5));
  }
  world.spawn('place', sand[0] ?? 0, sand[1] ?? 58, 0, { name: 'Shell Beach', place: { type: 'beach', spots: sand } });
}

function wildlife(world: World, rng: Rng): void {
  const add = (species: AnimalSpecies, n: number, x: number, z: number, spread: number) => {
    for (let i = 0, tries = 0; i < n && tries < 200; tries++) {
      const px = x + rng.range(-spread, spread), pz = z + rng.range(-spread, spread);
      if (species === 'duck' ? world.terrain.heightAt(px, pz) > -0.6 : !world.nav.walkable(px, pz) || world.nav.fixed[world.nav.cell(px, pz)]) continue;
      world.spawn('animal', px, pz, rng.range(0, 6.28), { animal: { species, homeX: px, homeZ: pz, tx: px, tz: pz, rest: 0 } });
      i++;
    }
  };
  add('sheep', 5, -40, 14, 7); add('deer', 3, -8, -36, 12); add('rabbit', 4, 40, -14, 10); add('chicken', 3, -30, 20, 4); add('dog', 1, 6, 12, 5); add('duck', 4, 22, -40, 9);
}

function settle(world: World, rng: Rng): void {
  const byName = (n: string) => world.entities.ofKind('building').concat(world.entities.ofKind('place')).find((e) => e.name === n);
  const houses = LOTS.filter((l) => l.type === 'house').map((l) => byName(l.name)!);
  const people: Entity[] = [];
  for (const p of FOUNDERS) {
    const home = houses[p.home]!, work = p.work ? byName(p.work)! : null;
    const c = world.spawn('citizen', home.x, home.z, 0, {
      name: `${p.first} ${p.last}`, citizen: makeCitizen(p, makeLook(rng, p.hairStyle, p.age), home.id, work?.id ?? null),
    });
    home.ownerId ??= c.id;
    if (work?.building) work.ownerId ??= c.id;
    people.push(c);
  }
  for (const a of people) for (const b of people) {
    if (a !== b && a.citizen!.homeId === b.citizen!.homeId) a.citizen!.relations[b.id] = 0.8;
  }
  world.record('founding', `Thirteen people settled on ${world.name}.`, people.map((p) => p.id));
}
