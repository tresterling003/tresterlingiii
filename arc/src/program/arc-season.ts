import type { Block, Load, Phase, ProgramDefinition, Week, WeekType, Workout } from "./types";

/**
 * ARC Season 2026–27: the athlete's personal program, generated from the roadmap in
 * fitness-coach/program/roadmap.md. Week 1 starts Monday Nov 30, 2026.
 *
 * Weights are prescribed as % of estimated 1RM (from logged test sets) or by double
 * progression from the last session, and run/erg paces come from the latest time trials,
 * so the plan adapts automatically as results are logged.
 */

export const SEASON_START = "2026-11-30";
export const RACE_DATE = "2027-09-11";

// ---------------------------------------------------------------- helpers

const pct = (lift: string, p: number): Load => ({ type: "pct", lift, pct: p });
const prog = (startHint?: string): Load => ({ type: "progress", startHint });
const rpe = (r: number, note?: string): Load => ({ type: "rpe", rpe: r, note });
const pace = (factor: number, note?: string): Load => ({ type: "pace", basis: "mile", factor, note });
const split = (basis: string, offsetS: number): Load => ({ type: "split", basis, offsetS });
const BW: Load = { type: "bodyweight" };
const fixed = (lb: number, note?: string): Load => ({ type: "fixed", lb, note });

/** Scales sets down on deload weeks (about -40%, never below 1). */
const dl = (sets: number, type: WeekType) => (type === "deload" || type === "taper" ? Math.max(1, Math.round(sets * 0.6)) : sets);

function b(id: string, exerciseId: string, sets: number, reps: Block["reps"], load: Load | undefined, restS: number, extra: Partial<Block> = {}): Block {
  return { id, exerciseId, label: id.toUpperCase(), sets, reps, load, restS, ...extra };
}

// Pace factors (applied to the latest mile time trial, per mile).
const EASY_NOTE = "Conversational. Full sentences. Slow down or walk if you can't talk.";
const F_TEMPO = 1.12;
const F_RACE = 1.14; // goal 1 km race pace under fatigue
const F_VO2 = 1.05;
const F_800 = 1.08;

// Warm-ups / cooldowns
const W_UPPER = ["3 min easy bike, row or jump rope", "Band pull-aparts 2 × 15", "Push-ups 1 × 10, slow", "Scap pull-ups 1 × 8", "Wrist circles 30 s, check the right wrist", "2 ramp-up sets of the first lift"];
const W_LOWER = ["3 min easy bike", "Bodyweight squats 1 × 10, 2 s pause at the bottom", "Glute bridges 1 × 12", "World's greatest stretch 3 per side", "Walking lunges 1 × 6 per leg", "2–3 ramp-up sets of the first lift"];
const W_RUN = ["5 min brisk walk", "Leg swings 10 each way per leg", "Ankle bounces 20", "Easy jog 3 min"];
const W_QUALITY = ["5 min easy jog", "Drills 20 m each: high knees, butt kicks, A-skips, carioca", "3 × 60 m strides, walk back"];
const W_ENGINE = ["4 min easy row or ski", "3 × 10 s hard pulls with 30 s easy", "Set the damper: SkiErg 5–6, rower 4–6 (keep it the same every time)"];
const W_ARENA = ["5 min easy jog or bike", "Drills 20 m each: high knees, butt kicks, carioca", "Leg swings + World's greatest stretch", "2 × 60 m strides", "1 easy pass of each station you'll use"];

const C_UPPER = ["2 min easy walk", "Doorway chest stretch 30 s per side", "Lat stretch 30 s per side"];
const C_LOWER = ["2 min easy bike", "Couch stretch 45 s per side", "Band hamstring stretch 30 s per side"];
const C_RUN = ["5 min walk", "Calf stretch 30 s per side", "Quad stretch 30 s per side", "Half-kneeling hip flexor stretch 30 s per side"];
const C_ARENA = ["5 min walk", "Calf, quad, hip flexor and hamstring stretches, 30 s each side", "Log how each station felt"];

const PROG_STRENGTH = "Main lifts follow the % shown (from your estimated max). Accessories: double progression — when every set hits the top of the rep range at the target effort, add 5 lb (upper) or 10 lb (lower) next time.";
const PROG_RUN = "Running time rises about 10% a week at most and drops on deload weeks. Pace is set by effort, not ego.";

// ---------------------------------------------------------------- phases

const PHASES: Phase[] = [
  { key: "prologue", name: "Prologue", subtitle: "The Assessment", weeks: [1, 1], goal: "Test everything. Set real starting numbers.", color: "#9A9AA2" },
  { key: "origin", name: "Origin Arc", subtitle: "Rebuild", weeks: [2, 9], goal: "Consistency, tissue tolerance, aerobic base, rebuild muscle. Fat loss starts.", color: "#3AA0FF" },
  { key: "training", name: "Training Arc", subtitle: "Build", weeks: [10, 17], goal: "Arms, shoulders, chest and back. More running. Weekly station skill work.", color: "#35D07F" },
  { key: "power", name: "Power Arc", subtitle: "Strength + Threshold", weeks: [18, 24], goal: "Heavier strength, faster running, first half-race simulation.", color: "#FFB020" },
  { key: "summer", name: "Summer Arc", subtitle: "HYROX Build", weeks: [25, 32], goal: "Biggest block of the year. Compromised running and full simulations.", color: "#FF5A1F" },
  { key: "final", name: "Final Arc", subtitle: "Race Prep", weeks: [33, 41], goal: "Race-specific sharpening around football. Taper. Race.", color: "#D4FF3A" },
  { key: "epilogue", name: "Epilogue", subtitle: "Recover", weeks: [42, 43], goal: "Recover, review, choose the next arc.", color: "#9A9AA2" },
];

function phaseOf(n: number) {
  return PHASES.find((p) => n >= p.weeks[0] && n <= p.weeks[1])!;
}

// ---------------------------------------------------------------- shared workout builders

function basketball(n: number): Workout {
  return {
    key: `w${pad(n)}d6`, day: 6, title: "Basketball", type: "sport", optional: true,
    objective: "Play. It counts as conditioning.", durationMin: 60, location: "Court",
    warmup: ["5 min easy movement", "Ankle and hip circles", "A few easy layups before going hard"],
    blocks: [b("a", "basketball", 1, undefined, undefined, 0, { durationS: 3600, note: "Log the time you played." })],
    cooldown: ["Walk it off 3 min", "Calf and hip stretches"],
  };
}

