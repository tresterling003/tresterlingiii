/**
 * Live-mode action sync (browser side).
 *
 * Every data action runs right away on this device so the app feels instant,
 * then the same action is sent to the server, which re-runs it with the
 * signed-in user, checks permissions, saves it, and returns the authoritative
 * data. If the server says no, this device rolls back to the server's copy.
 */
import { getMode } from "@/lib/demo/store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFn = (...args: any[]) => any;

/** Raw actions by name, for the server to run. */
export const ACTION_REGISTRY: Record<string, AnyFn> = {};

type Sender = (name: string, args: unknown[], uids: string[]) => void;
let sender: Sender | null = null;
export function setActionSender(s: Sender | null) {
  sender = s;
}

export function liveAction<F extends AnyFn>(name: string, fn: F): F {
  ACTION_REGISTRY[name] = fn;
  const wrapped = (...args: Parameters<F>): ReturnType<F> => {
    if (typeof window === "undefined" || getMode() !== "live") return fn(...args);
    const g = globalThis as { __rrUidRecorder?: string[] };
    const prev = g.__rrUidRecorder;
    const uids: string[] = [];
    g.__rrUidRecorder = uids;
    let result: ReturnType<F>;
    try {
      result = fn(...args);
    } finally {
      g.__rrUidRecorder = prev;
    }
    const failed = !!result && typeof result === "object" && (result as { ok?: boolean }).ok === false;
    if (!failed) sender?.(name, args, uids);
    return result;
  };
  return wrapped as F;
}
