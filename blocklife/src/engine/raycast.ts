// Voxel DDA picking (Amanatides & Woo). No THREE.Raycaster, no allocation.

export interface RayHit {
  hit: boolean;
  x: number;
  y: number;
  z: number;
  /** Face normal of the hit (points back toward the ray origin). */
  nx: number;
  ny: number;
  nz: number;
  dist: number;
  /** What was hit: block id, or a prop id offset by PROP_BASE. */
  id: number;
}

export const PROP_BASE = 1 << 16;

export function newHit(): RayHit {
  return { hit: false, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, dist: 0, id: 0 };
}

/**
 * Step through voxels from (ox,oy,oz) along unit direction (dx,dy,dz) up to maxDist.
 * `probe(x,y,z)` returns 0 to keep going, or a non-zero id to stop.
 */
export function raycast(
  probe: (x: number, y: number, z: number) => number,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  out: RayHit,
): boolean {
  let x = Math.floor(ox);
  let y = Math.floor(oy);
  let z = Math.floor(oz);
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tmx = dx > 0 ? (x + 1 - ox) * tdx : dx < 0 ? (ox - x) * tdx : Infinity;
  let tmy = dy > 0 ? (y + 1 - oy) * tdy : dy < 0 ? (oy - y) * tdy : Infinity;
  let tmz = dz > 0 ? (z + 1 - oz) * tdz : dz < 0 ? (oz - z) * tdz : Infinity;
  let t = 0;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  out.hit = false;
  while (t <= maxDist) {
    const id = probe(x, y, z);
    if (id !== 0) {
      out.hit = true;
      out.x = x;
      out.y = y;
      out.z = z;
      out.nx = nx;
      out.ny = ny;
      out.nz = nz;
      out.dist = t;
      out.id = id;
      return true;
    }
    if (tmx < tmy && tmx < tmz) {
      x += stepX;
      t = tmx;
      tmx += tdx;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tmy < tmz) {
      y += stepY;
      t = tmy;
      tmy += tdy;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      t = tmz;
      tmz += tdz;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
  }
  return false;
}
