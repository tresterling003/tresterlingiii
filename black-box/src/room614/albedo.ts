import type { Look } from '../engine/materials';
/** Average brightness of each surface, used by the light baker for bounces. */
export const ALBEDO: Partial<Record<Look, number>> = {
  walnut: 0.22, linen: 0.8, weave: 0.7, leather: 0.45, marble: 0.7, checker: 0.35, tile: 0.8, metal: 0.4,
  planks: 0.36, brick: 0.35, stone: 0.3, concrete: 0.6, peeling: 0.45, oldtile: 0.5, slab: 0.65, rubber: 0.15, sand: 0.45, rust: 0.2, stripes: 0.5, dots: 0.25, neon: 0.1, grid: 0.75,
  asphalt: 0.12, darkbrick: 0.14, pavement: 0.3, dirtycarpet: 0.1, dirtyconcrete: 0.4, damaged: 0.42,
  plaster: 0.75, carpet: 0.12, wallpaper: 0.16, hallCarpet: 0.14, paper: 0.8, chrome: 0.5, brass: 0.45, paint: 0.8, gloss: 0.85, plastic: 0.7, matte: 0.7,
};
