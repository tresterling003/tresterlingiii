import * as THREE from 'three';
import { Actor } from './actor';
import type { Enemy } from './enemy';
import type { Ctx } from '../game/ctx';
import { weaponMoves, CLIPS, type AttackDef } from '../three/anim';
import { Trail } from '../three/vfx';
import type { CharacterDef } from '../types';
import { ELEMENTS, jutsuFor, type JutsuDef } from '../data/jutsu';
import { angleDiff, clamp, damp } from '../core/math';
import { countItem, removeStack } from '../systems/inventory';
import { rollDamage } from '../systems/stats';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const tmp3 = new THREE.Vector3();
const mv = new THREE.Vector3();

type AttackKind = 'light' | 'heavy' | 'launcher' | 'slam' | 'charged' | 'air' | 'dive';

interface StyleDef {
  jumpV: number;
  maxJumps: number;
  sprint: number;
  wallMax: number;
  airDashes: number;
  glide: boolean;
  blink: boolean;
  softLand: boolean;
}

const JUTSU_KEYS = ['j1', 'j2', 'j3', 'j4', 'ult'] as const;

export const STYLES: Record<string, StyleDef> = {
  glide: { jumpV: 10, maxJumps: 3, sprint: 12.5, wallMax: 1.3, airDashes: 1, glide: true, blink: false, softLand: false },
  flash: { jumpV: 10, maxJumps: 2, sprint: 18, wallMax: 3.2, airDashes: 2, glide: false, blink: true, softLand: false },
  leap: { jumpV: 13, maxJumps: 3, sprint: 12.5, wallMax: 1.6, airDashes: 1, glide: false, blink: false, softLand: true },
};

export const RUN_SPEED = 7.5;

export class Player extends Actor {
  char: CharacterDef;
  style: StyleDef;
  moves: ReturnType<typeof weaponMoves>;
  jutsu: JutsuDef[];
  ki = 100;
  maxKi = 100;
  ult = 0;
  // melee
  atk: AttackDef | null = null;
  atkKind: AttackKind = 'light';
  atkT = 0;
  atkHitIdx = 0;
  atkHitSomething = false;
  comboIdx = 0;
  airIdx = 0;
  sinceAttack = 10;
  buffer: 'light' | 'heavy' | null = null;
  bufferT = 0;
  /** A jutsu pressed mid-swing is remembered and fired at the next cancel point. */
  jBuffer = -1;
  jBufferT = 0;
  heavyHeld = false;
  heavyHold = 0;
  pursuitT = 0;
  pursuitTarget: Enemy | null = null;
  // movement
  jumps = 0;
  airDashes = 0;
  airDashT = 0;
  gliding = false;
  wallT = -1;
  wallCd = 0;
  dodgeT = 0;
  dodgeCd = 0;
  readonly dodgeDir = new THREE.Vector3();
  sprinting = false;
  blocking = false;
  blockT = 0;
  // targeting
  lock: Enemy | null = null;
  soft: Enemy | null = null;
  readonly lockPoint = new THREE.Vector3();
  // jutsu
  cds = [0, 0, 0, 0, 0];
  castT = 0;
  castDur = 0;
  castControl = false;
  castGravity = 0;
  private frameDt = 1 / 60;
  throwCd = 0;
  healCd = 0;
  healLeft = 0;
  subCd = 0;
  // combo meter
  combo = 0;
  comboTimer = 0;
  bestCombo = 0;
  inCombatT = 0;
  meditating = false;
  trails: Trail[] = [];
  private ghostT = 0;
  private landFx = 0;
  private fallStartY = 0;
  private lastGroundY = 0;
  deathT = 0;

  constructor(char: CharacterDef, ctxScene: THREE.Scene, quality: 'low' | 'medium' | 'high') {
    super(char.look, char.weapon, 'player', { outline: true, shadow: quality !== 'low' });
    this.char = char;
    this.name = char.name;
    this.style = STYLES[char.move];
    this.moves = weaponMoves(char.weapon);
    this.jutsu = jutsuFor(char.element);
    const col = ELEMENTS[char.element].color;
    for (let i = 0; i < this.model.weapons.length; i++) {
      const t = new Trail(col, quality === 'low' ? 10 : 16);
      ctxScene.add(t.mesh);
      this.trails.push(t);
    }
  }

  get element() {
    return ELEMENTS[this.char.element];
  }

  /** Re-applies look/weapon after customisation. */
  refreshLook(char: CharacterDef, scene: THREE.Scene) {
    this.char = char;
    this.model.rebuild(char.look, char.weapon);
    this.moves = weaponMoves(char.weapon);
    this.jutsu = jutsuFor(char.element);
    this.style = STYLES[char.move];
    this.loco.weapon = char.weapon;
    for (const t of this.trails) t.mesh.removeFromParent();
    this.trails = [];
    for (let i = 0; i < this.model.weapons.length; i++) {
      const t = new Trail(ELEMENTS[char.element].color, 16);
      scene.add(t.mesh);
      this.trails.push(t);
    }
  }

