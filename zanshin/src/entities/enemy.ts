import * as THREE from 'three';
import { Actor } from './actor';
import type { Ctx, HitInfo } from '../game/ctx';
import { ENEMIES, type EnemyDef, type BossDef } from '../data/enemies';
import { weaponMoves, CLIPS, type AttackDef } from '../three/anim';
import { ELEMENTS } from '../data/jutsu';
import { enemyLevelStats } from '../systems/stats';
import { angleDiff, damp } from '../core/math';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

export type AIMode = 'idle' | 'wander' | 'chase' | 'circle' | 'retreat' | 'telegraph' | 'attack' | 'return' | 'charge' | 'shoot' | 'special';

export const MAX_TOKENS = 2;

export class Enemy extends Actor {
  def: EnemyDef;
  kind: string;
  boss: BossDef | null = null;
  dmg: number;
  reduction: number;
  readonly home = new THREE.Vector3();
  campId: string | null = null;
  aggro = false;
  mode: AIMode = 'idle';
  modeT = 0;
  thinkT = 0;
  target: Actor | null = null;
  moves: ReturnType<typeof weaponMoves>;
  atk: AttackDef | null = null;
  atkT = 0;
  atkHitIdx = 0;
  chain = 0;
  chainLeft = 0;
  attackCd = 1 + Math.random() * 1.5;
  unblockable = false;
  strafe = Math.random() < 0.5 ? 1 : -1;
  hittable = true;
  targetable = true;
  deathT = 0;
  removed = false;
  rewarded = false;
  hitsTaken = 0;
  leash = 46;
  /** Damage multiplier for incoming hits (bosses' weak windows). */
  vulnMul = 1;
  readonly wanderTo = new THREE.Vector3();
  telegraphDur = 0.45;
  private stunFx = 0;
  respawnable = true;
  culled = false;
  lastHurt = 0;

  constructor(type: string, level: number, opts: { scale?: number; quality?: 'low' | 'medium' | 'high'; boss?: BossDef } = {}) {
    const def = ENEMIES[type] ?? ENEMIES.bandit;
    const boss = opts.boss ?? null;
    const look = boss ? boss.look : def.look;
    const weapon = boss ? boss.weapon : def.weapon;
    const scale = boss ? boss.scale : def.scale;
    super(look, weapon, def.ai === 'ally' ? 'player' : 'enemy', { scale, outline: opts.quality !== 'low' || !!boss, shadow: opts.quality === 'high' || !!boss });
    this.def = def;
    this.kind = boss ? boss.id : type;
    this.boss = boss;
    this.level = boss ? boss.level : level;
    this.name = boss ? boss.name : def.name;
    const st = boss ? enemyLevelStats(boss.hp, boss.dmg, 1) : enemyLevelStats(def.hp, def.dmg, level);
    if (boss) {
      st.hp = boss.hp * (1 + 0.08 * (boss.level - 1));
      st.defense = 2 + boss.level * 1.4;
    }
    this.maxHp = this.hp = Math.round(st.hp);
    this.dmg = st.dmg * 1.5;
    this.reduction = Math.min(0.6, st.defense / (st.defense + 120));
    this.moves = weaponMoves(weapon === 'none' ? 'fists' : weapon);
    this.poiseMax = this.poise = boss ? 10 : def.poise;
    this.heavy = scale > 1.3;
    if (def.ai === 'brute') this.telegraphDur = 0.75;
    if (def.ai === 'agent') this.telegraphDur = 0.3;
  }

  get ai() {
    return this.def.ai;
  }

