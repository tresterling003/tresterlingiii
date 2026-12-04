import type { Block, ProgramDefinition, Workout } from "./types";
import { EXERCISE_MAP } from "./exercises";
import type { Profile } from "@/lib/profile";

/**
 * Adapts a program to one person: swaps exercises for injuries and missing equipment,
 * fits the week to their training days and session length, and scales for experience.
 */

// Swaps for each limitation (applied before equipment checks).
const LIMIT_SWAPS: Record<string, Record<string, string>> = {
  wrist: { "handstand-push-up": "db-shoulder-press", dip: "triceps-pushdown", "skull-crusher": "overhead-triceps-extension" },
  shoulder: {
    "bench-press": "db-bench-press", "db-shoulder-press": "landmine-press", "arnold-press": "landmine-press", "db-push-press": "landmine-press",
    "handstand-push-up": "landmine-press", dip: "triceps-pushdown", "db-snatch": "kb-swing", "bar-muscle-up": "lat-pulldown",
    "skull-crusher": "triceps-pushdown", "weighted-pull-up": "lat-pulldown", "db-overhead-lunge": "walking-lunge", skierg: "bike-erg", "wall-ball": "goblet-squat",
  },
  back: {
    deadlift: "hip-thrust", "romanian-deadlift": "leg-curl", "back-squat": "leg-press", "kb-swing": "hip-thrust", "db-snatch": "db-push-press",
    "db-hang-clean": "db-push-press", "sandbag-lunge": "walking-lunge", "hanging-leg-raise": "dead-bug", "toes-to-bar": "dead-bug", "sled-pull": "seated-cable-row",
  },
  knee: {
    "box-jump": "kb-swing", "broad-jump": "kb-swing", "burpee-broad-jump": "burpee", "sprint-40": "bike-erg", "pro-agility": "bike-erg",
    "double-under": "bike-erg", "jump-rope": "bike-erg", "walking-lunge": "reverse-lunge", "leg-extension": "leg-curl", "db-overhead-lunge": "reverse-lunge",
  },
  ankle: { "box-jump": "kb-swing", "broad-jump": "kb-swing", "double-under": "bike-erg", "jump-rope": "bike-erg", "sprint-40": "bike-erg", "pro-agility": "bike-erg" },
  tailbone: { row: "bike-erg", "reformer-short-box": "reformer-chest-expansion", "reformer-rowing": "reformer-chest-expansion" },
  pregnancy: {
    "reformer-hundred": "reformer-chest-expansion", "reformer-teaser": "reformer-mermaid", "reformer-short-box": "reformer-chest-expansion",
    "hanging-leg-raise": "pallof-press", "hanging-knee-raise": "pallof-press", "cable-crunch": "pallof-press", "toes-to-bar": "pallof-press",
    "dead-bug": "pallof-press", "box-jump": "step-up", burpee: "bike-erg", "burpee-broad-jump": "walking-lunge", "sprint-40": "incline-walk",
    "double-under": "bike-erg", "bench-press": "incline-db-press", "db-bench-press": "incline-db-press", "deadlift": "kb-deadlift",
  },
};

