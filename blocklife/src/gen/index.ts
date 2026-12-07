import { seedToInt } from './rng';
import { createPlotGenerator } from './plot';
import { createCityGenerator } from './city';
import type { Generator, WorldMode } from './types';

export function createGenerator(seed: string, mode: WorldMode): Generator {
  const s = seedToInt(seed);
  return mode === 'city' ? createCityGenerator(s) : createPlotGenerator(s);
}
