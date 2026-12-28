// A small-town high school field for the start of a Road to Glory career: aluminium bleachers
// (the home side bigger, with a press box), a chain-link fence with banners, light poles, a
// scoreboard behind one end zone, a tree line and the town's water tower. Same interface as
// Stadium (crowd, fanCount, board canvas, ribbon text, benches, night) so the game can use
// either one.
import * as THREE from 'three';
import { FIELD, shade } from '../core/util.js';
import { Crowd } from './crowd.js';

const HW = FIELD.halfWidth, BZ = FIELD.backZ;
const FENCE_X = HW + 10.5, FENCE_Z = BZ + 7;

// Merged-geometry builder: boxes and quads with vertex colours, one draw call.
class Builder {
  constructor() { this.pos = []; this.col = []; }
  quad(a, b, c, d, color) {
    for (const p of [a, b, c, a, c, d]) { this.pos.push(p[0], p[1], p[2]); this.col.push(color.r, color.g, color.b); }
  }
  box(x0, x1, y0, y1, z0, z1, color, shadeSides = 0.78) {
    const top = color, side = color.clone().multiplyScalar(shadeSides), low = color.clone().multiplyScalar(shadeSides * 0.8);
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], top);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], side);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], side);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], low);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], low);
  }
  mesh(mat) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat || new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  }
}

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const css = (c) => '#' + c.toString(16).padStart(6, '0');

