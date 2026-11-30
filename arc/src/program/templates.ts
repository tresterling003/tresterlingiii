import type { Block, Load, Phase, ProgramDefinition, Week, WeekType, Workout } from "./types";
import { buildArcSeason, SEASON_START } from "./arc-season";

/**
 * Program templates. Each builds a full program for a given number of weeks. Programs with an
 * event (competition, beach date) put the fixed final phases (peak, taper) right before the event
 * and stretch or shrink the earlier phases to fit, within a sensible minimum and maximum.
 */

export type TemplateMeta = {
  id: "arc-season" | "pilates" | "shred" | "athlete" | "hyrox";
  name: string;
  kind: ProgramDefinition["kind"];
  blurb: string;
  schedule: string;
  minWeeks: number;
  maxWeeks: number;
  defaultWeeks: number;
  eventLabel?: string; // e.g. "Competition date"
  note?: string;
};

export const TEMPLATES: TemplateMeta[] = [
  {
    id: "hyrox", name: "ARC HYROX Prep", kind: "competition",
    blurb: "Get race-ready for HYROX: running engine, strength, all eight stations at your division's weights, compromised running and full simulations, with a taper into race day.",
    schedule: "5–6 days a week, 45–70 min", minWeeks: 12, maxWeeks: 32, defaultWeeks: 20, eventLabel: "Race date",
    note: "Station weights follow the HYROX Open standards for your division. Confirm them in the current rulebook before race day.",
  },
  {
    id: "athlete", name: "ARC Athlete: Strength & Power", kind: "competition",
    blurb: "Get strong, explosive and fit for CrossFit-style competitions: heavy lifts, jumps and sprints, gymnastics skills, and competition-style conditioning. Olympic lifts use dumbbells (wrist-friendly).",
    schedule: "6 days a week, 60–75 min", minWeeks: 10, maxWeeks: 20, defaultWeeks: 16, eventLabel: "Competition date",
    note: "Barbell cleans and snatches are swapped for dumbbell versions because of your wrist. Many competitions use barbells: check the movement standards when you sign up.",
  },
  {
    id: "shred", name: "ARC Shredded: Beach Body", kind: "hypertrophy",
    blurb: "Build muscle and strip fat: a 5-day bodybuilding split (chest, back, shoulders, arms, legs, abs) plus conditioning, with a peak week before your beach date.",
    schedule: "6 days a week, 50–60 min", minWeeks: 8, maxWeeks: 16, defaultWeeks: 12, eventLabel: "Beach date",
    note: "Getting shredded is mostly food: about a 500-calorie daily deficit, protein every meal and 10,000 steps a day. No water or sodium cutting.",
  },
  {
    id: "pilates", name: "Reformer Pilates: 8 Weeks", kind: "custom",
    blurb: "Core strength, posture, mobility and long, lean muscle on the reformer. Three classes a week that progress from foundations to a full flow, plus an optional stretch day.",
    schedule: "3–4 days a week, 20–45 min", minWeeks: 8, maxWeeks: 8, defaultWeeks: 8,
    note: "Spring settings vary between reformer brands. Start lighter than listed and adjust until the movement is controlled.",
  },
  {
    id: "arc-season", name: "ARC Season 2026–27 (HYROX)", kind: "hybrid",
    blurb: "Your original season: Prologue tests, five arcs, HYROX debut in late summer 2027.",
    schedule: "5 days a week, 45–60 min", minWeeks: 43, maxWeeks: 43, defaultWeeks: 43,
  },
];

// ---------------------------------------------------------------- helpers

const pct = (lift: string, p: number): Load => ({ type: "pct", lift, pct: p });
const prog = (startHint?: string): Load => ({ type: "progress", startHint });
const rpe = (r: number, note?: string): Load => ({ type: "rpe", rpe: r, note });
const BW: Load = { type: "bodyweight" };
const fixed = (lb: number, note?: string): Load => ({ type: "fixed", lb, note });
const zone = (z: 2 | 3 | 4 | 5, note?: string): Load => ({ type: "zone", zone: z, note });
const pad = (n: number) => String(n).padStart(2, "0");
function b(id: string, exerciseId: string, sets: number, reps: Block["reps"], load: Load | undefined, restS: number, extra: Partial<Block> = {}): Block {
  return { id, exerciseId, label: id.toUpperCase(), sets, reps, load, restS, ...extra };
}
const light = (t: WeekType) => t === "deload" || t === "taper";
const dl = (sets: number, t: WeekType) => (light(t) ? Math.max(1, Math.round(sets * 0.6)) : sets);

function W(n: number, day: number, title: string, type: Workout["type"], objective: string, durationMin: number, warmup: string[], blocks: Block[], cooldown: string[], extra: Partial<Workout> = {}): Workout {
  return { key: `w${pad(n)}d${day}`, day, title, type, objective, durationMin, warmup, blocks, cooldown, ...extra };
}

/** Splits `flex` weeks across phases by weight, at least `min` each. */
function split(flex: number, parts: { key: string; weight: number; min: number }[]) {
  const out: Record<string, number> = {};
  let left = flex;
  parts.forEach((p, i) => {
    const total = parts.slice(i).reduce((a, x) => a + x.weight, 0);
    const n = i === parts.length - 1 ? left : Math.max(p.min, Math.round((left * p.weight) / total));
    out[p.key] = n;
    left -= n;
  });
  return out;
}