  // ---------------------------------------------------------------------------------
  update(dt: number, ctx: Ctx) {
    const inp = ctx.input;
    if (!this.tickStatus(dt, ctx)) {
      // hitstop: freeze pose, keep the trail alive
      this.updateTrails(0.0001);
      return;
    }
    const d = ctx.derived;
    this.frameDt = dt;
    this.maxHp = d.maxHp;
    this.maxKi = d.maxKi;
    this.timers(dt, ctx);

    if (this.dead) {
      this.deathT += dt;
      this.vel.x = damp(this.vel.x, 0, 4, dt);
      this.vel.z = damp(this.vel.z, 0, 4, dt);
      this.physics(dt, ctx.col);
      this.syncModel(dt, true);
      this.updateTrails(dt);
      return;
    }

    this.updateTargets(ctx);
    const mag = Math.min(1, Math.hypot(inp.move.x, inp.move.y));
    ctx.cam.moveDir(inp.move.x, inp.move.y, mv);
    if (mv.lengthSq() > 0) mv.normalize();

    // global actions available in most states
    if (inp.pressed('lock')) this.toggleLock(ctx);
    if (inp.pressed('cycleL')) this.cycleLock(ctx, -1);
    if (inp.pressed('cycleR')) this.cycleLock(ctx, 1);
    if (inp.pressed('heal')) this.useHeal(ctx);

    const st = this.state;
    if (st === 'hitstun' || st === 'air' || st === 'knockdown') {
      this.stateT += dt;
      if (inp.pressed('dodge')) this.trySubstitution(ctx);
    }
    if (this.stun > 0 && this.state !== 'dead') {
      this.stun -= dt;
    }

    let gravityMul = 1;
    switch (this.state) {
      case 'free':
        gravityMul = this.updateFree(dt, ctx, mag);
        break;
      case 'attack':
        gravityMul = this.updateAttack(dt, ctx, mag);
        break;
      case 'dodge':
        this.updateDodge(dt, ctx);
        break;
      case 'cast':
        this.castT += dt;
        // remember a jutsu pressed during recovery and fire it as soon as this one ends
        for (let i = 0; i < 5; i++) {
          if (ctx.input.pressed(JUTSU_KEYS[i])) {
            ctx.input.consume(JUTSU_KEYS[i]);
            this.jBuffer = i;
            this.jBufferT = 0.6;
          }
        }
        if (!this.castControl) {
          this.vel.x = damp(this.vel.x, 0, 10, dt);
          this.vel.z = damp(this.vel.z, 0, 10, dt);
          if (!this.grounded) gravityMul = 0.25;
        } else gravityMul = this.castGravity;
        if (this.castT >= this.castDur) {
          this.castControl = false;
          this.setState('free');
        }
        break;
      case 'hitstun':
        this.vel.x = damp(this.vel.x, 0, 6, dt);
        this.vel.z = damp(this.vel.z, 0, 6, dt);
        if (this.stateT > 0.38 && this.grounded) this.setState('free');
        break;
      case 'air':
        if (this.grounded && this.stateT > 0.1) {
          this.setState('knockdown');
          this.model.anim.play(CLIPS.knockdown, 1.6);
          ctx.vfx.puff(this.pos, { count: 6, color: 0xb9a88a, speed: 2, up: 1, life: 0.6, size: 1, sizeEnd: 2, radius: 0.5 });
        }
        break;
      case 'knockdown':
        this.vel.x = damp(this.vel.x, 0, 8, dt);
        this.vel.z = damp(this.vel.z, 0, 8, dt);
        // quick rise
        if (this.stateT > 0.35 && (inp.pressed('jump') || mag > 0.5) && this.stateT < 0.85) {
          this.model.anim.play(CLIPS.getUp, 1.6);
          this.stateT = 0.85;
          this.invuln = 0.4;
        }
        if (this.stateT > 0.95) {
          this.setState('free');
          this.invuln = Math.max(this.invuln, 0.3);
        }
        break;
      case 'meditate':
        this.vel.set(0, this.vel.y, 0);
        this.loco.meditate = true;
        if (this.stateT > 0.8 && (mag > 0.3 || inp.pressed('jump') || inp.pressed('light'))) {
          this.loco.meditate = false;
          this.meditating = false;
          this.setState('free');
        }
        this.stateT += dt;
        break;
    }

    // physics
    const wasGrounded = this.grounded;
    const vyBefore = this.vel.y;
    this.physics(dt, ctx.col, { gravityMul, stepUp: 0.65 });
    if (!wasGrounded && this.grounded) this.onLand(ctx, vyBefore);
    if (this.grounded) {
      this.jumps = 0;
      this.airDashes = 0;
      this.airIdx = 0;
      this.gliding = false;
      this.lastGroundY = this.pos.y;
      this.fallStartY = this.pos.y;
    } else if (this.vel.y > 0) this.fallStartY = Math.max(this.fallStartY, this.pos.y);

    // fx + model
    this.loco.glide = this.gliding;
    this.loco.wall = this.wallT >= 0 ? 'up' : 'none';
    this.loco.block = this.blocking;
    this.loco.sprint = this.sprinting;
    this.syncModel(dt, this.inCombatT > 0 || this.blocking);
    this.updateTrails(dt);
    this.updateGhosts(dt, ctx);
  }

  private timers(dt: number, ctx: Ctx) {
    for (let i = 0; i < 5; i++) if (this.cds[i] > 0) this.cds[i] = Math.max(0, this.cds[i] - dt);
    if (this.throwCd > 0) this.throwCd -= dt;
    if (this.healCd > 0) this.healCd -= dt;
    if (this.dodgeCd > 0) this.dodgeCd -= dt;
    if (this.wallCd > 0) this.wallCd -= dt;
    if (this.subCd > 0) this.subCd -= dt;
    if (this.pursuitT > 0) this.pursuitT -= dt;
    if (this.jBufferT > 0) {
      // a jutsu queued mid-swing waits for the swing's cancel window instead of being dropped
      this.jBufferT -= this.state === 'attack' || this.state === 'cast' ? dt * 0.35 : dt;
      if (this.jBufferT <= 0) this.jBuffer = -1;
    }
    if (this.bufferT > 0) {
      this.bufferT -= dt;
      if (this.bufferT <= 0) this.buffer = null;
    }
    this.sinceAttack += dt;
    if (this.inCombatT > 0) this.inCombatT -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    // ki regen
    const regen = (this.meditating ? 30 : this.inCombatT > 0 ? 6 : 12) * (1 + (ctx.save.skills.flow ?? 0) * 0.06);
    if (this.state !== 'cast') this.ki = Math.min(this.maxKi, this.ki + regen * dt);
    // health regen out of combat
    if (!this.dead && this.inCombatT <= 0 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * (this.meditating ? 0.12 : 0.025) * dt);
    if (this.healLeft > 0) {
      const h = Math.min(this.healLeft, this.maxHp * 0.16 * dt);
      this.healLeft -= h;
      this.hp = Math.min(this.maxHp, this.hp + h);
      if (Math.random() < dt * 14) ctx.vfx.burst(tmp.set(this.pos.x, this.pos.y + 0.3, this.pos.z), { count: 1, color: 0x7dff9a, speed: 0.4, up: 2.5, life: 0.8, size: 0.35, radius: 0.6, gravity: -1 });
    }
  }

