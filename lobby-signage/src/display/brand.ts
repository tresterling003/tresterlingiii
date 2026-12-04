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

function luminance(hex: string): number {
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Black or white text, whichever reads better on this background. */
export function textOn(hex: string): string {
  return luminance(hex) > 0.4 ? '#0b0f19' : '#ffffff';
}

export function applyBrand(stage: HTMLElement, settings: Settings): void {
  let primary = settings.primary_color || '#0b1f3a';
  // The sidebar and slides use white text on the primary color, so very light colors are darkened.
  if (luminance(primary) > 0.3) primary = mix(primary, '#000000', 0.55);
  const vars: Record<string, string> = {
    '--primary': primary,
    '--primary-dark': mix(primary, '#000000', 0.38),
    '--primary-light': mix(primary, '#ffffff', 0.12),
    '--secondary': settings.secondary_color || '#1d4e89',
    '--on-secondary': textOn(settings.secondary_color || '#1d4e89'),
    '--accent': settings.accent_color || '#ffb81c',
    '--on-accent': textOn(settings.accent_color || '#ffb81c'),
  };
  for (const [name, value] of Object.entries(vars)) stage.style.setProperty(name, value);
}