  // -----------------------------------------------------------------------------
  update(dt: number, ctx: Ctx) {
    if (!this.tickStatus(dt, ctx)) return;
    this.lastHurt += dt;
    if (this.dead) {
      this.deathT += dt;
      this.vel.x = damp(this.vel.x, 0, 3, dt);
      this.vel.z = damp(this.vel.z, 0, 3, dt);
      this.physics(dt, ctx.col);
      if (this.deathT > 2.2) this.model.root.position.y -= (this.deathT - 2.2) * dt * 1.5;
      else this.syncModel(dt, false);
      if (this.deathT > 3.2) this.removed = true;
      return;
    }
    this.modeT += dt;
    if (this.attackCd > 0) this.attackCd -= dt;

    // reactions take priority
    let gravityMul = 1;
    switch (this.state) {
      case 'hitstun':
        this.stateT += dt;
        this.vel.x = damp(this.vel.x, 0, 7, dt);
        this.vel.z = damp(this.vel.z, 0, 7, dt);
        if (this.stateT > 0.42) this.setState('free');
        break;
      case 'air':
        this.stateT += dt;
        if (this.grounded && this.stateT > 0.12) {
          this.setState('knockdown');
          this.model.anim.play(CLIPS.knockdown);
          ctx.vfx.puff(this.pos, { count: 6, color: 0xb9a88a, speed: 2.5, up: 1, life: 0.6, size: 1, sizeEnd: 2.2, radius: 0.5 });
          ctx.audio.land();
        }
        break;
      case 'knockdown':
        this.stateT += dt;
        this.vel.x = damp(this.vel.x, 0, 6, dt);
        this.vel.z = damp(this.vel.z, 0, 6, dt);
        if (this.stateT > 1.45) this.setState('free');
        break;
      case 'stunned':
        break;
      default:
        if (this.stun > 0) {
          this.stun -= dt;
          this.vel.x = damp(this.vel.x, 0, 8, dt);
          this.vel.z = damp(this.vel.z, 0, 8, dt);
          this.releaseToken(ctx);
          this.atk = null;
          this.stunFx -= dt;
          if (this.stunFx <= 0) {
            this.stunFx = 0.25;
            ctx.vfx.burst(tmp.set(this.pos.x, this.pos.y + this.height + 0.3, this.pos.z), { count: 2, color: 0xffe66a, speed: 1.5, life: 0.4, size: 0.3, radius: 0.4 });
          }
          if (this.mode === 'telegraph' || this.mode === 'attack') this.mode = 'chase';
        } else {
          gravityMul = this.think(dt, ctx);
        }
    }
    if (this.state !== 'free') {
      this.releaseToken(ctx);
      if (this.mode === 'attack' || this.mode === 'telegraph' || this.mode === 'charge') {
        this.mode = 'chase';
        this.atk = null;
        this.attackCd = Math.max(this.attackCd, 0.8);
      }
    }
    this.physics(dt, ctx.col, { gravityMul, stepUp: this.heavy ? 0.9 : 0.65 });
    // keep inside the zone
    const b = ctx.col.bounds;
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > b) {
      this.pos.x *= b / r;
      this.pos.z *= b / r;
    }
    this.syncModel(dt, this.aggro);
  }

  // -----------------------------------------------------------------------------
  protected pickTarget(ctx: Ctx): Actor | null {
    if (this.team === 'player') {
      // allies fight the nearest hostile
      let best: Actor | null = null;
      let bd = 22;
      for (const e of ctx.enemies) {
        if (e.team === 'player' || !e.alive || !e.hittable) continue;
        const d = e.pos.distanceTo(this.pos);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      return best;
    }
    const p = ctx.player;
    let best: Actor | null = p.alive ? p : null;
    let bd = best ? p.pos.distanceTo(this.pos) : Infinity;
    for (const e of ctx.enemies) {
      if (e.team !== 'player' || !e.alive) continue;
      const d = e.pos.distanceTo(this.pos) + 3; // prefer the player
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  protected acquireToken(ctx: Ctx): boolean {
    if (this.team === 'player' || this.boss) return true;
    if (ctx.attackTokens.has(this)) return true;
    if (ctx.attackTokens.size >= MAX_TOKENS) return false;
    ctx.attackTokens.add(this);
    return true;
  }
  releaseToken(ctx: Ctx) {
    ctx.attackTokens.delete(this);
  }

  protected moveTowards(x: number, z: number, speed: number, dt: number, face = true) {
    tmp.set(x - this.pos.x, 0, z - this.pos.z);
    const d = tmp.length();
    if (d > 0.01) tmp.multiplyScalar(1 / d);
    const sp = Math.min(speed, d * 4);
    this.vel.x = damp(this.vel.x, tmp.x * sp, 8, dt);
    this.vel.z = damp(this.vel.z, tmp.z * sp, 8, dt);
    if (face && d > 0.1) this.faceTowards(x, z, dt, 8);
  }

  protected stop(dt: number) {
    this.vel.x = damp(this.vel.x, 0, 10, dt);
    this.vel.z = damp(this.vel.z, 0, 10, dt);
  }

  /** AI brain; returns the gravity multiplier for this frame. */
  protected think(dt: number, ctx: Ctx): number {
    const ai = this.def.ai;
    if (ai === 'dummy') {
      this.stop(dt);
      // training posts patch themselves up when left alone, so combos can be practised freely
      if (this.lastHurt > 3 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.5 * dt);
      return 1;
    }
    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      this.thinkT = 0.25 + Math.random() * 0.15;
      this.target = this.pickTarget(ctx);
      const t = this.target;
      if (t) {
        const d = t.pos.distanceTo(this.pos);
        if (!this.aggro && (d < (ai === 'ally' ? 22 : 15) || this.lastHurt < 0.5)) this.setAggro(ctx, true);
      }
      if (this.aggro && this.team !== 'player' && this.pos.distanceTo(this.home) > this.leash && this.mode !== 'attack') {
        this.setAggro(ctx, false);
        this.mode = 'return';
      }
      if (this.aggro && (!t || !t.alive)) this.setAggro(ctx, false);
    }
    const t = this.target;
    if (this.mode === 'return') {
      this.moveTowards(this.home.x, this.home.z, this.def.speed * 1.4, dt);
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25 * dt);
      if (this.pos.distanceTo(this.home) < 3) this.mode = 'idle';
      return 1;
    }
    if (!this.aggro || !t) {
      this.idle(dt);
      return 1;
    }
    switch (ai) {
      case 'ranged':
        return this.thinkRanged(dt, ctx, t);
      case 'brute':
        return this.thinkBrute(dt, ctx, t);
      default:
        return this.thinkMelee(dt, ctx, t);
    }
  }

  setAggro(ctx: Ctx, on: boolean) {
    if (on === this.aggro) return;
    this.aggro = on;
    if (on) {
      this.mode = 'chase';
      if (this.team !== 'player' && ctx.player.alive) ctx.player.inCombatT = Math.max(ctx.player.inCombatT, 4);
      // alert nearby camp members
      if (this.campId) for (const e of ctx.enemies) if (e.campId === this.campId && !e.aggro && e.pos.distanceTo(this.pos) < 18 && e.def.ai !== 'dummy') e.setAggro(ctx, true);
    } else {
      this.releaseToken(ctx);
      this.atk = null;
      this.mode = 'idle';
    }
  }

  protected idle(dt: number) {
    if (this.mode !== 'wander' && this.mode !== 'idle') this.mode = 'idle';
    if (this.mode === 'idle') {
      this.stop(dt);
      if (this.modeT > 2 + Math.random() * 3 && this.def.speed > 0) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * 7;
        this.wanderTo.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
        this.mode = 'wander';
        this.modeT = 0;
      }
    } else {
      this.moveTowards(this.wanderTo.x, this.wanderTo.z, 1.6, dt);
      if (Math.hypot(this.wanderTo.x - this.pos.x, this.wanderTo.z - this.pos.z) < 0.6 || this.modeT > 6) {
        this.mode = 'idle';
        this.modeT = 0;
      }
    }
  }

  protected setMode(m: AIMode) {
    this.mode = m;
    this.modeT = 0;
  }

  // ---- melee -------------------------------------------------------------------
  protected thinkMelee(dt: number, ctx: Ctx, t: Actor): number {
    const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz) - t.radius - this.radius;
    const sp = this.def.speed * (this.boss ? 1.1 : 1);
    const reach = this.moves.light[0].range * this.scale;
    switch (this.mode) {
      case 'telegraph':
      case 'attack':
        return this.runAttack(dt, ctx, t);
      default: {
        // agents blink to the target's flank when far away
        if (this.def.ai === 'agent' && dist > 9 && this.modeT > 1.5 && Math.random() < dt * 0.8) {
          this.blink(ctx, t);
          return 1;
        }
        if (this.def.ai === 'agent' && dist > 6 && dist < 16 && this.attackCd <= 0 && Math.random() < dt * 0.6) {
          this.throwAt(ctx, t, 'kunai');
          this.attackCd = 1.4;
          return 1;
        }
        if (dist > 6.5 || this.team === 'player') {
          // chase
          if (dist > reach * 0.8) this.moveTowards(t.pos.x, t.pos.z, sp, dt);
          else this.stop(dt);
          if (this.team === 'player' && dist <= reach + 0.2 && this.attackCd <= 0) this.beginAttack(ctx, 2);
          if (this.mode !== 'chase') this.setMode('chase');
          return 1;
        }
        if (this.attackCd <= 0 && this.acquireToken(ctx)) {
          if (dist > reach) this.moveTowards(t.pos.x, t.pos.z, sp * 1.2, dt);
          else {
            this.beginAttack(ctx, this.def.ai === 'agent' ? 3 : 1 + Math.floor(Math.random() * 3));
          }
          return 1;
        }
        // circle the target while waiting for a token
        const ring = 4.8;
        const ang = Math.atan2(this.pos.x - t.pos.x, this.pos.z - t.pos.z) + this.strafe * 0.6 * dt * 2;
        const wx = t.pos.x + Math.sin(ang) * ring, wz = t.pos.z + Math.cos(ang) * ring;
        this.moveTowards(wx, wz, sp * 0.5, dt, false);
        this.faceTowards(t.pos.x, t.pos.z, dt, 8);
        if (Math.random() < dt * 0.3) this.strafe *= -1;
        return 1;
      }
    }
  }

  protected beginAttack(ctx: Ctx, chain: number) {
    this.chainLeft = chain;
    this.chain = 0;
    this.setMode('telegraph');
    this.unblockable = this.def.ai === 'brute' && Math.random() < 0.4;
    this.model.anim.play(this.unblockable ? CLIPS.overhead : CLIPS.telegraph, this.def.ai === 'agent' ? 1.6 : 1);
    this.glint(ctx);
  }

  glint(ctx: Ctx, red = this.unblockable) {
    const c = red ? 0xff2a2a : 0xffffff;
    this.model.boneWorld('head', tmp);
    tmp.y += 0.35 * this.scale;
    ctx.vfx.burst(tmp, { count: 1, color: c, speed: 0, life: 0.35, size: 2.2 * Math.max(1, this.scale * 0.8), sizeEnd: 0.2 });
    ctx.vfx.burst(tmp, { count: 6, color: c, speed: 3, life: 0.25, size: 0.3 });
    if (red) this.model.flash(0xff2020, 0.6);
  }

  protected runAttack(dt: number, ctx: Ctx, t: Actor): number {
    if (this.mode === 'telegraph') {
      this.stop(dt);
      this.faceTowards(t.pos.x, t.pos.z, dt, 10);
      const dur = this.unblockable ? 0.85 : this.telegraphDur;
      if (this.modeT >= dur) this.startSwing(ctx);
      return 1;
    }
    // attack
    const def = this.atk!;
    const sp = this.def.ai === 'brute' ? 0.85 : this.def.ai === 'agent' ? 1.05 : 0.9;
    this.atkT += dt * sp;
    if (this.atkT < 0.14) {
      const dist = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - t.radius - this.radius;
      const lunge = dist > def.range * 0.6 ? Math.min(9, def.lunge * 5) : 0;
      this.vel.x = Math.sin(this.yaw) * lunge;
      this.vel.z = Math.cos(this.yaw) * lunge;
      this.faceTowards(t.pos.x, t.pos.z, dt, 6);
    } else this.stop(dt);
    while (this.atkHitIdx < def.hit.length && this.atkT >= def.hit[this.atkHitIdx]) {
      this.meleeHit(ctx, def, t);
      this.atkHitIdx++;
    }
    if (this.atkT >= def.clip.dur * 0.85) {
      this.chain++;
      this.chainLeft--;
      if (this.chainLeft > 0 && t.alive) this.startSwing(ctx);
      else this.endAttack(ctx);
    }
    return 1;
  }

  protected startSwing(ctx: Ctx) {
    const m = this.moves;
    let def: AttackDef;
    if (this.unblockable) def = m.slam;
    else if (this.def.ai === 'brute') def = this.chain === 0 ? m.heavy : m.light[3];
    else def = m.light[this.chain % m.light.length];
    this.atk = def;
    this.atkT = 0;
    this.atkHitIdx = 0;
    this.setMode('attack');
    this.model.anim.play(def.clip, this.def.ai === 'brute' ? 0.85 : 0.9);
    if (def === m.slam || def === m.heavy) ctx.audio.heavySwish();
    else ctx.audio.swish(0.8 + Math.random() * 0.2);
  }

  protected endAttack(ctx: Ctx) {
    this.atk = null;
    this.unblockable = false;
    this.releaseToken(ctx);
    this.attackCd = (this.def.ai === 'agent' ? 0.9 : 1.6) + Math.random() * 1.4;
    this.setMode('chase');
    this.strafe = Math.random() < 0.5 ? 1 : -1;
  }

  protected meleeHit(ctx: Ctx, def: AttackDef, t: Actor) {
    const col = this.unblockable ? 0xff3030 : ELEMENTS[this.def.element].color;
    tmp.copy(this.pos).setY(this.pos.y + this.height * 0.55);
    if (def.slash === 'slam') {
      tmp2.set(this.pos.x + Math.sin(this.yaw) * 1.8 * this.scale, 0, this.pos.z + Math.cos(this.yaw) * 1.8 * this.scale);
      tmp2.y = ctx.col.groundAt(tmp2.x, tmp2.z, this.pos.y + 1);
      ctx.vfx.ring(tmp2, col, def.range * this.scale * 0.9, 0.5, 0.06, true);
      ctx.vfx.puff(tmp2, { count: 10, color: 0xb9a88a, speed: 4, up: 1, life: 0.7, size: 1.2, sizeEnd: 2.6, radius: 0.6 });
      ctx.cam.shake(0.25);
      ctx.audio.explosion(0.6);
    } else ctx.vfx.slash(tmp, this.yaw, def.slash === 'v' ? Math.PI / 2 : def.slash === 'hl' ? -0.2 : 0.2, def.range * this.scale * 0.7, col, 0.18, def.slash === 'hl');
    const targets: Actor[] = this.team === 'player' ? ctx.enemies.filter((e) => e.team !== 'player' && e.alive) : [ctx.player, ...ctx.enemies.filter((e) => e.team === 'player' && e.alive)];
    for (const a of targets) {
      if (!a.alive) continue;
      const dx = a.pos.x - this.pos.x, dz = a.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz) - a.radius;
      const range = def.range * this.scale + 0.3;
      if (dist > range) continue;
      if (Math.abs(a.pos.y - this.pos.y) > 1.8 + this.height * 0.3) continue;
      if (!def.aoe && dist > 0.5 && Math.abs(angleDiff(this.yaw, Math.atan2(dx, dz))) > def.arc + 0.3) continue;
      const dir = new THREE.Vector3(dx, 0, dz).normalize();
      const info: HitInfo = {
        attacker: this,
        dmg: Math.round(this.dmg * def.dmg * (0.9 + Math.random() * 0.2)),
        knock: def.knock * 0.8,
        lift: Math.min(def.lift, 7) * (this.team === 'player' ? 1 : 0.7),
        dir,
        stagger: def.stagger || this.unblockable,
        element: this.def.element,
        kind: this.boss ? 'boss' : 'melee',
        unblockable: this.unblockable,
        hitstop: 0.06,
      };
      ctx.hit(a, info);
    }
  }

  // ---- ranged ------------------------------------------------------------------
  protected thinkRanged(dt: number, ctx: Ctx, t: Actor): number {
    const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (this.mode === 'telegraph' || this.mode === 'attack') {
      if (this.atk) return this.runAttack(dt, ctx, t);
    }
    if (this.mode === 'shoot') {
      this.stop(dt);
      this.faceTowards(t.pos.x, t.pos.z, dt, 10);
      if (this.modeT > 0.55) {
        const kind = this.def.weapon === 'kunai' ? 'kunai' : this.def.element === 'earth' ? 'sand' : 'orb';
        this.throwAt(ctx, t, kind);
        this.attackCd = 2.2 + Math.random() * 1.8;
        this.setMode('chase');
      }
      return 1;
    }
    if (dist < 4 && this.attackCd <= 0 && this.acquireToken(ctx)) {
      this.beginAttack(ctx, 1);
      return 1;
    }
    if (dist < 7) {
      // back off
      this.moveTowards(this.pos.x - dx, this.pos.z - dz, this.def.speed * 0.9, dt, false);
      this.faceTowards(t.pos.x, t.pos.z, dt, 8);
    } else if (dist > 15) {
      this.moveTowards(t.pos.x, t.pos.z, this.def.speed, dt);
    } else {
      const ang = Math.atan2(this.pos.x - t.pos.x, this.pos.z - t.pos.z) + this.strafe * 0.5 * dt;
      this.moveTowards(t.pos.x + Math.sin(ang) * dist, t.pos.z + Math.cos(ang) * dist, this.def.speed * 0.45, dt, false);
      this.faceTowards(t.pos.x, t.pos.z, dt, 8);
      if (this.attackCd <= 0) {
        this.setMode('shoot');
        this.model.anim.play(this.def.weapon === 'kunai' ? CLIPS.telegraph : CLIPS.seal, 1);
        this.glint(ctx, false);
      }
    }
    return 1;
  }

  throwAt(ctx: Ctx, t: Actor, kind: 'kunai' | 'sand' | 'orb') {
    const from = this.center(new THREE.Vector3());
    from.y += 0.2;
    const to = t.center(tmp2);
    const el = ELEMENTS[this.def.element];
    if (kind === 'kunai') {
      this.model.anim.play(CLIPS.throw);
      ctx.audio.throwKnife();
      const base = to.clone().sub(from).normalize();
      for (const a of [-0.12, 0, 0.12]) {
        const v = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a).multiplyScalar(22);
        ctx.projectiles.spawn({ team: this.team, owner: this, kind: 'kunai', pos: from, vel: v, dmg: Math.round(this.dmg * 0.55), radius: 0.35, life: 1.6, color: 0xcccccc, knock: 1.5, trail: false });
      }
    } else if (kind === 'sand') {
      this.model.anim.play(CLIPS.cast);
      ctx.audio.element('earth');
      const d = Math.hypot(to.x - from.x, to.z - from.z);
      const tt = Math.max(0.5, d / 16);
      const v = new THREE.Vector3((to.x - from.x) / tt, (to.y - from.y) / tt + 0.5 * 18 * tt, (to.z - from.z) / tt);
      ctx.projectiles.spawn({ team: this.team, owner: this, kind: 'sand', pos: from, vel: v, gravity: 18, dmg: Math.round(this.dmg * 0.9), radius: 0.5, life: 3, color: 0xd9b26a, color2: 0xfff0c8, size: 1.2, explode: 2.2, knock: 4, lift: 4 });
    } else {
      this.model.anim.play(CLIPS.cast);
      ctx.audio.element(this.def.element);
      const v = to.clone().sub(from).normalize().multiplyScalar(13);
      ctx.projectiles.spawn({ team: this.team, owner: this, kind: 'orb', pos: from, vel: v, dmg: Math.round(this.dmg * 0.85), radius: 0.55, life: 3, color: el.color, color2: el.color2, size: 1.1, homing: t, homingRate: 1.6, knock: 3, element: this.def.element });
    }
  }

  // ---- brute -------------------------------------------------------------------
  protected thinkBrute(dt: number, ctx: Ctx, t: Actor): number {
    const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz) - t.radius - this.radius;
    if (this.mode === 'telegraph' || this.mode === 'attack') return this.runAttack(dt, ctx, t);
    if (this.mode === 'charge') return this.runCharge(dt, ctx, t);
    const reach = this.moves.heavy.range * this.scale * 0.8;
    if (dist > 7 && dist < 16 && this.attackCd <= 0 && Math.random() < dt * 1.2 && this.acquireToken(ctx)) {
      this.setMode('charge');
      this.unblockable = true;
      this.model.anim.play(CLIPS.bossRoar, 1.6);
      this.glint(ctx, true);
      return 1;
    }
    if (dist > reach) this.moveTowards(t.pos.x, t.pos.z, this.def.speed, dt);
    else {
      this.stop(dt);
      this.faceTowards(t.pos.x, t.pos.z, dt, 5);
      if (this.attackCd <= 0 && this.acquireToken(ctx)) this.beginAttack(ctx, 2);
    }
    return 1;
  }

  protected runCharge(dt: number, ctx: Ctx, t: Actor): number {
    const wind = 0.7;
    if (this.modeT < wind) {
      this.stop(dt);
      this.faceTowards(t.pos.x, t.pos.z, dt, 6);
      return 1;
    }
    const sp = 15;
    this.vel.x = Math.sin(this.yaw) * sp;
    this.vel.z = Math.cos(this.yaw) * sp;
    if (Math.random() < 0.5) ctx.vfx.puff(this.pos, { count: 1, color: 0xb9a88a, speed: 1, up: 0.5, life: 0.5, size: 1, sizeEnd: 2, radius: 0.5 });
    const targets: Actor[] = [ctx.player, ...ctx.enemies.filter((e) => e.team === 'player')];
    for (const a of targets) {
      if (!a.alive) continue;
      if (Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z) < this.radius + a.radius + 0.6 && Math.abs(a.pos.y - this.pos.y) < 2) {
        tmp.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        ctx.hit(a, { attacker: this, dmg: Math.round(this.dmg * 1.6), knock: 12, lift: 6, dir: tmp.clone(), stagger: true, kind: this.boss ? 'boss' : 'melee', unblockable: true, hitstop: 0.1 });
        ctx.cam.shake(0.35);
        this.modeT = 99;
      }
    }
    if (this.modeT > wind + 0.85 || this.blockedWall) {
      if (this.blockedWall) {
        ctx.cam.shake(0.3);
        this.stun = 1.6; // dazed after crashing into a wall
      }
      this.unblockable = false;
      this.releaseToken(ctx);
      this.attackCd = 2 + Math.random();
      this.setMode('chase');
    }
    return 1;
  }

  blink(ctx: Ctx, t: Actor) {
    ctx.vfx.smokePuff(this.center(tmp).clone(), 0.9);
    ctx.audio.smoke();
    const a = Math.random() * Math.PI * 2;
    this.pos.set(t.pos.x + Math.sin(a) * 3.2, t.pos.y + 0.5, t.pos.z + Math.cos(a) * 3.2);
    ctx.col.resolve(this.pos, this.radius, this.height);
    this.pos.y = ctx.col.groundAt(this.pos.x, this.pos.z, this.pos.y + 2, 3);
    this.vel.set(0, 0, 0);
    this.faceTowards(t.pos.x, t.pos.z, 0, 100);
    ctx.vfx.smokePuff(this.center(tmp).clone(), 0.9);
    this.setMode('chase');
    this.modeT = 0;
  }

  // -----------------------------------------------------------------------------
  override react(h: HitInfo, ctx: Ctx) {
    this.lastHurt = 0;
    this.hitsTaken++;
    if (!this.aggro) this.setAggro(ctx, true);
    if (this.def.ai === 'dummy') {
      this.model.flash(0xffffff, 0.1);
      this.model.anim.play(CLIPS.hit);
      return;
    }
    // agents sometimes vanish after taking a few hits
    if (this.def.ai === 'agent' && this.hitsTaken % 5 === 0 && this.state === 'free' && h.lift < 6 && ctx.player.alive && !this.boss) {
      this.blink(ctx, ctx.player);
      return;
    }
    if (this.mode === 'charge' && this.def.ai === 'brute' && !h.stagger) {
      this.model.flash(0xffffff, 0.06);
      return;
    }
    super.react(h, ctx);
  }

  override dispose() {
    super.dispose();
  }
}
