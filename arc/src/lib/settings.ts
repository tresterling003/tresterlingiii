import { z } from "zod";

export const LEVELS = [
  { n: 1, name: "Supportive", blurb: "Encouraging. Reminds, never pushes." },
  { n: 2, name: "Standard", blurb: "Clear reminders and honest progress notes." },
  { n: 3, name: "Competitive", blurb: "Frames everything against your numbers and your race." },
  { n: 4, name: "Tough Love", blurb: "Direct. Calls out excuses with your own data." },
  { n: 5, name: "Drill Sergeant", blurb: "Relentless. Every skip gets challenged. Still respects real recovery." },
] as const;

export const settingsSchema = z.object({
  level: z.number().int().min(1).max(5).default(4),
  why: z.string().max(400).default("I want to feel better every week, for years."),
  raceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  raceName: z.string().max(160).default(""),
  trainingTime: z.string().regex(/^\d{1,2}:\d{2}$/).default("15:15"),
  reminders: z
    .object({
      enabled: z.boolean().default(true),
      nightBefore: z.string().regex(/^\d{1,2}:\d{2}$/).default("20:00"),
      morning: z.string().regex(/^\d{1,2}:\d{2}$/).default("04:00"),
      escalate: z.boolean().default(true),
      maxPerDay: z.number().int().min(1).max(20).default(10),
      quietStart: z.string().regex(/^\d{1,2}:\d{2}$/).default("21:30"),
      quietEnd: z.string().regex(/^\d{1,2}:\d{2}$/).default("04:00"),
      pausedUntil: z.string().nullable().default(null),
      water: z.boolean().default(true),
    })
    .default({}),
  estimates: z
    .object({
      "bench-press": z.number().nullable().default(null),
      "back-squat": z.number().nullable().default(null),
      deadlift: z.number().nullable().default(null),
      mileS: z.number().nullable().default(null),
      pullupMax: z.number().nullable().default(null),
    })
    .default({}),
  targets: z
    .object({
      weight: z.number().default(180),
      waterOz: z.number().default(100),
      proteinG: z.number().default(150),
      proteinAnchors: z.number().int().default(4),
      steps: z.number().int().default(8000),
      calories: z.string().default("2,000–2,400"),
      sleepH: z.number().default(7.5),
    })
    .default({}),
  units: z.enum(["lb", "kg"]).default("lb"),
  // Exercises replaced across the whole program: planned exercise id → replacement id.
  swaps: z.record(z.string()).default({}),
});

export type Settings = z.infer<typeof settingsSchema>;

export function readSettings(raw: unknown): Settings {
  const r = settingsSchema.safeParse(raw ?? {});
  return r.success ? r.data : settingsSchema.parse({});
}
