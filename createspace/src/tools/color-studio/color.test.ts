import { describe, expect, it } from 'vitest';
import {
  colorAt,
  colorName,
  contrastRatio,
  extractPalette,
  fixContrast,
  formats,
  gradientCss,
  harmony,
  hexToHsl,
  hexToOklch,
  hslToHex,
  normalizeHex,
  oklchToHex,
  paletteExports,
  readableOn,
  scale,
  simulate,
  wcag,
} from './color';

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe('conversions', () => {
  it('normalizes hex input', () => {
    expect(normalizeHex('ABC')).toBe('#aabbcc');
    expect(normalizeHex(' #E4572E ')).toBe('#e4572e');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('zzz')).toBeNull();
  });
  it('round-trips through HSL and OKLCH', () => {
    for (const hex of ['#e4572e', '#3778e0', '#ffffff', '#000000', '#7fa524', '#808080']) {
      expect(hslToHex(hexToHsl(hex))).toBe(hex);
      const back = oklchToHex(hexToOklch(hex));
      const diff = [1, 3, 5].map((i) => Math.abs(parseInt(back.slice(i, i + 2), 16) - parseInt(hex.slice(i, i + 2), 16)));
      expect(Math.max(...diff)).toBeLessThanOrEqual(1);
    }
  });
  it('formats colors for CSS', () => {
    expect(formats('#ff0000')).toMatchObject({ HEX: '#FF0000', RGB: 'rgb(255, 0, 0)', HSL: 'hsl(0, 100%, 50%)' });
    expect(formats('#ff0000').OKLCH).toMatch(/^oklch\(62\.8% 0\.258 29\)$/);
  });
});

describe('contrast', () => {
  it('matches known WCAG ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(wcag(4.48)).toEqual({ aaNormal: false, aaLarge: true, aaaNormal: false, aaaLarge: false });
    expect(readableOn('#ffd700')).toBe('#000000');
    expect(readableOn('#000080')).toBe('#ffffff');
  });
  it('suggests the nearest readable color', () => {
    const fixed = fixContrast('#e4572e', '#ffffff', 4.5)!;
    expect(contrastRatio(fixed, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(hexToOklch(fixed).l).toBeLessThan(hexToOklch('#e4572e').l);
    expect(fixContrast('#000000', '#ffffff')).toBe('#000000');
  });
});

describe('palettes', () => {
  it('builds five-color harmonies that keep the base color', () => {
    for (const k of ['analogous', 'complementary', 'split', 'triadic', 'tetradic', 'mono'] as const) {
      const p = harmony('#3778e0', k, seeded());
      expect(p).toHaveLength(5);
      expect(p[0]).toBe('#3778e0');
      p.forEach((c) => expect(normalizeHex(c)).toBe(c));
    }
    const comp = harmony('#3778e0', 'complementary', seeded());
    const dh = Math.abs(hexToOklch(comp[2]).h - hexToOklch('#3778e0').h);
    expect(Math.min(dh, 360 - dh)).toBeGreaterThan(170);
  });
  it('makes a light-to-dark scale', () => {
    const s = scale('#3778e0');
    expect(s.map((x) => x.name)).toEqual([50, 100, 200, 300, 400, 500, 600, 700, 800, 900]);
    const ls = s.map((x) => hexToOklch(x.hex).l);
    ls.slice(1).forEach((l, i) => expect(l).toBeLessThan(ls[i]));
  });
  it('names colors sensibly', () => {
    expect(colorName('#ff0000')).toMatch(/Red|Crimson/);
    expect(colorName('#000080')).toMatch(/Navy|Midnight/);
    expect(colorName('#fefefe')).toBe('White');
  });
  it('simulates color blindness (red and green become hard to tell apart)', () => {
    const red = simulate('#d62f2f', 'deuteranopia');
    const green = simulate('#2f9e2f', 'deuteranopia');
    expect(contrastRatio(red, green)).toBeLessThan(contrastRatio('#d62f2f', '#2f9e2f') + 0.5);
    expect(simulate('#3778e0', 'normal')).toBe('#3778e0');
    const gray = simulate('#3778e0', 'achromatopsia');
    expect(gray.slice(1, 3)).toBe(gray.slice(3, 5));
  });
});

describe('image palette', () => {
  it('finds the main colors, most common first', () => {
    const px = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 100; i++) px.set(i < 70 ? [20, 60, 200, 255] : i < 95 ? [240, 200, 30, 255] : [10, 10, 10, 255], i * 4);
    const pal = extractPalette(px, 3, seeded(3));
    expect(pal[0]).toBe('#143cc8');
    expect(pal).toContain('#f0c81e');
  });
});

describe('gradients and export', () => {
  const stops = [
    { id: 'a', color: '#ff0000', pos: 100 },
    { id: 'b', color: '#0000ff', pos: 0 },
  ];
  it('writes CSS for each kind with sorted stops', () => {
    expect(gradientCss('linear', 90, stops)).toBe('linear-gradient(90deg, #0000ff 0%, #ff0000 100%)');
    expect(gradientCss('radial', 0, stops)).toBe('radial-gradient(circle at center, #0000ff 0%, #ff0000 100%)');
    expect(gradientCss('conic', 45, stops)).toBe('conic-gradient(from 45deg at center, #0000ff 0%, #ff0000 100%)');
  });
  it('finds the color in between stops', () => {
    expect(colorAt(stops, 50)).toBe('#800080');
  });
  it('exports palettes as code', () => {
    const e = paletteExports(['#111111', '#eeeeee']);
    expect(e['CSS variables']).toContain('--color-1: #111111;');
    expect(JSON.parse(e.JSON)).toEqual(['#111111', '#eeeeee']);
  });
});