const W_UP = ["3 min easy row or bike", "Band pull-aparts 2 × 15", "Push-ups 1 × 10", "Scap pull-ups 1 × 8", "Ramp-up sets of the first lift"];
const W_LO = ["3 min easy bike", "Bodyweight squats 1 × 10", "Glute bridges 1 × 12", "World's greatest stretch 3 per side", "Ramp-up sets of the first lift"];
const W_POWER = ["5 min easy bike", "Leg swings, hip openers", "3 × 5 broad jumps (easy)", "Empty-dumbbell technique sets"];
const W_COND = ["5 min easy row/bike/ski", "2 rounds: 10 air squats, 10 push-ups, 5 burpees", "1 easy practice round of the workout"];
const C_UP = ["2 min walk", "Chest and lat stretches, 30 s each side"];
const C_LO = ["2 min easy bike", "Couch stretch and hamstring stretch, 45 s each side"];
const C_COND = ["5 min walk", "Breathe down: in 4, out 6, for 1 minute", "Stretch what's tight"];
const PROG = "Main lifts follow the % of your estimated max. Accessories: when every set hits the top of the range, add 5 lb (upper) or 10 lb (lower).";

// ---------------------------------------------------------------- ATHLETE (CrossFit-style competition)

const METCONS: { title: string; note: string; kind: "for-time" | "amrap"; cap: number }[] = [
  { title: "21-15-9", note: "21-15-9: dumbbell thrusters (2 × 50 lb) and pull-ups. For time.", kind: "for-time", cap: 10 },
  { title: "Engine 12", note: "12-min AMRAP: 10 cal row, 10 wall balls (20 lb), 10 box jumps (24 in).", kind: "amrap", cap: 12 },
  { title: "Chipper", note: "For time: 50 double-unders, 40 KB swings (53 lb), 30 burpees, 20 DB snatches (50 lb), 10 toes-to-bar.", kind: "for-time", cap: 15 },
  { title: "Five Rounds", note: "5 rounds for time: 400 m run, 15 DB hang cleans (2 × 50 lb), 10 push-ups.", kind: "for-time", cap: 20 },
  { title: "Gymnastics 10", note: "10-min AMRAP: 5 chest-to-bar, 10 handstand push-ups (or pike), 15 air squats.", kind: "amrap", cap: 10 },
  { title: "Sprint Triplet", note: "3 rounds for time: 15 cal bike, 12 DB push press (2 × 50 lb), 9 bar-facing burpees. Rest 1 min between rounds.", kind: "for-time", cap: 12 },
];

function metcon(id: string, n: number, salt: number, scale = 1): Block {
  const m = METCONS[(n + salt) % METCONS.length];
  const ex = m.kind === "amrap" ? "metcon-amrap" : "metcon-for-time";
  return b(id, ex, 1, m.kind === "amrap" ? "rounds" : undefined, undefined, 0, {
    durationS: m.kind === "amrap" ? Math.round(m.cap * 60 * scale) : undefined,
    note: `${m.title}. ${m.note}${m.kind === "for-time" ? ` Time cap ${Math.round(m.cap * scale)} min.` : ""} Scale loads so you can move without long breaks.`,
  });
}

