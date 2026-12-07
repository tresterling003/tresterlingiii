// World layout constants shared by the main thread and the mesh/gen workers.
// Blocks are half-size cubes (0.5 m): the player is 3.6 blocks tall. All coordinates are in blocks.

/** Real-world size of one block in metres. */
export const BLOCK_M = 0.5;
/** log2 of the chunk width. */
export const CS_BITS = 5;
/** Chunk width/depth in blocks (32 half-blocks = 16 m). */
export const CS = 1 << CS_BITS;
export const CS_MASK = CS - 1;
/** World height in blocks (chunks span the full height): 96 half-blocks = 48 m. */
export const WH = 96;
/** Blocks per chunk. */
export const CHUNK_VOL = CS * CS * WH;
/** World size in chunks along X and Z (512 half-blocks = 256 m). A constant so it can grow later. */
export const WORLD_CHUNKS = 16;
export const WORLD_SIZE = WORLD_CHUNKS * CS;
/** Sea level: water fills up to and including this y outside the island. */
export const SEA = 24;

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
  if (y <= 6) return stone;
  if (y <= SEA) return water;
  return 0;
}
