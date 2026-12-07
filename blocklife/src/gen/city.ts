// Modern City: a road grid with sidewalks and streetlights, houses, apartment towers, shops,
// glass offices and parks with ponds, on a flat island. Generated per chunk: every lot is a
// deterministic stamp clipped to the chunk being generated. All sizes are in half-size blocks.
import { B } from '../world/blocks';
import { CS, SEA, WH, cidx } from '../world/constants';
import { CARVE, KIT_BY_ID, kitTemplate, kitToWorld } from '../build/kits';
import { hash2, mulberry32 } from './rng';
import { put, fillBox, placeTree } from './features';
import type { Generator, SpawnPoint } from './types';

export const G = 28; // ground surface y (14 m above the sea floor datum)
const ROADS = 6;
const PITCH = 80; // 40 m between road centres
const C0 = 40;
const ASPHALT = 5; // |d| <= 5: 5.5 m of road
const WALK = 8; // |d| 6..8: curb + 1.5 m sidewalk
export const roadCenter = (i: number) => C0 + PITCH * i;
const CITY_MIN = C0 - WALK;
const CITY_MAX = roadCenter(ROADS - 1) + WALK;
const LOTS = ROADS - 1;
const LAMP_EVERY = 24;

export type LotType = 'homes' | 'apartments' | 'shops' | 'offices' | 'park';

export interface CityLayout {
  lots: LotType[][]; // [i][j]
  home: {
    lot: [number, number];
    /** Door cells (2 wide) and the inside floor area [x0, z0, x1, z1]; floor top is y = G. */
    door: [number, number];
    interior: [number, number, number, number];
  };
}

export function lotBounds(i: number, j: number): [number, number, number, number] {
  return [roadCenter(i) + WALK + 1, roadCenter(j) + WALK + 1, roadCenter(i + 1) - WALK - 1, roadCenter(j + 1) - WALK - 1];
}

export function cityLayout(seedInt: number): CityLayout {
  const lots: LotType[][] = [];
  const rng = mulberry32(seedInt ^ 0x51f15e);
  for (let i = 0; i < LOTS; i++) {
    lots.push([]);
    for (let j = 0; j < LOTS; j++) {
      const ring = Math.max(Math.abs(i - 2), Math.abs(j - 2));
      const r = rng();
      let t: LotType;
      if (ring <= 1) t = r < 0.3 ? 'apartments' : r < 0.55 ? 'offices' : r < 0.8 ? 'shops' : 'homes';
      else t = r < 0.55 ? 'homes' : r < 0.7 ? 'shops' : r < 0.82 ? 'apartments' : 'park';
      lots[i].push(t);
    }
  }
  lots[2][2] = 'park'; // central park
  lots[2][3] = 'homes'; // starter home: north-west house of this lot, facing the park
  const [x0, z0] = lotBounds(2, 3);
  const ax = x0 + 15;
  const az = z0 + 7;
  return {
    lots,
    home: { lot: [2, 3], door: [ax - 1, az], interior: [ax - 7, az + 1, ax + 6, az + 14] },
  };
}