export function buildAthlete(weeks: number, eventDate?: string): ProgramDefinition {
  const tail = { power: 3, comp: 3, taper: 1 };
  const flex = split(weeks - 7, [{ key: "base", weight: 0.4, min: 1 }, { key: "strength", weight: 0.6, min: 2 }]);
  const ranges: { key: string; n: number; name: string; sub: string; goal: string; color: string }[] = [
    { key: "base", n: flex.base, name: "Base", sub: "Capacity", goal: "Movement quality, aerobic base, work capacity, gymnastics skills.", color: "#3AA0FF" },
    { key: "strength", n: flex.strength, name: "Strength", sub: "Heavy", goal: "Raise your squat, deadlift and press. Conditioning gets harder.", color: "#35D07F" },
    { key: "power", n: tail.power, name: "Power", sub: "Explosive", goal: "Turn strength into speed: jumps, sprints, fast dumbbell lifts.", color: "#FFB020" },
    { key: "comp", n: tail.comp, name: "Competition Prep", sub: "Sharpen", goal: "Competition-style workouts, pacing and transitions.", color: "#FF5A1F" },
    { key: "taper", n: tail.taper, name: "Taper", sub: "Compete", goal: "Fresh legs. Compete.", color: "#D4FF3A" },
  ];
  const phases: Phase[] = [];
  let start = 1;
  for (const r of ranges) { phases.push({ key: r.key, name: r.name, subtitle: r.sub, weeks: [start, start + r.n - 1], goal: r.goal, color: r.color }); start += r.n; }
  const phaseOf = (n: number) => phases.find((p) => n >= p.weeks[0] && n <= p.weeks[1])!;
  const eventDow = eventDate ? (new Date(eventDate + "T12:00:00Z").getUTCDay() + 6) % 7 : 5;

  const out: Week[] = [];
  for (let n = 1; n <= weeks; n++) {
    const ph = phaseOf(n);
    const idx = n - ph.weeks[0];
    const flexWeek = ph.key === "base" || ph.key === "strength";
    const type: WeekType = ph.key === "taper" ? "taper" : n === 1 ? "test" : flexWeek && n % 4 === 0 ? "deload" : "build";
    const sqP = { base: 0.7, strength: 0.78 + Math.min(idx, 4) * 0.025, power: 0.82, comp: 0.8, taper: 0.7 }[ph.key]!;
    const reps = { base: 6, strength: 4, power: 3, comp: 3, taper: 3 }[ph.key]!;
    const sets = { base: 4, strength: 5, power: 5, comp: 4, taper: 3 }[ph.key]!;
    const wo: Workout[] = [];

    if (ph.key === "taper") {
      wo.push(W(n, 0, "Primer: Strength", "strength", "Stay sharp without fatigue.", 40, W_LO, [
        b("a", "back-squat", 3, 3, pct("back-squat", 0.7), 150),
        b("b", "db-push-press", 3, 5, prog(), 90),
        b("c", "emom", 1, undefined, undefined, 0, { durationS: 480, note: "8-min EMOM, easy: odd 5 DB hang cleans, even 8 burpees." }),
      ], C_LO));
      wo.push(W(n, 1, "Primer: Engine", "engine", "Short, sharp, then rest.", 35, W_COND, [
        b("a", "row", 4, undefined, zone(4, "Hard but controlled"), 90, { distanceM: 250 }),
        b("b", "double-under", 3, 30, BW, 45),
      ], C_COND));
      if (eventDow > 2) wo.push(W(n, Math.min(3, eventDow - 1), "Shakeout + Mobility", "recovery", "Move, loosen up, visualize the events.", 25, ["5 min easy bike"], [
        b("a", "mobility-flow", 1, undefined, undefined, 0, { durationS: 900 }),
      ], ["Go to bed early"]));
      wo.push(W(n, eventDow, "COMPETITION DAY", "race", "Warm up early, eat between events, pace event one at 85%.", 240,
        ["Arrive early, check the movement standards", "15-min warm-up per event", "Eat and drink between events"],
        [b("a", "metcon-for-time", 1, undefined, undefined, 0, { note: "Log your best event time (and placings in notes)." })],
        ["Walk, eat, hydrate", "Write down what to train next"], { challenge: "Compete. The clock and the judges decide." }));
      out.push({ n, phase: ph.key, type, focus: "Competition week: less volume, same intensity.", workouts: wo.filter((w) => w.day < eventDow || w.type === "race") });
      continue;
    }

    wo.push(W(n, 0, type === "test" ? "Benchmark: Strength" : "Strength A: Squat + Press", type === "test" ? "test" : "strength",
      type === "test" ? "Find your starting numbers. Stop with 2 reps left." : "Build the legs and pressing strength competitions demand.", 65, W_LO,
      type === "test"
        ? [b("a", "back-squat", 1, 5, rpe(8), 210), b("b", "db-push-press", 1, 8, rpe(8), 150), b("c", "pull-up", 1, "max", BW, 120), metcon("d", n, 0)]
        : [
            b("a", "back-squat", dl(sets, type), reps, pct("back-squat", type === "deload" ? 0.65 : sqP), 180, { rir: 2 }),
            b("b", "db-push-press", dl(4, type), ph.key === "base" ? 8 : 6, prog(), 120),
            b("c1", "bulgarian-split-squat", dl(3, type), 8, prog(), 0, { group: "acc", perSide: true }),
            b("c2", "toes-to-bar", dl(3, type), ph.key === "base" ? 8 : 12, BW, 75, { group: "acc" }),
            metcon("d", n, 0, type === "deload" ? 0.6 : 1),
          ], C_LO, { progression: PROG }));

    wo.push(W(n, 1, "Engine + Gymnastics", "engine", "Aerobic power intervals and pulling/pressing skill work.", 60, W_COND, [
      b("a", "emom", 1, undefined, undefined, 0, { durationS: 600, note: "10-min EMOM skill: odd 3–5 strict chest-to-bar (or bar muscle-up practice), even 5–8 handstand push-ups (or pike)." }),
      b("b", "row", dl(ph.key === "base" ? 5 : 6, type), undefined, zone(4, "Hard, repeatable"), 90, { distanceM: 500 }),
      b("c", "double-under", dl(4, type), ph.key === "base" ? 40 : 60, BW, 45, { note: "Single-unders × 3 if double-unders aren't there yet." }),
    ], C_COND));

    wo.push(W(n, 2, "Power", "strength", "Explosive hips: fast dumbbell lifts, jumps and sprints.", 60, W_POWER, [
      b("a", "db-hang-clean", dl(5, type), ph.key === "power" ? 3 : 5, prog("Start 2 × 45 lb"), 90, { note: "Fast and crisp. Stop the set if speed drops." }),
      b("b", "db-snatch", dl(4, type), ph.key === "power" ? 3 : 5, prog("Start 50 lb"), 90, { perSide: true }),
      b("c", "box-jump", dl(4, type), 5, BW, 60, { note: "Max height, step down." }),
      b("d", "sprint-40", dl(ph.key === "power" ? 6 : 4, type), undefined, undefined, 120, { distanceM: 37 }),
      ...(ph.key === "base" ? [] : [metcon("e", n, 2, 0.7)]),
    ], C_LO));

    wo.push(W(n, 3, "Aerobic + Core", "engine", "Easy engine work that speeds up recovery between hard days.", 50, ["5 min easy"], [
      b("a", "bike-erg", 1, undefined, zone(2, "Conversational"), 0, { durationS: 15 * 60 }),
      b("b", "skierg", 1, undefined, zone(2), 0, { durationS: 10 * 60 }),
      b("c1", "hanging-leg-raise", 3, 10, BW, 0, { group: "core" }),
      b("c2", "side-plank", 3, undefined, BW, 45, { group: "core", durationS: 40 }),
    ], C_COND, { optional: type === "deload" }));

    wo.push(W(n, 4, "Strength B: Pull + Push", "strength", "Deadlift and bench strength, then a competition-style finisher.", 65, W_UP, [
      b("a", "deadlift", dl(sets, type), reps, pct("deadlift", type === "deload" ? 0.65 : sqP), 180, { rir: 2 }),
      b("b", "bench-press", dl(4, type), reps + 2, pct("bench-press", type === "deload" ? 0.65 : sqP - 0.05), 150),
      b("c", "weighted-pull-up", dl(4, type), 5, prog(), 120),
      metcon("d", n, 4, type === "deload" ? 0.6 : 1),
    ], C_UP, { progression: PROG }));

    wo.push(W(n, 5, ph.key === "comp" ? "Competition Simulation" : "Saturday Chipper", "arena",
      ph.key === "comp" ? "Two events with 30 min between, like a competition day." : "Longer conditioning: learn to pace.", ph.key === "comp" ? 75 : 50, W_COND, [
        metcon("a", n, 1, ph.key === "comp" ? 1 : 1.2),
        ...(ph.key === "comp" ? [metcon("b", n, 3)] : []),
      ], C_COND, { challenge: type === "test" ? "Benchmark: log this time. You'll redo it in Competition Prep." : undefined }));

    out.push({
      n, phase: ph.key, type,
      focus: type === "test" ? "Week 1: benchmarks." : type === "deload" ? "Deload: less volume, keep the skills." : ph.goal,
      workouts: wo,
    });
  }
  return {
    format: "arc-program/1", name: "ARC Athlete: Strength & Power", kind: "competition",
    description: `${weeks}-week strength, power and conditioning program for CrossFit-style competitions.`,
    author: "Coach (Claude)", phases, weeks: out, raceDate: eventDate, raceName: eventDate ? "Competition" : undefined,
  };
}

