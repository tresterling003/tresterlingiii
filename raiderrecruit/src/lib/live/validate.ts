/**
 * Server-side checks on action arguments (live mode). The action code itself
 * enforces permissions; this makes sure the inputs have a sane shape and size,
 * and re-validates profile edits with the same rules the forms use.
 */
import {
  academicToForm, athleticToForm, basicToForm, parseAcademic, parseAthletic, parseBasic, parseRecruiting, recruitingToForm,
  type AthleticPatch,
} from "@/lib/validation";
import type { Athlete } from "@/lib/types";

/** Rejects deeply nested, huge or oddly-typed payloads. */
export function saneValue(v: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (v === null || typeof v === "boolean" || typeof v === "number") return typeof v !== "number" || Number.isFinite(v);
  if (typeof v === "string") return v.length <= 20_000;
  if (Array.isArray(v)) return v.length <= 500 && v.every((x) => saneValue(x, depth + 1));
  if (typeof v === "object") {
    const entries = Object.entries(v as Record<string, unknown>);
    return entries.length <= 200 && entries.every(([k, x]) => k.length <= 100 && !k.startsWith("__") && k !== "constructor" && k !== "prototype" && saneValue(x, depth + 1));
  }
  return false;
}

const roundTrip = (section: string, value: unknown): unknown | null => {
  try {
    if (section === "basic") { const r = parseBasic(basicToForm(value as Athlete["basic"])); return r.ok ? r.value : null; }
    if (section === "academic") { const r = parseAcademic(academicToForm(value as Athlete["academic"])); return r.ok ? r.value : null; }
    if (section === "recruiting") { const r = parseRecruiting(recruitingToForm(value as Athlete["recruiting"])); return r.ok ? r.value : null; }
    if (section === "athletic") {
      const p = value as AthleticPatch;
      const m = (n: number | null) => ({ value: n, source: "self_reported" as const });
      const r = parseAthletic(athleticToForm({ ...p, forty: m(p.forty), shuttle: m(p.shuttle), vertical: m(p.vertical), broad: m(p.broad) } as Athlete["athletic"]));
      return r.ok ? r.value : null;
    }
  } catch {
    return null;
  }
  return null;
};

/** Returns cleaned args, or an error message. */
export function checkArgs(name: string, args: unknown[]): { ok: true; args: unknown[] } | { ok: false; error: string } {
  if (!Array.isArray(args) || args.length > 8 || !saneValue(args)) return { ok: false, error: "That request didn't look right." };
  if (name === "saveProfileSection") {
    const input = args[2] as { section?: string; value?: unknown } | undefined;
    if (!input || typeof input !== "object" || !input.section) return { ok: false, error: "Missing profile details." };
    const value = roundTrip(input.section, input.value);
    if (value === null) return { ok: false, error: "Some profile details aren't valid." };
    const next = [...args];
    next[2] = { section: input.section, value };
    return { ok: true, args: next };
  }
  return { ok: true, args };
}