// What each exercise needs (any one of the listed items). Unlisted = bodyweight / always available.
export const NEEDS: Record<string, string[]> = {
  "sled-push": ["sled"], "sled-pull": ["sled"], skierg: ["skierg"], row: ["rower"], "bike-erg": ["bike"], "incline-walk": ["treadmill", "gym"],
  "back-squat": ["barbell", "gym"], "safety-bar-squat": ["gym"], "bench-press": ["barbell", "gym"], deadlift: ["barbell", "gym"], "hip-thrust": ["barbell", "gym", "dumbbells"],
  "romanian-deadlift": ["barbell", "dumbbells", "gym"], "ez-curl": ["barbell", "gym"], "skull-crusher": ["barbell", "gym", "dumbbells"], "landmine-press": ["barbell", "gym"],
  "leg-press": ["gym"], "hack-squat": ["gym"], "leg-extension": ["gym"], "leg-curl": ["gym"], "lat-pulldown": ["gym", "cables"], "pec-deck": ["gym"],
  "machine-chest-press": ["gym"], "machine-shoulder-press": ["gym"], "cable-fly": ["gym", "cables"], "face-pull": ["gym", "cables"], "cable-lateral-raise": ["gym", "cables"],
  "triceps-pushdown": ["gym", "cables"], "cable-curl": ["gym", "cables"], "cable-crunch": ["gym", "cables"], "cable-chop": ["gym", "cables"], "seated-cable-row": ["gym", "cables"],
  "db-bench-press": ["dumbbells", "gym"], "incline-db-press": ["dumbbells", "gym"], "db-shoulder-press": ["dumbbells", "gym"], "arnold-press": ["dumbbells", "gym"],
  "lateral-raise": ["dumbbells", "gym"], "rear-delt-fly": ["dumbbells", "gym"], "db-curl": ["dumbbells", "gym"], "incline-db-curl": ["dumbbells", "gym"], "hammer-curl": ["dumbbells", "gym"],
  "preacher-curl": ["dumbbells", "gym"], "overhead-triceps-extension": ["dumbbells", "gym", "cables"], shrug: ["dumbbells", "gym"], "db-row": ["dumbbells", "gym"],
  "chest-supported-row": ["dumbbells", "gym"], "goblet-squat": ["dumbbells", "kettlebells", "gym"], "bulgarian-split-squat": ["dumbbells", "gym", "bench"],
  "db-hang-clean": ["dumbbells", "gym"], "db-snatch": ["dumbbells", "kettlebells", "gym"], "db-thruster": ["dumbbells", "gym"], "db-push-press": ["dumbbells", "gym"],
  "db-overhead-lunge": ["dumbbells", "kettlebells", "gym"], "farmers-carry": ["dumbbells", "kettlebells", "gym"], "suitcase-carry": ["dumbbells", "kettlebells", "gym"],
  "kb-swing": ["kettlebells", "dumbbells", "gym"], "kb-deadlift": ["kettlebells", "dumbbells", "gym"], "wall-ball": ["gym"], "sandbag-lunge": ["gym"],
  "pull-up": ["pullup", "gym"], "weighted-pull-up": ["pullup", "gym"], "chin-up": ["pullup", "gym"], "chest-to-bar": ["pullup", "gym"], "toes-to-bar": ["pullup", "gym"],
  "hanging-leg-raise": ["pullup", "gym"], "hanging-knee-raise": ["pullup", "gym"], "dead-hang": ["pullup", "gym"], "bar-muscle-up": ["pullup", "gym"], "rope-climb": ["gym"],
  dip: ["gym"], "box-jump": ["gym", "bench"], "step-up": ["bench", "gym"], "calf-raise": [], "pallof-press": [],
};
export const FALLBACK: Record<string, string[]> = {
  "sled-push": ["leg-press", "walking-lunge"], "sled-pull": ["seated-cable-row", "db-row", "pull-up"], skierg: ["bike-erg", "row", "burpee"], row: ["bike-erg", "skierg", "burpee"],
  "bike-erg": ["row", "skierg", "jump-rope"], "incline-walk": ["easy-run"], "back-squat": ["goblet-squat", "bulgarian-split-squat", "walking-lunge"],
  "safety-bar-squat": ["back-squat", "goblet-squat"], "bench-press": ["db-bench-press", "push-up"], deadlift: ["romanian-deadlift", "kb-deadlift", "hip-thrust"],
  "hip-thrust": ["romanian-deadlift", "walking-lunge"], "romanian-deadlift": ["kb-deadlift", "walking-lunge"], "ez-curl": ["db-curl", "chin-up"],
  "skull-crusher": ["overhead-triceps-extension", "push-up"], "landmine-press": ["db-shoulder-press", "push-up"], "leg-press": ["goblet-squat", "bulgarian-split-squat", "walking-lunge"],
  "hack-squat": ["goblet-squat", "bulgarian-split-squat", "walking-lunge"], "leg-extension": ["goblet-squat", "walking-lunge"], "leg-curl": ["romanian-deadlift", "kb-deadlift", "walking-lunge"],
  "lat-pulldown": ["pull-up", "db-row", "push-up"], "pec-deck": ["db-bench-press", "push-up"], "machine-chest-press": ["db-bench-press", "push-up"],
  "machine-shoulder-press": ["db-shoulder-press", "push-up"], "cable-fly": ["db-bench-press", "push-up"], "face-pull": ["rear-delt-fly", "push-up"],
  "cable-lateral-raise": ["lateral-raise"], "triceps-pushdown": ["overhead-triceps-extension", "push-up"], "cable-curl": ["db-curl", "chin-up"], "cable-crunch": ["dead-bug"],
  "cable-chop": ["pallof-press"], "seated-cable-row": ["db-row", "pull-up"], "db-bench-press": ["push-up"], "incline-db-press": ["push-up"], "db-shoulder-press": ["push-up"],
  "arnold-press": ["db-shoulder-press", "push-up"], "lateral-raise": ["push-up"], "rear-delt-fly": ["push-up"], "db-curl": ["chin-up"], "incline-db-curl": ["db-curl", "chin-up"],
  "hammer-curl": ["db-curl", "chin-up"], "preacher-curl": ["db-curl", "chin-up"], "overhead-triceps-extension": ["push-up"], shrug: ["farmers-carry", "dead-bug"],
  "db-row": ["pull-up", "push-up"], "chest-supported-row": ["db-row", "pull-up"], "goblet-squat": ["walking-lunge"], "bulgarian-split-squat": ["walking-lunge"],
  "db-hang-clean": ["kb-swing", "broad-jump"], "db-snatch": ["kb-swing", "broad-jump"], "db-thruster": ["burpee"], "db-push-press": ["push-up"],
  "db-overhead-lunge": ["walking-lunge"], "farmers-carry": ["dead-bug"], "suitcase-carry": ["side-plank"], "kb-swing": ["broad-jump"], "kb-deadlift": ["walking-lunge"],
  "wall-ball": ["goblet-squat", "burpee"], "sandbag-lunge": ["walking-lunge"], "pull-up": ["db-row", "push-up"], "weighted-pull-up": ["pull-up", "lat-pulldown", "db-row"],
  "chin-up": ["pull-up", "db-row"], "chest-to-bar": ["pull-up", "db-row"], "toes-to-bar": ["hanging-knee-raise", "dead-bug"], "hanging-leg-raise": ["hanging-knee-raise", "dead-bug"],
  "hanging-knee-raise": ["dead-bug"], "dead-hang": ["farmers-carry", "plank"], "bar-muscle-up": ["pull-up", "push-up"], "rope-climb": ["pull-up", "db-row"],
  dip: ["triceps-pushdown", "push-up"], "box-jump": ["broad-jump"], "step-up": ["walking-lunge"],
};
// Easier swaps for people new to training.
const BEGINNER: Record<string, string> = {
  "hanging-leg-raise": "hanging-knee-raise", "toes-to-bar": "hanging-knee-raise", "bar-muscle-up": "pull-up", "rope-climb": "pull-up",
  "handstand-push-up": "db-shoulder-press", "weighted-pull-up": "lat-pulldown", "chest-to-bar": "pull-up", "reformer-teaser": "reformer-hundred",
  "double-under": "jump-rope",
};