export class TownStadium {
  constructor(scene, home, away, gfx) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.gfx = gfx;
    this.home = home; this.away = away;
    this.small = true;
    this.build();
  }

  build() {
    const { home, away } = this;
    const B = new Builder();
    const alu = new THREE.Color(0xa9b0b8), aluDark = new THREE.Color(0x6d747c), steel = new THREE.Color(0x3d4249);
    const seats = [];
    const step = this.gfx.crowdStep || 1;

    // Bleachers: { side, rows, half-length }. Home (with the press box) on +X, visitors on -X.
    // each school's card gives its seats: bigger towns get taller bleachers and fuller ones
    const V = home.venue || {}, size = Math.min(1, (V.seats || 2400) / 3100);
    const homeRows = V.rows || Math.round(8 + 4 * size), fill = Math.max(0.3, Math.min(0.88, 0.25 + 0.6 * size));
    const stands = [
      { sx: 1, rows: homeRows, half: 38, x0: HW + 13 },
      { sx: -1, rows: Math.max(4, Math.round(homeRows * 0.6)), half: 24, x0: HW + 13 },
    ];
    for (const S of stands) {
      const depth = 0.8, rise = 0.42, base = 0.6;
      for (let r = 0; r < S.rows; r++) {
        const xa = S.x0 + r * depth, xb = xa + depth, y = base + r * rise;
        const X = (x) => S.sx * x;
        // seat plank (front half) and foot plank (back half, lower), seen from the field
        B.box(Math.min(X(xa), X(xa + depth * 0.45)), Math.max(X(xa), X(xa + depth * 0.45)), y - 0.25, y - 0.2, -S.half, S.half, aluDark);
        B.box(Math.min(X(xa + depth * 0.5), X(xb)), Math.max(X(xa + depth * 0.5), X(xb)), y - 0.05, y + 0.02, -S.half, S.half, alu);
        if (r % step === 0) {
          for (let z = -S.half + 0.6; z < S.half - 0.4; z += 0.62) {
            if (Math.abs(z) < 1.4 || Math.abs(Math.abs(z) - S.half * 0.55) < 1.0) continue; // aisles
            if (Math.random() > fill) continue; // empty spots: it's a small town
            seats.push({ x: X(xa + depth * 0.72), y: y + 0.02, z, dx: -S.sx, dz: 0, angle: Math.atan2(X(xa), z), tier: 1, f: r / (S.rows - 1), wide: 1, away: S.sx < 0 });
          }
        }
      }
      // front wall, back rail, end rails and the frame underneath
      const top = base + S.rows * rise, xBack = S.x0 + S.rows * depth;
      const xs = (a, b) => [Math.min(S.sx * a, S.sx * b), Math.max(S.sx * a, S.sx * b)];
      B.box(...xs(S.x0 - 0.1, S.x0), 0, base - 0.1, -S.half, S.half, new THREE.Color(shade(S.sx > 0 ? home.primary : away.primary, 0.6)));
      B.box(...xs(xBack, xBack + 0.06), top, top + 1.0, -S.half, S.half, aluDark);
      for (const ez of [-1, 1]) B.box(...xs(S.x0, xBack), base, top + 1.0, ez * S.half - 0.03, ez * S.half + 0.03, aluDark);
      for (let z = -S.half; z <= S.half + 0.01; z += 4) {
        B.box(...xs(xBack - 0.08, xBack), 0, top, z - 0.06, z + 0.06, steel);
        B.box(...xs(S.x0 + S.rows * depth * 0.5 - 0.06, S.x0 + S.rows * depth * 0.5 + 0.06), 0, base + S.rows * rise * 0.5, z - 0.06, z + 0.06, steel);
      }
      // press box on the home side
      if (S.sx > 0) {
        const px0 = xBack - 0.5, px1 = xBack + 3.2, py0 = top + 0.2, py1 = top + 3.6;
        B.box(px0, px1, py0, py1, -12, 12, new THREE.Color(0xd8d4c8));
        B.box(px0 - 0.4, px1 + 0.4, py1, py1 + 0.25, -12.6, 12.6, new THREE.Color(shade(home.primary, 0.7)));
        B.box(px0 + 0.8, px1, 0, py0, -1.5, 1.5, steel); // stair tower
        this.pressBox = { x: px0 - 0.02, y: (py0 + py1) / 2 + 0.3, h: py1 - py0 };
      }
    }
    this.fanCount = seats.length * 2;

    // chain-link fence round the field, posts every 3 m
    const postC = new THREE.Color(0x8a9199);
    for (const sx of [-1, 1]) for (let z = -FENCE_Z; z <= FENCE_Z; z += 3) B.box(sx * FENCE_X - 0.04, sx * FENCE_X + 0.04, 0, 1.3, z - 0.04, z + 0.04, postC);
    for (const sz of [-1, 1]) for (let x = -FENCE_X; x <= FENCE_X; x += 3) B.box(x - 0.04, x + 0.04, 0, 1.3, sz * FENCE_Z - 0.04, sz * FENCE_Z + 0.04, postC);
    for (const sx of [-1, 1]) B.box(sx * FENCE_X - 0.05, sx * FENCE_X + 0.05, 1.28, 1.36, -FENCE_Z, FENCE_Z, postC);
    for (const sz of [-1, 1]) B.box(-FENCE_X, FENCE_X, 1.28, 1.36, sz * FENCE_Z - 0.05, sz * FENCE_Z + 0.05, postC);

    // light poles: three a side, a lamp head on top aimed at the field
    this.lamps = [];
    for (const sx of [-1, 1]) for (const z of [-42, 0, 42]) {
      const x = sx * (sx > 0 ? HW + 26 : HW + 21);
      B.box(x - 0.22, x + 0.22, 0, 22, z - 0.22, z + 0.22, new THREE.Color(0x6b5a46), 0.85); // wooden pole
      B.box(x - 0.1, x + 0.1, 21.2, 21.5, z - 2.4, z + 2.4, steel); // crossarm
      this.lamps.push(new THREE.Vector3(x - sx * 0.6, 22.2, z));
    }

    // scoreboard posts behind the -Z end zone
    const sbZ = -(FENCE_Z + 5);
    for (const x of [-4.5, 4.5]) B.box(x - 0.18, x + 0.18, 0, 4.2, sbZ - 0.18, sbZ + 0.18, steel);
    // team benches on each sideline (the backs take the team colour)
    for (const sx of [-1, 1]) B.box(sx * (HW + 7.5) - 0.25, sx * (HW + 7.5) + 0.25, 0, 0.45, -14, 14, new THREE.Color(0x3a3f47));

    const solid = B.mesh();
    this.group.add(solid);

    // fence mesh: a see-through diamond pattern
    const chain = canvasTex(64, 64, (g) => {
      g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(190,198,206,0.9)'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath(); g.stroke();
    });
    chain.wrapS = chain.wrapT = THREE.RepeatWrapping;
    const fenceSide = (len) => {
      const t = chain.clone(); t.repeat.set(len / 0.7, 1.3 / 0.7); t.needsUpdate = true;
      return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.05 });
    };
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(FENCE_Z * 2, 1.3), fenceSide(FENCE_Z * 2));
      m.position.set(sx * FENCE_X, 0.65, 0); m.rotation.y = Math.PI / 2; this.group.add(m);
    }
    for (const sz of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(FENCE_X * 2, 1.3), fenceSide(FENCE_X * 2));
      m.position.set(0, 0.65, sz * FENCE_Z); this.group.add(m);
    }

    // banners hung on the home-side fence
    this.bannerTex = canvasTex(1024, 128, () => {});
    this.banners = [];
    for (const z of [-20, 20]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.1), new THREE.MeshLambertMaterial({ map: this.bannerTex, side: THREE.DoubleSide }));
      b.position.set(FENCE_X - 0.06, 0.7, z); b.rotation.y = -Math.PI / 2;
      // each banner shows one half of the canvas
      const uv = b.geometry.attributes.uv, i = this.banners.length;
      for (let k = 0; k < uv.count; k++) uv.setY(k, (uv.getY(k) > 0.5 ? 1 : 0.5) - i * 0.5);
      this.group.add(b); this.banners.push(b);
    }
    this.setRibbonText([`WELCOME TO ${home.stadium.toUpperCase()}`, '', `GO ${home.name.toUpperCase()}!`]);

    // press box sign and lit windows
    if (this.pressBox) {
      const P = this.pressBox;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(20, 1.1), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 64, (g, w, h) => {
        g.fillStyle = css(home.primary); g.fillRect(0, 0, w, h);
        g.font = '800 44px Jost, "Arial Black", sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(`${home.city.toUpperCase()} ${home.name.toUpperCase()}`, w / 2, h / 2 + 2);
      }) }));
      sign.position.set(P.x - 0.01, P.y + P.h / 2 - 0.25, 0); sign.rotation.y = -Math.PI / 2;
      this.windowMat = new THREE.MeshBasicMaterial({ color: 0xffe2a6, toneMapped: false });
      const win = new THREE.Mesh(new THREE.PlaneGeometry(22, 1.3), this.windowMat);
      win.position.set(P.x - 0.01, P.y - 0.5, 0); win.rotation.y = -Math.PI / 2;
      this.group.add(sign, win);
    }

    // lamp heads and their glow
    const fixtureTex = canvasTex(256, 112, (g) => {
      g.fillStyle = '#23262c'; g.fillRect(0, 0, 256, 112);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
        const x = 24 + c * 42, yy = 20 + r * 36;
        const gr = g.createRadialGradient(x, yy, 0, x, yy, 16);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#fff4dc'); gr.addColorStop(1, '#2a2b2e');
        g.fillStyle = gr; g.beginPath(); g.arc(x, yy, 15, 0, Math.PI * 2); g.fill();
      }
    });
    const glowTex = canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.1, 'rgba(255,248,232,0.8)'); gr.addColorStop(0.35, 'rgba(255,236,205,0.2)'); gr.addColorStop(1, 'rgba(255,230,200,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    this.glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9, toneMapped: false, fog: false });
    const headMat = new THREE.MeshBasicMaterial({ map: fixtureTex, side: THREE.DoubleSide, toneMapped: false, fog: false });
    for (const L of this.lamps) {
      const yaw = Math.atan2(-L.x, -L.z);
      const head = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.0), headMat);
      head.position.copy(L); head.rotation.set(-0.45, yaw, 0, 'YXZ');
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), this.glowMat);
      glow.position.copy(L).multiplyScalar(0.98); glow.renderOrder = 5;
      glow.onBeforeRender = (r, s, cam) => glow.quaternion.copy(cam.quaternion);
      this.group.add(head, glow);
    }

    // scoreboard (the game draws onto this canvas, like the big video boards)
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 1024; boardCanvas.height = 448;
    this.boardCanvas = boardCanvas;
    this.boardTex = new THREE.CanvasTexture(boardCanvas);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const sb = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(12.6, 6.0, 0.5), new THREE.MeshLambertMaterial({ color: 0x15171c }));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 5.1), new THREE.MeshBasicMaterial({ map: this.boardTex, toneMapped: false }));
    screen.position.z = 0.27;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 1.0), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 80, (g, w, h) => {
      g.fillStyle = css(home.primary); g.fillRect(0, 0, w, h);
      g.font = '800 54px Jost, "Arial Black", sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`HOME OF THE ${home.name.toUpperCase()}`, w / 2, h / 2 + 3);
    }) }));
    plate.position.set(0, -3.55, 0.26);
    sb.add(frame, screen, plate);
    sb.position.set(0, 4.2 + 4.05, sbZ);
    this.group.add(sb);

    // bench backs in team colours
    this.canopies = [];
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 28), new THREE.MeshLambertMaterial({ color: sx > 0 ? home.primary : away.primary }));
      c.position.set(sx * (HW + 7.8), 0.75, 0); c.userData.sx = sx;
      this.canopies.push(c); this.group.add(c);
    }

    // the town around it: a grass field to the horizon, a tree line, a water tower
    const ground = new THREE.Mesh(new THREE.CircleGeometry(700, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x3c522c }));
    ground.position.y = -0.08;
    this.group.add(ground);
    // the tree line: pines (three stacked cones) and round broadleaf trees, each its own green,
    // lit by the sun so they have a light and a shady side
    const merge = (parts) => {
      const P = [], N = [];
      for (const g of parts) { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); P.push(...n.attributes.position.array); N.push(...n.attributes.normal.array); }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      return out;
    };
    const pineGeo = merge([0, 1, 2].map((k) => new THREE.ConeGeometry(0.62 - k * 0.14, 0.5, 8).translate(0, 0.25 + k * 0.25, 0)));
    const leafGeo = merge([
      new THREE.IcosahedronGeometry(0.5, 1).scale(1, 0.8, 1).translate(0, 0.5, 0),
      new THREE.IcosahedronGeometry(0.34, 1).translate(0.28, 0.62, 0.1),
      new THREE.IcosahedronGeometry(0.32, 1).translate(-0.26, 0.58, -0.12),
    ]);
    const trees = 170;
    const pines = new THREE.InstancedMesh(pineGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), trees);
    const leafy = new THREE.InstancedMesh(leafGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), trees);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.3, 1, 5), new THREE.MeshLambertMaterial({ color: 0x4a3626 }), trees);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), tc = new THREE.Color();
    let np = 0, nl = 0;
    for (let i = 0; i < trees; i++) {
      const a = (i / trees) * Math.PI * 2 + Math.random() * 0.03, d = 95 + Math.random() * 70;
      const x = Math.sin(a) * d * 1.15, z = Math.cos(a) * d * 1.35;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28);
      if (Math.random() < 0.55) {
        const h = 10 + Math.random() * 9, w = 4.5 + Math.random() * 2.5;
        v.set(x, 1.6, z); sc.set(w, h, w); m.compose(v, q, sc); pines.setMatrixAt(np, m);
        pines.setColorAt(np++, tc.setHSL(0.3 + Math.random() * 0.06, 0.38 + Math.random() * 0.12, 0.17 + Math.random() * 0.07));
      } else {
        const h = 8 + Math.random() * 6, w = 7 + Math.random() * 4;
        v.set(x, 2.2, z); sc.set(w, h, w); m.compose(v, q, sc); leafy.setMatrixAt(nl, m);
        leafy.setColorAt(nl++, tc.setHSL(0.22 + Math.random() * 0.08, 0.4 + Math.random() * 0.15, 0.22 + Math.random() * 0.08));
      }
      v.set(x, 1.3, z); sc.set(1, 2.6, 1); m.compose(v, q, sc); trunk.setMatrixAt(i, m);
    }
    pines.count = np; leafy.count = nl;
    this.group.add(pines, leafy, trunk);
    const tower = new THREE.Group();
    const legMat = new THREE.MeshLambertMaterial({ color: 0x8e979f });
    for (let k = 0; k < 4; k++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 26, 6), legMat);
      const a = k * Math.PI / 2 + Math.PI / 4;
      leg.position.set(Math.cos(a) * 4.5, 13, Math.sin(a) * 4.5);
      tower.add(leg);
    }
    const tankTex = canvasTex(1024, 256, (g, w, h) => {
      g.fillStyle = '#c9d0d6'; g.fillRect(0, 0, w, h);
      g.font = '800 120px Jost, "Arial Black", sans-serif'; g.fillStyle = css(home.primary); g.textAlign = 'center'; g.textBaseline = 'middle';
      const name = (home.town || home.city).toUpperCase();
      const fit = Math.min(1, (w * 0.44) / g.measureText(name).width);
      for (const cx of [w / 4, (w * 3) / 4]) { g.save(); g.translate(cx, h / 2 + 6); g.scale(fit, 1); g.fillText(name, 0, 0); g.restore(); }
    });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 8, 28, 1), new THREE.MeshLambertMaterial({ map: tankTex }));
    tank.position.y = 29;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(8.2, 3.5, 28), legMat);
    cap.position.y = 34.7;
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(8, 28, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), legMat);
    bowl.position.y = 25;
    tower.add(tank, cap, bowl);
    tower.position.set(-150, 0, -170);
    tower.rotation.y = 0.6;
    this.group.add(tower);

    this.scenery(V.feature, stands);

    // crowd
    this.crowd = new Crowd(seats, home, away, { aa: this.gfx.crowdAA });
    this.group.add(this.crowd.mesh);
  }

  // What makes each school's field its own (from the team cards). One merged mesh, plain colours.
  scenery(kind, stands) {
    if (!kind) return;
    const F = new Builder(), C = (h) => new THREE.Color(h);
    const water = (cx, cz, rx, rz, color) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color }));
      m.scale.set(rx, 1, rz); m.position.set(cx, -0.03, cz); this.group.add(m);
    };
    const reeds = (cx, cz, rx, rz, n) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = 0.92 + Math.random() * 0.16;
        const x = cx + Math.cos(a) * rx * d, z = cz + Math.sin(a) * rz * d, h = 0.8 + Math.random() * 1.1;
        F.box(x - 0.04, x + 0.04, 0, h, z - 0.04, z + 0.04, C(Math.random() < 0.5 ? 0x5e6b33 : 0x7a7040), 0.9);
      }
    };
    const homeS = stands[0], top = 0.6 + homeS.rows * 0.42, xBack = homeS.x0 + homeS.rows * 0.8;
    if (kind === 'lake') {
      // Ridge Field: the lake off past the scoreboard end
      water(10, -112, 46, 17, 0x3f5f73);
    } else if (kind === 'pond') {
      // Minnow Bank: a reed pond behind the end zone, a footbridge over it
      const cz = FENCE_Z + 15;
      water(0, cz, 22, 8.5, 0x34584f);
      reeds(0, cz, 22, 8.5, 140);
      const wood = C(0x7b5a3c);
      F.box(10, 12.4, 0.5, 0.65, cz - 11, cz + 11, wood);
      for (const x of [10, 12.4]) {
        F.box(x - 0.05, x + 0.05, 0.65, 1.55, cz - 11, cz + 11, wood, 0.7);
        for (let z = cz - 11; z <= cz + 11.01; z += 2.75) F.box(x - 0.06, x + 0.06, 0, 1.6, z - 0.06, z + 0.06, wood, 0.7);
      }
    } else if (kind === 'chalk') {
      // Chalk Pit: the field sits in an old limestone cut, pale rock walls on both sides
      const bands = [0xd9cfb8, 0xcdbf9f, 0xe2d8c3, 0xc4b593, 0xd6c9ab];
      for (const sx of [-1, 1]) {
        const x0 = sx > 0 ? xBack + 14 : 60;
        for (let k = 0; k < 5; k++) {
          const xa = x0 + k * 3.5, y0 = k * 3.2;
          F.box(Math.min(sx * xa, sx * (xa + 40)), Math.max(sx * xa, sx * (xa + 40)), y0, y0 + 3.2 + (k === 4 ? 2 : 0), -150, 150, C(bands[k]), 0.84);
        }
      }
    } else if (kind === 'awning') {
      // Rooftop Field: a tin awning over the home bleachers at midfield
      const y = top + 4.3, x0 = homeS.x0 - 1.2, x1 = xBack + 3.8;
      for (let z = -16; z < 16; z += 0.5) F.box(x0, x1, y, y + 0.08, z, z + 0.5, C((z * 2) % 2 === 0 ? 0xa9afb3 : 0x8c9296), 0.8);
      for (const z of [-15.5, -5, 5, 15.5]) F.box(x0 + 0.1, x0 + 0.3, 0, y, z - 0.1, z + 0.1, C(0x6d747c));
    } else if (kind === 'mill') {
      // Mill Green: the old brick mill along the visitors' side, a smokestack at one end
      const brick = C(0x8a3d2c), x = -(HW + 36);
      F.box(x - 5, x, 0, 13, -72, 72, brick, 0.82);
      F.box(x - 5.3, x + 0.3, 13, 13.6, -72.3, 72.3, C(0x6e2f22));
      for (const y of [3, 7.5]) for (let z = -68; z < 68; z += 4.5) F.box(x, x + 0.06, y, y + 2.4, z, z + 2.2, C(0x1f2a30), 0.9);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 34, 14), new THREE.MeshLambertMaterial({ color: 0x7d3627 }));
      stack.position.set(x - 3, 17, 60); this.group.add(stack);
    }
    if (F.pos.length) this.group.add(F.mesh());
  }

  // Two banners on the home fence: the first and third lines the game sends.
  setRibbonText(lines) {
    const cv = this.bannerTex.image, g = cv.getContext('2d'), w = cv.width, h = cv.height;
    const draw = (text, y0) => {
      g.fillStyle = css(this.home.primary); g.fillRect(0, y0, w, h / 2);
      g.fillStyle = css(this.home.secondary); g.fillRect(0, y0, w, 5); g.fillRect(0, y0 + h / 2 - 5, w, 5);
      let size = 44;
      g.font = `800 ${size}px Jost, "Arial Black", sans-serif`;
      while (g.measureText(text).width > w - 40 && size > 20) { size -= 2; g.font = `800 ${size}px Jost, "Arial Black", sans-serif`; }
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, w / 2, y0 + h / 4 + 2);
    };
    draw(lines[0] || '', 0);
    draw(lines[2] || lines[1] || '', h / 2);
    this.bannerTex.needsUpdate = true;
  }

  setBenches(userTeam, oppTeam) {
    for (const c of this.canopies) c.material.color.set(c.userData.sx > 0 ? userTeam.primary : oppTeam.primary);
  }

  setNight(isNight) {
    this.glowMat.opacity = isNight ? 0.95 : 0.2;
    if (this.windowMat) this.windowMat.color.set(isNight ? 0xffe2a6 : 0x6d7a86);
  }

  update() {}
}
