import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { AABB } from './stage';

export type Body = RAPIER.RigidBody;

/** Rapier, used only for what needs it: things you drop or throw, and line-of-sight checks. */
export class Physics {
  private world: RAPIER.World;
  private acc = 0;
  private fixed: RAPIER.RigidBody;
  static async create(solids: AABB[], ceiling = 2.8, reach = 28, pits: number[][] = []) { await RAPIER.init(); return new Physics(solids, ceiling, reach, pits); }
  dispose() { this.world.free(); }
  private constructor(solids: AABB[], ceiling: number, reach: number, pits: number[][]) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 72;
    this.fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    for (const s of solids) this.addSolid(s);
    // the ground, with a hole [x0, z0, x1, z1] wherever a stairwell goes further down
    let from = -reach; for (const [x0, z0, x1, z1] of [...pits].sort((a, b) => a[1] - b[1])) { this.addSolid({ min: [-reach, -0.2, from], max: [reach, 0, z0] }); this.addSolid({ min: [-reach, -0.2, z0], max: [x0, 0, z1] }); this.addSolid({ min: [x1, -0.2, z0], max: [reach, 0, z1] }); from = z1; }
    if (from < reach) this.addSolid({ min: [-reach, -0.2, from], max: [reach, 0, reach] });
    this.addSolid({ min: [-reach, ceiling, -reach], max: [reach, ceiling + 0.2, reach] });
    this.world.step();
  }
  addSolid(s: AABB) {
    const h = s.min.map((a, i) => Math.max(0.002, (s.max[i] - a) / 2)), c = s.min.map((a, i) => (a + s.max[i]) / 2);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(h[0], h[1], h[2]).setTranslation(c[0], c[1], c[2]).setFriction(0.8), this.fixed);
  }
  /** A body that follows a door or drawer. */
  kinematic(boxes: { c: number[]; h: number[] }[]): Body {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    for (const q of boxes) this.world.createCollider(RAPIER.ColliderDesc.cuboid(q.h[0], q.h[1], q.h[2]).setTranslation(q.c[0], q.c[1], q.c[2]).setFriction(0.9), b);
    return b;
  }
  drop(pos: THREE.Vector3, quat: THREE.Quaternion, half: THREE.Vector3, vel: THREE.Vector3, density: number): Body {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(quat).setLinvel(vel.x, vel.y, vel.z).setCcdEnabled(true).setAngularDamping(1.2).setLinearDamping(0.15));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(half.x, 0.004), Math.max(half.y, 0.004), Math.max(half.z, 0.004)).setDensity(density).setFriction(0.8).setRestitution(0.12), b);
    return b;
  }
  remove(b: Body) { this.world.removeRigidBody(b); }
  /** Distance to the first fixed surface along a ray, or Infinity. */
  sight(o: THREE.Vector3, d: THREE.Vector3, max: number, doors = false): number {
    const h = this.world.castRay(new RAPIER.Ray(o, d), max, true, doors ? RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC : RAPIER.QueryFilterFlags.ONLY_FIXED);
    return h ? h.timeOfImpact : Infinity;
  }
  step(dt: number) { this.acc = Math.min(this.acc + dt, 0.06); while (this.acc >= this.world.timestep) { this.world.step(); this.acc -= this.world.timestep; } }
}
