import { useCallback, useEffect, useState } from 'react';
import type { ScreenStatus } from '../../shared/types';
import { listScreenStatus } from '../api';

/** TVs check in every minute; one not heard from in 3 minutes counts as offline. */
export const ONLINE_WINDOW_MS = 3 * 60_000;

export function isOnline(status: ScreenStatus | undefined, now = Date.now()): boolean {
  return Boolean(status && now - new Date(status.last_seen_at).getTime() < ONLINE_WINDOW_MS);
}

export function useScreenStatus(pollMs = 20_000) {
  const [statuses, setStatuses] = useState<Record<string, ScreenStatus>>({});
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const rows = await listScreenStatus();
      setStatuses(Object.fromEntries(rows.map((r) => [r.screen_id, r])));
    } catch {
      /* keep the last known status */
    }
    setNow(Date.now());
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), pollMs);
    return () => clearInterval(t);
  }, [load, pollMs]);

  return { statuses, now, reload: load };
}