  // ---------------------------------------------------------------------------------
  // Free movement
  private updateFree(dt: number, ctx: Ctx, mag: number): number {
    const inp = ctx.input;
    const d = ctx.derived;
    let gravityMul = 1;
    this.blocking = inp.held('block') && this.grounded;
    if (this.blocking) this.blockT += dt;
    else this.blockT = 0;
    if (inp.pressed('block')) this.blockT = 0;

    // sprint: hold dodge
    const wantSprint = (inp.held('dodge') && inp.holdTime('dodge') > 0.28) || inp.autoSprint;
    if (wantSprint && mag > 0.2 && !this.blocking) this.sprinting = true;
    if ((!inp.held('dodge') && !inp.autoSprint) || mag < 0.15) this.sprinting = false;
    if (this.sprinting && this.grounded && Math.random() < dt * 20) {
      ctx.vfx.puff(this.pos, { count: 1, color: 0xcfc2a8, speed: 0.6, up: 0.4, life: 0.5, size: 0.5, sizeEnd: 1.2, radius: 0.2, alpha: 0.5 });
    }

    const speed = (this.blocking ? 2.6 : this.sprinting ? this.style.sprint : RUN_SPEED) * d.speedMul;
    const wantX = mv.x * speed * mag, wantZ = mv.z * speed * mag;

    // wall run
    if (this.wallT >= 0) return this.updateWall(dt, ctx, mag);

    if (this.grounded) {
      const acc = mag > 0.05 ? 16 : 12;
      this.vel.x = damp(this.vel.x, wantX, acc, dt);
      this.vel.z = damp(this.vel.z, wantZ, acc, dt);
    } else if (this.airDashT > 0) {
      this.airDashT -= dt;
      gravityMul = 0.15;
    } else {
      const airSpeed = Math.max(speed, Math.hypot(this.vel.x, this.vel.z));
      const acc = this.gliding ? 2.5 : 3.5;
      if (mag > 0.05) {
        this.vel.x = damp(this.vel.x, mv.x * airSpeed * mag, acc, dt);
        this.vel.z = damp(this.vel.z, mv.z * airSpeed * mag, acc, dt);
      }
    }
    // facing
    if (this.lock && !this.sprinting && this.lock.alive && this.grounded) {
      this.faceTowards(this.lock.pos.x, this.lock.pos.z, dt, 12);
    } else if (mag > 0.1 && !this.gliding) {
      this.faceTowards(this.pos.x + mv.x, this.pos.z + mv.z, dt, this.grounded ? 14 : 6);
    } else if (this.gliding && Math.hypot(this.vel.x, this.vel.z) > 1) {
      this.faceTowards(this.pos.x + this.vel.x, this.pos.z + this.vel.z, dt, 3);
    } else this.turnRate = damp(this.turnRate, 0, 10, dt);

    // gliding
    if (this.gliding) {
      if (!inp.held('jump') || this.grounded) this.gliding = false;
      else {
        gravityMul = 0.12;
        if (this.vel.y < -2.6) this.vel.y = damp(this.vel.y, -2.6, 8, dt);
        // forward momentum
        tmp.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        const hs = Math.hypot(this.vel.x, this.vel.z);
        const target = Math.max(hs, 13 * d.speedMul);
        this.vel.x = damp(this.vel.x, tmp.x * target, 1.5, dt);
        this.vel.z = damp(this.vel.z, tmp.z * target, 1.5, dt);
        if (mag > 0.1) this.faceTowards(this.pos.x + mv.x, this.pos.z + mv.z, dt, 2.2);
        if (Math.random() < dt * 10) ctx.vfx.burst(this.center(tmp2), { count: 1, color: 0xe6fff4, speed: 1, life: 0.5, size: 0.2, radius: 0.8 });
      }
    } else if (!this.grounded && this.style.softLand && inp.held('jump') && this.vel.y < -6) {
      this.vel.y = damp(this.vel.y, -6, 6, dt); // leap style: controlled descent
    }

    // jumping
    if (inp.pressed('jump')) this.tryJump(ctx);

    // wall run start: pushing into a wall
    if (this.blockedWall && mag > 0.5 && this.wallCd <= 0 && !this.blocking) {
      const into = -(mv.x * this.wallNormal.x + mv.z * this.wallNormal.y);
      if (into > 0.6 && (this.sprinting || !this.grounded || Math.hypot(this.vel.x, this.vel.z) > 3)) {
        this.wallT = 0;
        this.gliding = false;
        this.faceTowards(this.pos.x - this.wallNormal.x, this.pos.z - this.wallNormal.y, dt, 100);
      }
    }

    // dodge / air dash
    if (inp.pressed('dodge') && this.dodgeCd <= 0) {
      if (this.grounded) this.startDodge(ctx, mag);
      else if (this.airDashes < this.style.airDashes) this.airDash(ctx, mag);
    }
    // attacks
    this.handleAttackInput(ctx);
    if (this.state !== 'free') return gravityMul;
    if (!this.handleJutsuInput(ctx)) this.flushJutsuBuffer(ctx);
    this.handleThrow(ctx);
    return gravityMul;
  }

  private updateWall(dt: number, ctx: Ctx, mag: number): number {
    const inp = ctx.input;
    this.wallT += dt;
    const max = this.style.wallMax;
    this.vel.y = this.wallT < max ? 9 : 4;
    this.vel.x = -this.wallNormal.x * 3;
    this.vel.z = -this.wallNormal.y * 3;
    this.sprinting = false;
    if (Math.random() < dt * 18) ctx.vfx.puff(this.pos, { count: 1, color: 0xcfc2a8, speed: 0.8, life: 0.5, size: 0.4, sizeEnd: 1, radius: 0.2, alpha: 0.6 });
    if (inp.pressed('jump')) {
      // wall jump: backflip away from the wall
      this.wallT = -1;
      this.wallCd = 0.35;
      this.vel.set(this.wallNormal.x * 9, 11, this.wallNormal.y * 9);
      this.yaw = Math.atan2(this.wallNormal.x, this.wallNormal.y);
      this.model.anim.play(CLIPS.backflip, 1.1);
      this.jumps = 1;
      ctx.audio.jump();
      return 1;
    }
    if (!this.blockedWall && this.wallT > 0.08) {
      // reached the top: vault over
      this.wallT = -1;
      this.wallCd = 0.3;
      tmp.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.vel.set(tmp.x * 6, 7.5, tmp.z * 6);
      this.model.anim.play(CLIPS.flip, 1.2);
      ctx.audio.jump();
      return 1;
    }
    if (this.wallT > max + 0.35 || mag < 0.2) {
      this.wallT = -1;
      this.wallCd = 0.5;
      this.vel.set(this.wallNormal.x * 3, 2, this.wallNormal.y * 3);
    }
    return 0;
  }

  private tryJump(ctx: Ctx) {
    const s = this.style;
    // pursuit jump after a launcher
    if (this.pursuitT > 0 && this.pursuitTarget?.alive && this.grounded) {
      this.pursuit(ctx);
      return;
    }
    if (this.grounded) {
      this.vel.y = s.jumpV;
      this.grounded = false;
      this.jumps = 1;
      ctx.audio.jump();
      ctx.vfx.puff(this.pos, { count: 5, color: 0xd8ccb0, speed: 2, up: 0.5, life: 0.5, size: 0.6, sizeEnd: 1.4, radius: 0.3, alpha: 0.6 });
      if (this.sprinting) {
        tmp.set(this.vel.x, 0, this.vel.z).multiplyScalar(0.15);
        this.vel.add(tmp);
      }
      return;
    }
    if (this.jumps < s.maxJumps) {
      this.jumps++;
      const third = this.jumps >= 3;
      this.vel.y = s.jumpV * (third ? (s.softLand ? 1.25 : 0.95) : 0.95);
      this.model.anim.play(this.jumps === 2 ? CLIPS.flip : CLIPS.backflip, 1.15);
      ctx.audio.jump();
      ctx.vfx.ring(this.pos, 0xffffff, 1.2, 0.35, 0);
      ctx.vfx.burst(this.pos, { count: 8, color: 0xffffff, speed: 3, life: 0.35, size: 0.3 });
      return;
    }
    if (s.glide) {
      this.gliding = true;
      ctx.audio.dash();
    }
  }

