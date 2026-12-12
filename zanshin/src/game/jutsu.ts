import * as THREE from 'three';
import type { Ctx, HitInfo } from './ctx';
import type { Player } from '../entities/player';
import type { Enemy } from '../entities/enemy';
import { ELEMENTS, type JutsuDef } from '../data/jutsu';
import { CLIPS } from '../three/anim';
import { rollDamage } from '../systems/stats';
import { tex, toon } from '../three/toon';
import { angleDiff } from '../core/math';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

interface Timer {
  t: number;
  fn: () => void;
}

interface Watch {
  t: number;
  max: number;
  fn: (dt: number) => boolean; // return true when finished
}

export const rankMul = (rank: number) => 1 + 0.15 * (Math.max(1, rank) - 1);

/** Executes jutsu: animations, VFX, damage and special movement. */
export class JutsuSystem {
  private timers: Timer[] = [];
  private watches: Watch[] = [];
  constructor(private getCtx: () => Ctx) {}

  private at(t: number, fn: () => void) {
    this.timers.push({ t, fn });
  }
  private watch(max: number, fn: (dt: number) => boolean) {
    this.watches.push({ t: 0, max, fn });
  }

  update(dt: number) {
    for (const t of this.timers) t.t -= dt;
    const due = this.timers.filter((t) => t.t <= 0);
    this.timers = this.timers.filter((t) => t.t > 0);
    for (const t of due) t.fn();
    for (const w of this.watches) {
      w.t += dt;
      if (w.fn(dt) || w.t > w.max) w.t = Infinity;
    }
    this.watches = this.watches.filter((w) => w.t !== Infinity);
  }

  clear() {
    this.timers = [];
    this.watches = [];
  }

  // -----------------------------------------------------------------------------
  private dmg(ctx: Ctx, def: JutsuDef, rank: number, mul: number, e: Enemy) {
    const d = ctx.derived;
    return rollDamage(d.jutsuPower, def.dmg * rankMul(rank) * mul, e.reduction, d.critChance, Math.random(), Math.random());
  }

  private hitEnemy(ctx: Ctx, p: Player, def: JutsuDef, rank: number, e: Enemy, mul: number, o: Partial<HitInfo> & { from?: THREE.Vector3 } = {}) {
    if (!e.alive || !e.hittable || e.team === 'player') return false;
    const { dmg, crit } = this.dmg(ctx, def, rank, mul, e);
    const from = o.from ?? p.pos;
    const dir = new THREE.Vector3(e.pos.x - from.x, 0, e.pos.z - from.z);
    if (dir.lengthSq() < 0.001) dir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    dir.normalize();
    return ctx.hit(e, {
      attacker: p, dmg, crit, knock: o.knock ?? 3, lift: o.lift ?? 0, dir, stagger: o.stagger, element: def.element,
      kind: def.slot === 4 ? 'ult' : 'jutsu', stun: o.stun, burn: o.burn, pull: o.pull, hitstop: o.hitstop ?? 0.05, noFlinch: o.noFlinch,
    });
  }

  private enemiesIn(ctx: Ctx, c: THREE.Vector3, r: number, dy = 4): Enemy[] {
    return ctx.enemies.filter((e) => e.alive && e.hittable && e.team !== 'player' && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < r + e.radius && Math.abs(e.pos.y + e.height * 0.5 - c.y) < dy + e.height * 0.5);
  }

  private aim(ctx: Ctx, p: Player): { target: Enemy | null; dir: THREE.Vector3; point: THREE.Vector3 } {
    const t = p.soft && p.soft.alive && p.soft.pos.distanceTo(p.pos) < 30 ? p.soft : p.bestTarget(ctx, 22, null);
    const from = p.center(new THREE.Vector3());
    if (t) {
      const point = t.center(new THREE.Vector3());
      p.faceTowards(t.pos.x, t.pos.z, 0, 100);
      return { target: t, dir: point.clone().sub(from).normalize(), point };
    }
    const inp = ctx.input;
    let yaw = p.yaw;
    if (Math.hypot(inp.move.x, inp.move.y) < 0.2 && p.state !== 'attack') yaw = Math.atan2(-Math.sin(ctx.cam.yaw), -Math.cos(ctx.cam.yaw));
    p.yaw = yaw;
    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const point = p.pos.clone().addScaledVector(dir, 10);
    point.y = ctx.col.groundAt(point.x, point.z, p.pos.y + 3, 6) + 1;
    return { target: null, dir, point };
  }

  private hand(p: Player) {
    return p.model.boneWorld('handR', new THREE.Vector3());
  }