function easyRun(n: number, day: number, minutes: number, title = "Easy Run", runWalk?: string, strides = 0): Workout {
  const blocks: Block[] = [
    b("a", runWalk ? "run-walk" : "easy-run", 1, undefined, { type: "zone", zone: 2, note: EASY_NOTE }, 0, { durationS: minutes * 60, note: runWalk }),
  ];
  if (strides) blocks.push(b("b", "strides", strides, "20 s", undefined, 60, { note: "Build to ~90%, relaxed. Walk back." }));
  return {
    key: `w${pad(n)}d${day}`, day, title, type: "run",
    objective: "Build the aerobic base: heart, lungs, and running-specific durability.",
    durationMin: minutes + 12, location: "Track, treadmill or neighborhood",
    warmup: W_RUN, blocks, cooldown: C_RUN,
    notes: ["Partner-run eligible: run it with your wife if the pace stays conversational.", "Start an Outdoor/Indoor Run on your Apple Watch."],
    progression: PROG_RUN,
  };
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

// ---------------------------------------------------------------- Prologue (week 1)

function prologue(): Week {
  const n = 1;
  return {
    n, phase: "prologue", type: "test", focus: "Find your real starting numbers. Strength tests stop at RPE 8.",
    workouts: [
      {
        key: "w01d0", day: 0, title: "Upper Benchmark", type: "test",
        objective: "Find working weights for bench and rows; test pull-up and push-up capacity.",
        durationMin: 50, location: "School weight room",
        warmup: ["Morning: weight, waist at the belly button, progress photos, resting HR (Progress → Log)", ...W_UPPER],
        blocks: [
          b("a", "bench-press", 1, 5, rpe(8, "Ramp: bar×10, 135×8, 185×5, 205×3, 225×2, then a set of 5 with 2 reps left (expect ~225–245)."), 180),
          b("b", "pull-up", 1, "max", BW, 180, { note: "Strict, dead hang to chin over bar. This max sets your pull-up sets." }),
          b("c", "push-up", 1, "max", BW, 120, { note: "Chest to a fist-height target, full lockout." }),
          b("d", "db-row", 3, 10, rpe(8, "Go up each set. Finish set 3 with 2 reps left. That's your working weight."), 75, { perSide: true }),
          b("e", "pallof-press", 2, 10, prog("Light-moderate"), 45, { perSide: true, note: "2 s hold each rep" }),
        ],
        cooldown: C_UPPER,
        progression: "Bench: estimated max = weight × (1 + (reps + RIR) ÷ 30). Origin Arc starts at ~65% for sets of 8. Pull-up sets start at 50% of today's max.",
      },
      { ...easyRun(n, 1, 20, "Aerobic Check"), objective: "Find your easy pace and heart rate. Walk whenever you need to.", notes: ["Record average HR and how it felt.", "Game day: lunch is ideal, or run it with your wife tonight."] },
      {
        key: "w01d2", day: 2, title: "Lower Benchmark", type: "test",
        objective: "Find working weights for squat and deadlift; check how lunges feel.",
        durationMin: 55, location: "School weight room", warmup: W_LOWER,
        blocks: [
          b("a", "back-squat", 1, 5, rpe(8, "Ramp: bar×10, 135×8, 185×5, 225×3, 275×2, 315×1, then a set of 5 with 2 left (expect ~315–335; less if 315 moved slow)."), 210),
          b("b", "deadlift", 1, 5, rpe(7, "Ramp by 50 lb from 135. Stop at a set of 5 with 3 reps left."), 180),
          b("c", "walking-lunge", 2, "10/leg", prog("Bodyweight or 25–35 lb DBs"), 90, { note: "Notice whether one leg is weaker." }),
          b("d", "dead-bug", 2, 8, BW, 45, { perSide: true }),
        ],
        cooldown: C_LOWER,
        progression: "Squat and deadlift working weights for the Origin Arc start at ~62–65% of today's estimated max.",
      },
      {
        key: "w01d3", day: 3, title: "Engine Benchmark", type: "test",
        objective: "Baseline 1,000 m on the SkiErg and rower. These set every interval split this season.",
        durationMin: 45, location: "School (SkiErg, rower)", warmup: W_ENGINE,
        blocks: [
          b("a", "skierg", 1, undefined, undefined, 600, { distanceM: 1000, note: "Controlled first 250, hold, empty the tank in the last 250. Then 10 min easy." }),
          b("b", "row", 1, undefined, undefined, 0, { distanceM: 1000, note: "Row 200 m easy first. If the seat irritates the tailbone area, swap to the bike (2 km)." }),
          b("c", "plank", 2, undefined, BW, 30, { durationS: 40 }),
        ],
        cooldown: ["3 min easy walk", "Child's pose 30 s", "Thoracic rotations 5 per side"],
        progression: "Ski and row interval splits = these averages + an offset.",
      },
      {
        key: "w01d5", day: 5, title: "Arena Check", type: "test",
        objective: "Your real mile time, and a first feel for every HYROX station at race weight (RPE 7, not all-out).",
        durationMin: 60, location: "School (track + sled + stations)", warmup: W_ARENA,
        blocks: [
          b("a", "mile-time-trial", 1, undefined, undefined, 480, { distanceM: 1609, note: "First lap ~2:05 (no faster than 2:00). Hold. Lap 4: go. Then 8 min walk." }),
          b("b", "sled-push", 1, undefined, fixed(335, "Race weight incl. sled if possible. Note the actual load."), 90, { distanceM: 25 }),
          b("c", "sled-pull", 1, undefined, fixed(227, "Incl. sled"), 90, { distanceM: 25 }),
          b("d", "burpee-broad-jump", 1, undefined, BW, 90, { distanceM: 20, note: "Check the right wrist." }),
          b("e", "farmers-carry", 1, undefined, fixed(53, "Per hand"), 90, { distanceM: 100 }),
          b("f", "sandbag-lunge", 1, undefined, fixed(44), 90, { distanceM: 25 }),
          b("g", "wall-ball", 1, 20, fixed(14), 0, { note: "10-ft target. Note the wrist on the catch." }),
        ],
        cooldown: C_ARENA,
        progression: "The mile sets all run paces. Stations get ranked; the weakest two get extra Arena Day time.",
      },
      basketball(n),
    ],
  };
}

// ---------------------------------------------------------------- Origin Arc (weeks 2–9)

function origin(n: number): Week {
  const type: WeekType = n === 5 ? "deload" : n === 9 ? "test" : "build";
  if (type === "test") return checkpointWeek(n, "origin", "End of Origin: retest. Prove the base is built.");
  const benchP: Record<number, number> = { 2: 0.65, 3: 0.68, 4: 0.7, 5: 0.6, 6: 0.7, 7: 0.72, 8: 0.75 };
  const squatP: Record<number, number> = { 2: 0.62, 3: 0.65, 4: 0.68, 5: 0.58, 6: 0.68, 7: 0.7, 8: 0.72 };
  const runMin: Record<number, number> = { 2: 25, 3: 28, 4: 30, 5: 20, 6: 32, 7: 35, 8: 38 };
  const arenaMin: Record<number, number> = { 2: 30, 3: 35, 4: 40, 5: 25, 6: 40, 7: 45, 8: 45 };
  const skiReps: Record<number, number> = { 2: 6, 3: 7, 4: 8, 5: 4, 6: 8, 7: 9, 8: 10 };
  const runWalk = n <= 4 ? "Run 4 min / walk 1 min, repeat." : n === 5 ? "Run 5 / walk 1." : "Run 8 / walk 1, or continuous if it stays easy.";

  const challenges: Record<number, { text: string; block: Block }> = {
    2: { text: "Grip Test: one dead hang for max time. First entry in the record book.", block: b("x", "dead-hang", 1, undefined, BW, 0, { durationS: 60, note: "Max time. Log seconds." }) },
    3: { text: "Pro-Agility: 4 × 5-10-5 shuttles. Best time counts. Old habits.", block: b("x", "pro-agility", 4, undefined, undefined, 90, { distanceM: 18, note: "Full rest. Best rep counts." }) },
    4: { text: "Wall-Ball EMOM: 8 min, 10 reps every minute. Miss one and it's over.", block: b("x", "wall-ball", 8, 10, fixed(14), 0, { note: "Every minute on the minute." }) },
    5: { text: "Deload. No challenge. Recovery is a skill too.", block: b("x", "mobility-flow", 1, undefined, undefined, 0, { durationS: 600 }) },
    6: { text: "Carry Gauntlet: farmer's carry at race weight, unbroken, as far as you can. Set the record.", block: b("x", "farmers-carry", 1, undefined, fixed(53, "Per hand"), 0, { distanceM: 400, note: "Log the distance you made in notes if you stop early." }) },
    7: { text: "Burpee Broad Jump Benchmark: 40 m for time.", block: b("x", "burpee-broad-jump", 1, undefined, BW, 0, { distanceM: 40 }) },
    8: { text: "The 1-km Duel: ski 500 m, then run 500 m. Time the whole thing.", block: b("x", "skierg", 1, undefined, undefined, 0, { distanceM: 500, note: "Then run 500 m straight away; log the total in notes." }) },
  };
  const ch = challenges[n];

  return {
    n, phase: "origin", type,
    focus: type === "deload" ? "Deload week over Christmas break: less volume, same habits." : n <= 4 ? "Show up five times. Easy runs stay easy." : "Same plan, more load. Consistency is the stat that matters.",
    workouts: [
      {
        key: `w${pad(n)}d0`, day: 0, title: "Strength A: Upper", type: "strength",
        objective: "Rebuild pressing and pulling strength; arm and chest volume for the physique.",
        durationMin: 55, location: "School weight room", warmup: W_UPPER,
        blocks: [
          b("a", "bench-press", dl(4, type), 8, pct("bench-press", benchP[n]), 150, { rir: 2 }),
          b("b", "pull-up", dl(4, type), undefined, BW, 120, { repsPctOfMax: { exerciseId: "pull-up", pct: 0.5 }, note: "Half your tested max per set. Perfect reps." }),
          b("c", "incline-db-press", dl(3, type), "10-12", prog(), 90, { rir: 2 }),
          b("d", "chest-supported-row", dl(3, type), "10-12", prog(), 90, { rir: 2 }),
          b("e1", "ez-curl", dl(3, type), "10-12", prog(), 0, { group: "arms", rir: 1 }),
          b("e2", "triceps-pushdown", dl(3, type), "12-15", prog(), 60, { group: "arms", rir: 1 }),
          b("f", "pallof-press", 2, 10, prog(), 45, { perSide: true }),
        ],
        cooldown: C_UPPER, progression: PROG_STRENGTH,
      },
      easyRun(n, 1, runMin[n], "Easy Run", runWalk),
      {
        key: `w${pad(n)}d2`, day: 2, title: "Strength B: Lower + Engine", type: "strength",
        objective: "Rebuild leg strength, single-leg control and running durability; short SkiErg intervals for the engine.",
        durationMin: 60, location: "School weight room", warmup: W_LOWER,
        blocks: [
          b("a", "back-squat", dl(4, type), 6, pct("back-squat", squatP[n]), 150, { rir: 3 }),
          b("b", "romanian-deadlift", dl(3, type), 8, prog("Start ~135–185"), 120, { rir: 2 }),
          b("c", "bulgarian-split-squat", dl(3, type), 8, prog("Bodyweight → light DBs"), 75, { perSide: true, rir: 2 }),
          b("d1", "calf-raise", dl(3, type), 15, prog(), 0, { group: "legs", note: "1 s pause at the bottom" }),
          b("d2", "hanging-knee-raise", dl(3, type), 10, BW, 60, { group: "legs" }),
          b("e", "skierg", skiReps[n], undefined, { type: "zone", zone: 4, note: "1 min hard (RPE 8), 1 min easy. Log meters per hard minute." }, 60, { durationS: 60 }),
        ],
        cooldown: C_LOWER, progression: PROG_STRENGTH,
      },
      {
        key: `w${pad(n)}d3`, day: 3, title: "Strength C: Physique", type: "strength",
        objective: "Shoulders, chest, back and arms. This is the look-like-an-athlete day.",
        durationMin: 55, location: "School weight room or home gym", warmup: W_UPPER,
        blocks: [
          b("a", "db-shoulder-press", dl(4, type), "8-10", prog(), 90, { rir: 2 }),
          b("b", "lat-pulldown", dl(3, type), "10-12", prog(), 75, { rir: 2 }),
          b("c", "cable-fly", dl(3, type), "12-15", prog(), 60, { rir: 1 }),
          b("d1", "lateral-raise", dl(4, type), "12-15", prog(), 0, { group: "delts", rir: 1 }),
          b("d2", "face-pull", dl(3, type), 15, prog(), 60, { group: "delts" }),
          b("e1", "incline-db-curl", dl(3, type), "10-12", prog(), 0, { group: "arms", rir: 1 }),
          b("e2", "overhead-triceps-extension", dl(3, type), "10-12", prog(), 60, { group: "arms", rir: 1 }),
          b("f", "bike-erg", 1, undefined, { type: "zone", zone: 2, note: EASY_NOTE }, 0, { durationS: 600, note: "Easy flush." }),
        ],
        cooldown: C_UPPER, progression: PROG_STRENGTH,
      },
      {
        key: `w${pad(n)}d5`, day: 5, title: "Arena Day", type: "arena",
        objective: "Long easy aerobic work across machines plus station skill practice. And a challenge.",
        durationMin: arenaMin[n] + 25, location: "School (sled, SkiErg, rower, turf)", warmup: W_ARENA,
        challenge: ch.text,
        blocks: [
          b("a", "easy-run", 1, undefined, { type: "zone", zone: 2, note: EASY_NOTE }, 60, { durationS: Math.round(arenaMin[n] / 3) * 60, note: "Run-walk if needed." }),
          b("b", "skierg", 1, undefined, { type: "zone", zone: 2 }, 60, { durationS: Math.round(arenaMin[n] / 3) * 60, note: "Easy. Log meters." }),
          b("c", "bike-erg", 1, undefined, { type: "zone", zone: 2 }, 120, { durationS: Math.round(arenaMin[n] / 3) * 60 }),
          b("d", "sled-push", dl(4, type), undefined, prog("Start ~70% of race weight"), 90, { distanceM: 25, note: "Technique: low, short fast steps." }),
          b("e", "farmers-carry", dl(3, type), undefined, fixed(53, "Per hand"), 60, { distanceM: 50 }),
          b("f", "wall-ball", dl(3, type), 15, fixed(14), 60, { note: "Smooth reps, full depth." }),
          ch.block,
        ],
        cooldown: C_ARENA,
        progression: "Easy minutes rise each week. Sled load rises 10% when all reps feel smooth.",
      },
      basketball(n),
    ],
  };
}

// ---------------------------------------------------------------- Training Arc (weeks 10–17)

const STATION_ROTATION = ["sled-push", "wall-ball", "sandbag-lunge", "burpee-broad-jump", "sled-pull", "farmers-carry"];

function stationBlock(id: string, ex: string, sets: number, race = false): Block {
  switch (ex) {
    case "sled-push": return b(id, ex, sets, undefined, race ? fixed(335, "Race weight incl. sled") : prog("~80–90% of race weight"), 60, { distanceM: race ? 50 : 25 });
    case "sled-pull": return b(id, ex, sets, undefined, race ? fixed(227, "Race weight incl. sled") : prog("~80–90% of race weight"), 60, { distanceM: race ? 50 : 25 });
    case "wall-ball": return b(id, ex, sets, race ? 100 : 25, fixed(14), 60);
    case "sandbag-lunge": return b(id, ex, sets, undefined, fixed(44), 60, { distanceM: race ? 100 : 25 });
    case "burpee-broad-jump": return b(id, ex, sets, undefined, BW, 60, { distanceM: race ? 80 : 20 });
    case "farmers-carry": return b(id, ex, sets, undefined, fixed(53, "Per hand"), 60, { distanceM: race ? 200 : 100 });
    case "skierg": return b(id, ex, sets, undefined, undefined, 60, { distanceM: race ? 1000 : 500 });
    case "row": return b(id, ex, sets, undefined, undefined, 60, { distanceM: race ? 1000 : 500 });
  }
  throw new Error(ex);
}

function training(n: number): Week {
  const type: WeekType = n === 13 ? "deload" : n === 17 ? "test" : "build";
  if (type === "test") return checkpointWeek(n, "training", "End of Training Arc: retest, plus a 5 km. Race decision should be made by now.");
  const benchP: Record<number, number> = { 10: 0.72, 11: 0.75, 12: 0.77, 13: 0.65, 14: 0.75, 15: 0.78, 16: 0.8 };
  const squatP: Record<number, number> = { 10: 0.7, 11: 0.73, 12: 0.76, 13: 0.62, 14: 0.75, 15: 0.78, 16: 0.8 };
  const dlP: Record<number, number> = { 10: 0.7, 11: 0.72, 12: 0.75, 13: 0.62, 14: 0.74, 15: 0.77, 16: 0.79 };
  const runMin: Record<number, number> = { 10: 35, 11: 38, 12: 40, 13: 30, 14: 40, 15: 42, 16: 45 };
  const skiReps: Record<number, number> = { 10: 4, 11: 5, 12: 5, 13: 3, 14: 5, 15: 6, 16: 6 };
  const rounds: Record<number, number> = { 10: 3, 11: 4, 12: 4, 13: 2, 14: 4, 15: 5, 16: 5 };
  const s1 = STATION_ROTATION[(n - 10) % STATION_ROTATION.length];
  const s2 = STATION_ROTATION[(n - 7) % STATION_ROTATION.length];
  const challenge: Record<number, string> = {
    10: "40-Yard Dash: 3 timed reps after a full warm-up. How much of the old speed is still there?",
    11: "Sled Sprint Ladder: 3 × 12.5 m push at race weight. Last one has to be your fastest.",
    12: "Wall-Ball Century: 100 reps for time. Break it however you want.",
    13: "Deload. No challenge.",
    14: "Race decision deadline this week (Mar 1). Pick the race, then pick a fight with the clock.",
    15: "Grip Test 2: dead hang for max time. Beat Week 2.",
    16: "Pro-Agility rematch: beat your Week 3 best.",
  };

  const satBlocks: Block[] = [];
  const r = rounds[n];
  satBlocks.push(b("a", "run-interval", r, undefined, pace(F_TEMPO, "Comfortably hard"), 0, { distanceM: 800, note: `Round = 800 m run, then straight into the station. ${r} rounds.`, group: "round" }));
  satBlocks.push({ ...stationBlock("b", s1, r), group: "round", restS: 90 });
  satBlocks.push({ ...stationBlock("c", s2, Math.max(1, r - 1)), restS: 90, note: "After the rounds: skill sets on a second station." });
  satBlocks.push(b("d", "bike-erg", 1, undefined, { type: "zone", zone: 2 }, 0, { durationS: type === "deload" ? 600 : 900, note: "Easy flush." }));
  if (n === 10) satBlocks.push(b("x", "sprint-40", 3, undefined, undefined, 180, { distanceM: 37, note: "Full rest. Stop if a hamstring feels tight." }));
  if (n === 11) satBlocks.push(b("x", "sled-push", 3, undefined, fixed(335, "Race weight"), 120, { distanceM: 12.5 }));
  if (n === 12) satBlocks.push(b("x", "wall-ball", 1, 100, fixed(14), 0, { note: "For time." }));
  if (n === 15) satBlocks.push(b("x", "dead-hang", 1, undefined, BW, 0, { durationS: 60, note: "Max time." }));
  if (n === 16) satBlocks.push(b("x", "pro-agility", 4, undefined, undefined, 90, { distanceM: 18 }));

  return {
    n, phase: "training", type,
    focus: type === "deload" ? "Deload: lighter, shorter, sharper." : "Hypertrophy for the physique, more running, compromised running starts.",
    workouts: [
      {
        key: `w${pad(n)}d0`, day: 0, title: "Strength A: Upper", type: "strength",
        objective: "Bench strength in the 6-rep range, weighted pull-ups, and arm volume.",
        durationMin: 60, location: "School weight room", warmup: W_UPPER,
        blocks: [
          b("a", "bench-press", dl(4, type), 6, pct("bench-press", benchP[n]), 150, { rir: 2 }),
          b("b", "weighted-pull-up", dl(4, type), 6, prog("Start +10–25 lb"), 150, { rir: 2 }),
          b("c", "incline-db-press", dl(3, type), "8-10", prog(), 90, { rir: 2 }),
          b("d", "seated-cable-row", dl(3, type), "10-12", prog(), 75, { rir: 2 }),
          b("e1", "ez-curl", dl(3, type), "8-10", prog(), 0, { group: "arms", rir: 1 }),
          b("e2", "skull-crusher", dl(3, type), "8-10", prog(), 60, { group: "arms", rir: 1 }),
          b("f1", "hammer-curl", dl(2, type), 12, prog(), 0, { group: "arms2" }),
          b("f2", "triceps-pushdown", dl(2, type), 15, prog(), 45, { group: "arms2" }),
        ],
        cooldown: C_UPPER, progression: PROG_STRENGTH,
      },
      easyRun(n, 1, runMin[n], "Easy Run + Strides", undefined, type === "deload" ? 0 : 4),
      {
        key: `w${pad(n)}d2`, day: 2, title: "Strength B: Lower + Ski", type: "strength",
        objective: "Squat and deadlift strength, sandbag-lunge capacity, and SkiErg threshold.",
        durationMin: 60, location: "School weight room", warmup: W_LOWER,
        blocks: [
          b("a", "back-squat", dl(4, type), 5, pct("back-squat", squatP[n]), 180, { rir: 2 }),
          b("b", "deadlift", dl(3, type), 5, pct("deadlift", dlP[n]), 180, { rir: 2 }),
          b("c", "sandbag-lunge", dl(3, type), undefined, fixed(44), 90, { distanceM: 25 }),
          b("d1", "leg-curl", dl(3, type), 12, prog(), 0, { group: "legs" }),
          b("d2", "calf-raise", dl(3, type), 15, prog(), 60, { group: "legs" }),
          b("e", "skierg", skiReps[n], undefined, split("skierg", 6), 90, { distanceM: 500, note: "Hold the split on every rep." }),
        ],
        cooldown: C_LOWER, progression: PROG_STRENGTH,
      },
      {
        key: `w${pad(n)}d3`, day: 3, title: "Strength C: Physique + Row", type: "strength",
        objective: "Shoulders, chest, back and arms, then rowing intervals.",
        durationMin: 60, location: "School weight room", warmup: W_UPPER,
        blocks: [
          b("a", "db-shoulder-press", dl(4, type), 8, prog(), 90, { rir: 2 }),
          b("b", "lat-pulldown", dl(3, type), 10, prog(), 75, { rir: 2 }),
          b("c", "cable-fly", dl(3, type), 12, prog(), 60, { rir: 1 }),
          b("d1", "lateral-raise", dl(4, type), 15, prog(), 0, { group: "delts", rir: 1 }),
          b("d2", "rear-delt-fly", dl(3, type), 15, prog(), 60, { group: "delts" }),
          b("e1", "incline-db-curl", dl(3, type), 10, prog(), 0, { group: "arms", rir: 1 }),
          b("e2", "overhead-triceps-extension", dl(3, type), 10, prog(), 60, { group: "arms", rir: 1 }),
          b("f", "row", dl(4, type), undefined, split("row", 6), 90, { distanceM: 500, note: "Swap to the bike if the tailbone area complains." }),
        ],
        cooldown: C_UPPER, progression: PROG_STRENGTH,
      },
      {
        key: `w${pad(n)}d5`, day: 5, title: "Arena Day: Compromised Running", type: "arena",
        objective: "Learn to run well on tired legs: 800 m runs straight into stations.",
        durationMin: 70, location: "School (track + stations)", warmup: W_ARENA,
        challenge: challenge[n], blocks: satBlocks, cooldown: C_ARENA,
        progression: "One more round every two weeks. Station work goes up toward race distance.",
      },
      basketball(n),
    ],
  };
}

// ---------------------------------------------------------------- Power Arc (weeks 18–24)

function power(n: number): Week {
  const type: WeekType = n === 21 ? "deload" : n === 24 ? "test" : "build";
  if (type === "test") return checkpointWeek(n, "power", "End of Power Arc: half race simulation. This sets your race target.", true);
  const benchP: Record<number, number> = { 18: 0.8, 19: 0.82, 20: 0.85, 21: 0.7, 22: 0.85, 23: 0.87 };
  const squatP: Record<number, number> = { 18: 0.8, 19: 0.83, 20: 0.86, 21: 0.7, 22: 0.85, 23: 0.88 };
  const dlP: Record<number, number> = { 18: 0.8, 19: 0.82, 20: 0.85, 21: 0.7, 22: 0.85, 23: 0.87 };
  const tempo: Record<number, [number, number]> = { 18: [2, 10], 19: [3, 8], 20: [3, 10], 21: [2, 8], 22: [4, 8], 23: [3, 12] };
  const rounds: Record<number, number> = { 18: 3, 19: 4, 20: 4, 21: 2, 22: 5, 23: 5 };
  const stations = ["skierg", "sled-push", "sled-pull", "burpee-broad-jump", "row", "farmers-carry", "sandbag-lunge", "wall-ball"];
  const r = rounds[n];
  const sat: Block[] = [];
  for (let i = 0; i < r; i++) {
    const ex = stations[(i + (n - 18) * 2) % stations.length];
    sat.push(b(`r${i + 1}`, "run-interval", 1, undefined, pace(F_RACE, "Goal race pace"), 0, { distanceM: 1000, group: `round${i + 1}`, note: `Round ${i + 1}: 1 km at race pace, then straight into the station.` }));
    sat.push({ ...stationBlock(`s${i + 1}`, ex, 1, true), group: `round${i + 1}`, restS: 120 });
  }
  return {
    n, phase: "power", type,
    focus: type === "deload" ? "Deload. Let the strength land." : "Heavier lifting, threshold running, race-pace rounds on Saturday.",
    workouts: [
      {
        key: `w${pad(n)}d0`, day: 0, title: "Strength A: Heavy Upper", type: "strength",
        objective: "Peak pressing and pulling strength for the season; keep the arm work.",
        durationMin: 60, location: "School weight room", warmup: W_UPPER,
        blocks: [
          b("a", "bench-press", dl(5, type), 4, pct("bench-press", benchP[n]), 180, { rir: 1 }),
          b("b", "weighted-pull-up", dl(5, type), 4, prog(), 150, { rir: 1 }),
          b("c", "incline-db-press", dl(3, type), 8, prog(), 90, { rir: 2 }),
          b("d", "chest-supported-row", dl(3, type), 10, prog(), 75, { rir: 2 }),
          b("e1", "ez-curl", dl(3, type), 8, prog(), 0, { group: "arms", rir: 1 }),
          b("e2", "dip", dl(3, type), "8-12", BW, 60, { group: "arms", note: "Skip if the wrist complains; use pushdowns." }),
        ],
        cooldown: C_UPPER, progression: PROG_STRENGTH,
      },
      {
        key: `w${pad(n)}d1`, day: 1, title: "Threshold Run", type: "run",
        objective: "Raise the pace you can hold for a long time. This is what makes 8 × 1 km feel manageable.",
        durationMin: tempo[n][0] * tempo[n][1] + 25, location: "Track or treadmill", warmup: W_QUALITY,
        blocks: [b("a", "tempo-run", tempo[n][0], undefined, pace(F_TEMPO, "Comfortably hard: short phrases only"), 120, { durationS: tempo[n][1] * 60, note: "2 min easy jog between reps." })],
        cooldown: C_RUN, progression: "Total threshold time rises from 20 to 36 minutes across the arc.",
      },
      {
        key: `w${pad(n)}d2`, day: 2, title: "Strength B: Heavy Lower + Sled", type: "strength",
        objective: "Peak leg strength and heavy sled power.",
        durationMin: 60, location: "School weight room + turf", warmup: W_LOWER,
        blocks: [
          b("a", "back-squat", dl(5, type), 3, pct("back-squat", squatP[n]), 180, { rir: 1 }),
          b("b", "deadlift", dl(3, type), 4, pct("deadlift", dlP[n]), 180, { rir: 2 }),
          b("c", "sled-push", dl(6, type), undefined, prog("Race weight + 10–20%"), 90, { distanceM: 12.5, note: "Heavy and fast." }),
          b("d", "sandbag-lunge", dl(3, type), undefined, fixed(44), 90, { distanceM: 50 }),
          b("e", "calf-raise", dl(3, type), 12, prog(), 45),
        ],
        cooldown: C_LOWER, progression: PROG_STRENGTH,
      },
      {
        key: `w${pad(n)}d3`, day: 3, title: "Strength C: Physique + Ski", type: "strength",
        objective: "Shoulders and arms, then SkiErg threshold at near race distance.",
        durationMin: 60, location: "School weight room", warmup: W_UPPER,
        blocks: [
          b("a", "landmine-press", dl(3, type), 10, prog(), 75, { perSide: true }),
          b("b1", "lateral-raise", dl(4, type), 15, prog(), 0, { group: "delts" }),
          b("b2", "face-pull", dl(3, type), 15, prog(), 45, { group: "delts" }),
          b("c1", "incline-db-curl", dl(3, type), 10, prog(), 0, { group: "arms" }),
          b("c2", "overhead-triceps-extension", dl(3, type), 10, prog(), 45, { group: "arms" }),
          b("d", "skierg", dl(3, type), undefined, split("skierg", 3), 120, { distanceM: 1000 }),
        ],
        cooldown: C_UPPER, progression: PROG_STRENGTH,
      },
      { ...easyRun(n, 4, type === "deload" ? 25 : 35, "Easy Run (optional)"), optional: true, notes: ["Soccer is over: this is extra aerobic time. Perfect partner run."] },
      {
        key: `w${pad(n)}d5`, day: 5, title: "Arena Day: Race-Pace Rounds", type: "arena",
        objective: "Race-pace 1 km runs into race-standard stations. Learn the pace you'll race at.",
        durationMin: 70, location: "School (track + stations)", warmup: W_ARENA,
        challenge: n === 20 ? "Boss Fight: 1 km SkiErg + 1 km run. Beat your Week 9 combined time." : n === 23 ? "Five rounds at race pace. Every 1 km within 5 seconds of the first." : undefined,
        blocks: sat, cooldown: C_ARENA, progression: "Rounds go from 3 to 5 at full race standard.",
      },
      { ...easyRun(n, 6, type === "deload" ? 30 : 45, "Long Easy Run or Basketball"), optional: true, notes: ["Either one. A long easy run with your wife counts."] },
    ],
  };
}

// ---------------------------------------------------------------- Summer Arc (weeks 25–32)

function summer(n: number): Week {
  const type: WeekType = n === 28 ? "deload" : n === 32 ? "test" : "build";
  if (type === "test") return checkpointWeek(n, "summer", "End of Summer Arc: retest everything before the Final Arc.");
  const vo2: Record<number, [number, number]> = { 25: [6, 800], 26: [7, 800], 27: [5, 1000], 28: [4, 800], 29: [5, 1000], 30: [6, 1000], 31: [8, 800] };
  const roundsSat: Record<number, number> = { 25: 5, 26: 6, 27: 7, 28: 3, 29: 8, 30: 6, 31: 8 };
  const order = ["skierg", "sled-push", "sled-pull", "burpee-broad-jump", "row", "farmers-carry", "sandbag-lunge", "wall-ball"];
  const r = roundsSat[n];
  const full = n === 29;
  const sat: Block[] = [];
  for (let i = 0; i < r; i++) {
    const ex = full ? order[i] : order[(i + n) % order.length];
    sat.push(b(`r${i + 1}`, "run-interval", 1, undefined, pace(F_RACE, "Race pace"), 0, { distanceM: 1000, group: `round${i + 1}` }));
    sat.push({ ...stationBlock(`s${i + 1}`, ex, 1, true), group: `round${i + 1}`, restS: full ? 0 : 90 });
  }
  return {
    n, phase: "summer", type,
    focus: full ? "FULL RACE SIMULATION on Saturday. Treat it like race day: sleep, food, warm-up." : type === "deload" ? "Deload. Summer heat is real: hydrate." : "Summer break: the biggest block of the year.",
    workouts: [
      {
        key: `w${pad(n)}d0`, day: 0, title: "Strength A: Upper", type: "strength",
        objective: "Hold upper-body strength and keep building arms and shoulders.",
        durationMin: 55, location: "School weight room", warmup: W_UPPER,
        blocks: [
          b("a", "bench-press", dl(4, type), 6, pct("bench-press", type === "deload" ? 0.7 : 0.8), 150, { rir: 2 }),
          b("b", "weighted-pull-up", dl(4, type), 6, prog(), 120, { rir: 2 }),
          b("c", "db-shoulder-press", dl(3, type), 8, prog(), 90),
          b("d1", "lateral-raise", dl(3, type), 15, prog(), 0, { group: "delts" }),
          b("d2", "face-pull", dl(3, type), 15, prog(), 45, { group: "delts" }),
          b("e1", "ez-curl", dl(3, type), 10, prog(), 0, { group: "arms" }),
          b("e2", "skull-crusher", dl(3, type), 10, prog(), 60, { group: "arms" }),
        ],
        cooldown: C_UPPER, progression: PROG_STRENGTH,
      },
      {
        key: `w${pad(n)}d1`, day: 1, title: "Run Intervals", type: "run",
        objective: "Raise your top-end engine (VO2 max) so race pace feels easier.",
        durationMin: 50, location: "Track, or treadmill if it's over 95°F", warmup: W_QUALITY,
        blocks: [b("a", "run-interval", vo2[n][0], undefined, pace(vo2[n][1] === 800 ? F_800 - 0.03 : F_VO2), 120, { distanceM: vo2[n][1], note: "Jog 2 min between reps." })],
        cooldown: C_RUN, progression: "Reps and distance rise week to week; the pace comes from your latest mile.",
      },
      {
        key: `w${pad(n)}d2`, day: 2, title: "Strength B: Lower + Stations", type: "strength",
        objective: "Keep leg strength, then race-weight station work.",
        durationMin: 60, location: "School weight room + turf", warmup: W_LOWER,
        blocks: [
          b("a", "back-squat", dl(4, type), 4, pct("back-squat", type === "deload" ? 0.7 : 0.8), 150, { rir: 2 }),
          b("b", "romanian-deadlift", dl(3, type), 6, prog(), 120),
          stationBlock("c", "sled-push", dl(4, type)),
          b("d", "sandbag-lunge", dl(2, type), undefined, fixed(44), 90, { distanceM: 50 }),
          b("e", "wall-ball", dl(3, type), 25, fixed(14), 60),
        ],
        cooldown: C_LOWER, progression: PROG_STRENGTH,
      },
      {
        key: `w${pad(n)}d3`, day: 3, title: "Engine + Arms", type: "engine",
        objective: "SkiErg and rowing at race distance, then a short arm pump.",
        durationMin: 55, location: "School", warmup: W_ENGINE,
        blocks: [
          b("a", "skierg", dl(3, type), undefined, split("skierg", 3), 120, { distanceM: 1000 }),
          b("b", "row", dl(3, type), undefined, split("row", 3), 120, { distanceM: 1000 }),
          b("c1", "hammer-curl", 3, 12, prog(), 0, { group: "arms" }),
          b("c2", "triceps-pushdown", 3, 15, prog(), 45, { group: "arms" }),
        ],
        cooldown: C_UPPER, progression: "Splits from your latest 1 km tests.",
      },
      easyRun(n, 4, type === "deload" ? 30 : 45, "Easy Run"),
      {
        key: `w${pad(n)}d5`, day: 5, title: full ? "FULL RACE SIMULATION" : "HYROX Simulation", type: full ? "race" : "arena",
        objective: full ? "All 8 runs and all 8 stations in race order at race standard. This is the dress rehearsal." : "Race-pace rounds at race standard. Build toward 8.",
        durationMin: full ? 90 : 75, location: "School (track + every station)", warmup: W_ARENA,
        challenge: full ? "The whole thing. Your first HYROX time, unofficial." : undefined,
        blocks: sat, cooldown: C_ARENA,
        progression: "Rounds build from 5 to 8. Saturday sims are what make race day feel familiar.",
      },
      { ...basketball(n), title: "Rest or Basketball" },
    ],
  };
}

// ---------------------------------------------------------------- Final Arc (weeks 33–41)

function finalArc(n: number): Week {
  const football = n >= 36; // football returns early August
  const taper = n >= 40;
  const type: WeekType = taper ? "taper" : "build";
  if (n === 41) return raceWeek(n);
  const rounds = n === 35 ? 8 : n === 38 ? 4 : taper ? 3 : 6;
  const order = ["skierg", "sled-push", "sled-pull", "burpee-broad-jump", "row", "farmers-carry", "sandbag-lunge", "wall-ball"];
  const sat: Block[] = [];
  for (let i = 0; i < rounds; i++) {
    const ex = n === 35 ? order[i] : order[(i * 2 + n) % order.length];
    sat.push(b(`r${i + 1}`, "run-interval", 1, undefined, pace(F_RACE, "Race pace"), 0, { distanceM: 1000, group: `round${i + 1}` }));
    sat.push({ ...stationBlock(`s${i + 1}`, ex, 1, true), group: `round${i + 1}`, restS: n === 35 ? 0 : 90 });
  }
  const workouts: Workout[] = [
    {
      key: `w${pad(n)}d0`, day: 0, title: football ? "Full-Body Strength (40 min)" : "Strength: Full Body", type: "strength",
      objective: "Hold strength with minimal fatigue. Arms stay in.",
      durationMin: football ? 40 : 50, location: "School weight room", warmup: W_UPPER.slice(0, 4),
      blocks: [
        b("a", "back-squat", dl(3, type), 3, pct("back-squat", taper ? 0.72 : 0.8), 150),
        b("b", "bench-press", dl(3, type), 4, pct("bench-press", taper ? 0.72 : 0.8), 150),
        b("c", "weighted-pull-up", dl(3, type), 5, prog(), 120),
        b("d1", "ez-curl", 2, 10, prog(), 0, { group: "arms" }),
        b("d2", "triceps-pushdown", 2, 12, prog(), 45, { group: "arms" }),
      ],
      cooldown: C_UPPER, progression: "Maintenance: same weights or slightly up. Nothing to prove here.",
    },
    {
      key: `w${pad(n)}d1`, day: 1, title: "Race-Pace Kilometers", type: "run",
      objective: "Lock in race pace until it's automatic.",
      durationMin: football ? 40 : 50, location: "Track or treadmill", warmup: W_QUALITY,
      blocks: [b("a", "run-interval", taper ? 4 : football ? 5 : 6, undefined, pace(F_RACE, "Race pace"), 90, { distanceM: 1000, note: "90 s jog between." })],
      cooldown: C_RUN, progression: "Same pace every rep. Taper cuts the reps, not the pace.",
    },
    {
      key: `w${pad(n)}d3`, day: 3, title: "Station Circuit", type: "arena",
      objective: "Station efficiency at race weight: smooth transitions, no wasted time.",
      durationMin: football ? 40 : 50, location: "School (stations)", warmup: W_ENGINE,
      blocks: [
        stationBlock("a", "sled-push", taper ? 2 : 3),
        stationBlock("b", "sled-pull", taper ? 2 : 3),
        b("c", "wall-ball", taper ? 2 : 3, 30, fixed(14), 60),
        b("d", "sandbag-lunge", taper ? 1 : 2, undefined, fixed(44), 60, { distanceM: 50 }),
        b("e", "skierg", 1, undefined, split("skierg", 0), 0, { distanceM: 500 }),
      ],
      cooldown: C_ARENA, progression: "Focus on transitions: walk in, start immediately, leave fast.",
    },
    {
      key: `w${pad(n)}d5`, day: 5, title: n === 35 ? "FINAL FULL SIMULATION" : n === 38 ? "Race Rehearsal (half)" : "Race-Pace Rounds", type: n === 35 ? "race" : "arena",
      objective: n === 35 ? "Last full dress rehearsal before football starts. Race nutrition, race shoes, race pacing." : "Race-pace rounds at race standard.",
      durationMin: n === 35 ? 90 : football ? 50 : 70, location: "School (track + stations)", warmup: W_ARENA,
      blocks: sat, cooldown: C_ARENA,
      progression: "Rehearse the exact race plan: pacing, roxzone, fueling.",
    },
  ];
  if (!football) workouts.splice(3, 0, easyRun(n, 4, 40, "Easy Run"));
  return {
    n, phase: "final", type,
    focus: taper ? "Taper: less volume, same intensity. You're not getting fitter now, you're getting fresh." : football ? "Football is back: 4 sessions, 40–50 min. The work is done; these sharpen." : n === 35 ? "Final full simulation Saturday." : "Race-specific work.",
    workouts,
  };
}

function raceWeek(n: number): Week {
  return {
    n, phase: "final", type: "race", focus: "RACE WEEK. Sleep, eat, hydrate, trust the work.",
    workouts: [
      { ...easyRun(n, 0, 25, "Shakeout + Strides", undefined, 4), objective: "Keep the legs awake." },
      {
        key: `w${pad(n)}d1`, day: 1, title: "Race-Pace Openers", type: "run",
        objective: "Three race-pace kilometers to remind the body.", durationMin: 35, location: "Track", warmup: W_QUALITY,
        blocks: [b("a", "run-interval", 3, undefined, pace(F_RACE, "Race pace"), 120, { distanceM: 1000 })],
        cooldown: C_RUN,
      },
      { ...easyRun(n, 3, 20, "Shakeout"), objective: "20 easy minutes. Check your gear list after." },
      {
        key: `w${pad(n)}d5`, day: 5, title: "RACE DAY", type: "race",
        objective: "HYROX Open. Run your own race for the first 4 km, then go hunting.", durationMin: 75, location: "Race venue",
        warmup: ["10 min easy jog", "Dynamic drills", "2 × 100 m strides at race pace", "Be in the start corral 10 min early"],
        blocks: [b("a", "race-hyrox", 1, undefined, undefined, 0, { durationS: 3900, note: "Log your official finish time." })],
        cooldown: ["Walk 10 min", "Eat within an hour", "Write down 3 things that went well and 1 to fix"],
        challenge: "The arena. The clock is the only judge.",
      },
    ],
  };
}

function epilogue(n: number): Week {
  return {
    n, phase: "epilogue", type: "recovery", focus: "Recover. Easy movement only. Then pick the next arc.",
    workouts: [
      {
        key: `w${pad(n)}d0`, day: 0, title: "Recovery Full Body", type: "strength", objective: "Light movement, nothing heavy.",
        durationMin: 35, location: "Home gym", warmup: W_UPPER.slice(0, 3),
        blocks: [
          b("a", "goblet-squat", 2, 10, prog(), 60), b("b", "db-bench-press", 2, 10, prog(), 60),
          b("c", "db-row", 2, 10, prog(), 60, { perSide: true }), b("d1", "db-curl", 2, 12, prog(), 0, { group: "arms" }),
          b("d2", "triceps-pushdown", 2, 12, prog(), 45, { group: "arms" }),
        ],
        cooldown: C_UPPER,
      },
      easyRun(n, 2, 25, "Easy Run"),
      { ...easyRun(n, 5, 40, "Easy Run or Walk with the Family"), objective: "Easy. No watch-checking." },
    ],
  };
}

/** Test/checkpoint week used at the end of arcs. */
function checkpointWeek(n: number, phase: string, focus: string, halfSim = false): Week {
  const stationsHalf = ["skierg", "sled-push", "sled-pull", "burpee-broad-jump"];
  const sat: Block[] = halfSim
    ? stationsHalf.flatMap((ex, i) => [
        b(`r${i + 1}`, "run-interval", 1, undefined, pace(F_RACE, "Race pace"), 0, { distanceM: 1000, group: `round${i + 1}` }),
        { ...stationBlock(`s${i + 1}`, ex, 1, true), group: `round${i + 1}`, restS: 0 },
      ])
    : [
        b("a", "mile-time-trial", 1, undefined, undefined, 480, { distanceM: 1609, note: "Pace the first lap. Beat your last mile." }),
        stationBlock("b", "sled-push", 1, true),
        stationBlock("c", "sled-pull", 1, true),
        b("d", "burpee-broad-jump", 1, undefined, BW, 90, { distanceM: 40 }),
        b("e", "farmers-carry", 1, undefined, fixed(53, "Per hand"), 90, { distanceM: 200 }),
        b("f", "sandbag-lunge", 1, undefined, fixed(44), 90, { distanceM: 50 }),
        b("g", "wall-ball", 1, 30, fixed(14), 0),
      ];
  const fiveK = phase === "training" || phase === "summer";
  return {
    n, phase, type: "test", focus,
    workouts: [
      {
        key: `w${pad(n)}d0`, day: 0, title: "Upper Retest", type: "test",
        objective: "Retest bench, pull-ups and push-ups. Measure body weight, waist and photos this morning.",
        durationMin: 50, location: "School weight room", warmup: ["Morning: weight, waist, photos, resting HR", ...W_UPPER],
        blocks: [
          b("a", "bench-press", 1, phase === "origin" ? 5 : 3, rpe(8.5, "Work up to the target reps with 1–2 left."), 180),
          b("b", "pull-up", 1, "max", BW, 180),
          b("c", "push-up", 1, "max", BW, 120),
          b("d1", "ez-curl", 2, 10, prog(), 0, { group: "arms" }),
          b("d2", "triceps-pushdown", 2, 12, prog(), 45, { group: "arms" }),
        ],
        cooldown: C_UPPER,
      },
      fiveK
        ? {
            key: `w${pad(n)}d1`, day: 1, title: "5 km Time Trial", type: "test",
            objective: "Your 5 km benchmark. Even pacing.", durationMin: 45, location: "Track or measured route", warmup: W_QUALITY,
            blocks: [b("a", "5k-time-trial", 1, undefined, undefined, 0, { distanceM: 5000 })], cooldown: C_RUN,
          }
        : halfSim
          ? {
              key: `w${pad(n)}d1`, day: 1, title: "Mile Time Trial", type: "test",
              objective: "Mile benchmark before the half simulation.", durationMin: 35, location: "Track", warmup: W_QUALITY,
              blocks: [b("a", "mile-time-trial", 1, undefined, undefined, 0, { distanceM: 1609 })], cooldown: C_RUN,
            }
          : easyRun(n, 1, 25),
      {
        key: `w${pad(n)}d2`, day: 2, title: "Lower Retest + Ski 1K", type: "test",
        objective: "Squat and deadlift check, then the 1 km SkiErg benchmark.",
        durationMin: 55, location: "School weight room", warmup: W_LOWER,
        blocks: [
          b("a", "back-squat", 1, phase === "origin" ? 5 : 3, rpe(8, "Work up to the target reps with 2 left."), 210),
          b("b", "deadlift", 1, phase === "origin" ? 5 : 3, rpe(8), 180),
          b("c", "skierg", 1, undefined, undefined, 0, { distanceM: 1000, note: "Benchmark. Beat your last 1 km." }),
        ],
        cooldown: C_LOWER,
      },
      {
        key: `w${pad(n)}d3`, day: 3, title: "Row 1K + Physique", type: "test",
        objective: "1 km row benchmark, then a short physique session.",
        durationMin: 45, location: "School", warmup: W_ENGINE,
        blocks: [
          b("a", "row", 1, undefined, undefined, 300, { distanceM: 1000, note: "Bike 2 km instead if the tailbone area is irritated." }),
          b("b1", "lateral-raise", 3, 15, prog(), 0, { group: "delts" }),
          b("b2", "face-pull", 3, 15, prog(), 45, { group: "delts" }),
          b("c1", "incline-db-curl", 2, 10, prog(), 0, { group: "arms" }),
          b("c2", "overhead-triceps-extension", 2, 10, prog(), 45, { group: "arms" }),
        ],
        cooldown: C_UPPER,
      },
      {
        key: `w${pad(n)}d5`, day: 5, title: halfSim ? "HALF RACE SIMULATION" : "Arena Check", type: halfSim ? "race" : "test",
        objective: halfSim ? "Runs 1–4 and stations 1–4 at race standard, race order. Sets your race-time target." : "Mile time trial and every station at a longer distance than Week 1.",
        durationMin: halfSim ? 50 : 60, location: "School (track + stations)", warmup: W_ARENA,
        challenge: halfSim ? "Boss Fight: half the race. Your split here × 2 + 5–8 minutes is your first real race estimate." : "Boss Fight: beat every Week 1 number.",
        blocks: sat, cooldown: C_ARENA,
      },
      basketball(n),
    ],
  };
}

// ---------------------------------------------------------------- assemble

export function buildArcSeason(): ProgramDefinition {
  const weeks: Week[] = [prologue()];
  for (let n = 2; n <= 9; n++) weeks.push(origin(n));
  for (let n = 10; n <= 17; n++) weeks.push(training(n));
  for (let n = 18; n <= 24; n++) weeks.push(power(n));
  for (let n = 25; n <= 32; n++) weeks.push(summer(n));
  for (let n = 33; n <= 41; n++) weeks.push(finalArc(n));
  for (let n = 42; n <= 43; n++) weeks.push(epilogue(n));
  for (const w of weeks) if (!phaseOf(w.n)) throw new Error(`week ${w.n} has no phase`);
  return {
    format: "arc-program/1",
    name: "ARC Season 2026–27",
    kind: "hybrid",
    description: "Personal HYROX debut + physique season: Prologue tests, five arcs, race in late summer 2027. Weights and paces adapt from your logged results.",
    author: "Coach (Claude), from the athlete interview",
    phases: PHASES,
    weeks,
    raceDate: RACE_DATE,
    raceName: "HYROX debut (target: first 2027/28 season race, TBD)",
  };
}
