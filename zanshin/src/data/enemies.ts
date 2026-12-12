import type { Element, Look, Weapon } from '../types';

export type EnemyAI = 'dummy' | 'melee' | 'ranged' | 'brute' | 'agent' | 'ally' | 'boss';

export interface EnemyDef {
  id: string;
  name: string;
  ai: EnemyAI;
  weapon: Weapon | 'club' | 'none';
  hp: number; // at level 1
  dmg: number; // at level 1
  speed: number;
  scale: number;
  xp: number;
  mon: [number, number];
  element: Element;
  look: Look;
  drops: { id: string; chance: number; qty: [number, number] }[];
  gearChance: number;
  poise: number; // hits it absorbs before flinching (0 = always flinch)
}

const look = (o: Partial<Look>): Look => ({
  build: 1, hairStyle: 2, hairColor: '#1b1b1f', skin: '#e0ac85', eyes: '#3a2a20', outfit: '#3a3a40', outfit2: '#6a6a70', accent: '#aa3333',
  mask: 'cloth', headband: true, scarf: false, coat: false, ...o,
});

const E = (d: Partial<EnemyDef> & Pick<EnemyDef, 'id' | 'name' | 'ai'>): EnemyDef => ({
  weapon: 'katana', hp: 60, dmg: 8, speed: 4.2, scale: 1, xp: 20, mon: [5, 15], element: 'fire', look: look({}), drops: [], gearChance: 0.08, poise: 0, ...d,
});

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(
  [
    E({ id: 'dummy', name: 'Training Dummy', ai: 'dummy', weapon: 'none', hp: 190, dmg: 0, speed: 0, xp: 6, mon: [0, 0], gearChance: 0, look: look({ mask: 'none' }) }),
    E({ id: 'sparring', name: 'Sparring Partner Daisuke', ai: 'melee', weapon: 'fists', hp: 140, dmg: 5, speed: 4.5, xp: 60, mon: [20, 20], gearChance: 1,
      look: look({ mask: 'none', hairStyle: 0, hairColor: '#8a5a2b', outfit: '#26324d', outfit2: '#e8e8f0', accent: '#3fb2ff' }) }),
    E({ id: 'bandit', name: 'Syndicate Bandit', ai: 'melee', weapon: 'katana', hp: 70, dmg: 8, xp: 22, mon: [6, 16],
      look: look({ outfit: '#2a2a30', outfit2: '#5a2a2a', accent: '#c2262e' }), drops: [{ id: 'iron_ore', chance: 0.35, qty: [1, 2] }, { id: 'silk', chance: 0.3, qty: [1, 2] }, { id: 'ration', chance: 0.08, qty: [1, 1] }] }),
    E({ id: 'thrower', name: 'Syndicate Kunai Thrower', ai: 'ranged', weapon: 'kunai', hp: 50, dmg: 7, xp: 24, mon: [6, 16], speed: 4.6,
      look: look({ outfit: '#2a2a30', outfit2: '#3a3a55', accent: '#c2262e', hairStyle: 1, build: 0 }), drops: [{ id: 'silk', chance: 0.4, qty: [1, 2] }, { id: 'hardwood', chance: 0.3, qty: [1, 2] }] }),
    E({ id: 'brute', name: 'Syndicate Brute', ai: 'brute', weapon: 'club', hp: 180, dmg: 16, speed: 3.2, scale: 1.35, xp: 55, mon: [15, 35], poise: 4,
      look: look({ build: 2, outfit: '#3d1f12', outfit2: '#2a2a30', accent: '#c2262e', mask: 'oni', hairStyle: 3 }), drops: [{ id: 'oni_horn', chance: 0.5, qty: [1, 1] }, { id: 'iron_ore', chance: 0.5, qty: [1, 3] }], gearChance: 0.2 }),
    E({ id: 'raider', name: 'Sunscar Raider', ai: 'melee', weapon: 'staff', hp: 75, dmg: 9, xp: 26, mon: [8, 20], element: 'earth',
      look: look({ outfit: '#b8875a', outfit2: '#6b4a2a', accent: '#e0c27a', skin: '#c99a75', scarf: true, headband: false }), drops: [{ id: 'sand_glass', chance: 0.35, qty: [1, 2] }, { id: 'hardwood', chance: 0.25, qty: [1, 1] }] }),
    E({ id: 'sand_slinger', name: 'Sunscar Sand Slinger', ai: 'ranged', weapon: 'none', hp: 55, dmg: 8, xp: 28, mon: [8, 20], element: 'earth',
      look: look({ outfit: '#d0a870', outfit2: '#8a5a2b', accent: '#ffd23f', skin: '#a87452', scarf: true, hairStyle: 4 }), drops: [{ id: 'sand_glass', chance: 0.45, qty: [1, 2] }] }),
    E({ id: 'golem', name: 'Sandstone Golem', ai: 'brute', weapon: 'fists', hp: 220, dmg: 18, speed: 2.8, scale: 1.6, xp: 70, mon: [20, 40], element: 'earth', poise: 6,
      look: look({ build: 2, skin: '#b88a55', outfit: '#9c7346', outfit2: '#7a5530', accent: '#ffcc55', mask: 'none', headband: false, hairStyle: 3, hairColor: '#7a5530' }), drops: [{ id: 'sand_glass', chance: 0.8, qty: [1, 3] }, { id: 'spirit_crystal', chance: 0.12, qty: [1, 1] }], gearChance: 0.25 }),
    E({ id: 'ronin', name: 'River Ronin', ai: 'melee', weapon: 'katana', hp: 90, dmg: 11, xp: 32, mon: [10, 24], element: 'water', speed: 4.6,
      look: look({ outfit: '#1f3b2c', outfit2: '#203040', accent: '#3fb2ff', hairStyle: 3, mask: 'none', coat: true }), drops: [{ id: 'river_pearl', chance: 0.35, qty: [1, 2] }, { id: 'iron_ore', chance: 0.3, qty: [1, 2] }] }),
    E({ id: 'wraith', name: 'Mist Wraith', ai: 'ranged', weapon: 'none', hp: 70, dmg: 10, xp: 34, mon: [10, 24], element: 'water',
      look: look({ outfit: '#8ec9e8', outfit2: '#3c6f99', accent: '#bff4ff', skin: '#bfe3f0', hairColor: '#e8f6ff', hairStyle: 4, mask: 'fox', headband: false }), drops: [{ id: 'river_pearl', chance: 0.5, qty: [1, 2] }, { id: 'spirit_crystal', chance: 0.1, qty: [1, 1] }] }),
    E({ id: 'agent', name: 'Hollow Agent', ai: 'agent', weapon: 'kunai', hp: 95, dmg: 13, speed: 5.6, xp: 40, mon: [14, 30], element: 'lightning',
      look: look({ outfit: '#14141c', outfit2: '#2c2c44', accent: '#9b7bff', mask: 'hollow', hairStyle: 2, coat: true }), drops: [{ id: 'storm_shard', chance: 0.35, qty: [1, 1] }, { id: 'silk', chance: 0.3, qty: [1, 2] }] }),
    E({ id: 'enforcer', name: 'Hollow Enforcer', ai: 'brute', weapon: 'club', hp: 260, dmg: 20, speed: 3.2, scale: 1.45, xp: 80, mon: [24, 50], element: 'lightning', poise: 6,
      look: look({ build: 2, outfit: '#1a1a24', outfit2: '#3a2a55', accent: '#9b7bff', mask: 'oni', hairStyle: 0 }), drops: [{ id: 'storm_shard', chance: 0.6, qty: [1, 2] }, { id: 'oni_horn', chance: 0.4, qty: [1, 1] }], gearChance: 0.25 }),
    E({ id: 'guard', name: 'Lantern Guard', ai: 'ally', weapon: 'staff', hp: 400, dmg: 6, speed: 4.4, xp: 0, mon: [0, 0], gearChance: 0,
      look: look({ outfit: '#26324d', outfit2: '#d8d8e0', accent: '#ffd23f', mask: 'none', hairStyle: 0 }) }),
    E({ id: 'clone', name: 'Hollow Clone', ai: 'agent', weapon: 'kunai', hp: 40, dmg: 10, speed: 6, xp: 5, mon: [0, 0], gearChance: 0, element: 'fire',
      look: look({ outfit: '#0e0e14', outfit2: '#1e1e2a', accent: '#ff3b5c', mask: 'hollow', hairStyle: 4, hairColor: '#e8e8f0', coat: true }) }),
  ].map((d) => [d.id, d]),
);

