import type { GearItem, SaveData } from '../types';
import { ITEMS, RECIPES, type Recipe } from '../data/items';
import { addStack, countItem, generateGear, removeStack } from './inventory';
import { Rng } from '../core/rng';

export function knownRecipes(save: SaveData): Recipe[] {
  return RECIPES.filter((r) => r.starter || save.recipes.includes(r.id));
}

export function missingFor(save: SaveData, r: Recipe): { id: string; have: number; need: number }[] {
  return r.inputs
    .map((i) => ({ id: i.id, have: countItem(save.inventory, i.id), need: i.qty }))
    .filter((x) => x.have < x.need);
}

export function canCraft(save: SaveData, r: Recipe): boolean {
  return missingFor(save, r).length === 0 && save.mon >= r.mon;
}

export interface CraftResult {
  ok: boolean;
  reason?: string;
  gear?: GearItem;
  item?: { id: string; qty: number };
}

export function craft(save: SaveData, r: Recipe, rng: Rng): CraftResult {
  if (!canCraft(save, r)) return { ok: false, reason: save.mon < r.mon ? 'Not enough Mon' : 'Missing materials' };
  for (const i of r.inputs) removeStack(save.inventory, i.id, i.qty);
  save.mon -= r.mon;
  save.counters.crafted = (save.counters.crafted ?? 0) + 1;
  if ('item' in r.output) {
    addStack(save.inventory, r.output.item, r.output.qty);
    return { ok: true, item: { id: r.output.item, qty: r.output.qty } };
  }
  const o = r.output;
  const g = generateGear(o.gear, o.rarity, Math.min(30, save.level + o.levelBonus), rng, o.name);
  save.inventory.push(g);
  return { ok: true, gear: g };
}

/** Using a blueprint teaches its recipe; bags raise capacity; cosmetics unlock masks. */
export function useItem(save: SaveData, id: string): { ok: boolean; msg: string } {
  const d = ITEMS[id];
  if (!d || countItem(save.inventory, id) <= 0) return { ok: false, msg: 'You do not have that item.' };
  if (d.kind === 'blueprint' && d.recipe) {
    if (save.recipes.includes(d.recipe)) return { ok: false, msg: 'You already know this recipe.' };
    removeStack(save.inventory, id, 1);
    save.recipes.push(d.recipe);
    return { ok: true, msg: `Learned recipe: ${d.name.replace('Blueprint: ', '')}` };
  }
  if (d.kind === 'bag' && d.bag) {
    if (save.bagBonus >= d.bag) return { ok: false, msg: 'Your current bag is already as big or bigger.' };
    removeStack(save.inventory, id, 1);
    save.bagBonus = d.bag;
    return { ok: true, msg: `Equipped ${d.name}: carry weight +${d.bag}` };
  }
  if (d.kind === 'cosmetic' && d.cosmetic) {
    if (save.ownedCosmetics.includes(d.cosmetic)) return { ok: false, msg: 'Already in your wardrobe.' };
    removeStack(save.inventory, id, 1);
    save.ownedCosmetics.push(d.cosmetic);
    return { ok: true, msg: `${d.name} added to your wardrobe (Character → Look)` };
  }
  return { ok: false, msg: 'This item cannot be used here.' };
}
