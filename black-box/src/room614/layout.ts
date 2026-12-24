/** Every dimension of the suite, in metres. +X east, +Z south, floor at y = 0. */
export const L = {
  main: { x0: -3, x1: 3, z0: -2.5, z1: 2.5, h: 2.8 },
  bath: { x0: -1.2, x1: 1.3, z0: 2.7, z1: 5.7, h: 2.5 },
  corr: { x0: 1.4, x1: 3, z0: 2.5, z1: 5.7, h: 2.5 },
  ward: { x0: 3, x1: 3.62, z0: 3.3, z1: 4.9, h: 2.2 },
  hall: { x0: -10.4, x1: 14.8, z0: 5.9, z1: 7.9, h: 2.5, pitch: 3.6 },
  window: { x0: -1.7, x1: 1.7, y0: 0.55, y1: 2.45 },
  exit: { x0: 1.74, x1: 2.66, h: 2.1 },
  bathDoor: { z0: 3.2, z1: 4.0, h: 2.05 },
  mirror: { z0: 3.35, z1: 4.65, y0: 1.05, y1: 2.05 },
  bed: { x0: -2.92, x1: -0.86, z: 0.3, w: 1.9, top: 0.6 },
  stand: { w: 0.5, d: 0.42, h: 0.56, x: -2.78, zClock: -0.96, zPhone: 1.56 },
  desk: { x0: 2.42, x1: 2.98, z0: -2.05, z1: -0.55, h: 0.76 },
  console: { x0: 2.5, x1: 2.98, z0: -0.2, z1: 1.8, h: 0.6 },
  rack: { x: -0.75, z: 2.2, h: 0.5 },
  niche: { x: 0.55, w: 0.36, y0: 1.0, y1: 1.26, d: 0.17 },
  frame: { x: 0.55, y: 1.62 },
  /** Maintenance shaft behind the wardrobe. */
  shaft: { z0: 3.42, z1: 3.98, y: 1.95, d: 0.75 },
  safe: { z: 4.52, y: 0.98 },
} as const;
