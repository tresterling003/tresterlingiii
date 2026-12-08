// Block registry. Pure data so it can be shared with the workers.

export const enum B {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  SAND = 4,
  PLANKS = 5,
  LOG = 6,
  LEAVES = 7,
  BRICK = 8,
  PLASTER = 9,
  CONCRETE = 10,
  GLASS = 11,
  ASPHALT = 12,
  SIDEWALK = 13,
  TILE = 14,
  ROOF = 15,
  METAL = 16,
  GOLD = 17,
  LAMP = 18,
  WATER = 19,
  HEDGE = 20,
  RED = 21,
  BLUE = 22,
  MINT = 23,
  BEDROCK = 24,
  ROADLINE = 25,
}

/** Shader surface patterns (low 3 bits of the per-vertex flags byte). */
export const enum Pat {
  PLAIN = 0,
  SPECKLE = 1,
  BRICK = 2,
  PLANKS = 3,
  TILE = 4,
  GLASS = 5,
  RINGS = 6,
  WATER = 7,
}

export const FLAG_EMISSIVE = 8;
/** Vertex of a smooth (natural) surface: shaded with noise instead of block patterns. */
export const FLAG_SMOOTH = 16;
/** The vertex's w carries an octahedral normal (smooth surfaces, roof slopes) instead of a cube face. */
export const FLAG_OCT = 32;

/** Prices in the table are per old full-size block; a half-size block costs a quarter. */
export const VOXEL_PRICE = 0.15;

export interface BlockDef {
  id: number;
  key: string;
  name: string;
  /** [top, side, bottom] colours as 0xRRGGBB. */
  colors: [number, number, number];
  pattern: Pat;
  solid: boolean; // collides with the player
  opaque: boolean; // hides neighbour faces, casts AO
  transparent: boolean; // drawn in the transparent pass
  emissive?: boolean;
  price: number;
  tier: number; // unlock tier 0..3
  hidden?: boolean; // not in the catalog
  breakable?: boolean;
  /** Can be used as a kit material. */
  material?: boolean;
  /** Natural ground or foliage: meshed as a smooth surface instead of cubes. */
  smooth?: boolean;
}

const defs: BlockDef[] = [];
function add(
  id: number,
  key: string,
  name: string,
  colors: number | [number, number, number],
  pattern: Pat,
  price: number,
  tier: number,
  extra: Partial<BlockDef> = {},
): void {
  const c: [number, number, number] = typeof colors === 'number' ? [colors, colors, colors] : colors;
  defs[id] = {
    id,
    key,
    name,
    colors: c,
    pattern,
    solid: true,
    opaque: true,
    transparent: false,
    price,
    tier,
    breakable: true,
    ...extra,
  };
}

