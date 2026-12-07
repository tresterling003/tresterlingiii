// Things that can sit in a hotbar slot, plus tiers, materials and price formatting.
import { B, BLOCKS, VOXEL_PRICE } from '../world/blocks';
import { KIT_BY_ID, kitTemplate } from './kits';
import { PROP_BY_ID } from '../sim/props';

export type Item =
  | { kind: 'block'; id: number }
  | { kind: 'kit'; id: string; mat: number }
  | { kind: 'prop'; id: string }
  | { kind: 'blueprint'; id: string }
  | { kind: 'tool'; id: 'copy' }
  | null;

/** Unlock tiers are named after the town level that unlocks them. */
export const TIER_NAMES = ['Hamlet', 'Village', 'Town', 'City'];
export const TIER_POP = [0, 4, 12, 30];

/** Blocks a kit can be built from, in picker order. */
export const MATERIALS: number[] = [
  B.PLASTER,
  B.PLANKS,
  B.CONCRETE,
  B.STONE,
  B.GLASS,
  B.LOG,
  B.BRICK,
  B.TILE,
  B.RED,
  B.BLUE,
  B.MINT,
  B.HEDGE,
  B.METAL,
  B.GOLD,
];

export function sameItem(a: Item, b: Item): boolean {
  if (!a || !b) return a === b;
  return a.kind === b.kind && a.id === b.id;
}

export function blockItem(id: number): Item {
  return { kind: 'block', id };
}

export function kitItem(id: string, mat?: number): Item {
  const k = KIT_BY_ID.get(id);
  return k ? { kind: 'kit', id, mat: mat ?? k.defaultMat } : null;
}

export function propItem(id: string): Item {
  return PROP_BY_ID.has(id) ? { kind: 'prop', id } : null;
}

/** Price of one placement of an item, in dollars. */
export function itemPrice(it: Item): number {
  if (!it) return 0;
  if (it.kind === 'block') return blockPrice(it.id);
  if (it.kind === 'prop') return PROP_BY_ID.get(it.id)?.price ?? 0;
  if (it.kind === 'kit') {
    const k = KIT_BY_ID.get(it.id);
    return k ? kitTemplate(k, it.mat).price : 0;
  }
  return 0;
}

export function blockPrice(id: number): number {
  return (BLOCKS[id]?.price ?? 0) * VOXEL_PRICE;
}

/** Unlock tier an item needs (a kit needs its own tier and its material's tier). */
export function itemTier(it: Item): number {
  if (!it) return 0;
  if (it.kind === 'block') return BLOCKS[it.id]?.tier ?? 0;
  if (it.kind === 'prop') return PROP_BY_ID.get(it.id)?.tier ?? 0;
  if (it.kind === 'kit') {
    const k = KIT_BY_ID.get(it.id);
    if (!k) return 0;
    return Math.max(k.tier, k.usesMaterial ? (BLOCKS[it.mat]?.tier ?? 0) : 0);
  }
  return 0;
}

export function itemName(it: Item): string {
  if (!it) return 'Empty';
  if (it.kind === 'block') return BLOCKS[it.id]?.name ?? 'Block';
  if (it.kind === 'prop') return PROP_BY_ID.get(it.id)?.name ?? 'Item';
  if (it.kind === 'kit') {
    const k = KIT_BY_ID.get(it.id);
    if (!k) return 'Kit';
    return k.usesMaterial ? `${k.name} · ${BLOCKS[it.mat].name}` : k.name;
  }
  return it.id;
}

/** "$12", "$0.50", "$1,250". */
export function fmtMoney(v: number): string {
  const r = Math.round(v * 100) / 100;
  if (Number.isInteger(r)) return `$${r.toLocaleString('en-US')}`;
  return `$${r.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
