import { describe, expect, it } from 'vitest';
import {
  combine,
  dominantBorderColor,
  feather,
  fitSize,
  keptShare,
  KEEP,
  paintBrush,
  paintStroke,
  refineProbability,
  REMOVE,
  selectSimilar,
  borderIndices,
} from './maskOps';

/** w×h image: white background with a red square from (x0,y0) to (x1,y1). */
function picture(w: number, h: number, [x0, y0, x1, y1]: number[], bg = [255, 255, 255]) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const inside = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      px.set(inside ? [220, 30, 30, 255] : [...bg, 255], p);
    }
  return px;
}

describe('color selection', () => {
  it('flood-fills the background from the edges but not the subject', () => {
    const img = picture(10, 10, [3, 3, 6, 6]);
    const { color, share } = dominantBorderColor(img, 10, 10);
    expect(color).toEqual([255, 255, 255]);
    expect(share).toBe(1);
    const sel = selectSimilar(img, 10, 10, borderIndices(10, 10), color, 30);
    expect(sel[0]).toBe(1);
    expect(sel[5 * 10 + 5]).toBe(0);
    expect(sel.reduce((a, b) => a + b, 0)).toBe(100 - 16);
  });

  it('contiguous selection stops at the subject; global selection does not', () => {
    // white inside a red ring: contiguous from outside can't reach the white center
    const w = 9;
    const img = picture(w, w, [2, 2, 6, 6]);
    img.set([255, 255, 255, 255], (4 * w + 4) * 4); // white pixel in the middle of the red square
    const outside = selectSimilar(img, w, w, [0], [255, 255, 255], 20, true);
    expect(outside[4 * w + 4]).toBe(0);
    const global = selectSimilar(img, w, w, [0], [255, 255, 255], 20, false);
    expect(global[4 * w + 4]).toBe(1);
  });

  it('respects tolerance', () => {
    const img = picture(4, 1, [2, 0, 3, 0], [250, 250, 250]);
    expect(selectSimilar(img, 4, 1, [0], [255, 255, 255], 5).slice(0, 2)).toEqual(new Uint8Array([0, 0]));
    expect(selectSimilar(img, 4, 1, [0], [255, 255, 255], 20).slice(0, 2)).toEqual(new Uint8Array([1, 1]));
  });
});

describe('brushes and overrides', () => {
  it('paints a round brush and reports the changed area', () => {
    const o = new Uint8Array(100);
    const rect = paintBrush(o, 10, 10, 5, 5, 2, REMOVE);
    expect(rect).toEqual({ x: 3, y: 3, w: 5, h: 5 });
    expect(o[5 * 10 + 5]).toBe(REMOVE);
    expect(o[3 * 10 + 3]).toBe(0); // corner of the box is outside the circle
  });

  it('strokes leave no gaps', () => {
    const o = new Uint8Array(100 * 10);
    paintStroke(o, 100, 10, [2, 5], [97, 5], 1, KEEP);
    for (let x = 2; x <= 97; x++) expect(o[5 * 100 + x]).toBe(KEEP);
  });

  it('overrides win over the automatic mask', () => {
    const base = new Uint8Array([255, 0, 128, 255]);
    const o = new Uint8Array([REMOVE, KEEP, 0, 0]);
    expect(Array.from(combine(base, o))).toEqual([0, 255, 128, 255]);
  });
});

describe('AI mask refinement and edges', () => {
  it('maps probabilities to alpha, stricter with more cleanup', () => {
    const p = new Uint8Array([0, 60, 128, 200, 255]);
    const soft = refineProbability(p, 0);
    const strict = refineProbability(p, 80);
    expect(soft[0]).toBe(0);
    expect(soft[4]).toBe(255);
    expect(strict[2]).toBeLessThan(soft[2]);
  });

  it('feathering softens a hard edge but keeps solid areas', () => {
    const w = 20;
    const m = new Uint8Array(w * w);
    for (let y = 0; y < w; y++) for (let x = 10; x < w; x++) m[y * w + x] = 255;
    const f = feather(m, w, w, 2);
    expect(f[10 * w + 0]).toBe(0);
    expect(f[10 * w + 19]).toBe(255);
    expect(f[10 * w + 10]).toBeGreaterThan(0);
    expect(f[10 * w + 10]).toBeLessThan(255);
    expect(feather(m, w, w, 0)).toBe(m);
  });

  it('measures kept share and fits sizes', () => {
    expect(keptShare(new Uint8Array([255, 0, 200, 10]))).toBe(0.5);
    expect(fitSize(6000, 3000, 2500)).toEqual({ w: 2500, h: 1250, scaled: true });
    expect(fitSize(800, 600, 2500)).toEqual({ w: 800, h: 600, scaled: false });
  });
});

