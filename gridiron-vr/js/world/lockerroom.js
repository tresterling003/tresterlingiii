// The home locker room on game day: wood lockers with nameplates and team-colour LED trim,
// your jersey hanging in yours, helmets on the shelves, the matchup banner, a game-plan TV,
// a water station, the trophy case and the doors out to the tunnel. Built as a handful of
// merged meshes (one per material) with baked light, so it costs a Quest very little.
import * as THREE from 'three';
import { UVBuilder, photoTex, canvasTex, css } from './gdkit.js';
import { teamMark, disp, FONT } from '../ui/panel.js';
import { uniformColors } from '../game/data.js';

export const ROOM = { hw: 7, hd: 5.5, h: 3.4 };
const LW = 1.1, LD = 0.62, LH = 2.32; // locker width, depth, height

// light baked into the vertex colours: bright under the ceiling panels, darker in the corners
function light(x, y, z) {
  const cx = Math.abs(x) / ROOM.hw, cz = Math.abs(z) / ROOM.hd;
  return (0.72 + 0.28 * Math.min(1, y / ROOM.h + 0.2)) * (1 - 0.22 * cx * cx - 0.16 * cz * cz);
}

export function buildLockerRoom(o) {
  // o: { team, opp, me: { last, number }, names: [12 last names], numbers: [12], drawTV(g, w, h), slogan, trophyText }
  const team = o.team, U = uniformColors(team);
  const group = new THREE.Group();
  const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
  const tc = C(team.primary);

  const wood = new UVBuilder(1.2, light), carpet = new UVBuilder(2.2, light), wall = new UVBuilder(2.5, light);
  const plain = new UVBuilder(1, light), glow = new UVBuilder(1, null), decal = new UVBuilder(1, light), fade = new UVBuilder(1, null);
  const walnut = C(0xd29a68, 1.5), walnutDark = C(0xa57650, 1.3), charcoal = C(0x3b3e45), metal = C(0xb0b6bf);
  const { hw, hd, h } = ROOM;

  // ---- shell ----
  carpet.quad([-hw, 0, hd], [hw, 0, hd], [hw, 0, -hd], [-hw, 0, -hd], tc.clone().lerp(C(0x3a3d44), 0.45).multiplyScalar(5.5));
  wall.quad([-hw, h, -hd], [hw, h, -hd], [hw, h, hd], [-hw, h, hd], C(0xd9dce2, 1.9)); // ceiling
  const wallC = C(0xb4b9c2, 1.5);
  wall.quad([-hw, 0, -hd], [hw, 0, -hd], [hw, h, -hd], [-hw, h, -hd], wallC);
  wall.quad([hw, 0, hd], [-hw, 0, hd], [-hw, h, hd], [hw, h, hd], wallC);
  wall.quad([-hw, 0, hd], [-hw, 0, -hd], [-hw, h, -hd], [-hw, h, hd], wallC);
  wall.quad([hw, 0, -hd], [hw, 0, hd], [hw, h, hd], [hw, h, -hd], wallC);
  // skirting and a team-colour cove line round the ceiling
  for (const [a, b] of [[[-hw, -hd], [hw, -hd]], [[hw, hd], [-hw, hd]], [[-hw, hd], [-hw, -hd]], [[hw, -hd], [hw, hd]]]) {
    const nx = Math.sign(-(a[0] + b[0])), nz = Math.sign(-(a[1] + b[1]));
    const off = 0.012;
    glow.quad([a[0] + nx * off, h - 0.12, a[1] + nz * off], [b[0] + nx * off, h - 0.12, b[1] + nz * off], [b[0] + nx * off, h - 0.05, b[1] + nz * off], [a[0] + nx * off, h - 0.05, a[1] + nz * off], tc.clone().multiplyScalar(1.3));
  }
  // ceiling light panels
  for (const x of [-4.2, 0, 4.2]) for (const z of [-2.6, 1.4]) glow.quad([x - 0.9, h - 0.01, z + 0.35], [x + 0.9, h - 0.01, z + 0.35], [x + 0.9, h - 0.01, z - 0.35], [x - 0.9, h - 0.01, z - 0.35], C(0xfff6e8, 1.05));

  // ---- lockers ----
  // placed along a wall: local x along the wall, local z out of it (0 = wall face)
  const lockers = [];
  const place = (cx, cz, yaw) => {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    return (x, y, z) => [cx + x * c + z * s, y, cz - x * s + z * c];
  };
  const addLocker = (cx, cz, yaw, i) => {
    const T = place(cx, cz, yaw), x0 = -LW / 2, x1 = LW / 2;
    wood.box(x0, x1, 0, 0.12, 0, LD, walnutDark, 'tfrl', T);              // plinth
    wood.box(x0 + 0.04, x1 - 0.04, 0, LH, 0, 0.03, walnutDark.clone().multiplyScalar(0.7), 'f', T); // back
    wood.box(x0, x0 + 0.05, 0, LH, 0, LD, walnut, 'frlt', T);             // sides
    wood.box(x1 - 0.05, x1, 0, LH, 0, LD, walnut, 'frlt', T);
    wood.box(x0, x1, LH - 0.2, LH + 0.22, 0, LD + 0.02, walnut, 'fbt', T); // header (nameplate board)
    wood.box(x0 + 0.05, x1 - 0.05, 1.78, 1.82, 0.03, LD, walnut, 'tfb', T); // shelf
    // seat box at the bottom with a team-colour cushion
    wood.box(x0 + 0.05, x1 - 0.05, 0.12, 0.44, 0.03, LD, walnutDark, 'f', T);
    plain.box(x0 + 0.06, x1 - 0.06, 0.44, 0.5, 0.05, LD + 0.01, tc.clone().multiplyScalar(0.8), 'tf', T);
    // hanger bar
    plain.box(x0 + 0.08, x1 - 0.08, 1.66, 1.68, LD * 0.55, LD * 0.55 + 0.02, metal, 'fb', T);
    // LED strip under the header
    glow.box(x0 + 0.05, x1 - 0.05, LH - 0.215, LH - 0.2, LD - 0.02, LD + 0.005, tc.clone().multiplyScalar(1.6), 'fb', T);
    lockers.push({ T, cx, cz, yaw, i });
  };
  // back wall: 7 lockers (yours in the middle), left wall: 5, right wall: TV and the water station
  for (let k = 0; k < 7; k++) addLocker(-3 * LW + k * LW, -hd, 0, k);
  for (let k = 0; k < 5; k++) addLocker(-hw, -3.3 + k * LW, Math.PI / 2, 7 + k);
  const mine = lockers[3];

  // decal atlas: 12 jerseys (256 px cells) and 16 nameplates (256 x 64)
  const names = o.names, nums = o.numbers;
  const atlas = canvasTex(1024, 1024, (g) => {
    g.clearRect(0, 0, 1024, 1024);
    for (let i = 0; i < 12; i++) {
      const x = (i % 4) * 256, y = Math.floor(i / 4) * 256;
      if (i !== 3) drawJersey(g, x, y, U, nums[i]);
    }
    for (let i = 0; i < 12; i++) {
      const x = (i % 4) * 256, y = 768 + Math.floor(i / 4) * 64;
      g.fillStyle = '#0d0f13'; g.fillRect(x + 4, y + 6, 248, 52);
      g.fillStyle = css(team.primary, 1.1); g.fillRect(x + 4, y + 6, 10, 52);
      g.fillStyle = '#f1f1f1'; g.font = `800 30px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center';
      g.fillText(`${names[i].toUpperCase()}  ${nums[i]}`, x + 134, y + 33, 224);
    }
  });
  const cell = (i) => [(i % 4) / 4, 1 - Math.floor(i / 4) / 4, (i % 4 + 1) / 4, 1 - (Math.floor(i / 4) + 1) / 4];
  const plateUV = (i) => [(i % 4) / 4, 1 - (768 + Math.floor(i / 4) * 64) / 1024, (i % 4 + 1) / 4, 1 - (768 + Math.floor(i / 4) * 64 + 64) / 1024];
  const white = C(0xffffff);
  for (const L of lockers) {
    const T = L.T;
    const p = plateUV(L.i);
    decal.quadUV(T(-0.42, LH - 0.17, LD + 0.025), T(0.42, LH - 0.17, LD + 0.025), T(0.42, LH + 0.04, LD + 0.025), T(-0.42, LH + 0.04, LD + 0.025), white, p[0], p[3], p[2], p[1]);
    if (L === mine) continue; // yours is its own mesh (it comes off the hanger when you suit up)
    const u = cell(L.i);
    const jz = LD * 0.55 - 0.02;
    decal.quadUV(T(-0.4, 0.82, jz), T(0.4, 0.82, jz), T(0.4, 1.7, jz), T(-0.4, 1.7, jz), white, u[0], u[3], u[2], u[1]);
  }

  // helmets on the shelves (and yours, separately)
  const helmetGeo = new THREE.SphereGeometry(0.15, 14, 10).scale(0.92, 0.95, 1.1);
  const maskGeo = new THREE.TorusGeometry(0.11, 0.012, 4, 10, Math.PI).rotateZ(Math.PI);
  const hb = new UVBuilder(1, null);
  const helmC = C(U.helmet ?? team.helmet), maskC = C(U.facemask ?? 0x9a9da3);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const putHelmet = (B, L) => {
    const [x, y, z] = L.T(0.05, 1.98, LD * 0.5);
    e.set(0, L.yaw + 0.25, 0); q.setFromEuler(e);
    B.geo(helmetGeo, m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)), helmC, 0.9);
    const f = L.T(0.05 + 0.04, 1.93, LD * 0.5 + 0.14);
    for (let k = 0; k < 3; k++) B.geo(maskGeo, m4.compose(new THREE.Vector3(f[0], f[1] - k * 0.035, f[2]), q, new THREE.Vector3(0.9 - k * 0.12, 0.6, 1)), maskC);
  };
  for (const L of lockers) if (L !== mine) putHelmet(hb, L);
  const myHb = new UVBuilder(1, null);
  putHelmet(myHb, mine);

  // benches in front of the lockers
  // (a gap in front of yours, so you can step up to it)
  for (const sx of [-1, 1]) {
    wood.box(sx < 0 ? -3.6 * LW : 0.75, sx < 0 ? -0.75 : 3.6 * LW, 0.42, 0.47, -hd + 1.05, -hd + 1.45, walnut);
    for (const x of [sx * 1.0, sx * 3.6]) plain.box(x - 0.05, x + 0.05, 0, 0.42, -hd + 1.2, -hd + 1.3, charcoal);
  }
  wood.box(-hw + 1.05, -hw + 1.45, 0.42, 0.47, -3.9, 2.8, walnut);
  for (const z of [-3.4, 2.3]) plain.box(-hw + 1.2, -hw + 1.3, 0, 0.42, z - 0.05, z + 0.05, charcoal);

  // team-colour glow on the floor in front of the lockers
  const glowTex = canvasTex(8, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
  });
  const gcol = tc.clone().multiplyScalar(0.55);
  fade.quadUV([-3.5 * LW, 0.006, -hd + LD], [3.5 * LW, 0.006, -hd + LD], [3.5 * LW, 0.006, -hd + LD + 1.6], [-3.5 * LW, 0.006, -hd + LD + 1.6], gcol, 0, 1, 1, 0);
  fade.quadUV([-hw + LD, 0.006, 2.6], [-hw + LD, 0.006, -3.9], [-hw + LD + 1.6, 0.006, -3.9], [-hw + LD + 1.6, 0.006, 2.6], gcol, 0, 1, 1, 0);
  // and up the wall above the lockers
  fade.quadUV([-3.5 * LW, LH + 0.22, -hd + 0.01], [3.5 * LW, LH + 0.22, -hd + 0.01], [3.5 * LW, LH + 0.9, -hd + 0.01], [-3.5 * LW, LH + 0.9, -hd + 0.01], gcol, 0, 1, 1, 0);

  // ---- the right wall: game-plan TV and the water station ----
  const tvZ = -1.7, tvW = 2.5, tvH = 1.4, tvY = 1.85;
  plain.box(hw - 0.08, hw, tvY - tvH / 2 - 0.06, tvY + tvH / 2 + 0.06, tvZ - tvW / 2 - 0.06, tvZ + tvW / 2 + 0.06, C(0x111216));
  const waterZ = 2.6;
  wood.box(hw - 0.75, hw - 0.05, 0.85, 0.9, waterZ - 0.9, waterZ + 0.9, walnut);
  for (const dz of [-0.8, 0.8]) plain.box(hw - 0.7, hw - 0.62, 0, 0.85, waterZ + dz - 0.04, waterZ + dz + 0.04, charcoal);
  const orange = C(0xff7417), lid = C(0xf2f2f2);
  for (const dz of [-0.45, 0.35]) {
    plain.box(hw - 0.66, hw - 0.2, 0.9, 1.38, waterZ + dz - 0.22, waterZ + dz + 0.22, orange);
    plain.box(hw - 0.68, hw - 0.18, 1.38, 1.46, waterZ + dz - 0.24, waterZ + dz + 0.24, lid);
    plain.box(hw - 0.72, hw - 0.66, 1.0, 1.06, waterZ + dz - 0.03, waterZ + dz + 0.03, charcoal); // tap
  }
  const cupGeo = new THREE.CylinderGeometry(0.035, 0.028, 0.1, 8);
  for (let k = 0; k < 9; k++) hb.geo(cupGeo, m4.makeTranslation(hw - 0.5 + (k % 3) * 0.09, 0.95, waterZ + 0.72 - Math.floor(k / 3) * 0.09), C(0xf4f4f4));

  // ---- the door wall: double doors to the tunnel, the trophy ----
  plain.box(-1.3, 1.3, 0, 2.5, hd - 0.06, hd, C(0x23262c));
  plain.box(-1.22, -0.02, 0.04, 2.42, hd - 0.09, hd - 0.05, C(0x5c626c));
  plain.box(0.02, 1.22, 0.04, 2.42, hd - 0.09, hd - 0.05, C(0x5c626c));
  plain.box(-1.0, -0.15, 1.0, 1.06, hd - 0.15, hd - 0.09, metal);
  plain.box(0.15, 1.0, 1.0, 1.06, hd - 0.15, hd - 0.09, metal);
  // trophy: a golden ball on a column, on a dark wood plinth
  const tx = -4.8, tz = hd - 1.0;
  wood.box(tx - 0.4, tx + 0.4, 0, 1.0, tz - 0.4, tz + 0.4, walnutDark);
  const gold = C(0xf0c35a);
  const lathe = new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.2, 0.05], [0.14, 0.08], [0.06, 0.14], [0.05, 0.4], [0.09, 0.44], [0.0, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  hb.geo(lathe, m4.makeTranslation(tx, 1.0, tz), gold, 1.2);
  const ballG = new THREE.SphereGeometry(0.13, 16, 10).scale(1, 0.62, 0.62);
  hb.geo(ballG, m4.compose(new THREE.Vector3(tx, 1.52, tz), q.setFromEuler(e.set(0, 0.6, 0.35)), new THREE.Vector3(1, 1, 1)), gold, 1.2);

  // ---- meshes ----
  const mat = (b, map, extra = {}) => b.mesh(new THREE.MeshBasicMaterial({ map: map || null, vertexColors: true, fog: false, ...extra }));
  group.add(mat(carpet, photoTex('dirty_carpet')), mat(wall, photoTex('concrete_wall_008')), mat(wood, photoTex('american_walnut_veneer')), mat(plain));
  group.add(mat(glow, null, { toneMapped: false, side: THREE.DoubleSide }));
  group.add(mat(hb), mat(decal, atlas, { transparent: true, alphaTest: 0.3 }));
  const glowMesh = mat(fade, glowTex, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  glowMesh.renderOrder = 2;
  group.add(glowMesh);
  const myHelmet = mat(myHb);
  group.add(myHelmet);

  // your jersey, nameplate lit by a spot above
  const myJerseyTex = canvasTex(256, 256, (g) => drawJersey(g, 0, 0, U, o.me.number, o.me.last));
  const jz = LD * 0.55 - 0.02;
  const myJersey = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.88), new THREE.MeshBasicMaterial({ map: myJerseyTex, transparent: true, alphaTest: 0.3, fog: false }));
  myJersey.position.set(...mine.T(0, 1.26, jz));
  myJersey.rotation.y = mine.yaw;
  group.add(myJersey);
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), new THREE.MeshBasicMaterial({ map: canvasTex(64, 128, (g) => {
    const gr = g.createRadialGradient(32, 10, 2, 32, 40, 90);
    gr.addColorStop(0, 'rgba(255,240,200,0.55)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  spot.position.set(...mine.T(0, 1.4, LD + 0.04));
  spot.rotation.y = mine.yaw;
  spot.renderOrder = 3;
  group.add(spot);

  // a spotlight on the floor in front of your locker: you stand in it while you pick your gear
  const stage = new THREE.Group();
  const beamTex = canvasTex(16, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,246,225,0.05)'); gr.addColorStop(1, 'rgba(255,246,225,0.5)');
    g.fillStyle = gr; g.fillRect(0, 0, 16, 128);
  });
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false };
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.85, h - 0.05, 20, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, side: THREE.DoubleSide, ...add }));
  beam.position.y = (h - 0.05) / 2;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.95, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,244,220,0.8)'); gr.addColorStop(0.7, 'rgba(255,244,220,0.35)'); gr.addColorStop(1, 'rgba(255,244,220,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }), ...add }));
  pool.position.y = 0.012;
  beam.renderOrder = 4; pool.renderOrder = 3;
  stage.add(beam, pool);
  const gearAt = mine.T(0.75, 0, LD + 0.42);
  stage.position.set(gearAt[0], 0, gearAt[2]);
  stage.visible = false;
  group.add(stage);

  // signs: the matchup banner over the lockers, a slogan on the left wall, the TV, the door sign, the floor logo
  const banner = sign(7.4, 0.72, 1480, 144, (g, w, hh) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, css(team.primary, 0.45)); gr.addColorStop(0.5, css(team.primary, 0.95)); gr.addColorStop(1, css(team.primary, 0.45));
    g.fillStyle = gr; g.fillRect(0, 0, w, hh);
    g.fillStyle = css(team.secondary); g.fillRect(0, 0, w, 8); g.fillRect(0, hh - 8, w, 8);
    teamMark(g, team, 90, hh / 2, 110); teamMark(g, o.opp, w - 90, hh / 2, 110);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = disp(70, 800); g.fillText(`GAME DAY  ·  ${team.name.toUpperCase()} vs ${o.opp.name.toUpperCase()}`, w / 2, hh / 2 + 4, w - 300);
  });
  banner.position.set(0, LH + 0.62, -hd + 0.02);
  const slogan = sign(5.6, 0.7, 1120, 140, (g, w, hh) => {
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = disp(92, 800);
    g.fillText(o.slogan, w / 2, hh / 2 + 6, w - 20);
  }, true);
  slogan.position.set(-hw + 0.02, LH + 0.62, -0.6); slogan.rotation.y = Math.PI / 2;
  const tv = sign(tvW, tvH, 1024, 576, o.drawTV);
  tv.position.set(hw - 0.09, tvY, tvZ); tv.rotation.y = -Math.PI / 2;
  const doorSign = sign(2.2, 0.42, 660, 126, (g, w, hh) => {
    g.fillStyle = '#0d0f13'; g.fillRect(0, 0, w, hh);
    g.fillStyle = css(team.primary, 1.1); g.fillRect(0, hh - 12, w, 12);
    g.fillStyle = '#fff'; g.font = disp(62, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('TUNNEL  \u25B6  FIELD', w / 2, hh / 2 - 4);
  });
  doorSign.position.set(0, 2.85, hd - 0.03); doorSign.rotation.y = Math.PI;
  const plaque = sign(0.7, 0.2, 350, 100, (g, w, hh) => {
    g.fillStyle = '#1b1712'; g.fillRect(0, 0, w, hh); g.strokeStyle = '#c9a24a'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, hh - 8);
    g.fillStyle = '#e8c66a'; g.font = `800 34px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(o.trophyText, w / 2, hh / 2 + 2, w - 24);
  });
  plaque.position.set(tx, 0.75, tz - 0.405); plaque.rotation.y = Math.PI;
  const logo = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(512, 512, (g) => {
    g.beginPath(); g.arc(256, 256, 250, 0, Math.PI * 2); g.fillStyle = css(team.secondary, 0.85); g.fill();
    g.beginPath(); g.arc(256, 256, 226, 0, Math.PI * 2); g.fillStyle = css(team.primary, 0.75); g.fill();
    teamMark(g, team, 256, 256, 330);
  }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false }));
  logo.position.set(0, 0.008, 0.3);
  logo.renderOrder = 1;
  group.add(banner, slogan, tv, doorSign, plaque, logo);

  function sign(w, hh, pw, ph, draw, clear = false) {
    const t = canvasTex(pw, ph, (g, cw, ch) => { if (clear) g.clearRect(0, 0, cw, ch); draw(g, cw, ch); });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ map: t, transparent: clear, fog: false }));
  }

  // where things are (for objectives, teammates and the waypoint)
  const out = (L, d) => { const [x, , z] = L.T(0, 0, LD + d); return { x, z, yaw: L.yaw }; };
  return {
    group, tvMesh: tv, myJersey, myHelmet, spot, stage, gearAt: { x: gearAt[0], z: gearAt[2], yaw: mine.yaw },
    lockers: lockers.map((L) => ({ ...out(L, 0.75), i: L.i, mine: L === mine })),
    spots: {
      start: { x: 0, z: 2.6, yaw: 0 },
      locker: { ...out(mine, 0.7), wx: mine.cx, wy: 2.05, wz: mine.cz + LD + 0.3 },
      tv: { x: hw - 2.1, z: tvZ, wx: hw - 0.3, wy: tvY + tvH / 2 + 0.35, wz: tvZ, face: { x: hw, y: tvY, z: tvZ } },
      water: { x: hw - 1.3, z: waterZ, wx: hw - 0.4, wy: 1.95, wz: waterZ },
      huddle: { x: 0, z: 0.3, wx: 0, wy: 1.2, wz: 0.3 },
      door: { x: 0, z: hd - 0.7, wx: 0, wy: 2.85, wz: hd - 0.35 },
    },
  };
}

