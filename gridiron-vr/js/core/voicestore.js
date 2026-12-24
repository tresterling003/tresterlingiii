// The Voice Booth's recordings, kept in this browser (IndexedDB) on the device you recorded on.
// A clip: { id, group: 'sideline' | 'field' | 'ref' | 'review' | 'chant', sub, idx, blob, dur, made }
//   sideline: sub = trash | hype | groan
//   field:    idx = 0..2 (trash talker 1-3), sub = line | tackle | beat | score | any
const DB = 'gridiron-voices', STORE = 'clips';
let dbp = null;

function db() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no IndexedDB')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}

function run(mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode), st = tx.objectStore(STORE);
    const req = fn(st);
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export const listClips = () => run('readonly', (s) => s.getAll()).then((a) => a || []).catch(() => []);
export const addClip = (clip) => run('readwrite', (s) => s.add({ ...clip, made: Date.now() }));
export const deleteClip = (id) => run('readwrite', (s) => s.delete(id));

// the file name a clip gets in a download, matching tools/voices/prepare.mjs (n counts from 1)
export function clipName(c, n) {
  const k = String(n).padStart(2, '0');
  if (c.group === 'sideline') return `sideline_${c.sub}_${k}.wav`;
  if (c.group === 'field') return `field${(c.idx || 0) + 1}_${c.sub && c.sub !== 'any' ? c.sub + '_' : ''}${k}.wav`;
  return `${c.group}_${k}.wav`;
}
