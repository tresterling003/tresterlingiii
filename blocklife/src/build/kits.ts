// Build Kits: whole walls, rooms and houses placed in one tap.
// Kit space: x = right, y = up, z = forward (away from the player). (0,0,0) is the anchor cell,
// the empty cell in front of the face you aim at.
import { B, BLOCKS, VOXEL_PRICE } from '../world/blocks';

/** Kit cell marker meaning "clear to air" (door openings, room interiors). */
export const CARVE = 255;

export interface KitCell {
  x: number;
  y: number;
  z: number;
  b: number;
}

export interface KitDef {
  id: string;
  name: string;
  tier: number;
  desc: string;
  usesMaterial: boolean;
  defaultMat: number;
  /** Height for stackable kits (tower floors snap on top of each other). */
  stack?: number;
  build(set: (x: number, y: number, z: number, b: number) => void, mat: number): void;
}

const box = (
  set: (x: number, y: number, z: number, b: number) => void,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  b: number,
) => {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) set(x, y, z, b);
};

/** Hollow walls with carved interior. Outer box x0..x1, z0..z1, height h starting at y 0. */
function walls(set: (x: number, y: number, z: number, b: number) => void, x0: number, z0: number, x1: number, z1: number, h: number, mat: number) {
  box(set, x0 + 1, 0, z0 + 1, x1 - 1, h - 1, z1 - 1, CARVE);
  for (let y = 0; y < h; y++) {
    for (let x = x0; x <= x1; x++) {
      set(x, y, z0, mat);
      set(x, y, z1, mat);
    }
    for (let z = z0; z <= z1; z++) {
      set(x0, y, z, mat);
      set(x1, y, z, mat);
    }
  }
}

/** A contrasting trim block for frames, sills and lintels. */
export function trimOf(mat: number): number {
  switch (mat) {
    case B.PLANKS:
      return B.LOG;
    case B.BRICK:
    case B.TILE:
    case B.RED:
    case B.BLUE:
    case B.MINT:
      return B.PLASTER;
    case B.CONCRETE:
    case B.GLASS:
      return B.METAL;
    case B.METAL:
      return B.CONCRETE;
    default:
      return B.PLANKS;
  }
}

type Set = (x: number, y: number, z: number, b: number) => void;

/** Window opening in a wall that runs along x at depth z: glass with a sill and lintel. */
function windowX(set: Set, x0: number, x1: number, z: number, trim: number, sillOut: number) {
  box(set, x0, 2, z, x1, 4, z, B.GLASS);
  box(set, x0 - 1, 1, z, x1 + 1, 1, z, trim);
  box(set, x0 - 1, 5, z, x1 + 1, 5, z, trim);
  if (sillOut) box(set, x0, 1, z + sillOut, x1, 1, z + sillOut, trim);
}

/** Window opening in a wall that runs along z at x. */
function windowZ(set: Set, z0: number, z1: number, x: number, trim: number) {
  box(set, x, 2, z0, x, 4, z1, B.GLASS);
  box(set, x, 1, z0 - 1, x, 1, z1 + 1, trim);
  box(set, x, 5, z0 - 1, x, 5, z1 + 1, trim);
}

/** Doorway (2 wide, 5 tall) with a frame, in a wall along x at depth z. */
function doorX(set: Set, x0: number, z: number, trim: number) {
  box(set, x0 - 1, 0, z, x0 - 1, 5, z, trim);
  box(set, x0 + 2, 0, z, x0 + 2, 5, z, trim);
  box(set, x0, 5, z, x0 + 1, 5, z, trim);
  box(set, x0, 0, z, x0 + 1, 4, z, CARVE);
}

