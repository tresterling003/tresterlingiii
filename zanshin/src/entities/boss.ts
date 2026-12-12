import * as THREE from 'three';
import { Enemy } from './enemy';
import type { Actor } from './actor';
import type { Ctx, HitInfo } from '../game/ctx';
import { BOSSES } from '../data/enemies';
import { CLIPS } from '../three/anim';
import { ELEMENTS } from '../data/jutsu';
import { damp, dampAngle, clamp } from '../core/math';
import { toon, tex } from '../three/toon';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Red ground decal that fills up before an attack lands. */
export function warnCircle(ctx: Ctx, p: THREE.Vector3, r: number, dur: number, color = 0xff2a2a) {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const fillMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), ringMat);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), fillMat);
  ring.scale.setScalar(r);
  g.add(ring, fill);
  g.position.copy(p);
  g.position.y += 0.08;
  g.renderOrder = 3;
  ctx.scene.add(g);
  ctx.vfx.custom(g, dur, (k) => {
    fill.scale.setScalar(Math.max(0.01, r * k));
    ringMat.opacity = 0.5 + 0.4 * Math.sin(k * 30);
  }, () => {
    ring.geometry.dispose();
    fill.geometry.dispose();
    ringMat.dispose();
    fillMat.dispose();
  });
}

interface Timed {
  t: number;
  fn: () => void;
}

type Pattern = 'combo' | 'slam' | 'charge' | 'summon' | 'quake' | 'spikes' | 'tornado' | 'burrow' | 'boulders' | 'bolts' | 'wave' | 'dive' | 'headslam' | 'blink' | 'clones' | 'meteors' | 'fireball' | 'dragon';

const PATTERNS: Record<string, Pattern[]> = {
  gorrum: ['combo', 'slam', 'charge', 'quake', 'combo'],
  zaruk: ['combo', 'spikes', 'tornado', 'burrow', 'boulders', 'combo'],
  mizuchi: ['bolts', 'headslam', 'wave', 'dive', 'bolts', 'headslam'],
  hollow: ['combo', 'blink', 'fireball', 'meteors', 'combo', 'blink'],
  hollow_final: ['combo', 'blink', 'meteors', 'dragon', 'fireball', 'blink', 'combo'],
};

export class Boss extends Enemy {
  pat: Pattern | null = null;
  patT = 0;
  patStep = 0;
  restT = 1.2;
  intro = 1.8;
  enraged = false;
  summons = 0;
  private queue: Timed[] = [];
  private lastPats: Pattern[] = [];
  // serpent
  serpent: THREE.Group | null = null;
  private segs: THREE.Mesh[] = [];
  private head: THREE.Group | null = null;
  readonly anchor = new THREE.Vector3();
  private headTarget = new THREE.Vector3();
  private submerged = false;
  private aura: THREE.Sprite | null = null;

  constructor(id: string, quality: 'low' | 'medium' | 'high') {
    const def = BOSSES[id];
    super(id === 'mizuchi' ? 'wraith' : def.weapon === 'club' ? 'brute' : def.weapon === 'staff' ? 'raider' : 'agent', def.level, { quality, boss: def });
    this.leash = 70;
    this.poiseMax = this.poise = 12;
    if (id === 'mizuchi') this.buildSerpent();
    this.telegraphDur = 0.4;
  }

  get bossId() {
    return this.boss!.id;
  }

