// Device-local settings (localStorage).

export type Quality = 'low' | 'med' | 'high';

export interface Settings {
  quality: Quality;
  showFps: boolean;
  sensitivity: number; // 0.2 .. 3
  invertY: boolean;
  volume: number; // 0..1
  autoLowered: boolean;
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
    tipsDone: [],
  };
}

export function loadSettings(): Settings {
  const d = defaultSettings();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const s = JSON.parse(raw) as Partial<Settings>;
    return { ...d, ...s, tipsDone: Array.isArray(s.tipsDone) ? s.tipsDone : [] };
  } catch {
    return d;
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: settings last for this session only */
  }
}

export interface QualityProfile {
  viewChunks: number;
  pixelRatio: number;
  antialias: boolean;
  patterns: boolean;
}

export function qualityProfile(q: Quality): QualityProfile {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const cap = isTouch ? 1.5 : 2;
  switch (q) {
    case 'low':
      return { viewChunks: 4, pixelRatio: Math.min(dpr, 1), antialias: false, patterns: false };
    case 'med':
      return { viewChunks: 6, pixelRatio: Math.min(dpr, 1.5), antialias: false, patterns: true };
    case 'high':
    default:
      return { viewChunks: 9, pixelRatio: Math.min(dpr, cap), antialias: !isTouch, patterns: true };
  }
}
