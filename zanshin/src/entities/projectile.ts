import * as THREE from 'three';
import type { Ctx, HitInfo } from '../game/ctx';
import type { Actor } from './actor';
import type { Team, Element } from '../types';
import { tex } from '../three/toon';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

export interface ProjectileOpts {
  team: Team;
  owner: Actor | null;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  dmg: number;
  radius?: number;
  life?: number;
  gravity?: number;
  homing?: Actor | null;
  homingRate?: number;
  pierce?: boolean;
  color: number;
  color2?: number;
  size?: number;
  kind: 'shuriken' | 'kunai' | 'orb' | 'needle' | 'crescent' | 'boulder' | 'bird' | 'wave' | 'sand' | 'tornado' | 'fireball';
  knock?: number;
  lift?: number;
  element?: Element | 'none';
  stagger?: boolean;
  burn?: number;
  stun?: number;
  hitKind?: HitInfo['kind'];
  unblockable?: boolean;
  /** Explosion radius when it hits something (0 = single target). */
  explode?: number;
  onExplode?: (p: THREE.Vector3) => void;
  trail?: boolean;
}

interface Proj extends ProjectileOpts {
  obj: THREE.Object3D;
  t: number;
  life: number;
  radius: number;
  hitSet: Set<number>;
  spin: number;
  dead: boolean;
}

const geos = {
  shuriken: (() => {
    const s = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? 0.26 : 0.08;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }).rotateX(Math.PI / 2);
  })(),
  kunai: new THREE.ConeGeometry(0.06, 0.45, 4).rotateX(Math.PI / 2),
  sphere: new THREE.SphereGeometry(1, 14, 10),
  ico: new THREE.IcosahedronGeometry(1, 0),
  crescent: (() => {
    const g = new THREE.TorusGeometry(1, 0.12, 4, 24, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.scale(0.4, 1, 1);
    return g;
  })(),
  needle: new THREE.CylinderGeometry(0.05, 0.05, 1.2, 5).rotateX(Math.PI / 2),
  cone: new THREE.ConeGeometry(1, 1, 16, 1, true),
};