add(B.AIR, 'air', 'Air', 0, Pat.PLAIN, 0, 0, { solid: false, opaque: false, hidden: true, breakable: false });
add(B.GRASS, 'grass', 'Grass', [0x79c75a, 0x6db350, 0x8b6a47], Pat.SPECKLE, 1, 0, { smooth: true });
add(B.DIRT, 'dirt', 'Dirt', 0x8d6b48, Pat.SPECKLE, 1, 0, { smooth: true });
add(B.STONE, 'stone', 'Stone', 0x9ba0a8, Pat.SPECKLE, 1, 0, { smooth: true });
add(B.SAND, 'sand', 'Sand', 0xead79c, Pat.SPECKLE, 1, 0, { smooth: true });
add(B.PLANKS, 'planks', 'Wood Planks', 0xc99b5f, Pat.PLANKS, 2, 0, { material: true });
add(B.LOG, 'log', 'Log', [0xd8b47a, 0x82593a, 0xd8b47a], Pat.RINGS, 2, 0);
add(B.LEAVES, 'leaves', 'Leaves', 0x55ac48, Pat.SPECKLE, 1, 0, { smooth: true });
add(B.BRICK, 'brick', 'Brick', 0xbd5d46, Pat.BRICK, 3, 1, { material: true });
add(B.PLASTER, 'plaster', 'White Plaster', 0xf3efe6, Pat.PLAIN, 2, 0, { material: true });
add(B.CONCRETE, 'concrete', 'Concrete', 0xb8bcc2, Pat.PLAIN, 2, 0, { material: true });
add(B.GLASS, 'glass', 'Glass', 0xc4ecfa, Pat.GLASS, 3, 0, { opaque: false, transparent: true, material: true });
add(B.ASPHALT, 'asphalt', 'Asphalt', 0x43474f, Pat.SPECKLE, 2, 2);
add(B.SIDEWALK, 'sidewalk', 'Sidewalk', 0xcdcac2, Pat.TILE, 2, 2);
add(B.TILE, 'tile', 'Tile', 0xe4eef0, Pat.TILE, 3, 1, { material: true });
add(B.ROOF, 'roof', 'Dark Roof', 0x4b5163, Pat.PLANKS, 3, 1);
add(B.METAL, 'metal', 'Metal', 0x95a1ae, Pat.PLAIN, 5, 2, { material: true });
add(B.GOLD, 'gold', 'Gold', 0xf4c83f, Pat.PLAIN, 25, 3);
add(B.LAMP, 'lamp', 'Lamp', 0xfff0b0, Pat.PLAIN, 6, 2, { emissive: true });
add(B.WATER, 'water', 'Water', 0x3f9fe6, Pat.WATER, 2, 3, { solid: false, opaque: false, transparent: true });
add(B.HEDGE, 'hedge', 'Hedge', 0x3e8f3f, Pat.SPECKLE, 2, 1, { smooth: true });
add(B.RED, 'red', 'Red Paint', 0xe45a50, Pat.PLAIN, 2, 1, { material: true });
add(B.BLUE, 'blue', 'Blue Paint', 0x4c86e2, Pat.PLAIN, 2, 1, { material: true });
add(B.MINT, 'mint', 'Mint Paint', 0x86dcbc, Pat.PLAIN, 2, 1, { material: true });
add(B.BEDROCK, 'bedrock', 'Bedrock', 0x4b4b55, Pat.SPECKLE, 0, 0, { hidden: true, breakable: false });
add(B.ROADLINE, 'roadline', 'Road Line', [0xf2d14f, 0x43474f, 0x43474f], Pat.SPECKLE, 2, 2, { hidden: true });

export const BLOCKS: readonly BlockDef[] = defs;
export const BLOCK_COUNT = defs.length;

// Fast lookup tables (used in the mesher and physics hot paths).
export const OPAQUE = new Uint8Array(256);
export const SOLID = new Uint8Array(256);
export const TRANSPARENT = new Uint8Array(256);
/** Natural blocks meshed as a smooth surface. */
export const SMOOTH = new Uint8Array(256);
/** Per block, per face-type (top, side, bottom) RGB bytes. */
export const COLOR_RGB = new Uint8Array(256 * 9);
export const FLAGS = new Uint8Array(256);

for (const d of defs) {
  if (!d) continue;
  OPAQUE[d.id] = d.opaque ? 1 : 0;
  SOLID[d.id] = d.solid ? 1 : 0;
  TRANSPARENT[d.id] = d.transparent ? 1 : 0;
  SMOOTH[d.id] = d.smooth ? 1 : 0;
  for (let f = 0; f < 3; f++) {
    const c = d.colors[f];
    COLOR_RGB[d.id * 9 + f * 3] = (c >> 16) & 255;
    COLOR_RGB[d.id * 9 + f * 3 + 1] = (c >> 8) & 255;
    COLOR_RGB[d.id * 9 + f * 3 + 2] = c & 255;
  }
  FLAGS[d.id] = d.pattern | (d.emissive ? FLAG_EMISSIVE : 0);
}

export function blockByKey(key: string): BlockDef | undefined {
  return defs.find((d) => d && d.key === key);
}

export function cssColor(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}
