import { describe, expect, it } from 'vitest';
import { Mesher, octCode } from '../src/world/mesher';
import { B, FLAG_OCT, FLAG_SMOOTH } from '../src/world/blocks';
import { CHUNK_VOL, cidx, WH, CS } from '../src/world/constants';
import { raycast, newHit } from '../src/engine/raycast';
import { Player, type PhysWorld } from '../src/engine/player';
import { createGenerator } from '../src/gen';

function meshOf(setup: (c: Uint8Array) => void, smooth = true) {
  const c = new Uint8Array(CHUNK_VOL);
  setup(c);
  const m = new Mesher();
  m.smooth = smooth;
  // neighbours are all-air chunks so nothing outside interferes
  const air = new Uint8Array(CHUNK_VOL);
  m.fill(5, 5, (cx, cz) => (cx === 5 && cz === 5 ? c : air));
  return m.mesh();
}

/** A rolling grass hill that crosses chunk borders. */
function hillChunk(cx: number, cz: number): Uint8Array {
  const c = new Uint8Array(CHUNK_VOL);
  for (let z = 0; z < CS; z++) {
    for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x;
      const wz = cz * CS + z;
      const h = 12 + Math.round(4 * Math.sin(wx / 7) + 3 * Math.cos(wz / 5));
      for (let y = 0; y <= h; y++) c[cidx(x, y, z)] = y === h ? B.GRASS : B.DIRT;
    }
  }
  return c;
}

const UP = octCode(0, 1, 0);

/** Same decode as the shader: 7-bit octahedral normal in bits 2..15 (y is the octahedron's axis). */
function octDecode(w: number): number[] {
  const fx = ((w >> 2) & 127) / 63 - 1;
  const fz = ((w >> 9) & 127) / 63 - 1;
  let x = fx;
  const y = 1 - Math.abs(fx) - Math.abs(fz);
  let z = fz;
  const t = Math.max(-y, 0);
  x += x >= 0 ? -t : t;
  z += z >= 0 ? -t : t;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

const FACES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** A vertex's normal, decoded like the shader does: cube face index, or octahedral when FLAG_OCT. */
function normalOf(buf: { pos: Uint16Array; col: Uint8Array }, v: number): number[] {
  const w = buf.pos[v * 4 + 3];
  return buf.col[v * 4 + 3] & FLAG_OCT ? octDecode(w) : FACES[(w >> 2) & 7];
}

/** Triangles whose winding disagrees with their first vertex's normal. */
function badWinding(buf: { pos: Uint16Array; col: Uint8Array; idx: Uint16Array | Uint32Array }): number {
  const { pos, idx } = buf;
  const P = (v: number) => [pos[v * 4] / 8, pos[v * 4 + 1] / 8, pos[v * 4 + 2] / 8];
  let bad = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [P(idx[t]), P(idx[t + 1]), P(idx[t + 2])];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const vn = normalOf(buf, idx[t]);
    if (n[0] * vn[0] + n[1] * vn[1] + n[2] * vn[2] <= 0) bad++;
  }
  return bad;
}

describe('normal packing', () => {
  it('round-trips unit normals within a few degrees', () => {
    let worst = 1;
    for (let i = 0; i < 500; i++) {
      const a = Math.acos(1 - 2 * ((i * 0.618034) % 1));
      const b = i * 2.39996;
      const n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      const d = octDecode(octCode(n[0], n[1], n[2]));
      worst = Math.min(worst, n[0] * d[0] + n[1] * d[1] + n[2] * d[2]);
    }
    expect(worst).toBeGreaterThan(Math.cos((3 * Math.PI) / 180));
  });
});