export function createCityGenerator(seedInt: number): Generator {
  const layout = cityLayout(seedInt);

  function heightAt(x: number, z: number): number {
    const e = Math.max(CITY_MIN - 8 - x, x - CITY_MAX - 8, CITY_MIN - 8 - z, z - CITY_MAX - 8, 0);
    if (e <= 0) return G;
    return Math.max(8, G - Math.round(e * 0.5));
  }

  function generate(cx: number, cz: number, out: Uint8Array): void {
    out.fill(0);
    const ox = cx * CS;
    const oz = cz * CS;
    // ---- ground pass ----
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const wx = ox + x;
        const wz = oz + z;
        const h = heightAt(wx, wz);
        out[cidx(x, 0, z)] = B.BEDROCK;
        for (let y = 1; y < h - 6; y++) out[cidx(x, y, z)] = B.STONE;
        for (let y = Math.max(1, h - 6); y < h; y++) out[cidx(x, y, z)] = B.DIRT;
        let top: number = h < G ? B.SAND : B.GRASS;
        const inCity = wx >= CITY_MIN && wx <= CITY_MAX && wz >= CITY_MIN && wz <= CITY_MAX;
        if (inCity) {
          const dx = Math.abs(wx - roadCenter(nearestRoad(wx)));
          const dz = Math.abs(wz - roadCenter(nearestRoad(wz)));
          if (dx <= ASPHALT || dz <= ASPHALT) {
            top = B.ASPHALT;
            // dashed centre lines (2 m dashes), not inside intersections
            if (dx === 0 && dz > WALK && (wz & 7) < 4) top = B.ROADLINE;
            if (dz === 0 && dx > WALK && (wx & 7) < 4) top = B.ROADLINE;
            // zebra crossings just outside each intersection
            if (dx <= ASPHALT && dz >= WALK + 1 && dz <= WALK + 4 && (wx & 1) === 0) top = B.PLASTER;
            if (dz <= ASPHALT && dx >= WALK + 1 && dx <= WALK + 4 && (wz & 1) === 0) top = B.PLASTER;
          } else if (dx <= WALK || dz <= WALK) {
            const curb = (dx === ASPHALT + 1 && dz > ASPHALT) || (dz === ASPHALT + 1 && dx > ASPHALT);
            top = curb ? B.CONCRETE : B.SIDEWALK;
          }
        }
        out[cidx(x, h, z)] = top;
        for (let y = h + 1; y <= SEA; y++) out[cidx(x, y, z)] = B.WATER;
      }
    }
    // ---- streetlights (pole + arm reaching over the road + lamp) ----
    const w: W = { out, ox, oz };
    for (let i = 0; i < ROADS; i++) {
      const c = roadCenter(i);
      for (const s of [-1, 1]) {
        // posts along the north-south roads, arm reaching west/east over the asphalt
        const px = c + s * WALK;
        if (px + 4 >= ox && px - 4 < ox + CS) {
          for (let z = oz; z < oz + CS; z++) {
            if (z < CITY_MIN || z > CITY_MAX || z % LAMP_EVERY !== 12) continue;
            if (Math.abs(z - roadCenter(nearestRoad(z))) <= WALK + 4) continue;
            lampPost(w, px, z, -s, 0);
          }
        }
        // posts along the east-west roads
        const pz = c + s * WALK;
        if (pz + 4 >= oz && pz - 4 < oz + CS) {
          for (let x = ox; x < ox + CS; x++) {
            if (x < CITY_MIN || x > CITY_MAX || x % LAMP_EVERY !== 12) continue;
            if (Math.abs(x - roadCenter(nearestRoad(x))) <= WALK + 4) continue;
            lampPost(w, x, pz, 0, -s);
          }
        }
      }
    }
    // ---- lots ----
    for (let i = 0; i < LOTS; i++) {
      for (let j = 0; j < LOTS; j++) {
        const [x0, z0, x1, z1] = lotBounds(i, j);
        if (x1 + 4 < ox || x0 - 4 > ox + CS - 1 || z1 + 4 < oz || z0 - 4 > oz + CS - 1) continue;
        const rng = mulberry32(Math.floor(hash2(i, j, seedInt) * 4294967296));
        switch (layout.lots[i][j]) {
          case 'homes':
            buildHomes(w, x0, z0, x1, z1, rng, i === layout.home.lot[0] && j === layout.home.lot[1]);
            break;
          case 'apartments':
            buildApartments(w, x0, z0, x1, z1, rng);
            break;
          case 'shops':
            buildShops(w, x0, z0, x1, z1, rng);
            break;
          case 'offices':
            buildOffices(w, x0, z0, x1, z1, rng);
            break;
          case 'park':
            buildPark(w, x0, z0, x1, z1, rng);
            break;
        }
      }
    }
  }

  function spawn(): SpawnPoint {
    const [dx, dz] = layout.home.door;
    // on the sidewalk in front of your house, looking at it
    return { x: dx + 1, y: G + 1, z: dz - 8.5, yaw: Math.PI };
  }

  return { generate, spawn, heightAt };
}

function nearestRoad(v: number): number {
  return Math.max(0, Math.min(ROADS - 1, Math.round((v - C0) / PITCH)));
}

interface W {
  out: Uint8Array;
  ox: number;
  oz: number;
}

const p = (w: W, x: number, y: number, z: number, b: number) => put(w.out, w.ox, w.oz, x, y, z, b);
const box = (w: W, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, b: number) =>
  fillBox(w.out, w.ox, w.oz, Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1) + 1, Math.max(y0, y1) + 1, Math.max(z0, z1) + 1, b);

