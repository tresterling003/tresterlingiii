import type { BuildingType, Entity } from './types';

/** Furniture you can order. Each has its own place in the house. */
export type Piece = 'fireplace' | 'piano' | 'aquarium' | 'gramophone' | 'trophies';
/** Furniture that belongs to a building. Positions are in the building's own frame, front at +z. */
export interface Fixture {
  id: string; type: 'bed' | 'table' | 'chair' | 'sofa' | 'fridge' | 'drawers' | 'counter' | 'sink' | 'stove' | 'dresser' | 'switch' | 'plant' | 'rug' | 'tv'
    | 'bar' | 'register' | 'cups' | 'machine' | 'urn' | 'pastries' | 'shelf' | 'checkout' | Piece;
  name: string; x: number; z: number; ry: number; w: number; d: number; h: number;
  /** How many things fit in or on it. */
  holds?: number;
  /** Things inside can only be seen and reached while it is open. */
  closes?: boolean;
  /** Which goods a shop shelf sells. */
  ware?: string;
  /** No collision. */
  flat?: boolean;
}
export interface Room { x0: number; x1: number; z0: number; z1: number; floor: number; top: number }
export const ENTERABLE: readonly BuildingType[] = ['house', 'cafe', 'grocery'];

export function roomOf(b: NonNullable<Entity['building']>): Room {
  const [dx, dd, cz, top] = b.type === 'house' ? [1, 1.4, -0.4, 3.1] : b.type === 'cafe' ? [0.8, 1.2, -0.5, 3.5] : [0.8, 1.6, -0.6, 3.9];
  const hw = (b.w - dx) / 2 - 0.06, hd = (b.d - dd) / 2 - 0.06;
  return { x0: -hw, x1: hw, z0: cz - hd, z1: cz + hd, floor: 0.37, top };
}
const cache = new Map<string, Fixture[]>();
export function fixturesOf(b: NonNullable<Entity['building']>): Fixture[] {
  const key = `${b.type}:${b.w}:${b.d}:${b.extras?.join() ?? ''}`;
  let list = cache.get(key);
  if (!list) cache.set(key, (list = layout(b)));
  return list;
}
function layout(b: NonNullable<Entity['building']>): Fixture[] {
  if (!ENTERABLE.includes(b.type)) return [];
  const { x0, x1, z0, z1 } = roomOf(b), P = Math.PI, mid = (z0 + z1) / 2;
  const light: Fixture = { id: 'switch', type: 'switch', name: 'Light switch', x: 1.02, z: z1 - 0.03, ry: P, w: 0.1, d: 0.05, h: 1.25, flat: true };
  if (b.type === 'house') return [
    { id: 'fridge', type: 'fridge', name: 'Fridge', x: x0 + 0.42, z: z0 + 0.4, ry: 0, w: 0.74, d: 0.7, h: 1.75, holds: 8, closes: true },
    { id: 'drawers', type: 'drawers', name: 'Kitchen drawer', x: x0 + 1.2, z: z0 + 0.36, ry: 0, w: 0.8, d: 0.62, h: 0.92, holds: 6, closes: true },
    { id: 'sink', type: 'sink', name: 'Sink', x: x0 + 2.0, z: z0 + 0.36, ry: 0, w: 0.8, d: 0.62, h: 0.92 },
    { id: 'stove', type: 'stove', name: 'Stove', x: x0 + 2.78, z: z0 + 0.36, ry: 0, w: 0.74, d: 0.62, h: 0.92 },
    { id: 'table', type: 'table', name: 'Table', x: x0 + 1.65, z: mid + 0.75, ry: 0, w: 1.3, d: 0.85, h: 0.75, holds: 5 },
    { id: 'chair1', type: 'chair', name: 'Chair', x: x0 + 0.65, z: mid + 0.75, ry: P / 2, w: 0.45, d: 0.45, h: 0.46 },
    { id: 'chair2', type: 'chair', name: 'Chair', x: x0 + 2.62, z: mid + 0.75, ry: -P / 2, w: 0.45, d: 0.45, h: 0.46 },
    { id: 'bed', type: 'bed', name: 'Bed', x: x1 - 0.85, z: z0 + 1.12, ry: 0, w: 1.5, d: 2.1, h: 0.55 },
    { id: 'dresser', type: 'dresser', name: 'Dresser', x: x1 - 0.28, z: mid + 0.35, ry: -P / 2, w: 1.0, d: 0.46, h: 0.85, holds: 6, closes: true },
    { id: 'sofa', type: 'sofa', name: 'Sofa', x: x1 - 1.1, z: z1 - 0.48, ry: P, w: 1.8, d: 0.8, h: 0.45 },
    { id: 'rug', type: 'rug', name: 'Rug', x: 0.9, z: mid + 0.2, ry: 0, w: 1.9, d: 1.5, h: 0, flat: true },
    { id: 'plant', type: 'plant', name: 'House plant', x: x0 + 0.35, z: z1 - 0.35, ry: 0, w: 0.4, d: 0.4, h: 1.1 },
    light,
    ...([
      { id: 'fireplace', type: 'fireplace', name: 'Fireplace', x: 0.35, z: z0 + 0.25, ry: 0, w: 1.2, d: 0.46, h: 1.2 },
      { id: 'gramophone', type: 'gramophone', name: 'Gramophone', x: 1.45, z: z0 + 0.3, ry: 0, w: 0.5, d: 0.5, h: 1.1 },
      { id: 'piano', type: 'piano', name: 'Piano', x: x0 + 0.34, z: mid - 1.05, ry: P / 2, w: 1.35, d: 0.6, h: 1.15 },
      { id: 'aquarium', type: 'aquarium', name: 'Fish tank', x: -1.75, z: z1 - 0.28, ry: P, w: 1.1, d: 0.45, h: 1.15 },
      { id: 'trophies', type: 'trophies', name: 'Trophy cabinet', x: x1 - 0.22, z: mid + 1.45, ry: -P / 2, w: 0.8, d: 0.36, h: 1.6 },
    ] as Fixture[]).filter((f) => b.extras?.includes(f.id)),
  ];
  if (b.type === 'cafe') {
    const c = mid - 0.7;
    return [
      { id: 'bar', type: 'bar', name: 'Counter', x: -0.7, z: c, ry: 0, w: 6.2, d: 0.7, h: 1.02 },
      { id: 'register', type: 'register', name: 'Till', x: 1.3, z: c, ry: P, w: 0.4, d: 0.4, h: 1.3, flat: true },
      { id: 'cups', type: 'cups', name: 'Cups', x: x0 + 1.3, z: z0 + 0.35, ry: 0, w: 0.9, d: 0.6, h: 1.0 },
      { id: 'machine', type: 'machine', name: 'Coffee machine', x: x0 + 2.5, z: z0 + 0.35, ry: 0, w: 1.1, d: 0.6, h: 1.0 },
      { id: 'urn', type: 'urn', name: 'Tea urn', x: x0 + 3.65, z: z0 + 0.35, ry: 0, w: 0.9, d: 0.6, h: 1.0 },
      { id: 'pastries', type: 'pastries', name: 'Pastry case', x: x0 + 4.9, z: z0 + 0.35, ry: 0, w: 1.3, d: 0.6, h: 1.0 },
      { id: 'table1', type: 'table', name: 'Table', x: x0 + 1.2, z: z1 - 1.1, ry: 0, w: 0.9, d: 0.9, h: 0.75, holds: 4 },
      { id: 'chair1', type: 'chair', name: 'Chair', x: x0 + 0.42, z: z1 - 1.1, ry: P / 2, w: 0.42, d: 0.42, h: 0.46 },
      { id: 'chair2', type: 'chair', name: 'Chair', x: x0 + 1.98, z: z1 - 1.1, ry: -P / 2, w: 0.42, d: 0.42, h: 0.46 },
      { id: 'table2', type: 'table', name: 'Table', x: x1 - 1.2, z: z1 - 1.1, ry: 0, w: 0.9, d: 0.9, h: 0.75, holds: 4 },
      { id: 'chair3', type: 'chair', name: 'Chair', x: x1 - 0.42, z: z1 - 1.1, ry: -P / 2, w: 0.42, d: 0.42, h: 0.46 },
      { id: 'plant', type: 'plant', name: 'Plant', x: x1 - 0.35, z: z0 + 0.35, ry: 0, w: 0.4, d: 0.4, h: 1.1 },
      light,
    ];
  }
  const shelf = (id: string, ware: string, x: number, z: number, ry: number): Fixture => ({ id, type: 'shelf', name: ware, ware, x, z, ry, w: 1.5, d: 0.5, h: 1.5 });
  return [
    shelf('s1', 'apple', x0 + 1.0, z0 + 0.3, 0), shelf('s2', 'bread', x0 + 2.7, z0 + 0.3, 0), shelf('s3', 'cheese', x0 + 4.4, z0 + 0.3, 0),
    shelf('s4', 'milk', x0 + 6.1, z0 + 0.3, 0), shelf('s5', 'carrots', x0 + 7.8, z0 + 0.3, 0), shelf('s6', 'cake', x0 + 9.5, z0 + 0.3, 0),
    shelf('s7', 'flowers', x0 + 0.3, mid, P / 2), shelf('s8', 'mug', x1 - 0.3, mid - 0.4, -P / 2), shelf('s9', 'book', x1 - 0.3, mid + 1.4, -P / 2),
    { id: 'checkout', type: 'checkout', name: 'Counter', x: x0 + 3.0, z: mid + 0.6, ry: 0, w: 2.2, d: 0.7, h: 1.0 },
    light,
  ];
}
/** Where people inside stand or sit: x, z, facing, and whether seated or lying down. Staff first. */
export function insideSpots(b: NonNullable<Entity['building']>): { staff: number[][]; guests: number[][]; beds: number[][] } {
  const r = roomOf(b), mid = (r.z0 + r.z1) / 2;
  if (b.type === 'cafe') return { staff: [[-2.4, mid - 1.5, 0], [0.4, mid - 1.5, 0], [-1, mid - 1.6, 0]], guests: [[r.x0 + 0.42, r.z1 - 1.1, 1.57, 1], [r.x0 + 1.98, r.z1 - 1.1, -1.57, 1], [r.x1 - 0.42, r.z1 - 1.1, -1.57, 1], [2.9, mid, 3.0]], beds: [] };
  if (b.type === 'grocery') return { staff: [[r.x0 + 3, mid - 0.2, 0], [r.x0 + 5.2, r.z0 + 1.2, 3.1]], guests: [[r.x0 + 1.4, r.z0 + 1.3, 3.1], [r.x1 - 1.3, mid, 1.57], [r.x0 + 7.5, r.z0 + 1.4, 3.1], [2, mid + 1, 2]], beds: [] };
  return { staff: [], guests: [[r.x1 - 1.5, r.z1 - 0.62, Math.PI, 1], [r.x0 + 0.65, mid + 0.75, 1.57, 1], [r.x0 + 2.62, mid + 0.75, -1.57, 1], [r.x0 + 2, r.z0 + 1.1, 3.1], [0.6, mid - 0.4, 0.4], [r.x1 - 0.7, r.z1 - 0.62, Math.PI, 1]], beds: [[r.x1 - 1.2, r.z0 + 2.0, 0, 2], [r.x1 - 0.5, r.z0 + 2.0, 0, 2]] };
}
