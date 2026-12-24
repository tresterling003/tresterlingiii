export type EntityId = string;

export const TREE_SPECIES = ['oak', 'pine', 'birch', 'palm', 'blossom', 'bush'] as const;
export type TreeSpecies = (typeof TREE_SPECIES)[number];

export const SURFACES = ['natural', 'grass', 'sand', 'rock', 'soil', 'meadow', 'snow'] as const;
export type Surface = (typeof SURFACES)[number];

export type BuildingType = 'house' | 'cafe' | 'grocery' | 'lighthouse' | 'boathouse';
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
  type: 'sleep' | 'work' | 'rest' | 'cafe' | 'groceries' | 'park' | 'beach' | 'visit' | 'walk' | 'stuck';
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
  relations: Record<EntityId, number>;
  memories: Memory[];
}

/** One record per persistent thing. Only plain JSON: this is exactly what gets saved. */
export interface Entity {
  id: EntityId;
  kind: 'tree' | 'rock' | 'building' | 'prop' | 'place' | 'citizen';
  name?: string;
  x: number; y: number; z: number; ry: number;
  createdAt: number;
  ownerId?: EntityId | null;
  tree?: { species: TreeSpecies; size: number; plantedAt: number; mature: boolean };
  rock?: { size: number; shape: number };
  building?: { type: BuildingType; w: number; d: number; style: number; doorX: number; doorZ: number; lightsOn: boolean };
  prop?: { type: PropType; on?: boolean };
  /** Somewhere people go. Spots are flat x,z,ry triples in world metres. */
  place?: { type: 'cafe' | 'park' | 'beach' | 'pier' | 'woods'; spots: number[] };
  citizen?: Citizen;
}

export interface WorldEvent {
  id: number; t: number; type: string; text: string; entities: EntityId[];
}
export interface Rect { x0: number; z0: number; x1: number; z1: number }