/** Street lamp: 4.5 m pole, an arm reaching (ax, az) toward the road, lamp hanging at the end. */
function lampPost(w: W, x: number, z: number, ax: number, az: number): void {
  for (let y = G + 1; y <= G + 9; y++) p(w, x, y, z, B.METAL);
  for (let k = 1; k <= 3; k++) p(w, x + ax * k, G + 9, z + az * k, B.METAL);
  p(w, x + ax * 3, G + 8, z + az * 3, B.LAMP);
  p(w, x, G + 1, z, B.CONCRETE);
}

/** Stamp a kit at an anchor with a facing (same transform the player's kits use). */
export function stampKit(w: W, kitId: string, mat: number, ax: number, ay: number, az: number, f: number): void {
  const kit = KIT_BY_ID.get(kitId)!;
  const t = kitTemplate(kit, mat);
  for (const c of t.cells) {
    const [dx, dz] = kitToWorld(f, c.x, c.z);
    p(w, ax + dx, ay + c.y, az + dz, c.b === CARVE ? B.AIR : c.b);
  }
}

const HOUSE_MATS = [B.BRICK, B.PLASTER, B.PLANKS, B.MINT, B.BLUE, B.PLASTER, B.BRICK];
const FLOWERS = [B.RED, B.GOLD, B.MINT, B.BLUE, B.PLASTER];

function buildHomes(w: W, x0: number, z0: number, x1: number, z1: number, rng: () => number, starter: boolean): void {
  // Four houses: two face the north road, two face the south road.
  for (let q = 0; q < 4; q++) {
    const west = q % 2 === 0;
    const north = q < 2;
    const qx0 = west ? x0 : x0 + 31;
    const isStarter = starter && q === 0;
    const mat = isStarter ? B.PLASTER : HOUSE_MATS[Math.floor(rng() * HOUSE_MATS.length)];
    const dir = north ? 1 : -1; // +z goes "into" the lot from the front
    const front = north ? z0 : z1;
    const doorX = qx0 + 14; // door cells doorX, doorX + 1
    if (north) stampKit(w, 'house', mat, doorX + 1, G + 1, z0 + 7, 2);
    else stampKit(w, 'house', mat, doorX, G + 1, z1 - 7, 0);
    // path from the sidewalk to the porch
    box(w, doorX, G, front, doorX + 1, G, front + dir * 6, B.SIDEWALK);
    // 1 m hedge along the front with a gap for the path
    for (let x = qx0; x <= qx0 + 30; x++) {
      if (x >= doorX - 1 && x <= doorX + 2) continue;
      p(w, x, G + 1, front, B.HEDGE);
      p(w, x, G + 2, front, B.HEDGE);
    }
    // flower beds under the front windows
    for (let x = qx0 + 8; x <= qx0 + 21; x++) {
      if (x >= doorX - 1 && x <= doorX + 2) continue;
      p(w, x, G, front + dir * 4, B.DIRT);
      if ((x + q) % 2 === 0) p(w, x, G + 1, front + dir * 4, FLOWERS[Math.floor(rng() * FLOWERS.length)]);
    }
    // mailbox
    const mx = doorX - 3;
    p(w, mx, G + 1, front + dir, B.LOG);
    p(w, mx, G + 2, front + dir, B.LOG);
    p(w, mx, G + 3, front + dir, isStarter ? B.GOLD : B.RED);
    // trees in the back yard
    if (rng() < 0.85 || isStarter) placeTree(w.out, w.ox, w.oz, qx0 + 4 + Math.floor(rng() * 3), G + 1, front + dir * 26, rng());
    if (rng() < 0.6) placeTree(w.out, w.ox, w.oz, qx0 + 25, G + 1, front + dir * 27, rng() * 0.55);
  }
}

