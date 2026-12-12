export type Element = 'fire' | 'water' | 'lightning' | 'wind' | 'earth';
export type Weapon = 'katana' | 'kunai' | 'staff' | 'fists';
export type MoveStyle = 'glide' | 'flash' | 'leap';
export type Path = 'guardian' | 'outlaw';
export type ZoneId = 'village' | 'desert' | 'falls' | 'rain';
export type Slot = 'head' | 'chest' | 'hands' | 'legs' | 'feet' | 'weapon';
export type Rarity = 0 | 1 | 2 | 3 | 4;
export type Team = 'player' | 'enemy';

export interface Look {
  build: number; // 0 lean, 1 athletic, 2 broad
  hairStyle: number;
  hairColor: string;
  skin: string;
  eyes: string;
  outfit: string;
  outfit2: string;
  accent: string;
  mask: string; // cosmetic id ('none', 'cloth', 'fox', ...)
  headband: boolean;
  scarf: boolean;
  coat: boolean;
}

export interface CharacterDef {
  name: string;
  path: Path;
  mentor: string;
  element: Element;
  weapon: Weapon;
  move: MoveStyle;
  look: Look;
}

export interface Stats {
  might: number;
  vitality: number;
  defense: number;
  focus: number;
  crit: number;
}

export interface GearItem {
  uid: string;
  kind: 'gear';
  name: string;
  slot: Slot;
  rarity: Rarity;
  level: number;
  stats: Stats;
  weight: number;
  value: number;
}

export interface StackItem {
  uid: string;
  kind: 'stack';
  id: string; // ITEMS key
  qty: number;
}

export type Item = GearItem | StackItem;

export interface QuestState {
  active: string | null;
  step: number;
  progress: number;
  done: string[];
}

export interface Bounty {
  id: string;
  zone: ZoneId;
  target: string; // enemy kind or 'any'
  n: number;
  progress: number;
  reward: number;
}

export interface SaveData {
  version: 1;
  char: CharacterDef;
  level: number;
  xp: number;
  mon: number;
  inventory: Item[];
  equipped: Partial<Record<Slot, GearItem>>;
  skills: Record<string, number>;
  skillPoints: number;
  jutsuRanks: number[]; // index 0..4 (4 = ultimate)
  quest: QuestState;
  zone: ZoneId;
  pos: [number, number, number] | null;
  feats: string[];
  shards: string[];
  ownedCosmetics: string[];
  bagBonus: number;
  recipes: string[];
  bounty: Bounty | null;
  counters: Record<string, number>;
  playTime: number;
  ultUnlocked: boolean;
  nightUnlocked: boolean;
  created: number;
}

export interface Settings {
  quality: 'low' | 'medium' | 'high';
  sensitivity: number;
  invertY: boolean;
  music: number;
  sfx: number;
  touchScale: number;
  touchOpacity: number;
  showFps: boolean;
  rumble: boolean;
  autoTarget: boolean;
  camDistance: number;
}
