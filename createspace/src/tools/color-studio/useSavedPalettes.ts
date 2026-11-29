import { useCallback, useEffect, useRef, useState } from 'react';
import { useCloud } from '@/cloud/CloudProvider';
import { projectsPath, queueWrite } from '@/cloud/useCloudData';
import { readJSON, writeJSON } from '@/lib/storage';
import { normalizeHex } from './color';

export interface SavedPalette {
  id: string;
  name: string;
  colors: string[];
  createdAt: string;
}

const DOC = '_color-palettes';
const LOCAL = 'color-palettes';
export const MAX_SAVED = 100;

const read = (data: unknown): SavedPalette[] => {
  const items = Array.isArray((data as { items?: unknown })?.items) ? ((data as { items: unknown[] }).items) : Array.isArray(data) ? data : [];
  return (items as Record<string, unknown>[])
    .filter((p) => p && typeof p.id === 'string' && Array.isArray(p.colors))
    .map((p) => ({
      id: p.id as string,
      name: typeof p.name === 'string' ? p.name.slice(0, 80) : 'Palette',
      colors: (p.colors as unknown[]).map((c) => (typeof c === 'string' ? normalizeHex(c) : null)).filter((c): c is string => !!c).slice(0, 10),
      createdAt: String(p.createdAt ?? ''),
    }));
};

/** Saved palettes: in the person's account when cloud storage is connected, otherwise in this browser. */
export function useSavedPalettes() {
  const { db, userId, status } = useCloud();
  const cloud = status === 'ready' && !!db && !!userId;
  const [palettes, setPalettes] = useState<SavedPalette[]>(() => read(readJSON<unknown>(LOCAL, [], (_v): _v is unknown => true)));
  const latest = useRef(palettes);
  latest.current = palettes;

  useEffect(() => {
    if (!cloud) return;
    return db!.doc(`${projectsPath(userId!)}/${DOC}`).onSnapshot((snap) => setPalettes(read(snap.exists ? snap.data() : undefined)));
  }, [cloud, db, userId]);

  const save = useCallback(
    async (change: (l: SavedPalette[]) => SavedPalette[]) => {
      const next = change(latest.current).slice(0, MAX_SAVED);
      latest.current = next;
      setPalettes(next);
      if (cloud) {
        const ref = db!.doc(`${projectsPath(userId!)}/${DOC}`);
        await queueWrite(ref.path, () => ref.set({ items: next }));
      } else writeJSON(LOCAL, next);
    },
    [cloud, db, userId],
  );

  return { palettes, save, where: cloud ? 'your account' : 'this browser' };
}
