// Finds buildings ("units") from what the player built: starting at each piece of furniture,
// flood-fill the floor it stands on through cells that have a roof above them. A unit needs
// mostly-walled edges (doorways are fine) and the right furniture to count as a home, shop,
// office or café. Each floor of a tower is its own unit.
import { B, SOLID } from '../world/blocks';
import { WH } from '../world/constants';
import type { PropInst } from './propmgr';
import { PROP_BY_ID, footprint, type Role } from './props';

export type UnitType = 'home' | 'shop' | 'office' | 'cafe' | 'arcade' | 'room';

export interface Unit {
  /** Smallest prop id inside: stable while that prop stays. */
  id: number;
  type: UnitType;
  y: number;
  /** Floor cells, packed as x * 4096 + z. */
  cells: number[];
  area: number;
  cx: number;
  cz: number;
  props: number[];
  enclosed: boolean;
  /** Requirements met and enclosed. */
  valid: boolean;
  missing: string[];
  /** Holds the player's own bed. */
  mine: boolean;
  beds: number;
  jobs: number;
  comfort: number;
  windows: number;
  /** 0..10, homes only. */
  quality: number;
}

export interface ScanWorld {
  getBlock(x: number, y: number, z: number): number;
}

/** Roles that only count inside a building. */
const INDOOR: Set<Role> = new Set([
  'bed',
  'toilet',
  'fridge',
  'stove',
  'shower',
  'sofa',
  'tv',
  'table',
  'chair',
  'decor',
  'desk',
  'counter',
  'shelf',
  'cafe',
  'cafetable',
  'arcade',
]);

const ROOF = 16;
const MAX_AREA = 3000;
const MIN_WALLED = 0.7;

const NB = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function scanUnits(w: ScanWorld, props: Iterable<PropInst>): Unit[] {
  const sorted = [...props].sort((a, b) => a.id - b.id);
  const units: Unit[] = [];
  // floor cell (x, y, z) -> unit
  const owner = new Map<number, Unit>();
  const key = (x: number, y: number, z: number) => (y * 4096 + x) * 4096 + z;
  const roofMemo = new Map<number, boolean>();
  const roofed = (x: number, y: number, z: number): boolean => {
    const k = key(x, y, z);
    let r = roofMemo.get(k);
    if (r === undefined) {
      r = false;
      for (let k2 = 1; k2 <= ROOF && y + k2 < WH; k2++) {
        if (SOLID[w.getBlock(x, y + k2, z)]) {
          r = true;
          break;
        }
      }
      roofMemo.set(k, r);
    }
    return r;
  };
  const passable = (x: number, y: number, z: number) => !SOLID[w.getBlock(x, y, z)] && !SOLID[w.getBlock(x, y + 1, z)];
  const outside = (x: number, y: number, z: number) => passable(x, y, z) && (!SOLID[w.getBlock(x, y - 1, z)] || !roofed(x, y, z));
  const nearOutside = (x: number, y: number, z: number) =>
    outside(x + 1, y, z) || outside(x - 1, y, z) || outside(x, y, z + 1) || outside(x, y, z - 1);

  for (const p of sorted) {
    const def = PROP_BY_ID.get(p.type);
    if (!def || !INDOOR.has(def.role)) continue;
    const existing = owner.get(key(p.x, p.y, p.z));
    if (existing) {
      existing.props.push(p.id);
      continue;
    }
    const y = p.y;
    const u: Unit = {
      id: p.id,
      type: 'room',
      y,
      cells: [],
      area: 0,
      cx: 0,
      cz: 0,
      props: [p.id],
      enclosed: false,
      valid: false,
      missing: [],
      mine: false,
      beds: 0,
      jobs: 0,
      comfort: 0,
      windows: 0,
      quality: 0,
    };
    units.push(u);
    // Flood from the prop's footprint.
    const [W, D] = footprint(def, p.f);
    const queue: number[] = [];
    const seen = new Set<number>();
    for (let z = p.z; z < p.z + D; z++)
      for (let x = p.x; x < p.x + W; x++) {
        const k = key(x, y, z);
        if (!seen.has(k)) {
          seen.add(k);
          queue.push(x, z);
        }
      }
    let walled = 0;
    let open = 0;
    let tooBig = false;
    const roofedStart = roofed(p.x, y, p.z);
    for (let qi = 0; qi < queue.length && !tooBig; qi += 2) {
      const x = queue[qi];
      const z = queue[qi + 1];
      for (const [dx, dz] of NB) {
        const nx = x + dx;
        const nz = z + dz;
        const nk = key(nx, y, nz);
        if (seen.has(nk)) continue;
        if (!passable(nx, y, nz)) {
          walled++;
          const wb = w.getBlock(nx, y + 2, nz);
          if (wb === B.GLASS || w.getBlock(nx, y + 1, nz) === B.GLASS) u.windows++;
          continue;
        }
        // Outside, or a roofed cell right next to outside (porches, eaves, the far side of a
        // doorway): the unit stops here, so doorways don't leak it under the roof overhang.
        if (!SOLID[w.getBlock(nx, y - 1, nz)] || !roofed(nx, y, nz) || nearOutside(nx, y, nz)) {
          open++;
          continue;
        }
        seen.add(nk);
        queue.push(nx, nz);
        if (seen.size > MAX_AREA) tooBig = true;
      }
    }
    let sx = 0;
    let sz = 0;
    for (let qi = 0; qi < queue.length; qi += 2) {
      const x = queue[qi];
      const z = queue[qi + 1];
      sx += x;
      sz += z;
      u.cells.push(x * 4096 + z);
      owner.set(key(x, y, z), u);
    }
    u.area = u.cells.length;
    u.cx = sx / Math.max(1, u.area) + 0.5;
    u.cz = sz / Math.max(1, u.area) + 0.5;
    u.enclosed = !tooBig && roofedStart && u.area >= 4 && walled / Math.max(1, walled + open) >= MIN_WALLED;
  }
  return units;
}

