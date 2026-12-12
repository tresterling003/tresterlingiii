import * as THREE from 'three';
import { Collision, Heightfield } from '../collision';
import { G, SceneryBuilder, terrainMesh } from '../builder';
import { house, rock, torii, tree, lanternString } from '../props';
import { drawMap, type Camp, type Interactable, type NpcSpawn, type Zone, type ZoneBuildOpts } from '../zone';
import { Rng, fbm, ridged } from '../../core/rng';
import { smoothstep } from '../../core/math';
import { waterDisc, waterMaterial } from '../sky';
import { ENEMIES } from '../../data/enemies';

const BASIN = 118;
const PASS_A = Math.PI / 2; // canyon pass to the south (+z)

function angDist(a: number, b: number) {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

export function desertHeight(x: number, z: number): number {
  const d = Math.hypot(x, z);
  const a = Math.atan2(z, x);
  let h = fbm(x * 0.01, z * 0.01, 3, 21) * 1.5;
  // canyon wall ring with layered mesas
  // the pass is a narrow cut through the wall that opens into a dune field to the south
  const w0 = 0.07 + 0.2 * smoothstep(BASIN + 40, BASIN + 75, d);
  const pass = 1 - smoothstep(w0, w0 + 0.08, angDist(a, PASS_A));
  const ring = smoothstep(BASIN, BASIN + 14, d) * (1 - pass * smoothstep(BASIN - 12, BASIN, d) * (1 - smoothstep(BASIN + 82, BASIN + 105, d)));
  const strata = Math.floor((38 + ridged(x * 0.01, z * 0.01, 4, 5) * 30) / 6) * 6;
  h += ring * strata;
  // dunes outside the pass (south)
  const outside = smoothstep(BASIN + 20, BASIN + 60, d) * pass;
  h += outside * (Math.sin(x * 0.05 + z * 0.02) * 3 + fbm(x * 0.02, z * 0.02, 3, 9) * 4);
  // oasis dip
  h -= (1 - smoothstep(8, 16, Math.hypot(x + 55, z - 20))) * 2.5;
  return h;
}

export function buildDesert(o: ZoneBuildOpts): Zone {
  const rng = new Rng(777);
  const res = o.quality === 'low' ? 110 : o.quality === 'medium' ? 150 : 180;
  const hf = new Heightfield(620, res, desertHeight);
  const col = new Collision(hf, 230);
  const group = new THREE.Group();
  const b = new SceneryBuilder();
  const dens = o.quality === 'low' ? 0.55 : o.quality === 'medium' ? 0.8 : 1;

  group.add(terrainMesh(hf, (x, z, h, slope) => {
    if (slope > 0.35) {
      const band = Math.floor(h / 3) % 3;
      return ['#c8784a', '#b8683e', '#d88c5a'][band < 0 ? 0 : band];
    }
    if (h > 20) return '#d89a62';
    return Math.hypot(x + 55, z - 20) < 14 ? '#9ab86a' : '#e8c48a';
  }));

  // oasis
  const wm = waterMaterial(0x1f8fb0, 0x5ad0d8);
  const oasis = waterDisc(12, 12, wm);
  oasis.position.set(-55, -1.0, 20);
  group.add(oasis);
  col.addWater({ x: -55, z: 20, r: 12, level: -1.0 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    tree(b, col, -55 + Math.cos(a) * 15, 20 + Math.sin(a) * 15, 1 + rng.next() * 0.3, 'palm', '#3e9a4a', rng);
  }

  // ---------------- Wind Keep (great dome) ----------------
  const keep = new THREE.Vector3(0, 0, -40);
  {
    const y = col.terrain(0, -40) - 0.5;
    b.add(G.cyl20, '#e2c08a', [0, y + 5, -40], [0, 0, 0], [20, 10, 20], false, 0.04);
    b.add(G.cyl20, '#c89a5a', [0, y + 10.2, -40], [0, 0, 0], [20.6, 0.6, 20.6]);
    b.add(G.dome, '#e8c890', [0, y + 10.4, -40], [0, 0, 0], [19.5, 15, 19.5], false, 0.03);
    b.add(G.cyl20, '#c89a5a', [0, y + 25.5, -40], [0, 0, 0], [3, 1.2, 3]);
    b.add(G.box, '#5a3a22', [0, y + 3.2, -19.6], [0, 0, 0], [5, 6.4, 0.6]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      b.add(G.box, '#5a3a22', [Math.cos(a) * 20.05, y + 7, -40 + Math.sin(a) * 20.05], [0, -a, 0], [0.1, 2, 1.6]);
    }
    col.addCircle({ x: 0, z: -40, r: 20, minY: y - 1, maxY: y + 10.4, top: true });
    col.addCircle({ x: 0, z: -40, r: 13, minY: y + 10.4, maxY: y + 20, top: true });
    col.addCircle({ x: 0, z: -40, r: 6, minY: y + 20, maxY: y + 25, top: true });
  }

  // ---------------- sand village: domes & cone towers ----------------
  const sand = ['#e8cfa0', '#dcc08c', '#ead8b0', '#d8b47a'];
  const towers: THREE.Vector3[] = [];
  const placed: [number, number, number][] = [[0, -40, 24], [-55, 20, 16], [0, 120, 14]];
  for (let k = 0; k < 260 && placed.length < 70 * dens + 3; k++) {
    const a = rng.next() * Math.PI * 2, r = 22 + rng.next() * (BASIN - 34);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 7 && z > 0) continue; // main avenue
    const kind = rng.next();
    const s = kind < 0.35 ? 4 + rng.next() * 3 : 3 + rng.next() * 2.5;
    let ok = true;
    for (const [px, pz, pr] of placed) if (Math.hypot(px - x, pz - z) < pr + s + 2) { ok = false; break; }
    if (!ok) continue;
    placed.push([x, z, s]);
    const y = col.terrain(x, z) - 0.3;
    const c = rng.pick(sand);
    if (kind < 0.35) {
      // tall cone tower (stacked tapered drums)
      const tiers = rng.int(3, 5);
      let ty = y, rr = s;
      for (let i = 0; i < tiers; i++) {
        const hh = 3 + rng.next() * 1.5;
        b.add(G.cyl20, c, [x, ty + hh / 2, z], [0, 0, 0], [rr * 0.82, hh, rr], false, 0.04);
        b.add(G.cyl20, '#b8935a', [x, ty + hh, z], [0, 0, 0], [rr * 0.86, 0.3, rr * 0.86]);
        for (let w = 0; w < 4; w++) {
          const wa = (w / 4) * Math.PI * 2 + i;
          b.add(G.box, '#3a2a20', [x + Math.cos(wa) * rr * 0.86, ty + hh * 0.55, z + Math.sin(wa) * rr * 0.86], [0, -wa, 0], [0.1, 1, 0.8]);
        }
        ty += hh;
        rr *= 0.8;
      }
      b.add(G.cone12, c, [x, ty + rr, z], [0, 0, 0], [rr * 1.05, rr * 2, rr * 1.05]);
      col.addCircle({ x, z, r: s * 0.92, minY: y - 1, maxY: ty, top: true });
      towers.push(new THREE.Vector3(x, ty - 1, z));
    } else {
      house(b, col, x, z, { w: s * 1.6, d: s * 1.6, h: 3 + rng.next() * 3, wall: c, roof: c, style: 'dome', windows: true, glowWindows: false, trim: '#b8935a', rot: Math.round(rng.next() * 4) * (Math.PI / 2) });
    }
  }
  // ribbon banners between towers (blue & red, like festival streamers)
  for (let i = 0; i < towers.length; i++) {
    const a = towers[i];
    let best: THREE.Vector3 | null = null, bd = 1e9;
    for (let j = 0; j < towers.length; j++) {
      if (i === j) continue;
      const d = a.distanceTo(towers[j]);
      if (d < bd && d > 8) { bd = d; best = towers[j]; }
    }
    if (best && bd < 40) {
      const color = i % 2 ? '#3f6fb2' : '#c8452f';
      const n = Math.floor(bd / 2.4);
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const p = new THREE.Vector3().lerpVectors(a, best, t);
        p.y -= Math.sin(t * Math.PI) * 2.5;
        b.add(G.box, color, [p.x, p.y - 0.4, p.z], [0, Math.atan2(best.x - a.x, best.z - a.z), 0], [0.05, 0.9, 1.6]);
      }
    }
  }
  // main avenue market canopies + lanterns
  for (let z = 20; z < 110; z += 14) {
    for (const s of [-1, 1]) {
      const x = s * 8, y = col.terrain(x, z);
      b.add(G.box, '#5a3a22', [x, y + 1.3, z], [0, 0, 0], [0.15, 2.6, 0.15]);
      b.add(G.box, s > 0 ? '#c8452f' : '#3f6fb2', [x - s * 1.5, y + 2.7, z], [0, 0, s * 0.25], [3.4, 0.1, 3]);
    }
    lanternString(b, new THREE.Vector3(-8, 4.5, z), new THREE.Vector3(8, 4.5, z), 6, '#ffb347', 0.6);
  }

  // rock arch at the pass + canyon gate frame
  const pz = BASIN + 30;
  const pf = col.terrain(0, pz);
  for (const s of [-1, 1]) b.add(G.box, '#a0582e', [s * 9, pf + 9, pz], [0, 0, s * 0.05], [4, 20, 6], false, 0.08);
  b.add(G.box, '#a0582e', [0, pf + 19, pz], [0, 0, 0], [28, 4, 6], false, 0.08);
  for (const s of [-1, 1]) col.addBoxAt(s * 9, pz, 4, 6, pf - 2, pf + 17, 0, true);
  col.addBoxAt(0, pz, 28, 6, col.terrain(0, pz) + 17, col.terrain(0, pz) + 21, 0, true);

  // cacti, rocks, dead trees
  for (let i = 0; i < 120 * dens; i++) {
    const a = rng.next() * Math.PI * 2, r = 20 + rng.next() * 200;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (hf.normalAt(x, z, new THREE.Vector3()).y < 0.85) continue;
    let near = false;
    for (const [px, pz2, pr] of placed) if (Math.hypot(px - x, pz2 - z) < pr + 2) { near = true; break; }
    if (near) continue;
    const y = col.terrain(x, z);
    if (rng.chance(0.4)) {
      const h = 1.5 + rng.next() * 2;
      b.add(G.cyl6, '#4f8a3a', [x, y + h / 2, z], [0, 0, 0], [0.3, h, 0.3]);
      b.add(G.cyl6, '#4f8a3a', [x + 0.45, y + h * 0.6, z], [0, 0, -0.5], [0.18, 1, 0.18]);
      b.add(G.cyl6, '#4f8a3a', [x - 0.4, y + h * 0.45, z], [0, 0, 0.6], [0.16, 0.8, 0.16]);
      col.addCircle({ x, z, r: 0.4, minY: y - 1, maxY: y + h, top: false });
    } else if (rng.chance(0.5)) rock(b, col, x, z, 0.8 + rng.next() * 2.2, rng.pick(['#c8784a', '#d89a62', '#b8683e']), rng);
    else tree(b, col, x, z, 0.8 + rng.next() * 0.4, 'dead', '#000', rng);
  }

  // travel shrine near the pass
  torii(b, col, 14, 112, Math.PI / 2, 0.8, '#8a5ad8');

  const interactables: Interactable[] = [];
  const I = (id: string, kind: Interactable['kind'], p: THREE.Vector3, label: string, radius = 3) => {
    p.y = col.groundAt(p.x, p.z, Math.max(p.y, col.terrain(p.x, p.z)) + 1.5, 0);
    interactables.push({ id, kind, pos: p, radius, label });
  };
  I('travel_desert', 'travel', new THREE.Vector3(14, 0, 112), 'Travel Shrine', 3.5);
  I('market_desert', 'market', new THREE.Vector3(6, 0, 62), 'Desert Bazaar', 3.5);
  const shardSpots: THREE.Vector3[] = [new THREE.Vector3(0, col.terrain(0, -40) + 25.5, -40)];
  for (let i = 0; i < Math.min(2, towers.length); i++) shardSpots.push(towers[i].clone().add(new THREE.Vector3(0, 3, 0)));
  shardSpots.push(new THREE.Vector3(0, col.terrain(0, pz) + 21.5, pz));
  shardSpots.push(new THREE.Vector3(-55, -0.2, 20));
  while (shardSpots.length < 5) shardSpots.push(new THREE.Vector3(60, col.terrain(60, 60) + 1, 60));
  shardSpots.forEach((p, i) => interactables.push({ id: 'shard_desert_' + i, kind: 'shard', pos: p, radius: 2.2, label: 'Spirit Shard' }));

  const npcs: NpcSpawn[] = [
    { id: 'scout', name: 'Scout Sayo', title: 'Desert Scout', look: { ...ENEMIES.raider.look, mask: 'none', hairStyle: 1, hairColor: '#1b1b1f', skin: '#a87452', outfit: '#26324d', outfit2: '#d0a870', accent: '#3fb2ff', scarf: true }, weapon: 'kunai', pos: new THREE.Vector3(-6, 0, 120), yaw: Math.PI },
    { id: 'merchant_d', name: 'Bazaar Trader Kumo', title: 'Desert Bazaar', look: { ...ENEMIES.raider.look, mask: 'none', build: 2, hairStyle: 3, hairColor: '#f2e27a', outfit: '#7a3f8f', outfit2: '#e8cfa0' }, weapon: 'none', pos: new THREE.Vector3(6, 0, 62), yaw: -Math.PI / 2 },
  ];
  for (const n of npcs) n.pos.y = col.terrain(n.pos.x, n.pos.z);

  const camps: Camp[] = [
    { id: 'avenue', pos: new THREE.Vector3(0, 0, 40), radius: 18, types: ['raider', 'raider', 'sand_slinger'], count: 5, level: [7, 9], respawn: 30 },
    { id: 'west', pos: new THREE.Vector3(-70, 0, -30), radius: 20, types: ['raider', 'sand_slinger', 'golem'], count: 5, level: [8, 11], respawn: 35 },
    { id: 'east', pos: new THREE.Vector3(70, 0, 10), radius: 20, types: ['raider', 'golem', 'sand_slinger'], count: 5, level: [9, 12], respawn: 35 },
    { id: 'keep', pos: new THREE.Vector3(0, 0, -8), radius: 12, types: ['golem', 'raider'], count: 3, level: [10, 12], respawn: 40 },
    { id: 'dunes', pos: new THREE.Vector3(16, 0, 182), radius: 18, types: ['raider', 'sand_slinger'], count: 5, level: [8, 10], respawn: 35 },
  ];

  const map = drawMap(256, 460, (x, z) => {
    const h = hf.heightAt(x, z);
    if (Math.hypot(x + 55, z - 20) < 12) return '#3aa0c8';
    if (h > 20) return '#b8683e';
    return '#e2bc80';
  }, (g, toPx) => {
    g.fillStyle = 'rgba(120,80,50,0.8)';
    for (const [x, z, r] of placed) {
      const [px, py] = toPx(x, z);
      g.beginPath();
      g.arc(px, py, Math.max(1.5, (r / 460) * 256), 0, Math.PI * 2);
      g.fill();
    }
  });

  b.build(group, o.shadows);
  return {
    id: 'desert',
    name: 'Sunscar Canyon',
    subtitle: 'Land of the Sand Villages',
    levelRange: [7, 13],
    group,
    collision: col,
    sky: { top: 0x3f86d8, horizon: 0xffd9a0, bottom: 0xd8a870, fog: 0xf2d2a0, fogNear: 90, fogFar: 560, sun: 0xffe2b0, sunIntensity: 2.6, hemiSky: 0xffe8c8, hemiGround: 0xb07a48, hemiIntensity: 1.2, sunDir: new THREE.Vector3(-0.3, 0.75, 0.4).normalize(), clouds: 6 },
    weather: 'sand',
    spawn: new THREE.Vector3(0, 0, 135),
    spawnYaw: Math.PI,
    pois: { keep: new THREE.Vector3(0, col.terrain(0, -14), -14), pass: new THREE.Vector3(0, 0, 130), travel: new THREE.Vector3(14, 0, 112) },
    npcs,
    camps,
    interactables,
    map,
    mapScale: 460,
    mood: 'desert',
    update(_dt, t) { wm.uniforms.uTime.value = t; },
    dispose() { group.traverse((obj) => (obj as THREE.Mesh).geometry?.dispose()); },
  };
}
