import { loadWorld, saveWorld } from '../src/sim/save';
import { World } from '../src/sim/world';

export const make = (seed = 'test') => World.create('Test Isle', seed, 'world-test');
/** Everything saved except the real-world dates, for exact comparison. */
export const body = (w: World) => { const { savedOn: _, createdOn: __, ...b } = saveWorld(w).body; return JSON.stringify(b); };
export const reload = (w: World) => loadWorld(JSON.parse(JSON.stringify(saveWorld(w)))).world;