  // -----------------------------------------------------------------------------
  private buildSerpent() {
    this.model.root.visible = false;
    const g = new THREE.Group();
    const bodyMat = toon('#2f7fb8');
    const bellyMat = toon('#bfe8f5');
    const finMat = new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
    const segGeo = new THREE.SphereGeometry(1, 14, 10);
    const N = 16;
    for (let i = 0; i < N; i++) {
      const m = new THREE.Mesh(segGeo, i % 2 ? bodyMat : bellyMat);
      const s = 1.5 - (i / N) * 0.75;
      m.scale.set(s, s, s * 1.2);
      m.castShadow = true;
      if (i % 3 === 1) {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.4, 3), finMat);
        fin.position.y = 0.95;
        fin.scale.set(1, 1, 0.3);
        m.add(fin);
      }
      g.add(m);
      this.segs.push(m);
    }
    const head = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), bodyMat);
    skull.scale.set(1, 0.85, 1.25);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.4, 10), bodyMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.2, 1.9);
    snout.scale.set(1, 1, 0.65);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.0, 10), bellyMat);
    jaw.rotation.x = Math.PI / 2;
    jaw.position.set(0, -0.75, 1.6);
    jaw.scale.set(1, 1, 0.4);
    head.add(skull, snout, jaw);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.2, 6), toon('#f2e8c8'));
      horn.position.set(s * 0.7, 1.2, -0.6);
      horn.rotation.set(-0.9, 0, s * -0.3);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xbff4ff }));
      eye.position.set(s * 0.75, 0.35, 1.05);
      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.01, 3, 4), finMat);
      whisker.position.set(s * 0.8, -0.4, 2.4);
      whisker.rotation.set(0.6, 0, s * 1.2);
      head.add(horn, eye, whisker);
    }
    const glow = new THREE.PointLight(0x5fd8ff, 30, 18, 2);
    glow.position.set(0, 0, 2);
    head.add(glow);
    g.add(head);
    this.head = head;
    this.serpent = g;
    this.height = 2.6;
    this.radius = 1.7;
    this.heavy = true;
  }

  attachTo(scene: THREE.Scene) {
    scene.add(this.model.root);
    if (this.serpent) scene.add(this.serpent);
  }

  // -----------------------------------------------------------------------------
  override update(dt: number, ctx: Ctx) {
    if (this.serpent) {
      this.updateSerpent(dt, ctx);
      return;
    }
    if (this.aura) this.aura.position.set(this.pos.x, this.pos.y + this.height * 0.5, this.pos.z);
    super.update(dt, ctx);
  }

  private schedule(t: number, fn: () => void) {
    this.queue.push({ t, fn });
  }
  private runQueue(dt: number) {
    for (const q of this.queue) q.t -= dt;
    const due = this.queue.filter((q) => q.t <= 0);
    this.queue = this.queue.filter((q) => q.t > 0);
    for (const q of due) q.fn();
  }

  protected override think(dt: number, ctx: Ctx): number {
    this.runQueue(dt);
    this.target = ctx.player.alive ? ctx.player : null;
    const t = this.target;
    if (!this.aggro) {
      this.stop(dt);
      if (t && t.pos.distanceTo(this.pos) < 30) {
        this.setAggro(ctx, true);
        this.model.anim.play(CLIPS.bossRoar);
        ctx.audio.bossRoar();
        ctx.cam.shake(0.4);
        this.intro = 1.4;
      }
      return 1;
    }
    if (!t) {
      this.stop(dt);
      return 1;
    }
    if (this.intro > 0) {
      this.intro -= dt;
      this.stop(dt);
      this.faceTowards(t.pos.x, t.pos.z, dt, 4);
      return 1;
    }
    // enrage
    if (!this.enraged && this.hp < this.maxHp * 0.45) {
      this.enraged = true;
      this.model.anim.play(CLIPS.bossRoar);
      ctx.audio.bossRoar();
      ctx.cam.shake(0.5);
      ctx.toast(`${this.name} is enraged!`, 'warn');
      this.pat = null;
      this.restT = 1.3;
      this.makeAura(ctx);
      this.vfxBurst(ctx, 2);
      return 1;
    }
    // summons
    const sumAt = [0.7, 0.35];
    if (this.summons < sumAt.length && this.hp < this.maxHp * sumAt[this.summons] && this.pat === null && this.bossId !== 'zaruk') {
      this.summons++;
      this.startPattern(ctx, this.bossId.startsWith('hollow') ? 'clones' : 'summon');
    }
    if (this.pat) return this.runPattern(dt, ctx, t);
    // between patterns: approach / strafe
    const dist = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.restT -= dt * (this.enraged ? 1.5 : 1);
    if (dist > 5) this.moveTowards(t.pos.x, t.pos.z, this.def.speed * (this.enraged ? 1.3 : 1.05), dt);
    else {
      this.stop(dt);
      this.faceTowards(t.pos.x, t.pos.z, dt, 6);
    }
    if (this.restT <= 0) this.startPattern(ctx, this.choose(dist));
    return 1;
  }

  private choose(dist: number): Pattern {
    const list = PATTERNS[this.bossId] ?? ['combo'];
    const opts = list.filter((p) => {
      if (this.lastPats.slice(-1)[0] === p && p !== 'combo') return false;
      if (p === 'combo' && dist > 12) return false;
      if (p === 'charge' && dist < 7) return false;
      return true;
    });
    const p = opts[Math.floor(Math.random() * opts.length)] ?? 'combo';
    this.lastPats.push(p);
    if (this.lastPats.length > 4) this.lastPats.shift();
    return p;
  }

  private startPattern(ctx: Ctx, p: Pattern) {
    this.pat = p;
    this.patT = 0;
    this.patStep = 0;
    this.unblockable = false;
    void ctx;
  }

  private endPattern(rest = 1.1) {
    this.pat = null;
    this.atk = null;
    this.unblockable = false;
    this.restT = rest * (this.enraged ? 0.65 : 1);
    this.mode = 'chase';
    this.hittable = true;
    this.targetable = true;
    this.model.root.visible = !this.serpent;
  }

  private runPattern(dt: number, ctx: Ctx, t: Actor): number {
    this.patT += dt;
    const p = this.pat!;
    const el = ELEMENTS[this.boss!.element];
    switch (p) {
      case 'combo': {
        if (this.patStep === 0) {
          this.patStep = 1;
          this.beginAttack(ctx, this.enraged ? 4 : 3);
        }
        const dist = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
        if (this.mode === 'telegraph' && dist > 3.5 && this.patT < 1.5) {
          this.moveTowards(t.pos.x, t.pos.z, this.def.speed * 1.8, dt);
          this.modeT = Math.min(this.modeT, 0.1);
          return 1;
        }
        this.runAttack(dt, ctx, t);
        if (this.mode !== 'telegraph' && this.mode !== 'attack') this.endPattern(0.9);
        if (this.patT > 6) this.endPattern();
        return 1;
      }
      case 'charge':
        if (this.patStep === 0) {
          this.patStep = 1;
          this.mode = 'charge';
          this.modeT = 0;
          this.unblockable = true;
          this.model.anim.play(CLIPS.bossRoar, 1.6);
          this.glint(ctx, true);
        }
        this.runCharge(dt, ctx, t);
        if (this.mode !== 'charge') this.endPattern(1.4);
        return 1;
      case 'slam': {
        // giant overhead smash with a shockwave
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.overhead, 0.8);
          this.unblockable = true;
          this.glint(ctx, true);
          tmp.set(this.pos.x + Math.sin(this.yaw) * 3.5, 0, this.pos.z + Math.cos(this.yaw) * 3.5);
          tmp.y = ctx.col.groundAt(tmp.x, tmp.z, this.pos.y + 2);
          warnCircle(ctx, tmp, 5.5, 1.0);
          this.headTarget.copy(tmp);
        }
        this.stop(dt);
        if (this.patT < 0.5) this.faceTowards(t.pos.x, t.pos.z, dt, 3);
        if (this.patStep === 1 && this.patT > 1.0) {
          this.patStep = 2;
          this.model.anim.play(this.moves.slam.clip, 2.2);
          this.shockwave(ctx, this.headTarget, 5.5, 2.0, el.color, true);
        }
        if (this.patT > 1.9) this.endPattern(1.2);
        return 1;
      }
      case 'quake': {
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.stomp, 0.7);
          this.glint(ctx, true);
          ctx.toast('Jump over the shockwaves!', 'warn');
        }
        this.stop(dt);
        const n = this.enraged ? 4 : 3;
        for (let i = 0; i < n; i++) {
          const at = 0.75 + i * 0.75;
          if (this.patStep === i + 1 && this.patT > at) {
            this.patStep++;
            this.model.anim.play(CLIPS.stomp, 2);
            this.expandingRing(ctx, this.pos.clone(), 22, 9, 1.1, el.color);
          }
        }
        if (this.patT > 0.75 + n * 0.75 + 0.6) this.endPattern(1.3);
        return 1;
      }
      case 'summon':
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.bossRoar);
          ctx.audio.bossRoar();
          const types = this.bossId === 'mizuchi' ? ['wraith', 'wraith'] : this.bossId === 'zaruk' ? ['raider', 'sand_slinger'] : ['bandit', 'thrower', 'bandit'];
          types.forEach((ty, i) => {
            const a = (i / types.length) * Math.PI * 2 + Math.random();
            tmp.set(this.pos.x + Math.cos(a) * 6, this.pos.y + 0.5, this.pos.z + Math.sin(a) * 6);
            ctx.vfx.smokePuff(tmp.clone().setY(tmp.y + 0.8), 1.1);
            ctx.spawnEnemy(ty, tmp.clone(), Math.max(1, this.level - 1), { aggro: true });
          });
          ctx.toast('Reinforcements!', 'warn');
        }
        this.stop(dt);
        if (this.patT > 1.4) this.endPattern(0.8);
        return 1;
      case 'clones':
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.sealLong);
          ctx.audio.seal();
          this.schedule(0.8, () => {
            const n = this.enraged ? 4 : 3;
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2;
              tmp.set(this.pos.x + Math.cos(a) * 3.5, this.pos.y + 0.5, this.pos.z + Math.sin(a) * 3.5);
              ctx.vfx.smokePuff(tmp.clone().setY(tmp.y + 0.8), 1);
              ctx.spawnEnemy('clone', tmp.clone(), this.level, { aggro: true });
            }
            ctx.audio.smoke();
          });
        }
        this.stop(dt);
        if (this.patT > 1.5) this.endPattern(0.8);
        return 1;
      case 'spikes': {
        // a line of earth spikes erupting towards the player, one after another
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.stomp, 0.8);
          this.glint(ctx, true);
          const lines = this.enraged ? 3 : 1;
          for (let l = 0; l < lines; l++) {
            const yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) + (l - (lines - 1) / 2) * 0.5;
            for (let i = 1; i <= 9; i++) {
              const p = new THREE.Vector3(this.pos.x + Math.sin(yaw) * i * 2.4, 0, this.pos.z + Math.cos(yaw) * i * 2.4);
              p.y = ctx.col.groundAt(p.x, p.z, this.pos.y + 4, 6);
              this.schedule(0.15 + i * 0.07, () => warnCircle(ctx, p, 1.5, 0.45));
              this.schedule(0.6 + i * 0.07, () => {
                ctx.vfx.spikes(p, 0xc09a5e, 0.9, 1.0);
                ctx.vfx.puff(p, { count: 4, color: 0xc8b090, speed: 2, up: 2, life: 0.6, size: 1, sizeEnd: 2, radius: 0.5 });
                this.aoe(ctx, p, 1.8, 1.1, { lift: 9, knock: 2, unblockable: true });
                if (i % 3 === 0) ctx.audio.explosion(0.4);
              });
            }
          }
        }
        this.stop(dt);
        this.faceTowards(t.pos.x, t.pos.z, dt, 4);
        if (this.patT > 1.8) this.endPattern(1.2);
        return 1;
      }
      case 'tornado':
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.castBoth, 0.7);
          ctx.audio.element('wind', true);
          this.schedule(0.45, () => {
            const n = this.enraged ? 4 : 3;
            for (let i = 0; i < n; i++) {
              const yaw = this.yaw + (i - (n - 1) / 2) * 0.55;
              ctx.projectiles.spawn({
                team: 'enemy', owner: this, kind: 'tornado', pos: new THREE.Vector3(this.pos.x + Math.sin(yaw) * 2, this.pos.y, this.pos.z + Math.cos(yaw) * 2),
                vel: new THREE.Vector3(Math.sin(yaw) * 6, 0, Math.cos(yaw) * 6), dmg: Math.round(this.dmg * 0.9), radius: 1.6, life: 5, color: 0xe0c890, size: 1.5,
                homing: t, homingRate: 0.6, pierce: true, knock: 3, lift: 10, unblockable: true, hitKind: 'boss',
              });
            }
          });
        }
        this.stop(dt);
        this.faceTowards(t.pos.x, t.pos.z, dt, 5);
        if (this.patT > 1.3) this.endPattern(1.3);
        return 1;
      case 'burrow': {
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.stomp);
          ctx.vfx.puff(this.pos, { count: 18, color: 0xd8b878, speed: 4, up: 2, life: 1, size: 1.5, sizeEnd: 3, radius: 1 });
          ctx.audio.explosion(0.6);
        }
        if (this.patStep === 1 && this.patT > 0.4) {
          this.patStep = 2;
          this.hittable = false;
          this.targetable = false;
          this.model.root.visible = false;
        }
        if (this.patStep === 2) {
          // travel under the sand towards the player
          this.moveTowards(t.pos.x, t.pos.z, 14, dt, true);
          if (Math.random() < 0.6) ctx.vfx.puff(this.pos, { count: 1, color: 0xd8b878, speed: 1.5, up: 1.5, life: 0.7, size: 1.2, sizeEnd: 2.2, radius: 0.6 });
          if (this.patT > 2.0 || Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < 1) {
            this.patStep = 3;
            this.headTarget.copy(this.pos);
            warnCircle(ctx, this.headTarget, 3.6, 0.9);
            this.stop(dt);
          }
        }
        if (this.patStep === 3) {
          this.stop(dt);
          this.patStep = 35; // waiting for the eruption
          this.schedule(0.9, () => {
              this.model.root.visible = true;
              this.hittable = true;
              this.targetable = true;
              this.vel.y = 9;
              this.grounded = false;
              this.model.anim.play(this.moves.launcher.clip);
              ctx.vfx.spikes(this.headTarget, 0xc09a5e, 1.4, 1.1);
              ctx.vfx.puff(this.headTarget, { count: 16, color: 0xd8b878, speed: 5, up: 3, life: 1, size: 1.5, sizeEnd: 3, radius: 1 });
              ctx.cam.shake(0.4);
              ctx.audio.explosion(1);
              this.aoe(ctx, this.headTarget, 3.6, 1.8, { lift: 12, knock: 4, unblockable: true });
              this.patStep = 4;
              this.patT = 0;
            });
          }
        if (this.patStep === 35) this.stop(dt);
        if (this.patStep === 4 && this.patT > 1.0) this.endPattern(1.2);
        if (this.patT > 6) this.endPattern(1);
        return 1;
      }
      case 'boulders':
      case 'meteors': {
        const fire = p === 'meteors';
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.sealLong, 0.9);
          ctx.audio.seal();
          const n = this.enraged ? 9 : 6;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, r = i === 0 ? 0 : 2 + Math.random() * 9;
            const pp = new THREE.Vector3(t.pos.x + Math.cos(a) * r, 0, t.pos.z + Math.sin(a) * r);
            pp.y = ctx.col.groundAt(pp.x, pp.z, t.pos.y + 5, 10);
            const delay = 0.5 + i * 0.22;
            this.schedule(delay, () => warnCircle(ctx, pp, 2.8, 1.0, fire ? 0xff4a1a : 0xd09a4e));
            this.schedule(delay + 0.35, () => {
              const from = pp.clone().add(new THREE.Vector3(6, 22, -4));
              const vel = pp.clone().sub(from).multiplyScalar(1 / 0.65);
              ctx.projectiles.spawn({
                team: 'enemy', owner: this, kind: fire ? 'fireball' : 'boulder', pos: from, vel, dmg: Math.round(this.dmg * 1.1), radius: 0.8, life: 0.66,
                color: fire ? 0xff5a1f : 0xc09a5e, color2: fire ? 0xffd23f : 0xfff0c8, size: 1.6, explode: 2.8, knock: 5, lift: 7, unblockable: true, hitKind: 'boss',
                burn: fire ? 3 : 0,
              });
            });
          }
        }
        this.stop(dt);
        if (this.patT > 2.8) this.endPattern(1.2);
        return 1;
      }
      case 'fireball':
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.castBoth, 0.6);
          ctx.audio.element('fire', true);
          this.glint(ctx, false);
          this.schedule(0.7, () => {
            const from = this.center(new THREE.Vector3()).addScaledVector(tmp.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 1.5);
            const v = t.center(tmp2).sub(from).normalize().multiplyScalar(16);
            ctx.projectiles.spawn({ team: 'enemy', owner: this, kind: 'fireball', pos: from, vel: v, dmg: Math.round(this.dmg * 1.5), radius: 1, life: 3, color: 0xff3b1f, color2: 0xffd23f, size: 2.6, explode: 4, homing: t, homingRate: 0.9, knock: 8, lift: 8, burn: 4, hitKind: 'boss' });
          });
        }
        this.stop(dt);
        this.faceTowards(t.pos.x, t.pos.z, dt, 5);
        if (this.patT > 1.4) this.endPattern(1);
        return 1;
      case 'blink': {
        if (this.patStep === 0) {
          this.patStep = 1;
          ctx.vfx.smokePuff(this.center(tmp).clone(), 1);
          ctx.audio.smoke();
          this.model.root.visible = false;
          this.hittable = false;
        }
        if (this.patStep === 1 && this.patT > 0.35) {
          this.patStep = 2;
          const behind = t.yaw + Math.PI;
          this.pos.set(t.pos.x + Math.sin(behind) * 2.6, t.pos.y + 0.3, t.pos.z + Math.cos(behind) * 2.6);
          ctx.col.resolve(this.pos, this.radius, this.height);
          this.pos.y = ctx.col.groundAt(this.pos.x, this.pos.z, this.pos.y + 2, 3);
          this.faceTowards(t.pos.x, t.pos.z, 0, 100);
          this.model.root.visible = true;
          this.hittable = true;
          ctx.vfx.smokePuff(this.center(tmp).clone(), 1);
          this.beginAttack(ctx, 2);
          this.telegraphDur = 0.35;
        }
        if (this.patStep === 2) {
          this.runAttack(dt, ctx, t);
          if (this.mode !== 'telegraph' && this.mode !== 'attack') {
            this.telegraphDur = 0.4;
            this.endPattern(0.8);
          }
        }
        if (this.patT > 4) this.endPattern();
        return 1;
      }
      case 'dragon': {
        // a sweeping line of fire pillars
        if (this.patStep === 0) {
          this.patStep = 1;
          this.model.anim.play(CLIPS.sealLong, 0.8);
          ctx.audio.seal();
          ctx.toast('The Hollow Mask summons a fire dragon!', 'warn');
          const yaw0 = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
          for (let i = 0; i < 14; i++) {
            const yaw = yaw0 + Math.sin(i * 0.5) * 0.4;
            const pp = new THREE.Vector3(this.pos.x + Math.sin(yaw) * (3 + i * 2.2), 0, this.pos.z + Math.cos(yaw) * (3 + i * 2.2));
            pp.y = ctx.col.groundAt(pp.x, pp.z, this.pos.y + 6, 10);
            this.schedule(0.5 + i * 0.05, () => warnCircle(ctx, pp, 2.4, 0.6, 0xff4a1a));
            this.schedule(1.1 + i * 0.07, () => {
              ctx.vfx.pillar(pp, 0xff5a1f, 1.6, 9, 0.8, false, 8);
              ctx.vfx.burst(pp, { count: 10, color: 0xff7a2a, color2: 0xffd23f, speed: 4, up: 6, life: 0.7, size: 0.8 });
              this.aoe(ctx, pp, 2.4, 1.3, { lift: 10, knock: 3, unblockable: true, burn: 3 });
              if (i % 4 === 0) ctx.audio.explosion(0.6);
            });
          }
        }
        this.stop(dt);
        if (this.patT > 2.6) this.endPattern(1.4);
        return 1;
      }
      default:
        this.endPattern();
        return 1;
    }
  }

  /** Damages every player-side actor within r of p. */
  aoe(ctx: Ctx, p: THREE.Vector3, r: number, mul: number, o: { lift?: number; knock?: number; unblockable?: boolean; burn?: number; ring?: [number, number] } = {}) {
    const targets: Actor[] = [ctx.player, ...ctx.enemies.filter((e) => e.team === 'player')];
    for (const a of targets) {
      if (!a.alive) continue;
      const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z);
      if (o.ring) {
        if (d < o.ring[0] || d > o.ring[1] || a.pos.y - p.y > 1.1) continue;
      } else if (d > r + a.radius || Math.abs(a.pos.y - p.y) > 3) continue;
      tmp.set(a.pos.x - p.x, 0, a.pos.z - p.z);
      if (tmp.lengthSq() < 0.001) tmp.set(0, 0, 1);
      tmp.normalize();
      ctx.hit(a, {
        attacker: this, dmg: Math.round(this.dmg * mul * (0.9 + Math.random() * 0.2)), knock: o.knock ?? 6, lift: o.lift ?? 5, dir: tmp.clone(), stagger: true,
        element: this.boss!.element, kind: 'boss', unblockable: o.unblockable, burn: o.burn, hitstop: 0.08,
      });
    }
  }

  private shockwave(ctx: Ctx, p: THREE.Vector3, r: number, mul: number, color: number, unblockable: boolean) {
    ctx.vfx.ring(p, color, r, 0.5, 0.06, true);
    ctx.vfx.ring(p, 0xffffff, r * 0.7, 0.35, 0.08);
    ctx.vfx.spikes(p, 0x9a8a70, 1.1, 0.9);
    ctx.vfx.puff(p, { count: 16, color: 0xb9a88a, speed: 6, up: 1.5, life: 0.9, size: 1.5, sizeEnd: 3.2, radius: 1 });
    ctx.vfx.light(p, color, 40, 0.3);
    ctx.cam.shake(0.55);
    ctx.audio.explosion(1.2);
    ctx.input.rumble(0.9, 200);
    this.aoe(ctx, p, r, mul, { lift: 8, knock: 9, unblockable });
  }

  /** A ring that expands outwards; it only hits grounded targets standing at its edge. */
  expandingRing(ctx: Ctx, center: THREE.Vector3, maxR: number, speed: number, mul: number, color: number) {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.18, 6, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    mesh.position.copy(center).setY(center.y + 0.3);
    ctx.scene.add(mesh);
    const hitSet = new Set<number>();
    const dur = maxR / speed;
    ctx.audio.explosion(0.5);
    ctx.vfx.custom(mesh, dur, (k) => {
      const r = Math.max(0.5, k * maxR);
      mesh.scale.set(r, 1 + (1 - k) * 2, r);
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k * 0.6);
      const targets: Actor[] = [ctx.player, ...ctx.enemies.filter((e) => e.team === 'player')];
      for (const a of targets) {
        if (!a.alive || hitSet.has(a.id)) continue;
        const d = Math.hypot(a.pos.x - center.x, a.pos.z - center.z);
        if (Math.abs(d - r) < 0.9 && a.pos.y - ctx.col.groundAt(a.pos.x, a.pos.z, a.pos.y + 0.2) < 0.9) {
          hitSet.add(a.id);
          tmp.set(a.pos.x - center.x, 0, a.pos.z - center.z).normalize();
          ctx.hit(a, { attacker: this, dmg: Math.round(this.dmg * mul), knock: 7, lift: 6, dir: tmp.clone(), stagger: true, kind: 'boss', unblockable: true, element: this.boss!.element });
        }
      }
      if (Math.random() < 0.5) {
        const a = Math.random() * Math.PI * 2;
        ctx.vfx.puff(tmp2.set(center.x + Math.cos(a) * r, center.y, center.z + Math.sin(a) * r), { count: 1, color: 0xb9a88a, speed: 1, up: 1, life: 0.5, size: 1, sizeEnd: 2, radius: 0.3 });
      }
    }, () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
  }

  private makeAura(ctx: Ctx) {
    if (this.serpent) return;
    const el = ELEMENTS[this.boss!.element];
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow(), color: el.color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.set(this.height * 1.4, this.height * 1.7, 1);
    ctx.scene.add(s);
    this.aura = s;
  }

  private vfxBurst(ctx: Ctx, scale: number) {
    const el = ELEMENTS[this.boss!.element];
    ctx.vfx.pillar(this.pos, el.color, 2 * scale, 10, 1.1, false, 6);
    ctx.vfx.ring(this.pos, el.color, 8 * scale, 0.7, 0.1, true);
    ctx.vfx.burst(this.center(tmp), { count: 40, color: el.color, color2: el.color2, speed: 10, up: 3, life: 0.8, size: 0.6 });
  }

  // -----------------------------------------------------------------------------
  // Mizuchi: a giant water serpent rising from the lake
  private updateSerpent(dt: number, ctx: Ctx) {
    if (!this.tickStatus(dt, ctx)) return;
    this.runQueue(dt);
    const t = ctx.player;
    const time = ctx.time;
    if (this.dead) {
      this.deathT += dt;
      this.headTarget.set(this.anchor.x, -6, this.anchor.z);
      this.pos.lerp(this.headTarget, 1 - Math.exp(-1.2 * dt));
      this.layoutSerpent(time, dt);
      if (this.deathT > 3.5) this.removed = true;
      return;
    }
    if (!this.aggro) {
      this.pos.set(this.anchor.x, -5, this.anchor.z);
      this.hittable = false;
      this.targetable = false;
      if (t.alive && Math.hypot(t.pos.x - this.anchor.x, t.pos.z - this.anchor.z) < 45) {
        this.setAggro(ctx, true);
        this.hittable = true;
        this.targetable = true;
        ctx.audio.bossRoar();
        ctx.cam.shake(0.5);
        ctx.vfx.burst(tmp.set(this.anchor.x, 0.5, this.anchor.z), { count: 60, color: 0x7fd8ff, color2: 0xffffff, speed: 12, up: 8, life: 1.4, size: 0.9, gravity: 10 });
        this.intro = 2;
      }
      this.layoutSerpent(time, dt);
      return;
    }
    if (this.stun > 0) this.stun -= dt;
    // default hover: head above the water, tracking the player
    const toP = tmp.set(t.pos.x - this.anchor.x, 0, t.pos.z - this.anchor.z);
    const dP = toP.length();
    toP.normalize();
    const hoverR = clamp(dP - 12, 4, 30);
    let wantY = 7.5 + Math.sin(time * 1.3) * 0.8;
    let follow = 2.5;
    this.vulnMul = 1;
    if (this.intro > 0) {
      this.intro -= dt;
      this.headTarget.set(this.anchor.x + toP.x * 4, 10, this.anchor.z + toP.z * 4);
    } else if (!this.pat) {
      this.restT -= dt * (this.enraged ? 1.5 : 1);
      this.headTarget.set(this.anchor.x + toP.x * hoverR + Math.sin(time * 0.7) * 3, wantY, this.anchor.z + toP.z * hoverR + Math.cos(time * 0.6) * 3);
      if (!this.enraged && this.hp < this.maxHp * 0.45) {
        this.enraged = true;
        ctx.audio.bossRoar();
        ctx.toast('Mizuchi is enraged!', 'warn');
        ctx.cam.shake(0.4);
      }
      if (this.summons < 1 && this.hp < this.maxHp * 0.6) {
        this.summons++;
        this.pat = 'summon';
        this.patT = 0;
        this.patStep = 0;
      }
      if (this.restT <= 0 && !this.pat) {
        this.pat = this.choose(dP);
        this.patT = 0;
        this.patStep = 0;
      }
    } else {
      this.patT += dt;
      switch (this.pat) {
        case 'bolts':
          if (this.patStep === 0) {
            this.patStep = 1;
            ctx.audio.element('water', true);
            const n = this.enraged ? 5 : 3;
            for (let i = 0; i < n; i++) {
              this.schedule(0.3 + i * 0.28, () => {
                const from = this.pos.clone().add(tmp2.set(0, 0.5, 0));
                const v = t.center(new THREE.Vector3()).sub(from).normalize().multiplyScalar(15).add(new THREE.Vector3((Math.random() - 0.5) * 6, 4, (Math.random() - 0.5) * 6));
                ctx.projectiles.spawn({ team: 'enemy', owner: this, kind: 'orb', pos: from, vel: v, dmg: Math.round(this.dmg * 0.8), radius: 0.8, life: 4, color: 0x3fb2ff, color2: 0xe8fbff, size: 1.6, homing: t, homingRate: 1.4, explode: 2.2, knock: 4, lift: 5, hitKind: 'boss' });
                ctx.audio.element('water');
              });
            }
          }
          if (this.patT > 0.4 + (this.enraged ? 5 : 3) * 0.28 + 0.5) this.endSerpentPattern(1.2);
          break;
        case 'headslam': {
          if (this.patStep === 0) {
            this.patStep = 1;
            this.headTarget.set(t.pos.x, 0, t.pos.z);
            // clamp to reach
            tmp2.set(this.headTarget.x - this.anchor.x, 0, this.headTarget.z - this.anchor.z);
            if (tmp2.length() > 34) tmp2.setLength(34);
            this.headTarget.set(this.anchor.x + tmp2.x, ctx.col.groundAt(this.anchor.x + tmp2.x, this.anchor.z + tmp2.z, 50, 100), this.anchor.z + tmp2.z);
            warnCircle(ctx, this.headTarget, 4.2, 1.1);
            ctx.audio.bossRoar();
          }
          if (this.patT < 1.1) {
            // rear back
            tmp2.copy(this.headTarget).sub(this.anchor).multiplyScalar(0.3).add(this.anchor);
            tmp2.y = 13;
            this.pos.lerp(tmp2, 1 - Math.exp(-4 * dt));
            this.layoutSerpent(time, dt);
            this.faceSerpent(this.headTarget, dt);
            return;
          }
          if (this.patStep === 1) {
            this.patStep = 2;
            this.pos.copy(this.headTarget).setY(this.headTarget.y + 1.2);
            ctx.vfx.burst(this.headTarget, { count: 50, color: 0x7fd8ff, color2: 0xffffff, speed: 10, up: 7, life: 1.2, size: 0.8, gravity: 12 });
            ctx.vfx.ring(this.headTarget, 0x7fd8ff, 6, 0.6, 0.1, true);
            ctx.cam.shake(0.6);
            ctx.audio.explosion(1.3);
            ctx.input.rumble(1, 250);
            this.aoe(ctx, this.headTarget, 4.4, 1.9, { lift: 9, knock: 10, unblockable: true });
            ctx.toast('Mizuchi is exposed. Strike the head!', 'good');
          }
          // head rests on the ground: vulnerable
          this.vulnMul = 1.8;
          wantY = this.headTarget.y + 1.2;
          this.pos.y = damp(this.pos.y, wantY, 6, dt);
          this.layoutSerpent(time, dt);
          if (Math.random() < 0.2) ctx.vfx.burst(tmp2.copy(this.pos).setY(this.pos.y + 2), { count: 1, color: 0xffe66a, speed: 1, life: 0.5, size: 0.4, radius: 1 });
          if (this.patT > 4.2) this.endSerpentPattern(1);
          return;
        }
        case 'wave':
          if (this.patStep === 0) {
            this.patStep = 1;
            this.headTarget.set(this.anchor.x, 3, this.anchor.z);
            ctx.toast('Jump the tidal rings!', 'warn');
          }
          follow = 4;
          for (let i = 0; i < (this.enraged ? 3 : 2); i++) {
            if (this.patStep === i + 1 && this.patT > 0.9 + i * 1.1) {
              this.patStep++;
              ctx.vfx.burst(tmp2.set(this.anchor.x, 0.5, this.anchor.z), { count: 40, color: 0x7fd8ff, color2: 0xffffff, speed: 9, up: 6, life: 1, size: 0.8, gravity: 10 });
              this.expandingRing(ctx, tmp2.set(this.anchor.x, 0, this.anchor.z).clone(), 60, 13, 1.2, 0x5fd0ff);
              ctx.audio.element('water', true);
            }
          }
          if (this.patT > 0.9 + (this.enraged ? 3 : 2) * 1.1 + 1) this.endSerpentPattern(1.2);
          break;
        case 'dive':
          if (this.patStep === 0) {
            this.patStep = 1;
            this.headTarget.set(this.pos.x, -6, this.pos.z);
            this.hittable = false;
            this.targetable = false;
          }
          follow = 3;
          if (this.patStep === 1 && this.patT > 1.2) {
            this.patStep = 2;
            tmp2.set(t.pos.x, ctx.col.groundAt(t.pos.x, t.pos.z, t.pos.y + 1), t.pos.z);
            this.headTarget.copy(tmp2).setY(-6);
            this.pos.set(tmp2.x, -6, tmp2.z);
            warnCircle(ctx, tmp2, 3.8, 1);
            this.schedule(1.0, () => {
              const p = this.headTarget.clone().setY(tmp2.y);
              this.hittable = true;
              this.targetable = true;
              this.pos.set(p.x, 1, p.z);
              this.headTarget.set(p.x, 11, p.z);
              ctx.vfx.burst(p, { count: 60, color: 0x7fd8ff, color2: 0xffffff, speed: 11, up: 12, life: 1.3, size: 0.9, gravity: 12 });
              ctx.vfx.pillar(p, 0x5fd0ff, 2.5, 12, 0.9, false, 5);
              ctx.cam.shake(0.5);
              ctx.audio.explosion(1.2);
              this.aoe(ctx, p, 3.8, 1.7, { lift: 13, knock: 3, unblockable: true });
              this.patStep = 3;
              this.patT = 0;
            });
          }
          if (this.patStep === 3 && this.patT > 1.5) this.endSerpentPattern(1.3);
          break;
        case 'summon':
          if (this.patStep === 0) {
            this.patStep = 1;
            ctx.audio.bossRoar();
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * Math.PI * 2;
              tmp2.set(t.pos.x + Math.cos(a) * 7, 0.6, t.pos.z + Math.sin(a) * 7);
              ctx.vfx.burst(tmp2, { count: 20, color: 0x7fd8ff, speed: 4, up: 5, life: 0.8, size: 0.6, gravity: 8 });
              ctx.spawnEnemy('wraith', tmp2.clone(), this.level - 2, { aggro: true });
            }
            ctx.toast('Mist Wraiths rise from the lake!', 'warn');
          }
          if (this.patT > 1.5) this.endSerpentPattern(1);
          break;
        default:
          this.endSerpentPattern(1);
      }
    }
    // move head
    this.pos.x = damp(this.pos.x, this.headTarget.x, follow, dt);
    this.pos.z = damp(this.pos.z, this.headTarget.z, follow, dt);
    this.pos.y = damp(this.pos.y, this.headTarget.y, follow * 0.9, dt);
    this.faceSerpent(t.pos, dt);
    this.layoutSerpent(time, dt);
    // knockback never moves the serpent
    this.vel.set(0, 0, 0);
  }

  private endSerpentPattern(rest: number) {
    this.pat = null;
    this.restT = rest * (this.enraged ? 0.6 : 1);
    this.hittable = true;
    this.targetable = true;
  }

  private faceSerpent(look: THREE.Vector3, dt: number) {
    const want = Math.atan2(look.x - this.pos.x, look.z - this.pos.z);
    this.yaw = dampAngle(this.yaw, want, 4, dt);
  }

  private layoutSerpent(time: number, dt: number) {
    if (!this.serpent || !this.head) return;
    void dt;
    const head = this.pos;
    const base = tmp2.set(this.anchor.x, -4, this.anchor.z);
    const N = this.segs.length;
    // body arcs from the lake (base) up and over to the head
    const mid = new THREE.Vector3().lerpVectors(base, head, 0.5);
    mid.y = Math.max(head.y, 2) + 5;
    const side = new THREE.Vector3(head.z - base.z, 0, -(head.x - base.x)).normalize();
    for (let i = 0; i < N; i++) {
      const k = 1 - (i + 1) / (N + 1);
      const a = new THREE.Vector3().lerpVectors(base, mid, k);
      const b = new THREE.Vector3().lerpVectors(mid, head, k);
      const p = a.lerp(b, k);
      p.addScaledVector(side, Math.sin(time * 2.2 + i * 0.6) * 1.2 * Math.sin(k * Math.PI));
      p.y += Math.sin(time * 1.7 + i * 0.5) * 0.4;
      this.segs[i].position.copy(p);
    }
    for (let i = 0; i < N; i++) {
      const next = i === N - 1 ? head : this.segs[i + 1].position;
      this.segs[i].lookAt(next);
    }
    this.head.position.copy(head).setY(head.y + 1.2);
    this.head.rotation.set(this.pat === 'headslam' && this.patStep === 2 ? 0.25 : -0.15, this.yaw, 0);
    void UP;
  }

  override react(h: HitInfo, ctx: Ctx) {
    if (this.serpent) {
      this.model.flash(0xffffff, 0.1);
      this.lastHurt = 0;
      return;
    }
    this.lastHurt = 0;
    if (!this.aggro) this.setAggro(ctx, true);
    // bosses only flinch when their poise is broken
    this.poise -= h.stagger ? 2 : 1;
    this.poiseT = 4;
    if (this.poise <= 0 && this.pat !== 'burrow' && this.pat !== 'blink') {
      this.poise = this.poiseMax;
      this.pat = null;
      this.queue = [];
      this.restT = 0.9;
      this.hittable = true;
      this.targetable = true;
      this.model.root.visible = true;
      super.react({ ...h, stagger: true, lift: Math.min(h.lift, 6) }, ctx);
      ctx.floatText(this.center(tmp).setY(this.pos.y + this.height + 0.5), 'BREAK!', 'crit');
      return;
    }
    this.model.flash(0xffffff, 0.08);
  }

  override dispose() {
    if (this.serpent) {
      this.serpent.removeFromParent();
      this.serpent.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    this.aura?.removeFromParent();
    super.dispose();
  }
}
