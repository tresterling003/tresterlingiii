import { describe, expect, it } from 'vitest';
import { Mesher } from '../src/world/mesher';
import { B } from '../src/world/blocks';
import { CHUNK_VOL, cidx, WH, CS } from '../src/world/constants';
import { raycast, newHit } from '../src/engine/raycast';
import { Player, type PhysWorld } from '../src/engine/player';
import { createGenerator } from '../src/gen';

function meshOf(setup: (c: Uint8Array) => void) {
  const c = new Uint8Array(CHUNK_VOL);
  setup(c);
  const m = new Mesher();
  // neighbours are all-air chunks so nothing outside interferes
  const air = new Uint8Array(CHUNK_VOL);
  m.fill(5, 5, (cx, cz) => (cx === 5 && cz === 5 ? c : air));
  return m.mesh();
}

describe('greedy mesher', () => {
  it('meshes a lone block as 6 quads', () => {
    const r = meshOf((c) => (c[cidx(4, 10, 4)] = B.STONE));
    expect(r.opaque!.pos.length / 4).toBe(24);
    expect(r.opaque!.idx.length).toBe(36);
    expect(r.trans).toBeNull();
  });

  it('merges a flat 16x16 floor into 6 quads', () => {
    const r = meshOf((c) => {
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) c[cidx(x, 5, z)] = B.GRASS;
    });
    expect(CS).toBe(32);
    expect(r.opaque!.idx.length / 6).toBe(6);
    expect(r.minY).toBe(5);
    expect(r.maxY).toBe(6);
  });

  it('darkens corners next to walls (ambient occlusion)', () => {
    const r = meshOf((c) => {
      c[cidx(4, 10, 4)] = B.STONE;
      c[cidx(5, 11, 4)] = B.STONE; // block sitting diagonally above the +x edge of the top face
    });
    const pos = r.opaque!.pos;
    let darkTop = 0;
    for (let v = 0; v < pos.length / 4; v++) {
      const w = pos[v * 4 + 3];
      if (w >> 2 === 2 && (w & 3) < 3) darkTop++;
    }
    expect(darkTop).toBe(2);
  });

  it('puts water in the transparent mesh with a lowered surface', () => {
    const r = meshOf((c) => (c[cidx(3, 8, 3)] = B.WATER));
    expect(r.opaque).toBeNull();
    const pos = r.trans!.pos;
    let maxY8 = 0;
    for (let v = 0; v < pos.length / 4; v++) maxY8 = Math.max(maxY8, pos[v * 4 + 1]);
    expect(maxY8).toBe(9 * 8 - 1);
  });

  it('hides faces between two touching opaque blocks', () => {
    const r = meshOf((c) => {
      c[cidx(4, 10, 4)] = B.STONE;
      c[cidx(5, 10, 4)] = B.BRICK;
    });
    expect(r.opaque!.idx.length / 6).toBe(10);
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