  private pursuit(ctx: Ctx) {
    const t = this.pursuitTarget!;
    this.pursuitT = 0;
    const dy = Math.max(2, t.pos.y + 0.6 - this.pos.y);
    const vy = Math.min(18, Math.sqrt(2 * 28 * dy) + 1);
    const tUp = vy / 28;
    tmp.set(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z);
    const dist = Math.max(0, tmp.length() - 1.4);
    tmp.normalize().multiplyScalar(dist / Math.max(0.2, tUp));
    this.vel.set(tmp.x, vy, tmp.z);
    this.grounded = false;
    this.jumps = 2;
    this.faceTowards(t.pos.x, t.pos.z, 0, 100);
    this.model.anim.play(CLIPS.flip, 1.3);
    ctx.audio.dash();
    ctx.vfx.ring(this.pos, this.element.color, 1.6, 0.35, 0.05);
    this.setState('free');
  }

  private airDash(ctx: Ctx, mag: number) {
    this.airDashes++;
    if (mag > 0.2) this.dodgeDir.copy(mv);
    else this.dodgeDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.vel.x = this.dodgeDir.x * 19;
    this.vel.z = this.dodgeDir.z * 19;
    this.vel.y = 1.5;
    this.airDashT = 0.24;
    this.gliding = false;
    this.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.model.anim.play(CLIPS.airDash);
    ctx.audio.dash();
    ctx.vfx.vring(this.center(tmp), this.yaw, 0xffffff, 1.1, 0.25);
    this.spawnGhost(ctx, 0xffffff);
  }

  private startDodge(ctx: Ctx, mag: number) {
    if (mag > 0.2) this.dodgeDir.copy(mv);
    else this.dodgeDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.setState('dodge');
    this.dodgeT = 0;
    this.dodgeCd = 0.12;
    this.blocking = false;
    this.atk = null;
    if (this.style.blink) {
      this.spawnGhost(ctx, this.element.color);
      ctx.vfx.burst(this.center(tmp), { count: 10, color: this.element.color, color2: 0xffffff, speed: 4, life: 0.3, size: 0.3 });
      this.model.anim.play(CLIPS.dash, 1.3);
    } else {
      // roll towards the dodge direction (a backstep if no input and locked)
      if (mag <= 0.2) this.model.anim.play(CLIPS.backflip, 1.6);
      else {
        this.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
        this.model.anim.play(CLIPS.dodge);
      }
    }
    ctx.audio.dash();
  }

  private updateDodge(dt: number, ctx: Ctx) {
    this.dodgeT += dt;
    const blink = this.style.blink;
    const dur = blink ? 0.24 : 0.42;
    const k = this.dodgeT / dur;
    const sp = blink ? 24 * (1 - k) + 6 : 15 * Math.pow(Math.max(0, 1 - k), 0.6) + 2;
    this.vel.x = this.dodgeDir.x * sp;
    this.vel.z = this.dodgeDir.z * sp;
    if (blink && Math.random() < 0.5) this.spawnGhost(ctx, this.element.color);
    if (this.dodgeT >= dur) {
      this.setState('free');
      this.dodgeCd = 0.08;
      if (ctx.input.held('dodge') && Math.hypot(ctx.input.move.x, ctx.input.move.y) > 0.2) this.sprinting = true;
    }
    // jump / attack cancel late in the roll
    if (this.dodgeT > dur * 0.6) {
      if (ctx.input.pressed('jump')) {
        this.setState('free');
        this.tryJump(ctx);
      } else this.handleAttackInput(ctx);
    }
  }

  /** True during the dodge's invulnerable window; `perfect` = early part. */
  dodgeWindow(): { inv: boolean; perfect: boolean } {
    if (this.state !== 'dodge') return { inv: false, perfect: false };
    const t = this.dodgeT;
    return { inv: t > 0.02 && t < (this.style.blink ? 0.22 : 0.34), perfect: t < 0.2 };
  }

  private onLand(ctx: Ctx, vy: number) {
    const fall = this.fallStartY - this.pos.y;
    if (vy < -14 || fall > 6) {
      ctx.vfx.puff(this.pos, { count: 10, color: 0xd8ccb0, speed: 3.5, up: 0.5, life: 0.6, size: 0.8, sizeEnd: 2, radius: 0.4, alpha: 0.7 });
      if (!this.style.softLand && fall > 10) ctx.cam.shake(0.25);
      if (this.style.softLand) ctx.vfx.ring(this.pos, 0xbca8ff, 1.8, 0.4, 0.05);
      ctx.audio.land();
    } else if (vy < -6) {
      ctx.vfx.puff(this.pos, { count: 4, color: 0xd8ccb0, speed: 2, up: 0.3, life: 0.4, size: 0.5, sizeEnd: 1.2, radius: 0.3, alpha: 0.5 });
      ctx.audio.land();
    }
    this.landFx = 0.2;
    this.wallT = -1;
    this.airDashT = 0;
    if (this.state === 'attack' && this.atkKind === 'air') {
      this.atk = null;
      this.setState('free');
    }
  }

  // ---------------------------------------------------------------------------------
  // Melee
  private handleAttackInput(ctx: Ctx) {
    const inp = ctx.input;
    if (inp.pressed('light')) {
      if (this.pursuitT > 0 && this.pursuitTarget?.alive && this.grounded && this.pursuitTarget.pos.y > this.pos.y + 1.5) {
        this.pursuit(ctx);
        return;
      }
      this.startAttack(ctx, this.grounded ? 'light' : 'air');
      return;
    }
    if (inp.pressed('heavy')) {
      this.heavyHeld = true;
      this.heavyHold = 0;
      if (!this.grounded) {
        this.startAttack(ctx, 'dive');
        this.heavyHeld = false;
        return;
      }
      // combo branches fire immediately
      if (this.sinceAttack < 0.6 && this.comboIdx >= 3) {
        this.startAttack(ctx, 'slam');
        this.heavyHeld = false;
      } else if (this.sinceAttack < 0.6 && this.comboIdx === 2) {
        this.startAttack(ctx, 'launcher');
        this.heavyHeld = false;
      }
      return;
    }
    if (this.heavyHeld) {
      if (inp.held('heavy')) {
        this.heavyHold += this.frameDt;
        if (this.heavyHold > 0.45) {
          // charge sparkle
          if (Math.random() < 0.5) {
            this.model.boneWorld('handR', tmp);
            ctx.vfx.burst(tmp, { count: 1, color: this.element.color, color2: 0xffffff, speed: 2, life: 0.3, size: 0.35, radius: 0.6 });
          }
          if (this.heavyHold > 0.46 && this.heavyHold < 0.48) {
            ctx.vfx.ring(this.pos, this.element.color, 1.5, 0.3, 0.05);
            ctx.audio.seal();
          }
          this.vel.x *= 0.8;
          this.vel.z *= 0.8;
        }
      } else {
        this.heavyHeld = false;
        this.startAttack(ctx, this.heavyHold > 0.45 ? 'charged' : 'heavy');
      }
    }
  }

