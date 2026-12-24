export interface ItemSave { at: 'home' | 'inventory' | 'world' | 'used'; slot?: number; p?: number[]; q?: number[] }
export interface GameSave {
  version: 1;
  seed: string | null;
  done: string[];
  items: Record<string, ItemSave>;
  clock: number;
  lamps: Record<string, boolean>;
  elapsed: number;
  hintsUsed: number;
  player: number[];
}
export interface CaseRecord { when: string; seconds: number; hints: number; ending: string; seed: string | null }
export interface Profile { records: CaseRecord[] }
export interface Settings {
  textSize: number; volume: number; captions: boolean; reduceFlash: boolean; reduceSudden: boolean;
  leftHanded: boolean; seated: boolean; smoothMove: boolean; snapTurn: boolean; vignette: boolean; hints: boolean; sensitivity: number; brightness: number;
}
export const DEFAULT_SETTINGS: Settings = {
  textSize: 1, volume: 0.8, captions: true, reduceFlash: false, reduceSudden: false,
  leftHanded: false, seated: false, smoothMove: false, snapTurn: true, vignette: true, hints: true, sensitivity: 1, brightness: 1,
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
  loadGame(): GameSave | null {
    const g = this.read<GameSave>('game');
    return g && g.version === 1 && Array.isArray(g.done) && g.items && typeof g.items === 'object' ? g : null;
  }
  saveGame(g: GameSave) { this.write('game', g); }
  clearGame() { try { this.store.removeItem('blackbox.game'); } catch { /* blocked */ } }
  loadProfile(): Profile { const p = this.read<Profile>('profile'); return p && Array.isArray(p.records) ? p : { records: [] }; }
  addRecord(r: CaseRecord) { const p = this.loadProfile(); p.records.push(r); this.write('profile', p); return p; }
  loadSettings(): Settings { return { ...DEFAULT_SETTINGS, ...(this.read<Partial<Settings>>('settings') ?? {}) }; }
  saveSettings(s: Settings) { this.write('settings', s); }
}
