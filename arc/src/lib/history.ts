import "server-only";
import { db } from "./db";
import type { Settings } from "./settings";
import type { Block } from "@/program/types";
import { EXERCISE_MAP } from "@/program/exercises";

export type SetRow = {
  exercise_id: string;
  weight_lb: number | null;
  reps: number | null;
  time_s: number | null;
  distance_m: number | null;
  rpe: number | null;
  log_id: string;
  set_index: number;
  block_id: string;
  created_at: string;
  is_pr: boolean;
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Estimated 1RM (Epley), counting reps in reserve when an RPE was logged. */
export function e1rm(weight: number, reps: number, rpe?: number | null): number {
  const rir = rpe ? Math.max(0, 10 - rpe) : 0;
  const r = Math.min(15, reps + rir);
  return r <= 1 ? weight : weight * (1 + r / 30);
}

export const round5 = (x: number) => Math.round(x / 5) * 5;

export function fmtTime(s: number | null | undefined): string {
  if (s === null || s === undefined || !isFinite(s)) return "–";
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

/** Everything needed to prescribe a workout: recent sets for its exercises + benchmarks. */
export type History = {
  sets: SetRow[]; // newest first
  e1rm: Record<string, number | null>;
  mileS: number | null;
  mileIsEstimate: boolean;
  split: Record<string, number | null>; // /500m from latest 1 km test
  maxReps: Record<string, number | null>;
};

export async function loadHistory(userId: string, settings: Settings): Promise<History> {
  const rows = await db.query<SetRow>(
    `select s.exercise_id, s.weight_lb, s.reps, s.time_s, s.distance_m, s.rpe, s.log_id, s.set_index, s.block_id, s.created_at::text, s.is_pr
       from set_logs s join workout_logs l on l.id = s.log_id
      where s.user_id = $1 and l.status in ('completed', 'in_progress')
      order by s.created_at desc limit 4000`,
    [userId],
  );
  const sets = rows.map((r) => ({ ...r, weight_lb: num(r.weight_lb), reps: num(r.reps), time_s: num(r.time_s), distance_m: num(r.distance_m), rpe: num(r.rpe) }));

  const est: Record<string, number | null> = {};
  const recentCutoff = Date.now() - 120 * 86400000;
  for (const s of sets) {
    if (s.weight_lb && s.reps && s.weight_lb > 0) {
      const v = e1rm(s.weight_lb, s.reps, s.rpe);
      const recent = Date.parse(s.created_at) > recentCutoff;
      if (recent && (!est[s.exercise_id] || v > (est[s.exercise_id] as number))) est[s.exercise_id] = v;
    }
  }
  for (const lift of ["bench-press", "back-squat", "deadlift"] as const) {
    if (!est[lift]) est[lift] = settings.estimates[lift] ?? null;
  }

  const mile = sets.find((s) => s.exercise_id === "mile-time-trial" && s.time_s);
  const split: Record<string, number | null> = {};
  for (const ex of ["skierg", "row"]) {
    const t = sets.find((s) => s.exercise_id === ex && s.distance_m && Math.abs(s.distance_m - 1000) < 1 && s.time_s);
    split[ex] = t?.time_s ? t.time_s / 2 : null;
  }
  const maxReps: Record<string, number | null> = {};
  for (const s of sets) {
    if (s.reps && !s.weight_lb && Date.parse(s.created_at) > recentCutoff) {
      maxReps[s.exercise_id] = Math.max(maxReps[s.exercise_id] ?? 0, s.reps);
    }
  }
  if (!maxReps["pull-up"]) maxReps["pull-up"] = settings.estimates.pullupMax ?? null;

  return {
    sets,
    e1rm: est,
    mileS: mile?.time_s ?? settings.estimates.mileS ?? null,
    mileIsEstimate: !mile,
    split,
    maxReps,
  };
}

/** Sets from the most recent completed session that included this exercise. */
export function lastSession(h: History, exerciseId: string, excludeLogId?: string): SetRow[] {
  const first = h.sets.find((s) => s.exercise_id === exerciseId && s.log_id !== excludeLogId);
  if (!first) return [];
  return h.sets.filter((s) => s.log_id === first.log_id && s.exercise_id === exerciseId).sort((a, b) => a.set_index - b.set_index);
}

function topOfRange(reps: Block["reps"]): number | null {
  if (typeof reps === "number") return reps;
  if (typeof reps === "string") {
    const m = /(\d+)\s*-\s*(\d+)/.exec(reps);
    if (m) return Number(m[2]);
    const n = parseInt(reps, 10);
    return isFinite(n) ? n : null;
  }
  return null;
}

export type Prescription = {
  weightLb: number | null; // recommended load (null = bodyweight/none)
  reps: number | null; // target reps (numeric) for prefill
  repsLabel: string; // "8", "8-10", "max", "10/leg"
  target: string; // headline target, e.g. "225 lb", "8:45 /mi", "2:05 /500m"
  detail: string | null; // explanation
  last: string | null; // previous performance
  timeTargetS: number | null; // for distance_time: target time for the distance
};

export function fmtSet(s: SetRow, tracking: string): string {
  if (tracking === "weight_reps") return `${s.weight_lb ?? 0}×${s.reps ?? 0}`;
  if (tracking === "reps") return `${s.reps ?? 0}${s.weight_lb ? ` @${s.weight_lb}` : ""}`;
  if (tracking === "time") return fmtTime(s.time_s);
  if (tracking === "distance_time") return s.time_s ? fmtTime(s.time_s) : s.distance_m ? `${s.distance_m} m` : "done";
  if (tracking === "duration") return `${s.time_s ? Math.round(s.time_s / 60) + " min" : ""}${s.distance_m ? ` · ${(s.distance_m / 1609).toFixed(2)} mi` : ""}` || "done";
  return "done";
}

export function prescribe(block: Block, h: History, excludeLogId?: string): Prescription {
  const ex = EXERCISE_MAP.get(block.exerciseId);
  const tracking = ex?.tracking ?? "weight_reps";
  const last = lastSession(h, block.exerciseId, excludeLogId);
  const lastStr = last.length ? last.map((s) => fmtSet(s, tracking)).join(", ") : null;
  let repsLabel = block.reps === undefined ? "" : String(block.reps);
  let reps: number | null = typeof block.reps === "number" ? block.reps : topOfRange(block.reps);
  if (typeof block.reps === "string" && /-/.test(block.reps)) {
    const lo = parseInt(block.reps, 10);
    reps = isFinite(lo) ? lo : reps;
  }
  if (block.repsPctOfMax) {
    const max = h.maxReps[block.repsPctOfMax.exerciseId];
    const r = max ? Math.max(3, Math.round(max * block.repsPctOfMax.pct)) : 6;
    reps = r;
    repsLabel = String(r);
  }
  if (block.reps === "max" || block.reps === "AMRAP") reps = null;

  const out: Prescription = { weightLb: null, reps, repsLabel, target: "", detail: null, last: lastStr, timeTargetS: null };
  const load = block.load;
  const dist = block.distanceM;

  switch (load?.type) {
    case "pct": {
      const base = h.e1rm[load.lift];
      if (base) {
        out.weightLb = round5(base * load.pct);
        out.target = `${out.weightLb} lb`;
        out.detail = `${Math.round(load.pct * 100)}% of your estimated max (${Math.round(base)} lb)`;
      } else {
        out.target = "RPE 7";
        out.detail = "No max on file yet: pick a weight with about 3 reps left. Your logged sets will set the number.";
      }
      break;
    }
    case "progress": {
      const top = topOfRange(block.reps);
      const weighted = last.filter((s) => s.weight_lb);
      if (weighted.length) {
        const w = Math.max(...weighted.map((s) => s.weight_lb as number));
        const hitTop = top !== null && weighted.every((s) => (s.reps ?? 0) >= top);
        const lower = ex?.category === "lower" || ex?.category === "station";
        out.weightLb = hitTop ? w + (lower ? 10 : 5) : w;
        out.target = `${out.weightLb} lb`;
        out.detail = hitTop ? `You hit the top of the range last time: +${lower ? 10 : 5} lb.` : "Same weight. Add reps until every set hits the top of the range.";
      } else {
        out.target = load.startHint ?? "Find it";
        out.detail = "First time: pick a weight you could lift for 2 more reps. The app will progress it from here.";
      }
      break;
    }
    case "fixed":
      out.weightLb = load.lb;
      out.target = `${load.lb} lb`;
      out.detail = load.note ?? null;
      break;
    case "bodyweight":
      out.target = "Bodyweight";
      break;
    case "rpe": {
      const base = h.e1rm[block.exerciseId];
      // Starting suggestion for a top set: ~80% of the estimated max at RPE 8, ~75% at RPE 7.
      if (base && typeof block.reps === "number") out.weightLb = round5(base * (load.rpe >= 8 ? 0.8 : 0.75) * (block.reps <= 3 ? 1.06 : 1));
      out.target = `RPE ${load.rpe}`;
      out.detail = load.note ?? `Work up to a set with ${10 - load.rpe} rep${10 - load.rpe === 1 ? "" : "s"} left.`;
      break;
    }
    case "pace": {
      if (h.mileS) {
        const perMile = h.mileS * load.factor;
        out.target = `${fmtTime(perMile)} /mi`;
        const perKm = perMile / 1.609;
        out.detail = `${fmtTime(perKm)} /km${load.note ? " · " + load.note : ""}${h.mileIsEstimate ? " · from your estimated mile until you test it" : ""}`;
        if (dist) out.timeTargetS = Math.round((perMile / 1609.34) * dist);
      } else {
        out.target = load.note ?? "By effort";
      }
      break;
    }
    case "split": {
      const s = h.split[load.basis];
      if (s) {
        const target = s + load.offsetS;
        out.target = `${fmtTime(target)} /500m`;
        out.detail = `Your 1 km test average ${load.offsetS ? `+ ${load.offsetS} s` : ""}`.trim();
        if (dist) out.timeTargetS = Math.round((target / 500) * dist);
      } else {
        out.target = "RPE 8";
        out.detail = "Set by effort until your first 1 km test is logged.";
      }
      break;
    }
    case "zone":
      out.target = `Zone ${load.zone}`;
      out.detail = load.note ?? null;
      break;
    default:
      out.target = dist ? `${dist >= 1000 ? dist / 1000 + " km" : dist + " m"}` : block.durationS ? `${Math.round(block.durationS / 60)} min` : "";
  }
  return out;
}
