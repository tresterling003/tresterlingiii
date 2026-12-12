import type { Slot } from '../types';

export type StackKind = 'material' | 'consumable' | 'bag' | 'blueprint' | 'cosmetic' | 'key';

export interface ItemDef {
  id: string;
  name: string;
  kind: StackKind;
  icon: string;
  weight: number; // per unit
  value: number; // sell value in Mon
  desc: string;
  stack: number;
  bag?: number; // carry-weight bonus
  heal?: number; // fraction of max hp
  ki?: number; // fraction of max ki
  cosmetic?: string; // mask id unlocked on use
  recipe?: string; // blueprint unlocks this recipe
}

const I = (id: string, name: string, kind: StackKind, icon: string, weight: number, value: number, desc: string, extra: Partial<ItemDef> = {}): ItemDef => ({
  id, name, kind, icon, weight, value, desc, stack: kind === 'material' ? 99 : kind === 'consumable' ? 20 : 1, ...extra,
});

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  [
    // materials
    I('iron_ore', 'Iron Ore', 'material', '🪨', 1.0, 15, 'Raw iron. The forge turns it into armour and blades.'),
    I('hardwood', 'Hardwood', 'material', '🪵', 0.8, 10, 'Dense cherry-oak, used for hafts and frames.'),
    I('silk', 'Spirit Silk', 'material', '🧵', 0.2, 12, 'Light, strong thread spun near the shrines.'),
    I('spirit_crystal', 'Spirit Crystal', 'material', '💎', 0.3, 120, 'A crystal humming with natural energy.'),
    I('sand_glass', 'Sunscar Glass', 'material', '🔶', 0.5, 45, 'Desert sand fused by lightning. Tough as steel.'),
    I('river_pearl', 'River Pearl', 'material', '🫧', 0.1, 70, 'Found in the shallows of the Mirror Falls.'),
    I('storm_shard', 'Storm Shard', 'material', '🔷', 0.4, 90, 'A crackling shard from Rainspire\'s rooftops.'),
    I('oni_horn', 'Oni Horn', 'material', '🦴', 0.6, 60, 'Carved horn from Syndicate brute masks.'),
    // consumables
    I('ration', 'Soldier Ration', 'consumable', '🍙', 0.3, 20, 'Rice ball with plum. Restores 45% health.', { heal: 0.45 }),
    I('ki_pill', 'Ki Pill', 'consumable', '💊', 0.1, 40, 'Bitter herbal pill. Restores 60% ki.', { ki: 0.6 }),
    I('elixir', 'Phoenix Elixir', 'consumable', '🧪', 0.2, 200, 'Fully restores health and ki.', { heal: 1, ki: 1 }),
    // bags (increase carry weight)
    I('cloth_pouch', 'Cloth Pouch', 'bag', '👝', 0, 150, 'A belt pouch. +10 carry weight.', { bag: 10 }),
    I('wooden_bag', 'Wooden Pack', 'bag', '🎒', 0, 900, 'A cedar frame pack. +25 carry weight.', { bag: 25 }),
    I('travel_satchel', 'Traveler\'s Satchel', 'bag', '💼', 0, 3000, 'Waxed-leather satchel. +45 carry weight.', { bag: 45 }),
    // blueprints
    I('bp_upper', 'Blueprint: Tier 1 Upper Armor', 'blueprint', '📜', 0.1, 100, 'Teaches the forge recipe for a tier 1 chest piece.', { recipe: 't1_upper' }),
    I('bp_lower', 'Blueprint: Tier 1 Lower Armor', 'blueprint', '📜', 0.1, 100, 'Teaches the forge recipe for tier 1 leggings.', { recipe: 't1_lower' }),
    I('bp_blade', 'Blueprint: Spirit-Forged Weapon', 'blueprint', '📜', 0.1, 400, 'Teaches the recipe for an epic weapon.', { recipe: 'spirit_weapon' }),
    I('bp_storm', 'Blueprint: Stormweave Set', 'blueprint', '📜', 0.1, 800, 'Teaches recipes for legendary Rainspire gear.', { recipe: 'storm_gear' }),
    // cosmetics as tokens
    I('mask_cat', 'Cat Mask', 'cosmetic', '🐱', 0.2, 1500, 'Use to add the Cat Mask to your wardrobe.', { cosmetic: 'cat' }),
    I('mask_crow', 'Crow Mask', 'cosmetic', '🐦‍⬛', 0.2, 2500, 'Use to add the Crow Mask to your wardrobe.', { cosmetic: 'crow' }),
    I('mask_oni', 'Oni Mask', 'cosmetic', '👹', 0.3, 4000, 'Use to add the Oni Mask to your wardrobe.', { cosmetic: 'oni' }),
    // quest keys
    I('scroll_sun', 'Sun Scroll', 'key', '📜', 0, 0, 'One of the four Spirit Scrolls, recovered from Sunscar.'),
    I('scroll_tide', 'Tide Scroll', 'key', '📜', 0, 0, 'One of the four Spirit Scrolls, recovered from Mirror Falls.'),
  ].map((d) => [d.id, d]),
);

