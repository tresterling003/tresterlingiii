import * as THREE from 'three';
import { Collision, Heightfield } from '../collision';
import { G, SceneryBuilder, terrainMesh } from '../builder';
import { bridge, flowerPatch, grassTuft, house, lanternString, rock, torii, tree } from '../props';
import { drawMap, type Camp, type Interactable, type NpcSpawn, type Zone, type ZoneBuildOpts } from '../zone';
import { Rng, fbm, ridged } from '../../core/rng';
import { smoothstep } from '../../core/math';
import { waterDisc, waterMaterial, waterfall } from '../sky';
import { ENEMIES } from '../../data/enemies';

const LAKE_R = 62;
const BOWL = 112;

export function fallsHeight(x: number, z: number): number {
  const d = Math.hypot(x, z * 1.05);
  let h = fbm(x * 0.015, z * 0.015, 3, 31) * 2;
  // lake bed
  h -= (1 - smoothstep(LAKE_R - 12, LAKE_R + 4, d)) * 7;
  // cliff bowl; open to the south (entrance valley)
  const south = smoothstep(0.55, 0.85, z / Math.max(1, d)) * (1 - smoothstep(BOWL + 80, BOWL + 140, d));
  const wall = smoothstep(BOWL - 18, BOWL, d) * (1 - south);
  h += wall * (34 + ridged(x * 0.012, z * 0.012, 4, 8) * 26);
  // outer mountains
  h += smoothstep(220, 300, d) * (40 + ridged(x * 0.006, z * 0.006, 4, 2) * 120);
  return h;
}

