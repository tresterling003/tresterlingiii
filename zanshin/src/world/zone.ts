import * as THREE from 'three';
import type { Look, Weapon, ZoneId } from '../types';
import type { Collision } from './collision';

export type InteractKind = 'npc' | 'forge' | 'market' | 'board' | 'travel' | 'ore' | 'meditate' | 'shard' | 'chest';

export interface Interactable {
  id: string;
  kind: InteractKind;
  pos: THREE.Vector3;
  radius: number;
  label: string;
  data?: Record<string, unknown>;
  used?: boolean;
  respawn?: number;
  obj?: THREE.Object3D;
}

export interface NpcSpawn {
  id: string;
  name: string;
  title: string;
  look: Look;
  weapon: Weapon | 'none';
  pos: THREE.Vector3;
  yaw: number;
  idle?: 'stand' | 'meditate' | 'talk';
  wander?: number;
}

export interface Camp {
  id: string;
  pos: THREE.Vector3;
  radius: number;
  types: string[];
  count: number;
  level: [number, number];
  respawn: number;
  /** Only spawns while this quest event is active (e.g. the gate siege). */
  event?: string;
}

export interface SkyDef {
  top: number;
  horizon: number;
  bottom: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  sun: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunDir: THREE.Vector3;
  stars?: boolean;
  moon?: boolean;
  clouds?: number;
}

export type Weather = 'none' | 'petals' | 'sand' | 'rain' | 'mist' | 'embers';

export interface Zone {
  id: ZoneId;
  name: string;
  subtitle: string;
  levelRange: [number, number];
  group: THREE.Group;
  collision: Collision;
  sky: SkyDef;
  weather: Weather;
  spawn: THREE.Vector3;
  spawnYaw: number;
  pois: Record<string, THREE.Vector3>;
  npcs: NpcSpawn[];
  camps: Camp[];
  interactables: Interactable[];
  /** Top-down minimap background. */
  map: HTMLCanvasElement;
  mapScale: number; // world units covered by the map image (square, centred on 0,0)
  mood: 'village' | 'desert' | 'falls' | 'rain' | 'night';
  /** Points that emit fire/ember particles (forges, braziers). */
  fires?: THREE.Vector3[];
  update(dt: number, time: number): void;
  dispose(): void;
}

export interface ZoneBuildOpts {
  quality: 'low' | 'medium' | 'high';
  night: boolean;
  shadows: boolean;
}

/** Draws a minimap image from the heightfield + a colour function. */
export function drawMap(size: number, worldSize: number, colorAt: (x: number, z: number) => string, extra?: (g: CanvasRenderingContext2D, toPx: (x: number, z: number) => [number, number]) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const step = 4;
  for (let py = 0; py < size; py += step) {
    for (let px = 0; px < size; px += step) {
      const x = (px / size - 0.5) * worldSize;
      const z = (py / size - 0.5) * worldSize;
      g.fillStyle = colorAt(x, z);
      g.fillRect(px, py, step, step);
    }
  }
  const toPx = (x: number, z: number): [number, number] => [(x / worldSize + 0.5) * size, (z / worldSize + 0.5) * size];
  extra?.(g, toPx);
  return c;
}
