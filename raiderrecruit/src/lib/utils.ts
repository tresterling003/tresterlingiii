type ClassValue = string | number | false | null | undefined | ClassValue[];

/** Join class names, skipping falsy values. */
export function cn(...values: ClassValue[]): string {
  const out: string[] = [];
  for (const v of values) {
    if (!v) continue;
    if (Array.isArray(v)) {
      const inner = cn(...v);
      if (inner) out.push(inner);
    } else out.push(String(v));
  }
  return out.join(" ");
}

export function uid(prefix = "id"): string {
  // Live mode: the server re-runs each action with the ids the browser made,
  // so both copies of the data agree (see src/lib/live/context.ts).
  const hooks = globalThis as { __rrUidReplay?: () => string | undefined; __rrUidRecorder?: string[] };
  const replayed = hooks.__rrUidReplay?.();
  if (replayed) return replayed;
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const id = `${prefix}_${Date.now().toString(36)}${rand}`;
  hooks.__rrUidRecorder?.push(id);
  return id;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function pct(part: number, whole: number): number {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/**
 * A hard-to-guess token for invite links (80 random bits), e.g. "inv_k3x9…".
 * Recorded and replayed like uid() so the server keeps the same value.
 */
export function secureToken(prefix = "inv"): string {
  const hooks = globalThis as { __rrUidReplay?: () => string | undefined; __rrUidRecorder?: string[] };
  const replayed = hooks.__rrUidReplay?.();
  if (replayed) return replayed;
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const token = `${prefix}_${[...bytes].map((b) => alphabet[b % alphabet.length]).join("")}`;
  hooks.__rrUidRecorder?.push(token);
  return token;
}
