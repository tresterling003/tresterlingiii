import type { CharacterDef, SaveData, Settings } from '../types';
import { addStack, generateGear } from '../systems/inventory';
import { Rng, hashString } from './rng';

const SAVE_KEY = 'zanshin.save.v1';
const SETTINGS_KEY = 'zanshin.settings.v1';

export function newSave(char: CharacterDef): SaveData {
  const rng = new Rng(hashString(char.name) ^ Date.now());
  const s: SaveData = {
    version: 1,
    char,
    level: 1,
    xp: 0,
    mon: 500,
    inventory: [],
    equipped: {},
    skills: {},
    skillPoints: 0,
    jutsuRanks: [1, 1, 1, 1, 1],
    quest: { active: 'q1', step: 0, progress: 0, done: [] },
    zone: 'village',
    pos: null,
    feats: [],
    shards: [],
    ownedCosmetics: ['none', 'cloth', 'fox'],
    bagBonus: 0,
    recipes: [],
    bounty: null,
    counters: {},
    playTime: 0,
    ultUnlocked: false,
    nightUnlocked: false,
    created: Date.now(),
  };
  s.equipped.weapon = generateGear('weapon', 1, 1, rng, 'Academy');
  s.equipped.chest = generateGear('chest', 0, 1, rng, 'Academy Flak Vest');
  s.equipped.feet = generateGear('feet', 0, 1, rng, 'Academy Tabi');
  addStack(s.inventory, 'ration', 3);
  addStack(s.inventory, 'ki_pill', 1);
  addStack(s.inventory, 'silk', 2);
  addStack(s.inventory, 'hardwood', 2);
  return s;
}

function storage(): Storage | null {
  try {
    const k = '__zanshin_probe';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return null;
  }
}

export function loadSave(): SaveData | null {
  const st = storage();
  if (!st) return null;
  try {
    const raw = st.getItem(SAVE_KEY);
    if (!raw) return null;
    return migrate(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function migrate(d: Partial<SaveData>): SaveData | null {
  if (!d || d.version !== 1 || !d.char) return null;
  const base = newSave(d.char);
  const s = { ...base, ...d } as SaveData;
  s.counters ??= {};
  s.recipes ??= [];
  s.ownedCosmetics ??= ['none', 'cloth', 'fox'];
  s.jutsuRanks ??= [1, 1, 1, 1, 1];
  s.shards ??= [];
  s.feats ??= [];
  return s;
}

export function writeSave(s: SaveData): boolean {
  const st = storage();
  if (!st) return false;
  try {
    st.setItem(SAVE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function deleteSave() {
  storage()?.removeItem(SAVE_KEY);
}

export function defaultSettings(): Settings {
  const mobile = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  return {
    quality: mobile ? 'low' : 'medium',
    sensitivity: 1,
    invertY: false,
    music: 0.5,
    sfx: 0.8,
    touchScale: 1,
    touchOpacity: 0.75,
    showFps: false,
    rumble: true,
    autoTarget: true,
    camDistance: 1,
  };
}

export function loadSettings(): Settings {
  const st = storage();
  const def = defaultSettings();
  if (!st) return def;
  try {
    const raw = st.getItem(SETTINGS_KEY);
    return raw ? { ...def, ...JSON.parse(raw) } : def;
  } catch {
    return def;
  }
}

export function writeSettings(s: Settings) {
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}
