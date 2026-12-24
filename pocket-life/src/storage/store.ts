import type { SaveFile } from '../sim/save';

const DB = 'pocket-life', KEEP = 5;
export interface Slot { id: string; name: string; savedOn: string; time: number }

const wrap = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });

/** Saves in the browser's database. Each write also keeps the previous versions as backups, atomically. */
export class WorldStore {
  private constructor(private db: IDBDatabase | null) {}
  /** Falls back to a store that cannot save when the browser forbids storage. */
  static async open(): Promise<WorldStore> {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('worlds', { keyPath: 'body.id' });
        req.result.createObjectStore('backups', { keyPath: ['body.id', 'body.savedOn'] });
      };
      return new WorldStore(await wrap(req));
    } catch {
      return new WorldStore(null);
    }
  }
  get works(): boolean { return this.db !== null; }

  async put(save: SaveFile, backup = false): Promise<void> {
    if (!this.db) throw new Error('This browser is not letting the game save.');
    const t = this.db.transaction(['worlds', 'backups'], 'readwrite', { durability: 'strict' });
    const worlds = t.objectStore('worlds'), backups = t.objectStore('backups'), id = save.body.id;
    if (backup) {
      const old = await wrap(worlds.get(id));
      if (old) {
        backups.put(old);
        const keys = await wrap(backups.getAllKeys(IDBKeyRange.bound([id, ''], [id, '\uffff'])));
        for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) backups.delete(k);
      }
    }
    worlds.put(save);
    await finished(t);
  }
  async get(id: string): Promise<SaveFile | undefined> {
    return this.db ? wrap(this.db.transaction('worlds').objectStore('worlds').get(id)) : undefined;
  }
  async list(): Promise<Slot[]> {
    if (!this.db) return [];
    const all: SaveFile[] = await wrap(this.db.transaction('worlds').objectStore('worlds').getAll());
    return all.map((s) => ({ id: s.body.id, name: s.body.name, savedOn: s.body.savedOn, time: s.body.time })).sort((a, b) => b.savedOn.localeCompare(a.savedOn));
  }
  /** Newest first. */
  async backups(id: string): Promise<SaveFile[]> {
    if (!this.db) return [];
    const all: SaveFile[] = await wrap(this.db.transaction('backups').objectStore('backups').getAll(IDBKeyRange.bound([id, ''], [id, '\uffff'])));
    return all.reverse();
  }
}
