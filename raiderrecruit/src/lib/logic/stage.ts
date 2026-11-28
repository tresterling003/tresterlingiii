import { stageForGrade, type RoadmapStage } from "@/config/roadmap";
import { todayISO } from "@/lib/dates";
import type { Athlete, GradeLevel } from "@/lib/types";

/**
 * The graduating class of the current school year. The school year rolls
 * over on August 1, so in November 2026 the senior class is 2027.
 */
export function seniorClassYear(today: string = todayISO()): number {
  const [y, m] = today.split("-").map(Number);
  return m! >= 8 ? y! + 1 : y!;
}

export function gradeFromGradYear(gradYear: number | null, today: string = todayISO()): GradeLevel | null {
  if (!gradYear) return null;
  const grade = 12 - (gradYear - seniorClassYear(today));
  return grade >= 9 && grade <= 12 ? (grade as GradeLevel) : null;
}

/** Graduation years for current high school students (seniors → freshmen). */
export function gradYearOptions(today: string = todayISO()): number[] {
  const s = seniorClassYear(today);
  return [s, s + 1, s + 2, s + 3];
}

export function athleteGrade(a: Pick<Athlete, "basic">, today?: string): GradeLevel | null {
  return a.basic.gradeLevel ?? gradeFromGradYear(a.basic.gradYear, today);
}

export function athleteStage(a: Pick<Athlete, "basic">, today?: string): RoadmapStage | null {
  return stageForGrade(athleteGrade(a, today));
}

export const GRADE_LABELS: Record<GradeLevel, string> = { 9: "Freshman", 10: "Sophomore", 11: "Junior", 12: "Senior" };

export interface SeasonWindow {
  id: "in_season" | "winter" | "spring" | "summer";
  label: string;
  focus: string;
}

/**
 * General football calendar windows used to tailor reminders. These describe
 * the high school calendar only; they do not encode recruiting contact rules.
 */
export function seasonWindow(today: string = todayISO()): SeasonWindow {
  const m = Number(today.split("-")[1]);
  if (m >= 8 && m <= 11) return { id: "in_season", label: "In season", focus: "Keep film and stats current while you compete." };
  if (m === 12 || m <= 2) return { id: "winter", label: "Winter offseason", focus: "Update highlights, research programs, and plan spring outreach." };
  if (m <= 5) return { id: "spring", label: "Spring", focus: "Get verified measurements and plan summer camps." };
  return { id: "summer", label: "Summer camp season", focus: "Attend the right camps and follow up after each one." };
}
