// The stadium bowl: three seating tiers, suites, ribbon boards, light banks, roof canopy,
// end-zone video boards, sidelines and sky. Built from a handful of merged meshes so a
// Quest 1 can keep its frame rate.
import * as THREE from 'three';
import { FIELD, hex, shade } from '../core/util.js';
import { Crowd } from './crowd.js';

// Rounded-rectangle footprint around the field. Long axis (a) runs along Z.
const BASE = { a: 66, b: 40, r: 24 };

// Fixed-topology polyline of the ring offset outward by `off` metres: 4 corner arcs of
// ARC_SEG segments, joined by straight sides. Every ring has the same point count, so a
// band between two rings is just point + normal * (offB - offA).
const ARC_SEG = 12;
function ringPoly(off) {
  const a = BASE.a + off, b = BASE.b + off, r = BASE.r + off;
  const pts = [];
  const corners = [[b - r, a - r, 0], [-(b - r), a - r, Math.PI / 2], [-(b - r), -(a - r), Math.PI], [b - r, -(a - r), Math.PI * 1.5]];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= ARC_SEG; i++) {
      const t = a0 + (i / ARC_SEG) * (Math.PI / 2);
      pts.push({ x: cx + r * Math.cos(t), z: cz + r * Math.sin(t), nx: Math.cos(t), nz: Math.sin(t) });
    }
  }
  return pts;
}

// Sample seat positions evenly along the ring at spacing metres.
function sampleRing(off, spacing) {
  const a = BASE.a + off, b = BASE.b + off, r = BASE.r + off;
  // Long axis along Z (a), short along X (b).
  const segs = [];
  const straightZ = 2 * (a - r), straightX = 2 * (b - r);
  const arc = (Math.PI / 2) * r;
  // Go around: side +X straight (z from -(a-r) to a-r), corner, end +Z straight, corner, ...
  segs.push({ type: 'line', len: straightZ, f: (t) => ({ x: b, z: -(a - r) + t * straightZ, nx: 1, nz: 0 }) });
  segs.push({ type: 'arc', len: arc, f: (t) => { const ang = t * Math.PI / 2; return { x: (b - r) + r * Math.cos(ang), z: (a - r) + r * Math.sin(ang), nx: Math.cos(ang), nz: Math.sin(ang) }; } });
  segs.push({ type: 'line', len: straightX, f: (t) => ({ x: (b - r) - t * straightX, z: a, nx: 0, nz: 1 }) });
  segs.push({ type: 'arc', len: arc, f: (t) => { const ang = Math.PI / 2 + t * Math.PI / 2; return { x: -(b - r) + r * Math.cos(ang), z: (a - r) + r * Math.sin(ang), nx: Math.cos(ang), nz: Math.sin(ang) }; } });
  segs.push({ type: 'line', len: straightZ, f: (t) => ({ x: -b, z: (a - r) - t * straightZ, nx: -1, nz: 0 }) });
  segs.push({ type: 'arc', len: arc, f: (t) => { const ang = Math.PI + t * Math.PI / 2; return { x: -(b - r) + r * Math.cos(ang), z: -(a - r) + r * Math.sin(ang), nx: Math.cos(ang), nz: Math.sin(ang) }; } });
  segs.push({ type: 'line', len: straightX, f: (t) => ({ x: -(b - r) + t * straightX, z: -a, nx: 0, nz: -1 }) });
  segs.push({ type: 'arc', len: arc, f: (t) => { const ang = Math.PI * 1.5 + t * Math.PI / 2; return { x: (b - r) + r * Math.cos(ang), z: -(a - r) + r * Math.sin(ang), nx: Math.cos(ang), nz: Math.sin(ang) }; } });
  const total = segs.reduce((s, g) => s + g.len, 0);
  const out = [];
  const n = Math.floor(total / spacing);
  let si = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const s = i * spacing;
    while (s > acc + segs[si].len && si < segs.length - 1) { acc += segs[si].len; si++; }
    const p = segs[si].f((s - acc) / segs[si].len);
    p.s = s / total;
    out.push(p);
  }
  return out;
}

export const TIERS = [
  { rows: 34, depth: 0.85, rise: 0.4, off0: 0, y0: 2.4 },
  { rows: 20, depth: 0.9, rise: 0.52, off0: 33.0, y0: 21.5 },
  { rows: 40, depth: 0.82, rise: 0.62, off0: 54.0, y0: 38.5 },
];