describe('cube mesher (built blocks)', () => {
  it('meshes a lone block as 6 quads', () => {
    const r = meshOf((c) => (c[cidx(4, 10, 4)] = B.BRICK));
    expect(r.opaque!.pos.length / 4).toBe(24);
    expect(r.opaque!.idx.length).toBe(36);
    expect(r.trans).toBeNull();
  });

  it('merges a flat 32x32 floor into 6 quads', () => {
    const r = meshOf((c) => {
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) c[cidx(x, 5, z)] = B.PLASTER;
    });
    expect(CS).toBe(32);
    expect(r.opaque!.idx.length / 6).toBe(6);
    expect(r.minY).toBe(5);
    expect(r.maxY).toBe(6);
  });

  it('darkens corners next to walls (ambient occlusion)', () => {
    const r = meshOf((c) => {
      c[cidx(4, 10, 4)] = B.BRICK;
      c[cidx(5, 11, 4)] = B.BRICK; // block sitting diagonally above the +x edge of the top face
    });
    const pos = r.opaque!.pos;
    let darkTop = 0;
    for (let v = 0; v < pos.length / 4; v++) {
      const w = pos[v * 4 + 3];
      if (((w >> 2) & 7) === 2 && (w & 3) < 3) darkTop++;
    }
    expect(darkTop).toBe(2);
  });

  it('puts water in the transparent mesh with a lowered surface', () => {
    const r = meshOf((c) => (c[cidx(3, 8, 3)] = B.WATER));
    expect(r.opaque).toBeNull();
    const pos = r.trans!.pos;
    let maxY8 = 0;
    for (let v = 0; v < pos.length / 4; v++) maxY8 = Math.max(maxY8, pos[v * 4 + 1]);
    // positions are stored one block up: (y + 1) * 8, minus 1/8 for the surface
    expect(maxY8).toBe((9 + 1) * 8 - 1);
  });

  it('hides faces between two touching opaque blocks', () => {
    const r = meshOf((c) => {
      c[cidx(4, 10, 4)] = B.CONCRETE;
      c[cidx(5, 10, 4)] = B.BRICK;
    });
    expect(r.opaque!.idx.length / 6).toBe(10);
  });

  it('flags the outer edges of each face, and not edges that touch other blocks', () => {
    const lone = meshOf((c) => (c[cidx(4, 10, 4)] = B.BRICK)).opaque!;
    for (let v = 0; v < lone.pos.length / 4; v++) expect((lone.pos[v * 4 + 3] >> 7) & 15).toBe(15);
    // a block standing on a slab: its side faces have no bottom edge, the slab's top only outer edges
    const r = meshOf((c) => {
      for (let z = 2; z < 7; z++) for (let x = 2; x < 7; x++) c[cidx(x, 9, z)] = B.CONCRETE;
      c[cidx(4, 10, 4)] = B.BRICK;
    }).opaque!;
    let sides = 0;
    for (let v = 0; v < r.pos.length / 4; v++) {
      const w = r.pos[v * 4 + 3];
      const face = (w >> 2) & 7;
      const [x, y, z] = [r.pos[v * 4] / 8 - 1, r.pos[v * 4 + 1] / 8 - 1, r.pos[v * 4 + 2] / 8 - 1];
      if (face !== 2 && face !== 3 && y >= 10 && x >= 4 && x <= 5 && z >= 4 && z <= 5) {
        sides++;
        // the side faces' bottom edge (towards -y) must not be flagged: which bit is -y depends on the axis
        const d = face >> 1;
        const u = (d + 1) % 3;
        const minusY = u === 1 ? 8 : 1;
        expect((w >> 7) & minusY).toBe(0);
      }
    }
    expect(sides).toBe(16);
    // a quad's corner index runs 0..3 around it
    const corners = new Set<number>();
    for (let v = 0; v < 4; v++) corners.add((lone.pos[v * 4 + 3] >> 5) & 3);
    expect(corners.size).toBe(4);
  });

  it('turns stepped roof blocks into slopes', () => {
    // a little gable roof: two diagonal chains of roof blocks meeting at a two-block ridge, 6 deep
    const roof = (c: Uint8Array) => {
      for (let z = 4; z < 10; z++) {
        for (let i = 0; i < 5; i++) {
          c[cidx(4 + i, 10 + i, z)] = B.ROOF;
          c[cidx(13 - i, 10 + i, z)] = B.ROOF;
        }
      }
    };
    const r = meshOf(roof).opaque!;
    expect(badWinding(r)).toBe(0);
    let up = 0;
    let down = 0;
    let flatTop = 0;
    for (let v = 0; v < r.pos.length / 4; v++) {
      const n = normalOf(r, v);
      if (Math.abs(Math.abs(n[0]) - Math.SQRT1_2) < 0.05 && Math.abs(n[1] - Math.SQRT1_2) < 0.05) up++;
      if (Math.abs(Math.abs(n[0]) - Math.SQRT1_2) < 0.05 && Math.abs(n[1] + Math.SQRT1_2) < 0.05) down++;
      if (!(r.col[v * 4 + 3] & FLAG_OCT) && ((r.pos[v * 4 + 3] >> 2) & 7) === 2) flatTop++;
    }
    // 4 notches above and 4 below each chain, 6 deep: slanted quads instead of stair steps
    expect(up).toBe(2 * 4 * 6 * 4);
    expect(down).toBe(2 * 4 * 6 * 4);
    // the only flat tops left: the ridge (one merged quad) and the eaves' lowest blocks have none
    expect(flatTop).toBe(4);
    // same blocks with nothing diagonal: no slopes
    const flat = meshOf((c) => {
      for (let z = 4; z < 10; z++) for (let x = 4; x < 14; x++) c[cidx(x, 10, z)] = B.ROOF;
    }).opaque!;
    for (let v = 0; v < flat.pos.length / 4; v++) expect(flat.col[v * 4 + 3] & FLAG_OCT).toBe(0);
  });

  it('meshes natural blocks as cubes when smooth terrain is off', () => {
    const r = meshOf((c) => (c[cidx(4, 10, 4)] = B.STONE), false);
    expect(r.opaque!.idx.length / 6).toBe(6);
  });
});