function available(id: string, eq: Set<string>) {
  const need = NEEDS[id];
  if (!need || need.length === 0) return true;
  if (id.startsWith("reformer-")) return eq.has("reformer");
  return need.some((n) => eq.has(n));
}

export function resolveExercise(id: string, p: Profile): string {
  const eq = new Set(p.equipment);
  if (eq.has("gym")) ["barbell", "dumbbells", "kettlebells", "pullup", "bench", "cables", "treadmill"].forEach((x) => eq.add(x));
  let cur = id;
  for (const l of p.limits) if (LIMIT_SWAPS[l]?.[cur]) cur = LIMIT_SWAPS[l][cur];
  if (p.experience === "new" && BEGINNER[cur]) cur = BEGINNER[cur];
  const seen = new Set<string>();
  while (!available(cur, eq) && !seen.has(cur)) {
    seen.add(cur);
    const next = (FALLBACK[cur] ?? []).find((x) => !seen.has(x) && available(x, eq)) ?? (FALLBACK[cur] ?? [])[0];
    if (!next) break;
    cur = next;
  }
  // Re-apply limitation swaps if the fallback landed on something to avoid.
  for (const l of p.limits) if (LIMIT_SWAPS[l]?.[cur] && available(LIMIT_SWAPS[l][cur], eq)) cur = LIMIT_SWAPS[l][cur];
  return EXERCISE_MAP.has(cur) ? cur : id;
}