// ---------------------------------------------------------------- SHREDDED (beach body)

export function buildShred(weeks: number, eventDate?: string): ProgramDefinition {
  const flex = split(weeks - 4, [{ key: "build", weight: 0.5, min: 2 }, { key: "cut", weight: 0.5, min: 2 }]);
  const ranges = [
    { key: "build", n: flex.build, name: "Build", sub: "Muscle", goal: "Add muscle where it shows: chest, shoulders, back, arms.", color: "#3AA0FF" },
    { key: "cut", n: flex.cut, name: "Cut", sub: "Strip fat", goal: "Keep the weights heavy, add finishers, eat in a deficit.", color: "#FF5A1F" },
    { key: "peak", n: 3, name: "Peak", sub: "Detail", goal: "Higher reps, supersets, maximum definition.", color: "#FFB020" },
    { key: "beach", n: 1, name: "Beach Week", sub: "Show", goal: "Lighter pump sessions. Look and feel your best.", color: "#D4FF3A" },
  ];
  const phases: Phase[] = [];
  let s = 1;
  for (const r of ranges) { phases.push({ key: r.key, name: r.name, subtitle: r.sub, weeks: [s, s + r.n - 1], goal: r.goal, color: r.color }); s += r.n; }
  const phaseOf = (n: number) => phases.find((p) => n >= p.weeks[0] && n <= p.weeks[1])!;
  const eventDow = eventDate ? (new Date(eventDate + "T12:00:00Z").getUTCDay() + 6) % 7 : 5;
  const out: Week[] = [];

  for (let n = 1; n <= weeks; n++) {
    const ph = phaseOf(n);
    const type: WeekType = ph.key === "beach" ? "taper" : (ph.key === "build" || ph.key === "cut") && n % 4 === 0 ? "deload" : "build";
    const r = ph.key === "build" ? "8-10" : ph.key === "cut" ? "8-12" : "12-15";
    const finisher = ph.key === "cut" || ph.key === "peak";
    const fin = (id: string, note: string) => (finisher ? [b(id, "metcon-amrap", 1, "rounds", undefined, 0, { durationS: 480, note })] : []);
    const wo: Workout[] = [];

    if (ph.key === "beach") {
      const pump = (day: number, title: string, blocks: Block[]) => W(n, day, title, "strength", "Pump, not fatigue. Lighter, higher reps, short rest.", 40, W_UP, blocks, C_UP);
      wo.push(pump(0, "Pump: Chest + Back", [b("a1", "incline-db-press", 3, 15, prog(), 0, { group: "p" }), b("a2", "lat-pulldown", 3, 15, prog(), 45, { group: "p" }), b("b1", "cable-fly", 3, 20, prog(), 0, { group: "q" }), b("b2", "seated-cable-row", 3, 15, prog(), 45, { group: "q" })]));
      wo.push(pump(2, "Pump: Shoulders + Arms", [b("a1", "lateral-raise", 4, 20, prog(), 0, { group: "p" }), b("a2", "face-pull", 3, 20, prog(), 30, { group: "p" }), b("b1", "ez-curl", 3, 15, prog(), 0, { group: "q" }), b("b2", "triceps-pushdown", 3, 15, prog(), 30, { group: "q" })]));
      if (eventDow > 3) wo.push(pump(Math.min(4, eventDow - 1), "Pump: Full Body (light)", [b("a", "push-up", 3, 15, BW, 45), b("b", "pull-up", 3, 8, BW, 45), b("c", "cable-crunch", 3, 15, prog(), 30)]));
      wo.push(W(n, eventDow, "BEACH DAY", "recovery", "Walk, eat normally, drink water. You earned it.", 15, ["Morning walk"], [b("a", "mobility-flow", 1, undefined, undefined, 0, { durationS: 600, note: "Light pump: 2 × 15 push-ups and band pull-aparts before photos." })], ["Enjoy it"], { challenge: "Progress photos: same spot, same light as Week 1." }));
      out.push({ n, phase: ph.key, type, focus: "Beach week: lighter sessions, normal food and water. No crash dieting.", workouts: wo.filter((w) => w.day < eventDow || w.title === "BEACH DAY") });
      continue;
    }

    wo.push(W(n, 0, "Push: Chest + Triceps", "strength", "Fuller chest and bigger triceps.", 55, W_UP, [
      b("a", "bench-press", dl(4, type), ph.key === "build" ? 6 : 8, pct("bench-press", type === "deload" ? 0.6 : ph.key === "build" ? 0.75 : 0.72), 150),
      b("b", "incline-db-press", dl(4, type), r, prog(), 90),
      b("c", "cable-fly", dl(3, type), "12-15", prog(), 60),
      b("d1", "dip", dl(3, type), "8-12", BW, 0, { group: "tri" }),
      b("d2", "overhead-triceps-extension", dl(3, type), "10-12", prog(), 60, { group: "tri" }),
      ...fin("e", "8-min AMRAP: 10 push-ups, 10 cal bike, 10 sit-ups."),
    ], C_UP, { progression: PROG }));
    wo.push(W(n, 1, "Pull: Back + Biceps", "strength", "A wide, thick back and peaked biceps.", 55, W_UP, [
      b("a", "weighted-pull-up", dl(4, type), ph.key === "build" ? 6 : 8, prog("+10–25 lb"), 120),
      b("b", "chest-supported-row", dl(4, type), r, prog(), 90),
      b("c", "lat-pulldown", dl(3, type), "10-12", prog(), 75),
      b("d1", "incline-db-curl", dl(3, type), "10-12", prog(), 0, { group: "bi" }),
      b("d2", "hammer-curl", dl(3, type), "10-12", prog(), 60, { group: "bi" }),
      b("e", "shrug", dl(2, type), 15, prog(), 45),
    ], C_UP, { progression: PROG }));
    wo.push(W(n, 2, "Legs: Quads + Glutes", "strength", "Athletic legs that match the upper body.", 60, W_LO, [
      b("a", "back-squat", dl(4, type), ph.key === "build" ? 6 : 8, pct("back-squat", type === "deload" ? 0.6 : 0.72), 150),
      b("b", "hack-squat", dl(3, type), r, prog(), 90),
      b("c", "romanian-deadlift", dl(3, type), "8-10", prog(), 90),
      b("d1", "leg-extension", dl(3, type), "12-15", prog(), 0, { group: "l" }),
      b("d2", "calf-raise", dl(3, type), "12-15", prog(), 60, { group: "l" }),
      ...fin("e", "8-min AMRAP: 10 KB swings, 10 goblet squats, 200 m run."),
    ], C_LO, { progression: PROG }));
    wo.push(W(n, 3, "Shoulders + Arms", "strength", "Capped delts and full sleeves: the beach-body day.", 55, W_UP, [
      b("a", "arnold-press", dl(4, type), "8-10", prog(), 90),
      b("b1", "lateral-raise", dl(4, type), "12-15", prog(), 0, { group: "d" }),
      b("b2", "rear-delt-fly", dl(3, type), 15, prog(), 45, { group: "d" }),
      b("c1", "preacher-curl", dl(3, type), "10-12", prog(), 0, { group: "a" }),
      b("c2", "skull-crusher", dl(3, type), "10-12", prog(), 60, { group: "a" }),
      b("d1", "cable-curl", dl(2, type), 15, prog(), 0, { group: "a2", note: "Last set: drop the weight and go again." }),
      b("d2", "triceps-pushdown", dl(2, type), 15, prog(), 45, { group: "a2" }),
    ], C_UP, { progression: PROG }));
    wo.push(W(n, 4, "Lower + Abs", "strength", "Posterior chain and a visible six-pack.", 55, W_LO, [
      b("a", "deadlift", dl(3, type), 5, pct("deadlift", type === "deload" ? 0.6 : 0.75), 180),
      b("b", "bulgarian-split-squat", dl(3, type), 10, prog(), 75, { perSide: true }),
      b("c", "leg-curl", dl(3, type), "10-12", prog(), 60),
      b("d1", "hanging-leg-raise", dl(4, type), "10-15", BW, 0, { group: "abs" }),
      b("d2", "cable-crunch", dl(4, type), "12-15", prog(), 0, { group: "abs" }),
      b("d3", "side-plank", dl(3, type), undefined, BW, 45, { group: "abs", durationS: 40, perSide: true }),
    ], C_LO, { progression: PROG }));
    wo.push(W(n, 5, "Conditioning", "engine", "Burn fat, keep the engine. Hard intervals, then easy.", 40, W_COND, [
      b("a", "bike-erg", dl(ph.key === "build" ? 8 : 10, type), undefined, zone(5, "20 s all-out"), 40, { durationS: 20, note: "20 s hard / 40 s easy." }),
      b("b", "incline-walk", 1, undefined, zone(2), 0, { durationS: 20 * 60, note: "12% incline, 3.0–3.5 mph." }),
    ], C_COND, { notes: ["Daily target all program: 10,000 steps."] }));

    out.push({ n, phase: ph.key, type, focus: type === "deload" ? "Deload: same exercises, fewer sets. Keep the diet tight." : ph.goal, workouts: wo });
  }
  return {
    format: "arc-program/1", name: "ARC Shredded: Beach Body", kind: "hypertrophy",
    description: `${weeks}-week muscle-building and fat-loss program with a peak week.`,
    author: "Coach (Claude)", phases, weeks: out, raceDate: eventDate, raceName: eventDate ? "Beach day" : undefined,
  };
}

