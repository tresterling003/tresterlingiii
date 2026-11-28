"use client";
/** Progress photos live only on this device (IndexedDB). They are never uploaded. */
export type Photo = { id: string; day: string; pose: "front" | "side" | "back"; blob: Blob; createdAt: number };

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open("arc-photos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("photos", { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function allPhotos(): Promise<Photo[]> {
  const db = await open();
  return new Promise((res, rej) => {
    const q = db.transaction("photos").objectStore("photos").getAll();
    q.onsuccess = () => res((q.result as Photo[]).sort((a, b) => a.createdAt - b.createdAt));
    q.onerror = () => rej(q.error);
  });
}

export async function savePhoto(p: Photo) {
  const db = await open();
  return new Promise<void>((res, rej) => {
    const t = db.transaction("photos", "readwrite");
    t.objectStore("photos").put(p);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

export async function deletePhoto(id: string) {
  const db = await open();
  return new Promise<void>((res, rej) => {
    const t = db.transaction("photos", "readwrite");
    t.objectStore("photos").delete(id);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

export async function askPersistence() {
  try { await navigator.storage?.persist?.(); } catch {}
}
