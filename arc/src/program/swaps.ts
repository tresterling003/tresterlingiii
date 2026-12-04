import type { Block, Exercise, Load, ProgramDefinition, Tracking } from "./types";
import { EXERCISE_MAP } from "./exercises";
import { FALLBACK, NEEDS } from "./personalize";

/**
 * Replacing an exercise across a whole program (for example "I don't have a SkiErg").
 * The program itself is never rewritten: swaps live in the person's settings and are applied when it's loaded,
 * so undoing one brings the original back exactly.
 */

const FAMILY: Tracking[][] = [["distance_time", "duration"], ["weight_reps", "reps"]];
export function compatible(a: Tracking, b: Tracking) {
  return a === b || FAMILY.some((f) => f.includes(a) && f.includes(b));
}

const SPLIT_TESTS = new Set(["skierg", "row"]);
const NEVER = new Set(["race-hyrox", "emom", "metcon-for-time", "metcon-amrap", "mile-time-trial", "5k-time-trial", "strides"]);

export type Candidate = { id: string; name: string; best: boolean };

const TIMED: Tracking[] = ["distance_time", "duration"];
const RUN_SUBS = new Set(["run-interval", "easy-run"]);

/** Whether `to` can stand in for `from`: same kind of logging, or a curated swap from a timed effort to reps. */
function fits(from: Exercise, to: Exercise, curated: boolean) {
  if (compatible(from.tracking, to.tracking)) return true;
  return curated && TIMED.includes(from.tracking) && (to.tracking === "reps" || to.tracking === "weight_reps");
}

/** Replacements for an exercise: its listed alternatives and equipment fallbacks first, then others of the same kind. */
export function candidatesFor(id: string, exMap: Map<string, Exercise> = EXERCISE_MAP, limit = 8): Candidate[] {
  const from = exMap.get(id);
  if (!from) return [];
  const gear = (NEEDS[id] ?? []).filter((g) => g !== "gym");
  const needsSameGear = (cid: string) => gear.length > 0 && (NEEDS[cid] ?? []).some((g) => gear.includes(g));
  const best = [...from.alternatives, ...(FALLBACK[id] ?? [])];
  const sameKind = [...exMap.values()]
    .filter((e) => (e.category === from.category && (from.category !== "upper" && from.category !== "lower" ? true : e.muscles.some((m) => from.muscles.slice(0, 2).includes(m)))) || (from.category === "engine" && RUN_SUBS.has(e.id)))
    .map((e) => e.id);
  const out: Candidate[] = [];
  for (const cid of [...best, ...sameKind]) {
    const e = exMap.get(cid);
    if (!e || cid === id || NEVER.has(cid) || out.some((c) => c.id === cid) || needsSameGear(cid)) continue;
    if (!fits(from, e, best.includes(cid))) continue;
    if (from.id.startsWith("reformer-") !== cid.startsWith("reformer-")) continue;
    out.push({ id: cid, name: e.name, best: best.includes(cid) });
    if (out.length >= limit) break;
  }
  return out;
}

function convertLoad(load: Load | undefined, from: string, to: string): Load | undefined {
  if (!load) return load;
  if (load.type === "pct" && load.lift === from) return { type: "rpe", rpe: load.pct >= 0.85 ? 8.5 : load.pct >= 0.75 ? 8 : 7 };
  if (load.type === "split" && load.basis === from) {
    return SPLIT_TESTS.has(to) ? { ...load, basis: to } : { type: "zone", zone: load.offsetS <= 3 ? 4 : 3 };
  }
  return load;
}

/** The block with its exercise replaced: distances become times when the new exercise is timed, loads tied to the old one become effort targets. */
export function swapBlock(b: Block, to: string, exMap: Map<string, Exercise> = EXERCISE_MAP): Block {
  const from = exMap.get(b.exerciseId);
  const next = exMap.get(to);
  if (!from || !next || b.exerciseId === to) return b;
  const out: Block = { ...b, exerciseId: to, swappedFrom: b.swappedFrom ?? b.exerciseId, load: convertLoad(b.load, b.exerciseId, to) };
  const secPerM = from.category === "run" ? 0.33 : from.category === "station" ? 0.6 : 0.25;
  const effortS = b.durationS ?? (b.distanceM ? b.distanceM * secPerM : 0);
  const was = b.distanceM ? `${b.distanceM >= 1000 ? b.distanceM / 1000 + " km" : b.distanceM + " m"} ${from.name}` : from.name;
  if (next.tracking === "duration" && b.distanceM && !b.durationS) {
    out.durationS = Math.max(60, Math.round(effortS / 30) * 30);
    delete out.distanceM;
    out.note = `Stands in for ${was}.` + (b.note ? " " + b.note : "");
  }
  if (TIMED.includes(from.tracking) && (next.tracking === "reps" || next.tracking === "weight_reps")) {
    // A timed effort becomes reps: about 4 s a rep for bodyweight moves, a hard set of 10-12 for loaded ones.
    out.reps = next.tracking === "reps" ? Math.min(60, Math.max(8, Math.round(effortS / 4 / 2) * 2)) : "10-12";
    delete out.distanceM;
    delete out.durationS;
    out.load = next.tracking === "reps" ? { type: "bodyweight" } : { type: "rpe", rpe: 8 };
    const loadNote = b.load && "note" in b.load && b.load.note ? " " + b.load.note : "";
    out.note = `Stands in for ${was}. Move with the same intent.` + loadNote + (b.note ? " " + b.note : "");
  }
  if (next.tracking === "reps" && out.load && (out.load.type === "progress" || out.load.type === "fixed" || out.load.type === "pct")) out.load = { type: "bodyweight" };
  return out;
}

export function applySwaps(def: ProgramDefinition, swaps: Record<string, string>, exMap: Map<string, Exercise> = EXERCISE_MAP): ProgramDefinition {
  const keys = Object.keys(swaps).filter((k) => exMap.has(swaps[k]));
  if (!keys.length) return def;
  return {
    ...def,
    weeks: def.weeks.map((w) => ({
      ...w,
      workouts: w.workouts.map((wo) => {
        if (!wo.blocks.some((b) => keys.includes(b.exerciseId))) return wo;
        return { ...wo, blocks: wo.blocks.map((b) => (keys.includes(b.exerciseId) ? swapBlock(b, swaps[b.exerciseId], exMap) : b)) };
      }),
    })),
  };
}

export type SwapTarget = { id: string; name: string; uses: number; gear: string[]; candidates: Candidate[]; current: string | null };

/** Every exercise in the program (as planned), how often it appears, what it needs and what it could become. */
export function swapTargets(def: ProgramDefinition, swaps: Record<string, string>, exMap: Map<string, Exercise> = EXERCISE_MAP): SwapTarget[] {
  const uses = new Map<string, number>();
  for (const w of def.weeks) for (const wo of w.workouts) {
    const seen = new Set(wo.blocks.map((b) => b.swappedFrom ?? b.exerciseId));
    for (const id of seen) uses.set(id, (uses.get(id) ?? 0) + 1);
  }
  return [...uses.entries()]
    .filter(([id]) => exMap.has(id) && !NEVER.has(id))
    .map(([id, n]) => ({
      id, name: exMap.get(id)!.name, uses: n, gear: (NEEDS[id] ?? []).filter((g) => g !== "gym"),
      candidates: candidatesFor(id, exMap), current: swaps[id] ?? null,
    }))
    .filter((t) => t.candidates.length)
    .sort((a, b) => b.uses - a.uses);
}