// ---------------------------------------------------------------- REFORMER PILATES

export function buildPilates(): ProgramDefinition {
  const phases: Phase[] = [
    { key: "foundation", name: "Foundation", subtitle: "Control", weeks: [1, 3], goal: "Learn the springs, breathing and neutral spine.", color: "#3AA0FF" },
    { key: "build", name: "Build", subtitle: "Strength", weeks: [4, 6], goal: "More reps, harder variations, longer holds.", color: "#35D07F" },
    { key: "flow", name: "Flow", subtitle: "Full class", weeks: [7, 8], goal: "Flowing classes with advanced moves like Teaser.", color: "#D4FF3A" },
  ];
  const warm = ["Breathing: 5 slow breaths into the ribs", "Pelvic tilts and imprint 8×", "Shoulder rolls, neck circles", "Footwork as the warm-up (below)"];
  const cool = ["Mermaid stretch both sides", "Child's pose 1 min", "Lie still and breathe for 1 minute"];
  const out: Week[] = [];
  for (let n = 1; n <= 8; n++) {
    const ph = phases.find((p) => n >= p.weeks[0] && n <= p.weeks[1])!;
    const reps = ph.key === "foundation" ? 8 : ph.key === "build" ? 10 : 12;
    const sets = ph.key === "foundation" ? 2 : 3;
    const S = (note: string) => ({ note });
    const wo: Workout[] = [
      W(n, 0, "Legs + Glutes", "strength", "Long, strong legs and glutes with control.", 45, warm, [
        b("a", "reformer-footwork", sets, reps, BW, 20, S("Springs: 3 red (heavy). Heels, toes, open V, wide.")),
        b("b", "reformer-bridge", sets, reps, BW, 30, S("Springs: 2 red. Hold the top 3 s.")),
        b("c", "reformer-feet-in-straps", sets, reps, BW, 30, S("Springs: 1 red + 1 blue. Frogs, circles each way, openings.")),
        b("d", "reformer-scooter", sets, reps, BW, 30, { perSide: true, note: "Springs: 1 red." }),
        b("e", "reformer-side-split", ph.key === "foundation" ? 1 : 2, reps, BW, 30, S("Springs: 1 red. Hold the platform for balance at first.")),
      ], cool),
      W(n, 2, "Core + Back", "strength", "Deep core, strong back, better posture.", 45, warm, [
        b("a", "reformer-hundred", 1, 100, BW, 30, S(ph.key === "foundation" ? "Springs: 1 red + 1 blue. Legs in tabletop." : "Springs: 1 red + 1 blue. Legs extended at 45°.")),
        b("b", "reformer-rowing", sets, reps, BW, 30, S("Springs: 1 blue. Facing back, then facing front.")),
        b("c", "reformer-pulling-straps", sets, reps, BW, 30, S("Springs: 1 red. Long box.")),
        b("d", "reformer-short-box", sets, ph.key === "foundation" ? 6 : 8, BW, 30, S("Springs: 1 red (for stability). Round back, flat back, twist.")),
        b("e", "reformer-chest-expansion", sets, reps, BW, 30, S("Springs: 1 blue.")),
      ], cool),
      W(n, 4, "Full-Body Flow", "strength", "Move from one exercise to the next with no long breaks.", 45, warm, [
        b("a", "reformer-footwork", 1, reps, BW, 0, S("Springs: 3 red.")),
        b("b", "reformer-long-stretch", sets, ph.key === "foundation" ? 5 : 8, BW, 30, S("Springs: 1 red. Plank, up stretch, elephant.")),
        b("c", "reformer-knee-stretch", sets, reps, BW, 30, S("Springs: 1 red + 1 blue. Round, flat, then knees off (Build and Flow).")),
        b("d", "reformer-feet-in-straps", 1, reps, BW, 20, S("Springs: 1 red + 1 blue.")),
        ...(ph.key === "flow" ? [b("e", "reformer-teaser", 3, 5, BW, 45, S("Springs: 1 blue. Bent knees first."))] : [b("e", "reformer-hundred", 1, 100, BW, 0, S("Springs: 1 red + 1 blue."))]),
      ], cool),
      W(n, 5, "Stretch + Mobility (mat)", "recovery", "20 minutes on the mat: hips, spine, shoulders.", 20, ["Breathing 1 min"], [
        b("a", "mobility-flow", 1, undefined, undefined, 0, { durationS: 1200, note: "Cat-cow, spine twist, hip flexor stretch, figure-4, thread the needle, 1 min each." }),
      ], ["Rest"], { optional: true }),
    ];
    out.push({ n, phase: ph.key, type: "build", focus: ph.goal, workouts: wo });
  }
  return {
    format: "arc-program/1", name: "Reformer Pilates: 8 Weeks", kind: "custom",
    description: "Three reformer classes a week plus an optional stretch day. Foundation, Build, Flow.",
    author: "Coach (Claude)", phases, weeks: out,
  };
}