describe('smooth mesher (natural blocks)', () => {
  it('merges endless flat grass into one fan with an up normal', () => {
    const flat = new Uint8Array(CHUNK_VOL);
    for (let y = 0; y <= 5; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) flat[cidx(x, y, z)] = y === 5 ? B.GRASS : B.DIRT;
    const m = new Mesher();
    m.fill(5, 5, () => flat);
    const r = m.mesh();
    // centre + a vertex at every grid point on the rim: 4 * 32 triangles instead of 2 * 32 * 32
    expect(r.opaque!.pos.length / 4).toBe(1 + 4 * CS);
    expect(r.opaque!.idx.length / 3).toBe(4 * CS);
    const pos = r.opaque!.pos;
    for (let v = 0; v < pos.length / 4; v++) {
      expect(pos[v * 4 + 1]).toBe((6 + 1) * 8);
      expect(pos[v * 4 + 3] & ~3).toBe(UP);
    }
    expect(r.minY).toBe(6);
    expect(r.maxY).toBe(6);
  });

  it('rounds a lone bump and marks every vertex smooth', () => {
    const r = meshOf((c) => {
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) c[cidx(x, 5, z)] = B.GRASS;
      c[cidx(10, 6, 10)] = B.GRASS;
    });
    const col = r.opaque!.col;
    const pos = r.opaque!.pos;
    for (let v = 0; v < col.length / 4; v++) expect(col[v * 4 + 3] & FLAG_SMOOTH).toBe(FLAG_SMOOTH);
    // the bump's top is lower than a cube would be, but above the ground
    let top = 0;
    for (let v = 0; v < pos.length / 4; v++) if (Math.abs(pos[v * 4] / 8 - 1 - 10.5) < 0.6 && Math.abs(pos[v * 4 + 2] / 8 - 1 - 10.5) < 0.6) top = Math.max(top, pos[v * 4 + 1] / 8 - 1);
    expect(top).toBeGreaterThan(6);
    expect(top).toBeLessThanOrEqual(7);
  });

  it('keeps built blocks as cubes, with faces against the smooth ground', () => {
    const r = meshOf((c) => {
      for (let y = 0; y <= 5; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) c[cidx(x, y, z)] = B.DIRT;
      c[cidx(10, 6, 10)] = B.BRICK;
    });
    const col = r.opaque!.col;
    let cubeVerts = 0;
    for (let v = 0; v < col.length / 4; v++) if (!(col[v * 4 + 3] & FLAG_SMOOTH)) cubeVerts++;
    // the brick: 5 faces in the air + its bottom on the dirt
    expect(cubeVerts).toBe(6 * 4);
  });

  it('winds every triangle to face the way its normals point', () => {
    const m = new Mesher();
    m.fill(5, 5, hillChunk);
    expect(badWinding(m.mesh().opaque!)).toBe(0);
  });

  it('is watertight: every inner edge is shared by exactly two triangles (no T-junctions)', () => {
    const m = new Mesher();
    m.fill(5, 5, (cx, cz) => {
      const c = hillChunk(cx, cz);
      // a flat terrace and a bump on it, so merged fans meet sloped quads
      for (let z = 8; z < 20; z++) for (let x = 8; x < 24; x++) for (let y = 0; y < WH; y++) c[cidx(x, y, z)] = y < 18 ? B.DIRT : y === 18 ? B.GRASS : B.AIR;
      c[cidx(12, 19, 12)] = B.GRASS;
      return c;
    });
    const { pos, idx } = m.mesh().opaque!;
    const key = (v: number) => `${pos[v * 4]},${pos[v * 4 + 1]},${pos[v * 4 + 2]}`;
    const inner = (v: number) => pos[v * 4] >= 16 && pos[v * 4] <= (CS - 1) * 8 && pos[v * 4 + 2] >= 16 && pos[v * 4 + 2] <= (CS - 1) * 8;
    const edges = new Map<string, number>();
    for (let t = 0; t < idx.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = idx[t + e];
        const b = idx[t + ((e + 1) % 3)];
        if (!inner(a) || !inner(b)) continue;
        const ka = key(a);
        const kb = key(b);
        const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        edges.set(k, (edges.get(k) ?? 0) + 1);
      }
    }
    let bad = 0;
    for (const n of edges.values()) if (n !== 2) bad++;
    expect(edges.size).toBeGreaterThan(500);
    expect(bad).toBe(0);
  });

  it('adds points only where the surface bends', () => {
    const tris = (angle: number, gen: (cx: number, cz: number) => Uint8Array) => {
      const m = new Mesher();
      m.detailAngle = angle;
      m.fill(5, 5, gen);
      return m.mesh().opaque!.idx.length / 3;
    };
    const flat = () => {
      const c = new Uint8Array(CHUNK_VOL);
      for (let y = 0; y <= 5; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) c[cidx(x, y, z)] = B.GRASS;
      return c;
    };
    expect(tris(14, hillChunk)).toBeGreaterThan(tris(0, hillChunk) * 1.1);
    expect(tris(14, flat)).toBe(tris(0, flat));
  });

  it('agrees with the neighbouring chunk along the border', () => {
    const chunks = new Map<string, Uint8Array>();
    const get = (cx: number, cz: number) => {
      const k = `${cx},${cz}`;
      if (!chunks.has(k)) chunks.set(k, hillChunk(cx, cz));
      return chunks.get(k)!;
    };
    const verts = (cx: number) => {
      const m = new Mesher();
      m.fill(cx, 5, get);
      const r = m.mesh();
      const out = new Map<string, number>();
      const pos = r.opaque!.pos;
      for (let v = 0; v < pos.length / 4; v++) {
        const wx = pos[v * 4] + cx * CS * 8;
        out.set(`${wx},${pos[v * 4 + 1]},${pos[v * 4 + 2]}`, pos[v * 4 + 3]);
      }
      return out;
    };
    const a = verts(5);
    const b = verts(6);
    let shared = 0;
    let same = 0;
    for (const [k, w] of a) {
      const wb = b.get(k);
      if (wb === undefined) continue;
      shared++;
      if (wb === w) same++;
    }
    expect(shared).toBeGreaterThan(20);
    expect(same).toBe(shared);
  });
});