import { focusMainSubject, guidedRefine, labelRegions } from './maskOps';

describe('main-subject focus', () => {
  /** 20×20 map with rectangles set to 255. */
  const map = (rects: number[][]) => {
    const m = new Uint8Array(400);
    for (const [x0, y0, x1, y1] of rects) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m[y * 20 + x] = 255;
    return m;
  };

  it('labels regions and notes which touch the edge', () => {
    const r = labelRegions(20, 20, (i) => map([[0, 0, 2, 2], [10, 10, 12, 12]])[i] > 0);
    expect(r.sizes.slice(1).sort()).toEqual([9, 9]);
    expect(r.touchesEdge.slice(1).sort()).toEqual([false, true]);
  });

  it('drops small stray islands but keeps the subject and other large regions', () => {
    const m = map([[5, 5, 14, 14], [0, 0, 1, 1], [16, 2, 19, 9]]); // subject 100px, stray 4px, second subject 32px
    const out = focusMainSubject(m, 20, 20);
    expect(out[10 * 20 + 10]).toBe(255);
    expect(out[0]).toBe(0); // stray removed
    expect(out[5 * 20 + 17]).toBe(255); // 32% of the subject: kept
  });

  it('fills small holes the model half-believed were subject, but not clear background', () => {
    const m = map([[3, 3, 16, 16]]);
    m[10 * 20 + 10] = 90; // the model was unsure here: likely part of the subject
    const out = focusMainSubject(m, 20, 20);
    expect(out[10 * 20 + 10]).toBe(255);
    expect(out[0]).toBe(0);
    expect(focusMainSubject(m, 20, 20, { fillHoles: false })[10 * 20 + 10]).toBe(90); // untouched when filling is off
  });
});

describe('edge refinement', () => {
  it('snaps a blurry mask edge to the real edge in the image', () => {
    const w = 40, h = 10;
    const rgba = new Uint8ClampedArray(w * h * 4);
    const prob = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        rgba.set(x < 20 ? [240, 240, 240, 255] : [20, 20, 20, 255], i * 4); // sharp edge at x=20
        prob[i] = Math.max(0, Math.min(255, Math.round(((x - 12) / 16) * 255))); // blurry ramp from x=12 to 28
      }
    const out = guidedRefine(prob, rgba, w, h, 4);
    const row = 5 * w;
    // a few pixels away from the edge the refined mask is much closer to 0 / 255 than the ramp
    expect(out[row + 16]).toBeLessThan(prob[row + 16]);
    expect(out[row + 24]).toBeGreaterThan(prob[row + 24]);
  });
});

describe('faint halo', () => {
  it('removes faint areas far from the subject but keeps a thin soft edge', () => {
    const w = 40, h = 10;
    const m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) m[y * w + x] = x >= 20 ? 255 : 60; // subject on the right, faint junk on the left
    const out = focusMainSubject(m, w, h, { haloPx: 3 });
    expect(out[5 * w + 2]).toBe(0); // far faint junk removed
    expect(out[5 * w + 18]).toBe(60); // thin edge kept
    expect(out[5 * w + 30]).toBe(255);
  });
});

import { rotateRGBA } from './maskOps';

describe('holes and rotation', () => {
  it('leaves confident background gaps inside the subject alone (e.g. inside a bracelet)', () => {
    const m = new Uint8Array(400);
    for (let y = 3; y <= 16; y++) for (let x = 3; x <= 16; x++) m[y * 20 + x] = 255;
    m[10 * 20 + 10] = 0; // confidently background
    expect(focusMainSubject(m, 20, 20)[10 * 20 + 10]).toBe(0);
  });

  it('rotates images a quarter turn both ways', () => {
    // 2×1 image: red, blue
    const img = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255]);
    const cw = rotateRGBA(img, 2, 1, 1); // becomes 1×2: red on top
    expect(Array.from(cw.slice(0, 4))).toEqual([255, 0, 0, 255]);
    const ccw = rotateRGBA(img, 2, 1, 3); // blue on top
    expect(Array.from(ccw.slice(0, 4))).toEqual([0, 0, 255, 255]);
    expect(Array.from(rotateRGBA(cw, 1, 2, 3))).toEqual(Array.from(img));
  });
});
