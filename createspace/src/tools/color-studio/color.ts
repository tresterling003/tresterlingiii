/**
 * Color math for Color Studio (plain functions, unit-tested).
 * Colors are passed around as 6-digit lowercase hex strings ("#e4572e").
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}
export interface HSL {
  h: number;
  s: number;
  l: number;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const hex2 = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');

/** Accepts "#abc", "abc", "#aabbcc", "aabbcc" (any case). Returns "#aabbcc" or null. */
export function normalizeHex(input: string): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return '#' + h.toLowerCase();
}

export const hexToRgb = (hex: string): RGB => {
  const h = normalizeHex(hex) ?? '#000000';
  return { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) };
};
export const rgbToHex = ({ r, g, b }: RGB) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h *= 60;
  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const S = clamp(s / 100), L = clamp(l / 100);
  const H = (((h % 360) + 360) % 360) / 360;
  if (S === 0) return { r: L * 255, g: L * 255, b: L * 255 };
  const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
  const p = 2 * L - q;
  const f = (t: number) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return { r: f(H + 1 / 3) * 255, g: f(H) * 255, b: f(H - 1 / 3) * 255 };
}

export const hexToHsl = (hex: string) => rgbToHsl(hexToRgb(hex));
export const hslToHex = (hsl: HSL) => rgbToHex(hslToRgb(hsl));

// ---------- OKLCH (perceptual; for modern CSS and even-looking scales) ----------
const toLinear = (c: number) => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToOklch(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  const [R, G, B] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(a, bb);
  const H = ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
  return { l: L, c: C, h: H };
}

export function oklchToHex({ l, c, h }: { l: number; c: number; h: number }) {
  // Reduce chroma until the color fits in sRGB, so results are always displayable.
  for (let cc = c; cc >= 0; cc -= 0.005) {
    const a = cc * Math.cos((h * Math.PI) / 180), b = cc * Math.sin((h * Math.PI) / 180);
    const L_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const M_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const S_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const R = 4.0767416621 * L_ - 3.3077115913 * M_ + 0.2309699292 * S_;
    const G = -1.2684380046 * L_ + 2.6097574011 * M_ - 0.3413193965 * S_;
    const B = -0.0041960863 * L_ - 0.7034186147 * M_ + 1.707614701 * S_;
    if ([R, G, B].every((v) => v >= -0.0005 && v <= 1.0005)) return rgbToHex({ r: fromLinear(clamp(R)), g: fromLinear(clamp(G)), b: fromLinear(clamp(B)) });
  }
  return rgbToHex({ r: fromLinear(clamp(l ** 3)), g: fromLinear(clamp(l ** 3)), b: fromLinear(clamp(l ** 3)) });
}

// ---------- formats ----------
export function formats(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = hexToHsl(hex);
  const o = hexToOklch(hex);
  return {
    HEX: hex.toUpperCase(),
    RGB: `rgb(${r}, ${g}, ${b})`,
    HSL: `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`,
    OKLCH: `oklch(${(o.l * 100).toFixed(1)}% ${o.c.toFixed(3)} ${Math.round(o.h)})`,
  };
}

// ---------- contrast (WCAG 2.x) ----------
export const luminance = (hex: string) => {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
};
export const contrastRatio = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
export const wcag = (ratio: number) => ({ aaNormal: ratio >= 4.5, aaLarge: ratio >= 3, aaaNormal: ratio >= 7, aaaLarge: ratio >= 4.5 });
/** Black or white, whichever reads better on this color. */
export const readableOn = (bg: string) => (contrastRatio(bg, '#000000') >= contrastRatio(bg, '#ffffff') ? '#000000' : '#ffffff');