  // -----------------------------------------------------------------------------
  /** Starts a jutsu; returns how long the caster is busy. */
  cast(p: Player, def: JutsuDef, rank: number): number {
    const ctx = this.getCtx();
    const el = ELEMENTS[def.element];
    ctx.audio.seal();
    ctx.vfx.sigil(p.pos.clone().setY(p.pos.y + 0.06), el.glyph, el.css, 1.4, 0.7);
    if (def.slot === 4) return this.ultimate(ctx, p, def, rank);
    const fireAt = 0.24;
    p.model.anim.play(CLIPS.seal, 1.4);
    this.at(fireAt - 0.08, () => p.model.anim.play(def.kind === 'nova' || def.kind === 'stun' || def.kind === 'heal' || def.kind === 'guard' ? CLIPS.castBoth : CLIPS.cast));
    switch (def.kind) {
      case 'bolt':
        this.at(fireAt, () => this.bolt(ctx, p, def, rank));
        return 0.48;
      case 'cone':
        this.at(fireAt, () => this.cone(ctx, p, def, rank));
        return 0.55;
      case 'nova':
        this.at(fireAt + 0.05, () => this.nova(ctx, p, def, rank));
        return 0.6;
      case 'pillar':
        this.pillar(ctx, p, def, rank, fireAt);
        return 0.5;
      case 'dash':
        this.at(0.12, () => this.dash(ctx, p, def, rank));
        return 0.5;
      case 'line':
        this.at(fireAt, () => this.line(ctx, p, def, rank));
        return 0.55;
      case 'chain':
        this.at(fireAt, () => this.chain(ctx, p, def, rank));
        return 0.5;
      case 'teleport':
        this.at(0.16, () => this.teleport(ctx, p, def, rank));
        return 0.6;
      case 'heal':
        this.at(fireAt, () => this.heal(ctx, p));
        return 0.6;
      case 'guard':
        this.at(fireAt, () => this.guard(ctx, p));
        return 0.6;
      case 'leap':
        this.at(0.1, () => this.leap(ctx, p, def, rank));
        return 2.4;
      case 'stun':
        this.at(fireAt, () => this.stun(ctx, p, def, rank));
        return 0.6;
      default:
        return 0.4;
    }
  }

  // ---- slot jutsu ---------------------------------------------------------------
  private bolt(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS[def.element];
    const { target, dir } = this.aim(ctx, p);
    const from = this.hand(p).addScaledVector(dir, 0.4);
    ctx.audio.element(def.element);
    ctx.vfx.burst(from, { count: 12, color: el.color, color2: el.color2, speed: 4, life: 0.3, size: 0.5 });
    const dmgOf = (e?: Enemy) => (e ? this.dmg(ctx, def, rank, 1, e).dmg : 0);
    // projectile damage is rolled against an average enemy; per-target defence is applied by the resolver
    const base = rollDamage(ctx.derived.jutsuPower, def.dmg * rankMul(rank), 0.03, ctx.derived.critChance, Math.random(), Math.random()).dmg;
    void dmgOf;
    const common = { team: 'player' as const, owner: p, element: def.element, hitKind: 'jutsu' as const, color: el.color, color2: el.color2 };
    switch (def.element) {
      case 'fire':
        ctx.projectiles.spawn({ ...common, kind: 'bird', pos: from, vel: dir.clone().multiplyScalar(26), dmg: base, radius: 0.8, life: 2, size: 1.6, homing: target, homingRate: 3, explode: 3.2, knock: 7, lift: 7, burn: 3 });
        break;
      case 'water':
        ctx.projectiles.spawn({ ...common, kind: 'orb', pos: from, vel: dir.clone().multiplyScalar(20), dmg: base, radius: 0.8, life: 2.5, size: 1.5, homing: target, homingRate: 6, explode: 2.4, knock: 3, lift: 9 });
        break;
      case 'lightning':
        ctx.projectiles.spawn({ ...common, kind: 'needle', pos: from, vel: dir.clone().multiplyScalar(70), dmg: base, radius: 0.6, life: 0.8, pierce: true, homing: target, homingRate: 10, knock: 2, stun: 0.7 });
        if (target) ctx.vfx.lightning(from, target.center(tmp), el.color, 0.15, 0.08);
        break;
      case 'wind':
        ctx.projectiles.spawn({ ...common, kind: 'crescent', pos: from, vel: dir.clone().setY(dir.y * 0.3).normalize().multiplyScalar(32), dmg: base, radius: 1.3, life: 0.9, size: 1.7, pierce: true, knock: 7, lift: 2 });
        break;
      case 'earth': {
        // rip a boulder from the ground and hurl it in an arc
        const g = p.pos.clone().addScaledVector(dir.clone().setY(0).normalize(), 1.5);
        ctx.vfx.spikes(g, 0xa88a60, 0.5, 0.5);
        const to = target ? target.center(new THREE.Vector3()) : p.pos.clone().addScaledVector(dir, 14);
        const fromB = p.pos.clone().setY(p.pos.y + 2.6);
        const d = Math.hypot(to.x - fromB.x, to.z - fromB.z);
        const tt = Math.max(0.35, d / 22);
        const vel = new THREE.Vector3((to.x - fromB.x) / tt, (to.y - fromB.y) / tt + 0.5 * 20 * tt, (to.z - fromB.z) / tt);
        ctx.projectiles.spawn({ ...common, kind: 'boulder', pos: fromB, vel, gravity: 20, dmg: base, radius: 1, life: 3, size: 1.4, explode: 3.6, knock: 8, lift: 9, stagger: true, color: 0xb08850, color2: 0xfff0c8 });
        break;
      }
    }
  }

