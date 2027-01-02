// Voronoi fracture: break a rectangle into the cells of a Voronoi diagram, the way real
// materials (paper, glass, sod) tear into irregular pieces. Pure maths, no three.js: each cell
// is the rectangle clipped by the half-planes nearer its seed than any other seed
// (Sutherland-Hodgman), so the cells tile the rectangle exactly with shared edges.

// mulberry32: a small seeded random generator
export function rand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// keep the part of polygon poly (array of [x, y]) where (p - m) . n <= 0
function clip(poly, mx, my, nx, ny) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = (a[0] - mx) * nx + (a[1] - my) * ny, db = (b[0] - mx) * nx + (b[1] - my) * ny;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

// cells of seeds ([x, y]) inside the rectangle x0..x1, y0..y1: [{ seed, poly, cx, cy, area }]
export function voronoiCells(seeds, x0, y0, x1, y1) {
  const cells = [];
  for (let i = 0; i < seeds.length; i++) {
    const [sx, sy] = seeds[i];
    let poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    for (let j = 0; j < seeds.length && poly.length; j++) {
      if (j === i) continue;
      const [tx, ty] = seeds[j];
      poly = clip(poly, (sx + tx) / 2, (sy + ty) / 2, tx - sx, ty - sy);
    }
    if (poly.length < 3) continue;
    // area and centroid (shoelace)
    let A = 0, cx = 0, cy = 0;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length], cr = a[0] * b[1] - b[0] * a[1];
      A += cr; cx += (a[0] + b[0]) * cr; cy += (a[1] + b[1]) * cr;
    }
    A /= 2;
    if (Math.abs(A) < 1e-9) continue;
    cells.push({ seed: i, poly, cx: cx / (6 * A), cy: cy / (6 * A), area: Math.abs(A) });
  }
  return cells;
}

// seeds for a tear: n points, denser round (hx, hy) (where it was hit), spread over the rectangle
export function tearSeeds(n, x0, y0, x1, y1, hx, hy, seed = 1, focus = 0.35) {
  const R = rand(seed), w = x1 - x0, h = y1 - y0, pts = [];
  for (let i = 0; i < n; i++) {
    let x, y;
    if (R() < 0.7) {
      // clustered round the hit: radius grows with the square of a uniform number
      const a = R() * Math.PI * 2, r = Math.pow(R(), 1.5) * Math.max(w, h) * focus;
      x = hx + Math.cos(a) * r * 1.4; y = hy + Math.sin(a) * r * 0.8;
    } else { x = x0 + R() * w; y = y0 + R() * h; }
    pts.push([Math.min(x1 - 1e-3, Math.max(x0 + 1e-3, x)), Math.min(y1 - 1e-3, Math.max(y0 + 1e-3, y))]);
  }
  return pts;
}