function buildApartments(w: W, x0: number, z0: number, x1: number, z1: number, rng: () => number): void {
  const floors = 6 + Math.floor(rng() * 5); // 3 m per floor
  const mat = rng() < 0.5 ? B.CONCRETE : B.PLASTER;
  const trim = [B.BLUE, B.RED, B.MINT, B.BRICK][Math.floor(rng() * 4)];
  const ax0 = x0 + 14;
  const az0 = z0 + 16;
  const ax1 = x1 - 14;
  const az1 = z1 - 10;
  const top = Math.min(WH - 5, G + 1 + floors * 6);
  // forecourt
  box(w, ax0 - 4, G, z0, ax1 + 4, G, az0 - 1, B.SIDEWALK);
  for (let y = G + 1; y < top; y++) {
    const fy = (y - G - 1) % 6;
    box(w, ax0 + 1, y, az0 + 1, ax1 - 1, y, az1 - 1, fy === 0 ? mat : B.AIR);
    for (let x = ax0; x <= ax1; x++) {
      const c = x === ax0 || x === ax1;
      p(w, x, y, az0, facade(x - ax0, fy, c, mat, trim));
      p(w, x, y, az1, facade(x - ax0, fy, c, mat, trim));
    }
    for (let z = az0 + 1; z < az1; z++) {
      p(w, ax0, y, z, facade(z - az0, fy, false, mat, trim));
      p(w, ax1, y, z, facade(z - az0, fy, false, mat, trim));
    }
  }
  // balconies on the front, every other bay, from the second floor up
  for (let f = 1; f < floors; f++) {
    const by = G + 1 + f * 6;
    if (by + 2 >= top) break;
    for (let bx = ax0 + 3; bx + 4 <= ax1 - 2; bx += 12) {
      box(w, bx, by, az0 - 2, bx + 4, by, az0 - 1, mat);
      box(w, bx, by + 1, az0 - 2, bx + 4, by + 1, az0 - 2, B.METAL);
      p(w, bx, by + 1, az0 - 1, B.METAL);
      p(w, bx + 4, by + 1, az0 - 1, B.METAL);
    }
  }
  // lobby: glass entrance with a canopy and lights
  const mid = (ax0 + ax1) >> 1;
  box(w, mid - 3, G + 1, az0, mid + 3, G + 5, az0, B.GLASS);
  box(w, mid - 1, G + 1, az0, mid, G + 5, az0, B.AIR);
  box(w, mid - 4, G + 6, az0 - 3, mid + 3, G + 6, az0 - 1, B.METAL);
  p(w, mid - 4, G + 5, az0 - 3, B.LAMP);
  p(w, mid + 3, G + 5, az0 - 3, B.LAMP);
  p(w, mid, G + 6, az0 + 3, B.LAMP);
  // roof: parapet, machinery, beacon
  box(w, ax0, top, az0, ax1, top, az1, mat);
  for (let x = ax0; x <= ax1; x++) {
    p(w, x, top + 1, az0, mat);
    p(w, x, top + 1, az1, mat);
  }
  for (let z = az0; z <= az1; z++) {
    p(w, ax0, top + 1, z, mat);
    p(w, ax1, top + 1, z, mat);
  }
  box(w, mid - 3, top + 1, az0 + 6, mid + 2, top + 3, az0 + 10, B.METAL);
  p(w, mid, top + 4, az0 + 8, B.LAMP);
  // trees
  placeTree(w.out, w.ox, w.oz, x0 + 5, G + 1, z1 - 6, rng() * 0.58);
  placeTree(w.out, w.ox, w.oz, x1 - 5, G + 1, z1 - 6, rng() * 0.58);
  placeTree(w.out, w.ox, w.oz, x0 + 5, G + 1, z0 + 8, rng() * 0.58);
}

/** Apartment facade cell: trim band at each floor slab, windows 2 wide with 1-block piers. */
function facade(i: number, fy: number, corner: boolean, mat: number, trim: number): number {
  if (corner) return mat;
  if (fy === 0) return trim;
  if (fy >= 2 && fy <= 4) return i % 3 === 0 ? mat : B.GLASS;
  return mat;
}

const AWNINGS = [B.RED, B.BLUE, B.MINT, B.GOLD];

