import { z } from "zod";
import { settingsSchema, type Settings } from "./settings";

/** Everything the onboarding interview collects. Stored per person in users.profile. */
export const LIMITS = [
  { id: "wrist", label: "Wrist" },
  { id: "shoulder", label: "Shoulder" },
  { id: "back", label: "Lower back" },
  { id: "knee", label: "Knee" },
  { id: "ankle", label: "Ankle / Achilles" },
  { id: "tailbone", label: "Tailbone / sitting" },
  { id: "pregnancy", label: "Pregnant or postpartum" },
] as const;

export const EQUIPMENT = [
  { id: "gym", label: "Full gym (machines, cables, racks)" },
  { id: "barbell", label: "Barbell + rack" },
  { id: "dumbbells", label: "Dumbbells" },
  { id: "kettlebells", label: "Kettlebells" },
  { id: "pullup", label: "Pull-up bar" },
  { id: "bench", label: "Bench" },
  { id: "cables", label: "Cables / machines" },
  { id: "rower", label: "Rower" },
  { id: "skierg", label: "SkiErg" },
  { id: "bike", label: "Air bike / bike" },
  { id: "sled", label: "Sled" },
  { id: "treadmill", label: "Treadmill" },
  { id: "reformer", label: "Pilates reformer" },
] as const;

export const GOALS = [
  { id: "lean", label: "Lose fat / get lean", program: "shred" },
  { id: "muscle", label: "Build muscle", program: "shred" },
  { id: "athletic", label: "Strong and explosive (CrossFit-style)", program: "athlete" },
  { id: "hyrox", label: "Race HYROX", program: "hyrox" },
  { id: "pilates", label: "Core, posture and mobility (Pilates)", program: "pilates" },
  { id: "health", label: "Get healthier and consistent", program: "pilates" },
] as const;

export const profileSchema = z.object({
  sex: z.enum(["male", "female", "na"]).default("na"),
  age: z.number().int().min(13).max(90).nullable().default(null),
  heightIn: z.number().min(48).max(90).nullable().default(null),
  weightLb: z.number().min(70).max(500).nullable().default(null),
  goalWeightLb: z.number().min(70).max(500).nullable().default(null),
  goal: z.enum(["lean", "muscle", "athletic", "hyrox", "pilates", "health"]).default("health"),
  experience: z.enum(["new", "returning", "experienced", "athlete"]).default("returning"),
  background: z.string().max(400).default(""),
  limits: z.array(z.enum(["wrist", "shoulder", "back", "knee", "ankle", "tailbone", "pregnancy"])).default([]),
  limitsNote: z.string().max(400).default(""),
  daysPerWeek: z.number().int().min(2).max(6).default(4),
  sessionMin: z.number().int().min(20).max(90).default(45),
  trainingTime: z.string().regex(/^\d{1,2}:\d{2}$/).default("17:30"),
  equipment: z.array(z.string().max(20)).default(["gym"]),
  benchmarks: z
    .object({
      mileS: z.number().min(240).max(1800).nullable().default(null),
      pushups: z.number().int().min(0).max(200).nullable().default(null),
      pullups: z.number().int().min(0).max(80).nullable().default(null),
      bench: z.number().min(0).max(800).nullable().default(null),
      squat: z.number().min(0).max(1000).nullable().default(null),
      deadlift: z.number().min(0).max(1100).nullable().default(null),
    })
    .default({}),
  tracking: z.enum(["none", "protein", "full"]).default("none"),
  waterNowOz: z.number().min(0).max(300).nullable().default(null),
  diet: z.string().max(300).default(""),
  level: z.number().int().min(1).max(5).default(3),
  why: z.string().max(400).default(""),
  eventName: z.string().max(120).default(""),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
});

export type Profile = z.infer<typeof profileSchema>;

export function readProfile(raw: unknown): Profile {
  const r = profileSchema.safeParse(raw ?? {});
  return r.success ? r.data : profileSchema.parse({});
}

const round = (x: number, to: number) => Math.round(x / to) * to;

/** Calorie, protein and water targets from the profile (Mifflin-St Jeor, activity by training days). */
export function targetsFor(p: Profile) {
  const w = p.weightLb ?? (p.sex === "female" ? 150 : 185);
  const kg = w * 0.4536;
  const cm = (p.heightIn ?? (p.sex === "female" ? 64 : 70)) * 2.54;
  const age = p.age ?? 30;
  const bmr = 10 * kg + 6.25 * cm - 5 * age + (p.sex === "male" ? 5 : p.sex === "female" ? -161 : -78);
  const tdee = bmr * Math.min(1.75, 1.35 + 0.06 * p.daysPerWeek);
  const losing = p.goal === "lean" || (p.goalWeightLb !== null && p.goalWeightLb < w - 3);
  const gaining = p.goal === "muscle" && !(p.goalWeightLb !== null && p.goalWeightLb < w);
  const kcal = tdee + (p.limits.includes("pregnancy") ? 0 : losing ? -450 : gaining ? 200 : 0);
  const goalW = p.goalWeightLb ?? w;
  const perLb = p.goal === "pilates" || p.goal === "health" ? 0.7 : 0.9;
  const protein = round(goalW * perLb, 5);
  return {
    weight: goalW,
    calories: `${round(kcal - 100, 50).toLocaleString()}–${round(kcal + 100, 50).toLocaleString()}`,
    proteinG: protein,
    proteinAnchors: protein >= 150 ? 4 : 3,
    waterOz: Math.max(64, round(w * 0.5 + 20, 4)),
    steps: p.goal === "lean" ? 10000 : 8000,
    sleepH: 7.5,
  };
}

/** Settings for a newly onboarded person, built from their answers. */
export function settingsFor(p: Profile, name: string): Settings {
  const why =
    p.why.trim() ||
    ({
      lean: "I want to see the work in the mirror.",
      muscle: "I want to build a body I'm proud of.",
      athletic: "I want to be strong, fast and ready for anything.",
      hyrox: "I want to cross that finish line faster than I thought I could.",
      pilates: "I want to feel strong, long and calm in my own body.",
      health: "I want to feel better every week, for years.",
    } as const)[p.goal];
  const hour = Number(p.trainingTime.split(":")[0]);
  return settingsSchema.parse({
    level: p.level,
    why,
    raceDate: p.eventDate,
    raceName: p.eventDate ? p.eventName || "My event" : "",
    trainingTime: p.trainingTime,
    reminders: { morning: hour < 7 ? "05:00" : "07:00", nightBefore: "20:00", quietStart: "21:30", quietEnd: hour < 7 ? "05:00" : "06:30" },
    estimates: {
      "bench-press": p.benchmarks.bench, "back-squat": p.benchmarks.squat, deadlift: p.benchmarks.deadlift,
      mileS: p.benchmarks.mileS, pullupMax: p.benchmarks.pullups,
    },
    targets: targetsFor(p),
  });
}

export function recommendedPrograms(p: Profile): string[] {
  const first = GOALS.find((g) => g.id === p.goal)?.program ?? "pilates";
  const all = ["hyrox", "athlete", "shred", "pilates"];
  if (!p.equipment.includes("reformer")) all.splice(all.indexOf("pilates"), 1), all.push("pilates");
  return [first, ...all.filter((x) => x !== first)];
}
