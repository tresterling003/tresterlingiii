// The walk out to the field. In a big stadium: a concrete tunnel under the end-zone stands,
// team-colour paint and LED bars, banners, bunting at the mouth, smoke and photographers'
// flashes. At a high school: the team's inflatable tunnel on the track and a paper banner
// across the end zone to run through.
import * as THREE from 'three';
import { UVBuilder, photoTex, canvasTex, css, Flashes } from './gdkit.js';
import { teamMark, disp, FONT } from '../ui/panel.js';
import { FIELD } from '../core/util.js';
import { voronoiCells, tearSeeds } from './fracture.js';

export function buildWalkout(o) {
  // o: { team, opp, town (bool), mouthZ (big stadium: the stands' front), stadiumName }
  const team = o.team, group = new THREE.Group();
  const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
  const tc = C(team.primary), tc2 = C(team.secondary);
  const mats = [];
  const mat = (b, map, extra = {}) => { const m = b.mesh(new THREE.MeshBasicMaterial({ map: map || null, vertexColors: true, fog: false, ...extra })); mats.push(m); return m; };
  const out = { group, smoke: null, banner: null };

  if (!o.town) {
    // ---- concrete tunnel ----
    const Z0 = o.mouthZ, Z1 = Z0 + 27, HW = 2.6, LOW = 2.35, H = 3.2, ZL = Z0 + 3.6;
    const day = (z) => Math.exp(-Math.max(0, z - Z0) / 7);
    const light = (x, y, z) => (0.62 + 0.45 * day(z)) * (0.82 + 0.25 * y / H) * (1 - 0.12 * (x / HW) ** 2);
    const wall = new UVBuilder(2.4, light), floor = new UVBuilder(1.6, light), plain = new UVBuilder(1, light), glow = new UVBuilder(1, null), decal = new UVBuilder(1, light);
    const concrete = C(0xc4c8cf, 1.7);
    // walls with a team-colour lower band, the low lintel at the mouth then the taller tunnel
    for (const sx of [-1, 1]) {
      const x = sx * HW;
      const q = (y0, y1, z0, z1, col, B = wall) => sx < 0 ? B.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], col) : B.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], col);
      q(1.05, H, Z0, Z1, concrete);
      q(0, 1.05, Z0, Z1, tc.clone().multiplyScalar(0.85), plain);
      q(1.02, 1.08, Z0, Z1, tc2, plain);
    }
    wall.quad([HW, 0, Z1], [-HW, 0, Z1], [-HW, H, Z1], [HW, H, Z1], concrete.clone().multiplyScalar(0.7)); // back wall
    wall.quad([-HW, LOW, Z0], [HW, LOW, Z0], [HW, LOW, ZL], [-HW, LOW, ZL], concrete.clone().multiplyScalar(0.8)); // lintel underside
    wall.quad([-HW, LOW, ZL], [HW, LOW, ZL], [HW, H, ZL], [-HW, H, ZL], concrete.clone().multiplyScalar(0.8)); // step up
    wall.quad([-HW, H, ZL], [HW, H, ZL], [HW, H, Z1], [-HW, H, Z1], C(0x9a9ea6, 1.2)); // ceiling
    // the outside face around the mouth (seen from the field as you come out)
    floor.quad([-HW, 0.004, Z1], [HW, 0.004, Z1], [HW, 0.004, Z0 - 2], [-HW, 0.004, Z0 - 2], C(0x6a6e76, 3.2));
    plain.quad([-0.9, 0.008, Z1 - 0.5], [0.9, 0.008, Z1 - 0.5], [0.9, 0.008, Z0 - 1.6], [-0.9, 0.008, Z0 - 1.6], tc.clone().multiplyScalar(0.75)); // runner
    plain.quad([-0.95, 0.007, Z1 - 0.5], [0.95, 0.007, Z1 - 0.5], [0.95, 0.007, Z0 - 1.6], [-0.95, 0.007, Z0 - 1.6], tc2);
    // LED bars on the ceiling, team-colour light lines where wall meets ceiling
    for (let z = ZL + 1.5; z < Z1 - 0.5; z += 3) glow.quad([-1.4, H - 0.01, z - 0.12], [1.4, H - 0.01, z - 0.12], [1.4, H - 0.01, z + 0.12], [-1.4, H - 0.01, z + 0.12], C(0xf4f8ff, 1.1));
    for (const sx of [-1, 1]) glow.quad([sx * (HW - 0.01), H - 0.08, sx < 0 ? Z1 : ZL], [sx * (HW - 0.01), H - 0.08, sx < 0 ? ZL : Z1], [sx * (HW - 0.01), H - 0.02, sx < 0 ? ZL : Z1], [sx * (HW - 0.01), H - 0.02, sx < 0 ? Z1 : ZL], tc.clone().multiplyScalar(1.5));
    // doors at the back, staff coolers on a cart by the mouth
    plain.box(-1.2, 1.2, 0, 2.3, Z1 - 0.06, Z1 - 0.01, C(0x50555e), 'k');
    const orange = C(0xff7417);
    plain.box(1.6, 2.4, 0.3, 0.36, Z0 + 5, Z0 + 6.2, C(0x2a2c31));
    for (const dz of [0.2, 0.75]) { plain.box(1.7, 2.25, 0.36, 0.8, Z0 + 5 + dz - 0.2, Z0 + 5 + dz + 0.2, orange); plain.box(1.68, 2.27, 0.8, 0.86, Z0 + 5 + dz - 0.22, Z0 + 5 + dz + 0.22, C(0xf0f0f0)); }
    // painted wordmark along both walls
    const word = canvasTex(1024, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.font = disp(96, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`${team.name.toUpperCase()}  \u2022  ${team.city.toUpperCase()}`, w / 2, h / 2 + 6, w - 20);
    });
    for (const sx of [-1, 1]) {
      const x = sx * (HW - 0.01);
      for (const z0 of [Z0 + 7, Z0 + 16]) {
        const z1 = z0 + 7;
        if (sx < 0) decal.quadUV([x, 0.2, z1], [x, 0.2, z0], [x, 0.95, z0], [x, 0.95, z1], C(0xffffff), 0, 0, 1, 1);
        else decal.quadUV([x, 0.2, z0], [x, 0.2, z1], [x, 0.95, z1], [x, 0.95, z0], C(0xffffff), 0, 0, 1, 1);
      }
    }
    group.add(mat(wall, photoTex('concrete_wall_008')), mat(floor, photoTex('dirty_carpet')), mat(plain), mat(glow, null, { toneMapped: false, side: THREE.DoubleSide }), mat(decal, word, { transparent: true, alphaTest: 0.2 }));
    // hanging banners: GAME DAY and the matchup
    const banner = (text, sub, z, sx) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.2), new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(240, 440, (g, w, h) => {
        g.fillStyle = css(team.primary, 0.9); g.fillRect(0, 0, w, h);
        g.fillStyle = css(team.secondary); g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
        teamMark(g, team, w / 2, 120, 150);
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = disp(54, 800); g.fillText(text, w / 2, 280, w - 20);
        g.font = `700 26px ${FONT}`; g.fillText(sub, w / 2, 340, w - 20);
      }) }));
      m.position.set(sx * (HW - 0.02), 1.95, z); m.rotation.y = -sx * Math.PI / 2;
      group.add(m);
    };
    banner('GAME DAY', 'ONE TEAM', Z0 + 12, -1);
    banner('vs ' + o.opp.name.toUpperCase(), (o.stadiumName || '').toUpperCase(), Z0 + 12, 1);
    // bunting fans over the mouth, field side
    const bunt = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.5), new THREE.MeshBasicMaterial({ fog: false, transparent: true, side: THREE.DoubleSide, map: canvasTex(560, 90, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) {
        const cx = 70 + k * 140;
        for (const [r, col] of [[70, css(team.primary)], [52, '#ffffff'], [34, css(team.secondary)]]) {
          g.beginPath(); g.moveTo(cx - r, 0); g.arc(cx, 0, r, 0, Math.PI); g.closePath(); g.fillStyle = col; g.fill();
        }
      }
    }) }));
    bunt.position.set(0, LOW - 0.25, Z0 - 0.05);
    group.add(bunt);
    out.start = { x: 0, z: Z1 - 2.2, yaw: 0 };
    out.mouthZ = Z0;
    out.bounds = { x0: -HW + 0.35, x1: HW - 0.35, z1: Z1 - 0.4, zOpen: Z0 - 0.5 };
    out.crowd = { z: Z0 + 4, x: 1.2 };
    out.photogs = [[-3.6, Z0 - 2.4], [-2.6, Z0 - 4.2], [3.4, Z0 - 2.6], [2.5, Z0 - 4.6]];
    // smoke at the mouth
    const smokeTex = canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, 'rgba(235,238,242,0.75)'); gr.addColorStop(0.6, 'rgba(225,228,234,0.3)'); gr.addColorStop(1, 'rgba(220,224,230,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    out.smoke = [];
    for (let k = 0; k < 14; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
      sp.position.set((Math.random() - 0.5) * 4, 0.8, Z0 - 0.5 - Math.random() * 2);
      sp.userData = { vx: (Math.random() - 0.5) * 1.2, vy: 0.35 + Math.random() * 0.5, vz: -0.4 - Math.random() * 1.2, t: -k * 0.12, life: 3.5 + Math.random() * 2 };
      group.add(sp); out.smoke.push(sp);
    }
  } else {
    // ---- inflatable tunnel on the track, paper banner in the end zone ----
    const Z0 = FIELD.backZ + 0.6, Z1 = FIELD.backZ + 6.3, R = 2.3, seg = 14;
    const inf = new UVBuilder(1, (x, y, z) => 0.75 + 0.3 * (y / R));
    let k = 0;
    for (let z = Z0; z < Z1 - 0.01; z += 0.55, k++) {
      const z1 = Math.min(Z1, z + 0.55), col = k % 2 ? tc2.clone() : tc.clone();
      for (let i = 0; i < seg; i++) {
        const a0 = Math.PI * i / seg, a1 = Math.PI * (i + 1) / seg;
        const p = (a, zz) => [Math.cos(a) * R * 1.1, Math.sin(a) * R, zz];
        inf.quad(p(a0, z), p(a1, z), p(a1, z1), p(a0, z1), col);
      }
    }
    // a bigger lip at the mouth and a back wall with the logo
    for (let i = 0; i < seg; i++) {
      const a0 = Math.PI * i / seg, a1 = Math.PI * (i + 1) / seg;
      const p = (a, r, zz) => [Math.cos(a) * r * 1.1, Math.sin(a) * r, zz];
      inf.quad(p(a0, R, Z0), p(a1, R, Z0), p(a1, R + 0.5, Z0 - 0.15), p(a0, R + 0.5, Z0 - 0.15), tc2.clone());
    }
    group.add(mat(inf, null, { side: THREE.DoubleSide }));
    const back = new THREE.Mesh(new THREE.CircleGeometry(R, 24, 0, Math.PI).scale(1.1, 1, 1), new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide, map: canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = css(team.primary, 0.7); g.fillRect(0, 0, w, h); teamMark(g, team, w / 2, h * 0.62, 170);
    }) }));
    back.position.set(0, 0, Z1);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.9), new THREE.MeshBasicMaterial({ fog: false, transparent: true, side: THREE.DoubleSide, map: canvasTex(510, 135, (g, w, h) => {
      g.fillStyle = css(team.secondary); g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 4, h / 2 - 4, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = css(team.primary); g.font = disp(80, 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(team.name.toUpperCase(), w / 2, h / 2 + 4, w - 60);
    }) }));
    top.position.set(0, R + 0.75, Z0 - 0.2);
    group.add(back, top);
    // the paper banner, held up on two poles, rips in half when you run through
    const BZ = FIELD.goalZ + 5.5;
    const paper = canvasTex(1024, 400, (g, w, h) => {
      g.fillStyle = '#f7f4ec'; g.fillRect(0, 0, w, h);
      g.fillStyle = css(team.primary); g.fillRect(0, 0, w, 26); g.fillRect(0, h - 26, w, 26);
      g.font = disp(150, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 14; g.strokeStyle = css(team.secondary); g.strokeText(`GO ${team.name.toUpperCase()}!`, w / 2, h / 2 + 6, w - 60);
      g.fillStyle = css(team.primary); g.fillText(`GO ${team.name.toUpperCase()}!`, w / 2, h / 2 + 6, w - 60);
      // paint drips
      g.fillStyle = css(team.primary);
      for (let i = 0; i < 26; i++) { const x = 40 + Math.random() * (w - 80); g.fillRect(x, 26, 5, 10 + Math.random() * 40); }
    });
    // Voronoi fracture (world/fracture.js): the paper is cut into the cells of a Voronoi
    // diagram, small round the middle where you hit it. Pieces touching a pole stay on it and
    // swing open; the rest burst out and flutter down.
    const paperMat = new THREE.MeshBasicMaterial({ map: paper, side: THREE.DoubleSide, fog: false });
    const BW = 3, BH = 1.1;
    const cells = voronoiCells(tearSeeds(o.quest ? 26 : 44, -BW, -BH, BW, BH, 0, 0.15, 11), -BW, -BH, BW, BH);
    const halves = [], shards = [];
    const pivots = { '-1': new THREE.Group(), 1: new THREE.Group() };
    for (const side of [-1, 1]) { const pv = pivots[side]; pv.position.set(side * BW, 1.35, BZ); pv.userData = { side, fall: 0 }; halves.push(pv); group.add(pv); }
    for (const c of cells) {
      const side = c.poly.some(([x]) => x <= -BW + 1e-6) ? -1 : c.poly.some(([x]) => x >= BW - 1e-6) ? 1 : 0;
      // pinned pieces are drawn round their pole; loose ones round their own centre
      const ox = side ? side * BW : c.cx, oy = side ? 0 : c.cy;
      const pos = [], uv = [], idx = [];
      for (const [x, y] of c.poly) { pos.push(x - ox, y - oy, 0); uv.push((x + BW) / (2 * BW), (y + BH) / (2 * BH)); }
      for (let k = 1; k < c.poly.length - 1; k++) idx.push(0, k, k + 1);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, paperMat);
      if (side) { pivots[side].add(m); continue; }
      m.position.set(c.cx, 1.35 + c.cy, BZ);
      m.userData = { cx: c.cx, cy: c.cy, area: c.area, vel: null, spin: null, rest: false };
      shards.push(m); group.add(m);
    }
    const pole = new THREE.MeshBasicMaterial({ color: 0xbfc4cc, fog: false });
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.7, 6), pole); p.position.set(sx * 3.05, 1.35, BZ); group.add(p); }
    out.banner = { halves, shards, z: BZ, ripped: false };
    out.start = { x: 0, z: Z1 - 0.6, yaw: 0 };
    out.mouthZ = Z0;
    out.bounds = { x0: -1.9, x1: 1.9, z1: Z1 - 0.4, zOpen: Z0 - 0.3 };
    out.crowd = { z: Z0 + 3.2, x: 1.0 };
    out.photogs = [[-4.2, BZ - 1.2], [-3.6, BZ - 3.4], [4.0, BZ - 1.6], [3.4, BZ - 3.8]];
  }
  out.flashes = new Flashes(group, out.photogs.map(([x, z]) => ({ x: x + (x < 0 ? 0.25 : -0.25), y: 1.55, z: z + 0.3 })));
  // the high-school tunnel goes up beside the goalpost, not on it
  const ox = o.town ? -7.5 : 0;
  out.ox = ox;
  group.position.x = ox;
  out.start.x += ox; out.bounds.x0 += ox; out.bounds.x1 += ox;
  out.photogs = out.photogs.map(([x, z]) => [x + ox, z]);
  return out;
}