function buildShops(w: W, x0: number, z0: number, x1: number, z1: number, rng: () => number): void {
  // Parking lot behind, three shops facing the north road.
  box(w, x0, G, z0, x1, G, z1, B.ASPHALT);
  for (let x = x0 + 3; x <= x1 - 3; x += 6) box(w, x, G, z1 - 16, x, G, z1 - 5, B.PLASTER);
  for (const lx of [x0 + 2, x1 - 2]) {
    for (let y = G + 1; y <= G + 8; y++) p(w, lx, y, z1 - 2, B.METAL);
    p(w, lx, G + 9, z1 - 2, B.LAMP);
  }
  const n = 3;
  const sw = Math.floor((x1 - x0 + 1) / n);
  for (let s = 0; s < n; s++) {
    const sx0 = x0 + s * sw;
    const sx1 = sx0 + sw - 3;
    const sz0 = z0 + 2;
    const sz1 = z0 + 20;
    const h = 12;
    const mat = [B.BRICK, B.PLASTER, B.CONCRETE, B.PLANKS][Math.floor(rng() * 4)];
    const awn = AWNINGS[Math.floor(rng() * AWNINGS.length)];
    box(w, sx0, G, sz0, sx1, G, sz1, B.TILE);
    for (let y = G + 1; y <= G + h; y++) {
      const ly = y - G - 1;
      for (let x = sx0; x <= sx1; x++) {
        p(w, x, y, sz1, mat);
        const inner = x > sx0 && x < sx1;
        let f: number = mat;
        if (inner && ly <= 4) f = (x - sx0) % 6 === 0 ? mat : B.GLASS; // storefront
        else if (inner && ly >= 7 && ly <= 9) f = (x - sx0) % 3 === 0 ? mat : B.GLASS; // upstairs
        p(w, x, y, sz0, f);
      }
      for (let z = sz0 + 1; z < sz1; z++) {
        p(w, sx0, y, z, mat);
        p(w, sx1, y, z, mat);
      }
    }
    box(w, sx0 + 1, G + 1, sz0 + 1, sx1 - 1, G + h, sz1 - 1, B.AIR);
    box(w, sx0 + 1, G + 6, sz0 + 1, sx1 - 1, G + 6, sz1 - 1, B.PLANKS); // upstairs floor
    box(w, sx0, G + h + 1, sz0, sx1, G + h + 1, sz1, mat);
    box(w, sx0, G + h + 2, sz0, sx1, G + h + 2, sz0, mat);
    const door = (sx0 + sx1) >> 1;
    box(w, door, G + 1, sz0, door + 1, G + 5, sz0, B.AIR);
    // striped awning over the sidewalk side, lit sign above it
    for (let x = sx0; x <= sx1; x++) {
      const c = (x - sx0) % 2 === 0 ? awn : B.PLASTER;
      p(w, x, G + 6, sz0 - 1, c);
      p(w, x, G + 6, sz0 - 2, c);
    }
    box(w, door - 3, G + 7, sz0 - 1, door + 4, G + 7, sz0 - 1, B.LAMP);
    p(w, sx0 + 3, G + 5, sz0 + 6, B.LAMP);
    p(w, sx1 - 3, G + 5, sz0 + 6, B.LAMP);
  }
}

function buildOffices(w: W, x0: number, z0: number, x1: number, z1: number, rng: () => number): void {
  box(w, x0, G, z0, x1, G, z1, B.SIDEWALK);
  const mx = (x0 + x1) >> 1;
  const az = ((z0 + z1) >> 1) - 8;
  let floors = 5 + Math.floor(rng() * 4);
  while (floors > 1 && G + 1 + floors * 8 > WH - 4) floors--;
  for (let k = 0; k < floors; k++) {
    stampKit(w, 'tower', B.GLASS, mx, G + 1 + k * 8, az, 2);
    if (k > 0) box(w, mx - 1, G + 2 + k * 8, az, mx, G + 6 + k * 8, az, B.GLASS); // no doors upstairs
  }
  const top = G + 1 + floors * 8;
  // roof slab (tower spans kit x -7..8 -> world mx+7..mx-8 with facing 2), beacon
  box(w, mx - 8, top, az, mx + 7, top, az + 15, B.CONCRETE);
  box(w, mx - 2, top + 1, az + 6, mx + 1, top + 2, az + 9, B.METAL);
  p(w, mx, top + 3, az + 8, B.LAMP);
  // entrance canopy
  box(w, mx - 3, G + 7, az - 3, mx + 2, G + 7, az - 1, B.METAL);
  // planters: hedges in tiled boxes
  for (const [hx, hz] of [[x0 + 3, z0 + 3], [x1 - 7, z0 + 3], [x0 + 3, z1 - 7], [x1 - 7, z1 - 7]]) {
    box(w, hx, G + 1, hz, hx + 4, G + 1, hz + 4, B.TILE);
    box(w, hx + 1, G + 1, hz + 1, hx + 3, G + 2, hz + 3, B.HEDGE);
  }
}

