import * as THREE from 'three';
import { Collision, Heightfield } from '../collision';
import { G, SceneryBuilder, terrainMesh } from '../builder';
import { bridge, fence, flowerPatch, grassTuft, greatGate, house, lanternString, pagoda, rock, roundTower, stairs, stall, statue, torii, tree, wallRing } from '../props';
import { drawMap, type Camp, type Interactable, type NpcSpawn, type Zone, type ZoneBuildOpts } from '../zone';
import { Rng, fbm, ridged } from '../../core/rng';
import { clamp, smoothstep } from '../../core/math';
import { waterMaterial, waterStrip, waterDisc } from '../sky';
import { ENEMIES } from '../../data/enemies';

const WALL_R = 118;
const tmpN = new THREE.Vector3();
const CLIFF_Z = -122;
const PLATEAU = 42;

function riverX(z: number) {
  return 168 + Math.sin(z * 0.018) * 16;
}

export function villageHeight(x: number, z: number): number {
  const d = Math.hypot(x, z);
  let h = fbm(x * 0.012, z * 0.012, 4, 7) * 2.5;
  // village basin: flatten
  const flat = 1 - smoothstep(WALL_R - 10, WALL_R + 25, d);
  h = h * (1 - flat * 0.85);
  // north cliff with a plateau (the Guardian Overlook)
  const cliff = smoothstep(CLIFF_Z, CLIFF_Z - 9, z) * (1 - smoothstep(150, 200, Math.abs(x)));
  const plateauNoise = fbm(x * 0.03, z * 0.03, 3, 3) * 1.5;
  h += cliff * (PLATEAU + plateauNoise + Math.max(0, (-z - 190) * 0.6));
  // outer mountains
  const m = smoothstep(250, 330, d);
  h += m * (25 + ridged(x * 0.006, z * 0.006, 5, 11) * 140);
  // stone ramp up the cliff (west side)
  const corridor = 1 - smoothstep(7, 11, Math.abs(x + 60));
  if (corridor > 0 && z < -96 && z > -175) {
    const ramp = clamp((-98 - z) / 62, 0, 1) * (PLATEAU + 1.5);
    h = h + (Math.max(h, ramp) - h) * corridor;
    if (z < -150) h = Math.max(h, PLATEAU * corridor + h * (1 - corridor));
  }
  // river channel east
  const rd = Math.abs(x - riverX(z));
  if (z > -110) h -= (1 - smoothstep(6, 16, rd)) * 4.5 * (1 - m);
  return h;
}

