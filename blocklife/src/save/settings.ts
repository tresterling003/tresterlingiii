// Device-local settings (localStorage).

export type Quality = 'low' | 'med' | 'high';

export interface Settings {
  quality: Quality;
  showFps: boolean;
  sensitivity: number; // 0.2 .. 3
  invertY: boolean;
  volume: number; // 0..1
  autoLowered: boolean;
  /** Sun shadows (Medium and High). */
  shadows: boolean;
  /** Natural ground and foliage meshed as smooth surfaces (off: classic cubes). */
  smoothTerrain: boolean;
  /** Lower the render resolution a little when the frame rate drops. */
  autoRes: boolean;
  tipsDone: string[];
}

const KEY = 'blocklife.settings.v1';

export const isTouch =
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0);

export function defaultSettings(): Settings {
  return {
    quality: isTouch ? 'med' : 'high',
    showFps: false,
    sensitivity: 1,
    invertY: false,
    volume: 0.7,
    autoLowered: false,
    shadows: true,
    smoothTerrain: true,
    autoRes: true,
    tipsDone: [],
  };
}

export function loadSettings(): Settings {
  const d = defaultSettings();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const s = JSON.parse(raw) as Partial<Settings> & { gfx?: number };
    // Saves from before dynamic resolution may have been dropped to Low by the old, stricter
    // frame-rate check: give the new graphics one more chance at the default quality.
    if (!s.gfx && s.autoLowered && s.quality === 'low') {
      s.quality = d.quality;
      s.autoLowered = false;
    }
    return { ...d, ...s, tipsDone: Array.isArray(s.tipsDone) ? s.tipsDone : [] };
  } catch {
    return d;
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...s, gfx: 2 }));
  } catch {
    /* storage unavailable: settings last for this session only */
  }
}

export interface QualityProfile {
  viewChunks: number;
  pixelRatio: number;
  patterns: boolean;
  /** Shadow map size in texels (0 = no shadows), the radius it covers, and how often it is redrawn. */
  shadowSize: number;
  shadowRadius: number;
  shadowEvery: number;
  softShadows: boolean;
  /** Curved parts of the smooth ground get extra points where they bend more than this (degrees, 0 = off). */
  detailAngle: number;
}

export function qualityProfile(q: Quality): QualityProfile {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  switch (q) {
    case 'low':
      return {
        viewChunks: 4,
        pixelRatio: Math.min(dpr, 1),
        patterns: false,
        shadowSize: 0,
        shadowRadius: 0,
        shadowEvery: 1,
        softShadows: false,
        detailAngle: 0,
      };
    case 'med':
      return {
        viewChunks: 6,
        pixelRatio: Math.min(dpr, 1.5),
        patterns: true,
        shadowSize: 1024,
        shadowRadius: 44,
        shadowEvery: isTouch ? 2 : 1,
        softShadows: true,
        detailAngle: 20,
      };
    case 'high':
    default:
      return {
        viewChunks: 9,
        pixelRatio: Math.min(dpr, 2),
        patterns: true,
        shadowSize: isTouch ? 1536 : 2048,
        shadowRadius: isTouch ? 56 : 72,
        shadowEvery: 1,
        softShadows: true,
        detailAngle: 12,
      };
  }
}
