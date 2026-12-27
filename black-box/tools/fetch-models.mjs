// Downloads the CC0 Poly Haven models the rooms use, simplifies them for a standalone headset and writes
// public/models/<name>.glb (one mesh, one material, 512 px textures).
// Developer tool, not needed to run the game. Needs, anywhere on NODE_PATH or in $GT:
//   npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const gt = process.env.GT ?? '.', req = createRequire(resolve(gt, 'x.js')), load = n => import(pathToFileURL(req.resolve(n)).href);
const { NodeIO } = await load('@gltf-transform/core'), F = await load('@gltf-transform/functions'), { ALL_EXTENSIONS } = await load('@gltf-transform/extensions'), { MeshoptSimplifier } = await load('meshoptimizer'), sharp = (await load('sharp')).default;
await MeshoptSimplifier.ready;

/** name: [triangle target, texture size] */
export const LIST = {
  // High Noon
  barrel_stove: [4500, 512], wooden_crate_02: [2000, 512], Rockingchair_01: [5000, 512],
  wooden_lantern_01: [3500, 512], bull_head: [5000, 512], dartboard: [2500, 512], wooden_bucket_01: [2200, 512], fishermans_hat: [2500, 512], 
  // technology
  metal_office_desk: [3500, 512], rubber_duck_toy: [2200, 512], gamepad: [2500, 512], circuit_board: [4000, 512], security_camera_01: [4000, 512], classic_laptop: [5000, 512], potted_plant_04: [4000, 512], modern_arm_chair_01: [5000, 512], industrial_microscope: [5000, 512],
  // funhouse
  garden_gnome: [5000, 512], bananas: [3500, 512], strawberry_chocolate_cake: [3500, 512], plunger: [1800, 512], Megaphone_01: [3000, 512], CashRegister_01: [5000, 512], concrete_cat_statue: [3500, 512], carved_wooden_elephant: [2000, 512],
  // train
  street_rat: [5000, 512], metal_toolbox: [5000, 512], pipe_wrench: [2500, 512], pliers: [2500, 512], korean_fire_extinguisher_01: [4000, 512], trashbag: [2000, 512], 
  // the street, the old arcade and the back room
  street_lamp_01: [3500, 512], metal_trash_can: [2500, 512], covered_car: [6000, 1024], power_box_01: [2000, 512], WetFloorSign_01: [900, 512], water_manhole_cover: [1200, 512], Television_01: [3000, 512], sofa_02: [5000, 512], cardboard_box_01: [900, 512], utility_box_01: [2500, 512], mounted_fluorescent_lights: [1500, 512], wooden_stool_01: [1800, 512],
  // ward
  old_bed_frame: [8000, 512], wheelchair_01: [8000, 512], vintage_pocket_watch: [3000, 512], medical_box: [2500, 512], vintage_flashlight: [4500, 512], gothic_statue: [6000, 512], marble_bust_01: [4500, 512], vintage_crutches_01: [3000, 512], old_gas_mask: [5000, 512], wall_clock: [2500, 512], caged_hanging_light: [5000, 512],
};
const out = resolve(import.meta.dirname, '../public/models'), cache = process.argv[2] ?? join(gt, 'cache'), only = process.argv.slice(3); mkdirSync(out, { recursive: true });
const grab = async (url, to) => { if (existsSync(to)) return; mkdirSync(dirname(to), { recursive: true }); const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); writeFileSync(to, Buffer.from(await r.arrayBuffer())); };
async function one(name) {
  const [tris, size] = LIST[name], dir = join(cache, name), f = (await (await fetch('https://api.polyhaven.com/files/' + name)).json()).gltf['1k'].gltf, main = join(dir, name + '.gltf');
  await grab(f.url, main); await Promise.all(Object.entries(f.include).map(([p, v]) => grab(v.url, join(dir, p))));
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), d = await io.read(main);
  const count = () => d.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
  const before = count();
  await d.transform(F.dedup(), F.flatten(), F.join({ keepNamed: false }), F.weld(), F.simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, tris / before), error: 0.02 }), F.prune({ keepAttributes: false }));
  // Tangents are rebuilt in the shader.
  for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { p.setAttribute('TANGENT', null); p.setAttribute('TEXCOORD_1', null); }
  for (const t of d.getRoot().listTextures()) { const img = await sharp(Buffer.from(t.getImage())).resize(size, size, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer(); t.setImage(new Uint8Array(img)).setMimeType('image/jpeg'); }
  await d.transform(F.prune(), F.quantize({ quantizePosition: 14 }));
  const file = join(out, name + '.glb'); await io.write(file, d);
  console.log(name.padEnd(32), `${before} -> ${count()} tris, ${d.getRoot().listMaterials().length} materials, ${(statSync(file).size / 1024).toFixed(0)} KB`);
}
const names = only.length ? only : Object.keys(LIST);
for (let i = 0; i < names.length; i += 6) await Promise.all(names.slice(i, i + 6).map(n => one(n).catch(e => { console.error(n, e.message); process.exitCode = 1; })));
