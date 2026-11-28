import type { GradeLevel, WeeklyGoal } from "@/lib/types";

/**
 * Stage-appropriate weekly goals shown when the coordinator hasn't assigned
 * any. Suggestions only — they carry no progress tracking until Phase 2.
 */
const SUGGESTED: Record<GradeLevel, string[]> = {
  9: ["Check your grades in every class", "Save clips from this week's game or practice", "Set one strength or speed goal for the offseason"],
  10: ["Review your social media for anything unprofessional", "Research two college programs", "Add a new clip to your highlight folder"],
  11: ["Add three programs to your recruiting tracker", "Follow up with any coach you haven't heard from", "Complete one recruiting questionnaire"],
  12: ["Follow up with every active program", "Research financial aid at your top schools", "Update coaches on your latest film or stats"],
};

export function suggestedGoals(grade: GradeLevel | null): string[] {
  return grade ? SUGGESTED[grade] : SUGGESTED[9];
}

export function goalsFor(goals: WeeklyGoal[], athleteId: string): WeeklyGoal[] {
  return goals.filter((g) => g.athleteId === athleteId);
}