function buildPark(w: W, x0: number, z0: number, x1: number, z1: number, rng: () => number): void {
  box(w, x0, G, z0, x1, G, z1, B.GRASS);
  const mx = (x0 + x1) >> 1;
  const mz = (z0 + z1) >> 1;
  // 1 m hedge border with openings in the middle of every side
  for (let x = x0; x <= x1; x++) {
    if (Math.abs(x - mx) > 2) {
      box(w, x, G + 1, z0, x, G + 2, z0, B.HEDGE);
      box(w, x, G + 1, z1, x, G + 2, z1, B.HEDGE);
    }
  }
  for (let z = z0; z <= z1; z++) {
    if (Math.abs(z - mz) > 2) {
      box(w, x0, G + 1, z, x0, G + 2, z, B.HEDGE);
      box(w, x1, G + 1, z, x1, G + 2, z, B.HEDGE);
    }
  }
  // paths
  box(w, mx - 2, G, z0, mx + 2, G, z1, B.SIDEWALK);
  box(w, x0, G, mz - 2, x1, G, mz + 2, B.SIDEWALK);
  // round plaza with a two-tier fountain
  for (let z = mz - 9; z <= mz + 9; z++) {
    for (let x = mx - 9; x <= mx + 9; x++) {
      const d = Math.hypot(x - mx, z - mz);
      if (d >= 8.6) continue;
      p(w, x, G, z, B.TILE);
      if (d < 4.4) {
        p(w, x, G - 1, z, B.STONE);
        p(w, x, G, z, B.WATER);
      } else if (d < 5.6) p(w, x, G + 1, z, B.STONE);
      if (d < 1.1) box(w, x, G, z, x, G + 2, z, B.STONE);
      if (d < 2.6) p(w, x, G + 3, z, B.STONE);
      if (d >= 1.6 && d < 2.6) p(w, x, G + 4, z, B.STONE);
      else if (d < 1.6) p(w, x, G + 4, z, B.WATER);
    }
  }
  p(w, mx, G + 5, mz, B.WATER);
  // round pond in a random quadrant
  const qx = rng() < 0.5 ? x0 + 6 : mx + 6;
  const qz = rng() < 0.5 ? z0 + 6 : mz + 6;
  const pr = 8.5;
  const pcx = qx + 10;
  const pcz = qz + 10;
  for (let z = qz; z <= qz + 20; z++) {
    for (let x = qx; x <= qx + 20; x++) {
      const d = Math.hypot(x - pcx, z - pcz);
      if (d < pr) {
        const depth = d < pr - 3 ? 3 : d < pr - 1.5 ? 2 : 1;
        box(w, x, G - depth, z, x, G, z, B.WATER);
        p(w, x, G - depth - 1, z, B.SAND);
      } else if (d < pr + 1.2) p(w, x, G, z, B.SAND);
    }
  }
  // trees
  for (let t = 0; t < 14; t++) {
    const tx = x0 + 5 + Math.floor(rng() * (x1 - x0 - 10));
    const tz = z0 + 5 + Math.floor(rng() * (z1 - z0 - 10));
    const nearPath = Math.abs(tx - mx) < 6 || Math.abs(tz - mz) < 6 || Math.hypot(tx - mx, tz - mz) < 14;
    const inPond = Math.hypot(tx - pcx, tz - pcz) < pr + 4;
    if (!nearPath && !inPond) placeTree(w.out, w.ox, w.oz, tx, G + 1, tz, rng());
  }
  // lamps along the paths
  for (const [lx, lz] of [[mx - 3, z0 + 8], [mx + 3, z1 - 8], [x0 + 8, mz + 3], [x1 - 8, mz - 3], [mx - 3, mz - 12], [mx + 3, mz + 12]]) {
    for (let y = G + 1; y <= G + 6; y++) p(w, lx, y, lz, B.METAL);
    p(w, lx, G + 7, lz, B.LAMP);
  }
}