function blockMinutes(b: Block) {
  const work = b.durationS ? b.durationS : b.distanceM ? Math.max(60, b.distanceM * 0.25) : 40;
  return (b.sets * (work + (b.restS ?? 60))) / 60;
}

const TYPE_RANK: Record<Workout["type"], number> = { race: 0, test: 1, arena: 2, strength: 3, run: 4, engine: 5, sport: 7, recovery: 8 };

export function personalize(def: ProgramDefinition, p: Profile, name: string): ProgramDefinition {
  const out: ProgramDefinition = JSON.parse(JSON.stringify(def));
  const swapped = new Set<string>();
  for (const week of out.weeks) {
    for (const w of week.workouts) {
      // 1. exercises
      for (const b of w.blocks) {
        const to = resolveExercise(b.exerciseId, p);
        if (to !== b.exerciseId) {
          const from = EXERCISE_MAP.get(b.exerciseId);
          const toEx = EXERCISE_MAP.get(to)!;
          swapped.add(`${from?.name ?? b.exerciseId} → ${toEx.name}`);
          if (b.load?.type === "pct") b.load = { type: "progress" };
          if (b.load?.type === "fixed" && toEx.tracking !== "distance_time" && toEx.category !== "station") b.load = { type: "progress" };
          if (toEx.tracking === "reps" && (b.load?.type === "progress" || b.load?.type === "fixed")) b.load = { type: "bodyweight" };
          if (from?.tracking === "distance_time" && toEx.tracking !== "distance_time" && toEx.tracking !== "duration") {
            delete b.distanceM;
            if (!b.reps) b.reps = 12;
          }
          if (toEx.tracking === "duration" && !b.durationS) b.durationS = 300;
          b.exerciseId = to;
        }
        // 2. experience
        if (p.experience === "new" && b.load?.type === "pct") { b.load.pct = Math.max(0.5, b.load.pct - 0.05); b.sets = Math.max(2, b.sets - 1); }
      }
      // 3. session length (never trims tests or races, never the first two blocks)
      if (!["race", "test"].includes(w.type)) {
        const budget = p.sessionMin - 8;
        let est = w.blocks.reduce((a, b) => a + blockMinutes(b), 0);
        while (est > budget + 5 && w.blocks.length > 2) {
          const removed = w.blocks.pop()!;
          // keep supersets intact: drop its partners too
          if (removed.group) w.blocks = w.blocks.filter((b) => b.group !== removed.group);
          est = w.blocks.reduce((a, b) => a + blockMinutes(b), 0);
        }
        w.durationMin = Math.min(w.durationMin, Math.max(20, Math.round(est + 8)));
      }
    }
    // 4. days per week: the least important sessions become optional
    const required = week.workouts.filter((w) => !w.optional).sort((a, b) => TYPE_RANK[a.type] - TYPE_RANK[b.type] || a.day - b.day);
    if (week.type !== "race") required.slice(p.daysPerWeek).forEach((w) => { w.optional = true; w.notes = [...(w.notes ?? []), "Optional for you: do it if you have a spare day this week."]; });
  }
  const extras: string[] = [];
  if (swapped.size) extras.push(`Swapped for ${name}: ${[...swapped].slice(0, 6).join("; ")}${swapped.size > 6 ? "…" : ""}.`);
  if (p.limits.includes("pregnancy")) extras.push("Pregnant or postpartum: get your doctor's OK and stop anything that doesn't feel right.");
  out.description = `${out.description} Built for ${name}: ${p.daysPerWeek} days a week, ${p.sessionMin}-minute sessions. ${extras.join(" ")}`.trim();
  return out;
}
