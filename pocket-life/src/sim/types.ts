export type EntityId = string;

export const TREE_SPECIES = ['oak', 'pine', 'birch', 'palm', 'blossom', 'bush'] as const;
export type TreeSpecies = (typeof TREE_SPECIES)[number];

export const SURFACES = ['natural', 'grass', 'sand', 'rock', 'soil', 'meadow', 'snow'] as const;
export type Surface = (typeof SURFACES)[number];

export const BUILDING_TYPES = ['house', 'cafe', 'grocery', 'lighthouse', 'boathouse', 'barn', 'windmill', 'hall', 'flats', 'statue', 'balloon', 'ferris', 'carousel', 'castle'] as const;
export type BuildingType = (typeof BUILDING_TYPES)[number];
export const ANIMALS = ['sheep', 'cow', 'horse', 'deer', 'dog', 'rabbit', 'chicken', 'duck'] as const;
export type AnimalSpecies = (typeof ANIMALS)[number];
export const WEATHERS = ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog'] as const;
export type WeatherType = (typeof WEATHERS)[number];
export interface Weather { type: WeatherType; until: number; /** Depth of lying snow, 0 to 1. */ snow: number }

/** The person you live as. Money is whole cents and always equals the ledger. */
export interface Player {
  look: Look; homeId: EntityId; insideId: EntityId | null; money: number;
  food: number; energy: number;
  /** Day each person was last chatted to, so friendship grows by days and not by clicks. */
  talked: Record<EntityId, number>;
  /** Owns a bicycle. */
  bike?: boolean;
  shifts: number; served: number; perfect: number;
}
/** `in` is a building with a fixture id as `spot`, or the player with `spot` 'bag'. */
export interface Item { type: string; at: { in: EntityId; spot: string } }
export interface LedgerEntry { id: number; t: number; from: EntityId | 'outside'; to: EntityId | 'outside'; cents: number; what: string }
export type PropType = 'lamp' | 'bench' | 'fountain' | 'pier' | 'boat' | 'table';

export interface Look {
  skin: string; hair: string; hairStyle: number; top: string; bottom: string; shoes: string;
  height: number; build: number; hat: boolean;
}
export interface Memory {
  t: number; type: string; text: string; importance: number;
  with: EntityId[]; feeling: number; source: 'experienced' | 'witnessed' | 'told';
}
export interface Activity {
  type: 'sleep' | 'work' | 'rest' | 'cafe' | 'groceries' | 'park' | 'beach' | 'visit' | 'walk' | 'party' | 'stuck';
  label: string; placeId: EntityId | null; until: number;
}
export interface Citizen {
  age: number; occupation: string; homeId: EntityId; workId: EntityId | null;
  /** Shift start and end hour, and weekdays worked (0 = Monday). */
  shift: [number, number] | null; workdays: number[];
  sleep: [number, number];
  traits: { outgoing: number; active: number };
  needs: { food: number; company: number };
  look: Look; activity: Activity;
  /** Remaining walk as flat x,z pairs; empty when standing still. */
  path: number[]; insideId: EntityId | null;
  /** Where the current walk ends. */
  goal: { x: number; z: number; ry: number; insideId: EntityId | null } | null;
  /** Standing still to talk to you until this moment. */
  heldUntil?: number;
  /** Whole cents, and the day of the last wage. */
  money?: number; paid?: number;
  relations: Record<EntityId, number>;
  memories: Memory[];
}

/** One record per persistent thing. Only plain JSON: this is exactly what gets saved. */
export interface Entity {
  id: EntityId;
  kind: 'tree' | 'rock' | 'building' | 'prop' | 'place' | 'citizen' | 'animal' | 'player' | 'item' | 'find' | 'bed';
  name?: string;
  x: number; y: number; z: number; ry: number;
  createdAt: number;
  ownerId?: EntityId | null;
  tree?: { species: TreeSpecies; size: number; plantedAt: number; mature: boolean };
  rock?: { size: number; shape: number };
  building?: { type: BuildingType; w: number; d: number; style: number; doorX: number; doorZ: number; lightsOn: boolean; /** Set by hand; overrides the usual habits. */ lights?: 'on' | 'off'; /** Open doors and drawers inside. */ open?: string[]; till?: number; /** Furniture bought by post, and wall colour. */ extras?: string[]; paper?: string; /** Sales since the books were last closed. */ sold?: number; /** Set when you own it as a business. */ yours?: { level: number; last: number; since: number } };
  prop?: { type: PropType; on?: boolean };
  /** Somewhere people go. Spots are flat x,z,ry triples in world metres. */
  place?: { type: 'cafe' | 'park' | 'beach' | 'pier' | 'woods'; spots: number[] };
  citizen?: Citizen;
  animal?: { species: AnimalSpecies; homeX: number; homeZ: number; tx: number; tz: number; rest: number };
  player?: Player;
  item?: Item;
  /** A garden bed: what is planted, how far along (0 to 1), and when the soil dries out. */
  bed?: { crop: string | null; grown: number; wet: number };
  /** Something hidden outdoors for you to find. */
  find?: { type: 'shell' | 'lost'; name: string };
}

export interface WorldEvent {
  id: number; t: number; type: string; text: string; entities: EntityId[];
}
export interface Rect { x0: number; z0: number; x1: number; z1: number }