// ---------------------------------------------------------------- HYROX (general, any athlete)

const DIV = {
  men: { push: 335, pull: 227, farmers: 53, bag: 44, ball: 14, label: "Open men" },
  women: { push: 225, pull: 172, farmers: 35, bag: 22, ball: 9, label: "Open women" },
};

export function buildHyrox(weeks: number, eventDate?: string, sex: "male" | "female" | "na" = "na"): ProgramDefinition {
  const d = sex === "female" ? DIV.women : DIV.men;
  const flex = split(weeks - 8, [{ key: "base", weight: 0.45, min: 2 }, { key: "build", weight: 0.55, min: 2 }]);
  const ranges = [
    { key: "base", n: flex.base, name: "Base", sub: "Engine", goal: "Aerobic base, running durability, strength foundation, station technique.", color: "#3AA0FF" },
    { key: "build", n: flex.build, name: "Build", sub: "Strength + Speed", goal: "Faster running, heavier stations, compromised running.", color: "#35D07F" },
    { key: "specific", n: 6, name: "Race Specific", sub: "Simulate", goal: "Race-pace kilometers into race-weight stations. Full simulations.", color: "#FF5A1F" },
    { key: "taper", n: 2, name: "Taper", sub: "Race", goal: "Less volume, same intensity. Race.", color: "#D4FF3A" },
  ];
  const phases: Phase[] = [];
  let st = 1;
  for (const r of ranges) { phases.push({ key: r.key, name: r.name, subtitle: r.sub, weeks: [st, st + r.n - 1], goal: r.goal, color: r.color }); st += r.n; }
  const phaseOf = (n: number) => phases.find((p) => n >= p.weeks[0] && n <= p.weeks[1])!;
  const eventDow = eventDate ? (new Date(eventDate + "T12:00:00Z").getUTCDay() + 6) % 7 : 5;
  const pace = (factor: number, note?: string): Load => ({ type: "pace", basis: "mile", factor, note });
  const station = (id: string, ex: string, race: boolean, sets = 1): Block => {
    switch (ex) {
      case "sled-push": return b(id, ex, sets, undefined, fixed(race ? d.push : Math.round(d.push * 0.8), `${d.label}${race ? " race weight" : " ~80%"} incl. sled`), 60, { distanceM: race ? 50 : 25 });
      case "sled-pull": return b(id, ex, sets, undefined, fixed(race ? d.pull : Math.round(d.pull * 0.8), `${d.label}${race ? " race weight" : " ~80%"} incl. sled`), 60, { distanceM: race ? 50 : 25 });
      case "farmers-carry": return b(id, ex, sets, undefined, fixed(d.farmers, "Per hand"), 60, { distanceM: race ? 200 : 100 });
      case "sandbag-lunge": return b(id, ex, sets, undefined, fixed(d.bag), 60, { distanceM: race ? 100 : 50 });
      case "wall-ball": return b(id, ex, sets, race ? 100 : 30, fixed(d.ball), 60);
      case "burpee-broad-jump": return b(id, ex, sets, undefined, BW, 60, { distanceM: race ? 80 : 40 });
      default: return b(id, ex, sets, undefined, undefined, 60, { distanceM: race ? 1000 : 500 });
    }
  };
  const ORDER = ["skierg", "sled-push", "sled-pull", "burpee-broad-jump", "row", "farmers-carry", "sandbag-lunge", "wall-ball"];
  const out: Week[] = [];
  for (let n = 1; n <= weeks; n++) {
    const ph = phaseOf(n);
    const flexWeek = ph.key === "base" || ph.key === "build";
    const type: WeekType = ph.key === "taper" ? "taper" : n === 1 ? "test" : flexWeek && n % 4 === 0 ? "deload" : "build";
    const raceWeek = n === weeks;
    const wo: Workout[] = [];
    const runMin = Math.min(55, 25 + n * 2);
    if (raceWeek) {
      if (eventDow > 1) wo.push(W(n, 0, "Openers", "run", "Three race-pace kilometers to stay sharp.", 35, W_COND, [b("a", "run-interval", 3, undefined, pace(1.14, "Race pace"), 120, { distanceM: 1000 })], C_COND));
      if (eventDow > 3) wo.push(W(n, 2, "Station Touch", "arena", "Light touch of the sleds and wall balls.", 30, W_COND, [station("a", "sled-push", false), station("b", "wall-ball", false)], C_COND));
      wo.push(W(n, eventDow, "RACE DAY", "race", "Run your own race for the first 4 km, then go hunting.", 90, ["10 min easy jog", "Drills and 2 strides", "Be in the corral 10 min early"], [b("a", "race-hyrox", 1, undefined, undefined, 0, { durationS: 5400, note: "Log your official time." })], ["Walk, eat, hydrate"], { challenge: "The clock is the only judge." }));
      out.push({ n, phase: ph.key, type: "race", focus: "Race week.", workouts: wo });
      continue;
    }
    wo.push(W(n, 0, type === "test" ? "Benchmark: Strength + Mile" : "Strength: Full Body", type === "test" ? "test" : "strength", type === "test" ? "Find your starting numbers: lifts with 2 reps left, and a mile time trial." : "Strength you can carry into the stations.", 60, W_LO,
      type === "test"
        ? [b("a", "back-squat", 1, 5, rpe(8), 180), b("b", "bench-press", 1, 5, rpe(8), 150), b("c", "pull-up", 1, "max", BW, 120), b("d", "mile-time-trial", 1, undefined, undefined, 0, { distanceM: 1609 })]
        : [b("a", "back-squat", dl(4, type), ph.key === "base" ? 6 : 5, pct("back-squat", type === "deload" ? 0.62 : ph.key === "base" ? 0.7 : 0.78), 150),
           b("b", "bench-press", dl(4, type), 6, pct("bench-press", type === "deload" ? 0.62 : 0.72), 120),
           b("c", "db-row", dl(3, type), 10, prog(), 75, { perSide: true }),
           b("d", "walking-lunge", dl(3, type), "10/leg", prog(), 75)], C_LO, { progression: PROG }));
    wo.push(W(n, 1, ph.key === "base" ? "Easy Run + Strides" : "Run Intervals", "run", ph.key === "base" ? "Build the aerobic base." : "Raise the pace you can hold for 1 km.", 50, W_COND,
      ph.key === "base"
        ? [b("a", "easy-run", 1, undefined, zone(2, "Conversational"), 0, { durationS: runMin * 60 }), b("b", "strides", 4, "20 s", undefined, 60)]
        : [b("a", "run-interval", dl(ph.key === "build" ? 6 : 5, type), undefined, pace(ph.key === "build" ? 1.06 : 1.12, ph.key === "build" ? "Faster than race pace" : "Race pace"), 90, { distanceM: ph.key === "build" ? 800 : 1000 })], C_COND));
    wo.push(W(n, 2, "Stations + Strength", "arena", "Race-specific strength: sleds, carries, lunges, wall balls.", 60, W_COND, [
      b("a", "deadlift", dl(3, type), 5, pct("deadlift", type === "deload" ? 0.62 : 0.75), 150),
      station("b", "sled-push", ph.key === "specific", dl(3, type)),
      station("c", "sled-pull", ph.key === "specific", dl(3, type)),
      station("d", "farmers-carry", ph.key === "specific", dl(2, type)),
      station("e", "wall-ball", ph.key === "specific", dl(2, type)),
    ], C_COND));
    wo.push(W(n, 3, "Engine: Ski + Row", "engine", "Machine intervals: engine without the pounding.", 45, W_COND, [
      b("a", "skierg", dl(4, type), undefined, { type: "split", basis: "skierg", offsetS: 5 }, 90, { distanceM: 500 }),
      b("b", "row", dl(4, type), undefined, { type: "split", basis: "row", offsetS: 5 }, 90, { distanceM: 500 }),
      b("c", "bike-erg", 1, undefined, zone(2), 0, { durationS: 600 }),
    ], C_COND, { optional: type === "deload" }));
    const rounds = ph.key === "base" ? 3 : ph.key === "build" ? 4 : ph.key === "taper" ? 3 : n === phases[2].weeks[0] + 3 ? 8 : 6;
    const sat: Block[] = [];
    for (let i = 0; i < rounds; i++) {
      const ex = rounds === 8 ? ORDER[i] : ORDER[(i + n) % ORDER.length];
      sat.push(b(`r${i + 1}`, "run-interval", 1, undefined, pace(1.14, "Race pace"), 0, { distanceM: ph.key === "base" ? 500 : 1000, group: `round${i + 1}` }));
      sat.push({ ...station(`s${i + 1}`, ex, ph.key !== "base"), group: `round${i + 1}`, restS: rounds === 8 ? 0 : 90 });
    }
    wo.push(W(n, 5, rounds === 8 ? "FULL SIMULATION" : "Compromised Running", rounds === 8 ? "race" : "arena", rounds === 8 ? "All 8 runs and stations in race order at race standard." : "Running on tired legs: runs straight into stations.", rounds === 8 ? 90 : 60, W_COND, sat, C_COND));
    wo.push(W(n, 6, "Long Easy Run", "run", "Longest run of the week, easy pace.", runMin + 15, W_COND, [b("a", "long-run", 1, undefined, zone(2), 0, { durationS: (runMin + 10) * 60 })], C_COND, { optional: true }));
    out.push({ n, phase: ph.key, type, focus: type === "test" ? "Week 1: benchmarks." : type === "deload" ? "Deload: less volume." : ph.goal, workouts: wo });
  }
  return {
    format: "arc-program/1", name: "ARC HYROX Prep", kind: "competition",
    description: `${weeks}-week HYROX program (${d.label} standards).`, author: "Coach (Claude)", phases, weeks: out,
    raceDate: eventDate, raceName: eventDate ? "HYROX" : undefined,
  };
}