  private cone(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS[def.element];
    const { dir } = this.aim(ctx, p);
    const yaw = Math.atan2(dir.x, dir.z);
    const fire = def.element === 'fire';
    const range = fire ? 9 : 10;
    const half = fire ? 0.55 : 0.5;
    ctx.audio.element(def.element, true);
    const from = this.hand(p);
    // VFX: a gush of particles along the cone
    for (let i = 0; i < 6; i++) {
      this.at(i * 0.04, () => {
        ctx.vfx.burst(from, { count: fire ? 26 : 16, color: el.color, color2: el.color2, speed: range * 2.2, speedMin: range, dir: dir.clone(), spread: 0.18, life: 0.45, size: fire ? 1.1 : 0.6, sizeEnd: fire ? 2.2 : 0.2, drag: 2 });
        if (!fire) ctx.vfx.vring(from.clone().addScaledVector(dir, 1 + i * 1.3), yaw, el.color, 0.6 + i * 0.35, 0.25);
      });
    }
    if (fire) ctx.vfx.light(from.clone().addScaledVector(dir, 3), el.color, 60, 0.5);
    ctx.cam.shake(0.15);
    for (const e of this.enemiesIn(ctx, p.pos.clone().setY(p.pos.y + 1), range, 3)) {
      const ang = Math.abs(angleDiff(yaw, Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z)));
      if (ang > half + 0.15) continue;
      this.hitEnemy(ctx, p, def, rank, e, 1, fire ? { knock: 5, lift: 3, burn: 4, stagger: true } : { knock: 16, lift: 5, stagger: true });
    }
  }

  private nova(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS[def.element];
    const water = def.element === 'water';
    const r = 7.5;
    const center = p.pos.clone();
    ctx.audio.element(def.element, true);
    // swirling vortex mesh
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: el.color, map: tex.swirl(), transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.7, 2.6, 40, 1, true), mat);
    cyl.position.y = 1.3;
    const tor = new THREE.Mesh(new THREE.TorusGeometry(r * 0.85, 0.35, 6, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: el.color2, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    tor.position.y = 0.4;
    g.add(cyl, tor);
    g.position.copy(center);
    ctx.scene.add(g);
    ctx.vfx.custom(g, 1.2, (k, dt) => {
      g.rotation.y += dt * 9;
      const s = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) * 0.4;
      g.scale.set(s, 0.6 + k * 1.4, s);
      mat.opacity = 0.7 * (1 - k);
      if (Math.random() < 0.7) {
        const a = Math.random() * Math.PI * 2;
        ctx.vfx.burst(tmp.set(center.x + Math.cos(a) * r * s, center.y + 0.5, center.z + Math.sin(a) * r * s), { count: 1, color: el.color2, speed: 2, up: 4, life: 0.5, size: 0.5 });
      }
    }, () => {
      cyl.geometry.dispose();
      tor.geometry.dispose();
      mat.dispose();
      (tor.material as THREE.Material).dispose();
    });
    // three pulling ticks, then a lift
    for (let i = 0; i < 3; i++) {
      this.at(i * 0.25, () => {
        for (const e of this.enemiesIn(ctx, center.clone().setY(center.y + 1), r + 1.5, 3)) {
          const pull = new THREE.Vector3(center.x - e.pos.x, 0, center.z - e.pos.z).multiplyScalar(2.2);
          this.hitEnemy(ctx, p, def, rank, e, 0.22, { knock: 0, pull, noFlinch: false, from: center, hitstop: 0.02 });
        }
      });
    }
    this.at(0.8, () => {
      ctx.vfx.ring(center, el.color, r, 0.4, 0.1, true);
      for (const e of this.enemiesIn(ctx, center.clone().setY(center.y + 1), r + 1, 3)) this.hitEnemy(ctx, p, def, rank, e, 0.4, { knock: 1, lift: water ? 11 : 13, from: center, stagger: true });
      ctx.cam.shake(0.2);
    });
  }

  private pillar(ctx: Ctx, p: Player, def: JutsuDef, rank: number, fireAt: number) {
    const el = ELEMENTS[def.element];
    const { target, point } = this.aim(ctx, p);
    const pos = target ? target.pos.clone() : point.clone();
    pos.y = ctx.col.groundAt(pos.x, pos.z, pos.y + 2, 4);
    ctx.vfx.sigil(pos.clone().setY(pos.y + 0.05), el.glyph, el.css, 3, fireAt + 0.4);
    ctx.vfx.burst(pos, { count: 14, color: el.color, speed: 1, up: 3, life: 0.4, size: 0.4, radius: 2 });
    this.at(fireAt + 0.25, () => {
      ctx.audio.explosion(1);
      ctx.audio.element('fire', true);
      ctx.vfx.pillar(pos, el.color, 2.6, 14, 1.0, false, 8);
      ctx.vfx.pillar(pos, el.color2, 1.4, 16, 0.8, false, -10);
      ctx.vfx.burst(pos, { count: 40, color: el.color, color2: el.color2, speed: 6, up: 14, life: 0.9, size: 1, sizeEnd: 0.2, radius: 1.5 });
      ctx.vfx.light(pos.clone().setY(pos.y + 3), el.color, 80, 0.6);
      ctx.vfx.ring(pos, el.color, 4, 0.5, 0.05, true);
      ctx.cam.shake(0.35);
      for (const e of this.enemiesIn(ctx, pos.clone().setY(pos.y + 1), 3.2, 6)) this.hitEnemy(ctx, p, def, rank, e, 1, { knock: 1, lift: 15, burn: 4, stagger: true, from: pos, hitstop: 0.1 });
    });
  }

  private dash(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS[def.element];
    const { target, dir } = this.aim(ctx, p);
    const flat = dir.clone().setY(0).normalize();
    const dist = target ? Math.min(14, target.pos.distanceTo(p.pos) + 4) : 11;
    const dur = 0.24;
    p.castControl = true;
    p.castGravity = 0;
    p.invuln = 0.4;
    p.model.anim.play(CLIPS.dash);
    ctx.audio.element(def.element, true);
    ctx.audio.dash();
    const start = p.pos.clone();
    const hitSet = new Set<number>();
    let last = p.pos.clone();
    this.watch(dur + 0.05, () => {
      p.vel.set(flat.x * (dist / dur), 0, flat.z * (dist / dur));
      // trail of fire
      if (p.pos.distanceTo(last) > 1.2) {
        last = p.pos.clone();
        ctx.vfx.pillar(last, el.color, 0.7, 2.4, 0.6, true, 4);
        ctx.vfx.burst(last, { count: 6, color: el.color, color2: el.color2, speed: 2, up: 3, life: 0.6, size: 0.7 });
      }
      p.spawnGhost(ctx, el.color);
      for (const e of this.enemiesIn(ctx, p.center(tmp), 2.4, 2)) {
        if (hitSet.has(e.id)) continue;
        hitSet.add(e.id);
        this.hitEnemy(ctx, p, def, rank, e, 1, { knock: 3, lift: 8, burn: 3, stagger: true, from: start });
      }
      return false;
    });
    this.at(dur, () => {
      p.vel.set(flat.x * 3, 0, flat.z * 3);
      p.castControl = false;
    });
  }

  private line(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS[def.element];
    const { dir } = this.aim(ctx, p);
    if (def.element === 'water') {
      const from = this.hand(p);
      const to = from.clone().addScaledVector(dir, 24);
      ctx.audio.element('water', true);
      ctx.vfx.beam(from, to, el.color, 1.0, 0.6);
      ctx.vfx.beam(from, to, 0xffffff, 0.35, 0.5);
      ctx.vfx.burst(from, { count: 20, color: el.color2, speed: 6, life: 0.4, size: 0.5 });
      ctx.vfx.burst(to, { count: 30, color: el.color, color2: el.color2, speed: 8, life: 0.6, size: 0.7 });
      ctx.cam.shake(0.2);
      for (const e of ctx.enemies) {
        if (!e.alive || !e.hittable || e.team === 'player') continue;
        // distance from segment
        const c = e.center(tmp);
        const ab = tmp2.copy(to).sub(from);
        const t = Math.max(0, Math.min(1, c.clone().sub(from).dot(ab) / ab.lengthSq()));
        const closest = from.clone().addScaledVector(ab, t);
        if (closest.distanceTo(c) < 1.3 + e.radius) this.hitEnemy(ctx, p, def, rank, e, 1, { knock: 11, lift: 3, stagger: true });
      }
    } else {
      // stone spikes erupting in sequence
      const flat = dir.clone().setY(0).normalize();
      ctx.audio.element('earth', true);
      const hitSet = new Set<number>();
      for (let i = 1; i <= 8; i++) {
        this.at(i * 0.05, () => {
          const pos = p.pos.clone().addScaledVector(flat, i * 2);
          pos.y = ctx.col.groundAt(pos.x, pos.z, pos.y + 3, 6);
          ctx.vfx.spikes(pos, 0xb08850, 0.75, 0.9);
          ctx.vfx.puff(pos, { count: 3, color: 0xc8b090, speed: 2, up: 2, life: 0.5, size: 0.8, sizeEnd: 1.6, radius: 0.4 });
          if (i % 2 === 0) ctx.audio.hit(0.6);
          for (const e of this.enemiesIn(ctx, pos.clone().setY(pos.y + 1), 1.8, 3)) {
            if (hitSet.has(e.id)) continue;
            hitSet.add(e.id);
            this.hitEnemy(ctx, p, def, rank, e, 1, { knock: 1, lift: 10, stagger: true, from: pos });
          }
        });
      }
    }
  }

  private chain(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS[def.element];
    const { target } = this.aim(ctx, p);
    ctx.audio.element('lightning', true);
    const hand = this.hand(p);
    const chain: Enemy[] = [];
    let cur: Enemy | null = target;
    if (!cur) {
      ctx.vfx.lightning(hand, hand.clone().add(new THREE.Vector3(Math.sin(p.yaw) * 8, 0, Math.cos(p.yaw) * 8)), el.color, 0.25, 0.1);
      return;
    }
    while (cur && chain.length < 5) {
      chain.push(cur);
      let next: Enemy | null = null;
      let bd = 10;
      for (const e of ctx.enemies) {
        if (!e.alive || !e.hittable || e.team === 'player' || chain.includes(e)) continue;
        const d = e.pos.distanceTo(cur.pos);
        if (d < bd) {
          bd = d;
          next = e;
        }
      }
      cur = next;
    }
    let prev = hand;
    chain.forEach((e, i) => {
      const from = prev.clone();
      const to = e.center(new THREE.Vector3());
      prev = to;
      this.at(i * 0.09, () => {
        ctx.vfx.lightning(from, to, el.color, 0.3, 0.12);
        ctx.vfx.lightning(from, to, 0xffffff, 0.2, 0.05);
        ctx.vfx.impact(to, el.color, 0.8);
        ctx.vfx.light(to, el.color, 30, 0.2);
        ctx.audio.thunder();
        this.hitEnemy(ctx, p, def, rank, e, 1 - i * 0.08, { knock: 2, stun: 1.2, stagger: true });
      });
    });
  }

  private teleport(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS[def.element];
    const { target } = this.aim(ctx, p);
    const from = p.center(new THREE.Vector3());
    p.spawnGhost(ctx, el.color);
    ctx.vfx.burst(from, { count: 20, color: el.color, color2: 0xffffff, speed: 5, life: 0.3, size: 0.5 });
    if (target) {
      const a = Math.atan2(p.pos.x - target.pos.x, p.pos.z - target.pos.z) + Math.PI * 0.85;
      p.pos.set(target.pos.x + Math.sin(a) * (1.6 + target.radius), target.pos.y + 0.2, target.pos.z + Math.cos(a) * (1.6 + target.radius));
    } else {
      p.pos.x += Math.sin(p.yaw) * 10;
      p.pos.z += Math.cos(p.yaw) * 10;
    }
    ctx.col.resolve(p.pos, p.radius, p.height);
    p.pos.y = Math.max(p.pos.y, ctx.col.groundAt(p.pos.x, p.pos.z, p.pos.y + 2, 3));
    p.vel.set(0, 0, 0);
    p.invuln = 0.5;
    const to = p.center(new THREE.Vector3());
    ctx.vfx.lightning(from, to, el.color, 0.25, 0.15);
    ctx.audio.thunder();
    if (target) {
      p.faceTowards(target.pos.x, target.pos.z, 0, 100);
      p.model.anim.play(p.moves.heavy.clip, 1.4);
      this.at(0.14, () => {
        const c = target.center(new THREE.Vector3());
        ctx.vfx.lightning(c.clone().setY(c.y + 14), c, el.color, 0.3, 0.3);
        ctx.vfx.lightning(c.clone().add(new THREE.Vector3(1, 14, 0)), c, 0xffffff, 0.2, 0.12);
        ctx.vfx.impact(c, el.color, 1.6);
        ctx.vfx.ring(target.pos, el.color, 3.5, 0.4, 0.06, true);
        ctx.vfx.light(c, el.color, 80, 0.35);
        ctx.cam.shake(0.35);
        ctx.audio.explosion(0.8);
        for (const e of this.enemiesIn(ctx, c, 3, 3)) this.hitEnemy(ctx, p, def, rank, e, e === target ? 1 : 0.5, { knock: 6, lift: 7, stun: 0.8, stagger: true, hitstop: 0.12 });
      });
    }
  }

  private heal(ctx: Ctx, p: Player) {
    const el = ELEMENTS.water;
    ctx.audio.element('water', true);
    p.healLeft += p.maxHp * 0.55;
    ctx.vfx.ring(p.pos, 0x7dffb0, 2.2, 0.8, 0.05, true);
    ctx.vfx.pillar(p.pos, el.color2, 1.2, 4, 1.0, false, 3);
    this.watch(3, (dt) => {
      if (Math.random() < dt * 40) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * 3;
        ctx.vfx.burst(tmp.set(p.pos.x + Math.cos(a) * r, p.pos.y + 5, p.pos.z + Math.sin(a) * r), { count: 1, color: el.color2, speed: 0.5, life: 0.6, size: 0.25, gravity: 18 });
      }
      return false;
    });
    ctx.floatText(p.center(tmp).setY(p.pos.y + 2.2), 'Healing Rain', 'heal');
  }

  private guard(ctx: Ctx, p: Player) {
    ctx.audio.element('earth', true);
    p.guard = 0.6;
    p.guardT = 8;
    ctx.vfx.ring(p.pos, 0xd09a4e, 2.2, 0.6, 0.05, true);
    ctx.vfx.spikes(p.pos, 0xb08850, 0.5, 0.6);
    // orbiting stone plates for the duration
    const g = new THREE.Group();
    const mat = toon('#a88a60');
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mat);
      const a = (i / 6) * Math.PI * 2;
      m.position.set(Math.cos(a) * 0.9, 0.4 + (i % 3) * 0.5, Math.sin(a) * 0.9);
      g.add(m);
    }
    ctx.scene.add(g);
    ctx.vfx.custom(g, 8, (k, dt) => {
      g.position.copy(p.pos);
      g.rotation.y += dt * 2.5;
      g.visible = p.guardT > 0 && !p.dead;
      if (k > 0.9) g.scale.setScalar((1 - k) * 10);
    }, () => g.children.forEach((c) => (c as THREE.Mesh).geometry.dispose()));
    ctx.floatText(p.center(tmp).setY(p.pos.y + 2.2), 'Granite Skin', 'info');
  }

  private leap(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS[def.element];
    const { target } = this.aim(ctx, p);
    ctx.audio.element('wind', true);
    p.castControl = true;
    p.castGravity = 1;
    p.grounded = false;
    const to = target ? target.pos.clone() : p.pos.clone().add(new THREE.Vector3(Math.sin(p.yaw) * 10, 0, Math.cos(p.yaw) * 10));
    const T = 1.0;
    const vy = 16;
    p.vel.set((to.x - p.pos.x) / T, vy, (to.z - p.pos.z) / T);
    p.model.anim.play(CLIPS.flip, 0.8);
    ctx.vfx.ring(p.pos, el.color, 2.5, 0.4, 0.05, true);
    ctx.vfx.burst(p.pos, { count: 30, color: el.color, color2: el.color2, speed: 6, up: 6, life: 0.6, size: 0.5 });
    let t = 0;
    this.watch(2.4, (dt) => {
      t += dt;
      if (Math.random() < 0.7) ctx.vfx.burst(p.center(tmp), { count: 1, color: el.color2, speed: 1, life: 0.4, size: 0.4 });
      if (t > 0.45 && p.vel.y < 0) p.vel.y = Math.min(p.vel.y, -22);
      if (t > 0.2 && p.grounded) {
        p.castControl = false;
        p.castT = p.castDur = 0.25;
        p.model.anim.play(CLIPS.stomp, 2);
        const c = p.pos.clone();
        ctx.vfx.ring(c, el.color, 6, 0.5, 0.06, true);
        ctx.vfx.ring(c, 0xffffff, 4, 0.35, 0.1);
        for (let i = 0; i < 8; i++) ctx.vfx.vring(c.clone().setY(c.y + 0.6), (i / 8) * Math.PI * 2, el.color, 1.5, 0.35);
        ctx.vfx.puff(c, { count: 16, color: 0xe6fff4, speed: 7, up: 1, life: 0.7, size: 1.2, sizeEnd: 3, radius: 1 });
        ctx.cam.shake(0.45);
        ctx.audio.explosion(1);
        for (const e of this.enemiesIn(ctx, c.clone().setY(c.y + 1), 6, 3)) this.hitEnemy(ctx, p, def, rank, e, 1, { knock: 7, lift: 10, stagger: true, from: c, hitstop: 0.1 });
        return true;
      }
      return false;
    });
  }

  private stun(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS[def.element];
    const c = p.pos.clone();
    if (def.element === 'lightning') {
      ctx.audio.thunder();
      ctx.vfx.ring(c, el.color, 8, 0.6, 0.08, true);
      ctx.vfx.sigil(c.clone().setY(c.y + 0.1), el.glyph, el.css, 7.5, 1.2);
      for (let i = 0; i < 10; i++) {
        this.at(i * 0.08, () => {
          const a = Math.random() * Math.PI * 2, r = Math.random() * 7;
          const g = tmp.set(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r).clone();
          ctx.vfx.lightning(g.clone().setY(g.y + 12), g, el.color, 0.2, 0.12);
        });
      }
      for (const e of this.enemiesIn(ctx, c.clone().setY(c.y + 1), 8, 3)) {
        this.hitEnemy(ctx, p, def, rank, e, 1, { knock: 1, stun: 3, from: c });
        ctx.vfx.lightning(e.center(tmp).clone().setY(e.pos.y + 12), e.center(new THREE.Vector3()), 0xffffff, 0.3, 0.15);
      }
    } else {
      // quake stomp
      p.model.anim.play(CLIPS.stomp, 1.5);
      ctx.audio.explosion(1.1);
      ctx.cam.shake(0.45);
      ctx.input.rumble(0.8, 180);
      for (let i = 0; i < 3; i++) this.at(i * 0.1, () => ctx.vfx.ring(c, el.color, 3 + i * 2.2, 0.5, 0.06, true));
      ctx.vfx.spikes(c, 0xb08850, 1.0, 0.9);
      ctx.vfx.puff(c, { count: 18, color: 0xc8b090, speed: 6, up: 1, life: 0.8, size: 1.3, sizeEnd: 3, radius: 1 });
      for (const e of this.enemiesIn(ctx, c.clone().setY(c.y + 1), 7, 2.5)) this.hitEnemy(ctx, p, def, rank, e, 1, { knock: 5, lift: -8, stun: 2.2, stagger: true, from: c });
    }
  }

  // ---- ultimates ------------------------------------------------------------------
  private ultimate(ctx: Ctx, p: Player, def: JutsuDef, rank: number): number {
    const el = ELEMENTS[def.element];
    p.model.anim.play(CLIPS.sealLong);
    p.invuln = 1.6;
    ctx.screen.cutIn(p.name, def.name, el.css, el.glyph);
    ctx.audio.ultimate();
    ctx.slowmo(0.25, 0.7);
    ctx.vfx.pillar(p.pos, el.color, 1.6, 8, 1.1, false, 6);
    ctx.vfx.ring(p.pos, el.color, 5, 0.9, 0.06, true);
    ctx.vfx.light(p.center(tmp), el.color, 60, 1);
    ctx.cam.kick(8);
    const go = 0.95;
    switch (def.kind) {
      case 'ult_meteor':
        this.at(go, () => this.ultMeteor(ctx, p, def, rank));
        break;
      case 'ult_dragon':
        this.at(go, () => this.ultDragon(ctx, p, def, rank));
        break;
      case 'ult_storm':
        this.at(go, () => this.ultStorm(ctx, p, def, rank));
        break;
      case 'ult_tornado':
        this.at(go, () => this.ultTornado(ctx, p, def, rank));
        break;
      case 'ult_fist':
        this.at(go, () => this.ultFist(ctx, p, def, rank));
        break;
    }
    this.at(go - 0.1, () => p.model.anim.play(CLIPS.castBoth, 0.8));
    return 1.3;
  }

  private ultTargets(ctx: Ctx, p: Player, r: number) {
    return ctx.enemies.filter((e) => e.alive && e.hittable && e.team !== 'player' && e.pos.distanceTo(p.pos) < r);
  }

  private ultMeteor(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS.fire;
    ctx.screen.flash('#ff7a2a', 0.25);
    const center = p.pos.clone();
    const n = 16;
    for (let i = 0; i < n; i++) {
      this.at(i * 0.2, () => {
        const ts = this.ultTargets(ctx, p, 22);
        let pos: THREE.Vector3;
        if (ts.length && Math.random() < 0.7) pos = ts[Math.floor(Math.random() * ts.length)].pos.clone();
        else {
          const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 15;
          pos = new THREE.Vector3(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r);
        }
        pos.y = ctx.col.groundAt(pos.x, pos.z, center.y + 8, 16);
        const from = pos.clone().add(new THREE.Vector3(-8, 30, 6));
        ctx.vfx.ring(pos, el.color, 3, 0.6, 0.06);
        ctx.projectiles.spawn({
          team: 'player', owner: p, kind: 'fireball', pos: from, vel: pos.clone().sub(from).multiplyScalar(1 / 0.55), dmg: 0, radius: 0.5, life: 0.56,
          color: el.color, color2: el.color2, size: 2.4, explode: 0.01, trail: true,
          onExplode: () => {
            ctx.vfx.impact(pos, el.color, 2.6);
            ctx.vfx.pillar(pos, el.color, 2, 6, 0.6, true, 4);
            ctx.vfx.burst(pos, { count: 30, color: el.color, color2: el.color2, speed: 9, up: 4, life: 0.8, size: 0.9 });
            ctx.vfx.light(pos, el.color, 60, 0.3);
            ctx.cam.shake(0.3);
            ctx.audio.explosion(1.1);
            for (const e of this.enemiesIn(ctx, pos.clone().setY(pos.y + 1), 4, 4)) this.hitEnemy(ctx, p, def, rank, e, 1, { knock: 6, lift: 9, burn: 3, stagger: true, from: pos, hitstop: 0.06 });
          },
        });
      });
    }
  }

  private ultDragon(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS.water;
    const center = p.pos.clone();
    const N = 22;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: el.color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const core = new THREE.MeshBasicMaterial({ color: el.color2, transparent: true, opacity: 0.9 });
    const segs: THREE.Mesh[] = [];
    const sg = new THREE.SphereGeometry(1, 12, 8);
    for (let i = 0; i < N; i++) {
      const m = new THREE.Mesh(sg, i === 0 ? core : mat);
      const s = i === 0 ? 1.8 : 1.5 - (i / N) * 1.1;
      m.scale.setScalar(s);
      g.add(m);
      segs.push(m);
    }
    const horns = new THREE.Mesh(new THREE.ConeGeometry(0.4, 2.4, 6), core);
    segs[0].add(horns);
    horns.position.set(0, 0.9, -0.5);
    horns.rotation.x = -0.8;
    ctx.scene.add(g);
    ctx.audio.element('water', true);
    const dur = 2.8;
    const hist: THREE.Vector3[] = [];
    let tick = 0;
    ctx.vfx.custom(g, dur, (k, dt) => {
      const ang = k * Math.PI * 5;
      const r = 4 + Math.sin(k * Math.PI) * 9;
      const h = 1.5 + Math.sin(k * Math.PI * 2) * 4 + k * 3;
      const head = new THREE.Vector3(center.x + Math.cos(ang) * r, center.y + h, center.z + Math.sin(ang) * r);
      hist.unshift(head);
      if (hist.length > N * 3) hist.pop();
      for (let i = 0; i < N; i++) segs[i].position.copy(hist[Math.min(hist.length - 1, i * 2)]);
      ctx.vfx.burst(head, { count: 3, color: el.color, color2: el.color2, speed: 2, life: 0.6, size: 0.8, gravity: 4 });
      tick -= dt;
      if (tick <= 0) {
        tick = 0.35;
        for (const e of this.enemiesIn(ctx, center.clone().setY(center.y + 2), 14, 8)) this.hitEnemy(ctx, p, def, rank, e, 0.35, { knock: 3, lift: 5, from: center, hitstop: 0.03 });
      }
    }, () => {
      sg.dispose();
      mat.dispose();
      core.dispose();
      (horns.geometry as THREE.BufferGeometry).dispose();
      // final crash
      ctx.vfx.burst(center, { count: 80, color: el.color, color2: el.color2, speed: 14, up: 10, life: 1.3, size: 1, gravity: 12 });
      ctx.vfx.ring(center, el.color, 14, 0.7, 0.1, true);
      ctx.screen.flash('#bff4ff', 0.2);
      ctx.cam.shake(0.6);
      ctx.audio.explosion(1.6);
      for (const e of this.enemiesIn(ctx, center.clone().setY(center.y + 2), 15, 8)) this.hitEnemy(ctx, p, def, rank, e, 1.4, { knock: 10, lift: 12, stagger: true, from: center, hitstop: 0.1 });
    });
  }

  private ultStorm(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS.lightning;
    ctx.screen.darken(2.6);
    for (let w = 0; w < 7; w++) {
      this.at(w * 0.33, () => {
        ctx.screen.flash('#d8ccff', 0.12);
        ctx.audio.thunder();
        const ts = this.ultTargets(ctx, p, 28);
        if (!ts.length) {
          const a = Math.random() * Math.PI * 2;
          const g = p.pos.clone().add(new THREE.Vector3(Math.cos(a) * 8, 0, Math.sin(a) * 8));
          ctx.vfx.lightning(g.clone().setY(g.y + 25), g, el.color, 0.3, 0.3);
        }
        for (const e of ts) {
          const c = e.center(new THREE.Vector3());
          ctx.vfx.lightning(c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, 26, (Math.random() - 0.5) * 4)), c, el.color, 0.28, 0.35);
          ctx.vfx.lightning(c.clone().setY(c.y + 20), c, 0xffffff, 0.2, 0.12);
          ctx.vfx.impact(c, el.color, 1.2);
          this.hitEnemy(ctx, p, def, rank, e, 0.45, { knock: 1, lift: w === 6 ? 10 : 2, stun: 1.5, from: c, hitstop: 0.04 });
        }
        ctx.cam.shake(0.25);
      });
    }
  }

  private ultTornado(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS.wind;
    const { target, dir } = this.aim(ctx, p);
    const flat = dir.clone().setY(0).normalize();
    const pos = p.pos.clone().addScaledVector(flat, 5);
    const g = new THREE.Group();
    const mats: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.MeshBasicMaterial({ color: i % 2 ? el.color : el.color2, map: tex.swirl(), transparent: true, opacity: 0.55 - i * 0.08, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      mats.push(m);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(6 + i * 1.2, 1.2 + i * 0.4, 18, 32, 1, true), m);
      c.position.y = 9;
      g.add(c);
    }
    g.position.copy(pos);
    ctx.scene.add(g);
    ctx.audio.element('wind', true);
    let tick = 0;
    ctx.vfx.custom(g, 4, (k, dt) => {
      g.children.forEach((c, i) => (c.rotation.y += dt * (8 + i * 2) * (i % 2 ? -1 : 1)));
      const s = k < 0.1 ? k / 0.1 : k > 0.9 ? (1 - k) / 0.1 : 1;
      g.scale.set(s, s, s);
      // drift towards the target
      if (target && target.alive) {
        tmp.set(target.pos.x - g.position.x, 0, target.pos.z - g.position.z);
        if (tmp.length() > 1) g.position.addScaledVector(tmp.normalize(), dt * 5);
      } else g.position.addScaledVector(flat, dt * 4);
      g.position.y = ctx.col.groundAt(g.position.x, g.position.z, g.position.y + 3, 6);
      ctx.vfx.puff(g.position, { count: 1, color: 0xd8f0e0, speed: 4, up: 3, life: 0.8, size: 2, sizeEnd: 4, radius: 3, alpha: 0.5 });
      tick -= dt;
      if (tick <= 0) {
        tick = 0.3;
        for (const e of this.enemiesIn(ctx, g.position.clone().setY(g.position.y + 3), 9, 8)) {
          const pull = new THREE.Vector3(g.position.x - e.pos.x, 0, g.position.z - e.pos.z).multiplyScalar(1.8);
          this.hitEnemy(ctx, p, def, rank, e, 0.28, { knock: 0, lift: 6, pull, from: g.position, hitstop: 0.02 });
        }
      }
    }, () => {
      g.children.forEach((c) => (c as THREE.Mesh).geometry.dispose());
      mats.forEach((m) => m.dispose());
      const c = g.position.clone();
      ctx.vfx.ring(c, el.color, 10, 0.6, 0.1, true);
      for (const e of this.enemiesIn(ctx, c.clone().setY(c.y + 3), 10, 10)) this.hitEnemy(ctx, p, def, rank, e, 1.2, { knock: 14, lift: 6, stagger: true, from: c });
    });
  }

  private ultFist(ctx: Ctx, p: Player, def: JutsuDef, rank: number) {
    const el = ELEMENTS.earth;
    const { target, dir } = this.aim(ctx, p);
    const pos = target ? target.pos.clone() : p.pos.clone().addScaledVector(dir.clone().setY(0).normalize(), 8);
    pos.y = ctx.col.groundAt(pos.x, pos.z, p.pos.y + 3, 8);
    ctx.vfx.sigil(pos.clone().setY(pos.y + 0.05), el.glyph, el.css, 6, 1.4);
    // build the fist
    const fist = new THREE.Group();
    const stone = new THREE.MeshToonMaterial({ color: '#a88a60', gradientMap: toon('#a88a60').gradientMap });
    const dark = new THREE.MeshToonMaterial({ color: '#7a6040', gradientMap: toon('#a88a60').gradientMap });
    const palm = new THREE.Mesh(new THREE.BoxGeometry(4, 4.4, 3.4), stone);
    fist.add(palm);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.6, 1.3), dark);
      f.position.set(-1.45 + i * 0.97, 2.3, 1.2);
      f.rotation.x = 0.5;
      fist.add(f);
    }
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(1, 2.4, 1.2), dark);
    thumb.position.set(2.3, 0.4, 1.1);
    thumb.rotation.z = 0.4;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 8, 8), stone);
    arm.position.y = -6;
    fist.add(thumb, arm);
    fist.position.copy(pos).setY(pos.y - 12);
    ctx.scene.add(fist);
    ctx.audio.explosion(0.8);
    ctx.cam.shake(0.4);
    const rise = 0.6, hold = 0.5, slam = 0.25;
    const total = rise + hold + slam + 0.8;
    let slammed = false;
    ctx.vfx.custom(fist, total, (k) => {
      const t = k * total;
      if (t < rise) {
        // erupt upwards, smashing anything above
        fist.position.y = pos.y - 12 + (t / rise) * 24;
        fist.rotation.x = 0;
        if (Math.random() < 0.5) ctx.vfx.puff(pos, { count: 2, color: 0xc8b090, speed: 5, up: 3, life: 0.8, size: 1.5, sizeEnd: 3, radius: 2 });
      } else if (t < rise + hold) {
        fist.position.y = pos.y + 12 + Math.sin((t - rise) * 20) * 0.2;
        fist.rotation.x = -((t - rise) / hold) * 0.6;
      } else if (t < rise + hold + slam) {
        const s = (t - rise - hold) / slam;
        fist.position.y = pos.y + 12 - s * 10;
        fist.rotation.x = -0.6 + s * 2.2;
      } else {
        if (!slammed) {
          slammed = true;
          ctx.vfx.ring(pos, el.color, 9, 0.7, 0.1, true);
          ctx.vfx.spikes(pos, 0xa88a60, 1.8, 1.4);
          ctx.vfx.puff(pos, { count: 30, color: 0xc8b090, speed: 9, up: 2, life: 1.2, size: 2, sizeEnd: 4.5, radius: 2 });
          ctx.screen.flash('#ffe8b0', 0.2);
          ctx.cam.shake(0.8);
          ctx.input.rumble(1, 300);
          ctx.audio.explosion(2);
          for (const e of this.enemiesIn(ctx, pos.clone().setY(pos.y + 2), 9, 8)) this.hitEnemy(ctx, p, def, rank, e, 2.2, { knock: 12, lift: -10, stun: 2, stagger: true, from: pos, hitstop: 0.14 });
        }
        fist.position.y -= 0.15;
        fist.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshToonMaterial | undefined;
          if (m) {
            m.transparent = true;
            m.opacity = Math.max(0, 1 - (t - rise - hold - slam) / 0.8);
          }
        });
      }
    }, () => {
      fist.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      stone.dispose();
      dark.dispose();
    });
    this.at(rise * 0.6, () => {
      for (const e of this.enemiesIn(ctx, pos.clone().setY(pos.y + 1), 4, 4)) this.hitEnemy(ctx, p, def, rank, e, 0.6, { knock: 1, lift: 14, from: pos });
    });
  }
}
