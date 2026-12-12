import * as THREE from 'three';
import { CharacterModel } from '../three/character';
import { CLIPS, type LocoParams } from '../three/anim';
import type { NpcSpawn } from '../world/zone';
import type { Collision } from '../world/collision';
import { dampAngle, damp } from '../core/math';

/** Friendly villagers, quest givers and merchants. */
export class Npc {
  readonly def: NpcSpawn;
  readonly model: CharacterModel;
  readonly pos: THREE.Vector3;
  yaw: number;
  private baseYaw: number;
  private loco: LocoParams;
  private wanderTo: THREE.Vector3 | null = null;
  private waitT = Math.random() * 4;
  private talkT = 0;
  readonly home: THREE.Vector3;
  /** '!' new quest step, '?' turn-in, '' none, '$' shop. */
  marker: '' | '!' | '?' | '$' | '⚒' = '';

  constructor(def: NpcSpawn, col: Collision, quality: 'low' | 'medium' | 'high') {
    this.def = def;
    this.model = new CharacterModel(def.look, { weapon: def.weapon === 'none' ? 'fists' : def.weapon, outline: quality !== 'low', shadow: quality === 'high' });
    this.pos = def.pos.clone();
    this.pos.y = col.groundAt(this.pos.x, this.pos.z, this.pos.y + 40, 0);
    this.home = this.pos.clone();
    this.yaw = this.baseYaw = def.yaw;
    this.loco = { speed: 0, grounded: true, vy: 0, airTime: 0, glide: false, wall: 'none', block: false, combat: false, sprint: false, meditate: def.idle === 'meditate', turn: 0, localVel: { x: 0, z: 0 }, weapon: def.weapon };
    if (def.weapon === 'none') this.model.setWeaponVisible(false);
  }

  get id() {
    return this.def.id;
  }

  talk() {
    this.talkT = 3;
    if (this.def.idle !== 'meditate') this.model.anim.play(CLIPS.talk);
  }

  update(dt: number, playerPos: THREE.Vector3, col: Collision) {
    const dx = playerPos.x - this.pos.x, dz = playerPos.z - this.pos.z;
    const near = dx * dx + dz * dz < 36;
    let speed = 0;
    if (this.talkT > 0) this.talkT -= dt;
    if (near && this.def.idle !== 'meditate') {
      this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 5, dt);
      this.wanderTo = null;
    } else if (this.def.wander && this.def.idle !== 'meditate') {
      if (this.wanderTo) {
        const wx = this.wanderTo.x - this.pos.x, wz = this.wanderTo.z - this.pos.z;
        const d = Math.hypot(wx, wz);
        if (d < 0.4) {
          this.wanderTo = null;
          this.waitT = 2 + Math.random() * 5;
        } else {
          speed = 1.5;
          this.pos.x += (wx / d) * speed * dt;
          this.pos.z += (wz / d) * speed * dt;
          this.yaw = dampAngle(this.yaw, Math.atan2(wx, wz), 6, dt);
          this.pos.y = col.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6);
        }
      } else {
        this.waitT -= dt;
        if (this.waitT <= 0) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * this.def.wander;
          this.wanderTo = new THREE.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
        }
      }
    } else {
      this.yaw = dampAngle(this.yaw, this.baseYaw, 2, dt);
    }
    this.loco.speed = damp(this.loco.speed, speed, 10, dt);
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
    this.model.update(dt, this.loco);
  }

  dispose() {
    this.model.dispose();
  }
}
