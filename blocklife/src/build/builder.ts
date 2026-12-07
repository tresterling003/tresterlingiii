// Building: works out where the selected block or kit would go, shows the ghost, places and
// breaks with undo/redo, charges money and snaps tower floors on top of each other.
import { B, BLOCKS } from '../world/blocks';
import { WH, WORLD_SIZE } from '../world/constants';
import type { World } from '../world/world';
import type { Player } from '../engine/player';
import { PROP_BASE, type RayHit } from '../engine/raycast';
import type { Economy } from '../sim/economy';
import { CARVE, KIT_BY_ID, facingFromYaw, kitTemplate, kitToWorld, type KitDef } from './kits';
import { Ghost } from './ghost';
import { History, type HistoryEntry, type HistoryTarget } from './history';
import { TIER_NAMES, fmtMoney, itemPrice, itemTier, type Item } from './items';

/** A kit, turned to one facing: offsets from the anchor. */
interface Oriented {
  /** dx, dy, dz, block (CARVE = clear) for every cell. */
  all: Int16Array;
  /** Cells that place a block (for the ghost). */
  solid: { x: number; y: number; z: number; b: number }[];
  min: [number, number, number];
  max: [number, number, number];
}

/** A placed stackable kit (tower floor). The probe cell tells us whether it is still standing. */
export interface Placed {
  kit: string;
  x: number;
  y: number;
  z: number;
  f: number;
  px: number;
  py: number;
  pz: number;
  pb: number;
}

export interface Plan {
  active: boolean;
  kind: 'block' | 'kit';
  x: number;
  y: number;
  z: number;
  f: number;
  price: number;
  tier: number;
  valid: boolean;
  reason: string;
  locked: boolean;
  afford: boolean;
  stacked: boolean;
}

export type BuildResult = { ok: true; label: string; cost: number } | { ok: false; reason: string };

const orientCache = new Map<string, Oriented>();

export function oriented(kit: KitDef, mat: number, f: number): Oriented {
  const key = `${kit.id}:${kit.usesMaterial ? mat : kit.defaultMat}:${f}`;
  const hit = orientCache.get(key);
  if (hit) return hit;
  const t = kitTemplate(kit, mat);
  const all = new Int16Array(t.cells.length * 4);
  const solid: Oriented['solid'] = [];
  const min: [number, number, number] = [1e9, 1e9, 1e9];
  const max: [number, number, number] = [-1e9, -1e9, -1e9];
  t.cells.forEach((c, i) => {
    const [dx, dz] = kitToWorld(f, c.x, c.z);
    all[i * 4] = dx;
    all[i * 4 + 1] = c.y;
    all[i * 4 + 2] = dz;
    all[i * 4 + 3] = c.b;
    if (c.b !== CARVE) solid.push({ x: dx, y: c.y, z: dz, b: c.b });
    min[0] = Math.min(min[0], dx);
    min[1] = Math.min(min[1], c.y);
    min[2] = Math.min(min[2], dz);
    max[0] = Math.max(max[0], dx);
    max[1] = Math.max(max[1], c.y);
    max[2] = Math.max(max[2], dz);
  });
  const o = { all, solid, min, max };
  orientCache.set(key, o);
  return o;
}

export class Builder implements HistoryTarget {
  readonly ghost = new Ghost();
  readonly history = new History();
  /** Extra quarter turns from R / the rotate button. */
  rot = 0;
  placed: Placed[] = [];
  readonly plan: Plan = {
    active: false,
    kind: 'block',
    x: 0,
    y: 0,
    z: 0,
    f: 0,
    price: 0,
    tier: 0,
    valid: false,
    reason: '',
    locked: false,
    afford: true,
    stacked: false,
  };
  world: World | null = null;
  private player: Player;
  private econ: Economy;
  onChange: () => void = () => {};

  constructor(player: Player, econ: Economy) {
    this.player = player;
    this.econ = econ;
  }

  setWorld(w: World | null, econ: Economy): void {
    this.world = w;
    this.econ = econ;
    this.history.clear();
    this.placed = [];
    this.rot = 0;
    this.ghost.hide();
  }

  rotate(): void {
    this.rot = (this.rot + 1) & 3;
  }

  /** Recompute the plan and the ghost for this frame. */
  update(item: Item, yaw: number, hit: RayHit): void {
    const p = this.plan;
    const w = this.world;
    p.active = false;
    if (!w || !item || !hit.hit || hit.id >= PROP_BASE || (item.kind !== 'block' && item.kind !== 'kit')) {
      this.ghost.hide();
      return;
    }
    p.active = true;
    p.valid = true;
    p.reason = '';
    p.stacked = false;
    p.x = hit.x + hit.nx;
    p.y = hit.y + hit.ny;
    p.z = hit.z + hit.nz;
    p.price = itemPrice(item);
    p.tier = itemTier(item);
    p.locked = !this.econ.unlocked(p.tier);
    p.afford = this.econ.canAfford(p.price);

    if (item.kind === 'block') {
      p.kind = 'block';
      p.f = 0;
      const cur = w.getBlock(p.x, p.y, p.z);
      if (p.y < 1 || p.y >= WH) this.invalid('Out of reach');
      else if (cur !== B.AIR && cur !== B.WATER) this.invalid('Something is in the way');
      else if (BLOCKS[item.id].solid && this.player.overlapsCell(p.x, p.y, p.z)) this.invalid("You're standing there");
      this.ghost.setCells(`b${item.id}`, () => [{ x: 0, y: 0, z: 0, b: item.id }]);
    } else {
      const kit = KIT_BY_ID.get(item.id)!;
      p.kind = 'kit';
      p.f = (facingFromYaw(yaw) + this.rot) & 3;
      if (kit.stack) this.snapStack(kit, hit);
      const o = oriented(kit, item.mat, p.f);
      if (p.x + o.min[0] < 0 || p.z + o.min[2] < 0 || p.x + o.max[0] >= WORLD_SIZE || p.z + o.max[2] >= WORLD_SIZE)
        this.invalid('Too close to the edge');
      else if (p.y + o.max[1] >= WH) this.invalid('Too high to build');
      else if (p.y + o.min[1] < 1) this.invalid('Too low to build');
      this.ghost.setCells(`k${kit.id}:${item.mat}:${p.f}`, () => o.solid);
    }
    this.ghost.setValid(p.valid && !p.locked && p.afford);
    this.ghost.show(p.x, p.y, p.z);
  }

