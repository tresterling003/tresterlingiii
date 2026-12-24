// Takes the photographs used inside Room 614 by photographing the finished room. Run after a new bake. node tools/photos.mjs
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const dir = resolve(import.meta.dirname, '../public/photo'); mkdirSync(dir, { recursive: true });
for (const k of 'ab') if (!existsSync(`${dir}/614${k}.jpg`)) copyFileSync(`${dir}/../tex/paper_c.jpg`, `${dir}/614${k}.jpg`);
const { open } = await import('./lib.mjs'), g = await open(5197, { query: '&shot=1&room=room614', size: [960, 640] });
const out = await g.page.evaluate(() => { const G = __game; G.phase = 'shot'; for (let i = 0; i < 3; i++) G.update(0.016); return G.takePhotographs(); });
['a', 'b'].forEach((k, i) => writeFileSync(`${dir}/614${k}.jpg`, Buffer.from(out[i].split(',')[1], 'base64'))); console.log('two photographs saved', g.errors); await g.close();