  private startAttack(ctx: Ctx, kind: AttackKind) {
    const m = this.moves;
    let def: AttackDef | null = null;
    switch (kind) {
      case 'light':
        if (this.sinceAttack > 0.55) this.comboIdx = 0;
        def = m.light[this.comboIdx % m.light.length];
        this.comboIdx = (this.comboIdx + 1) % (m.light.length + 1);
        if (this.comboIdx === 0) this.comboIdx = 1;
        break;
      case 'air':
        if (this.airIdx >= m.air.length) return;
        def = m.air[this.airIdx++];
        this.vel.y = Math.max(this.vel.y, 2.2);
        break;
      case 'heavy':
        def = m.heavy;
        this.comboIdx = 0;
        break;
      case 'launcher':
        def = m.launcher;
        this.comboIdx = 0;
        break;
      case 'slam':
        def = m.slam;
        this.comboIdx = 0;
        break;
      case 'charged':
        def = m.charged;
        this.comboIdx = 0;
        break;
      case 'dive':
        def = m.air[2];
        this.vel.set(this.vel.x * 0.3, 4, this.vel.z * 0.3);
        break;
    }
    if (!def) return;
    this.atk = def;
    this.atkKind = kind;
    this.atkT = 0;
    this.atkHitIdx = 0;
    this.atkHitSomething = false;
    this.buffer = null;
    this.blocking = false;
    this.sprinting = false;
    this.gliding = false;
    this.inCombatT = 6;
    this.setState('attack');
    this.model.anim.play(def.clip);
    // snap towards the target
    const t = this.soft;
    if (t && t.alive) {
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
      if (dx * dx + dz * dz < (def.range + 5) ** 2) this.faceTowards(t.pos.x, t.pos.z, 0, 100);
    } else {
      const inp = ctx.input;
      if (Math.hypot(inp.move.x, inp.move.y) > 0.3) this.yaw = Math.atan2(mv.x, mv.z);
    }
    if (kind === 'heavy' || kind === 'slam' || kind === 'charged' || kind === 'launcher') ctx.audio.heavySwish();
    else ctx.audio.swish(0.9 + Math.random() * 0.3);
  }

  private updateAttack(dt: number, ctx: Ctx, mag: number): number {
    const def = this.atk!;
    const inp = ctx.input;
    this.atkT += dt;
    let gravityMul = 1;
    // buffer next input
    for (let i = 0; i < 5; i++) {
      if (inp.pressed(JUTSU_KEYS[i])) {
        this.jBuffer = i;
        this.jBufferT = 0.5;
      }
    }
    if (inp.pressed('light')) { this.buffer = 'light'; this.bufferT = 0.4; }
    if (inp.pressed('heavy')) { this.buffer = 'heavy'; this.bufferT = 0.4; this.heavyHold = 0; }
    if (this.buffer === 'heavy' && inp.held('heavy')) this.heavyHold += dt;

    // dive attack: plunge until we land
    if (this.atkKind === 'dive') {
      if (this.atkT > 0.12) {
        this.vel.y = -28;
        this.vel.x = damp(this.vel.x, 0, 6, dt);
        this.vel.z = damp(this.vel.z, 0, 6, dt);
        if (Math.random() < 0.6) ctx.vfx.burst(this.center(tmp), { count: 1, color: this.element.color, speed: 0.5, life: 0.25, size: 0.6 });
      } else gravityMul = 0;
      if (this.grounded && this.atkT > 0.05) this.diveImpact(ctx);
      else if (this.atkT > 3) this.setState('free');
      return gravityMul;
    }

    // lunge
    const lungeT = 0.13;
    if (this.atkT < lungeT) {
      let sp = def.lunge * 6.5;
      const t = this.soft;
      if (t && t.alive) {
        const dist = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - t.radius - this.radius;
        if (dist < def.range * 0.55) sp = 0;
        else if (dist < 7) sp = Math.max(sp, (dist - def.range * 0.5) / lungeT);
        if (dist < 9) this.faceTowards(t.pos.x, t.pos.z, dt, 25);
      }
      if (this.atkKind === 'air') sp *= 0.6;
      this.vel.x = Math.sin(this.yaw) * sp;
      this.vel.z = Math.cos(this.yaw) * sp;
    } else {
      this.vel.x = damp(this.vel.x, 0, 12, dt);
      this.vel.z = damp(this.vel.z, 0, 12, dt);
    }
    if (this.atkKind === 'air') {
      gravityMul = 0.25;
      if (this.vel.y < -2) this.vel.y = -2;
    }
    // hits
    while (this.atkHitIdx < def.hit.length && this.atkT >= def.hit[this.atkHitIdx]) {
      this.doHit(ctx, def, this.atkHitIdx);
      this.atkHitIdx++;
    }
    // cancels
    if (this.atkT >= def.cancel) {
      if (inp.pressed('dodge') && this.dodgeCd <= 0) {
        this.atk = null;
        if (this.grounded) this.startDodge(ctx, mag);
        else {
          this.setState('free');
          if (this.airDashes < this.style.airDashes) this.airDash(ctx, mag);
        }
        return 1;
      }
      if (inp.pressed('jump')) {
        this.atk = null;
        this.setState('free');
        this.tryJump(ctx);
        return 1;
      }
      if (this.handleJutsuInput(ctx) || this.flushJutsuBuffer(ctx)) return 1;
      if (this.buffer) {
        const b = this.buffer;
        this.buffer = null;
        if (b === 'light') {
          if (this.atkKind === 'launcher' && this.pursuitT > 0 && this.pursuitTarget?.alive) {
            this.atk = null;
            this.pursuit(ctx);
            return 1;
          }
          this.startAttack(ctx, this.grounded ? 'light' : 'air');
          return gravityMul;
        }
        if (b === 'heavy') {
          if (!this.grounded) this.startAttack(ctx, 'dive');
          else if (this.atkKind === 'light' && this.comboIdx >= 3) this.startAttack(ctx, 'slam');
          else if (this.atkKind === 'light' && this.comboIdx === 2) this.startAttack(ctx, 'launcher');
          else {
            this.heavyHeld = inp.held('heavy');
            if (!this.heavyHeld) this.startAttack(ctx, 'heavy');
            else {
              this.atk = null;
              this.setState('free');
            }
          }
          return gravityMul;
        }
      }
    }
    if (this.atkT >= def.clip.dur) {
      this.atk = null;
      this.sinceAttack = 0;
      this.setState('free');
      // hold heavy after a launcher to follow automatically
      if (this.atkKind === 'launcher' && inp.held('heavy') && this.pursuitT > 0 && this.pursuitTarget?.alive) this.pursuit(ctx);
    }
    return gravityMul;
  }