  private invalid(reason: string): void {
    this.plan.valid = false;
    this.plan.reason = reason;
  }

  /** Aiming at a placed tower floor puts the new floor on top of its column. */
  private snapStack(kit: KitDef, hit: RayHit): void {
    const w = this.world!;
    let best: Placed | null = null;
    for (const r of this.placed) {
      if (r.kit !== kit.id || w.getBlock(r.px, r.py, r.pz) !== r.pb) continue;
      const o = oriented(kit, kit.defaultMat, r.f);
      if (
        hit.x >= r.x + o.min[0] && hit.x <= r.x + o.max[0] &&
        hit.z >= r.z + o.min[2] && hit.z <= r.z + o.max[2] &&
        hit.y >= r.y + o.min[1] && hit.y <= r.y + o.max[1]
      ) {
        best = r;
        break;
      }
    }
    if (!best) return;
    let top = best.y;
    for (const r of this.placed) {
      if (r.kit === kit.id && r.x === best.x && r.z === best.z && r.f === best.f && r.y > top && w.getBlock(r.px, r.py, r.pz) === r.pb) top = r.y;
    }
    const p = this.plan;
    p.x = best.x;
    p.y = top + kit.stack!;
    p.z = best.z;
    p.f = best.f;
    p.stacked = true;
  }

  /** Place what the plan says. */
  build(item: Item): BuildResult {
    const p = this.plan;
    const w = this.world;
    if (!w || !p.active || !item) return { ok: false, reason: '' };
    if (!p.valid) return { ok: false, reason: p.reason };
    if (p.locked) return { ok: false, reason: `Unlock the ${TIER_NAMES[p.tier]} tier in the catalog first` };
    if (!this.econ.add(-p.price)) return { ok: false, reason: `You need ${fmtMoney(p.price - this.econ.money)} more` };
    const blocks: number[] = [];
    let label: string;
    if (item.kind === 'block') {
      blocks.push(p.x, p.y, p.z, w.getBlock(p.x, p.y, p.z), item.id);
      w.setBlock(p.x, p.y, p.z, item.id);
      label = BLOCKS[item.id].name;
    } else if (item.kind === 'kit') {
      const kit = KIT_BY_ID.get(item.id)!;
      const o = oriented(kit, item.mat, p.f);
      const a = o.all;
      for (let i = 0; i < a.length; i += 4) {
        const x = p.x + a[i];
        const y = p.y + a[i + 1];
        const z = p.z + a[i + 2];
        if (y < 1 || y >= WH) continue;
        const old = w.getBlock(x, y, z);
        if (old !== B.AIR && BLOCKS[old]?.breakable === false) continue;
        const nb = a[i + 3] === CARVE ? B.AIR : a[i + 3];
        if (old === nb) continue;
        blocks.push(x, y, z, old, nb);
        w.setBlock(x, y, z, nb);
      }
      if (kit.stack) {
        const s = o.solid.find((c) => c.y === 0) ?? o.solid[0];
        this.placed.push({ kit: kit.id, x: p.x, y: p.y, z: p.z, f: p.f, px: p.x + s.x, py: p.y + s.y, pz: p.z + s.z, pb: s.b });
      }
      label = kit.name;
    } else return { ok: false, reason: '' };
    this.history.push({ label, blocks, props: [], cost: p.price });
    this.afterChange();
    return { ok: true, label, cost: p.price };
  }

  /** Remove the targeted block. Blocks give no refund (Undo does). */
  breakBlock(hit: RayHit): BuildResult {
    const w = this.world;
    if (!w || !hit.hit || hit.id >= PROP_BASE) return { ok: false, reason: '' };
    const b = w.getBlock(hit.x, hit.y, hit.z);
    if (b === B.AIR || BLOCKS[b]?.breakable === false) return { ok: false, reason: "That can't be broken" };
    w.setBlock(hit.x, hit.y, hit.z, B.AIR);
    this.history.push({ label: `Break ${BLOCKS[b].name}`, blocks: [hit.x, hit.y, hit.z, b, B.AIR], props: [], cost: 0 });
    this.onChange();
    return { ok: true, label: BLOCKS[b].name, cost: 0 };
  }

  undo(): HistoryEntry | null {
    return this.history.undo(this);
  }

  redo(): HistoryEntry | null | 'poor' {
    return this.history.redo(this);
  }

  // ---- HistoryTarget ----
  setBlockRaw(x: number, y: number, z: number, b: number): void {
    this.world?.setBlock(x, y, z, b);
  }
  addPropRaw(): void {
    /* props arrive in phase 3 */
  }
  removePropRaw(): void {
    /* props arrive in phase 3 */
  }
  addMoney(delta: number): boolean {
    return this.econ.add(delta);
  }
  afterChange(): void {
    const w = this.world;
    if (w && this.player.collides(w)) this.player.pushUpToFree(w);
    this.onChange();
  }
}