// Kits are sized for half-size blocks: walls are 6 blocks (3 m) tall, doors 2×5 (1 m × 2.5 m).
export const KITS: KitDef[] = [
  {
    id: 'wall',
    name: 'Wall',
    tier: 0,
    desc: '10 × 6 blocks',
    usesMaterial: true,
    defaultMat: B.PLANKS,
    build: (set, m) => box(set, -5, 0, 0, 4, 5, 0, m),
  },
  {
    id: 'window',
    name: 'Window Wall',
    tier: 0,
    desc: 'Wall with a framed window and sill',
    usesMaterial: true,
    defaultMat: B.PLANKS,
    build: (set, m) => {
      box(set, -5, 0, 0, 4, 5, 0, m);
      windowX(set, -3, 2, 0, trimOf(m), -1);
    },
  },
  {
    id: 'door',
    name: 'Door Wall',
    tier: 0,
    desc: 'Wall with a framed doorway',
    usesMaterial: true,
    defaultMat: B.PLANKS,
    build: (set, m) => {
      box(set, -5, 0, 0, 4, 5, 0, m);
      doorX(set, -1, 0, trimOf(m));
    },
  },
  {
    id: 'pillar',
    name: 'Column',
    tier: 0,
    desc: '3 m column with base and cap',
    usesMaterial: true,
    defaultMat: B.PLASTER,
    build: (set, m) => {
      box(set, -1, 0, -1, 1, 0, 1, m);
      box(set, 0, 1, 0, 0, 4, 0, m);
      box(set, -1, 5, -1, 1, 5, 1, m);
    },
  },
  {
    id: 'floor',
    name: 'Floor',
    tier: 0,
    desc: '10 × 10 floor in front of you',
    usesMaterial: true,
    defaultMat: B.PLANKS,
    build: (set, m) => box(set, -5, 0, 0, 4, 0, 9, m),
  },
  {
    id: 'stairs',
    name: 'Stairs',
    tier: 0,
    desc: '6 steps up one storey, 4 wide',
    usesMaterial: true,
    defaultMat: B.PLANKS,
    build: (set, m) => {
      for (let i = 0; i < 6; i++) {
        box(set, -2, 0, i, 1, i, i, m);
        box(set, -2, i + 1, i, 1, i + 5, i, CARVE);
      }
    },
  },
  {
    id: 'flatroof',
    name: 'Flat Roof',
    tier: 0,
    desc: '14 × 14 roof with a low rim',
    usesMaterial: true,
    defaultMat: B.CONCRETE,
    build: (set, m) => {
      box(set, -7, 0, 0, 6, 0, 13, m);
      box(set, -7, 1, 0, 6, 1, 0, m);
      box(set, -7, 1, 13, 6, 1, 13, m);
      box(set, -7, 1, 0, -7, 1, 13, m);
      box(set, 6, 1, 0, 6, 1, 13, m);
    },
  },
  {
    id: 'fence',
    name: 'Picket Fence',
    tier: 0,
    desc: '5 m white picket fence',
    usesMaterial: false,
    defaultMat: B.PLASTER,
    build: (set) => {
      box(set, -5, 1, 0, 4, 1, 0, B.PLASTER);
      for (let x = -5; x <= 4; x += 2) box(set, x, 0, 0, x, 2, 0, B.PLASTER);
      box(set, -5, 0, 0, -5, 2, 0, B.PLANKS);
      box(set, 4, 0, 0, 4, 2, 0, B.PLANKS);
    },
  },
  {
    id: 'peakroof',
    name: 'Peaked Roof',
    tier: 1,
    desc: '7 m gable roof with eaves',
    usesMaterial: true,
    defaultMat: B.PLASTER,
    build: (set, m) => {
      for (let i = 0; i <= 6; i++) {
        const xl = -7 + i;
        const xr = 6 - i;
        for (let z = -1; z <= 14; z++) {
          set(xl, i, z, B.ROOF);
          set(xr, i, z, B.ROOF);
        }
        for (let x = xl + 1; x < xr; x++) {
          set(x, i, 0, m);
          set(x, i, 13, m);
        }
      }
    },
  },
  {
    id: 'room',
    name: 'Full Room',
    tier: 0,
    desc: '6 × 6 m with door, windows and roof',
    usesMaterial: true,
    defaultMat: B.PLASTER,
    build: (set, m) => {
      const t = trimOf(m);
      box(set, -5, -1, 0, 6, -1, 11, B.PLANKS);
      walls(set, -5, 0, 6, 11, 6, m);
      doorX(set, 0, 0, t);
      windowZ(set, 4, 7, -5, t);
      windowZ(set, 4, 7, 6, t);
      windowX(set, -2, 3, 11, t, 0);
      box(set, -6, 6, -1, 7, 6, 12, B.ROOF);
      set(0, 5, 5, B.LAMP);
      set(1, 5, 6, B.LAMP);
    },
  },
  {
    id: 'house',
    name: 'Full House',
    tier: 1,
    desc: '8 × 8 m house: porch, chimney, peaked roof',
    usesMaterial: true,
    defaultMat: B.BRICK,
    build: (set, m) => {
      const t = trimOf(m);
      box(set, -7, -1, 0, 8, -1, 15, B.PLANKS);
      walls(set, -7, 0, 8, 15, 7, m);
      doorX(set, 0, 0, t);
      windowX(set, -5, -2, 0, t, -1);
      windowX(set, 3, 6, 0, t, -1);
      windowZ(set, 3, 6, -7, t);
      windowZ(set, 9, 12, -7, t);
      windowZ(set, 3, 6, 8, t);
      windowZ(set, 9, 12, 8, t);
      windowX(set, -4, -1, 15, t, 0);
      windowX(set, 2, 5, 15, t, 0);
      // ceiling, then the roof (ridge runs front to back) with eaves
      box(set, -7, 7, 0, 8, 7, 15, B.PLANKS);
      for (let i = 0; i <= 8; i++) {
        const xl = -8 + i;
        const xr = 9 - i;
        for (let z = -1; z <= 16; z++) {
          set(xl, 7 + i, z, B.ROOF);
          set(xr, 7 + i, z, B.ROOF);
        }
        for (let x = xl + 1; x < xr; x++) {
          set(x, 7 + i, 0, m);
          set(x, 7 + i, 15, m);
        }
      }
      // porch canopy + lamp by the door
      box(set, -2, 6, -2, 3, 6, -1, B.ROOF);
      set(3, 4, -1, B.LAMP);
      // chimney
      box(set, 5, 8, 11, 6, 16, 12, B.BRICK);
      // ceiling lights
      set(-3, 6, 7, B.LAMP);
      set(4, 6, 7, B.LAMP);
    },
  },
  {
    id: 'road',
    name: 'Road Tile',
    tier: 1,
    desc: '5.5 m road set into the ground',
    usesMaterial: false,
    defaultMat: B.ASPHALT,
    build: (set) => {
      box(set, -5, -1, 0, 5, -1, 11, B.ASPHALT);
      box(set, -5, -1, 0, -5, -1, 11, B.SIDEWALK);
      box(set, 5, -1, 0, 5, -1, 11, B.SIDEWALK);
      for (let z = 0; z <= 11; z++) if ((z & 3) < 2) set(0, -1, z, B.ROADLINE);
    },
  },
  {
    id: 'pool',
    name: 'Pool',
    tier: 2,
    desc: '6 × 5 m pool with steps',
    usesMaterial: false,
    defaultMat: B.TILE,
    build: (set) => {
      box(set, -5, -5, 0, 6, -1, 9, B.TILE);
      box(set, -4, -4, 1, 5, -1, 8, B.WATER);
      // steps down at the near end
      box(set, -4, -4, 1, -1, -3, 1, B.TILE);
      box(set, -4, -4, 2, -1, -4, 2, B.TILE);
    },
  },
  {
    id: 'tree',
    name: 'Tree',
    tier: 0,
    desc: 'A round leafy tree',
    usesMaterial: false,
    defaultMat: B.LOG,
    build: (set) => {
      for (let dy = -3; dy <= 3; dy++)
        for (let dz = -4; dz <= 4; dz++)
          for (let dx = -4; dx <= 4; dx++) {
            const e = (dx * dx) / 13 + (dy * dy) / 8 + (dz * dz) / 13;
            const j = (((dx * 73856093) ^ (dy * 19349663) ^ (dz * 83492791)) & 7) / 7 - 0.5;
            if (e < 1 + j * 0.3) set(dx, 9 + dy, dz + 4, B.LEAVES);
          }
      for (let y = 0; y < 9; y++) set(0, y, 4, B.LOG);
      set(1, 6, 4, B.LOG);
      set(-1, 7, 4, B.LOG);
    },
  },
  {
    id: 'tower',
    name: 'Tower Floor',
    tier: 2,
    desc: 'Glass skyscraper level (8 × 8 × 4 m). Aim at the top of one to stack.',
    usesMaterial: false,
    defaultMat: B.GLASS,
    stack: 8,
    build: (set) => {
      box(set, -7, 0, 0, 8, 0, 15, B.CONCRETE);
      box(set, -6, 1, 1, 7, 7, 14, CARVE);
      for (let y = 1; y <= 7; y++) {
        for (let i = -7; i <= 8; i++) {
          const mul = y === 7 ? B.CONCRETE : (i + 7) % 4 === 0 || i === 8 ? B.METAL : B.GLASS;
          set(i, y, 0, mul);
          set(i, y, 15, mul);
        }
        for (let i = 1; i <= 14; i++) {
          const mul = y === 7 ? B.CONCRETE : i % 4 === 0 ? B.METAL : B.GLASS;
          set(-7, y, i, mul);
          set(8, y, i, mul);
        }
      }
      box(set, 0, 1, 0, 1, 5, 0, CARVE);
      set(-2, 6, 7, B.LAMP);
      set(3, 6, 8, B.LAMP);
    },
  },
];

