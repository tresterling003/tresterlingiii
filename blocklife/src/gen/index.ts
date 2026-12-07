import { seedToInt } from './rng';
import { createPlotGenerator } from './plot';
import type { Generator, WorldMode } from './types';

export function createGenerator(seed: string, mode: WorldMode): Generator {
  const s = seedToInt(seed);
  switch (mode) {
    case 'plot':
    default:
      return createPlotGenerator(s);
  }
}
