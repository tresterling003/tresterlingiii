// World layout constants shared by the main thread and the mesh/gen workers.

/** Chunk width/depth in blocks. */
export const CS = 16;
/** World height in blocks (chunks span the full height). */
export const WH = 64;
/** Blocks per chunk. */
export const CHUNK_VOL = CS * CS * WH;
/** World size in chunks along X and Z (256 blocks). Kept as a constant so it can grow later. */
export const WORLD_CHUNKS = 16;
export const WORLD_SIZE = WORLD_CHUNKS * CS;
/** Sea level: water fills up to and including this y outside the island. */
export const SEA = 14;

/** Index of a block inside a chunk array. Layout: y-major, then z, then x. */
export function cidx(x: number, y: number, z: number): number {
  return (y * CS + z) * CS + x;
}

export function chunkKey(cx: number, cz: number): number {
  return cx * 1024 + cz;
}

export function inWorldChunk(cx: number, cz: number): boolean {
  return cx >= 0 && cz >= 0 && cx < WORLD_CHUNKS && cz < WORLD_CHUNKS;
}

/** What lies outside the world bounds (used by the mesher for culling and by the ocean plane). */
export function outsideBlock(y: number, water: number, stone: number): number {
  if (y <= 3) return stone;
  if (y <= SEA) return water;
  return 0;
}
