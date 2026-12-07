export type WorldMode = 'city' | 'plot';

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface Generator {
  /** Fill `out` (a chunk array) with the generated blocks for chunk (cx, cz). */
  generate(cx: number, cz: number, out: Uint8Array): void;
  spawn(): SpawnPoint;
  heightAt(x: number, z: number): number;
}