function addQuad(pos, col, a, b, c, d, color) {
  pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
  for (let i = 0; i < 6; i++) col.push(color.r, color.g, color.b);
}

// Build a band (vertical or sloped) between two rings: inner (offA, yA) -> outer (offB, yB).
function band(pos, col, offA, yA, offB, yB, color) {
  const A = ringPoly(offA);
  const d = offB - offA;
  for (let i = 0; i < A.length; i++) {
    const p = A[i], q = A[(i + 1) % A.length];
    addQuad(pos, col,
      { x: p.x, y: yA, z: p.z }, { x: q.x, y: yA, z: q.z },
      { x: q.x + q.nx * d, y: yB, z: q.z + q.nz * d }, { x: p.x + p.nx * d, y: yB, z: p.z + p.nz * d }, color);
  }
}

function drawRibbon(home, away, text) {
  const cv = document.createElement('canvas');
  cv.width = 2048; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#050505'; g.fillRect(0, 0, 2048, 64);
  const items = text || [`${home.city.toUpperCase()} ${home.name.toUpperCase()}`, 'PRO GRIDIRON LEAGUE', 'MAKE SOME NOISE!', `WELCOME TO ${home.stadium.toUpperCase()}`, `${away.name.toUpperCase()} VS ${home.name.toUpperCase()}`];
  let x = 10;
  g.font = 'bold 40px Impact, "Arial Black", sans-serif';
  g.textBaseline = 'middle';
  let i = 0;
  while (x < 2048) {
    const t = items[i % items.length];
    g.fillStyle = i % 2 ? hex(home.primary) : '#ffffff';
    g.fillText(t, x, 34);
    x += g.measureText(t).width + 40;
    g.fillStyle = hex(home.secondary);
    g.fillRect(x - 26, 22, 12, 24);
    i++;
  }
  // LED dot grid
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 2048, 1);
  return cv;
}

