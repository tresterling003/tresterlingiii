// Graphics profiles. 'quest' is tuned for the Quest 1/2 browser (and phones), 'high' for
// PCs, PC VR and Quest 3, 'low' is the safety net for a struggling headset or phone.
// mobilePixelRatio caps the render resolution on phones, whose screens are very dense.

export const GFX = {
  low: {
    name: 'low', crowdStep: 1, wideFrom: 1, fieldTex: 2048, turfPBR: false, turfDetail: true, shadows: false, shadowMap: 0,
    playerDetail: 0, envMap: true, beams: 0, haze: 0.0015, fbScale: 0.8, foveation: 1, pixelRatio: 1, mobilePixelRatio: 1, crowdAA: false, crowdAniso: 1, post: false,
  },
  quest: {
    name: 'quest', crowdStep: 1, wideFrom: 2, fieldTex: 2048, turfPBR: false, turfDetail: true, shadows: false, shadowMap: 0,
    playerDetail: 1, envMap: true, beams: 6, haze: 0.0017, grass: 4500, fbScale: 0.9, foveation: 1, pixelRatio: 1, mobilePixelRatio: 1.5, crowdAA: true, crowdAniso: 2, post: false,
  },
  high: {
    name: 'high', crowdStep: 1, wideFrom: 9, fieldTex: 4096, turfPBR: true, turfDetail: true, shadows: true, shadowMap: 2048,
    playerDetail: 2, envMap: true, beams: 14, haze: 0.0018, grass: 18000, fbScale: 1.0, foveation: 0.4, pixelRatio: 1.25, mobilePixelRatio: 2, crowdAA: true, crowdAniso: 4, post: true, scatter: true,
  },
};

// Which headset is this? Quest 1 reports "Quest", later models "Quest 2", "Quest 3", "Quest Pro".
export function questModel(ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '') {
  if (!/OculusBrowser|Quest|Pacific/i.test(ua)) return 0;
  const m = ua.match(/Quest\s*(\d|Pro)/i);
  if (!m) return 1;
  return m[1].toLowerCase() === 'pro' ? 2 : parseInt(m[1], 10);
}

// Setting value (auto | low | medium | high) -> profile name. Phones get Medium on Auto.
export function pickProfile(setting, model, mobile = false) {
  if (setting === 'low' || setting === 'high' || setting === 'quest') return setting;
  if (setting === 'medium') return 'quest';
  if (mobile) return 'quest';
  if (!model) return 'high';
  return model >= 3 ? 'high' : 'quest';
}
