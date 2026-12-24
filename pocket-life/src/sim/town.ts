import type { BuildingType, PropType } from './types';

/** The village plan, in world metres. +x is east, +z is south. Terrain is generated to suit it. */
export interface Road { id: string; name: string; points: [number, number, number][]; width: number }
export interface Lot { type: BuildingType; name: string; x: number; z: number; ry: number; w: number; d: number; level: number }

const S = 0, N = Math.PI, E = Math.PI / 2, L = 2.3;

/** Points are x, z, ground level. */
export const ROADS: Road[] = [
  { id: 'main', name: 'Harbour Road', width: 4, points: [[-15, 20, L], [20, 20, L], [54, 20, L]] },
  { id: 'west', name: 'Orchard Lane', width: 4, points: [[-15, 20, L], [-18.5, 16.5, L], [-19, 10, L], [-19, -1, L], [-17, -6, L], [-12, -8, L], [20, -8, L]] },
  { id: 'cross', name: 'Pier Street', width: 4, points: [[20, -8, L], [20, 20, L], [20, 44, 2.1], [20, 54, 1.3]] },
  { id: 'light', name: 'Lighthouse Way', width: 3, points: [[54, 20, L], [61, 15, 2.6], [65, 7, 3.2], [68, -1, 4]] },
];

export const LOTS: Lot[] = [
  { type: 'house', name: '1 Orchard Lane', x: -4, z: -17.5, ry: S, w: 9, d: 7.5, level: L },
  { type: 'house', name: '2 Orchard Lane', x: 11, z: -18, ry: S, w: 8, d: 8, level: L },
  { type: 'house', name: '3 Orchard Lane', x: -29, z: 11, ry: E, w: 9, d: 7.5, level: L },
  { type: 'house', name: '4 Orchard Lane', x: -28.5, z: -4, ry: E, w: 8, d: 8, level: L },
  { type: 'house', name: '5 Harbour Road', x: 32, z: 10, ry: S, w: 9, d: 7.5, level: L },
  { type: 'house', name: '6 Harbour Road', x: 46, z: 10, ry: S, w: 8, d: 7.5, level: L },
  { type: 'house', name: '7 Harbour Road', x: 48, z: 30.5, ry: N, w: 9, d: 8, level: L },
  { type: 'house', name: '8 Harbour Road', x: -7, z: 30, ry: N, w: 9, d: 7.5, level: L },
  { type: 'house', name: '9 Pier Street', x: 28.5, z: -7, ry: -E, w: 9, d: 7.5, level: L },
  { type: 'cafe', name: 'The Copper Kettle', x: 9, z: 31.5, ry: N, w: 10, d: 8, level: L },
  { type: 'grocery', name: 'Fern & Barrow Grocers', x: 32, z: 31.5, ry: N, w: 12, d: 9, level: L },
  { type: 'boathouse', name: 'The Boathouse', x: 29.5, z: 48, ry: -E, w: 6, d: 7, level: 1.9 },
  { type: 'lighthouse', name: 'Gull Point Light', x: 70, z: -9, ry: S, w: 6, d: 6, level: 5 },
];

export const PARK = { x: 0.5, z: 6 };
export const PIER = { x: 20, z0: 54, z1: 75, width: 2.6, deck: 1.35 };

export const PROPS: { type: PropType; x: number; z: number; ry: number }[] = [
  { type: 'fountain', x: PARK.x, z: PARK.z, ry: 0 },
  { type: 'bench', x: PARK.x - 5, z: PARK.z, ry: E }, { type: 'bench', x: PARK.x + 5, z: PARK.z, ry: -E },
  { type: 'bench', x: PARK.x, z: PARK.z - 5, ry: 0 }, { type: 'bench', x: PARK.x, z: PARK.z + 5, ry: N },
  { type: 'table', x: 4.6, z: 25.2, ry: 0.3 }, { type: 'table', x: 13.2, z: 25.2, ry: 1.1 },
  { type: 'boat', x: 24, z: 66, ry: 0.35 }, { type: 'boat', x: 15.6, z: 71, ry: -0.2 },
  { type: 'lamp', x: -8, z: 23, ry: N }, { type: 'lamp', x: 1.5, z: 17, ry: S }, { type: 'lamp', x: 25.5, z: 17, ry: S },
  { type: 'lamp', x: 39.2, z: 23, ry: N }, { type: 'lamp', x: 53, z: 17, ry: S }, { type: 'lamp', x: -22, z: 4, ry: E },
  { type: 'lamp', x: 3.5, z: -11, ry: S }, { type: 'lamp', x: 17, z: -5, ry: E }, { type: 'lamp', x: 17, z: 39, ry: E },
  { type: 'lamp', x: 23, z: 52, ry: -E }, { type: 'lamp', x: 66.5, z: 9, ry: -E }, { type: 'lamp', x: -9, z: 6, ry: E },
];

/** Distance from a point to a polyline, with the interpolated level at the closest point. */
export function nearRoad(points: readonly (readonly [number, number, number])[], x: number, z: number): { d: number; level: number } {
  let best = Infinity, level = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, az, al] = points[i]!, [bx, bz, bl] = points[i + 1]!, dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; level = al + (bl - al) * t; }
  }
  return { d: best, level };
}

/** Bounds of the whole village plus a margin, so faraway ground can skip exact distance checks. */
export function boundsAround(points: Iterable<readonly [number, number]>, margin: number): (x: number, z: number) => boolean {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return (x, z) => x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin;
}

/** Distance from a point to a rotated footprint; 0 inside. */
export function nearLot(l: { x: number; z: number; ry: number; w: number; d: number }, x: number, z: number): number {
  const c = Math.cos(l.ry), s = Math.sin(l.ry), dx = x - l.x, dz = z - l.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.hypot(Math.max(0, Math.abs(lx) - l.w / 2), Math.max(0, Math.abs(lz) - l.d / 2));
}
/** Turn a point in a building's own frame (front is +z) into world metres. */
export function lotPoint(l: { x: number; z: number; ry: number }, lx: number, lz: number): [number, number] {
  const c = Math.cos(l.ry), s = Math.sin(l.ry);
  return [l.x + lx * c + lz * s, l.z - lx * s + lz * c];
}