/** Decide each unit's type, requirements, capacity and quality from its furniture. */
export function classify(units: Unit[], props: Map<number, PropInst>): void {
  for (const u of units) {
    const n: Partial<Record<Role, number>> = {};
    u.beds = 0;
    u.jobs = 0;
    u.comfort = 0;
    u.mine = false;
    for (const id of u.props) {
      const p = props.get(id);
      if (!p) continue;
      const d = PROP_BY_ID.get(p.type)!;
      n[d.role] = (n[d.role] ?? 0) + 1;
      u.beds += d.beds ?? 0;
      u.comfort += d.comfort ?? 0;
      if (p.owner === 'you' && d.role === 'bed') u.mine = true;
    }
    const has = (r: Role) => (n[r] ?? 0) > 0;
    const jobsOf = (r: Role) => {
      let j = 0;
      for (const id of u.props) {
        const p = props.get(id);
        const d = p && PROP_BY_ID.get(p.type);
        if (d && d.role === r) j += d.jobs ?? 0;
      }
      return j;
    };
    u.missing = [];
    if (has('cafe')) {
      u.type = 'cafe';
      if (!has('cafetable')) u.missing.push('Café table');
      u.jobs = jobsOf('cafe');
    } else if (has('counter') || has('shelf')) {
      u.type = 'shop';
      if (!has('counter')) u.missing.push('Shop counter');
      if (!has('shelf')) u.missing.push('Shop shelf');
      u.jobs = jobsOf('counter');
    } else if (u.beds > 0) {
      u.type = 'home';
      if (!has('toilet')) u.missing.push('Toilet');
      if (!has('fridge') && !has('stove')) u.missing.push('Fridge or stove');
    } else if (has('desk')) {
      u.type = 'office';
      u.jobs = jobsOf('desk');
    } else if (has('arcade')) {
      u.type = 'arcade';
      u.jobs = jobsOf('arcade');
    } else u.type = 'room';
    if (!u.enclosed) u.missing.unshift('Walls and a roof');
    u.valid = u.type !== 'room' && u.missing.length === 0;
    if (u.type === 'home') {
      const perBed = u.area / Math.max(1, u.beds);
      u.quality = Math.min(6, u.comfort) + (perBed >= 60 ? 2 : perBed >= 30 ? 1 : 0) + (u.windows >= 2 ? 2 : u.windows >= 1 ? 1 : 0);
    } else u.quality = 0;
  }
}
