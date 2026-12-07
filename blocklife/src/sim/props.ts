// Furniture and gadgets. Each prop is a little box model with a footprint in cells (half blocks),
// a role the town simulation understands, optional power use and an activity for Use.
// Model space: x = right (0..w), y = up (0..h), z = depth (0..d); the front is at z = d.
import type { BoxSpec } from '../engine/boxgeo';

export type PropTab = 'home' | 'work' | 'power';

export type Role =
  | 'bed'
  | 'toilet'
  | 'fridge'
  | 'stove'
  | 'shower'
  | 'sofa'
  | 'tv'
  | 'table'
  | 'chair'
  | 'decor'
  | 'desk'
  | 'counter'
  | 'shelf'
  | 'cafe'
  | 'cafetable'
  | 'bench'
  | 'arcade'
  | 'server'
  | 'solar'
  | 'wind'
  | 'generator';

/** Player needs: energy, hunger, fun, hygiene. */
export type Needs = [number, number, number, number];

export interface Activity {
  label: string;
  secs: number;
  /** Need changes when finished. */
  needs?: Partial<Record<'energy' | 'hunger' | 'fun' | 'hygiene', number>>;
  /** Money earned (work) or spent (buying a coffee) when finished. */
  money?: number;
  /** Clock speed-up while doing it (sleeping skips the night). */
  timeScale?: number;
}

export interface PropDef {
  id: string;
  name: string;
  tab: PropTab;
  desc: string;
  price: number;
  tier: number;
  size: [number, number, number];
  role: Role;
  /** + makes power, - uses it (⚡). */
  power?: number;
  /** Residents housed (beds) or jobs offered (desks, counters). */
  beds?: number;
  jobs?: number;
  /** Home comfort points (decor, sofa, shower…). */
  comfort?: number;
  use?: Activity;
  boxes: BoxSpec[];
}

const b = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, emissive = false): BoxSpec => ({
  x,
  y,
  z,
  w,
  h,
  d,
  color,
  emissive,
});

const WOOD = 0xc99b5f;
const DARKWOOD = 0x8a5a36;
const WHITE = 0xf4f4f0;
const GREY = 0x9aa3ad;
const DARK = 0x2f3542;
const METAL = 0xb7c0ca;
const SCREEN = 0x7fc8ff;

function legs(w: number, d: number, h: number, t: number, color: number): BoxSpec[] {
  const i = 0.08;
  return [
    b(i, 0, i, t, h, t, color),
    b(w - i - t, 0, i, t, h, t, color),
    b(i, 0, d - i - t, t, h, t, color),
    b(w - i - t, 0, d - i - t, t, h, t, color),
  ];
}