export const KIT_BY_ID = new Map(KITS.map((k) => [k.id, k]));

export interface KitTemplate {
  cells: KitCell[];
  price: number;
  /** Bounds in kit space (inclusive). */
  min: [number, number, number];
  max: [number, number, number];
}

const tmplCache = new Map<string, KitTemplate>();

export function kitTemplate(kit: KitDef, mat: number): KitTemplate {
  const m = kit.usesMaterial ? mat : kit.defaultMat;
  const key = `${kit.id}:${m}`;
  const hit = tmplCache.get(key);
  if (hit) return hit;
  const map = new Map<string, KitCell>();
  kit.build((x, y, z, b) => map.set(`${x},${y},${z}`, { x, y, z, b }), m);
  const cells = [...map.values()];
  let price = 0;
  const min: [number, number, number] = [1e9, 1e9, 1e9];
  const max: [number, number, number] = [-1e9, -1e9, -1e9];
  for (const c of cells) {
    if (c.b !== CARVE) price += BLOCKS[c.b].price * VOXEL_PRICE;
    min[0] = Math.min(min[0], c.x);
    min[1] = Math.min(min[1], c.y);
    min[2] = Math.min(min[2], c.z);
    max[0] = Math.max(max[0], c.x);
    max[1] = Math.max(max[1], c.y);
    max[2] = Math.max(max[2], c.z);
  }
  const t = { cells, price: Math.ceil(price), min, max };
  tmplCache.set(key, t);
  return t;
}

/** Facing 0..3 -> forward vector in (x, z). 0 = -Z, 1 = -X, 2 = +Z, 3 = +X. */
export const FACING_F: [number, number][] = [
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 0],
];

export function facingFromYaw(yaw: number): number {
  const f = Math.round(yaw / (Math.PI / 2));
  return ((f % 4) + 4) % 4;
}

/** Kit-space -> world offset for a facing. */
export function kitToWorld(f: number, x: number, z: number): [number, number] {
  const [fx, fz] = FACING_F[f];
  const rx = -fz;
  const rz = fx;
  return [x * rx + z * fx, x * rz + z * fz];
}