export interface Recipe {
  id: string;
  name: string;
  icon: string;
  inputs: { id: string; qty: number }[];
  mon: number;
  /** Either a stack item or a gear template. */
  output: { item: string; qty: number } | { gear: Slot; rarity: 1 | 2 | 3 | 4; levelBonus: number; name: string };
  starter?: boolean;
}

export const RECIPES: Recipe[] = [
  { id: 't1_pouch', name: 'Blueprint: Tier 1 Pouch', icon: '👝', inputs: [{ id: 'silk', qty: 4 }, { id: 'hardwood', qty: 1 }], mon: 0, output: { item: 'cloth_pouch', qty: 1 }, starter: true },
  { id: 'ration', name: 'Soldier Rations ×3', icon: '🍙', inputs: [{ id: 'hardwood', qty: 1 }], mon: 10, output: { item: 'ration', qty: 3 }, starter: true },
  { id: 'ki_pill', name: 'Ki Pills ×2', icon: '💊', inputs: [{ id: 'river_pearl', qty: 1 }], mon: 10, output: { item: 'ki_pill', qty: 2 }, starter: true },
  { id: 't1_upper', name: 'Blueprint: Tier 1 Upper Armor', icon: '🥋', inputs: [{ id: 'iron_ore', qty: 3 }, { id: 'silk', qty: 2 }], mon: 50, output: { gear: 'chest', rarity: 2, levelBonus: 1, name: 'Forged Iron-Thread Vest' }, starter: true },
  { id: 't1_lower', name: 'Blueprint: Tier 1 Lower Armor', icon: '👖', inputs: [{ id: 'iron_ore', qty: 2 }, { id: 'silk', qty: 3 }], mon: 50, output: { gear: 'legs', rarity: 2, levelBonus: 1, name: 'Forged Shadowstep Hakama' }, starter: true },
  { id: 'forge_gloves', name: 'Bracers of the Forge', icon: '🧤', inputs: [{ id: 'iron_ore', qty: 2 }, { id: 'hardwood', qty: 1 }], mon: 40, output: { gear: 'hands', rarity: 2, levelBonus: 1, name: 'Forge-Tempered Bracers' }, starter: true },
  { id: 'desert_boots', name: 'Dune Walker Sandals', icon: '🩴', inputs: [{ id: 'sand_glass', qty: 3 }, { id: 'silk', qty: 2 }], mon: 200, output: { gear: 'feet', rarity: 3, levelBonus: 2, name: 'Dune Walker Sandals' } },
  { id: 'pearl_hood', name: 'Pearl-Diver Hood', icon: '🎭', inputs: [{ id: 'river_pearl', qty: 3 }, { id: 'silk', qty: 3 }], mon: 300, output: { gear: 'head', rarity: 3, levelBonus: 2, name: 'Pearl-Diver Hood' } },
  { id: 'spirit_weapon', name: 'Spirit-Forged Weapon', icon: '⚔️', inputs: [{ id: 'iron_ore', qty: 5 }, { id: 'hardwood', qty: 2 }, { id: 'spirit_crystal', qty: 2 }], mon: 400, output: { gear: 'weapon', rarity: 3, levelBonus: 3, name: 'Spirit-Forged' } },
  { id: 'storm_gear', name: 'Stormweave Coat', icon: '🌩️', inputs: [{ id: 'storm_shard', qty: 4 }, { id: 'spirit_crystal', qty: 2 }, { id: 'silk', qty: 4 }], mon: 1500, output: { gear: 'chest', rarity: 4, levelBonus: 3, name: 'Stormweave Coat' } },
  { id: 'oni_mask', name: 'Carve an Oni Mask', icon: '👹', inputs: [{ id: 'oni_horn', qty: 3 }, { id: 'hardwood', qty: 2 }], mon: 300, output: { item: 'mask_oni', qty: 1 } },
];