export const PROPS: PropDef[] = [
  // ---------------- home ----------------
  {
    id: 'bed',
    name: 'Bed',
    tab: 'home',
    desc: 'Sleep here. In a home it houses one resident.',
    price: 30,
    tier: 0,
    size: [3, 2, 5],
    role: 'bed',
    beds: 1,
    use: { label: 'Sleep', secs: 4, needs: { energy: 85 }, timeScale: 30 },
    boxes: [
      b(0, 0, 0, 3, 0.55, 5, DARKWOOD),
      b(0.12, 0.55, 0.15, 2.76, 0.45, 4.75, WHITE),
      b(0.08, 0.62, 1.7, 2.84, 0.45, 3.25, 0x5aa0e6),
      b(0.45, 1.0, 0.35, 2.1, 0.32, 1.0, 0xffffff),
      b(0, 0, 0, 3, 1.85, 0.3, DARKWOOD),
    ],
  },
  {
    id: 'bed2',
    name: 'Double Bed',
    tab: 'home',
    desc: 'Houses two residents.',
    price: 55,
    tier: 1,
    size: [4, 2, 5],
    role: 'bed',
    beds: 2,
    comfort: 1,
    use: { label: 'Sleep', secs: 4, needs: { energy: 95 }, timeScale: 30 },
    boxes: [
      b(0, 0, 0, 4, 0.55, 5, DARKWOOD),
      b(0.12, 0.55, 0.15, 3.76, 0.45, 4.75, WHITE),
      b(0.08, 0.62, 1.7, 3.84, 0.45, 3.25, 0xe57373),
      b(0.3, 1.0, 0.35, 1.6, 0.32, 1.0, 0xffffff),
      b(2.1, 1.0, 0.35, 1.6, 0.32, 1.0, 0xffffff),
      b(0, 0, 0, 4, 1.9, 0.3, DARKWOOD),
    ],
  },
  {
    id: 'toilet',
    name: 'Toilet',
    tab: 'home',
    desc: 'Every home needs one.',
    price: 20,
    tier: 0,
    size: [2, 2, 2],
    role: 'toilet',
    use: { label: 'Use toilet', secs: 2, needs: { hygiene: 25 } },
    boxes: [b(0.55, 0, 0.55, 0.9, 0.75, 1.1, WHITE), b(0.4, 0.75, 0.6, 1.2, 0.22, 1.3, WHITE), b(0.45, 0.75, 0, 1.1, 1.15, 0.5, WHITE)],
  },
  {
    id: 'fridge',
    name: 'Fridge',
    tab: 'home',
    desc: 'Food for a home (or a stove). Grab a snack.',
    price: 35,
    tier: 0,
    size: [2, 4, 2],
    role: 'fridge',
    power: -1,
    use: { label: 'Eat a snack', secs: 3, needs: { hunger: 45 } },
    boxes: [
      b(0.05, 0, 0.05, 1.9, 3.8, 1.8, WHITE),
      b(0.05, 2.5, 1.85, 1.9, 0.06, 0.05, GREY),
      b(1.6, 2.75, 1.85, 0.14, 0.8, 0.14, GREY),
      b(1.6, 1.2, 1.85, 0.14, 0.9, 0.14, GREY),
    ],
  },
  {
    id: 'stove',
    name: 'Stove',
    tab: 'home',
    desc: 'Cook a proper meal. Counts as a kitchen.',
    price: 30,
    tier: 0,
    size: [2, 2, 2],
    role: 'stove',
    power: -1,
    comfort: 1,
    use: { label: 'Cook a meal', secs: 4, needs: { hunger: 75 } },
    boxes: [
      b(0.05, 0, 0.05, 1.9, 1.8, 1.85, 0xdfe4ea),
      b(0.05, 1.8, 0.05, 1.9, 0.1, 1.85, DARK),
      b(0.3, 1.9, 0.3, 0.5, 0.05, 0.5, 0x555b66),
      b(1.2, 1.9, 1.0, 0.5, 0.05, 0.5, 0x555b66),
      b(0.3, 0.35, 1.9, 1.4, 0.9, 0.05, DARK),
    ],
  },
  {
    id: 'shower',
    name: 'Shower',
    tab: 'home',
    desc: 'Get squeaky clean. Comfort for a home.',
    price: 40,
    tier: 1,
    size: [2, 5, 2],
    role: 'shower',
    comfort: 2,
    use: { label: 'Shower', secs: 3, needs: { hygiene: 80 } },
    boxes: [
      b(0, 0, 0, 2, 0.2, 2, WHITE),
      b(0, 0.2, 0, 2, 4.4, 0.12, 0xe4eef0),
      b(0, 0.2, 0.12, 0.08, 4.4, 1.88, 0xc4ecfa),
      b(1.92, 0.2, 0.12, 0.08, 4.4, 1.88, 0xc4ecfa),
      b(0.08, 0.2, 1.92, 1.84, 4.4, 0.08, 0xc4ecfa),
      b(0.8, 3.8, 0.12, 0.4, 0.15, 0.6, METAL),
    ],
  },
  {
    id: 'sofa',
    name: 'Sofa',
    tab: 'home',
    desc: 'Relax. Comfort and fun at home.',
    price: 35,
    tier: 0,
    size: [4, 2, 2],
    role: 'sofa',
    comfort: 2,
    use: { label: 'Relax', secs: 3, needs: { fun: 30, energy: 8 } },
    boxes: [
      b(0, 0, 0.1, 4, 0.9, 1.9, 0x4c86e2),
      b(0, 0.9, 0.1, 4, 1.0, 0.55, 0x3f74c8),
      b(0, 0.9, 0.1, 0.45, 0.55, 1.9, 0x3f74c8),
      b(3.55, 0.9, 0.1, 0.45, 0.55, 1.9, 0x3f74c8),
    ],
  },
  {
    id: 'tv',
    name: 'TV',
    tab: 'home',
    desc: 'Watch a show. Fun at home.',
    price: 45,
    tier: 1,
    size: [4, 3, 1],
    role: 'tv',
    power: -1,
    comfort: 2,
    use: { label: 'Watch TV', secs: 3, needs: { fun: 45 } },
    boxes: [b(1.2, 0, 0.2, 1.6, 0.75, 0.6, DARKWOOD), b(0, 0.75, 0.3, 4, 2.1, 0.35, DARK), b(0.15, 0.9, 0.65, 3.7, 1.8, 0.03, SCREEN, true)],
  },
  {
    id: 'table',
    name: 'Table',
    tab: 'home',
    desc: 'A dining table.',
    price: 15,
    tier: 0,
    size: [3, 2, 3],
    role: 'table',
    comfort: 1,
    boxes: [b(0, 1.4, 0, 3, 0.2, 3, WOOD), ...legs(3, 3, 1.4, 0.25, DARKWOOD)],
  },
  {
    id: 'chair',
    name: 'Chair',
    tab: 'home',
    desc: 'Have a seat.',
    price: 8,
    tier: 0,
    size: [1, 2, 1],
    role: 'chair',
    boxes: [b(0.05, 0.8, 0.05, 0.9, 0.15, 0.9, WOOD), ...legs(1, 1, 0.8, 0.14, DARKWOOD), b(0.05, 0.95, 0.02, 0.9, 1.0, 0.14, WOOD)],
  },
  {
    id: 'lamp',
    name: 'Floor Lamp',
    tab: 'home',
    desc: 'Cosy light. Comfort for a home.',
    price: 12,
    tier: 0,
    size: [1, 4, 1],
    role: 'decor',
    comfort: 1,
    boxes: [b(0.25, 0, 0.25, 0.5, 0.1, 0.5, DARK), b(0.43, 0.1, 0.43, 0.14, 2.9, 0.14, DARK), b(0.1, 3.0, 0.1, 0.8, 0.8, 0.8, 0xfff0b0, true)],
  },
  {
    id: 'plant',
    name: 'House Plant',
    tab: 'home',
    desc: 'A bit of green. Comfort for a home.',
    price: 8,
    tier: 0,
    size: [1, 2, 1],
    role: 'decor',
    comfort: 1,
    boxes: [b(0.2, 0, 0.2, 0.6, 0.6, 0.6, 0xc0703f), b(0.05, 0.6, 0.05, 0.9, 0.85, 0.9, 0x4caf50), b(0.25, 1.4, 0.25, 0.5, 0.5, 0.5, 0x5fc35f)],
  },
  {
    id: 'bookshelf',
    name: 'Bookshelf',
    tab: 'home',
    desc: 'Full of stories. Comfort for a home.',
    price: 25,
    tier: 1,
    size: [3, 4, 1],
    role: 'decor',
    comfort: 2,
    use: { label: 'Read a book', secs: 3, needs: { fun: 25 } },
    boxes: [
      b(0, 0, 0, 3, 3.8, 0.9, DARKWOOD),
      b(0.15, 0.3, 0.6, 0.35, 0.9, 0.32, 0xe45a50),
      b(0.55, 0.3, 0.6, 0.3, 0.8, 0.32, 0x4c86e2),
      b(0.9, 0.3, 0.6, 0.4, 0.95, 0.32, 0xffc83d),
      b(1.5, 0.3, 0.6, 0.3, 0.85, 0.32, 0x86dcbc),
      b(0.3, 1.6, 0.6, 0.4, 0.9, 0.32, 0x9b8cff),
      b(0.8, 1.6, 0.6, 0.35, 0.8, 0.32, 0xe45a50),
      b(1.9, 1.6, 0.6, 0.45, 0.9, 0.32, 0x4c86e2),
      b(0.5, 2.8, 0.6, 0.5, 0.8, 0.32, 0x86dcbc),
      b(1.7, 2.8, 0.6, 0.6, 0.75, 0.32, 0xffc83d),
    ],
  },
  {
    id: 'hottub',
    name: 'Hot Tub',
    tab: 'home',
    desc: 'Luxury. Big comfort, fun and clean.',
    price: 260,
    tier: 3,
    size: [4, 2, 4],
    role: 'shower',
    power: -2,
    comfort: 5,
    use: { label: 'Soak', secs: 4, needs: { fun: 50, hygiene: 60 } },
    boxes: [b(0, 0, 0, 4, 1.4, 4, DARKWOOD), b(0.35, 1.25, 0.35, 3.3, 0.1, 3.3, 0x5fd0f0, true)],
  },
  // ---------------- work ----------------
  {
    id: 'desk',
    name: 'Computer Desk',
    tab: 'work',
    desc: 'Work here for money. In an office it is one job.',
    price: 60,
    tier: 0,
    size: [3, 3, 2],
    role: 'desk',
    power: -2,
    jobs: 1,
    use: { label: 'Work an hour', secs: 3, money: 12, needs: { energy: -10, fun: -6 }, timeScale: 7 },
    boxes: [
      b(0, 1.4, 0, 3, 0.15, 2, WOOD),
      ...legs(3, 2, 1.4, 0.2, DARKWOOD),
      b(0.95, 1.55, 0.25, 1.1, 0.95, 0.14, DARK),
      b(1.05, 1.65, 0.39, 0.9, 0.75, 0.02, SCREEN, true),
      b(1.35, 1.55, 0.1, 0.3, 0.15, 0.3, DARK),
      b(0.9, 1.55, 1.05, 1.2, 0.06, 0.45, 0xdfe4ea),
    ],
  },
  {
    id: 'counter',
    name: 'Shop Counter',
    tab: 'work',
    desc: 'With a shelf, makes a shop. Two jobs.',
    price: 45,
    tier: 0,
    size: [3, 2, 2],
    role: 'counter',
    power: -1,
    jobs: 2,
    boxes: [
      b(0, 0, 0, 3, 1.7, 2, 0xe45a50),
      b(0, 1.7, 0, 3, 0.15, 2, WHITE),
      b(1.8, 1.85, 0.4, 0.9, 0.45, 0.8, DARK),
      b(1.9, 2.3, 0.55, 0.7, 0.3, 0.05, SCREEN, true),
    ],
  },
  {
    id: 'shelf',
    name: 'Shop Shelf',
    tab: 'work',
    desc: 'Goods to sell. A shop needs one.',
    price: 25,
    tier: 0,
    size: [3, 4, 1],
    role: 'shelf',
    boxes: [
      b(0, 0, 0, 3, 3.6, 0.9, METAL),
      b(0.15, 0.4, 0.55, 0.8, 0.7, 0.35, 0xffc83d),
      b(1.1, 0.4, 0.55, 0.7, 0.6, 0.35, 0x86dcbc),
      b(2.0, 0.4, 0.55, 0.85, 0.75, 0.35, 0xe45a50),
      b(0.2, 1.6, 0.55, 0.9, 0.65, 0.35, 0x4c86e2),
      b(1.3, 1.6, 0.55, 1.4, 0.55, 0.35, 0xffffff),
      b(0.3, 2.7, 0.55, 1.1, 0.6, 0.35, 0x9b8cff),
      b(1.6, 2.7, 0.55, 1.1, 0.7, 0.35, 0xffc83d),
    ],
  },
  {
    id: 'cafe',
    name: 'Café Counter',
    tab: 'work',
    desc: 'With a café table, makes a café: fun for the town. Two jobs.',
    price: 70,
    tier: 1,
    size: [3, 3, 2],
    role: 'cafe',
    power: -2,
    jobs: 2,
    use: { label: 'Buy a coffee ($4)', secs: 2, money: -4, needs: { energy: 25, hunger: 10 } },
    boxes: [
      b(0, 0, 0, 3, 1.7, 2, WOOD),
      b(0, 1.7, 0, 3, 0.15, 2, DARK),
      b(0.3, 1.85, 0.25, 0.85, 1.0, 0.8, METAL),
      b(0.4, 2.55, 1.05, 0.65, 0.15, 0.05, 0xe45a50, true),
      b(1.8, 1.85, 0.6, 0.3, 0.35, 0.3, WHITE),
      b(2.3, 1.85, 0.9, 0.3, 0.35, 0.3, WHITE),
    ],
  },
  {
    id: 'cafetable',
    name: 'Café Table',
    tab: 'work',
    desc: 'Seats for a café.',
    price: 25,
    tier: 1,
    size: [2, 2, 2],
    role: 'cafetable',
    boxes: [b(0.1, 1.3, 0.1, 1.8, 0.15, 1.8, WHITE), b(0.85, 0.1, 0.85, 0.3, 1.2, 0.3, DARK), b(0.5, 0, 0.5, 1, 0.1, 1, DARK)],
  },
  {
    id: 'bench',
    name: 'Park Bench',
    tab: 'work',
    desc: 'Near trees it makes a park: fun for the town.',
    price: 20,
    tier: 0,
    size: [3, 2, 1],
    role: 'bench',
    use: { label: 'Rest', secs: 3, needs: { fun: 15, energy: 5 } },
    boxes: [
      b(0, 0.8, 0.1, 3, 0.15, 0.85, WOOD),
      b(0, 0.95, 0, 3, 0.8, 0.15, WOOD),
      b(0.15, 0, 0.3, 0.15, 0.8, 0.5, DARK),
      b(2.7, 0, 0.3, 0.15, 0.8, 0.5, DARK),
    ],
  },
  {
    id: 'arcade',
    name: 'Arcade Machine',
    tab: 'work',
    desc: 'Fun for the town (and for you).',
    price: 90,
    tier: 2,
    size: [2, 4, 2],
    role: 'arcade',
    power: -2,
    jobs: 1,
    use: { label: 'Play', secs: 3, money: -2, needs: { fun: 60 } },
    boxes: [
      b(0.05, 0, 0.1, 1.9, 3.7, 1.5, 0x7a5cff),
      b(0.25, 2.0, 1.6, 1.5, 1.2, 0.04, 0x9bffcf, true),
      b(0.05, 1.3, 1.6, 1.9, 0.5, 0.35, DARK),
      b(0.05, 3.3, 1.6, 1.9, 0.4, 0.04, 0xffc83d, true),
    ],
  },
  {
    id: 'server',
    name: 'Server Rack',
    tab: 'work',
    desc: 'Earns $30 a day while powered. Needs 6⚡.',
    price: 150,
    tier: 2,
    size: [2, 4, 2],
    role: 'server',
    power: -6,
    boxes: [
      b(0.05, 0, 0.05, 1.9, 3.8, 1.9, DARK),
      b(0.2, 0.4, 1.95, 1.6, 0.08, 0.02, 0x6fdcbf, true),
      b(0.2, 1.1, 1.95, 1.6, 0.08, 0.02, 0x6fdcbf, true),
      b(0.2, 1.8, 1.95, 1.6, 0.08, 0.02, 0x3fa7ff, true),
      b(0.2, 2.5, 1.95, 1.6, 0.08, 0.02, 0x6fdcbf, true),
      b(0.2, 3.2, 1.95, 1.6, 0.08, 0.02, 0xffc83d, true),
    ],
  },
  {
    id: 'statue',
    name: 'Golden Statue',
    tab: 'work',
    desc: 'A landmark. Makes everyone nearby happier.',
    price: 400,
    tier: 3,
    size: [2, 6, 2],
    role: 'decor',
    comfort: 3,
    boxes: [
      b(0, 0, 0, 2, 1.2, 2, 0xdfe4ea),
      b(0.6, 1.2, 0.7, 0.8, 1.6, 0.6, 0xf4c83f),
      b(0.65, 2.8, 0.7, 0.7, 1.4, 0.6, 0xf4c83f),
      b(0.75, 4.2, 0.75, 0.5, 0.6, 0.5, 0xf4c83f),
      b(1.35, 3.6, 0.85, 0.25, 1.6, 0.3, 0xf4c83f),
    ],
  },
  // ---------------- power ----------------
  {
    id: 'solar',
    name: 'Solar Panel',
    tab: 'power',
    desc: 'Makes 8⚡ in daylight, nothing at night.',
    price: 70,
    tier: 0,
    size: [3, 1, 3],
    role: 'solar',
    power: 8,
    boxes: [b(1.3, 0, 1.3, 0.4, 0.5, 0.4, GREY), b(0, 0.5, 0, 3, 0.15, 3, 0x2a4f8f), b(0, 0.66, 1.45, 3, 0.02, 0.1, 0x9fb7d9), b(1.45, 0.66, 0, 0.1, 0.02, 3, 0x9fb7d9)],
  },
  {
    id: 'generator',
    name: 'Generator',
    tab: 'power',
    desc: 'Steady 12⚡ day and night. Fuel costs $6 a day.',
    price: 90,
    tier: 0,
    size: [3, 2, 2],
    role: 'generator',
    power: 12,
    boxes: [
      b(0, 0, 0.1, 3, 1.6, 1.8, 0xffc83d),
      b(0.3, 0.3, 1.9, 1.4, 0.9, 0.04, DARK),
      b(2.2, 1.6, 0.6, 0.3, 0.5, 0.3, GREY),
      b(0, 1.6, 0.1, 3, 0.12, 1.8, 0xe0a91c),
    ],
  },
  {
    id: 'wind',
    name: 'Wind Turbine',
    tab: 'power',
    desc: 'Makes 5–11⚡ day and night, depending on the wind.',
    price: 120,
    tier: 1,
    size: [1, 12, 1],
    role: 'wind',
    power: 8,
    boxes: [
      b(0.3, 0, 0.3, 0.4, 10.8, 0.4, WHITE),
      b(0.2, 10.6, 0.1, 0.6, 0.6, 0.95, WHITE),
      b(0.42, 11.0, 1.05, 0.16, 3.6, 0.1, WHITE),
      b(0.42, 7.4, 1.05, 0.16, 3.6, 0.1, WHITE),
      b(-3.1, 10.82, 1.05, 3.6, 0.16, 0.1, WHITE),
      b(0.58, 10.82, 1.05, 3.6, 0.16, 0.1, WHITE),
    ],
  },
];

export const PROP_BY_ID = new Map(PROPS.map((p) => [p.id, p]));

/** Footprint size (x, z) after turning to facing f. */
export function footprint(def: PropDef, f: number): [number, number] {
  return f & 1 ? [def.size[2], def.size[0]] : [def.size[0], def.size[2]];
}

/** The model's boxes turned to facing f, with the footprint's min corner at the origin. */
export function rotatedBoxes(def: PropDef, f: number): BoxSpec[] {
  const [w, , d] = def.size;
  return def.boxes.map((bx) => {
    const r = { ...bx };
    if (f === 1) {
      r.x = bx.z;
      r.z = w - bx.x - bx.w;
      r.w = bx.d;
      r.d = bx.w;
    } else if (f === 2) {
      r.x = w - bx.x - bx.w;
      r.z = d - bx.z - bx.d;
    } else if (f === 3) {
      r.x = d - bx.z - bx.d;
      r.z = bx.x;
      r.w = bx.d;
      r.d = bx.w;
    }
    return r;
  });
}