  private slashFx(ctx: Ctx, def: AttackDef, i: number) {
    const col = this.element.color;
    const c = this.center(tmp);
    const r = def.range * 0.75;
    c.addScaledVector(tmp2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 0.35);
    switch (def.slash) {
      case 'h': ctx.vfx.slash(c, this.yaw, 0.18, r, col, 0.2, false); break;
      case 'hl': ctx.vfx.slash(c, this.yaw, -0.22, r, col, 0.2, true); break;
      case 'v': ctx.vfx.slash(c, this.yaw, Math.PI / 2 - 0.15, r, col, 0.2, i % 2 === 1); break;
      case 'up': ctx.vfx.slash(c, this.yaw, -Math.PI / 2 + 0.2, r, col, 0.24, true, 1.3); break;
      case 'spin': ctx.vfx.slash(c, this.yaw + i * 2.1, 0.05, r * 1.15, col, 0.26, false, 1.2); ctx.vfx.ring(this.pos, col, def.range, 0.3, 0.3); break;
      case 'thrust':
        ctx.vfx.beam(c, tmp3.copy(c).addScaledVector(tmp2, def.range), col, 0.35, 0.18);
        break;
      case 'punch':
      case 'kick':
        tmp3.copy(c).addScaledVector(tmp2, def.range * 0.7);
        ctx.vfx.vring(tmp3, this.yaw, 0xffffff, 0.5, 0.15);
        break;
      case 'slam':
        ctx.vfx.slash(c, this.yaw, Math.PI / 2, r, col, 0.24, false, 1.4);
        break;
      case 'wave':
        ctx.vfx.slash(c, this.yaw, 0.1, r * 1.2, col, 0.25, false, 1.5);
        break;
    }
  }

