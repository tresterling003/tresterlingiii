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
  why: z.string().max(400).default("I didn't stop being a competitor when football ended. I just lost the arena. This is the new one."),
  raceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default("2027-09-11"),
  raceName: z.string().max(120).default("HYROX debut (first 2027/28 race, TBD)"),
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
      "bench-press": z.number().nullable().default(285),
      "back-squat": z.number().nullable().default(405),
      deadlift: z.number().nullable().default(null),
      mileS: z.number().nullable().default(510),
      pullupMax: z.number().nullable().default(15),
    })
    .default({}),
  targets: z
    .object({
      weight: z.number().default(203),
      waterOz: z.number().default(100),
      proteinG: z.number().default(190),
      proteinAnchors: z.number().int().default(4),
      steps: z.number().int().default(8000),
      calories: z.string().default("2,400–2,600"),
      sleepH: z.number().default(7.5),
    })
    .default({}),
  units: z.enum(["lb", "kg"]).default("lb"),
});

export type Settings = z.infer<typeof settingsSchema>;

export function readSettings(raw: unknown): Settings {
  const r = settingsSchema.safeParse(raw ?? {});
  return r.success ? r.data : settingsSchema.parse({});
}