export interface BossDef {
  id: string;
  name: string;
  title: string;
  hp: number;
  dmg: number;
  level: number;
  scale: number;
  element: Element;
  weapon: Weapon | 'club' | 'none';
  look: Look;
  xp: number;
  mon: number;
  loot: { slot: 'weapon' | 'chest' | 'head' | 'hands' | 'legs' | 'feet'; rarity: 3 | 4 }[];
}

export const BOSSES: Record<string, BossDef> = {
  gorrum: {
    id: 'gorrum', name: 'Gorrum', title: 'The Iron Oni', hp: 900, dmg: 18, level: 5, scale: 1.9, element: 'fire', weapon: 'club', xp: 400, mon: 600,
    look: look({ build: 2, outfit: '#3d1f12', outfit2: '#1b1b22', accent: '#ff3b5c', mask: 'oni', skin: '#a87452', hairStyle: 0, hairColor: '#c2262e', coat: true }),
    loot: [{ slot: 'weapon', rarity: 3 }],
  },
  zaruk: {
    id: 'zaruk', name: 'Zaruk', title: 'Tyrant of the Dunes', hp: 1800, dmg: 24, level: 12, scale: 1.7, element: 'earth', weapon: 'staff', xp: 900, mon: 1500,
    look: look({ build: 2, outfit: '#d0a870', outfit2: '#6b4a2a', accent: '#ffd23f', mask: 'none', skin: '#7d5237', hairStyle: 4, hairColor: '#f2e27a', scarf: true, coat: true }),
    loot: [{ slot: 'chest', rarity: 3 }, { slot: 'feet', rarity: 3 }],
  },
  mizuchi: {
    id: 'mizuchi', name: 'Mizuchi', title: 'Spirit of the Mirror Falls', hp: 3000, dmg: 28, level: 19, scale: 1, element: 'water', weapon: 'none', xp: 1600, mon: 2600,
    look: look({}),
    loot: [{ slot: 'head', rarity: 4 }],
  },
  hollow: {
    id: 'hollow', name: 'The Hollow Mask', title: 'Master of the Syndicate', hp: 4200, dmg: 32, level: 26, scale: 1.15, element: 'fire', weapon: 'katana', xp: 2600, mon: 4000,
    look: look({ outfit: '#0e0e14', outfit2: '#1e1e2a', accent: '#ff3b5c', mask: 'hollow', hairStyle: 4, hairColor: '#e8e8f0', coat: true, build: 1 }),
    loot: [{ slot: 'weapon', rarity: 4 }, { slot: 'chest', rarity: 4 }],
  },
  hollow_final: {
    id: 'hollow_final', name: 'The Hollow Mask', title: 'Unbound', hp: 6500, dmg: 36, level: 30, scale: 1.2, element: 'fire', weapon: 'katana', xp: 5000, mon: 10000,
    look: look({ outfit: '#0e0e14', outfit2: '#3a0d18', accent: '#ff3b5c', mask: 'hollow', hairStyle: 4, hairColor: '#e8e8f0', coat: true, build: 1 }),
    loot: [{ slot: 'weapon', rarity: 4 }, { slot: 'head', rarity: 4 }, { slot: 'legs', rarity: 4 }],
  },
};
