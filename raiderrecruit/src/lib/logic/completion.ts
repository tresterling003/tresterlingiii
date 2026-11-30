import type { Athlete, GradeLevel, ProfileSection } from "@/lib/types";
import { athleteGrade } from "./stage";

/**
 * Profile completion counts only what a college coach needs to evaluate you:
 * name, class, position, size, GPA, the levels you'd play at, and film (from
 * sophomore year on). Everything else is optional: it shows as "Optional" in
 * the profile and never lowers the percentage.
 */
interface KeyField {
  section: ProfileSection;
  key: string;
  label: string;
  filled: (a: Athlete) => boolean;
  /** Counts toward the percentage. Default: always. */
  required?: (grade: GradeLevel | null) => boolean;
}

const s = (v: string | null | undefined) => !!v && v.trim().length > 0;
const n = (v: number | null | undefined) => v !== null && v !== undefined;
const never = () => false;

export const KEY_FIELDS: KeyField[] = [
  { section: "basic", key: "name", label: "Full name", filled: (a) => s(a.basic.firstName) && s(a.basic.lastName) },
  { section: "basic", key: "gradYear", label: "Graduation year", filled: (a) => n(a.basic.gradYear) },
  { section: "basic", key: "primaryPosition", label: "Position", filled: (a) => s(a.basic.primaryPosition) },
  { section: "basic", key: "jerseyNumber", label: "Jersey number", filled: (a) => s(a.basic.jerseyNumber), required: never },

  { section: "athletic", key: "height", label: "Height", filled: (a) => n(a.athletic.heightIn) },
  { section: "athletic", key: "weight", label: "Weight", filled: (a) => n(a.athletic.weightLb) },
  { section: "athletic", key: "forty", label: "40-yard dash", filled: (a) => n(a.athletic.forty.value), required: never },
  { section: "athletic", key: "stats", label: "Season stats", filled: (a) => !!a.athletic.seasonStats || s(a.athletic.stats), required: never },

  { section: "academic", key: "gpa", label: "GPA", filled: (a) => n(a.academic.gpa) },
  { section: "academic", key: "intendedMajor", label: "Intended major", filled: (a) => s(a.academic.intendedMajor), required: never },
  { section: "academic", key: "eligibility", label: "Eligibility progress", filled: (a) => s(a.academic.eligibilityStatus), required: never },

  // Freshmen often don't have film yet; from sophomore year on it's the first thing coaches ask for.
  { section: "recruiting", key: "film", label: "Film link", filled: (a) => s(a.recruiting.hudlUrl) || s(a.recruiting.highlightUrl), required: (g) => g !== 9 },
  { section: "recruiting", key: "divisions", label: "Levels you'd play at", filled: (a) => a.recruiting.preferredDivisions.length > 0 },
  { section: "recruiting", key: "goals", label: "Recruiting goals", filled: (a) => s(a.recruiting.goals), required: never },
  { section: "recruiting", key: "travel", label: "How far you'd go", filled: (a) => s(a.recruiting.travelPreference), required: never },
];

export interface CompletionReport {
  percent: number;
  filled: number;
  total: number;
  /** Required items still missing (these lower the percentage). */
  missing: { section: ProfileSection; key: string; label: string }[];
  /** Optional extras not filled in yet (never counted). */
  optionalMissing: { section: ProfileSection; key: string; label: string }[];
  bySection: Record<ProfileSection, { filled: number; total: number; percent: number }>;
}

export function isRequiredField(key: string, a: Athlete, today?: string): boolean {
  const f = KEY_FIELDS.find((x) => x.key === key);
  return !!f && (f.required ? f.required(athleteGrade(a, today)) : true);
}

export function profileCompletion(a: Athlete, today?: string): CompletionReport {
  const grade = athleteGrade(a, today);
  const bySection = {
    basic: { filled: 0, total: 0, percent: 0 },
    athletic: { filled: 0, total: 0, percent: 0 },
    academic: { filled: 0, total: 0, percent: 0 },
    recruiting: { filled: 0, total: 0, percent: 0 },
  } satisfies CompletionReport["bySection"];
  const missing: CompletionReport["missing"] = [];
  const optionalMissing: CompletionReport["optionalMissing"] = [];
  let filled = 0;
  let total = 0;
  for (const f of KEY_FIELDS) {
    const required = f.required ? f.required(grade) : true;
    const ok = f.filled(a);
    if (!required) {
      if (!ok) optionalMissing.push({ section: f.section, key: f.key, label: f.label });
      continue;
    }
    const sec = bySection[f.section];
    sec.total++;
    total++;
    if (ok) {
      sec.filled++;
      filled++;
    } else missing.push({ section: f.section, key: f.key, label: f.label });
  }
  for (const sec of Object.values(bySection)) sec.percent = sec.total ? Math.round((sec.filled / sec.total) * 100) : 100;
  return { percent: total ? Math.round((filled / total) * 100) : 100, filled, total, missing, optionalMissing, bySection };
}

/** A profile counts as complete for program reporting when every required item is in. */
export function isProfileComplete(a: Athlete, today?: string): boolean {
  return a.onboarding.status === "complete" && profileCompletion(a, today).percent === 100;
}