export function buildFalls(o: ZoneBuildOpts): Zone {
  const rng = new Rng(4242);
  const res = o.quality === 'low' ? 110 : o.quality === 'medium' ? 150 : 180;
  const hf = new Heightfield(640, res, fallsHeight);
  const col = new Collision(hf, 215);
  const group = new THREE.Group();
  const b = new SceneryBuilder();
  const dens = o.quality === 'low' ? 0.55 : o.quality === 'medium' ? 0.8 : 1;
  const tmpN = new THREE.Vector3();

  group.add(terrainMesh(hf, (x, z, h, slope) => {
    if (slope > 0.42) return h > 70 ? '#dfe8f0' : '#7d8a96';
    const d = Math.hypot(x, z * 1.05);
    if (d < LAKE_R + 2 && h < 0.5) return '#b8b090';
    if (h > 25) return '#3f8a56';
    return '#4f9a5a';
  }));

  // the lake
  const wm = waterMaterial(0x14508c, 0x3fa0d8, 0xe8f8ff);
  const lake = waterDisc(LAKE_R + 2, (LAKE_R + 2) / 1.05, wm);
  lake.position.y = 0;
  group.add(lake);
  col.addWater({ x: 0, z: 0, r: LAKE_R + 1, rz: (LAKE_R + 1) / 1.05, level: 0 });

  // waterfalls pouring from the north cliff
  const falls: { update: (dt: number) => void }[] = [];
  const fallSpots: [number, number, number, number][] = [[0, -BOWL + 14, 26, 44], [-46, -BOWL + 22, 10, 38], [48, -BOWL + 24, 12, 40], [-80, -60, 8, 34]];
  for (const [x, z, w, h] of fallSpots) {
    const f = waterfall(w, h);
    f.mesh.position.set(x, h / 2 - 1, z);
    f.mesh.lookAt(0, h / 2 - 1, 0);
    group.add(f.mesh);
    falls.push(f);
  }
  // meditation ledge behind the great waterfall
  const ledge = new THREE.Vector3(0, 7, -BOWL + 8.5);
  b.add(G.box, '#6a7884', [0, 6.5, -BOWL + 9], [0, 0, 0], [16, 1.2, 7], false, 0.08);
  col.addBoxAt(0, -BOWL + 9, 16, 7, -10, 7.1, 0, true);
  for (let i = 0; i < 6; i++) {
    const z = -BOWL + 26 - i * 2.4, x = -12 + i * 2.2;
    b.add(G.cyl20, '#7a8894', [x, i * 1.15 + 0.4, z], [0, 0, 0], [1.4, 1.4, 1.4]);
    col.addCircle({ x, z, r: 1.4, minY: -10, maxY: i * 1.15 + 1.1, top: true });
  }
  // stepping-stone islands & rocks
  for (let i = 0; i < 16; i++) {
    const a = rng.next() * Math.PI * 2, r = 8 + rng.next() * (LAKE_R - 14);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = 1.2 + rng.next() * 2.2;
    b.add(G.dodeca, '#8a96a2', [x, 0.2, z], [rng.next(), rng.next(), 0], [s * 1.3, s * 0.6, s], false, 0.1);
    col.addCircle({ x, z, r: s * 1.1, minY: -6, maxY: 0.2 + s * 0.55, top: true });
  }
  // shoreline rocks
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + rng.next() * 0.1;
    rock(b, col, Math.cos(a) * (LAKE_R + 1 + rng.next() * 4), (Math.sin(a) * (LAKE_R + 1 + rng.next() * 4)) / 1.05, 0.8 + rng.next() * 1.6, '#8a96a2', rng, rng.chance(0.5));
  }
  // hermit hut on the south shore + shrine
  const hut = new THREE.Vector3(18, 0, LAKE_R + 16);
  house(b, col, hut.x, hut.z, { w: 7, d: 6, h: 3.2, wall: '#8a6a44', roof: '#3a4a3a', style: 'curved', windows: true, glowWindows: true, rot: Math.PI });
  torii(b, col, 0, LAKE_R + 8, 0, 1.2);
  lanternString(b, new THREE.Vector3(-14, 4, LAKE_R + 22), new THREE.Vector3(14, 4, LAKE_R + 22), 8, '#ffb347', 0.8);
  bridge(b, col, -36, 50, 18, 0.6, 4, 0.8);
  torii(b, col, -22, LAKE_R + 40, Math.PI / 2, 0.8, '#8a5ad8');

  // forest around and on top of the bowl
  for (let i = 0; i < 380 * dens; i++) {
    const a = rng.next() * Math.PI * 2, r = LAKE_R + 8 + rng.next() * 150;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (hf.normalAt(x, z, tmpN).y < 0.8) continue;
    if (Math.abs(x) < 9 && z > LAKE_R) continue;
    if (Math.hypot(x - hut.x, z - hut.z) < 9) continue;
    const kinds = ['#2f7a4a', '#3f8a56', '#4a9a5a', '#2a6a5a'];
    tree(b, col, x, z, 0.9 + rng.next() * 0.9, rng.chance(0.45) ? 'pine' : rng.chance(0.2) ? 'willow' : 'round', rng.chance(0.1) ? rng.pick(['#e88a3a', '#d8453a', '#ff9fc4']) : rng.pick(kinds), rng);
  }
  for (let i = 0; i < 80 * dens; i++) {
    const a = rng.next() * Math.PI * 2, r = LAKE_R + 4 + rng.next() * 60;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    grassTuft(b, col, x, z, '#3f8a46', 1.2);
    if (rng.chance(0.25)) flowerPatch(b, col, x, z, rng.pick(['#bfe8ff', '#ffffff', '#b257e0']), rng);
  }

  const interactables: Interactable[] = [];
  const I = (id: string, kind: Interactable['kind'], p: THREE.Vector3, label: string, radius = 3) => {
    p.y = col.groundAt(p.x, p.z, Math.max(p.y, col.terrain(p.x, p.z)) + 1.5, 0);
    interactables.push({ id, kind, pos: p, radius, label });
  };
  I('meditate', 'meditate', ledge.clone(), 'Meditate', 3.2);
  I('travel_falls', 'travel', new THREE.Vector3(-22, 0, LAKE_R + 40), 'Travel Shrine', 3.5);
  const shardSpots = [
    new THREE.Vector3(0, 7.8, -BOWL + 7),
    new THREE.Vector3(-46, col.terrain(-46, -BOWL - 4) + 1.2, -BOWL - 4),
    new THREE.Vector3(30, 1.5, -10),
    new THREE.Vector3(hut.x, col.terrain(hut.x, hut.z) + 6.2, hut.z),
    new THREE.Vector3(-80, col.terrain(-80, -70) + 1, -70),
  ];
  shardSpots.forEach((p, i) => interactables.push({ id: 'shard_falls_' + i, kind: 'shard', pos: p, radius: 2.2, label: 'Spirit Shard' }));

  const npcs: NpcSpawn[] = [
    { id: 'hermit', name: 'Old Kawa', title: 'Hermit of the Falls', look: { ...ENEMIES.ronin.look, build: 0, hairStyle: 4, hairColor: '#e8e8f0', skin: '#e0ac85', outfit: '#3a4a5a', outfit2: '#d8d2c4', accent: '#3fb2ff', headband: false, coat: true }, weapon: 'staff', pos: new THREE.Vector3(10, 0, LAKE_R + 12), yaw: Math.PI, idle: 'meditate' },
  ];
  for (const n of npcs) n.pos.y = col.terrain(n.pos.x, n.pos.z);

  const camps: Camp[] = [
    { id: 'east_shore', pos: new THREE.Vector3(66, 0, 14), radius: 14, types: ['ronin', 'ronin', 'wraith'], count: 5, level: [13, 16], respawn: 30 },
    { id: 'west_shore', pos: new THREE.Vector3(-64, 0, 20), radius: 14, types: ['ronin', 'wraith'], count: 5, level: [14, 17], respawn: 30 },
    { id: 'lake', pos: new THREE.Vector3(10, 0, 20), radius: 20, types: ['wraith'], count: 3, level: [15, 18], respawn: 35 },
    { id: 'valley', pos: new THREE.Vector3(0, 0, 150), radius: 20, types: ['ronin', 'wraith'], count: 4, level: [13, 15], respawn: 35 },
  ];

  const map = drawMap(256, 440, (x, z) => {
    const d = Math.hypot(x, z * 1.05);
    if (d < LAKE_R + 1) return '#2a70b0';
    const h = hf.heightAt(x, z);
    if (h > 25) return '#2f6a46';
    return '#4f9a5a';
  });

  b.build(group, o.shadows);
  return {
    id: 'falls',
    name: 'Mirror Falls',
    subtitle: 'Where the lake remembers',
    levelRange: [13, 19],
    group,
    collision: col,
    sky: { top: 0x2a58b0, horizon: 0x9ad0f0, bottom: 0x2a4a5a, fog: 0x8ab8d8, fogNear: 70, fogFar: 480, sun: 0xe8f0ff, sunIntensity: 1.7, hemiSky: 0xbfe0ff, hemiGround: 0x2a5a4a, hemiIntensity: 1.25, sunDir: new THREE.Vector3(0.2, 0.6, 0.7).normalize(), clouds: 16 },
    weather: 'mist',
    spawn: new THREE.Vector3(0, 0, LAKE_R + 30),
    spawnYaw: Math.PI,
    pois: { meditate: ledge, lake: new THREE.Vector3(0, 0, 0), hut, travel: new THREE.Vector3(-22, 0, LAKE_R + 40) },
    npcs,
    camps,
    interactables,
    map,
    mapScale: 440,
    mood: 'falls',
    update(dt, t) {
      wm.uniforms.uTime.value = t;
      for (const f of falls) f.update(dt);
    },
    dispose() { group.traverse((obj) => (obj as THREE.Mesh).geometry?.dispose()); },
  };
}