/** The closest color to `fg` (same hue, adjusted lightness) that reaches `target` contrast on `bg`. */
export function fixContrast(fg: string, bg: string, target = 4.5): string | null {
  if (contrastRatio(fg, bg) >= target) return fg;
  const base = hexToOklch(fg);
  let best: string | null = null;
  let bestDist = Infinity;
  for (let i = 0; i <= 100; i++) {
    const l = i / 100;
    const cand = oklchToHex({ ...base, l });
    if (contrastRatio(cand, bg) >= target && Math.abs(l - base.l) < bestDist) (best = cand), (bestDist = Math.abs(l - base.l));
  }
  return best;
}

// ---------- palettes ----------
export const HARMONIES = [
  { id: 'analogous', label: 'Analogous' },
  { id: 'complementary', label: 'Complementary' },
  { id: 'split', label: 'Split complementary' },
  { id: 'triadic', label: 'Triadic' },
  { id: 'tetradic', label: 'Square' },
  { id: 'mono', label: 'Monochrome' },
] as const;
export type Harmony = (typeof HARMONIES)[number]['id'];

const rotate = (hex: string, deg: number, dl = 0, dc = 1) => {
  const o = hexToOklch(hex);
  return oklchToHex({ l: clamp(o.l + dl, 0.12, 0.97), c: o.c * dc, h: (o.h + deg + 360) % 360 });
};

/** Five colors that go together, built around `base` (kept as the first color). */
export function harmony(base: string, kind: Harmony, rand: () => number = Math.random): string[] {
  const j = () => (rand() - 0.5) * 0.12; // a little lightness variety so palettes aren't flat
  switch (kind) {
    case 'analogous':
      return [base, rotate(base, 25, j()), rotate(base, 50, j()), rotate(base, -25, j()), rotate(base, -50, j())];
    case 'complementary':
      return [base, rotate(base, 0, 0.18, 0.6), rotate(base, 180), rotate(base, 180, 0.18, 0.6), rotate(base, 0, -0.22, 0.9)];
    case 'split':
      return [base, rotate(base, 150), rotate(base, 210), rotate(base, 150, 0.2, 0.6), rotate(base, 210, -0.2, 0.9)];
    case 'triadic':
      return [base, rotate(base, 120), rotate(base, 240), rotate(base, 120, 0.2, 0.6), rotate(base, 240, -0.2, 0.9)];
    case 'tetradic':
      return [base, rotate(base, 90), rotate(base, 180), rotate(base, 270), rotate(base, 0, 0.25, 0.4)];
    case 'mono': {
      const o = hexToOklch(base);
      return [base, ...[0.92, 0.75, 0.45, 0.28].map((l) => oklchToHex({ ...o, l }))];
    }
  }
}

/** A pleasant random color (avoids muddy and neon extremes). */
export const randomColor = (rand: () => number = Math.random) => oklchToHex({ l: 0.5 + rand() * 0.35, c: 0.08 + rand() * 0.12, h: rand() * 360 });

/** Tints and shades 50–900, evenly spaced by perceived lightness. */
export function scale(hex: string) {
  const o = hexToOklch(hex);
  const steps: [number, number][] = [[50, 0.97], [100, 0.93], [200, 0.86], [300, 0.78], [400, 0.69], [500, 0.6], [600, 0.51], [700, 0.42], [800, 0.33], [900, 0.24]];
  return steps.map(([name, l]) => ({ name, hex: oklchToHex({ l, c: o.c * (l > 0.9 ? 0.35 : l < 0.3 ? 0.7 : 1), h: o.h }) }));
}

// ---------- color-vision simulation ----------
export const VISION = [
  { id: 'normal', label: 'Typical vision' },
  { id: 'protanopia', label: 'Protanopia (red-blind)' },
  { id: 'deuteranopia', label: 'Deuteranopia (green-blind)' },
  { id: 'tritanopia', label: 'Tritanopia (blue-blind)' },
  { id: 'achromatopsia', label: 'Achromatopsia (no color)' },
] as const;
export type Vision = (typeof VISION)[number]['id'];