function flatWorld(groundY: number, extra: [number, number, number][] = []): PhysWorld {
  const set = new Set(extra.map((p) => p.join(',')));
  return {
    isSolid: (x, y, z) => y <= groundY || set.has(`${x},${y},${z}`),
    getBlock: (x, y, z) => (y <= groundY || set.has(`${x},${y},${z}`) ? B.STONE : B.AIR),
    isLoaded: () => true,
  };
}

describe('DDA picking', () => {
  it('hits the first solid block and reports the face normal', () => {
    const w = flatWorld(9);
    const hit = newHit();
    const ok = raycast((x, y, z) => w.getBlock(x, y, z), 10.5, 12.5, 10.5, 0, -1, 0, 10, hit);
    expect(ok).toBe(true);
    expect([hit.x, hit.y, hit.z]).toEqual([10, 9, 10]);
    expect([hit.nx, hit.ny, hit.nz]).toEqual([0, 1, 0]);
    expect(hit.dist).toBeCloseTo(2.5);
  });

  it('stops at max distance', () => {
    const w = flatWorld(0);
    const hit = newHit();
    expect(raycast((x, y, z) => w.getBlock(x, y, z), 0.5, 30.5, 0.5, 0, -1, 0, 5, hit)).toBe(false);
  });

  it('handles diagonal rays', () => {
    const w = flatWorld(-5, [[13, 10, 13]]);
    const hit = newHit();
    const d = Math.SQRT1_2;
    expect(raycast((x, y, z) => w.getBlock(x, y, z), 10.5, 10.5, 10.5, d, 0, d, 10, hit)).toBe(true);
    expect([hit.x, hit.y, hit.z]).toEqual([13, 10, 13]);
  });
});

