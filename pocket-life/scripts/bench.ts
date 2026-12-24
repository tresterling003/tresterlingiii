// Times the simulation core. Run with `npm run bench`.
import { DAY } from '../src/sim/clock';
import { loadWorld, saveWorld } from '../src/sim/save';
import { World } from '../src/sim/world';

const time = <T>(label: string, f: () => T): T => { const t = performance.now(), r = f(); console.log(label.padEnd(24), (performance.now() - t).toFixed(1), 'ms'); return r; };
World.create('warm', 'warm');
const w = time('generate island', () => World.create('b', 'bench'));
time('simulate one day', () => w.runUntil(w.time + DAY));
const s = time('save', () => saveWorld(w));
console.log('save size'.padEnd(24), (JSON.stringify(s).length / 1024).toFixed(0), 'KB');
time('load', () => loadWorld(s));
time('one sculpt', () => w.execute({ do: 'sculpt', mode: 'raise', x: -20, z: -40, radius: 9, amount: 0.1 }));
