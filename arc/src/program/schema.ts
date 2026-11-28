import { z } from "zod";

const load = z.union([
  z.object({ type: z.literal("pct"), lift: z.string(), pct: z.number().min(0.3).max(1.1) }),
  z.object({ type: z.literal("progress"), startHint: z.string().max(80).optional() }),
  z.object({ type: z.literal("fixed"), lb: z.number().min(0).max(2000), note: z.string().max(120).optional() }),
  z.object({ type: z.literal("bodyweight") }),
  z.object({ type: z.literal("rpe"), rpe: z.number().min(5).max(10), note: z.string().max(200).optional() }),
  z.object({ type: z.literal("pace"), basis: z.literal("mile"), factor: z.number().min(0.8).max(2), note: z.string().max(120).optional() }),
  z.object({ type: z.literal("split"), basis: z.string(), offsetS: z.number().min(-30).max(60) }),
  z.object({ type: z.literal("zone"), zone: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(5)]), note: z.string().max(160).optional() }),
]);

export const blockSchema = z.object({
  id: z.string().min(1).max(20),
  exerciseId: z.string().min(1).max(60),
  label: z.string().max(6).optional(),
  group: z.string().max(20).optional(),
  sets: z.number().int().min(1).max(30),
  reps: z.union([z.number().int().min(1).max(500), z.string().max(20)]).optional(),
  repsPctOfMax: z.object({ exerciseId: z.string(), pct: z.number().min(0.1).max(1) }).optional(),
  durationS: z.number().int().min(5).max(36000).optional(),
  distanceM: z.number().min(1).max(100000).optional(),
  load: load.optional(),
  restS: z.number().int().min(0).max(900).optional(),
  rir: z.number().int().min(0).max(6).optional(),
  tempo: z.string().max(20).optional(),
  note: z.string().max(300).optional(),
  perSide: z.boolean().optional(),
});

export const workoutSchema = z.object({
  key: z.string().min(1).max(40),
  day: z.number().int().min(0).max(6),
  title: z.string().min(1).max(80),
  type: z.enum(["strength", "run", "engine", "arena", "test", "sport", "recovery", "race"]),
  objective: z.string().max(300).default(""),
  durationMin: z.number().int().min(1).max(600),
  location: z.string().max(80).optional(),
  optional: z.boolean().optional(),
  warmup: z.array(z.string().max(200)).max(20).default([]),
  blocks: z.array(blockSchema).min(1).max(40),
  cooldown: z.array(z.string().max(200)).max(20).default([]),
  notes: z.array(z.string().max(400)).max(10).optional(),
  progression: z.string().max(600).optional(),
  challenge: z.string().max(300).optional(),
});

export const programSchema = z.object({
  format: z.literal("arc-program/1"),
  name: z.string().min(1).max(120),
  kind: z.enum(["hybrid", "strength", "hypertrophy", "endurance", "running", "competition", "custom"]),
  description: z.string().max(1000).default(""),
  author: z.string().max(120).optional(),
  phases: z.array(z.object({ key: z.string().max(30), name: z.string().max(60), subtitle: z.string().max(60), weeks: z.tuple([z.number().int(), z.number().int()]), goal: z.string().max(300), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) })).min(1).max(20),
  weeks: z.array(z.object({ n: z.number().int().min(1).max(200), phase: z.string().max(30), type: z.enum(["test", "build", "deload", "taper", "race", "recovery"]), focus: z.string().max(300), workouts: z.array(workoutSchema).max(14) })).min(1).max(200),
  raceDate: z.string().optional(),
  raceName: z.string().max(120).optional(),
});
