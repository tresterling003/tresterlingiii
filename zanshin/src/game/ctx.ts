import type * as THREE from 'three';
import type { Input } from '../core/input';
import type { Audio } from '../core/audio';
import type { VFX } from '../three/vfx';
import type { CameraRig } from '../three/camera';
import type { Collision } from '../world/collision';
import type { Zone } from '../world/zone';
import type { SaveData, Settings, Element } from '../types';
import type { Derived } from '../systems/stats';
import type { QEvent } from '../systems/quests';
import type { Actor } from '../entities/actor';
import type { Player } from '../entities/player';
import type { Enemy } from '../entities/enemy';
import type { Projectiles } from '../entities/projectile';
import type { ScreenFX } from '../ui/screenfx';
import type { JutsuSystem } from './jutsu';

export interface HitInfo {
  attacker: Actor | null;
  dmg: number;
  crit?: boolean;
  knock: number;
  lift: number;
  dir: THREE.Vector3;
  stagger?: boolean;
  element?: Element | 'none';
  kind: 'melee' | 'jutsu' | 'projectile' | 'ult' | 'boss';
  hitstop?: number;
  unblockable?: boolean;
  stun?: number;
  burn?: number;
  noFlinch?: boolean;
  pull?: THREE.Vector3;
  point?: THREE.Vector3;
  /** Damage that has not had the target's defence applied yet (projectiles). */
  raw?: boolean;
}

export interface Ctx {
  scene: THREE.Scene;
  vfx: VFX;
  audio: Audio;
  input: Input;
  cam: CameraRig;
  col: Collision;
  zone: Zone;
  time: number;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectiles;
  jutsu: JutsuSystem;
  screen: ScreenFX;
  save: SaveData;
  derived: Derived;
  settings: Settings;
  /** Applies damage + reactions; returns true when the hit landed (not blocked/dodged). */
  hit(target: Actor, h: HitInfo): boolean;
  slowmo(scale: number, dur: number): void;
  quest(ev: QEvent): void;
  toast(text: string, kind?: 'info' | 'good' | 'warn' | 'loot'): void;
  floatText(pos: THREE.Vector3, text: string, cls: string): void;
  spawnEnemy(type: string, pos: THREE.Vector3, level: number, opts?: { boss?: string; aggro?: boolean; campId?: string }): Enemy;
  attackTokens: Set<Actor>;
}