  private doHit(ctx: Ctx, def: AttackDef, i: number) {
    this.slashFx(ctx, def, i);
    const d = ctx.derived;
    if (def.slash === 'wave') {
      // charged crescent wave
      const fwd = tmp.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      ctx.projectiles.spawn({
        team: 'player', owner: this, kind: 'wave', pos: this.center(tmp2).addScaledVector(fwd, 0.8), vel: fwd.clone().multiplyScalar(26),
        dmg: this.meleeDamage(ctx, def.dmg).dmg, radius: 1.3, life: 0.6, pierce: true, color: this.element.color, size: 1.6, knock: 8, lift: 3, stagger: true,
        element: this.char.element, hitKind: 'melee',
      });
      ctx.cam.shake(0.2);
      ctx.cam.kick(4);
      ctx.audio.element(this.char.element, false);
    }
    if (def.slash === 'slam') {
      const fwd = tmp.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      tmp2.copy(this.pos).addScaledVector(fwd, 1.6);
      tmp2.y = ctx.col.groundAt(tmp2.x, tmp2.z, this.pos.y + 1);
      ctx.vfx.ring(tmp2, this.element.color, def.range, 0.45, 0.06, true);
      ctx.vfx.puff(tmp2, { count: 10, color: 0xc8b898, speed: 4, up: 1, life: 0.7, size: 1, sizeEnd: 2.4, radius: 0.6 });
      ctx.vfx.spikes(tmp2, this.char.element === 'earth' ? 0xb08850 : this.element.color, 0.6, 0.6);
      ctx.cam.shake(0.35);
    }
    let hits = 0;
    const range = def.range + 0.4;
    for (const e of ctx.enemies) {
      if (!e.alive || e.team === 'player' || !e.hittable) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz) - e.radius;
      if (dist > range) continue;
      const ey = e.pos.y + e.height * 0.5, py = this.pos.y + this.height * 0.5;
      if (Math.abs(ey - py) > 1.6 + e.height * 0.35) continue;
      if (!def.aoe && dist > 0.6) {
        const ang = Math.abs(angleDiff(this.yaw, Math.atan2(dx, dz)));
        if (ang > def.arc + 0.25) continue;
      }
      const { dmg, crit } = this.meleeDamage(ctx, def.dmg, e);
      const dir = new THREE.Vector3(dx, 0, dz);
      if (dir.lengthSq() < 0.0001) dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      dir.normalize();
      const heavyHit = def.stagger || def.lift > 6 || def.knock >= 6;
      const landed = ctx.hit(e, {
        attacker: this, dmg, crit, knock: def.knock, lift: def.lift, dir, stagger: def.stagger, element: this.char.element,
        kind: 'melee', hitstop: heavyHit ? 0.11 : 0.055, point: e.center(new THREE.Vector3()).lerp(this.center(tmp3), 0.35),
      });
      if (landed) {
        hits++;
        if (def.lift > 6 && this.atkKind === 'launcher') {
          this.pursuitT = 1.1;
          this.pursuitTarget = e;
        }
      }
    }
    if (hits > 0) {
      this.atkHitSomething = true;
      const heavyHit = def.stagger || def.lift > 6 || def.knock >= 6;
      this.hitstop = heavyHit ? 0.1 : 0.05;
      this.ki = Math.min(this.maxKi, this.ki + 1.5 * hits);
      ctx.cam.shake(heavyHit ? 0.28 : 0.1);
      if (heavyHit) ctx.cam.kick(3);
      ctx.input.rumble(heavyHit ? 0.7 : 0.3, heavyHit ? 120 : 50);
      if (def.slash === 'up') ctx.audio.hit(1.3);
      void d;
    }
  }

  meleeDamage(ctx: Ctx, mult: number, e?: Enemy) {
    const d = ctx.derived;
    const red = e ? e.reduction : 0;
    return rollDamage(d.attack, mult, red, d.critChance, Math.random(), Math.random());
  }

  private diveImpact(ctx: Ctx) {
    const big = this.style.softLand ? 1.35 : 1;
    const r = 4.2 * big;
    this.atk = null;
    this.setState('free');
    this.model.anim.play(CLIPS.stomp, 2.2);
    this.hitstop = 0.08;
    ctx.vfx.ring(this.pos, this.element.color, r, 0.45, 0.06, true);
    ctx.vfx.ring(this.pos, 0xffffff, r * 0.6, 0.3, 0.08);
    ctx.vfx.puff(this.pos, { count: 14, color: 0xc8b898, speed: 5, up: 1, life: 0.8, size: 1, sizeEnd: 2.6, radius: 0.8 });
    ctx.vfx.burst(this.pos, { count: 20, color: this.element.color, color2: 0xffffff, speed: 7, up: 3, life: 0.5, size: 0.4 });
    ctx.vfx.light(this.pos, this.element.color, 30, 0.25);
    ctx.cam.shake(0.45);
    ctx.audio.explosion(0.7);
    ctx.input.rumble(0.8, 150);
    for (const e of ctx.enemies) {
      if (!e.alive || e.team === 'player' || !e.hittable) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      if (Math.hypot(dx, dz) - e.radius > r || Math.abs(e.pos.y - this.pos.y) > 2.5) continue;
      const dir = new THREE.Vector3(dx, 0, dz);
      if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
      dir.normalize();
      const { dmg, crit } = this.meleeDamage(ctx, 1.9 * big, e);
      ctx.hit(e, { attacker: this, dmg, crit, knock: 6, lift: 7, dir, stagger: true, element: this.char.element, kind: 'melee', hitstop: 0.1 });
    }
  }

  // ---------------------------------------------------------------------------------
  // Jutsu / throw / heal
  private handleJutsuInput(ctx: Ctx): boolean {
    const inp = ctx.input;
    for (let i = 0; i < 5; i++) {
      if (inp.pressed(JUTSU_KEYS[i])) {
        inp.consume(JUTSU_KEYS[i]);
        if (this.tryCast(ctx, i)) return true;
      }
    }
    return false;
  }

  private flushJutsuBuffer(ctx: Ctx): boolean {
    if (this.jBuffer < 0) return false;
    const slot = this.jBuffer;
    this.jBuffer = -1;
    return this.tryCast(ctx, slot);
  }

  canCast(ctx: Ctx, slot: number): '' | 'locked' | 'cd' | 'ki' | 'ult' {
    const def = this.jutsu[slot];
    if (!def) return 'locked';
    if (slot === 4) {
      if (!ctx.save.ultUnlocked) return 'locked';
      if (this.ult < 100) return 'ult';
      return '';
    }
    if (ctx.save.level < def.unlock) return 'locked';
    if (this.cds[slot] > 0) return 'cd';
    if (this.ki < def.cost) return 'ki';
    return '';
  }

  tryCast(ctx: Ctx, slot: number): boolean {
    const why = this.canCast(ctx, slot);
    const def = this.jutsu[slot];
    if (why) {
      if (why === 'locked') ctx.toast(slot === 4 ? 'Ultimate not unlocked yet' : `Unlocks at level ${def?.unlock ?? '?'}`, 'warn');
      else if (why === 'ki') ctx.toast('Not enough ki', 'warn');
      else if (why === 'ult') ctx.toast('Ultimate meter not full', 'warn');
      if (why !== 'cd') ctx.audio.ui('error');
      return false;
    }
    this.jBuffer = -1;
    const rank = ctx.save.jutsuRanks[slot] ?? 1;
    if (slot === 4) this.ult = 0;
    else {
      this.ki -= def.cost;
      this.cds[slot] = def.cd;
    }
    this.atk = null;
    this.blocking = false;
    this.sprinting = false;
    this.gliding = false;
    this.inCombatT = 6;
    this.setState('cast');
    this.castT = 0;
    this.castControl = false;
    this.castGravity = 0;
    this.castDur = ctx.jutsu.cast(this, def, rank);
    ctx.quest({ type: 'jutsu' });
    ctx.save.counters.jutsu = (ctx.save.counters.jutsu ?? 0) + 1;
    return true;
  }

  private handleThrow(ctx: Ctx) {
    if (!ctx.input.pressed('throw') || this.throwCd > 0) return;
    this.throwCd = 0.32;
    this.inCombatT = Math.max(this.inCombatT, 3);
    const t = this.soft;
    const from = this.model.boneWorld('handR', tmp).clone();
    let dir: THREE.Vector3;
    if (t && t.alive) {
      dir = t.center(tmp2).sub(from).normalize();
      this.faceTowards(t.pos.x, t.pos.z, 0, 100);
    } else {
      dir = new THREE.Vector3(-Math.sin(ctx.cam.yaw), 0, -Math.cos(ctx.cam.yaw));
      this.yaw = Math.atan2(dir.x, dir.z);
    }
    this.model.anim.play(CLIPS.throw);
    ctx.audio.throwKnife();
    const n = this.char.weapon === 'kunai' ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const v = dir.clone();
      if (k > 0) v.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.08);
      ctx.projectiles.spawn({
        team: 'player', owner: this, kind: this.char.weapon === 'kunai' ? 'kunai' : 'shuriken', pos: from, vel: v.multiplyScalar(36),
        dmg: this.meleeDamage(ctx, 0.45).dmg, radius: 0.45, life: 1.2, color: 0xdddddd, knock: 1.2, homing: t && t.alive ? t : null, homingRate: 6, trail: false,
      });
    }
  }

  private useHeal(ctx: Ctx) {
    if (this.healCd > 0 || this.dead) return;
    const s = ctx.save;
    if (this.hp < this.maxHp - 1 && countItem(s.inventory, 'ration') > 0) {
      removeStack(s.inventory, 'ration', 1);
      this.healLeft = this.maxHp * 0.45;
      this.healCd = 6;
      ctx.audio.pickup();
      ctx.vfx.ring(this.pos, 0x7dff9a, 1.6, 0.6, 0.05);
      ctx.floatText(this.center(tmp).setY(this.pos.y + 2.2), 'Ration', 'heal');
      return;
    }
    if (this.ki < this.maxKi * 0.6 && countItem(s.inventory, 'ki_pill') > 0) {
      removeStack(s.inventory, 'ki_pill', 1);
      this.ki = Math.min(this.maxKi, this.ki + this.maxKi * 0.6);
      this.healCd = 6;
      ctx.audio.pickup();
      ctx.vfx.ring(this.pos, 0x5ab8ff, 1.6, 0.6, 0.05);
      return;
    }
    if (countItem(s.inventory, 'ration') === 0) ctx.toast('No rations left. Buy some at the Marketplace or craft them at the forge.', 'warn');
  }

  private trySubstitution(ctx: Ctx) {
    if (this.subCd > 0 || this.ki < 25 || this.dead) return;
    this.ki -= 25;
    this.subCd = 3;
    const old = this.pos.clone();
    // log decoy
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.4, 8), new THREE.MeshToonMaterial({ color: 0x8a5a32 }));
    log.position.copy(old).setY(old.y + 0.9);
    log.rotation.z = 0.3;
    ctx.scene.add(log);
    let vy = 3;
    ctx.vfx.custom(log, 1.4, (k, dt) => {
      vy -= 20 * dt;
      log.position.y = Math.max(old.y + 0.25, log.position.y + vy * dt);
      log.rotation.z += dt * 3;
      (log.material as THREE.MeshToonMaterial).opacity = 1 - k;
    }, () => {
      log.geometry.dispose();
      (log.material as THREE.Material).dispose();
    });
    (log.material as THREE.MeshToonMaterial).transparent = true;
    ctx.vfx.smokePuff(old.clone().setY(old.y + 1), 1.2);
    ctx.audio.smoke();
    // reappear behind the attacker (or a few metres back)
    const a = this.lastHitBy;
    if (a && a.alive) {
      tmp.set(a.pos.x - this.pos.x, 0, a.pos.z - this.pos.z).normalize();
      this.pos.set(a.pos.x + tmp.x * 2.4, a.pos.y + 0.2, a.pos.z + tmp.z * 2.4);
      this.faceTowards(a.pos.x, a.pos.z, 0, 100);
    } else {
      this.pos.x -= Math.sin(this.yaw) * 5;
      this.pos.z -= Math.cos(this.yaw) * 5;
    }
    ctx.col.resolve(this.pos, this.radius, this.height);
    this.pos.y = Math.max(this.pos.y, ctx.col.groundAt(this.pos.x, this.pos.z, this.pos.y + 1.5, 2));
    this.vel.set(0, 0, 0);
    this.juggleT = 0;
    this.model.anim.stop();
    this.setState('free');
    this.invuln = 0.6;
    ctx.vfx.smokePuff(this.center(tmp).clone(), 0.9);
    ctx.floatText(this.center(tmp).setY(this.pos.y + 2.3), 'Substitution!', 'info');
  }

  /** Block handling for incoming hits. Returns 'parry' | 'block' | null. */
  tryBlock(fromX: number, fromZ: number, unblockable?: boolean): 'parry' | 'block' | null {
    if (!this.blocking || this.state !== 'free') return null;
    const ang = Math.abs(angleDiff(this.yaw, Math.atan2(fromX - this.pos.x, fromZ - this.pos.z)));
    if (ang > 1.9) return null;
    if (this.blockT < 0.2) return 'parry';
    if (unblockable) return null;
    return 'block';
  }

  // ---------------------------------------------------------------------------------
  // Targeting
  private updateTargets(ctx: Ctx) {
    if (this.lock && (!this.lock.alive || !this.lock.targetable || this.lock.pos.distanceTo(this.pos) > 40)) {
      const prev = this.lock;
      this.lock = null;
      // auto-switch to the next nearest enemy
      const next = this.bestTarget(ctx, 18, prev);
      if (next) this.lock = next;
    }
    this.soft = this.lock ?? this.bestTarget(ctx, 11, null);
    if (this.lock) {
      this.lock.center(this.lockPoint);
      ctx.cam.lockTarget = this.lockPoint;
    } else ctx.cam.lockTarget = null;
  }

  bestTarget(ctx: Ctx, maxDist: number, exclude: Enemy | null): Enemy | null {
    const inp = ctx.input;
    const moving = Math.hypot(inp.move.x, inp.move.y) > 0.3;
    const refYaw = moving ? Math.atan2(mv.x, mv.z) : this.state === 'free' ? Math.atan2(-Math.sin(ctx.cam.yaw), -Math.cos(ctx.cam.yaw)) : this.yaw;
    let best: Enemy | null = null;
    let bestScore = Infinity;
    for (const e of ctx.enemies) {
      if (!e.alive || e === exclude || e.team === 'player' || !e.targetable) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxDist + (e.boss ? 12 : 0)) continue;
      if (Math.abs(e.pos.y - this.pos.y) > 12) continue;
      const ang = Math.abs(angleDiff(refYaw, Math.atan2(dx, dz)));
      const score = dist + ang * 4 - (e.boss ? 4 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  private toggleLock(ctx: Ctx) {
    if (this.lock) {
      this.lock = null;
      ctx.audio.ui('back');
      return;
    }
    const camYaw = Math.atan2(-Math.sin(ctx.cam.yaw), -Math.cos(ctx.cam.yaw));
    let best: Enemy | null = null;
    let bestScore = Infinity;
    for (const e of ctx.enemies) {
      if (!e.alive || e.team === 'player' || !e.targetable) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 32) continue;
      const ang = Math.abs(angleDiff(camYaw, Math.atan2(dx, dz)));
      const score = ang * 10 + dist * 0.4;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    if (best) {
      this.lock = best;
      ctx.audio.ui('click');
    } else ctx.cam.snapBehind(this.yaw);
  }

  private cycleLock(ctx: Ctx, dir: number) {
    const cands = ctx.enemies.filter((e) => e.alive && e.team !== 'player' && e.targetable && e.pos.distanceTo(this.pos) < 32);
    if (!cands.length) return;
    const camYaw = Math.atan2(-Math.sin(ctx.cam.yaw), -Math.cos(ctx.cam.yaw));
    const angOf = (e: Enemy) => angleDiff(camYaw, Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z));
    cands.sort((a, b) => angOf(a) - angOf(b));
    const i = this.lock ? cands.indexOf(this.lock) : -1;
    this.lock = cands[(i + (dir > 0 ? -1 : 1) + cands.length) % cands.length];
    ctx.audio.ui('click');
  }

  // ---------------------------------------------------------------------------------
  // FX helpers
  private updateTrails(dt: number) {
    const def = this.atk;
    const on = this.state === 'attack' && !!def && this.atkT > Math.max(0, def.hit[0] - 0.09) && this.atkT < def.hit[def.hit.length - 1] + 0.07;
    for (let i = 0; i < this.trails.length; i++) {
      if (this.model.trailPoints(i, tmp, tmp2)) this.trails[i].push(tmp, tmp2, on || this.atkKind === 'dive' && this.state === 'attack', dt);
    }
  }

  private updateGhosts(dt: number, ctx: Ctx) {
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.sprinting && this.style.blink && hs > 12) {
      this.ghostT -= dt;
      if (this.ghostT <= 0) {
        this.ghostT = ctx.settings.quality === 'low' ? 0.14 : 0.06;
        this.spawnGhost(ctx, this.element.color);
      }
      if (Math.random() < dt * 30) ctx.vfx.burst(this.center(tmp), { count: 1, color: this.element.color, color2: 0xffffff, speed: 1, life: 0.3, size: 0.25, radius: 0.5 });
    }
  }

  spawnGhost(ctx: Ctx, color: number) {
    const g = this.model.ghost(color, 0.35);
    ctx.scene.add(g);
    ctx.vfx.afterimage(g, 0.3);
  }

  resetForSpawn(pos: THREE.Vector3, yaw: number) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.dead = false;
    this.deathT = 0;
    this.hp = this.maxHp;
    this.ki = this.maxKi;
    this.state = 'free';
    this.stun = 0;
    this.burn = 0;
    this.juggleT = 0;
    this.lock = null;
    this.meditating = false;
    this.loco.meditate = false;
    this.model.anim.stop();
    this.model.anim.current = null;
  }

  startMeditate() {
    this.meditating = true;
    this.setState('meditate');
    this.loco.meditate = true;
    this.blocking = false;
  }

  /** Called by the combat resolver when the player lands a hit. */
  onDealtHit(ctx: Ctx, dmg: number, kind: string) {
    this.combo++;
    this.comboTimer = 2.6;
    this.inCombatT = 6;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    const gain = (kind === 'jutsu' ? 2.2 : kind === 'ult' ? 0 : 1.6) * ctx.derived.ultGain;
    if (ctx.save.ultUnlocked) this.ult = clamp(this.ult + gain, 0, 100);
    void dmg;
  }
}
