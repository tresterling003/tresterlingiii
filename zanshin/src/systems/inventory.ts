import type { GearItem, Item, Rarity, SaveData, Slot, StackItem, Stats } from '../types';
import { ITEMS } from '../data/items';
import { Rng } from '../core/rng';

export const BASE_CAPACITY = 40;

let uidCounter = 0;
export function uid(): string {
  uidCounter = (uidCounter + 1) % 1e6;
  return Date.now().toString(36) + '-' + uidCounter.toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36);
}

export function itemWeight(it: Item): number {
  if (it.kind === 'gear') return it.weight;
  const d = ITEMS[it.id];
  return d ? d.weight * it.qty : 0;
}

export function totalWeight(inv: Item[]): number {
  let w = 0;
  for (const it of inv) w += itemWeight(it);
  return Math.round(w * 10) / 10;
}

export function capacity(save: SaveData): number {
  return BASE_CAPACITY + save.bagBonus;
}

export function isOverweight(save: SaveData): boolean {
  return totalWeight(save.inventory) > capacity(save);
}

export function countItem(inv: Item[], id: string): number {
  let n = 0;
  for (const it of inv) if (it.kind === 'stack' && it.id === id) n += it.qty;
  return n;
}

/** Adds stackable items, filling existing stacks first. Returns the amount added. */
export function addStack(inv: Item[], id: string, qty: number): number {
  const def = ITEMS[id];
  if (!def || qty <= 0) return 0;
  let left = qty;
  for (const it of inv) {
    if (left <= 0) break;
    if (it.kind === 'stack' && it.id === id && it.qty < def.stack) {
      const add = Math.min(def.stack - it.qty, left);
      it.qty += add;
      left -= add;
    }
  }
  while (left > 0) {
    const add = Math.min(def.stack, left);
    inv.push({ uid: uid(), kind: 'stack', id, qty: add });
    left -= add;
  }
  return qty;
}

export function removeStack(inv: Item[], id: string, qty: number): boolean {
  if (countItem(inv, id) < qty) return false;
  let left = qty;
  for (let i = inv.length - 1; i >= 0 && left > 0; i--) {
    const it = inv[i];
    if (it.kind === 'stack' && it.id === id) {
      const take = Math.min(it.qty, left);
      it.qty -= take;
      left -= take;
      if (it.qty <= 0) inv.splice(i, 1);
    }
  }
  return true;
}

export function removeByUid(inv: Item[], u: string): Item | null {
  const i = inv.findIndex((x) => x.uid === u);
  if (i < 0) return null;
  return inv.splice(i, 1)[0];
}

export function equip(save: SaveData, u: string): GearItem | null {
  const it = save.inventory.find((x) => x.uid === u);
  if (!it || it.kind !== 'gear') return null;
  removeByUid(save.inventory, u);
  const prev = save.equipped[it.slot] ?? null;
  if (prev) save.inventory.push(prev);
  save.equipped[it.slot] = it;
  return prev;
}

export function unequip(save: SaveData, slot: Slot): boolean {
  const g = save.equipped[slot];
  if (!g) return false;
  save.inventory.push(g);
  delete save.equipped[slot];
  return true;
}

// ---------------- loot generation ----------------
const SLOT_PROFILE: Record<Slot, Partial<Stats>> = {
  head: { focus: 1, crit: 0.12, vitality: 0.6 },
  chest: { vitality: 1.2, defense: 1 },
  hands: { might: 0.9, crit: 0.15 },
  legs: { vitality: 0.8, defense: 0.8 },
  feet: { defense: 0.6, focus: 0.6, might: 0.3 },
  weapon: { might: 1.8, crit: 0.1 },
};
const SLOT_WEIGHT: Record<Slot, number> = { head: 1, chest: 3, hands: 1, legs: 2, feet: 1.2, weapon: 2.5 };

const PREFIX = [
  ['Worn', 'Patched', 'Simple', 'Plain'],
  ['Sturdy', 'Lantern', 'Swift', 'Keen'],
  ['Shadowsilk', 'Moonlit', 'Tempered', 'Riverstone'],
  ['Spiritbound', 'Stormcalled', 'Emberheart', 'Duskfang'],
  ['Ascendant', 'Heavenforged', 'Kage-Eclipse', 'Thousand-Petal'],
];
const BASE: Record<Slot, string[]> = {
  head: ['Hood', 'Headwrap', 'Hachigane', 'Kabuto'],
  chest: ['Vest', 'Haori', 'Gi', 'Coat'],
  hands: ['Wraps', 'Bracers', 'Tekko', 'Gloves'],
  legs: ['Hakama', 'Leggings', 'Trousers', 'Greaves'],
  feet: ['Tabi', 'Sandals', 'Boots', 'Waraji'],
  weapon: ['Blade', 'Edge', 'Fang', 'Talon'],
};

export function generateGear(slot: Slot, rarity: Rarity, level: number, rng: Rng, name?: string): GearItem {
  const budget = (4 + level * 2.2) * (1 + rarity * 0.35);
  const prof = SLOT_PROFILE[slot];
  const stats: Stats = { might: 0, vitality: 0, defense: 0, focus: 0, crit: 0 };
  for (const k of Object.keys(prof) as (keyof Stats)[]) {
    const v = (prof[k] ?? 0) * budget * rng.range(0.85, 1.15);
    stats[k] = k === 'crit' ? Math.round(Math.min(12, v * 0.35) * 10) / 10 : Math.round(v);
  }
  const nm = name ?? `${rng.pick(PREFIX[rarity])} ${rng.pick(BASE[slot])}`;
  return {
    uid: uid(),
    kind: 'gear',
    name: slot === 'weapon' && name && !name.includes(' ') ? `${name} ${rng.pick(BASE.weapon)}` : nm,
    slot,
    rarity,
    level,
    stats,
    weight: SLOT_WEIGHT[slot],
    value: Math.round((10 + level * 6) * (1 + rarity * rarity)),
  };
}

export function rollRarity(rng: Rng, luck = 0): Rarity {
  const r = rng.next() - luck;
  if (r < 0.02) return 4;
  if (r < 0.08) return 3;
  if (r < 0.25) return 2;
  if (r < 0.6) return 1;
  return 0;
}

export function gearScore(g: GearItem): number {
  const s = g.stats;
  return s.might * 1.2 + s.vitality + s.defense + s.focus * 0.8 + s.crit * 4;
}
