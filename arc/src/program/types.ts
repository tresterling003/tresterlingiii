/**
 * Portable program format. A whole program (any goal: strength, hypertrophy, running, HYROX, custom)
 * is one JSON document of this shape. Programs can be generated in code, imported as JSON
 * (for example from a future AI-written program), duplicated, edited and archived.
 */

export type Tracking =
  | "weight_reps" // log weight + reps per set
  | "reps" // bodyweight reps per set
  | "time" // hold or effort duration per set (seconds)
  | "distance_time" // fixed distance, log time (time trials, intervals, stations)
  | "duration" // continuous effort for N minutes (easy runs), optional distance
  | "check"; // just mark done (sport, mobility)

export type Load =
  | { type: "pct"; lift: string; pct: number } // % of estimated 1RM of a lift (exercise id)
  | { type: "progress"; startHint?: string } // double progression from your last session
  | { type: "fixed"; lb: number; note?: string }
  | { type: "bodyweight" }
  | { type: "rpe"; rpe: number; note?: string } // work up to a set at this RPE
  | { type: "pace"; basis: "mile"; factor: number; note?: string } // pace per mile = latest mile TT x factor
  | { type: "split"; basis: string; offsetS: number } // /500m split from a test (ski or row) + offset seconds
  | { type: "zone"; zone: 2 | 3 | 4 | 5; note?: string };

export type Block = {
  id: string; // unique within the workout, e.g. "a", "c1"
  exerciseId: string;
  label?: string; // "A", "B", "C1"...
  group?: string; // blocks sharing a group are a superset / circuit
  sets: number;
  reps?: number | string; // 8 | "8-10" | "max" | "AMRAP"
  repsPctOfMax?: { exerciseId: string; pct: number }; // e.g. pull-up sets at 50% of tested max
  durationS?: number; // for time / duration tracking
  distanceM?: number; // for distance_time tracking
  load?: Load;
  restS?: number;
  rir?: number; // reps in reserve target
  tempo?: string;
  note?: string;
  perSide?: boolean;
  swappedFrom?: string; // set when the person replaced the planned exercise across their program
};

export type WorkoutType = "strength" | "run" | "engine" | "arena" | "test" | "sport" | "recovery" | "race";

export type Workout = {
  key: string; // unique in the program, e.g. "w03d1"
  day: number; // 0 = Monday ... 6 = Sunday
  title: string;
  type: WorkoutType;
  objective: string;
  durationMin: number;
  location?: string;
  optional?: boolean;
  warmup: string[];
  blocks: Block[];
  cooldown: string[];
  notes?: string[];
  progression?: string; // how this session progresses / what results set next
  challenge?: string; // fun element (Arena Days, boss fights)
};

export type WeekType = "test" | "build" | "deload" | "taper" | "race" | "recovery";

export type Week = {
  n: number; // 1-based
  phase: string; // phase key
  type: WeekType;
  focus: string;
  workouts: Workout[];
};

export type Phase = {
  key: string;
  name: string; // "Origin Arc"
  subtitle: string; // "Rebuild"
  weeks: [number, number];
  goal: string;
  color: string; // hex accent for this arc
};

export type ProgramDefinition = {
  format: "arc-program/1";
  name: string;
  kind: "hybrid" | "strength" | "hypertrophy" | "endurance" | "running" | "competition" | "custom";
  description: string;
  author?: string;
  phases: Phase[];
  weeks: Week[];
  raceDate?: string; // ISO date of the target event, if any
  raceName?: string;
};

export type Limitation = "wrist" | "shoulder" | "back" | "knee" | "ankle" | "tailbone" | "pregnancy";

export type Exercise = {
  id: string;
  name: string;
  category: "upper" | "lower" | "core" | "engine" | "run" | "station" | "sport" | "mobility";
  muscles: string[];
  equipment: string[];
  difficulty: "beginner" | "intermediate" | "advanced" | "test";
  tracking: Tracking;
  cues: string[];
  mistakes: string[];
  alternatives: string[]; // exercise ids
  demo?: { source: string; url?: string; note?: string };
  tip?: string; // general coaching tip
  forLimit?: Partial<Record<Limitation, string>>; // shown only to people with that limitation
  personal?: string; // filled in per person at render time
  custom?: boolean;
};
