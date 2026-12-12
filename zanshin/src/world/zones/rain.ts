import * as THREE from 'three';
import { Collision, Heightfield } from '../collision';
import { G, SceneryBuilder, terrainMesh } from '../builder';
import { fence, lampPost, tower, torii, tree } from '../props';
import { drawMap, type Camp, type Interactable, type NpcSpawn, type Zone, type ZoneBuildOpts } from '../zone';
import { Rng, ridged } from '../../core/rng';
import { smoothstep } from '../../core/math';
import { ENEMIES } from '../../data/enemies';
import { gradientMap, makeCanvasTexture, tex } from '../../three/toon';

export function rainHeight(x: number, z: number): number {
  const d = Math.max(Math.abs(x), Math.abs(z));
  return smoothstep(200, 260, d) * (30 + ridged(x * 0.008, z * 0.008, 4, 4) * 90);
}

export function buildRain(o: ZoneBuildOpts): Zone {
  const rng = new Rng(9001);
  const hf = new Heightfield(640, o.quality === 'low' ? 80 : 110, rainHeight);
  const col = new Collision(hf, 200);
  const group = new THREE.Group();
  const b = new SceneryBuilder();
  const dens = o.quality === 'low' ? 0.6 : o.quality === 'medium' ? 0.85 : 1;

  group.add(terrainMesh(hf, (x, z, h) => {
    if (h > 5) return '#3a3550';
    const street = (Math.abs(((x % 40) + 40) % 40 - 20) > 13) || (Math.abs(((z % 40) + 40) % 40 - 20) > 13);
    return street ? '#3a3a4c' : '#4a4660';
  }));
  // wet street sheen (non-metallic: with no environment map a metal surface just renders black)
  const wetMat = new THREE.MeshStandardMaterial({ color: 0x4a4670, roughness: 0.28, metalness: 0, transparent: true, opacity: 0.3 });
  const wet = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), wetMat);
  wet.rotation.x = -Math.PI / 2;
  wet.position.y = 0.04;
  group.add(wet);

  // ---------------- city blocks ----------------
  const monolith = new THREE.Vector3(0, 0, -20);
  const roofs: THREE.Vector3[] = [];
  const blockColors = ['#2a2838', '#302c44', '#26263a', '#3a3048', '#22222e'];
  const NEON = ['#ff3bd0', '#3be0ff', '#ffb13b', '#8a5bff', '#3bff9e', '#ff4a5a'];
  /** Coloured light pools on the wet street: [x, z, colour, size]. */
  const pools: [number, number, string, number][] = [];
  for (let bx = -4; bx <= 4; bx++) {
    for (let bz = -4; bz <= 4; bz++) {
      const cx = bx * 40, cz = bz * 40;
      if (Math.hypot(cx - monolith.x, cz - monolith.z) < 30) continue; // plaza
      if (bx === 0 && bz >= 3) continue; // arrival avenue
      if (rng.chance(0.12 / dens)) continue;
      const lots = rng.int(1, 3);
      for (let l = 0; l < lots; l++) {
        const w = 8 + rng.next() * 10, d = 8 + rng.next() * 10;
        const x = cx + (lots === 1 ? 0 : (l - (lots - 1) / 2) * 13), z = cz + rng.range(-4, 4);
        const dist = Math.hypot(x, z);
        const h = (dist < 70 ? 20 : 12) + rng.next() * (dist < 120 ? 40 : 25);
        const top = tower(b, col, x, z, w, d, h, rng.pick(blockColors), rng);
        roofs.push(new THREE.Vector3(x, top, z));
        // street-level vertical neon sign, with its glow spilling onto the wet street
        if (rng.chance(0.6)) {
          const neon = rng.pick(NEON);
          const side = rng.pick([0, 1, 2, 3]);
          const sh = 3 + rng.next() * 4, sy = col.terrain(x, z) + 3.5 + sh / 2 + rng.next() * 3;
          const nx = side === 0 ? 1 : side === 1 ? -1 : 0, nz = side === 2 ? 1 : side === 3 ? -1 : 0;
          const ox = nx ? nx * (w / 2 + 0.3) : rng.range(-w / 3, w / 3);
          const oz = nz ? nz * (d / 2 + 0.3) : rng.range(-d / 3, d / 3);
          b.add(G.box, '#15131f', [x + ox, sy, z + oz], [0, 0, 0], nx ? [0.3, sh + 0.5, 1.6] : [1.6, sh + 0.5, 0.3]);
          b.add(G.box, neon, [x + ox + nx * 0.06, sy, z + oz + nz * 0.06], [0, 0, 0], nx ? [0.3, sh, 1.15] : [1.15, sh, 0.3], true);
          pools.push([x + ox + nx * 3, z + oz + nz * 3, neon, 7 + rng.next() * 4]);
        }
      }
    }
  }
  // ---------------- plaza + monolith ----------------
  {
    const y = 0;
    b.add(G.cyl20, '#4a4660', [monolith.x, y + 0.1, monolith.z], [0, 0, 0], [26, 0.3, 26]);
    b.add(G.box, '#4a4458', [monolith.x, y + 1, monolith.z - 6], [0, 0, 0], [12, 2, 8]);
    b.add(G.box, '#5a5468', [monolith.x, y + 2.6, monolith.z - 6], [0, 0, 0], [9, 1.2, 6]);
    b.add(G.box, '#3e3a50', [monolith.x, y + 14, monolith.z - 6], [0, 0, 0.04], [7, 24, 3.5], false, 0.05);
    for (let i = 0; i < 4; i++) b.add(G.box, '#e8e4ff', [monolith.x - 2.1 + i * 1.4, y + 19, monolith.z - 4.2], [0, 0, 0.25], [0.4, 2.2, 0.1], true);
    col.addBoxAt(monolith.x, monolith.z - 6, 12, 8, y - 1, y + 2, 0, true);
    col.addBoxAt(monolith.x, monolith.z - 6, 9, 6, y + 2, y + 3.2, 0, true);
    col.addBoxAt(monolith.x, monolith.z - 6, 7, 3.5, y + 3.2, y + 26, 0, true);
    // burning braziers
    for (const s of [-1, 1]) {
      b.add(G.cyl, '#2a2a30', [monolith.x + s * 8, 1, monolith.z - 2], [0, 0, 0], [0.8, 2, 0.8]);
      col.addCircle({ x: monolith.x + s * 8, z: monolith.z - 2, r: 0.9, minY: -1, maxY: 2, top: true });
    }
  }
  // giant oni mask sign on a building facing the plaza
  {
    const tx = makeCanvasTexture(256, 256, (g) => {
      g.fillStyle = 'rgba(0,0,0,0)';
      g.clearRect(0, 0, 256, 256);
      g.fillStyle = '#f4f1ea';
      g.beginPath();
      g.ellipse(128, 136, 92, 110, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#c2262e';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(128 + s * 42, 114, 26, 14, s * 0.5, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#111';
      g.beginPath();
      g.ellipse(128, 200, 40, 16, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#c2262e';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(128, 40);
      g.lineTo(128, 80);
      g.stroke();
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshToonMaterial({ map: tx, transparent: true, gradientMap: gradientMap(), emissive: 0x332233 }));
    sign.position.set(-34, 18, -20);
    sign.rotation.y = Math.PI / 2;
    group.add(sign);
    for (const s of [-1, 1]) {
      b.add(G.cone, '#f2e6c8', [-33.6, 24.5, -20 + s * 3.5], [0, 0, -s * 0.4], [0.6, 3, 0.6]);
    }
  }
  // street furniture: lamps, fences, barrels
  const barrels: THREE.Vector3[] = [];
  for (let i = -4; i <= 4; i++) {
    for (const s of [-1, 1]) {
      const lamp = rng.pick(['#ffe3a8', '#c8b8ff', '#ff8a8a']);
      lampPost(b, col, i * 40 + 6, s * 18 + 20, lamp);
      pools.push([i * 40 + 7, s * 18 + 20, lamp, 6]);
      if (rng.chance(0.4 * dens)) {
        const x = i * 40 + rng.range(-12, 12), z = s * 22 + rng.range(-6, 6);
        b.add(G.cyl, '#3a3a44', [x, 0.6, z], [0, 0, 0], [0.45, 1.2, 0.45]);
        col.addCircle({ x, z, r: 0.5, minY: -1, maxY: 1.2, top: true });
        barrels.push(new THREE.Vector3(x, 1.3, z));
      }
    }
  }
  for (let i = 0; i < 12 * dens; i++) {
    const x = rng.range(-160, 160), z = rng.range(-160, 160);
    if (Math.hypot(x - monolith.x, z - monolith.z) < 30) continue;
    const a = rng.next() * Math.PI;
    fence(b, col, x, z, x + Math.cos(a) * 12, z + Math.sin(a) * 12, '#5a5a66', 3, true);
  }
  // elevated rail bridge (trailer-style night bridge)
  for (let x = -190; x <= 190; x += 10) {
    b.add(G.box, '#4a4660', [x, 9, 60], [0, 0, 0], [10.2, 0.8, 9]);
    if (Math.abs(x) % 30 === 10) {
      b.add(G.box, '#3a3650', [x, 4.3, 60], [0, 0, 0], [1.4, 8.6, 1.4]);
      col.addBoxAt(x, 60, 1.4, 1.4, -1, 8.6, 0, false);
    }
    b.add(G.box, '#26263a', [x, 10, 64.3], [0, 0, 0], [10.2, 1.2, 0.3]);
    b.add(G.box, '#26263a', [x, 10, 55.7], [0, 0, 0], [10.2, 1.2, 0.3]);
  }
  col.addBox({ minX: -195, maxX: 195, minZ: 55.5, maxZ: 64.5, minY: 8.6, maxY: 9.4, top: true });
  col.addBox({ minX: -195, maxX: 195, minZ: 64.1, maxZ: 64.6, minY: 9.4, maxY: 10.6, top: false });
  col.addBox({ minX: -195, maxX: 195, minZ: 55.4, maxZ: 55.9, minY: 9.4, maxY: 10.6, top: false });
  // ramps to the bridge
  for (let i = 0; i < 14; i++) {
    b.add(G.box, '#4a4660', [-196 - 0, 0.32 + i * 0.64, 70 - i * 0.7], [0, 0, 0], [6, 0.64, 0.9]);
    col.addBoxAt(-196, 70 - i * 0.7, 6, 0.9, -1, 0.64 + i * 0.64, 0, true);
  }
  for (let i = 0; i < 20 * dens; i++) tree(b, col, rng.range(-180, 180), rng.range(-180, 180), 0.9 + rng.next() * 0.5, 'dead', '#000', rng);
  torii(b, col, 12, 170, Math.PI / 2, 0.8, '#8a5ad8');

  const interactables: Interactable[] = [];
  interactables.push({ id: 'travel_rain', kind: 'travel', pos: new THREE.Vector3(12, 0, 170), radius: 3.5, label: 'Travel Shrine' });
  interactables.push({ id: 'market_rain', kind: 'market', pos: new THREE.Vector3(-8, 0, 150), radius: 3.5, label: 'Black Market' });
  const tallest = [...roofs].sort((a, c) => c.y - a.y);
  const shardSpots = [tallest[0], tallest[3] ?? tallest[0], new THREE.Vector3(monolith.x, 26.5, monolith.z - 6), new THREE.Vector3(150, 10.2, 60), tallest[8] ?? tallest[1]].map((p) => p.clone().add(new THREE.Vector3(0, 1, 0)));
  shardSpots.forEach((p, i) => interactables.push({ id: 'shard_rain_' + i, kind: 'shard', pos: p, radius: 2.2, label: 'Spirit Shard' }));

  const npcs: NpcSpawn[] = [
    { id: 'informant', name: 'Nezumi', title: 'Information Broker', look: { ...ENEMIES.agent.look, mask: 'none', build: 0, hairStyle: 2, hairColor: '#7a7f8a', outfit: '#3a3048', outfit2: '#22222e', accent: '#ffd23f', coat: true }, weapon: 'none', pos: new THREE.Vector3(10, 0, 150), yaw: Math.PI },
    { id: 'merchant_r', name: 'Fence Kagero', title: 'Black Market', look: { ...ENEMIES.agent.look, mask: 'cat', build: 1, outfit: '#22222e', accent: '#ff3b5c' }, weapon: 'none', pos: new THREE.Vector3(-8, 0, 150), yaw: Math.PI / 2 },
  ];

  const camps: Camp[] = [
    { id: 'avenue', pos: new THREE.Vector3(0, 0, 90), radius: 16, types: ['agent', 'agent', 'enforcer'], count: 5, level: [18, 21], respawn: 30 },
    { id: 'west', pos: new THREE.Vector3(-90, 0, 20), radius: 20, types: ['agent', 'enforcer'], count: 5, level: [20, 23], respawn: 35 },
    { id: 'east', pos: new THREE.Vector3(90, 0, -40), radius: 20, types: ['agent', 'enforcer', 'agent'], count: 5, level: [21, 24], respawn: 35 },
    { id: 'plaza', pos: new THREE.Vector3(0, 0, 14), radius: 14, types: ['agent'], count: 4, level: [22, 24], respawn: 40 },
    { id: 'bridge', pos: new THREE.Vector3(80, 9.4, 60), radius: 30, types: ['agent'], count: 3, level: [20, 22], respawn: 40 },
  ];

  const map = drawMap(256, 420, () => '#3a3850', (g, toPx) => {
    g.fillStyle = '#4a4864';
    for (let i = -5; i <= 5; i++) {
      const [x0] = toPx(i * 40 - 6, 0);
      g.fillRect(x0, 0, (12 / 420) * 256, 256);
      const [, y0] = toPx(0, i * 40 - 6);
      g.fillRect(0, y0, 256, (12 / 420) * 256);
    }
    g.fillStyle = '#1e1c2c';
    for (const bx of col.boxes) {
      if (bx.maxY < 8) continue;
      const [x0, y0] = toPx(bx.minX, bx.minZ), [x1, y1] = toPx(bx.maxX, bx.maxZ);
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
  });

  // neon light pools: one instanced, additive draw call
  const poolMat = new THREE.MeshBasicMaterial({ map: tex.glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5, toneMapped: false });
  const poolMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, pools.length);
  {
    const m4 = new THREE.Matrix4(), c = new THREE.Color();
    pools.forEach(([px, pz, colr, sz], i) => {
      poolMesh.setMatrixAt(i, m4.makeScale(sz, 1, sz * 1.3).setPosition(px, col.terrain(px, pz) + 0.08, pz));
      poolMesh.setColorAt(i, c.set(colr));
    });
  }
  poolMesh.renderOrder = 1;
  poolMesh.frustumCulled = false;
  group.add(poolMesh);

  b.build(group, o.shadows);
  let flash = 0;
  return {
    id: 'rain',
    name: 'Rainspire',
    subtitle: 'The city where it never stops raining',
    levelRange: [18, 26],
    group,
    collision: col,
    sky: { top: 0x120f26, horizon: 0x4a3a78, bottom: 0x151225, fog: 0x2e2650, fogNear: 30, fogFar: 300, sun: 0xb8a8ff, sunIntensity: 0.9, hemiSky: 0x8a7ad8, hemiGround: 0x3a2e5a, hemiIntensity: 1.5, sunDir: new THREE.Vector3(0.3, 0.7, -0.5).normalize(), clouds: 20 },
    weather: 'rain',
    spawn: new THREE.Vector3(0, 0, 165),
    spawnYaw: Math.PI,
    pois: { monolith: new THREE.Vector3(monolith.x, 0, monolith.z + 6), travel: new THREE.Vector3(12, 0, 170), alley: new THREE.Vector3(10, 0, 150) },
    npcs,
    camps,
    interactables,
    map,
    mapScale: 420,
    mood: 'rain',
    fires: [...barrels, new THREE.Vector3(monolith.x - 8, 2.2, monolith.z - 2), new THREE.Vector3(monolith.x + 8, 2.2, monolith.z - 2)],
    update(dt) {
      flash -= dt;
      if (flash < -6 - Math.random() * 8) flash = 0.15;
    },
    dispose() {
      group.traverse((obj) => (obj as THREE.Mesh).geometry?.dispose());
      wetMat.dispose();
      poolMat.dispose();
    },
  };
}
