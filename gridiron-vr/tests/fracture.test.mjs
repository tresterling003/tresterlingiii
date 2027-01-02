// Voronoi fracture (world/fracture.js): the cells tile the rectangle exactly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { voronoiCells, tearSeeds, rand } from '../js/world/fracture.js';

test('cells cover the rectangle with no gaps or overlaps', () => {
  const seeds = tearSeeds(40, -3, -1.1, 3, 1.1, 0.2, 0, 7);
  const cells = voronoiCells(seeds, -3, -1.1, 3, 1.1);
  assert.equal(cells.length, 40);
  const total = cells.reduce((s, c) => s + c.area, 0);
  assert.ok(Math.abs(total - 6 * 2.2) < 1e-6, `area ${total}`);
  // every point belongs to the cell of its nearest seed
  const R = rand(3);
  const inside = (poly, x, y) => {
    let s = 0;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      const cr = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
      if (Math.abs(cr) < 1e-12) continue;
      if (s === 0) s = Math.sign(cr); else if (Math.sign(cr) !== s) return false;
    }
    return true;
  };
  for (let i = 0; i < 300; i++) {
    const x = -3 + R() * 6, y = -1.1 + R() * 2.2;
    let best = 0, bd = Infinity;
    seeds.forEach(([sx, sy], j) => { const d = (sx - x) ** 2 + (sy - y) ** 2; if (d < bd) { bd = d; best = j; } });
    const c = cells.find((q) => q.seed === best);
    assert.ok(inside(c.poly, x, y), `point ${x},${y} not in its cell`);
  }
});

test('seeds cluster round the hit and stay inside', () => {
  const s = tearSeeds(200, -3, -1.1, 3, 1.1, 0, 0, 2);
  assert.ok(s.every(([x, y]) => x > -3 && x < 3 && y > -1.1 && y < 1.1));
  const near = s.filter(([x]) => Math.abs(x) < 1.5).length;
  assert.ok(near > 120, `near ${near}`);
});
