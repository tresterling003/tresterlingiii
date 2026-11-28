import { useCallback, useEffect, useRef, useState } from 'react';
import { useCloud } from '@/cloud/CloudProvider';
import { projectsPath, queueWrite, type LoadState } from '@/cloud/useCloudData';
import { readEvents, type CalEvent } from './model';

/** Calendar events live in the person's private cloud area (hidden from My Projects by the "_"). */
const DOC = '_cal-events';

export function useCalendar() {
  const { db, userId } = useCloud();
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const latest = useRef<CalEvent[]>([]);

  useEffect(() => {
    if (!db || !userId) return;
    return db.doc(`${projectsPath(userId)}/${DOC}`).onSnapshot(
      (snap) => {
        const list = readEvents(snap.exists ? snap.data() : undefined);
        latest.current = list;
        setEvents(list);
        if (!snap.metadata.fromCache) setState('ready');
      },
      () => setState('error'),
    );
  }, [db, userId]);

  useEffect(() => {
    if (state !== 'loading') return;
    const t = setTimeout(() => setState('slow'), 10000);
    return () => clearTimeout(t);
  }, [state]);

  const save = useCallback(
    (change: (list: CalEvent[]) => CalEvent[]) => {
      if (!db || !userId) return Promise.reject(new Error('Not connected'));
      const ref = db.doc(`${projectsPath(userId)}/${DOC}`);
      return queueWrite(ref.path, async () => {
        const next = change(latest.current);
        latest.current = next;
        setEvents(next);
        await ref.set({ items: next, updatedAt: new Date().toISOString() });
      });
    },
    [db, userId],
  );

  return { events, state, save };
}
