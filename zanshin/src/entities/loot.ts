import * as THREE from 'three';
import type { Collision } from '../world/collision';
import { tex } from '../three/toon';
import type { GearItem } from '../types';
import { RARITY } from '../data/items';

export interface Drop {
  kind: 'mon' | 'item' | 'gear' | 'health' | 'ki';
  amount: number;
  id?: string;
  gear?: GearItem;
}

interface Orb {
  drop: Drop;
  obj: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  t: number;
  beam: THREE.Mesh | null;
  grounded: boolean;
}

const COLORS: Record<Drop['kind'], number> = { mon: 0xffd23f, item: 0x9be8ff, gear: 0xffffff, health: 0x7dff9a, ki: 0x5ab8ff };

/** Loot orbs that burst out of defeated enemies and fly to the player. */
export class Loot {
  private orbs: Orb[] = [];
  private group = new THREE.Group();
  private beamGeo = new THREE.CylinderGeometry(0.35, 0.35, 14, 10, 1, true);
  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  spawn(at: THREE.Vector3, drop: Drop) {
    let color = COLORS[drop.kind];
    if (drop.kind === 'gear' && drop.gear) color = new THREE.Color(RARITY[drop.gear.rarity].color).getHex();
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const size = drop.kind === 'gear' ? 1.4 : drop.kind === 'mon' ? 0.55 : 0.75;
    s.scale.setScalar(size);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(drop.kind === 'gear' ? 0.28 : 0.13, 0), new THREE.MeshBasicMaterial({ color: drop.kind === 'mon' ? 0xffe680 : 0xffffff }));
    const g = new THREE.Group();
    g.add(s, core);
    let beam: THREE.Mesh | null = null;
    if (drop.kind === 'gear' && drop.gear && drop.gear.rarity >= 2) {
      beam = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 7;
      g.add(beam);
    }
    g.position.copy(at);
    this.group.add(g);
    const a = Math.random() * Math.PI * 2;
    const sp = 2 + Math.random() * 3;
    this.orbs.push({ drop, obj: g, pos: at.clone(), vel: new THREE.Vector3(Math.cos(a) * sp, 6 + Math.random() * 3, Math.sin(a) * sp), t: 0, beam, grounded: false });
  }

  /** Moves orbs; calls collect() when the player picks one up. */
  update(dt: number, col: Collision, player: THREE.Vector3, collect: (d: Drop) => void) {
    for (const o of this.orbs) {
      o.t += dt;
      const target = new THREE.Vector3(player.x, player.y + 1, player.z);
      const d = o.pos.distanceTo(target);
      const magnet = o.t > (o.drop.kind === 'gear' ? 0.9 : 0.6) && d < (o.drop.kind === 'gear' ? 6 : 12);
      if (magnet) {
        const sp = 8 + o.t * 10;
        o.vel.copy(target).sub(o.pos).normalize().multiplyScalar(sp);
        o.pos.addScaledVector(o.vel, dt);
      } else {
        o.vel.y -= 18 * dt;
        o.pos.addScaledVector(o.vel, dt);
        const g = col.groundAt(o.pos.x, o.pos.z, o.pos.y + 0.5) + 0.45;
        if (o.pos.y < g) {
          o.pos.y = g;
          o.vel.y = Math.abs(o.vel.y) > 2 ? -o.vel.y * 0.35 : 0;
          o.vel.x *= 0.6;
          o.vel.z *= 0.6;
          o.grounded = true;
        }
      }
      o.obj.position.copy(o.pos);
      o.obj.position.y += o.grounded && !magnet ? Math.sin(o.t * 3) * 0.12 : 0;
      o.obj.children[1].rotation.y += dt * 3;
      if (d < 1.1 || o.t > 40) {
        if (d < 1.1) collect(o.drop);
        o.t = -1;
      }
    }
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      if (o.t < 0) {
        o.obj.removeFromParent();
        o.obj.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.geometry && m.geometry !== this.beamGeo) m.geometry.dispose();
          (m.material as THREE.Material | undefined)?.dispose();
        });
        this.orbs.splice(i, 1);
      }
    }
  }

  clear() {
    for (const o of this.orbs) o.t = -1;
    for (const o of this.orbs) o.obj.removeFromParent();
    this.orbs = [];
  }
}
