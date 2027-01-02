// The stadium bowl: three seating tiers, suites, ribbon boards, light banks, roof canopy,
// end-zone video boards, sidelines and sky. Built from a handful of merged meshes so a
// Quest 1 can keep its frame rate.
import * as THREE from 'three';
import { benchGeometry, brushedMetal, Merger, rng } from './greeble.js';
import { FIELD, hex, shade } from '../core/util.js';
import { Crowd } from './crowd.js';
import { buildTrees } from './trees.js';

// Rounded-rectangle footprint around the field. Long axis (a) runs along Z.
export const BASE = { a: 66, b: 40, r: 24 };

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

// The ring as 8 segments (4 straights, 4 corner arcs). Straights keep the same length at
// every offset and arcs keep the same angles, so positions given per segment line up radially.
function ringSegs(off) {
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
  return segs;
}

// Aisle centres as (segment, t) pairs: 5 per long side, 2 per end, 3 per corner.
const AISLES = (() => {
  const out = [];
  const per = [5, 3, 2, 3, 5, 3, 2, 3];
  per.forEach((n, si) => { for (let i = 0; i < n; i++) out.push({ si, t: (i + 0.5) / n, vom: si % 4 === 0 && i % 2 === 1 }); });
  return out;
})();

// Sample seat positions evenly along the ring at spacing metres.
function sampleRing(off, spacing) {
  const segs = ringSegs(off);
  const total = segs.reduce((s, g) => s + g.len, 0);
  const out = [];
  const n = Math.floor(total / spacing);
  let si = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const s = i * spacing;
    while (s > acc + segs[si].len && si < segs.length - 1) { acc += segs[si].len; si++; }
    const t = (s - acc) / segs[si].len;
    const p = segs[si].f(t);
    p.s = s / total; p.si = si; p.t = t; p.slen = segs[si].len;
    out.push(p);
  }
  return out;
}

export const TIERS = [
  { rows: 34, depth: 0.85, rise: 0.4, off0: 0, y0: 2.4 },
  { rows: 20, depth: 0.9, rise: 0.52, off0: 33.0, y0: 21.5 },
  { rows: 40, depth: 0.82, rise: 0.62, off0: 54.0, y0: 38.5 },
];