export class Projectiles {
  list: Proj[] = [];
  private group = new THREE.Group();
  private metal = new THREE.MeshStandardMaterial({ color: 0x9aa2b0, metalness: 0.8, roughness: 0.3, emissive: 0x111111 });
  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  spawn(o: ProjectileOpts) {
    const size = o.size ?? 1;
    let obj: THREE.Object3D;
    const glowMat = (c: number, op = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
    switch (o.kind) {
      case 'shuriken':
        obj = new THREE.Mesh(geos.shuriken, this.metal);
        break;
      case 'kunai':
        obj = new THREE.Mesh(geos.kunai, this.metal);
        break;
      case 'needle': {
        const g = new THREE.Group();
        const core = new THREE.Mesh(geos.needle, glowMat(0xffffff));
        const halo = new THREE.Mesh(geos.needle, glowMat(o.color, 0.8));
        halo.scale.set(3, 1.4, 3);
        g.add(core, halo);
        obj = g;
        break;
      }
      case 'crescent': {
        const m = new THREE.Mesh(geos.crescent, glowMat(o.color, 0.9));
        m.scale.setScalar(size * 1.4);
        obj = m;
        break;
      }
      case 'wave': {
        const m = new THREE.Mesh(geos.crescent, glowMat(o.color, 0.85));
        m.scale.set(size, size * 1.6, size * 1.6);
        obj = m;
        break;
      }
      case 'boulder': {
        const m = new THREE.Mesh(geos.ico, new THREE.MeshToonMaterial({ color: 0x8a6a48 }));
        m.scale.setScalar(0.9 * size);
        obj = m;
        break;
      }
      case 'tornado': {
        const g = new THREE.Group();
        const map = tex.swirl();
        for (let i = 0; i < 3; i++) {
          const c = new THREE.Mesh(geos.cone, new THREE.MeshBasicMaterial({ color: o.color, map, transparent: true, opacity: 0.55 - i * 0.12, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
          c.rotation.x = Math.PI;
          c.scale.set(size * (1 + i * 0.35), size * 3.2, size * (1 + i * 0.35));
          c.position.y = size * 1.6;
          g.add(c);
        }
        obj = g;
        break;
      }
      default: {
        // glowing orb types: orb, bird, fireball, sand
        const g = new THREE.Group();
        const core = new THREE.Mesh(geos.sphere, glowMat(o.color2 ?? 0xffffff));
        core.scale.setScalar(0.22 * size);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow(), color: o.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.scale.setScalar(1.5 * size);
        g.add(core, halo);
        if (o.kind === 'bird') {
          for (const s of [-1, 1]) {
            const w = new THREE.Mesh(geos.cone, glowMat(o.color, 0.8));
            w.scale.set(0.25 * size, 1.1 * size, 0.12 * size);
            w.rotation.z = s * 1.2;
            w.position.set(s * 0.45 * size, 0.1, -0.1);
            g.add(w);
          }
        }
        obj = g;
      }
    }
    obj.position.copy(o.pos);
    this.group.add(obj);
    const p: Proj = {
      ...o,
      obj,
      t: 0,
      life: o.life ?? 2.5,
      radius: o.radius ?? 0.5,
      hitSet: new Set(),
      spin: 0,
      dead: false,
      pos: o.pos.clone(),
      vel: o.vel.clone(),
    };
    this.list.push(p);
    return p;
  }

  update(dt: number, ctx: Ctx) {
    for (const p of this.list) {
      if (p.dead) continue;
      p.t += dt;
      if (p.homing && p.homing.alive) {
        p.homing.center(tmp);
        tmp.sub(p.pos).normalize();
        const sp = p.vel.length();
        tmp2.copy(p.vel).normalize().lerp(tmp, 1 - Math.exp(-(p.homingRate ?? 4) * dt)).normalize();
        p.vel.copy(tmp2.multiplyScalar(sp));
      }
      if (p.gravity) p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.obj.position.copy(p.pos);
      // orientation / spin
      p.spin += dt;
      if (p.kind === 'shuriken') p.obj.rotation.y += dt * 30;
      else if (p.kind === 'boulder') p.obj.rotation.x += dt * 6;
      else if (p.kind === 'tornado') {
        p.obj.rotation.y += dt * 9;
        // tornados hug the ground
        p.pos.y = ctx.col.groundAt(p.pos.x, p.pos.z, p.pos.y + 2, 3);
      } else if (p.vel.lengthSq() > 0.01) {
        tmp.copy(p.pos).add(p.vel);
        p.obj.lookAt(tmp);
      }
      if (p.trail !== false) {
        if (p.kind === 'bird' || p.kind === 'fireball') ctx.vfx.burst(p.pos, { count: 2, color: p.color, color2: 0xffd23f, speed: 1, life: 0.4, size: 0.5 * (p.size ?? 1), sizeEnd: 0.1, radius: 0.2 });
        else if (p.kind === 'orb' || p.kind === 'sand') ctx.vfx.burst(p.pos, { count: 1, color: p.color, speed: 0.6, life: 0.35, size: 0.35 * (p.size ?? 1), sizeEnd: 0.05, radius: 0.15 });
        else if (p.kind === 'needle') ctx.vfx.burst(p.pos, { count: 2, color: p.color, color2: 0xffffff, speed: 2.5, life: 0.18, size: 0.25 });
        else if (p.kind === 'tornado') ctx.vfx.puff(p.pos, { count: 1, color: 0xd8c8a8, speed: 2, up: 2, life: 0.6, size: 1.2, sizeEnd: 2, radius: 1 });
      }

      // terrain / wall impact
      const g = ctx.col.groundAt(p.pos.x, p.pos.z, p.pos.y, 0.2);
      let hitWorld = p.kind !== 'tornado' && p.kind !== 'wave' && p.pos.y < g;
      if (!hitWorld && p.kind !== 'tornado' && p.kind !== 'wave') {
        tmp.copy(p.pos);
        const r = ctx.col.resolve(tmp, 0.05, 0.1, 0);
        if (r.blocked) hitWorld = true;
      }
      if (hitWorld) {
        this.explode(p, ctx);
        continue;
      }
      // actors
      const targets: Actor[] = p.team === 'player' ? ctx.enemies : [ctx.player as Actor, ...ctx.enemies.filter((e) => e.team === 'player')];
      for (const a of targets) {
        if (!a.alive || p.hitSet.has(a.id) || a.team === p.team) continue;
        a.center(tmp);
        const rr = p.radius + a.radius + (a.height > 2.5 ? a.height * 0.2 : 0);
        if (tmp.distanceToSquared(p.pos) < rr * rr || (Math.abs(tmp.y - p.pos.y) < a.height * 0.6 && (tmp.x - p.pos.x) ** 2 + (tmp.z - p.pos.z) ** 2 < rr * rr)) {
          p.hitSet.add(a.id);
          if (p.explode || p.dmg <= 0) {
            if (!p.explode) {
              p.dead = true;
              break;
            }
            this.explode(p, ctx);
            break;
          }
          this.damage(p, a, ctx);
          if (!p.pierce) {
            this.impactFx(p, ctx);
            p.dead = true;
            break;
          }
        }
      }
      if (p.t > p.life && !p.dead) {
        if (p.explode) this.explode(p, ctx);
        else p.dead = true;
      }
    }
    // cleanup
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (p.dead) {
        p.obj.removeFromParent();
        p.obj.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.Material | undefined;
          if (m && m !== this.metal) m.dispose();
        });
        this.list.splice(i, 1);
      }
    }
  }

  private damage(p: Proj, a: Actor, ctx: Ctx) {
    tmp.copy(p.vel).setY(0);
    if (tmp.lengthSq() < 0.001) tmp.set(a.pos.x - p.pos.x, 0, a.pos.z - p.pos.z);
    tmp.normalize();
    ctx.hit(a, {
      attacker: p.owner,
      dmg: p.dmg,
      knock: p.knock ?? 2,
      lift: p.lift ?? 0,
      dir: tmp.clone(),
      element: p.element ?? 'none',
      kind: p.hitKind ?? 'projectile',
      stagger: p.stagger,
      burn: p.burn,
      stun: p.stun,
      unblockable: p.unblockable,
      point: p.pos.clone(),
      raw: true,
    });
  }

  private impactFx(p: Proj, ctx: Ctx) {
    if (p.kind === 'shuriken' || p.kind === 'kunai') ctx.vfx.sparks(p.pos, tmp.copy(p.vel).normalize().negate(), 0xffe8a0, 8);
    else ctx.vfx.impact(p.pos, p.color, 0.8);
  }

  private explode(p: Proj, ctx: Ctx) {
    p.dead = true;
    if (p.explode && p.dmg <= 0) {
      p.onExplode?.(p.pos);
      return;
    }
    if (p.explode) {
      const r = p.explode;
      ctx.vfx.impact(p.pos, p.color, r * 0.6);
      ctx.vfx.burst(p.pos, { count: 26, color: p.color, color2: p.color2 ?? 0xffffff, speed: r * 3, up: 2, life: 0.6, size: 0.7, sizeEnd: 0.1 });
      ctx.vfx.puff(p.pos, { count: 8, color: 0x555555, speed: 2, up: 1.5, life: 1, size: 1.5, sizeEnd: 3, radius: r * 0.3 });
      ctx.vfx.ring(tmp.set(p.pos.x, ctx.col.groundAt(p.pos.x, p.pos.z, p.pos.y + 1, 2), p.pos.z), p.color, r, 0.4);
      ctx.vfx.light(p.pos, p.color, 40, 0.3);
      ctx.audio.explosion(Math.min(2, r / 3));
      const targets: Actor[] = p.team === 'player' ? ctx.enemies : [ctx.player as Actor];
      for (const a of targets) {
        if (!a.alive || a.team === p.team) continue;
        a.center(tmp2);
        if (tmp2.distanceTo(p.pos) < r + a.radius) {
          tmp.set(a.pos.x - p.pos.x, 0, a.pos.z - p.pos.z);
          if (tmp.lengthSq() < 0.001) tmp.set(0, 0, 1);
          tmp.normalize();
          ctx.hit(a, {
            attacker: p.owner, dmg: p.dmg, knock: p.knock ?? 6, lift: p.lift ?? 6, dir: tmp.clone(), element: p.element ?? 'none',
            kind: p.hitKind ?? 'projectile', stagger: p.stagger, burn: p.burn, stun: p.stun, unblockable: p.unblockable, point: p.pos.clone(), raw: true,
          });
        }
      }
      p.onExplode?.(p.pos);
    } else this.impactFx(p, ctx);
  }

  clear() {
    for (const p of this.list) p.dead = true;
    for (const p of this.list) p.obj.removeFromParent();
    this.list = [];
  }
}
