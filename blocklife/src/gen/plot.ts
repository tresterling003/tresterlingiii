// Startup Plot: an island with gentle hills, scattered trees and a pond.
import { createNoise2D } from 'simplex-noise';
import { B } from '../world/blocks';
import { CS, WH, SEA, WORLD_SIZE, cidx } from '../world/constants';
import { hash2, mulberry32, smoothstep } from './rng';
import type { Generator, SpawnPoint } from './types';
import { placeTree } from './features';

const BASE = 20;

export function createPlotGenerator(seedInt: number): Generator {
  const rng = mulberry32(seedInt);
  const n1 = createNoise2D(rng);
  const n2 = createNoise2D(rng);
  const n3 = createNoise2D(rng);
  const half = WORLD_SIZE / 2;
  // Pond somewhere 30-40 blocks from the centre.
  const pa = rng() * Math.PI * 2;
  const pd = 30 + rng() * 10;
  const pondX = Math.round(half + Math.cos(pa) * pd);
  const pondZ = Math.round(half + Math.sin(pa) * pd);
  const pondR = 7 + Math.floor(rng() * 3);

  function edgeFactor(x: number, z: number): number {
    const dx = Math.abs(x - half) / half;
    const dz = Math.abs(z - half) / half;
    const sq = Math.max(dx, dz);
    const ci = Math.sqrt(dx * dx + dz * dz) / Math.SQRT2;
    const wobble = n2(x / 37 + 9.1, z / 37 - 3.3) * 0.04;
    return smoothstep(0.74, 0.97, sq * 0.7 + ci * 0.3 + wobble);
  }

  /** Raw terrain height (before the pond basin). */
  function landHeight(x: number, z: number): number {
    let h = BASE + n1(x / 110, z / 110) * 4.5 + n2(x / 42, z / 42) * 1.7 + n3(x / 15, z / 15) * 0.45;
    // keep the middle of the plot calmer so it's easy to build
    const dc = Math.hypot(x - half, z - half);
    const calm = smoothstep(26, 10, dc);
    h = h * (1 - calm * 0.7) + BASE * calm * 0.7;
    // pond surroundings flatten to the base level
    const dp = Math.hypot(x - pondX, z - pondZ);
    const flat = smoothstep(pondR + 6, pondR + 1, dp);
    h = h * (1 - flat) + BASE * flat;
    const e = edgeFactor(x, z);
    h = h * (1 - e) + 6 * e;
    return h;
  }

  function heightAt(x: number, z: number): number {
    return Math.round(landHeight(x, z));
  }

  /** Returns pond floor height or -1 when the column is not in the pond. */
  function pondFloor(x: number, z: number): number {
    const dp = Math.hypot(x - pondX, z - pondZ);
    if (dp >= pondR) return -1;
    const t = 1 - (dp / pondR) ** 2;
    return BASE - 1 - Math.max(1, Math.round(3.2 * t));
  }

  function generate(cx: number, cz: number, out: Uint8Array): void {
    out.fill(0);
    const ox = cx * CS;
    const oz = cz * CS;
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const wx = ox + x;
        const wz = oz + z;
        let h = heightAt(wx, wz);
        const pf = pondFloor(wx, wz);
        let waterTop = SEA;
        if (pf >= 0) {
          h = pf;
          waterTop = BASE - 1;
        }
        const beach = h <= SEA + 1;
        out[cidx(x, 0, z)] = B.BEDROCK;
        for (let y = 1; y <= h && y < WH; y++) {
          let b: number = B.STONE;
          if (y === h) b = pf >= 0 ? (hash2(wx, wz, seedInt) < 0.5 ? B.SAND : B.DIRT) : beach ? B.SAND : B.GRASS;
          else if (y >= h - 3) b = beach ? B.SAND : B.DIRT;
          out[cidx(x, y, z)] = b;
        }
        for (let y = h + 1; y <= waterTop; y++) out[cidx(x, y, z)] = B.WATER;
      }
    }
    // Trees on a jittered grid. Check cells that could reach into this chunk.
    const cell = 8;
    const c0x = Math.floor((ox - 3) / cell);
    const c1x = Math.floor((ox + CS + 3) / cell);
    const c0z = Math.floor((oz - 3) / cell);
    const c1z = Math.floor((oz + CS + 3) / cell);
    for (let gz = c0z; gz <= c1z; gz++) {
      for (let gx = c0x; gx <= c1x; gx++) {
        if (hash2(gx, gz, seedInt + 11) > 0.45) continue;
        const tx = gx * cell + 1 + Math.floor(hash2(gx, gz, seedInt + 12) * (cell - 2));
        const tz = gz * cell + 1 + Math.floor(hash2(gx, gz, seedInt + 13) * (cell - 2));
        if (Math.hypot(tx - half, tz - half) < 13) continue; // clear spawn area
        if (Math.hypot(tx - pondX, tz - pondZ) < pondR + 2) continue;
        const th = heightAt(tx, tz);
        if (th <= SEA + 2) continue;
        placeTree(out, ox, oz, tx, th + 1, tz, hash2(gx, gz, seedInt + 14));
      }
    }
  }

  function spawn(): SpawnPoint {
    const x = half + 0.5;
    const z = half + 0.5;
    const yaw = Math.atan2(-(pondX - half), -(pondZ - half));
    return { x, y: heightAt(half, half) + 1, z, yaw };
  }

  return { generate, spawn, heightAt };
}