export interface Listing {
  id: string;
  item: string;
  price: number;
  category: 'Consumables' | 'Materials' | 'Bags' | 'Accessories' | 'Blueprints';
  rarity: 0 | 1 | 2 | 3 | 4;
  minLevel?: number;
}

export const MARKET: Listing[] = [
  { id: 'm1', item: 'ration', price: 50, category: 'Consumables', rarity: 0 },
  { id: 'm2', item: 'ki_pill', price: 90, category: 'Consumables', rarity: 0 },
  { id: 'm3', item: 'elixir', price: 600, category: 'Consumables', rarity: 2 },
  { id: 'm4', item: 'iron_ore', price: 45, category: 'Materials', rarity: 0 },
  { id: 'm5', item: 'silk', price: 35, category: 'Materials', rarity: 0 },
  { id: 'm6', item: 'hardwood', price: 30, category: 'Materials', rarity: 0 },
  { id: 'm7', item: 'spirit_crystal', price: 400, category: 'Materials', rarity: 2 },
  { id: 'm8', item: 'cloth_pouch', price: 600, category: 'Bags', rarity: 1 },
  { id: 'm9', item: 'wooden_bag', price: 2500, category: 'Bags', rarity: 2, minLevel: 5 },
  { id: 'm10', item: 'travel_satchel', price: 9000, category: 'Bags', rarity: 3, minLevel: 12 },
  { id: 'm11', item: 'mask_cat', price: 3000, category: 'Accessories', rarity: 2 },
  { id: 'm12', item: 'mask_crow', price: 5000, category: 'Accessories', rarity: 3 },
  { id: 'm13', item: 'mask_oni', price: 8000, category: 'Accessories', rarity: 4 },
  { id: 'm14', item: 'bp_blade', price: 1200, category: 'Blueprints', rarity: 3, minLevel: 8 },
  { id: 'm15', item: 'bp_storm', price: 4000, category: 'Blueprints', rarity: 4, minLevel: 20 },
];

export const RARITY = [
  { name: 'Common', color: '#b9bcc6' },
  { name: 'Uncommon', color: '#4fe08a' },
  { name: 'Rare', color: '#3fa2ff' },
  { name: 'Epic', color: '#b46bff' },
  { name: 'Legendary', color: '#ffa526' },
];

export const SLOT_NAMES: Record<Slot, string> = {
  head: 'Head', chest: 'Chest', hands: 'Hands', legs: 'Legs', feet: 'Feet', weapon: 'Weapon',
};
export const SLOT_ICONS: Record<Slot, string> = {
  head: '🎭', chest: '🥋', hands: '🧤', legs: '👖', feet: '🩴', weapon: '⚔️',
};