// Machado et al. 2009 matrices (severity 1.0), applied in linear RGB.
const MATRICES: Record<Exclude<Vision, 'normal' | 'achromatopsia'>, number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
export function simulate(hex: string, vision: Vision): string {
  if (vision === 'normal') return hex;
  const { r, g, b } = hexToRgb(hex);
  const [R, G, B] = [toLinear(r), toLinear(g), toLinear(b)];
  if (vision === 'achromatopsia') {
    const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    return rgbToHex({ r: fromLinear(y), g: fromLinear(y), b: fromLinear(y) });
  }
  const m = MATRICES[vision];
  return rgbToHex({
    r: fromLinear(clamp(m[0] * R + m[1] * G + m[2] * B)),
    g: fromLinear(clamp(m[3] * R + m[4] * G + m[5] * B)),
    b: fromLinear(clamp(m[6] * R + m[7] * G + m[8] * B)),
  });
}

// ---------- naming ----------
const NAMED: [string, string][] = [
  ['Black', '#000000'], ['Charcoal', '#36454f'], ['Gray', '#808080'], ['Silver', '#c0c0c0'], ['White', '#ffffff'], ['Ivory', '#fffff0'], ['Cream', '#fffdd0'],
  ['Beige', '#f5f5dc'], ['Sand', '#c2b280'], ['Tan', '#d2b48c'], ['Brown', '#8b4513'], ['Chocolate', '#5c3317'], ['Maroon', '#800000'], ['Burgundy', '#800020'],
  ['Red', '#e32636'], ['Crimson', '#dc143c'], ['Tomato', '#ff6347'], ['Coral', '#ff7f50'], ['Salmon', '#fa8072'], ['Peach', '#ffcba4'], ['Orange', '#ff8c00'],
  ['Rust', '#b7410e'], ['Amber', '#ffbf00'], ['Gold', '#ffd700'], ['Mustard', '#e1ad01'], ['Yellow', '#ffef00'], ['Lemon', '#fff44f'], ['Olive', '#808000'],
  ['Lime', '#a2e535'], ['Chartreuse', '#7fff00'], ['Green', '#2e8b57'], ['Forest', '#228b22'], ['Emerald', '#50c878'], ['Mint', '#98ff98'], ['Sage', '#9caf88'],
  ['Teal', '#008080'], ['Turquoise', '#40e0d0'], ['Aqua', '#00ffff'], ['Sky', '#87ceeb'], ['Cerulean', '#007ba7'], ['Blue', '#1f4fd8'], ['Cobalt', '#0047ab'],
  ['Navy', '#000080'], ['Midnight', '#191970'], ['Indigo', '#4b0082'], ['Periwinkle', '#ccccff'], ['Lavender', '#b57edc'], ['Violet', '#8f00ff'], ['Purple', '#6a0dad'],
  ['Plum', '#8e4585'], ['Magenta', '#ff00ff'], ['Fuchsia', '#c154c1'], ['Pink', '#ffc0cb'], ['Hot pink', '#ff69b4'], ['Rose', '#e8768d'], ['Blush', '#de5d83'],
];
export function colorName(hex: string) {
  const o = hexToOklch(hex);
  let best = NAMED[0][0], dist = Infinity;
  for (const [name, h] of NAMED) {
    const p = hexToOklch(h);
    const dh = Math.min(Math.abs(o.h - p.h), 360 - Math.abs(o.h - p.h)) / 180;
    const d = (o.l - p.l) ** 2 * 2 + (o.c - p.c) ** 2 * 6 + (Math.min(o.c, p.c) > 0.03 ? dh ** 2 * 0.8 : 0);
    if (d < dist) (dist = d), (best = name);
  }
  return best;
}