export class Stadium {
  constructor(scene, home, away, quality) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.quality = quality;
    this.home = home; this.away = away;
    this.build();
  }

  build() {
    const { home, away } = this;
    const pos = [], col = [];
    const concrete = new THREE.Color(0x3b3f47);
    const concreteDark = new THREE.Color(0x24272d);
    const seatC = new THREE.Color(shade(home.primary, 0.55));
    const seatC2 = new THREE.Color(shade(home.secondary, 0.5));
    const seats = [];
    const density = this.quality === 'low' ? 2 : 1; // low: every other row
    let tierIdx = 0;
    for (const T of TIERS) {
      tierIdx++;
      for (let row = 0; row < T.rows; row++) {
        const off = T.off0 + row * T.depth;
        const y = T.y0 + row * T.rise;
        // riser (vertical) then tread (horizontal)
        band(pos, col, off, y, off, y + T.rise, concreteDark);
        band(pos, col, off, y + T.rise, off + T.depth, y + T.rise, row % 2 ? seatC : seatC2);
        if (row % density !== 0) continue;
        const ring = sampleRing(off + T.depth * 0.45, 1.0);
        for (let k = 0; k < ring.length; k++) {
          const p = ring[k];
          // aisles every 24 quads
          if (k % 24 === 0) continue;
          const angle = Math.atan2(p.x, p.z);
          seats.push({ x: p.x, y: y + T.rise + 0.12, z: p.z, dx: -p.nx, dz: -p.nz, angle, tier: tierIdx });
        }
      }
    }
    this.fanCount = seats.length * 2;

    // Field-level wall, front of each tier, back walls between tiers, suites
    const wallC = new THREE.Color(shade(home.primary, 0.45));
    band(pos, col, -0.2, 0, -0.2, TIERS[0].y0, wallC);
    band(pos, col, -0.2, TIERS[0].y0, 0, TIERS[0].y0, concrete);
    const t1 = TIERS[0], t2 = TIERS[1], t3 = TIERS[2];
    const t1top = t1.y0 + t1.rows * t1.rise, t1back = t1.off0 + t1.rows * t1.depth;
    const t2top = t2.y0 + t2.rows * t2.rise, t2back = t2.off0 + t2.rows * t2.depth;
    const t3top = t3.y0 + t3.rows * t3.rise, t3back = t3.off0 + t3.rows * t3.depth;
    band(pos, col, t1back, t1top + t1.rise, t2.off0 - 0.2, t1top + t1.rise, concrete); // concourse floor
    band(pos, col, t2.off0 - 0.2, t1top + t1.rise, t2.off0 - 0.2, t2.y0, concreteDark); // back wall to tier 2 front
    band(pos, col, t2back, t2top + t2.rise, t3.off0 - 0.2, t2top + t2.rise, concrete);
    band(pos, col, t3.off0 - 0.2, t2top + t2.rise, t3.off0 - 0.2, t3.y0, concreteDark); // wall up to tier 3 front
    band(pos, col, t3back, t3top + t3.rise, t3back, t3top + 6, concreteDark); // rear wall
    // Roof canopy (sloped ring reaching in over the upper deck)
    const roofC = new THREE.Color(0x1a1c22);
    band(pos, col, t3back, t3top + 6, t2.off0 + 6, t3top + 14, roofC);
    band(pos, col, t2.off0 + 6, t3top + 14, t2.off0 + 6, t3top + 16, new THREE.Color(0x2c3038));

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const bowl = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.group.add(bowl);

    // Fascia LED ribbon boards (front of tier 2 and tier 3)
    this.ribbonTex = new THREE.CanvasTexture(drawRibbon(home, away));
    this.ribbonTex.colorSpace = THREE.SRGBColorSpace;
    this.ribbonTex.wrapS = THREE.RepeatWrapping;
    const ribbonMat = new THREE.MeshBasicMaterial({ map: this.ribbonTex, side: THREE.DoubleSide });
    this.ribbons = [];
    for (const [off, y0, h] of [[t2.off0 - 0.25, t2.y0 - 2.6, 2.4], [t3.off0 - 0.25, t3.y0 - 2.8, 2.6], [-0.25, 0.25, 1.8]]) {
      const ring = ringPoly(off);
      const p = [], u = [];
      let perim = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const seg = Math.hypot(b.x - a.x, b.z - a.z);
        const u0 = perim / 40, u1 = (perim + seg) / 40;
        perim += seg;
        p.push(a.x, y0, a.z, b.x, y0, b.z, b.x, y0 + h, b.z, a.x, y0, a.z, b.x, y0 + h, b.z, a.x, y0 + h, a.z);
        u.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
      }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g2.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      const m = new THREE.Mesh(g2, ribbonMat);
      this.group.add(m);
      this.ribbons.push(m);
    }

    // Suite glass band (warm windows) between tier 1 and tier 2
    {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 32;
      const g = cv.getContext('2d');
      g.fillStyle = '#0d0f14'; g.fillRect(0, 0, 512, 32);
      for (let x = 0; x < 512; x += 16) {
        const lit = Math.random() < 0.85;
        g.fillStyle = lit ? `hsl(${35 + Math.random() * 15},80%,${55 + Math.random() * 20}%)` : '#1b2230';
        g.fillRect(x + 2, 6, 12, 20);
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      const ring = ringPoly(t2.off0 - 0.3);
      const p = [], u = [];
      let perim = 0;
      const y0 = t1top + t1.rise + 0.6, h = t2.y0 - 2.8 - y0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const seg = Math.hypot(b.x - a.x, b.z - a.z);
        const u0 = perim / 32, u1 = (perim + seg) / 32;
        perim += seg;
        p.push(a.x, y0, a.z, b.x, y0, b.z, b.x, y0 + h, b.z, a.x, y0, a.z, b.x, y0 + h, b.z, a.x, y0 + h, a.z);
        u.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
      }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g2.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      this.group.add(new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })));
    }

    // Light banks on the canopy rim: emissive panels + additive glow sprites
    {
      const lightRing = sampleRing(t2.off0 + 6.5, 14);
      const panelGeo = new THREE.PlaneGeometry(5, 2.2);
      const panels = new THREE.InstancedMesh(panelGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), lightRing.length);
      const glowTex = (() => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 64;
        const g = cv.getContext('2d');
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,250,235,0.55)'); gr.addColorStop(1, 'rgba(255,240,220,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
        return new THREE.CanvasTexture(cv);
      })();
      this.glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 });
      const glowGeo = new THREE.PlaneGeometry(16, 16);
      const glows = new THREE.InstancedMesh(glowGeo, this.glowMat, lightRing.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
      const y = t3top + 13;
      lightRing.forEach((p, i) => {
        v.set(p.x, y, p.z);
        // face the field centre, tilted down
        const yaw = Math.atan2(-p.x, -p.z);
        q.setFromEuler(new THREE.Euler(-0.5, yaw, 0, 'YXZ'));
        m.compose(v, q, s);
        panels.setMatrixAt(i, m);
        v.set(p.x * 0.985, y - 0.5, p.z * 0.985);
        m.compose(v, q, s);
        glows.setMatrixAt(i, m);
      });
      glows.renderOrder = 5;
      this.lightPanels = panels;
      this.lightGlows = glows;
      this.group.add(panels, glows);
    }

    // Crowd
    this.crowd = new Crowd(seats, home, away);
    this.group.add(this.crowd.mesh);

    // Video boards at each end, hung from the canopy
    this.boards = [];
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 1024; boardCanvas.height = 448;
    this.boardCanvas = boardCanvas;
    this.boardTex = new THREE.CanvasTexture(boardCanvas);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const boardMat = new THREE.MeshBasicMaterial({ map: this.boardTex });
    const frameMat = new THREE.MeshLambertMaterial({ color: 0x15171c });
    for (const sz of [-1, 1]) {
      const g = new THREE.Group();
      const w = 64, h = 28;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 2, h + 2, 2), frameMat);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), boardMat);
      screen.position.z = 1.05;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(w + 2, 2.2), ribbonMat);
      strip.position.set(0, -h / 2 - 2.4, 1.05);
      g.add(frame, screen, strip);
      g.position.set(0, t2top + 9, sz * (BASE.a + t2.off0 + 6));
      // face the field (-Z board faces +Z, +Z board faces -Z), tilted slightly down
      g.rotation.set(0.12, sz > 0 ? Math.PI : 0, 0, 'YXZ');
      // support cables up to the canopy
      for (const cx of [-w / 2 + 4, w / 2 - 4]) {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 30, 4), frameMat);
        cable.position.set(cx, h / 2 + 15, 0);
        g.add(cable);
      }
      this.group.add(g);
      this.boards.push(g);
    }

    // Sidelines: benches, cooling fans, a tunnel
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, 40), new THREE.MeshLambertMaterial({ color: 0x30343c }));
    this.canopies = [];
    for (const sx of [-1, 1]) {
      const b = bench.clone();
      b.position.set(sx * (FIELD.halfWidth + 11), 0.25, 0);
      this.group.add(b);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 40), new THREE.MeshLambertMaterial({ color: sx < 0 ? home.primary : away.primary }));
      canopy.position.set(sx * (FIELD.halfWidth + 11.2), 2.3, 0);
      canopy.userData.sx = sx;
      this.canopies.push(canopy);
      this.group.add(canopy);
    }
    // Tunnel mouth in the near end zone wall
    const tunnel = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshBasicMaterial({ color: 0x050505 }));
    tunnel.position.set(0, 2.0, BASE.a - 0.4);
    tunnel.rotation.y = Math.PI;
    this.group.add(tunnel);
    const tunnelLabel = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.2), new THREE.MeshBasicMaterial({ color: home.primary }));
    tunnelLabel.position.set(0, 4.6, BASE.a - 0.45);
    tunnelLabel.rotation.y = Math.PI;
    this.group.add(tunnelLabel);

    this.ribbonOffset = 0;
  }

  setRibbonText(lines) {
    const cv = drawRibbon(this.home, this.away, lines);
    this.ribbonTex.image = cv;
    this.ribbonTex.needsUpdate = true;
  }

  // Your team's bench is on the +X sideline.
  setBenches(userTeam, oppTeam) {
    for (const c of this.canopies) c.material.color.set(c.userData.sx > 0 ? userTeam.primary : oppTeam.primary);
  }

  setNight(isNight) {
    this.glowMat.opacity = isNight ? 0.9 : 0.25;
  }

  update(dt) {
    this.ribbonOffset = (this.ribbonOffset + dt * 0.08) % 1;
    this.ribbonTex.offset.x = this.ribbonOffset;
  }
}
