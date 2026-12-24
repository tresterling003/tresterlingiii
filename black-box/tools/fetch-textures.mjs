// Re-downloads the CC0 ambientCG materials the game uses and converts them to
// small web textures in public/tex. Needs python3 with Pillow (for zip + resize).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const LIST = {
  carpet: ['Carpet012', 1024], walnut: ['Wood027', 1024], linen: ['Fabric036', 1024],
  weave: ['Fabric061', 512], leather: ['Leather030', 512], marble: ['Marble012', 1024],
  checker: ['Tiles074', 1024], tile: ['Tiles107', 512], metal: ['Metal009', 512],
  plaster: ['Plaster001', 512], paper: ['Paper003', 512],
  planks: ['Planks037A', 1024], brick: ['Bricks105', 512], stone: ['Bricks113A', 1024], concrete: ['Concrete034', 512], peeling: ['PaintedPlaster014', 1024],
  oldtile: ['Tiles133D', 1024], slab: ['Tiles141', 512], rubber: ['Rubber004', 512], sand: ['Ground080', 512], rust: ['Metal064', 512],
};
const src = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'bbtex-'));
const out = resolve(import.meta.dirname, '../public/tex');
const py = `
import sys,zipfile
from PIL import Image
z=zipfile.ZipFile(sys.argv[1]);aid,name,out,size=sys.argv[2],sys.argv[3],sys.argv[4],int(sys.argv[5])
for kind,suf,q,s in(('Color','c',82,size),('NormalGL','n',86,size),('Roughness','r',75,512)):
    n=[f for f in z.namelist() if f.endswith('_'+kind+'.jpg')]
    if not n: continue
    im=Image.open(z.open(n[0]));im=im.convert('L' if kind=='Roughness' else 'RGB').resize((s,s),Image.LANCZOS)
    im.save(f'{out}/{name}_{suf}.jpg',quality=q)
`;
await Promise.all(Object.entries(LIST).map(async ([name, [id, size]]) => {
  const zip = join(src, id + '.zip');
  try { execFileSync('test', ['-s', zip]); } catch {
    const r = await fetch(`https://ambientcg.com/get?file=${id}_1K-JPG.zip`);
    if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`);
    writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  }
  execFileSync('python3', ['-I', '-c', py, zip, id, name, out, String(size)]);
  console.log(name, '<-', id);
}));