// A jersey on a hanger: body, sleeves, collar and stripes in the team's kit, the number big.
function drawJersey(g, x, y, U, num, name = null) {
  g.save(); g.translate(x, y);
  g.beginPath();
  g.moveTo(88, 22); g.quadraticCurveTo(128, 44, 168, 22); // collar
  g.lineTo(226, 46); g.lineTo(246, 112); g.lineTo(204, 124); g.lineTo(196, 98);
  g.lineTo(198, 246); g.lineTo(58, 246); g.lineTo(60, 98); g.lineTo(52, 124); g.lineTo(10, 112); g.lineTo(30, 46);
  g.closePath();
  g.fillStyle = css(U.jersey); g.fill();
  g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.stroke();
  // shading down the folds
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0.28)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)');
  g.fillStyle = gr; g.fill();
  // sleeve stripes and collar
  g.strokeStyle = css(U.trim); g.lineWidth = 8;
  g.beginPath(); g.moveTo(16, 100); g.lineTo(54, 110); g.moveTo(240, 100); g.lineTo(202, 110); g.stroke();
  g.lineWidth = 7; g.beginPath(); g.moveTo(88, 24); g.quadraticCurveTo(128, 46, 168, 24); g.stroke();
  // number (on the back: you see the name and number)
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (name) { g.fillStyle = css(U.numFill ?? 0xffffff); g.font = `800 22px ${FONT}`; g.fillText(name.toUpperCase(), 128, 70, 120); }
  g.font = disp(104, 800);
  g.lineWidth = 7; g.strokeStyle = css(U.numLine ?? U.trim); g.strokeText(String(num), 128, 160);
  g.fillStyle = css(U.numFill ?? 0xffffff); g.fillText(String(num), 128, 160);
  // hanger hook
  g.strokeStyle = '#9aa0a8'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 26); g.lineTo(128, 6); g.arc(122, 6, 6, 0, Math.PI, true); g.stroke();
  g.restore();
}