const still = { fwd: 0, right: 0, jump: false, down: false };

describe('player physics', () => {
  it('falls and lands on the ground', () => {
    const w = flatWorld(9);
    const p = new Player();
    p.setPos(5.5, 20, 5.5);
    for (let i = 0; i < 180; i++) p.tick(1 / 60, still, w, 1);
    expect(p.y).toBeCloseTo(10, 3);
    expect(p.onGround).toBe(true);
  });

  it('does not tunnel through the floor at terminal speed', () => {
    const w = flatWorld(9);
    const p = new Player();
    p.setPos(5.5, 11, 5.5);
    p.vy = -90;
    p.tick(1 / 60, still, w, 1);
    p.tick(1 / 60, still, w, 1);
    expect(p.y).toBeGreaterThanOrEqual(10 - 1e-3);
  });

  it('steps up onto a 1-block ledge', () => {
    const extra: [number, number, number][] = [];
    for (let z = 0; z < 12; z++) for (let x = 8; x < 20; x++) extra.push([x, 10, z]);
    // player is 1.2 blocks wide: a 1-block ledge (0.5 m) is climbed automatically
    const w = flatWorld(9, extra);
    const p = new Player();
    p.setPos(5.5, 10, 5.5);
    p.yaw = -Math.PI / 2; // face +X
    for (let i = 0; i < 90; i++) p.tick(1 / 60, { fwd: 1, right: 0, jump: false, down: false }, w, 1);
    expect(p.y).toBeCloseTo(11, 2);
    expect(p.x).toBeGreaterThan(8.5);
  });

  it('is blocked by a 2-block wall', () => {
    const extra: [number, number, number][] = [];
    for (let z = 0; z < 12; z++) for (let y = 10; y < 12; y++) extra.push([8, y, z]);
    // a 2-block (1 m) wall needs a jump
    const w = flatWorld(9, extra);
    const p = new Player();
    p.setPos(5.5, 10, 5.5);
    p.yaw = -Math.PI / 2;
    for (let i = 0; i < 120; i++) p.tick(1 / 60, { fwd: 1, right: 0, jump: false, down: false }, w, 1);
    expect(p.x).toBeLessThan(8 - 0.59);
    expect(p.y).toBeCloseTo(10, 3);
  });
});

function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

describe('generation', () => {
  it('is deterministic for a seed', () => {
    const a = new Uint8Array(CHUNK_VOL);
    const b = new Uint8Array(CHUNK_VOL);
    createGenerator('abc', 'plot').generate(7, 8, a);
    createGenerator('abc', 'plot').generate(7, 8, b);
    expect(same(a, b)).toBe(true);
    const c = new Uint8Array(CHUNK_VOL);
    createGenerator('xyz', 'plot').generate(7, 8, c);
    expect(same(a, c)).toBe(false);
  });

  it('puts bedrock at the bottom and air at the top', () => {
    const a = new Uint8Array(CHUNK_VOL);
    createGenerator('abc', 'plot').generate(8, 8, a);
    expect(a[cidx(0, 0, 0)]).toBe(B.BEDROCK);
    expect(a[cidx(0, WH - 1, 0)]).toBe(B.AIR);
  });
});