// ---------- extract a palette from an image ----------
/** k-means on sampled pixels; returns up to k distinct colors, most common first. */
export function extractPalette(rgba: Uint8ClampedArray, k = 6, rand: () => number = Math.random): string[] {
  const px: number[][] = [];
  const step = Math.max(1, Math.floor(rgba.length / 4 / 6000));
  for (let i = 0; i < rgba.length / 4; i += step) if (rgba[i * 4 + 3] > 128) px.push([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]);
  if (px.length === 0) return [];
  // k-means++ style start
  const centers: number[][] = [px[Math.floor(rand() * px.length)]];
  const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  while (centers.length < k) {
    const dists = px.map((p) => Math.min(...centers.map((c) => d2(p, c))));
    const total = dists.reduce((a, b) => a + b, 0);
    if (total === 0) break;
    let r = rand() * total, i = 0;
    while ((r -= dists[i]) > 0 && i < px.length - 1) i++;
    centers.push(px[i]);
  }
  let counts: number[] = [];
  for (let iter = 0; iter < 12; iter++) {
    const sums = centers.map(() => [0, 0, 0]);
    counts = centers.map(() => 0);
    for (const p of px) {
      let bi = 0, bd = Infinity;
      centers.forEach((c, i) => {
        const d = d2(p, c);
        if (d < bd) (bd = d), (bi = i);
      });
      sums[bi][0] += p[0];
      sums[bi][1] += p[1];
      sums[bi][2] += p[2];
      counts[bi]++;
    }
    centers.forEach((c, i) => counts[i] && (c.splice(0, 3, sums[i][0] / counts[i], sums[i][1] / counts[i], sums[i][2] / counts[i])));
  }
  const out = centers.map((c, i) => ({ hex: rgbToHex({ r: c[0], g: c[1], b: c[2] }), n: counts[i] })).filter((c) => c.n > 0).sort((a, b) => b.n - a.n);
  // drop near-duplicates
  const unique: string[] = [];
  for (const c of out) if (!unique.some((u) => Math.sqrt(d2(Object.values(hexToRgb(u)), Object.values(hexToRgb(c.hex)))) < 18)) unique.push(c.hex);
  return unique;
}

// ---------- gradients ----------
export type GradientKind = 'linear' | 'radial' | 'conic';
export interface GradientStop {
  id: string;
  color: string;
  pos: number; // 0–100
}
export function gradientCss(kind: GradientKind, angle: number, stops: GradientStop[]) {
  const s = [...stops].sort((a, b) => a.pos - b.pos).map((x) => `${x.color} ${Math.round(x.pos)}%`).join(', ');
  if (kind === 'linear') return `linear-gradient(${Math.round(angle)}deg, ${s})`;
  if (kind === 'radial') return `radial-gradient(circle at center, ${s})`;
  return `conic-gradient(from ${Math.round(angle)}deg at center, ${s})`;
}

/** Color at a position along the stops (for adding a new stop in between). */
export function colorAt(stops: GradientStop[], pos: number) {
  const s = [...stops].sort((a, b) => a.pos - b.pos);
  if (pos <= s[0].pos) return s[0].color;
  if (pos >= s[s.length - 1].pos) return s[s.length - 1].color;
  for (let i = 0; i < s.length - 1; i++)
    if (pos >= s[i].pos && pos <= s[i + 1].pos) {
      const t = (pos - s[i].pos) / (s[i + 1].pos - s[i].pos || 1);
      const a = hexToRgb(s[i].color), b = hexToRgb(s[i + 1].color);
      return rgbToHex({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t });
    }
  return s[0].color;
}

// ---------- export ----------
export function paletteExports(colors: string[]) {
  const names = colors.map((_, i) => `color-${i + 1}`);
  return {
    'CSS variables': `:root {\n${colors.map((c, i) => `  --${names[i]}: ${c};`).join('\n')}\n}`,
    Tailwind: `colors: {\n${colors.map((c, i) => `  '${names[i]}': '${c}',`).join('\n')}\n}`,
    JSON: JSON.stringify(colors, null, 2),
    'HEX list': colors.map((c) => c.toUpperCase()).join('\n'),
  };
}
