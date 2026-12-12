import * as THREE from 'three';
import { CharacterModel } from '../three/character';
import { CLIPS, type LocoParams } from '../three/anim';
import type { Look, Team } from '../types';
import type { Collision } from '../world/collision';
import type { Ctx, HitInfo } from '../game/ctx';
import { clamp, dampAngle } from '../core/math';

export const GRAVITY = 28;
const tmpV = new THREE.Vector3();
const tmpN = new THREE.Vector3();

export type ActorState = 'free' | 'attack' | 'hitstun' | 'air' | 'knockdown' | 'dead' | 'cast' | 'dodge' | 'telegraph' | 'stunned' | 'meditate';

let nextId = 1;

export class Actor {
  readonly id = nextId++;
  team: Team;
  name = '';
  level = 1;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  radius = 0.45;
  height = 1.8;
  hp = 100;
  maxHp = 100;
  model: CharacterModel;
  grounded = true;
  airTime = 0;
  state: ActorState = 'free';
  stateT = 0;
  hitstop = 0;
  /** Juggle: when launched, gravity is reduced while being hit. */
  juggleT = 0;
  stun = 0;
  burn = 0;
  burnTick = 0;
  invuln = 0;
  guard = 0; // temporary damage reduction (0..1)
  guardT = 0;
  dead = false;
  speed = 0;
  turnRate = 0;
  heavy = false;
  readonly loco: LocoParams;
  blockedWall = false;
  wallNormal = new THREE.Vector2();
  onWater = false;
  scale: number;
  lastHitBy: Actor | null = null;
  poise = 0;
  poiseMax = 0;
  poiseT = 0;

  constructor(look: Look, weapon: string, team: Team, opts: { scale?: number; outline?: boolean; shadow?: boolean } = {}) {
    this.team = team;
    this.scale = opts.scale ?? 1;
    this.model = new CharacterModel(look, { weapon, scale: this.scale, outline: opts.outline, shadow: opts.shadow });
    this.height = 1.8 * this.scale;
    this.radius = 0.45 * Math.max(1, this.scale * 0.85);
    this.loco = { speed: 0, grounded: true, vy: 0, airTime: 0, glide: false, wall: 'none', block: false, combat: false, sprint: false, meditate: false, turn: 0, localVel: { x: 0, z: 0 }, weapon };
  }

  get alive() {
    return !this.dead;
  }

  center(out: THREE.Vector3) {
    return out.set(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z);
  }

  facing(out: THREE.Vector3) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  faceTowards(x: number, z: number, dt: number, rate = 14) {
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    const prev = this.yaw;
    this.yaw = rate >= 100 ? want : dampAngle(this.yaw, want, rate, dt);
    this.turnRate = dt > 0 ? (this.yaw - prev) / dt : 0;
  }

  setState(s: ActorState) {
    this.state = s;
    this.stateT = 0;
  }

  /** Gravity, ground snapping, wall collision. stepUp = max climbable ledge. */
  physics(dt: number, col: Collision, opts: { gravityMul?: number; stepUp?: number; maxSlopeY?: number } = {}) {
    const gMul = opts.gravityMul ?? 1;
    const step = opts.stepUp ?? 0.65;
    if (this.juggleT > 0) this.juggleT -= dt;
    const juggle = this.juggleT > 0 && !this.grounded;
    if (!this.grounded) {
      this.vel.y -= GRAVITY * gMul * (juggle ? 0.35 : 1) * dt;
      if (juggle && this.vel.y < -4) this.vel.y = -4;
      this.airTime += dt;
    }
    const ox = this.pos.x, oz = this.pos.z;
    const oldGround = col.groundAt(ox, oz, this.pos.y, step);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;

    // horizontal collisions
    const res = col.resolve(this.pos, this.radius, this.height, this.grounded ? step : 0.05);
    this.blockedWall = res.blocked;
    if (res.blocked) this.wallNormal.set(res.nx, res.nz);

    // steep terrain acts like a wall
    const ground = col.groundAt(this.pos.x, this.pos.z, this.pos.y, step);
    const terr = col.terrain(this.pos.x, this.pos.z);
    if (ground === terr && terr > this.pos.y + (this.grounded ? 0.05 : 0.3)) {
      col.hf.normalAt(this.pos.x, this.pos.z, tmpN);
      if (tmpN.y < (opts.maxSlopeY ?? 0.62)) {
        this.pos.x = ox;
        this.pos.z = oz;
        this.blockedWall = true;
        const l = Math.hypot(tmpN.x, tmpN.z) || 1;
        this.wallNormal.set(tmpN.x / l, tmpN.z / l);
      }
    }
    const g2 = col.groundAt(this.pos.x, this.pos.z, this.pos.y, step);
    const ceil = col.ceilingAt(this.pos.x, this.pos.z, this.pos.y, this.height);
    if (this.vel.y > 0 && this.pos.y + this.height > ceil) {
      this.pos.y = ceil - this.height;
      this.vel.y = 0;
    }
    const wasGrounded = this.grounded;
    if (this.pos.y <= g2 + 0.001 && this.vel.y <= 0.01) {
      this.pos.y = g2;
      this.vel.y = 0;
      this.grounded = true;
      this.airTime = 0;
    } else if (wasGrounded && this.vel.y <= 0 && this.pos.y - g2 < 0.45 && g2 > oldGround - 0.9) {
      // stick to slopes / stairs going down
      this.pos.y = g2;
      this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
    this.onWater = this.grounded && col.waterAt(this.pos.x, this.pos.z) >= this.pos.y - 0.05 && col.waterAt(this.pos.x, this.pos.z) > col.terrain(this.pos.x, this.pos.z);
    // fell out of the world
    if (this.pos.y < col.terrain(this.pos.x, this.pos.z) - 5) {
      this.pos.y = col.terrain(this.pos.x, this.pos.z) + 1;
      this.vel.set(0, 0, 0);
    }
    return wasGrounded;
  }

  /** Updates statuses; returns false when the actor is frozen by hitstop this frame. */
  tickStatus(dt: number, ctx: Ctx): boolean {
    if (this.invuln > 0) this.invuln -= dt;
    if (this.guardT > 0) {
      this.guardT -= dt;
      if (this.guardT <= 0) this.guard = 0;
    }
    if (this.poiseT > 0) {
      this.poiseT -= dt;
      if (this.poiseT <= 0) this.poise = this.poiseMax;
    }
    if (this.burn > 0 && !this.dead) {
      this.burn -= dt;
      this.burnTick -= dt;
      if (this.burnTick <= 0) {
        this.burnTick = 0.5;
        const d = Math.max(1, Math.round(this.maxHp * 0.012));
        this.hp -= d;
        ctx.floatText(this.center(tmpV), String(d), 'dmg burn');
        ctx.vfx.burst(this.center(tmpV), { count: 4, color: 0xffa23a, color2: 0xff3a1a, speed: 2, up: 2, life: 0.5, size: 0.3 });
        if (this.hp <= 0) this.die(ctx);
      }
    }
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return false;
    }
    return true;
  }