// ---- Sunlight: which parts of the bowl (and the field) the open-air stands shade ----
// Height of the bowl's top surface at ring offset o (metres out from the base ring), 0 outside.
const T_END = TIERS.map((T) => ({ o0: T.off0, o1: T.off0 + T.rows * T.depth, y0: T.y0 + T.rise, y1: T.y0 + (T.rows + 1) * T.rise }));
// The stadium's shape. Open-air (day) games are played in the open bowl, like a big college
// stadium: one deck all the way round, upper decks only along the sidelines (and a press box on
// one), so the sky and the trees show over the end zones. Night games keep the three-deck bowl
// under its canopy.
const SHAPE = { open: false, box: null, top: 0 };
const UPPER_NX = 0.55; // the upper deck runs round the corners while the ring faces this much sideways
// |x| of the outward normal of the base ring nearest (x, z): 1 along the sidelines, 0 behind the end zones
function ringNx(x, z) {
  const qx = Math.abs(x) - (BASE.b - BASE.r), qz = Math.abs(z) - (BASE.a - BASE.r);
  if (qx > 0 && qz > 0) return qx / Math.hypot(qx, qz);
  if (qz <= 0 && qx > 0) return 1;
  if (qx <= 0 && qz > 0) return 0;
  return qx > qz ? 1 : 0;
}
function bowlHeight(o, upper = true) {
  if (o < 0) return 0;
  let h = 2.4;
  const n = SHAPE.open ? (upper ? 2 : 1) : 3;
  for (let k = 0; k < n; k++) {
    const T = T_END[k];
    if (o < T.o0 - 0.2) return h; // the concourse in front of this tier
    if (o <= T.o1) return T.y0 + (o - T.o0) / (T.o1 - T.o0) * (T.y1 - T.y0);
    h = T.y1;
  }
  if (SHAPE.open) return o < T_END[n - 1].o1 + (upper ? 0.6 : 4.2) ? h + 1.2 : 0; // a parapet, then outside
  return o < T_END[n - 1].o1 + 0.6 ? h + 6 : 0; // the rear wall, then outside
}
// Distance out from the base ring (negative inside it).
function ringOffset(x, z) {
  const qx = Math.abs(x) - (BASE.b - BASE.r), qz = Math.abs(z) - (BASE.a - BASE.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - BASE.r;
}
const TOP_Y = TIERS[2].y0 + (TIERS[2].rows + 1) * TIERS[2].rise + 6.5;
const topY = () => (SHAPE.open ? SHAPE.top : TOP_Y);
// Can the point see the sun (S: unit vector toward it), or do the stands block it?
export function bowlSunLit(x, y, z, S, t0 = 0.8) {
  if (S.y <= 0.01) return 0;
  const TY = topY(), Bx = SHAPE.box;
  for (let t = t0; t < 600;) {
    const py = y + S.y * t;
    if (py > TY) return 1;
    const px = x + S.x * t, pz = z + S.z * t;
    const o = ringOffset(px, pz);
    if (o > 0 && py < bowlHeight(o, !SHAPE.open || ringNx(px, pz) >= UPPER_NX) - 0.05) return 0;
    if (Bx && px > Bx.x0 && px < Bx.x1 && pz > Bx.z0 && pz < Bx.z1 && py > Bx.y0 && py < Bx.y1) return 0; // the press box
    t += 0.6 + t * 0.035;
  }
  return 1;
}

function addQuad(pos, col, a, b, c, d, color) {
  pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
  for (let i = 0; i < 6; i++) col.push(color.r, color.g, color.b);
}

// Build a band (vertical or sloped) between two rings: inner (offA, yA) -> outer (offB, yB).
// hole: leave a gap this many metres either side of centre in the +Z end wall (the tunnel)
// keep(p, q): only the stretches of ring it returns true for (the open bowl's upper decks)
function band(pos, col, offA, yA, offB, yB, color, hole = 0, keep = null) {
  const A = ringPoly(offA);
  const d = offB - offA;
  const quad = (p, q) => addQuad(pos, col,
    { x: p.x, y: yA, z: p.z }, { x: q.x, y: yA, z: q.z },
    { x: q.x + q.nx * d, y: yB, z: q.z + q.nz * d }, { x: p.x + p.nx * d, y: yB, z: p.z + p.nz * d }, color);
  for (let i = 0; i < A.length; i++) {
    const p = A[i], q = A[(i + 1) % A.length];
    if (keep && !keep(p, q)) continue;
    if (hole && p.nz > 0.999 && q.nz > 0.999 && p.x > hole && q.x < -hole) {
      quad(p, { ...p, x: hole }); quad({ ...q, x: -hole }, q);
    } else quad(p, q);
  }
}

function drawRibbon(home, away, text) {
  const cv = document.createElement('canvas');
  cv.width = 2048; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#050505'; g.fillRect(0, 0, 2048, 64);
  const items = text || [`${home.city.toUpperCase()} ${home.name.toUpperCase()}`, 'PRO GRIDIRON LEAGUE', 'MAKE SOME NOISE!', `WELCOME TO ${home.stadium.toUpperCase()}`, `${away.name.toUpperCase()} VS ${home.name.toUpperCase()}`];
  let x = 10;
  g.font = '800 40px "Jost", Impact, "Arial Black", sans-serif';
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
  // opts.open: the open bowl for day games (see SHAPE)
  constructor(scene, home, away, gfx, opts = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.gfx = gfx;
    this.open = !!opts.open;
    this.staffX = BASE.b - 1.1; // where the game staff stand, just inside the field wall
    this.home = home; this.away = away;
    this.build();
  }

  build() {
    const { home, away } = this;
    const pos = [], col = [];
    // the open day bowl is pale, sun-bleached concrete (its aisles and the gaps between fans read
    // grey, as in daylight); the night bowl is dark under its canopy
    const concrete = new THREE.Color(this.open ? 0x8e9299 : 0x3b3f47);
    const concreteDark = new THREE.Color(this.open ? 0x6f737a : 0x24272d);
    const seatC = new THREE.Color(shade(home.primary, 0.55));
    const seats = [];
    const density = this.gfx.crowdStep; // low: every other row
    const stairC = new THREE.Color(this.open ? 0xaaaeb4 : 0x5a5f69);
    const tmpC = new THREE.Color();
    const ao = (c, k) => tmpC.copy(c).multiplyScalar(k);
    const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const VOM = { from: 13, to: 19 }; // tier-1 rows taken by tunnel entrances
    const open = this.open;
    SHAPE.open = open; SHAPE.box = null; SHAPE.top = 0;
    const sideK = (p) => !open || Math.abs(p.nx) >= UPPER_NX;
    const keepUp = open ? (p, q) => sideK(p) && sideK(q) : null;    // where the upper deck stands
    const keepEnd = open ? (p, q) => !(sideK(p) && sideK(q)) : null; // where it doesn't
    let tierIdx = 0;
    for (const T of open ? TIERS.slice(0, 2) : TIERS) {
      tierIdx++;
      const keep = tierIdx === 2 ? keepUp : null;
      for (let row = 0; row < T.rows; row++) {
        const off = T.off0 + row * T.depth;
        const y = T.y0 + row * T.rise;
        const f = row / (T.rows - 1);
        // darker toward the back, most of all under the deck above and the roof
        const k = tierIdx === 1 ? 1 - 0.38 * smoothstep(0.55, 1, f) : tierIdx === 2 ? 0.9 - 0.25 * f : 1 - 0.5 * smoothstep(0.35, 1, f);
        // riser (vertical) then tread (horizontal)
        band(pos, col, off, y, off, y + T.rise, ao(concreteDark, k), 0, keep);
        band(pos, col, off, y + T.rise, off + T.depth, y + T.rise, ao(seatC, k * (row % 2 ? 0.92 : 1)), 0, keep); // one seat colour, like a real bowl
        // stair strip on every aisle, one step per row
        const segs = ringSegs(off), segs2 = ringSegs(off + T.depth);
        for (const A of AISLES) {
          if (tierIdx === 1 && A.vom && row >= VOM.from && row <= VOM.to) continue;
          const p = segs[A.si].f(A.t), q = segs2[A.si].f(A.t);
          if (keep && !sideK(p)) continue;
          const tx = -p.nz, tz = p.nx, w = 0.6;
          const yy = y + T.rise + 0.015;
          addQuad(pos, col, { x: p.x - tx * w, y: yy, z: p.z - tz * w }, { x: p.x + tx * w, y: yy, z: p.z + tz * w },
            { x: q.x + tx * w, y: yy, z: q.z + tz * w }, { x: q.x - tx * w, y: yy, z: q.z - tz * w }, ao(stairC, k));
        }
        if (row % density !== 0) continue;
        // far decks: one quad shows four fans instead of two (Quest profile)
        const wide = tierIdx >= this.gfx.wideFrom ? 2 : 1;
        const ring = sampleRing(off + T.depth * 0.45, wide);
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i];
          if (keep && Math.abs(p.nx) < 0.6) continue; // (the deck's last quad ends at 52.5 degrees)
          let skip = false;
          for (const A of AISLES) {
            if (A.si !== p.si) continue;
            const dist = Math.abs(p.t - A.t) * p.slen;
            const vom = tierIdx === 1 && A.vom && row >= VOM.from - 1 && row <= VOM.to;
            if (dist < (vom ? 2.3 : 0.75) + (wide - 1) * 0.5) { skip = true; break; }
          }
          if (skip) continue;
          const angle = Math.atan2(p.x, p.z);
          // which section (between two aisles) this seat is in: the crowd colours alternate by section
          let sec = 0;
          for (const A of AISLES) if (A.si < p.si || (A.si === p.si && A.t < p.t)) sec++;
          seats.push({ x: p.x, y: y + T.rise + 0.12, z: p.z, dx: -p.nx, dz: -p.nz, angle, tier: tierIdx, f, wide, sec });
        }
      }
    }
    // Tunnel entrances (vomitories) cut into the lower bowl: dark mouth, concrete lintel and side walls.
    {
      const T = TIERS[0];
      const off = T.off0 + VOM.from * T.depth, y0 = T.y0 + VOM.from * T.rise + T.rise;
      const back = T.off0 + (VOM.to + 1) * T.depth, yTop = T.y0 + (VOM.to + 1) * T.rise + T.rise;
      const dark = new THREE.Color(0x07080a), lintel = new THREE.Color(0x4a4f58);
      for (const A of AISLES) {
        if (!A.vom) continue;
        const p = ringSegs(back)[A.si].f(A.t);
        const q = ringSegs(off)[A.si].f(A.t);
        const tx = -p.nz, tz = p.nx, w = 1.9;
        addQuad(pos, col, { x: p.x - tx * w, y: y0, z: p.z - tz * w }, { x: p.x + tx * w, y: y0, z: p.z + tz * w },
          { x: p.x + tx * w, y: yTop - 0.4, z: p.z + tz * w }, { x: p.x - tx * w, y: yTop - 0.4, z: p.z - tz * w }, dark);
        addQuad(pos, col, { x: p.x - tx * w, y: yTop - 0.4, z: p.z - tz * w }, { x: p.x + tx * w, y: yTop - 0.4, z: p.z + tz * w },
          { x: p.x + tx * w, y: yTop + 0.25, z: p.z + tz * w }, { x: p.x - tx * w, y: yTop + 0.25, z: p.z - tz * w }, lintel);
        for (const sgn of [-1, 1]) {
          addQuad(pos, col, { x: q.x + sgn * tx * w, y: y0, z: q.z + sgn * tz * w }, { x: p.x + sgn * tx * w, y: y0, z: p.z + sgn * tz * w },
            { x: p.x + sgn * tx * w, y: yTop + 0.25, z: p.z + sgn * tz * w }, { x: q.x + sgn * tx * w, y: y0 + 0.9, z: q.z + sgn * tz * w }, ao(concrete, 0.8));
        }
        addQuad(pos, col, { x: q.x - tx * w, y: y0 + 0.01, z: q.z - tz * w }, { x: q.x + tx * w, y: y0 + 0.01, z: q.z + tz * w },
          { x: p.x + tx * w, y: y0 + 0.01, z: p.z + tz * w }, { x: p.x - tx * w, y: y0 + 0.01, z: p.z - tz * w }, ao(concrete, 0.7));
      }
    }
    this.fanCount = seats.reduce((a, q) => a + q.wide * 2, 0);

    // Field-level wall, front of each tier, back walls between tiers, suites
    const wallC = open ? new THREE.Color(0x7d8189) : new THREE.Color(shade(home.primary, 0.45));
    band(pos, col, -0.2, 0, -0.2, TIERS[0].y0, wallC, 2.6); // (a gap for the tunnel, behind its dark mouth)
    band(pos, col, -0.2, TIERS[0].y0, 0, TIERS[0].y0, concrete);
    const t1 = TIERS[0], t2 = TIERS[1], t3 = TIERS[2];
    const t1top = t1.y0 + t1.rows * t1.rise, t1back = t1.off0 + t1.rows * t1.depth;
    const t2top = t2.y0 + t2.rows * t2.rise, t2back = t2.off0 + t2.rows * t2.depth;
    const t3top = t3.y0 + t3.rows * t3.rise, t3back = t3.off0 + t3.rows * t3.depth;
    band(pos, col, t1back, t1top + t1.rise, t2.off0 - 0.2, t1top + t1.rise, concrete); // concourse floor
    if (open) {
      const fl = t1top + t1.rise;
      band(pos, col, t2.off0 - 0.2, fl, t2.off0 - 0.2, fl + 1.1, concrete, 0, keepEnd); // parapet behind the end zone stands
      band(pos, col, t2.off0 - 0.2, fl, t2.off0 - 0.2, t2.y0, concreteDark, 0, keepUp); // up to the upper deck
      band(pos, col, t2back, t2top + t2.rise, t2back, t2top + t2.rise + 1.2, concrete, 0, keepUp); // its rear parapet
      // the upper decks end round the corners: close each end with a wall that follows the steps
      const R = ringPoly(0), sideC = ao(concrete, 0.92);
      for (let k = 0; k < R.length; k++) {
        const a = R[k], b = R[(k + 1) % R.length];
        if (sideK(a) === sideK(b)) continue;
        const p = sideK(a) ? a : b;
        const at = (o, y) => ({ x: p.x + p.nx * o, y, z: p.z + p.nz * o });
        addQuad(pos, col, at(t2.off0 - 0.2, fl), at(t2.off0, fl), at(t2.off0, t2.y0), at(t2.off0 - 0.2, t2.y0), sideC);
        for (let r = 0; r < t2.rows; r++) {
          const o0 = t2.off0 + r * t2.depth, o1 = o0 + t2.depth, yt = t2.y0 + (r + 1) * t2.rise;
          addQuad(pos, col, at(o0, fl), at(o1, fl), at(o1, yt), at(o0, yt), sideC);
        }
        addQuad(pos, col, at(t2back, fl), at(t2back + 0.3, fl), at(t2back + 0.3, t2top + t2.rise + 1.2), at(t2back, t2top + t2.rise + 1.2), sideC);
      }
    } else {
      band(pos, col, t2.off0 - 0.2, t1top + t1.rise, t2.off0 - 0.2, t2.y0, concreteDark); // back wall to tier 2 front
      band(pos, col, t2back, t2top + t2.rise, t3.off0 - 0.2, t2top + t2.rise, concrete);
      band(pos, col, t3.off0 - 0.2, t2top + t2.rise, t3.off0 - 0.2, t3.y0, concreteDark); // wall up to tier 3 front
      band(pos, col, t3back, t3top + t3.rise, t3back, t3top + 6, concreteDark); // rear wall
    }
    // Roof canopy (sloped ring reaching in over the upper deck). Its own mesh: day games are
    // played open-air, under the sky.
    const roofC = new THREE.Color(0x1a1c22);
    const rpos = [], rcol = [];
    band(rpos, rcol, t3back, t3top + 6, t2.off0 + 6, t3top + 14, roofC);
    band(rpos, rcol, t2.off0 + 6, t3top + 14, t2.off0 + 6, t3top + 16, new THREE.Color(0x2c3038));

    const bowlMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const mk = (P, Cc) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, bowlMat);
    };
    this.bowl = mk(pos, col);
    this.bowlBase = Float32Array.from(col);
    this.group.add(this.bowl);
    this.roof = open ? null : mk(rpos, rcol);
    if (this.roof) this.group.add(this.roof);
    this.buildGreebles({ t1, t2, t3, t2top, t3top, t2back, t3back, sideK });

    // Fascia LED ribbon boards (front of tier 2 and tier 3)
    this.ribbonTex = new THREE.CanvasTexture(drawRibbon(home, away));
    this.ribbonTex.colorSpace = THREE.SRGBColorSpace;
    this.ribbonTex.wrapS = THREE.RepeatWrapping;
    const ribbonMat = this.ribbonMat = new THREE.MeshBasicMaterial({ map: this.ribbonTex, side: THREE.DoubleSide, toneMapped: false });
    this.ribbons = [];
    // the upper fascia: a plain dark band with a team stripe and the odd wordmark (a bowl
    // wrapped in three rings of scrolling text looked busy and cheap)
    const fasciaMat = (() => {
      const cv = document.createElement('canvas');
      cv.width = 2048; cv.height = 64;
      const g = cv.getContext('2d');
      g.fillStyle = '#16181d'; g.fillRect(0, 0, 2048, 64);
      g.fillStyle = hex(home.primary); g.fillRect(0, 0, 2048, 5); g.fillRect(0, 59, 2048, 5);
      g.font = '800 38px "Jost", Impact, "Arial Black", sans-serif';
      g.textBaseline = 'middle'; g.textAlign = 'center';
      g.fillStyle = 'rgba(255,255,255,0.82)';
      g.fillText(`${home.city.toUpperCase()}  ${home.name.toUpperCase()}`, 1024, 34);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
      return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
    })();
    // the open bowl's field wall: painted concrete with a padded team-colour cap, no LED
    const fieldWallMat = (() => {
      const cv = document.createElement('canvas');
      cv.width = 1024; cv.height = 64;
      const g = cv.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, '#d4d6da'); gr.addColorStop(1, '#b4b7bd');
      g.fillStyle = gr; g.fillRect(0, 0, 1024, 64);
      g.fillStyle = 'rgba(0,0,0,0.10)';
      for (let x = 0; x < 1024; x += 64) g.fillRect(x, 8, 2, 56); // panel joints
      g.fillStyle = hex(home.primary); g.fillRect(0, 0, 1024, 7); g.fillRect(0, 56, 1024, 5);
      g.fillStyle = '#f2f2f2'; g.fillRect(0, 7, 1024, 3); g.fillRect(0, 53, 1024, 3);
      g.font = '800 30px "Jost", Impact, "Arial Black", sans-serif';
      g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = hex(home.primary);
      g.fillText(home.name.toUpperCase(), 512, 32);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
      return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
    })();
    const strips = open
      ? [[t2.off0 - 0.25, t2.y0 - 2.6, 2.4, ribbonMat, 40, keepUp], [-0.25, 0.0, 2.4, fieldWallMat, 34, null]]
      : [[t2.off0 - 0.25, t2.y0 - 2.6, 2.4, ribbonMat, 40, null], [t3.off0 - 0.25, t3.y0 - 2.8, 2.6, fasciaMat, 90, null], [-0.25, 0.25, 1.8, ribbonMat, 40, null]];
    for (const [off, y0, h, mat, uLen, keepS] of strips) {
      const ring = ringPoly(off);
      const p = [], u = [];
      let perim = 0;
      const strip = (a, b, u0, u1) => {
        p.push(a.x, y0, a.z, b.x, y0, b.z, b.x, y0 + h, b.z, a.x, y0, a.z, b.x, y0 + h, b.z, a.x, y0 + h, a.z);
        u.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
      };
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const seg = Math.hypot(b.x - a.x, b.z - a.z);
        const u0 = perim / uLen, u1 = (perim + seg) / uLen;
        perim += seg;
        if (keepS && !keepS(a, b)) continue;
        // the field-level board leaves a gap at the tunnel in the +Z end (the team walks out there)
        if (off === -0.25 && a.nz > 0.999 && b.nz > 0.999 && a.x > 2.6 && b.x < -2.6) {
          const f0 = (a.x - 2.6) / seg, f1 = (a.x + 2.6) / seg;
          strip(a, { x: 2.6, z: a.z }, u0, u0 + (u1 - u0) * f0);
          strip({ x: -2.6, z: b.z }, b, u0 + (u1 - u0) * f1, u1);
        } else strip(a, b, u0, u1);
      }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g2.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      if (mat !== ribbonMat) g2.computeVertexNormals(); // (the fascia is lit like the stands)
      const m = new THREE.Mesh(g2, mat);
      this.group.add(m);
      if (mat === ribbonMat) this.ribbons.push(m);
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
        if (keepUp && !keepUp(a, b)) continue;
        p.push(a.x, y0, a.z, b.x, y0, b.z, b.x, y0 + h, b.z, a.x, y0, a.z, b.x, y0 + h, b.z, a.x, y0 + h, a.z);
        u.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
      }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g2.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      this.group.add(new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false })));
    }

    // Light banks on the canopy rim: lamp-grid fixtures, soft halos and (at night) beams of
    // light falling through the haze onto the field.
    {
      const lightRing = sampleRing(t2.off0 + 6.5, 14);
      const y = t3top + 13;
      const fixtureTex = (() => {
        const cv = document.createElement('canvas'); cv.width = 256; cv.height = 112;
        const g = cv.getContext('2d');
        g.fillStyle = '#23262c'; g.fillRect(0, 0, 256, 112);
        for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) {
          const x = 16 + c * 28, yy = 14 + r * 28;
          const gr = g.createRadialGradient(x, yy, 0, x, yy, 13);
          gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#fff6e2'); gr.addColorStop(0.8, '#c9b88f'); gr.addColorStop(1, '#2a2b2e');
          g.fillStyle = gr; g.beginPath(); g.arc(x, yy, 12.5, 0, Math.PI * 2); g.fill();
        }
        const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        return t;
      })();
      const panels = new THREE.InstancedMesh(new THREE.PlaneGeometry(6, 2.6), new THREE.MeshBasicMaterial({ map: fixtureTex, side: THREE.DoubleSide, toneMapped: false, fog: false }), lightRing.length);
      const backs = new THREE.InstancedMesh(new THREE.BoxGeometry(6.4, 3.0, 0.6), new THREE.MeshLambertMaterial({ color: 0x1b1d22 }), lightRing.length);
      const glowTex = (() => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 128;
        const g = cv.getContext('2d');
        const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, 'rgba(255,250,238,0.85)');
        gr.addColorStop(0.3, 'rgba(255,236,205,0.22)'); gr.addColorStop(1, 'rgba(255,230,200,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
        // faint horizontal streak, like a camera lens
        const st = g.createLinearGradient(0, 0, 128, 0);
        st.addColorStop(0, 'rgba(255,240,220,0)'); st.addColorStop(0.5, 'rgba(255,240,220,0.35)'); st.addColorStop(1, 'rgba(255,240,220,0)');
        g.fillStyle = st; g.fillRect(0, 62, 128, 4);
        return new THREE.CanvasTexture(cv);
      })();
      this.glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9, toneMapped: false, fog: false });
      const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(24, 24), this.glowMat, lightRing.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
      const aims = [];
      lightRing.forEach((p, i) => {
        v.set(p.x, y, p.z);
        // face the field centre, tilted down
        const yaw = Math.atan2(-p.x, -p.z);
        q.setFromEuler(new THREE.Euler(-0.5, yaw, 0, 'YXZ'));
        m.compose(v, q, sc);
        panels.setMatrixAt(i, m);
        v.set(p.x * 1.004, y + 0.05, p.z * 1.004);
        m.compose(v, q, sc);
        backs.setMatrixAt(i, m);
        v.set(p.x * 0.985, y - 0.5, p.z * 0.985);
        m.compose(v, q, sc);
        glows.setMatrixAt(i, m);
        aims.push({ from: new THREE.Vector3(p.x * 0.985, y - 0.6, p.z * 0.985), to: new THREE.Vector3(p.x * 0.18, 0, p.z * 0.22) });
      });
      glows.renderOrder = 5;
      // open-air games: no roof to hang the lights from, so light towers stand on the rim
      {
        // { p: where, base: height it stands on, h: pole height }
        const rim = [];
        if (open) {
          // on the upper decks' rims (not in front of the press box), and tall towers on the
          // corners behind the end zones
          for (const [si, t] of [[0, 0.2], [0, 0.5], [0, 0.8], [4, 0.2], [4, 0.8]]) rim.push({ p: ringSegs(t2back - 1.5)[si].f(t), base: t2top + t2.rise + 1.2, h: 14 });
          for (const [si, t] of [[1, 0.78], [3, 0.22], [5, 0.78], [7, 0.22]]) rim.push({ p: ringSegs(t1back + 2.5)[si].f(t), base: t1top + t1.rise, h: 27 });
        } else {
          for (const [si, t] of [[0, 0.2], [0, 0.5], [0, 0.8], [4, 0.2], [4, 0.5], [4, 0.8], [1, 0.5], [3, 0.5], [5, 0.5], [7, 0.5]]) {
            rim.push({ p: ringSegs(t3back - 3)[si].f(t), base: t3top + 6, h: 20 });
          }
        }
        const poleMat = new THREE.MeshLambertMaterial({ color: 0x8f959e });
        const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.7, 1, 8).translate(0, 0.5, 0), poleMat, rim.length);
        const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(11, 6.2, 0.9), new THREE.MeshLambertMaterial({ color: 0x2a2d33 }), rim.length);
        const lamps = new THREE.InstancedMesh(new THREE.PlaneGeometry(10.4, 5.6), new THREE.MeshBasicMaterial({ map: fixtureTex, color: 0xd8d8d8, side: THREE.DoubleSide, toneMapped: false, fog: false }), rim.length);
        const walk = new THREE.InstancedMesh(new THREE.BoxGeometry(11.6, 0.25, 1.6), poleMat, rim.length);
        const psc = new THREE.Vector3();
        rim.forEach(({ p, base: baseY, h: poleH }, i) => {
          const yaw = Math.atan2(-p.x, -p.z);
          v.set(p.x, baseY, p.z); q.setFromEuler(new THREE.Euler(0, yaw, 0)); m.compose(v, q, psc.set(1, poleH, 1)); poles.setMatrixAt(i, m);
          // the lamp face tilts down toward the field (pitch +0.42 turns the face's normal downward)
          const pitch = 0.42, hy = baseY + poleH + 2.6;
          q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
          v.set(p.x, hy, p.z); m.compose(v, q, sc); heads.setMatrixAt(i, m);
          const nx = Math.sin(yaw) * Math.cos(pitch), ny = -Math.sin(pitch), nz = Math.cos(yaw) * Math.cos(pitch);
          v.set(p.x + nx * 0.47, hy + ny * 0.47, p.z + nz * 0.47); m.compose(v, q, sc); lamps.setMatrixAt(i, m);
          v.set(p.x + Math.sin(yaw) * 0.9, baseY + poleH - 0.6, p.z + Math.cos(yaw) * 0.9); q.setFromEuler(new THREE.Euler(0, yaw, 0)); m.compose(v, q, sc); walk.setMatrixAt(i, m);
        });
        this.rimLights = [poles, heads, lamps, walk];
        this.rimSpots = rim;
        for (const r of this.rimLights) { r.visible = false; this.group.add(r); }
      }
      this.lightPanels = panels;
      this.lightGlows = glows;
      this.lightBanks = [backs, panels, glows];
      this.group.add(backs, panels, glows);
      this.beams = this.buildBeams(aims, this.gfx.beams);
      if (this.beams) this.group.add(this.beams);
    }

    if (open) this.buildPressBox(t2back, t2top + t2.rise + 1.2);
    if (open) {
      // trees outside, over the end zone stands (unseen behind the upper decks)
      let sd = 0; for (const ch of home.id) sd = (sd * 31 + ch.charCodeAt(0)) >>> 0;
      const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
      const spots = [];
      for (let i = 0; i < 240 && spots.length < 130; i++) {
        const si = [1, 2, 3, 5, 6, 7][Math.floor(rnd() * 6)];
        const p = ringSegs(t1back + 9 + rnd() * 36)[si].f(rnd());
        if (Math.abs(p.nx) >= 0.5) continue;
        spots.push({ x: p.x + (rnd() - 0.5) * 5, z: p.z + (rnd() - 0.5) * 5, s: 1.45 + rnd() * 0.65 });
      }
      this.group.add(...buildTrees(spots, rnd));
    }

    // Crowd
    this.crowd = new Crowd(seats, home, away, { aa: this.gfx.crowdAA, aniso: this.gfx.crowdAniso, checker: false });
    this.group.add(this.crowd.mesh);

    // Video boards at each end, hung from the canopy
    this.boards = [];
    this.cables = []; this.legs = [];
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 1024; boardCanvas.height = 448;
    this.boardCanvas = boardCanvas;
    this.boardTex = new THREE.CanvasTexture(boardCanvas);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const boardMat = this.boardMat = new THREE.MeshBasicMaterial({ map: this.boardTex, toneMapped: false });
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
      g.userData.screen = { w, h }; // instant replays play here, under the score bar
      if (open) g.position.set(0, t1top + t1.rise + 2.2 + h / 2, sz * (BASE.a + t1back + 5));
      else g.position.set(0, t2top + 9, sz * (BASE.a + t2.off0 + 6));
      // face the field (-Z board faces +Z, +Z board faces -Z), tilted slightly down
      g.rotation.set(0.12, sz > 0 ? Math.PI : 0, 0, 'YXZ');
      // support cables up to the canopy
      for (const cx of [-w / 2 + 4, w / 2 - 4]) {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 30, 4), frameMat);
        cable.position.set(cx, h / 2 + 15, 0);
        g.add(cable);
        this.cables.push(cable);
        // with no roof (day games) the board stands on legs instead
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.6, 26, 1.6), frameMat);
        leg.position.set(cx * 0.7, -h / 2 - 13, -1.5);
        leg.visible = false;
        g.add(leg);
        this.legs.push(leg);
      }
      this.group.add(g);
      this.boards.push(g);
    }

    // Sidelines: benches, cooling fans, a tunnel
    // (aluminium team benches, two tiers on A-frame legs, in brushed metal: greeble.js)
    const bench = new THREE.Mesh(benchGeometry(40), brushedMetal(this.gfx));
    this.canopies = [];
    for (const sx of [-1, 1]) {
      const b = bench.clone();
      b.position.set(sx * (FIELD.halfWidth + 11), 0, 0);
      b.rotation.y = sx < 0 ? 0 : Math.PI;   // seats face the field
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
    this.tunnelMouth = tunnel; // hidden while the team walks out through it (js/world/walkout.js)
    const tunnelLabel = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.2), new THREE.MeshBasicMaterial({ color: home.primary }));
    tunnelLabel.position.set(0, 4.6, BASE.a - 0.45);
    tunnelLabel.rotation.y = Math.PI;
    this.group.add(tunnelLabel);

    this.ribbonOffset = 0;
  }

  // The press box: a long glass-fronted block on the -X upper deck's rim, across the field from
  // your bench. Floors of tinted windows (they reflect the sky), white mullions, a team-colour
  // cornice with the home name, a camera deck on the roof.
  buildPressBox(t2back, yb) {
    const home = this.home;
    const L = 70, H = 11, D = 9;
    const front = -(BASE.b + t2back - 0.6);
    const cv = document.createElement('canvas');
    cv.width = 2048; cv.height = 352;
    const g = cv.getContext('2d');
    g.fillStyle = '#c9ccd2'; g.fillRect(0, 0, 2048, 352);
    g.fillStyle = hex(home.primary); g.fillRect(0, 0, 2048, 58);
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(0, 54, 2048, 4);
    g.font = '800 44px "Jost", Impact, "Arial Black", sans-serif';
    g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#ffffff';
    g.fillText(`${home.city.toUpperCase()}  ${home.name.toUpperCase()}`, 1024, 30);
    const rowsY = [74, 166, 258];
    for (const y0 of rowsY) {
      const gr = g.createLinearGradient(0, y0, 0, y0 + 78);
      gr.addColorStop(0, '#8fa8bf'); gr.addColorStop(0.45, '#4d6378'); gr.addColorStop(1, '#1c2733');
      g.fillStyle = gr; g.fillRect(8, y0, 2032, 78);
      g.fillStyle = '#eef0f3';
      for (let x = 8; x <= 2040; x += 40) g.fillRect(x - 2, y0, 4, 78);
      g.fillRect(8, y0 + 50, 2032, 3);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(8, y0 + 78, 2032, 6);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const wallMat = new THREE.MeshLambertMaterial({ color: 0xbfc3c9 });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x5b6068 });
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(D, H, L), wallMat);
    body.position.set(front - D / 2, yb + H / 2, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(L, H), new THREE.MeshLambertMaterial({ map: tex }));
    face.rotation.y = Math.PI / 2; // faces +X, the field
    face.position.set(front + 0.03, yb + H / 2, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(D + 2.2, 0.7, L + 2), roofMat);
    roof.position.set(front - D / 2 + 0.6, yb + H + 0.35, 0);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(D * 0.6, 3.6, L * 0.45), wallMat);
    deck.position.set(front - D * 0.45, yb + H + 0.7 + 1.8, 0);
    const deckGlass = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.45, 2.2), new THREE.MeshLambertMaterial({ color: 0x3a4b5c }));
    deckGlass.rotation.y = Math.PI / 2;
    deckGlass.position.set(front - D * 0.15 + 0.02, yb + H + 0.7 + 2.0, 0);
    const deckRoof = new THREE.Mesh(new THREE.BoxGeometry(D * 0.7, 0.4, L * 0.48), roofMat);
    deckRoof.position.set(front - D * 0.45, yb + H + 0.7 + 3.8, 0);
    grp.add(body, face, roof, deck, deckGlass, deckRoof);
    // greebles on the roof: air handlers, vents, a camera platform's rails, antenna masts
    if (this.gfx.name !== 'low') {
      const M = new Merger(), R = rng(7), V = (x, y, z) => new THREE.Vector3(x, y, z), top = yb + H + 0.7;
      for (let i = 0; i < 7; i++) {
        const z = (i < 4 ? -1 : 1) * (L * 0.28 + R() * L * 0.18), x = front - D * (0.2 + R() * 0.6);
        const w = 1.6 + R() * 1.6, d = 1.4 + R() * 1.4, h = 0.9 + R() * 0.9;
        M.box(w, h, d, V(x, top + h / 2, z));
        M.box(w * 0.6, 0.18, d * 0.6, V(x, top + h + 0.09, z));               // fan housing
        M.tube(V(x + w / 2, top + h * 0.6, z), V(front - D + 0.4, top + h * 0.6, z), 0.18); // duct
      }
      for (const z of [-L * 0.2, L * 0.24]) M.tube(V(front - D * 0.7, top + 4.2, z), V(front - D * 0.7, top + 11, z), 0.06);
      for (let i = 0; i <= 12; i++) { const z = -L * 0.225 + i * L * 0.0375; M.tube(V(front - 0.3, top + 4.2, z), V(front - 0.3, top + 5.2, z), 0.03); }
      M.tube(V(front - 0.3, top + 5.2, -L * 0.225), V(front - 0.3, top + 5.2, L * 0.225), 0.035);
      grp.add(new THREE.Mesh(M.build(), new THREE.MeshLambertMaterial({ color: 0x8a8f97 })));
    }
    this.group.add(grp);
    this.pressBox = grp;
    SHAPE.box = { x0: front - D, x1: front, y0: yb, y1: yb + H + 4.5, z0: -L / 2, z1: L / 2 };
    SHAPE.top = yb + H + 4.5;
  }

  // Faint cones of light from the banks to the field. Additive, brightest near the lamps,
  // soft at the edges and faded out close to the viewer so they never wash over the screen.
  buildBeams(aims, count) {
    if (!count) return null;
    const step = Math.max(1, Math.floor(aims.length / count));
    const pos = [], fade = [], around = [], idx = [];
    const seg = 14;
    const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), tmp = new THREE.Vector3();
    for (let k = 0; k < aims.length; k += step) {
      const { from, to } = aims[k];
      dir.subVectors(to, from);
      const len = dir.length(); dir.normalize();
      a.crossVectors(dir, up).normalize(); b.crossVectors(a, dir).normalize();
      const r0 = 2.2, r1 = 17;
      const base = pos.length / 3;
      for (let i = 0; i <= seg; i++) {
        const th = (i / seg) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
        for (const [t, r] of [[0, r0], [1, r1]]) {
          tmp.copy(from).addScaledVector(dir, len * t).addScaledVector(a, c * r).addScaledVector(b, sn * r);
          pos.push(tmp.x, tmp.y, tmp.z);
          fade.push(t); around.push(i / seg + k * 0.37);
        }
      }
      for (let i = 0; i < seg; i++) {
        const o = base + i * 2;
        idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
    geo.setAttribute('aTh', new THREE.Float32BufferAttribute(around, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // volumetric look: haze drifting through the light (a small tiling noise texture, two
    // scrolling lookups: cheap enough for the Quest), and shafts along the beam where the
    // fixture's lamp grid lights the air unevenly
    // (soft tiling noise: white noise blurred with wrap-around, stretched back to full range)
    let f = new Float32Array(64 * 64).map(() => Math.random());
    for (let pass = 0; pass < 3; pass++) {
      const g = new Float32Array(f.length);
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        let a = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) a += f[((y + dy) & 63) * 64 + ((x + dx) & 63)];
        g[y * 64 + x] = a / 25;
      }
      f = g;
    }
    let lo = 1, hi = 0;
    for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const nz = Uint8Array.from(f, (v) => Math.round((v - lo) / (hi - lo) * 255));
    const noise = new THREE.DataTexture(nz, 64, 64, THREE.RedFormat);
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = noise.minFilter = THREE.LinearFilter; noise.needsUpdate = true;
    this.beamUniforms = { uOn: { value: 1 }, uTime: { value: 0 }, uNoise: { value: noise } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.beamUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: `attribute float aFade; attribute float aTh; varying float vF; varying float vTh; varying vec3 vN; varying vec3 vV; varying float vD; varying vec3 vW;
        void main(){ vF = aFade; vTh = aTh; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vec4 mv = viewMatrix * wp;
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uOn; uniform float uTime; uniform sampler2D uNoise;
        varying float vF; varying float vTh; varying vec3 vN; varying vec3 vV; varying float vD; varying vec3 vW;
        void main(){
          float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
          float a = edge * (1.0 - vF * 0.85) * (1.0 - vF * 0.85) * 0.2 * uOn * smoothstep(6.0, 40.0, vD);
          // drifting haze: big slow billows times finer wisps
          float h = texture2D(uNoise, vW.xz * 0.012 + vec2(vW.y * 0.008 + uTime * 0.01, uTime * 0.006)).r;
          h = h * 0.65 + 0.35 * texture2D(uNoise, vW.zy * 0.03 + vec2(-uTime * 0.016, uTime * 0.012)).r;
          // shafts: streaks along the beam from the fixture's lamp grid
          float sh = texture2D(uNoise, vec2(vTh * 1.5, 0.37)).r;
          a *= (0.35 + 1.3 * h * h) * (0.6 + 0.8 * sh);
          gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * a, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    return mesh;
  }

  setRibbonText(lines) {
    const cv = drawRibbon(this.home, this.away, lines);
    this.ribbonTex.image = cv;
    this.ribbonTex.needsUpdate = true;
  }

  // Greebling (world/greeble.js): the steel that holds a real stadium up and the clutter hung
  // from it, so its big surfaces read at their true size. Under the night canopy: roof trusses,
  // a catwalk round the light banks, speaker clusters; railings along the upper tiers' fronts;
  // on the open-air light towers: ladders, back bracing and junction boxes. One merged mesh
  // per material; half as dense on the Quest, none on Low.
  buildGreebles({ t2, t3, t3top, t3back, sideK }) {
    const gfx = this.gfx;
    if (gfx.name === 'low') return;
    const q = gfx.name === 'quest';
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const at = (p, off, y) => { const seg = ringSegs(off)[p.si].f(p.t); return V(seg.x, y, seg.z); };
    const steel = new Merger(), rails = new Merger(), dark = new Merger();
    if (!this.open) {
      // canopy: from the back wall (offset t3back, t3top + 6) in over the upper deck (t2.off0 + 6, t3top + 14)
      const oIn = t2.off0 + 6, cy = (o) => t3top + 6 + (t3back - o) / (t3back - oIn) * 8;
      const spots = sampleRing(t3back, q ? 24 : 12);
      for (const p of spots) {
        const panels = q ? 4 : 7, o0 = t3back - 0.6, o1 = oIn + 0.8;
        let prevT = null, prevB = null;
        for (let k = 0; k <= panels; k++) {
          const o = o0 + (o1 - o0) * k / panels;
          const top = at(p, o, cy(o) - 0.3), bot = at(p, o, cy(o) - 0.3 - 3.4 * Math.sin(Math.PI * (0.15 + 0.7 * k / panels)));
          if (prevT) {
            steel.beam(prevT, top, 0.4); steel.beam(prevB, bot, 0.45);       // chords
            steel.beam(k % 2 ? prevT : prevB, k % 2 ? bot : top, 0.22);      // diagonal
          }
          steel.beam(top, bot, 0.22);                                          // vertical
          prevT = top; prevB = bot;
        }
      }
      // purlins: rings of beams across the trusses
      for (const f of q ? [0.5] : [0.25, 0.5, 0.75]) {
        const o = t3back - 0.6 + (oIn + 0.8 - (t3back - 0.6)) * f;
        const ring = sampleRing(o, q ? 24 : 12);
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          steel.beam(V(a.x, cy(o) - 0.45, a.z), V(b.x, cy(o) - 0.45, b.z), 0.14);
        }
      }
      // catwalk under the light banks: deck, two rails, hangers
      const oc = oIn + 3.2, yc = cy(oc) - 2.6, cat = sampleRing(oc, q ? 8 : 4);
      for (let i = 0; i < cat.length; i++) {
        const a = cat[i], b = cat[(i + 1) % cat.length];
        const pa = V(a.x, yc, a.z), pb = V(b.x, yc, b.z);
        const mid = pa.clone().add(pb).multiplyScalar(0.5), len = pa.distanceTo(pb);
        steel.box(0.9, 0.06, len + 0.02, mid, Math.atan2(pb.x - pa.x, pb.z - pa.z));
        for (const side of [-0.45, 0.45]) {
          const sa = pa.clone().add(V(a.nx * side, 1.05, a.nz * side)), sb = pb.clone().add(V(b.nx * side, 1.05, b.nz * side));
          rails.tube(sa, sb, 0.025);
          if (!q) rails.tube(sa.clone().setY(yc + 0.55), sb.clone().setY(yc + 0.55), 0.018);
          if (i % 2 === 0) rails.tube(V(pa.x + a.nx * side, yc, pa.z + a.nz * side), sa, 0.02);
        }
        if (i % 3 === 0) steel.tube(pa, V(pa.x, cy(oc) - 0.3, pa.z), 0.03);
      }
      // speaker clusters hung over the upper deck, one per straight and corner
      for (let si = 0; si < 8; si++) {
        const p = { si, t: 0.5 }, o = oIn + 7, y = cy(o) - 1.2;
        const c = at(p, o, y), n = ringSegs(o)[si].f(0.5), yaw = Math.atan2(-n.nx, -n.nz);
        for (let k = 0; k < (q ? 2 : 4); k++) {
          const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12 + k * 0.1, yaw, 0, 'YXZ'));
          dark.box(1.6, 0.75, 1.1, V(c.x, y - 1.1 - k * 0.78, c.z), tilt);
        }
        dark.box(2.2, 0.15, 1.4, V(c.x, y - 0.6, c.z), yaw);
        steel.tube(V(c.x, y - 0.6, c.z), V(c.x, cy(o) - 0.3, c.z), 0.04);
      }
    }
    // railings along the upper tiers' fronts (where the deck stands, in the open bowl)
    for (const T of this.open ? [t2] : [t2, t3]) {
      const o = T.off0 - 0.12, y = T.y0, ring = sampleRing(o, q ? 5 : 2.5);
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        if (!sideK(a) || !sideK(b) || Math.hypot(a.x - b.x, a.z - b.z) > 8) continue;
        rails.tube(V(a.x, y + 1.0, a.z), V(b.x, y + 1.0, b.z), 0.03);
        if (!q) rails.tube(V(a.x, y + 0.5, a.z), V(b.x, y + 0.5, b.z), 0.015);
        rails.tube(V(a.x, y, a.z), V(a.x, y + 1.0, a.z), 0.022);
      }
    }
    // open-air light towers: a ladder up the pole, bracing behind the head, a junction box
    for (const sp of this.open ? this.rimSpots || [] : []) {
      const { p, base: y0, h } = sp, yaw = Math.atan2(-p.x, -p.z);
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const P = (f, r, y) => V(p.x + fx * f + rx * r, y, p.z + fz * f + rz * r);
      for (const r of [-0.22, 0.22]) rails.tube(P(-0.75, r, y0), P(-0.75, r, y0 + h), 0.025);
      for (let y = y0 + 0.4; y < y0 + h; y += q ? 0.8 : 0.4) rails.tube(P(-0.75, -0.22, y), P(-0.75, 0.22, y), 0.015);
      const hy = y0 + h + 2.6;
      for (const r of [-4.5, -1.5, 1.5, 4.5]) steel.beam(P(-0.9, r * 0.2, y0 + h - 0.8), P(-0.6, r, hy), 0.12);
      steel.beam(P(-0.7, -5, hy - 2.2), P(-0.7, 5, hy - 2.2), 0.14);
      dark.box(0.7, 1.1, 0.4, P(-0.75, 0.6, y0 + 1.4), yaw);
      dark.box(0.5, 0.8, 0.35, P(-0.75, 0.6, y0 + h - 1.0), yaw);
    }
    const meshes = [];
    if (steel.count) meshes.push(new THREE.Mesh(steel.build(), new THREE.MeshLambertMaterial({ color: this.open ? 0x7d838c : 0x4a4f58, emissive: this.open ? 0x000000 : 0x0b0c0e })));
    if (rails.count) meshes.push(new THREE.Mesh(rails.build(), brushedMetal(gfx, 0xaeb4bc)));
    if (dark.count) meshes.push(new THREE.Mesh(dark.build(), new THREE.MeshLambertMaterial({ color: 0x1b1d21 })));
    this.greebles = meshes;
    for (const m of meshes) this.group.add(m);
  }

  // Your team's bench is on the +X sideline.
  setBenches(userTeam, oppTeam) {
    for (const c of this.canopies) c.material.color.set(c.userData.sx > 0 ? userTeam.primary : oppTeam.primary);
  }

  setNight(isNight) {
    this.night = isNight;
    this.glowMat.opacity = (isNight ? 0.9 : 0.25) * (this.hdr ? 0.55 : 1);
    if (this.beams) this.beams.visible = isNight && !this.openAir;
  }

  // HDR bloom (High on a flat screen): the lamps are made far brighter than white, so the
  // bloom picks out the lights and only the lights (not white jerseys in the sun); the painted
  // halos step back, the real bloom takes their place. Video boards glow a little. Off in VR.
  setHDR(on) {
    if (this.hdr === on) return;
    this.hdr = on;
    if (this.lightPanels) this.lightPanels.material.color.setScalar(on ? 3.4 : 1);
    const lamps = this.rimLights && this.rimLights[2];
    if (lamps) lamps.material.color.set(0xd8d8d8).multiplyScalar(on ? 2.6 : 1);
    if (this.ribbonMat) this.ribbonMat.color.setScalar(on ? 1.22 : 1);
    if (this.boardMat) this.boardMat.color.setScalar(on ? 1.3 : 1);
    if (this.glowMat) this.setNight(!!this.night);
  }

  // Day games: no roof, so the sky and clouds open up over the stands (the light banks lived on
  // the roof's rim, and the video boards hung from it, so they stand on legs instead).
  setOpenAir(on) {
    this.openAir = on;
    if (this.roof) this.roof.visible = !on;
    for (const m of this.lightBanks || []) m.visible = !on;
    for (const m of this.rimLights || []) m.visible = on;
    for (const c of this.cables) c.visible = !on;
    for (const l of this.legs) l.visible = on;
    if (this.beams) this.beams.visible = !!this.night && !on;
  }

  // Open-air games: bake sun and shade into the stands and the crowd (dir: toward the sun, or
  // null under the lights). Fans facing the sun light up; the stands on the sun's side, with
  // the sun at their backs, fall into shade, and a low sun leaves the lower bowl in shadow.
  setSun(dir) {
    const key = dir ? `${dir.x.toFixed(3)},${dir.y.toFixed(3)},${dir.z.toFixed(3)}` : 'none';
    if (this.sunKey === key) return;
    this.sunKey = key;
    const col = this.bowl.geometry.attributes.color, P = this.bowl.geometry.attributes.position.array, B = this.bowlBase;
    const C = this.crowd, L = C.geometry.attributes.aMisc2, base = C.baseLight, off = C.geometry.attributes.aOffset.array, dirA = C.geometry.attributes.aDir.array;
    if (!dir) {
      col.array.set(B);
      for (let i = 0; i < C.count; i++) L.array[i * 4 + 3] = base[i];
    } else {
      const hl = Math.hypot(dir.x, dir.z) || 1, hx = dir.x / hl, hz = dir.z / hl;
      // stands: shade where the bowl blocks the sun (the directional light does the rest)
      const memo = new Map();
      for (let v = 0; v < P.length; v += 3) {
        const k = `${P[v].toFixed(1)},${P[v + 1].toFixed(1)},${P[v + 2].toFixed(1)}`;
        let lit = memo.get(k);
        if (lit === undefined) { lit = bowlSunLit(P[v], P[v + 1] + 0.3, P[v + 2], dir, 1.0); memo.set(k, lit); }
        const m = lit ? 1.06 : 0.6;
        col.array[v] = B[v] * m; col.array[v + 1] = B[v + 1] * m; col.array[v + 2] = B[v + 2] * (lit ? 1.0 : 0.66);
      }
      // fans: sky light, plus the sun on their faces (or just their shoulders, with it behind them)
      for (let i = 0; i < C.count; i++) {
        const lit = bowlSunLit(off[i * 3], off[i * 3 + 1] + 0.9, off[i * 3 + 2], dir, 1.2);
        const face = dirA[i * 2] * hx + dirA[i * 2 + 1] * hz;
        const sun = lit ? 0.22 + 0.78 * Math.max(0, face) : 0;
        L.array[i * 4 + 3] = base[i] * (0.62 + 0.8 * sun);
      }
    }
    col.needsUpdate = true;
    L.needsUpdate = true;
  }

  // Where the stands shade the field: a small texture over x -40..40, z -72..72 (1 = in the sun).
  sunMask(dir) {
    const W = 48, H = 96, data = new Uint8Array(W * H * 4);
    let lit = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = -40 + (i + 0.5) / W * 80, z = -72 + (j + 0.5) / H * 144;
      const v = dir ? bowlSunLit(x, 0.05, z, dir, 0.5) : 1;
      const k = (j * W + i) * 4;
      data[k] = data[k + 1] = data[k + 2] = v * 255; data[k + 3] = 255;
      if (Math.abs(x) < 24.4 && Math.abs(z) < 45.7) lit += v;
    }
    const tex = new THREE.DataTexture(data, W, H);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    // share of the field (sidelines in) in the sun
    let n = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = -40 + (i + 0.5) / W * 80, z = -72 + (j + 0.5) / H * 144; if (Math.abs(x) < 24.4 && Math.abs(z) < 45.7) n++; }
    return { tex, litShare: lit / n, rect: [-40, -72, 80, 144] };
  }

  update(dt) {
    if (this.beamUniforms) this.beamUniforms.uTime.value += dt;
    this.ribbonOffset = (this.ribbonOffset + dt * 0.08) % 1;
    this.ribbonTex.offset.x = this.ribbonOffset;
  }
}
