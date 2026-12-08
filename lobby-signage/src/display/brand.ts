import { bodyFont, headingFont } from '../shared/fonts';
import type { Settings } from '../shared/types';

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [11, 31, 58];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}

/** Blend two colors; amount 0 = a, 1 = b. */
export function mix(a: string, b: string, amount: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * amount) as [number, number, number]);
}

export function luminance(hex: string): number {
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio, 1 (none) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Black or white text, whichever reads better on this background. */
export function textOn(hex: string): string {
  return luminance(hex) > 0.4 ? '#0b0f19' : '#ffffff';
}

export function alpha(hex: string, opacity: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export const LIGHT_BG = '#f4f5f7';

export interface BrandColors {
  primary: string;
  primaryDark: string;
  secondary: string;
  accent: string;
  onAccent: string;
  /** A highlight color that still reads on a light background. */
  hiOnLight: string;
}

export function brandColors(settings: Partial<Settings>): BrandColors {
  let primary = settings.primary_color || '#0b1f3a';
  // The sidebar and slides use white text on the primary color, so very light colors are darkened.
  if (luminance(primary) > 0.3) primary = mix(primary, '#000000', 0.55);
  const secondary = settings.secondary_color || '#1d4e89';
  const accent = settings.accent_color || '#ffb81c';
  const hiOnLight = contrast(accent, LIGHT_BG) >= 3 ? accent : contrast(secondary, LIGHT_BG) >= 3 ? secondary : primary;
  return { primary, primaryDark: mix(primary, '#000000', 0.38), secondary, accent, onAccent: textOn(accent), hiOnLight };
}

export function applyBrand(stage: HTMLElement, settings: Settings): void {
  const c = brandColors(settings);
  const vars: Record<string, string> = {
    '--primary': c.primary,
    '--primary-dark': c.primaryDark,
    '--primary-light': mix(c.primary, '#ffffff', 0.12),
    '--secondary': c.secondary,
    '--on-secondary': textOn(c.secondary),
    '--accent': c.accent,
    '--on-accent': c.onAccent,
    '--hi-on-light': c.hiOnLight,
    '--font-head': headingFont(settings.font_heading).family,
    '--font-body': bodyFont(settings.font_body).family,
    '--head-case': settings.heading_caps === false ? 'none' : 'uppercase',
  };
  for (const [name, value] of Object.entries(vars)) stage.style.setProperty(name, value);
}

/** Starts loading the fonts a page needs, and resolves when they are ready (or after a short wait). */
export function fontsReady(families: string[], ms = 2500): Promise<void> {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!fonts || typeof fonts.load !== 'function') return Promise.resolve();
  const loads = families.map((family) => {
    const first = family.split(',')[0].trim();
    return Promise.all([fonts.load(`500 40px ${first}`), fonts.load(`800 40px ${first}`)]).catch(() => undefined);
  });
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    void Promise.all(loads).then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}
