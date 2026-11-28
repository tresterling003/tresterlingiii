import type { Athlete, ProfileSection } from "@/lib/types";

/**
 * Profile completion is computed from a fixed list of key fields. Optional
 * extras (secondary position, test scores, other sports…) are welcome but do
 * not count against the athlete, because many students won't have them yet.
 */
interface KeyField {
  section: ProfileSection;
  key: string;
  label: string;
  filled: (a: Athlete) => boolean;
}

const s = (v: string | null | undefined) => !!v && v.trim().length > 0;
const n = (v: number | null | undefined) => v !== null && v !== undefined;

export const KEY_FIELDS: KeyField[] = [
  { section: "basic", key: "name", label: "Full name", filled: (a) => s(a.basic.firstName) && s(a.basic.lastName) },
  { section: "basic", key: "gradYear", label: "Graduation year", filled: (a) => n(a.basic.gradYear) },
  { section: "basic", key: "primaryPosition", label: "Primary position", filled: (a) => s(a.basic.primaryPosition) },
  { section: "basic", key: "jerseyNumber", label: "Jersey number", filled: (a) => s(a.basic.jerseyNumber) },

  { section: "athletic", key: "height", label: "Height", filled: (a) => n(a.athletic.heightIn) },
  { section: "athletic", key: "weight", label: "Weight", filled: (a) => n(a.athletic.weightLb) },
  { section: "athletic", key: "forty", label: "40-yard dash", filled: (a) => n(a.athletic.forty.value) },
  { section: "athletic", key: "stats", label: "Athletic statistics", filled: (a) => s(a.athletic.stats) },

  { section: "academic", key: "gpa", label: "GPA", filled: (a) => n(a.academic.gpa) },
  { section: "academic", key: "intendedMajor", label: "Intended major", filled: (a) => s(a.academic.intendedMajor) },
  { section: "academic", key: "eligibility", label: "Eligibility progress", filled: (a) => s(a.academic.eligibilityStatus) },

  { section: "recruiting", key: "hudlUrl", label: "Hudl profile", filled: (a) => s(a.recruiting.hudlUrl) },
  { section: "recruiting", key: "highlightUrl", label: "Highlight film", filled: (a) => s(a.recruiting.highlightUrl) },
  { section: "recruiting", key: "goals", label: "Recruiting goals", filled: (a) => s(a.recruiting.goals) },
  { section: "recruiting", key: "divisions", label: "Preferred divisions", filled: (a) => a.recruiting.preferredDivisions.length > 0 },
  { section: "recruiting", key: "travel", label: "Travel preference", filled: (a) => s(a.recruiting.travelPreference) },
];

export interface CompletionReport {
  percent: number;
  filled: number;
  total: number;
  missing: { section: ProfileSection; key: string; label: string }[];
  bySection: Record<ProfileSection, { filled: number; total: number; percent: number }>;
}

export function profileCompletion(a: Athlete): CompletionReport {
  const bySection = {
    basic: { filled: 0, total: 0, percent: 0 },
    athletic: { filled: 0, total: 0, percent: 0 },
    academic: { filled: 0, total: 0, percent: 0 },
    recruiting: { filled: 0, total: 0, percent: 0 },
  } satisfies CompletionReport["bySection"];
  const missing: CompletionReport["missing"] = [];
  let filled = 0;
  for (const f of KEY_FIELDS) {
    const sec = bySection[f.section];
    sec.total++;
    if (f.filled(a)) {
      sec.filled++;
      filled++;
    } else missing.push({ section: f.section, key: f.key, label: f.label });
  }
  for (const sec of Object.values(bySection)) sec.percent = sec.total ? Math.round((sec.filled / sec.total) * 100) : 0;
  return { percent: Math.round((filled / KEY_FIELDS.length) * 100), filled, total: KEY_FIELDS.length, missing, bySection };
}

/** A profile counts as complete for program reporting at 80%+ with onboarding finished. */
export function isProfileComplete(a: Athlete): boolean {
  return a.onboarding.status === "complete" && profileCompletion(a).percent >= 80;
}