// ---------------------------------------------------------------- planning (event fitting)

const addDays = (iso: string, d: number) => { const x = new Date(iso + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
const mondayOf = (iso: string) => addDays(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
const weeksBetween = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / (7 * 86400000));

export type Plan = { ok: true; weeks: number; startDate: string; eventDate?: string; message: string } | { ok: false; message: string };

/** Works out the start date and length. Event in the last week; too much time → starts later. */
export function planTemplate(id: TemplateMeta["id"], today: string, opts: { startDate?: string; eventDate?: string }): Plan {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) return { ok: false, message: "Unknown program." };
  if (id === "arc-season") return { ok: true, weeks: 43, startDate: opts.startDate ?? SEASON_START, message: "Your original season." };
  const nextMonday = addDays(mondayOf(today), today === mondayOf(today) ? 0 : 7);
  if (!opts.eventDate || !t.eventLabel) {
    const start = mondayOf(opts.startDate ?? nextMonday);
    return { ok: true, weeks: t.defaultWeeks, startDate: start, message: `${t.defaultWeeks} weeks, starting ${start}.` };
  }
  const eventMon = mondayOf(opts.eventDate);
  let start = mondayOf(opts.startDate ?? nextMonday);
  if (opts.eventDate <= today) return { ok: false, message: "Pick an event date in the future." };
  let weeks = weeksBetween(start, eventMon) + 1;
  if (weeks < t.minWeeks) {
    return { ok: false, message: `That's only ${Math.max(0, weeks)} week${weeks === 1 ? "" : "s"} away. This program needs at least ${t.minWeeks} weeks to do it right: pick an event on or after ${addDays(addDays(start, (t.minWeeks - 1) * 7), (new Date(opts.eventDate + "T12:00:00Z").getUTCDay() + 6) % 7)}, or start the standard version without a date.` };
  }
  let msg = `${weeks} weeks: earlier phases stretched to fit, peak and taper land right before ${opts.eventDate}.`;
  if (weeks > t.maxWeeks) {
    start = addDays(eventMon, -(t.maxWeeks - 1) * 7);
    weeks = t.maxWeeks;
    msg = `Your event is far enough away that the program starts on ${start} (${weeks} weeks). Until then, keep training with your current program.`;
  }
  return { ok: true, weeks, startDate: start, eventDate: opts.eventDate, message: msg };
}

export function buildTemplate(id: TemplateMeta["id"], weeks: number, eventDate?: string, sex: "male" | "female" | "na" = "na"): ProgramDefinition {
  switch (id) {
    case "hyrox": return buildHyrox(weeks, eventDate, sex);
    case "athlete": return buildAthlete(weeks, eventDate);
    case "shred": return buildShred(weeks, eventDate);
    case "pilates": return buildPilates();
    case "arc-season": return buildArcSeason();
  }
}