  /** Default hit reaction (enemies override parts of this). */
  react(h: HitInfo, ctx: Ctx) {
    if (this.dead) return;
    const launched = h.lift > 6;
    const flinch = !h.noFlinch && (this.poiseMax === 0 || this.poise <= 0 || h.stagger);
    if (this.poiseMax > 0) {
      this.poise -= h.stagger ? 3 : 1;
      this.poiseT = 3;
    }
    if (h.stun) this.stun = Math.max(this.stun, h.stun);
    if (h.burn) this.burn = Math.max(this.burn, h.burn);
    if (!flinch && !launched) {
      this.model.flash(0xffffff, 0.08);
      return;
    }
    const kb = h.knock * (this.heavy ? 0.4 : 1);
    this.vel.x = h.dir.x * kb;
    this.vel.z = h.dir.z * kb;
    if (h.pull) {
      this.vel.x += h.pull.x;
      this.vel.z += h.pull.z;
    }
    if (h.lift !== 0 && !(this.heavy && h.lift > 0 && h.lift < 10)) {
      if (h.lift > 0) {
        this.vel.y = Math.max(this.vel.y, h.lift * (this.heavy ? 0.6 : 1));
        this.grounded = false;
        this.juggleT = 1.1;
      } else {
        this.vel.y = h.lift;
      }
    } else if (!this.grounded) {
      // keep floating while being comboed in the air
      this.vel.y = Math.max(this.vel.y, 3.6);
      this.juggleT = 0.9;
    }
    this.model.flash(0xffffff, 0.1);
    if (h.stagger && this.grounded && h.lift <= 6 || h.lift < -6) {
      this.setState('knockdown');
      this.model.anim.play(CLIPS.knockdown);
    } else if (!this.grounded || launched) {
      this.setState('air');
      this.model.anim.play(CLIPS.hitBig);
    } else {
      this.setState('hitstun');
      this.model.anim.play(h.knock > 5 ? CLIPS.hitBig : CLIPS.hit);
    }
  }

  die(ctx: Ctx) {
    if (this.dead) return;
    this.dead = true;
    this.hp = 0;
    this.setState('dead');
    this.model.anim.play(CLIPS.death);
    void ctx;
  }

  /** Feeds locomotion params to the animator and syncs the model transform. */
  syncModel(dt: number, combat: boolean) {
    const l = this.loco;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    l.speed = this.grounded ? hs : hs;
    l.grounded = this.grounded;
    l.vy = this.vel.y;
    l.airTime = this.airTime;
    l.combat = combat;
    l.turn = clamp(this.turnRate, -12, 12);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    l.localVel.x = this.vel.x * c - this.vel.z * s;
    l.localVel.z = this.vel.x * s + this.vel.z * c;
    l.heavy = this.heavy;
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
    this.model.update(dt, l);
  }

  dispose() {
    this.model.dispose();
  }
}