export function buildVillage(o: ZoneBuildOpts): Zone {
  const rng = new Rng(20261212);
  const res = o.quality === 'low' ? 120 : o.quality === 'medium' ? 160 : 200;
  const hf = new Heightfield(760, res, villageHeight);
  const col = new Collision(hf, 245);
  const group = new THREE.Group();
  const b = new SceneryBuilder();
  const night = o.night;
  const dens = o.quality === 'low' ? 0.5 : o.quality === 'medium' ? 0.8 : 1;

  // ---------------- terrain ----------------
  const terrain = terrainMesh(hf, (x, z, h, slope) => {
    if (slope > 0.45 || h > 60) return h > 110 ? '#e8edf2' : slope > 0.6 ? '#8d8f96' : '#9a9a8e';
    const d = Math.hypot(x, z);
    const rd = Math.abs(x - riverX(z));
    if (rd < 12 && z > -110) return '#c9b88a';
    // dirt paths: main street and ring road
    if ((Math.abs(x) < 4.5 && z > 10 && z < WALL_R + 40) || (Math.abs(d - 24) < 3 && d < 40)) return '#c8a77a';
    if (Math.abs(z - 30) < 3 && Math.abs(x) < 60) return '#c8a77a';
    if (h > 30) return '#6fae4f';
    return d < WALL_R ? '#7bbd56' : '#6aac4c';
  });
  group.add(terrain);

  // ---------------- river + pond ----------------
  const wm = waterMaterial(0x2a7fc4, 0x58c0e8);
  for (let z = -110; z < 330; z += 40) {
    const s = waterStrip(46, 22, wm);
    const x0 = riverX(z), x1 = riverX(z + 40);
    s.position.set((x0 + x1) / 2, -2.6, z + 20);
    s.rotation.z = Math.PI / 2 + Math.atan2(x1 - x0, 40);
    group.add(s);
    col.addWater({ x: (x0 + x1) / 2, z: z + 20, r: 8, rz: 22, level: -2.6 });
  }
  const pond = waterDisc(16, 11, wm);
  pond.position.set(-62, 0.05, -78);
  group.add(pond);
  col.addWater({ x: -62, z: -78, r: 16, rz: 11, level: 0.05 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    rock(b, col, -62 + Math.cos(a) * 16.5, -78 + Math.sin(a) * 11.5, 0.9 + rng.next() * 0.6, '#9a9a9e', rng, false);
  }
  bridge(b, col, riverX(60), 60, 26, Math.PI / 2 + 0.25, 5, 1.2);
  bridge(b, col, riverX(-60), -60, 26, Math.PI / 2 - 0.3, 5, 1.2);

  // ---------------- village wall + gate ----------------
  const gateA = Math.PI / 2;
  wallRing(b, col, 0, 0, WALL_R, 7, 2.2, '#5c8f86', [[gateA - 0.075, gateA + 0.075], [Math.PI * 1.08, Math.PI * 1.92]]);
  greatGate(b, col, group, 0, WALL_R, 0, 14, 13);
  const gatePos = new THREE.Vector3(0, 0, WALL_R - 8);

  // ---------------- main street ----------------
  const roofs = ['#3e8c7a', '#c8452f', '#e07a3a', '#3f6fb2', '#d8b04a', '#7a5ab0'];
  const walls = ['#f2ead8', '#e8dcc0', '#dfe6e8', '#f0e0c8', '#e6efe2'];
  for (let i = 0; i < 9; i++) {
    const z = 100 - i * 9.5;
    for (const s of [-1, 1]) {
      if (rng.next() < 0.12) continue;
      const w = 6 + rng.next() * 2.5, d = 6 + rng.next() * 2;
      house(b, col, s * (9 + w / 2), z, { w, d, h: 3.2 * rng.int(1, 3), rot: s > 0 ? -Math.PI / 2 : Math.PI / 2, wall: rng.pick(walls), roof: rng.pick(roofs), tank: rng.chance(0.5), awning: rng.chance(0.6) ? rng.pick(['#c8452f', '#3e8c7a', '#e8a33a', '#3f6fb2']) : undefined, glowWindows: night, style: rng.chance(0.3) ? 'curved' : 'flat' });
    }
    if (i % 2 === 0) lanternString(b, new THREE.Vector3(-8.5, 6.5, z), new THREE.Vector3(8.5, 6.5, z), 9, night ? '#ffb347' : '#ff7a4a', 0.9);
  }

  // ---------------- central plaza ----------------
  b.add(G.cyl20, '#d8cfbf', [0, col.terrain(0, 0) + 0.05, 0], [0, 0, 0], [16, 0.25, 16]);
  // sacred purple tree
  const ty = col.terrain(0, 0);
  b.add(G.cyl6, '#5a3a2a', [0, ty + 3, 0], [0, 0, 0], [1.1, 6, 1.1]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.add(G.cyl6, '#5a3a2a', [Math.cos(a) * 1.6, ty + 5.5, Math.sin(a) * 1.6], [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8], [0.35, 3.5, 0.35]);
    b.add(G.ico, i % 2 ? '#a24bd6' : '#c064e8', [Math.cos(a) * 4, ty + 9 + (i % 3) * 0.8, Math.sin(a) * 4], [i, i, 0], [3.6, 2.8, 3.6], false, 0.2);
  }
  b.add(G.ico, '#b257e0', [0, ty + 11, 0], [0, 0, 0], [4.8, 3.6, 4.8], false, 0.2);
  b.add(G.torus, '#e8e2d4', [0, ty + 1.2, 0], [Math.PI / 2, 0, 0], [1.6, 1.6, 6]);
  col.addCircle({ x: 0, z: 0, r: 1.4, minY: ty - 1, maxY: ty + 7, top: false });
  col.addCircle({ x: 0, z: 0, r: 7, minY: ty + 11.4, maxY: ty + 12.2, top: true });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    statue(b, col, Math.cos(a) * 15, Math.sin(a) * 15, 0.35);
  }

  // ---------------- Mentor Hall (pagoda) & civic buildings ----------------
  const pagodaTop = pagoda(b, col, 0, -48, 5, 11, '#f2ead8', '#c8452f');
  stairs(b, col, 0, -36.5, Math.PI, 4, 0.3, 1, 8);
  roundTower(b, col, 34, -52, 7, 9, ['#c8452f', '#b03a28'], 'flat', '#e8d2b0');
  roundTower(b, col, 46, -40, 5.5, 7, ['#c8452f', '#b03a28'], 'flat', '#e8d2b0');
  roundTower(b, col, 26, -70, 5, 6, ['#c8452f'], 'flat', '#e8d2b0');
  const blueTop = roundTower(b, col, -34, -54, 4.5, 26, ['#e8eef2', '#3f6fb2', '#e8eef2', '#3f6fb2', '#e8eef2'], 'cone', '#2f5fa8');
  roundTower(b, col, -52, -30, 6, 10, ['#e8eef2', '#7ab0c8'], 'dome', '#5a9ab8');
  roundTower(b, col, 60, 22, 4, 12, ['#3e8c7a', '#e8e2d4', '#3e8c7a'], 'dome', '#3e8c7a');

  // ---------------- residential ring ----------------
  const avoid = (x: number, z: number) =>
    Math.hypot(x, z) < 30 || Math.abs(x) < 18 && z > 0 || Math.hypot(x - 72, z + 8) < 30 || Math.hypot(x + 30, z - 42) < 20 || Math.hypot(x - 36, z - 38) < 16 || Math.hypot(x + 62, z + 78) < 22 || Math.hypot(x, z + 48) < 16 || Math.hypot(x - 36, z + 52) < 20 || Math.hypot(x + 36, z + 54) < 9 || Math.hypot(x + 52, z + 30) < 10 || Math.hypot(x - 60, z - 22) < 7 || (Math.abs(x + 60) < 8 && z < -95);
  const placed: [number, number, number][] = [];
  for (let k = 0; k < 220; k++) {
    const a = rng.next() * Math.PI * 2;
    const r = 34 + rng.next() * (WALL_R - 44);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z < CLIFF_Z + 14 || avoid(x, z)) continue;
    const w = 5 + rng.next() * 4, d = 5 + rng.next() * 4;
    let ok = true;
    for (const [px, pz, pr] of placed) if (Math.hypot(px - x, pz - z) < pr + Math.max(w, d) * 0.75 + 1.5) { ok = false; break; }
    if (!ok) continue;
    placed.push([x, z, Math.max(w, d) * 0.75]);
    const rot = Math.round((-a + Math.PI / 2) / (Math.PI / 2)) * (Math.PI / 2);
    house(b, col, x, z, { w, d, h: 3.2 * rng.int(1, 3), rot, wall: rng.pick(walls), roof: rng.pick(roofs), tank: rng.chance(0.4), glowWindows: night, style: rng.chance(0.25) ? 'curved' : rng.chance(0.15) ? 'gable' : 'flat' });
    if (placed.length > 70 * dens + 20) break;
  }

  // ---------------- market square ----------------
  const marketPos = new THREE.Vector3(-30, 0, 42);
  const goods = ['#ff7a4a', '#ffd23f', '#4fe08a', '#c8452f', '#f2e6c8'];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    stall(b, col, marketPos.x + Math.cos(a) * 11, marketPos.z + Math.sin(a) * 11, -a - Math.PI / 2, rng.pick(['#c8452f', '#3e8c7a', '#e8a33a', '#3f6fb2']), goods.slice(0, 3 + (i % 3)));
  }
  lanternString(b, new THREE.Vector3(-41, 5, 42), new THREE.Vector3(-19, 5, 42), 8, night ? '#ffb347' : '#ff7a4a', 0.8);
  lanternString(b, new THREE.Vector3(-30, 5, 31), new THREE.Vector3(-30, 5, 53), 8, night ? '#ffb347' : '#ff7a4a', 0.8);

  // ---------------- forge ----------------
  const forgePos = new THREE.Vector3(36, 0, 38);
  {
    const y = col.terrain(36, 38);
    b.add(G.box, '#8d8a86', [36, y + 0.2, 38], [0, 0, 0], [12, 0.4, 9]);
    b.add(G.box, '#6b4a32', [36, y + 3.5, 33.8], [0, 0, 0], [12, 6.6, 0.6]);
    b.add(G.box, '#6b4a32', [30.3, y + 3.5, 38], [0, 0, 0], [0.6, 6.6, 9]);
    b.add(G.box, '#6b4a32', [41.7, y + 3.5, 38], [0, 0, 0], [0.6, 6.6, 9]);
    b.add(G.prism, '#3a3a44', [36, y + 6.8, 38], [0, 0, 0], [13, 2.6, 10.5]);
    b.add(G.box, '#7d7a76', [36, y + 2, 35.2], [0, 0, 0], [3.4, 4, 2]);
    b.add(G.box, '#ff6a2a', [36, y + 1.6, 36.25], [0, 0, 0], [1.6, 1.2, 0.1], true);
    b.add(G.box, '#5a5a62', [36, y + 9, 35], [0, 0, 0], [1.2, 5, 1.2]);
    b.add(G.box, '#3a3a40', [38.5, y + 0.9, 40.5], [0, 0, 0], [1.2, 0.5, 0.6]);
    b.add(G.box, '#2a2a30', [38.5, y + 0.45, 40.5], [0, 0, 0], [0.5, 0.9, 0.4]);
    b.add(G.cyl, '#5a8ab0', [32.5, y + 0.6, 41], [0, 0, 0], [0.7, 1.2, 0.7]);
    b.add(G.box, '#8a5a34', [34, y + 0.8, 41.5], [0, 0, 0], [2.4, 0.15, 1.1]);
    col.addBoxAt(36, 33.8, 12, 0.6, y - 1, y + 6.8, 0, true);
    col.addBoxAt(30.3, 38, 0.6, 9, y - 1, y + 6.8, 0, true);
    col.addBoxAt(41.7, 38, 0.6, 9, y - 1, y + 6.8, 0, true);
    col.addBoxAt(36, 38, 13, 10.5, y + 6.6, y + 7.2, 0, true);
    col.addBoxAt(36, 35.2, 3.4, 2, y - 1, y + 4, 0, true);
  }

  // ---------------- training grounds ----------------
  const tg = new THREE.Vector3(72, 0, -8);
  {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (Math.abs(((a + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.32) continue; // opening to the west (towards the plaza)
      const x = tg.x + Math.cos(a) * 24, z = tg.z + Math.sin(a) * 24;
      const y = col.terrain(x, z);
      b.add(G.box, '#4f6f78', [x, y + 2.4, z], [0, -a + Math.PI / 2, 0], [6.2, 4.8, 1], false, 0.06);
      col.addBoxAt(x, z, 5.5, 1, y - 1, y + 4.8, -a + Math.PI / 2, true);
    }
    for (let i = 0; i < 7; i++) rock(b, col, tg.x + rng.range(-16, 16), tg.z + rng.range(-16, 16), 0.8 + rng.next() * 1.4, '#a8acb4', rng);
    tree(b, col, tg.x + 10, tg.z - 12, 1.3, 'round', '#4aa83c', rng);
    tree(b, col, tg.x - 4, tg.z + 15, 1.1, 'round', '#5cb848', rng);
    // log posts
    for (let i = 0; i < 3; i++) {
      const x = tg.x + 8 + i * 3, z = tg.z + 8;
      b.add(G.cyl6, '#8a6a44', [x, col.terrain(x, z) + 0.9, z], [0, 0, 0], [0.3, 1.8, 0.3]);
      col.addCircle({ x, z, r: 0.35, minY: -5, maxY: col.terrain(x, z) + 1.8, top: true });
    }
  }

  // ---------------- cliff: stairway + Guardian Overlook ----------------
  for (let z = -100; z > -162; z -= 1.1) {
    const y = col.terrain(-60, z);
    b.add(G.box, '#a8a49a', [-60, y - 0.25, z], [0, 0, 0], [10, 0.7, 1.15], false, 0.05);
  }
  for (const sx of [-65.5, -54.5]) for (let z = -102; z > -160; z -= 8) {
    const y = col.terrain(sx, z);
    b.add(G.box, '#d8352a', [sx, Math.max(y, col.terrain(-60, z)) + 0.9, z], [0, 0, 0], [0.3, 1.8, 0.3]);
    b.add(G.sphere, night ? '#ffb347' : '#ff7a4a', [sx, Math.max(y, col.terrain(-60, z)) + 2.0, z], [0, 0, 0], 0.3, true);
  }
  const ovY = col.terrain(0, -148);
  const overlook = new THREE.Vector3(0, ovY, -142);
  b.add(G.box, '#d8d2c4', [0, ovY + 0.1, -145], [0, 0, 0], [46, 0.5, 26]);
  col.addBoxAt(0, -145, 46, 26, ovY - 3, ovY + 0.35, 0, true);
  for (let i = 0; i < 23; i++) {
    const x = -22 + i * 2;
    b.add(G.box, '#3a3a44', [x, ovY + 1.0, -132.2], [0, 0, 0], [0.12, 1.4, 0.12]);
  }
  b.add(G.box, '#3a3a44', [0, ovY + 1.7, -132.2], [0, 0, 0], [46, 0.12, 0.12]);
  col.addBoxAt(0, -132.2, 46, 0.4, ovY, ovY + 1.8, 0, false);
  for (const s of [-1, 1]) {
    b.add(G.box, '#4f7a78', [s * 16, ovY + 15, -152], [0, 0, s * 0.03], [4.2, 30, 4.2], false, 0.05);
    col.addBoxAt(s * 16, -152, 4.4, 4.4, ovY - 1, ovY + 30, 0, true);
  }
  torii(b, col, 0, -156, 0, 1.6);

  // ---------------- travel shrines ----------------
  torii(b, col, 14, 102, Math.PI / 2, 0.8, '#8a5ad8');
  const travelGate = new THREE.Vector3(14, col.terrain(14, 102), 102);

  // ---------------- forest, meadows and rocks outside the wall ----------------
  const treeColors = ['#4aa83c', '#5cb848', '#3f9a3a', '#6cc04e'];
  const accentTrees = ['#e88a3a', '#ff9fc4', '#b257e0', '#d8453a'];
  const nTrees = Math.round(520 * dens);
  for (let i = 0; i < nTrees; i++) {
    const a = rng.next() * Math.PI * 2;
    const r = WALL_R + 8 + rng.next() * 130;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x - riverX(z)) < 15) continue;
    if (Math.abs(x) < 10 && z > WALL_R) continue; // road from gate
    if (Math.hypot(x + 170, z - 60) < 18) continue; // bandit camp clearing
    const h = col.terrain(x, z);
    if (h > 55 || hf.normalAt(x, z, tmpN).y < 0.8) continue;
    const accent = rng.chance(0.16);
    tree(b, col, x, z, 0.9 + rng.next() * 0.9, rng.chance(0.18) ? 'pine' : 'round', accent ? rng.pick(accentTrees) : rng.pick(treeColors), rng);
  }
  // trees inside the village
  for (let i = 0; i < 60 * dens; i++) {
    const a = rng.next() * Math.PI * 2;
    const r = 26 + rng.next() * (WALL_R - 32);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z < CLIFF_Z + 8 || avoid(x, z)) continue;
    let ok = true;
    for (const [px, pz, pr] of placed) if (Math.hypot(px - x, pz - z) < pr + 2.5) { ok = false; break; }
    if (!ok) continue;
    tree(b, col, x, z, 0.8 + rng.next() * 0.5, rng.chance(0.35) ? 'blossom' : 'round', rng.chance(0.45) ? rng.pick(accentTrees) : rng.pick(treeColors), rng);
  }
  // trees on the plateau
  for (let i = 0; i < 70 * dens; i++) {
    const x = rng.range(-150, 150), z = rng.range(-235, -165);
    if (Math.abs(x) < 30 && z > -170) continue;
    if (hf.normalAt(x, z, tmpN).y < 0.8) continue;
    tree(b, col, x, z, 1 + rng.next() * 0.6, rng.chance(0.4) ? 'pine' : 'round', rng.chance(0.3) ? rng.pick(accentTrees) : rng.pick(treeColors), rng);
  }
  for (let i = 0; i < 90 * dens; i++) {
    const a = rng.next() * Math.PI * 2, r = 20 + rng.next() * 210;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (avoid(x, z) && r < WALL_R) continue;
    grassTuft(b, col, x, z, '#4f9a3a', 1 + rng.next());
    if (rng.chance(0.3)) flowerPatch(b, col, x, z, rng.pick(['#ff9fc4', '#ffd23f', '#ffffff', '#b257e0']), rng);
  }
  for (let i = 0; i < 40 * dens; i++) {
    const a = rng.next() * Math.PI * 2, r = WALL_R + 10 + rng.next() * 120;
    rock(b, col, Math.cos(a) * r, Math.sin(a) * r, 0.6 + rng.next() * 1.8, '#9a9a9e', rng);
  }
  // bandit camp (west)
  const campW = new THREE.Vector3(-170, 0, 60);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const x = campW.x + Math.cos(a) * 9, z = campW.z + Math.sin(a) * 9;
    const y = col.terrain(x, z);
    b.add(G.cone4, '#7a4a3a', [x, y + 1.4, z], [0, a, 0], [2.4, 2.8, 2.4]);
    col.addCircle({ x, z, r: 1.9, minY: y - 1, maxY: y + 2.6, top: false });
  }
  fence(b, col, campW.x - 14, campW.z - 14, campW.x + 14, campW.z - 14, '#6b4a32', 2.2);

  // ---------------- interactables ----------------
  const interactables: Interactable[] = [];
  const I = (id: string, kind: Interactable['kind'], p: THREE.Vector3, label: string, radius = 3, data?: Record<string, unknown>) => {
    const v = p.clone();
    v.y = col.groundAt(v.x, v.z, Math.max(v.y, col.terrain(v.x, v.z)) + 1.5, 0);
    interactables.push({ id, kind, pos: v, radius, label, data });
  };
  I('forge', 'forge', new THREE.Vector3(36, 0, 37), 'Craft & Forge', 3.5);
  I('market', 'market', new THREE.Vector3(-30, 0, 42), 'Marketplace', 4);
  I('board', 'board', new THREE.Vector3(9, 0, 14), 'Bounty Board', 3);
  I('travel_village', 'travel', travelGate, 'Travel Shrine', 3.5);
  I('travel_overlook', 'travel', new THREE.Vector3(0, ovY, -150), 'Travel Shrine', 3.5);
  // bounty board mesh
  {
    const y = col.terrain(9, 14);
    b.add(G.box, '#6b4a32', [9, y + 1.6, 14], [0, 0.4, 0], [2.6, 1.8, 0.2]);
    b.add(G.box, '#f2e6c8', [9.05, y + 1.7, 14.12], [0, 0.4, 0], [2.2, 1.4, 0.05]);
    for (const dx of [-1.2, 1.2]) b.add(G.box, '#5a3a22', [9 + dx * Math.cos(0.4), y + 1.1, 14 - dx * Math.sin(0.4)], [0, 0.4, 0], [0.15, 2.4, 0.15]);
    col.addBoxAt(9, 14, 2.6, 0.4, y - 1, y + 2.5, 0.4, false);
  }
  // ore rocks outside the wall
  const ores = [[-20, 140], [26, 146], [-48, 132], [70, 112], [-96, 84], [-128, 20], [118, 70], [-140, 96]];
  ores.forEach(([x, z], i) => I('ore_' + i, 'ore', new THREE.Vector3(x, 0, z), 'Mine Iron Ore', 2.6));
  // spirit shards
  const shards: [number, number, number][] = [[0, pagodaTop + 1.5, -48], [-34, blueTop + 8, -54], [16, ovY + 31, -152], [72, col.terrain(72, -30) + 1, -30], [0, col.terrain(0, 0) + 13.5, 0]];
  shards.forEach(([x, y, z], i) => interactables.push({ id: 'shard_village_' + i, kind: 'shard', pos: new THREE.Vector3(x, y, z), radius: 2.2, label: 'Spirit Shard' }));

  // ---------------- NPCs ----------------
  const npcs: NpcSpawn[] = [
    { id: 'mentor', name: 'Mentor', title: '', look: ENEMIES.guard.look, weapon: 'katana', pos: new THREE.Vector3(66, col.terrain(66, -8), -8), yaw: -Math.PI / 2 },
    { id: 'captain', name: 'Captain Hoshi', title: 'Gate Watch', look: { ...ENEMIES.guard.look, hairStyle: 3, hairColor: '#4a2d1c', accent: '#ffd23f', coat: true }, weapon: 'staff', pos: new THREE.Vector3(6, col.terrain(6, 104), 104), yaw: Math.PI },
    { id: 'smith', name: 'Smith Tetsu', title: 'Forge Master', look: { ...ENEMIES.guard.look, build: 2, hairStyle: 3, hairColor: '#8a8a8a', skin: '#c99a75', outfit: '#5a3a22', outfit2: '#3a3a44', accent: '#ff7a2a', headband: true, mask: 'none' }, weapon: 'none', pos: new THREE.Vector3(36, col.terrain(36, 39), 39.5), yaw: 0 },
    { id: 'merchant', name: 'Ofuku', title: 'Marketplace', look: { ...ENEMIES.guard.look, build: 0, hairStyle: 1, hairColor: '#2c3b6e', skin: '#ffe0c7', outfit: '#c8452f', outfit2: '#f2e6c8', accent: '#ffd23f', headband: false, mask: 'none', scarf: true }, weapon: 'none', pos: new THREE.Vector3(-30, col.terrain(-30, 42), 42), yaw: Math.PI / 2 },
    { id: 'villager1', name: 'Villager', title: '', look: { ...ENEMIES.guard.look, hairStyle: 2, hairColor: '#8a5a2b', outfit: '#3f6fb2', outfit2: '#e8dcc0', headband: false }, weapon: 'none', pos: new THREE.Vector3(-6, 0, 60), yaw: 0, wander: 14 },
    { id: 'villager2', name: 'Villager', title: '', look: { ...ENEMIES.guard.look, build: 0, hairStyle: 4, hairColor: '#ff7aa8', outfit: '#e8dcc0', outfit2: '#7a5ab0', headband: false, scarf: true }, weapon: 'none', pos: new THREE.Vector3(18, 0, -18), yaw: 0, wander: 16 },
    { id: 'villager3', name: 'Academy Student', title: '', look: { ...ENEMIES.guard.look, hairStyle: 0, hairColor: '#d9a520', outfit: '#ff6a2a', outfit2: '#26324d', headband: true }, weapon: 'kunai', pos: new THREE.Vector3(-20, 0, -20), yaw: 0, wander: 18 },
  ];

  // ---------------- enemy camps ----------------
  const camps: Camp[] = [
    { id: 'tg_dummies', pos: tg.clone().add(new THREE.Vector3(-2, 0, -4)), radius: 7, types: ['dummy'], count: 4, level: [1, 1], respawn: 6 },
    { id: 'tg_sparring', pos: tg.clone().add(new THREE.Vector3(5, 0, 3)), radius: 1.5, types: ['sparring'], count: 1, level: [2, 2], respawn: 6, event: 'sparring' },
    { id: 'west_camp', pos: campW, radius: 12, types: ['bandit', 'bandit', 'thrower'], count: 5, level: [2, 4], respawn: 30 },
    { id: 'east_river', pos: new THREE.Vector3(130, 0, -20), radius: 16, types: ['bandit', 'thrower'], count: 4, level: [3, 5], respawn: 35 },
    { id: 'north_ridge', pos: new THREE.Vector3(-95, 0, -190), radius: 18, types: ['bandit', 'thrower', 'brute'], count: 5, level: [5, 7], respawn: 40 },
    { id: 'south_road', pos: new THREE.Vector3(40, 0, 190), radius: 18, types: ['bandit', 'brute', 'thrower'], count: 5, level: [4, 6], respawn: 40 },
    { id: 'siege', pos: new THREE.Vector3(0, 0, WALL_R + 18), radius: 16, types: ['bandit', 'bandit', 'thrower', 'brute'], count: 6, level: [2, 3], respawn: 4, event: 'siege' },
  ];

  // ---------------- map ----------------
  const map = drawMap(256, 520, (x, z) => {
    const h = hf.heightAt(x, z);
    if (Math.abs(x - riverX(z)) < 8 && z > -110) return '#3a8fd0';
    if (Math.hypot((x + 62) / 16, (z + 78) / 11) < 1) return '#3a8fd0';
    if (h > 60) return '#9aa0a6';
    if (h > 30) return '#5f9a48';
    return Math.hypot(x, z) < WALL_R ? '#82b860' : '#5f9e48';
  }, (g, toPx) => {
    g.fillStyle = 'rgba(70,70,80,0.75)';
    for (const bx of col.boxes) {
      if (bx.maxY - bx.minY < 2.5 || bx.maxX - bx.minX > 40) continue;
      const [x0, y0] = toPx(bx.minX, bx.minZ), [x1, y1] = toPx(bx.maxX, bx.maxZ);
      g.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
    }
    g.strokeStyle = '#2f5a55';
    g.lineWidth = 2;
    const [cx, cy] = toPx(0, 0);
    g.beginPath();
    g.arc(cx, cy, (WALL_R / 520) * 256, 0.3, Math.PI - 0.3 + Math.PI * 0.6);
    g.stroke();
  });

  b.build(group, o.shadows);

  const zone: Zone = {
    id: 'village',
    name: 'Sakuramori',
    subtitle: night ? 'The village under a burning sky' : 'Village of the Blossom Forest',
    levelRange: [1, 7],
    group,
    collision: col,
    sky: night
      ? { top: 0x0b1030, horizon: 0x2a2450, bottom: 0x0a0a18, fog: 0x1a1838, fogNear: 60, fogFar: 520, sun: 0x9fb4ff, sunIntensity: 0.55, hemiSky: 0x5a6aa8, hemiGround: 0x1a1a2a, hemiIntensity: 0.8, sunDir: new THREE.Vector3(-0.4, 0.5, -0.6).normalize(), stars: true, moon: true, clouds: 10 }
      : { top: 0x3f8ae0, horizon: 0xbfe2ff, bottom: 0x8fb070, fog: 0xc6e2f6, fogNear: 120, fogFar: 680, sun: 0xfff2d8, sunIntensity: 2.2, hemiSky: 0xcfe8ff, hemiGround: 0x5a7a40, hemiIntensity: 1.25, sunDir: new THREE.Vector3(0.45, 0.8, 0.35).normalize(), clouds: 18 },
    weather: night ? 'embers' : 'petals',
    spawn: new THREE.Vector3(0, 0, 70),
    spawnYaw: Math.PI,
    pois: { gate: gatePos, training: tg, overlook, plaza: new THREE.Vector3(0, ty, 0), market: marketPos, forge: forgePos, travel: travelGate },
    npcs,
    camps,
    interactables,
    map,
    mapScale: 520,
    mood: night ? 'night' : 'village',
    fires: [new THREE.Vector3(36, col.terrain(36, 37) + 1.6, 36.4)],
    update(dt, t) {
      (wm.uniforms.uTime.value as number) = t;
      void dt;
    },
    dispose() {
      group.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    },
  };
  void clamp;
  return zone;
}
