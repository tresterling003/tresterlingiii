import type { Difficulty } from './hints';
import { readNight, type NightRecord, type NightSave } from './night';
import { ROOMS } from './rooms';

export interface ItemSave { at: 'home' | 'inventory' | 'world' | 'used'; slot?: number; p?: number[]; q?: number[] }
export interface GameSave {
  version: 2;
  seed: string | null;
  done: string[];
  items: Record<string, ItemSave>;
  elapsed: number;
  hintsUsed: number;
  hintsPaid: string[];
  difficulty: Difficulty;
  free: boolean;
  player: number[];
  /** Whatever else a room needs to remember. */
  extra: Record<string, unknown>;
}
export interface CaseRecord { when: string; seconds: number; hints: number; ending: string; seed: string | null; room: string; difficulty: Difficulty; free: boolean }
export interface Profile { records: CaseRecord[]; /** Secrets found, by room. */ eggs: Record<string, string[]>; boxOpened?: boolean; /** Finished games, all six rooms in one night. */ nights?: NightRecord[] }
export interface Settings {
  textSize: number; volume: number; captions: boolean; music: boolean; reduceFlash: boolean; reduceSudden: boolean;
  leftHanded: boolean; seated: boolean; stickWalk: boolean; snapTurn: boolean; vignette: boolean; sensitivity: number; brightness: number;
  difficulty: Difficulty; glint: boolean; /** Glow, grain and colour on a screen. Never in a headset. */ film: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  textSize: 1, volume: 0.8, captions: true, music: true, reduceFlash: false, reduceSudden: false,
  leftHanded: false, seated: false, stickWalk: true, snapTurn: true, vignette: true, sensitivity: 1, brightness: 1,
  difficulty: 'medium', glint: true, film: true,
};

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const memory = new Map<string, string>();
const fallback: Store = {
  getItem: k => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v), removeItem: k => void memory.delete(k),
};

/** All persistence. Damaged or missing data always falls back to a clean value. */
export class SaveFile {
  private store: Store;
  constructor(store?: Store) {
    let s = store;
    if (!s) try { s = globalThis.localStorage; s?.getItem('x'); } catch { s = undefined; }
    this.store = s ?? fallback;
  }
  private read<T>(k: string): T | null {
    try { return JSON.parse(this.store.getItem('blackbox.' + k) ?? 'null') as T | null; } catch { return null; }
  }
  private write(k: string, v: unknown) { try { this.store.setItem('blackbox.' + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } }

  /** Each room keeps its own run, so leaving one to try another loses nothing. */
  loadGame(room: string): GameSave | null {
    let g = this.read<GameSave>('game.' + room);
    if (!g && room === 'room614') { // the first release had one room and one save
      const o = this.read<GameSave & { version: number; clock?: number; lamps?: unknown }>('game');
      if (o && (o.version as number) === 1 && Array.isArray(o.done)) g = { ...o, version: 2, hintsPaid: [], difficulty: 'medium', free: false, extra: { clock: o.clock ?? -1, lamps: o.lamps ?? {} } };
    }
    return g && g.version === 2 && Array.isArray(g.done) && g.items && typeof g.items === 'object' ? { ...g, hintsPaid: Array.isArray(g.hintsPaid) ? g.hintsPaid : [], extra: g.extra ?? {} } : null;
  }
  saveGame(room: string, g: GameSave) { this.write('game.' + room, g); }
  clearGame(room: string) { try { this.store.removeItem('blackbox.game.' + room); if (room === 'room614') this.store.removeItem('blackbox.game'); } catch { /* blocked */ } }

  loadProfile(): Profile {
    const p = this.read<Profile>('profile');
    const records = p && Array.isArray(p.records) ? p.records.map(r => ({ ...r, room: r.room ?? 'room614', difficulty: r.difficulty ?? 'medium', free: r.free ?? false })) : [];
    const eggs: Profile['eggs'] = {};
    if (p?.eggs && typeof p.eggs === 'object') for (const [k, v] of Object.entries(p.eggs)) if (Array.isArray(v)) eggs[k] = v.filter(x => typeof x === 'string');
    return { records, eggs, boxOpened: !!p?.boxOpened, nights: p && Array.isArray(p.nights) ? p.nights.filter(n => n && Number.isFinite(n.seconds)) : [] };
  }
  addRecord(r: CaseRecord) { const p = this.loadProfile(); p.records.push(r); this.write('profile', p); return p; }
  /** Returns true the first time. */
  addEgg(room: string, egg: string) { const p = this.loadProfile(), l = (p.eggs[room] ??= []); if (l.includes(egg)) return false; l.push(egg); this.write('profile', p); return true; }
  /** The game in progress. Its rooms are saved apart from single rooms played in the arcade. */
  loadNight(): NightSave | null { return readNight(this.read<NightSave>('night')); }
  saveNight(n: NightSave) { this.write('night', n); }
  clearNight() { try { this.store.removeItem('blackbox.night'); } catch { /* blocked */ } for (const r of ROOMS) this.clearGame('night.' + r.id); }
  addNight(n: NightRecord) { const p = this.loadProfile(); (p.nights ??= []).push(n); this.write('profile', p); }
  setBoxOpened() { const p = this.loadProfile(); p.boxOpened = true; this.write('profile', p); }
  loadSettings(): Settings { const s = { ...DEFAULT_SETTINGS, ...(this.read<Partial<Settings>>('settings') ?? {}) }; if (!['easy', 'medium', 'hard'].includes(s.difficulty)) s.difficulty = 'medium'; return s; }
  saveSettings(s: Settings) { this.write('settings', s); }
}
