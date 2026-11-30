import { daysBetween } from "@/lib/dates";
import { POSITION_GROUPS, positionGroupOf } from "@/lib/domain";
import type { Athlete, DemoState, GradeLevel, PositionGroup } from "@/lib/types";
import { isProfileComplete, profileCompletion } from "./completion";
import { athleteGrade } from "./stage";
import { trackerSummary } from "./tracker";

export const INACTIVE_AFTER_DAYS = 21;

export function isInactive(a: Athlete, today: string): boolean {
  return daysBetween(a.lastActiveAt.slice(0, 10), today) >= INACTIVE_AFTER_DAYS;
}

export interface AthleteRow {
  athlete: Athlete;
  name: string;
  grade: GradeLevel | null;
  completion: number;
  complete: boolean;
  inactive: boolean;
  daysSinceActive: number;
  summary: ReturnType<typeof trackerSummary>;
}

export function athleteRows(state: DemoState, today: string): AthleteRow[] {
  return state.athletes.map((a) => {
    const contacts = state.contacts.filter((c) => c.athleteId === a.id);
    return {
      athlete: a,
      name: `${a.basic.firstName} ${a.basic.lastName}`.trim() || "Unnamed athlete",
      grade: athleteGrade(a, today),
      completion: profileCompletion(a, today).percent,
      complete: isProfileComplete(a, today),
      inactive: isInactive(a, today),
      daysSinceActive: daysBetween(a.lastActiveAt.slice(0, 10), today),
      summary: trackerSummary(contacts, today),
    };
  });
}

export interface ProgramStats {
  totalAthletes: number;
  byGrade: { grade: GradeLevel; label: string; count: number }[];
  byPosition: { group: PositionGroup; label: string; count: number }[];
  completeProfiles: number;
  missingProfiles: number;
  schoolsContacted: number;
  emailsLogged: number;
  coachResponses: number;
  followUpsDue: number;
  athletesWithInterest: number;
  offers: number;
  commitments: number;
  inactive: number;
  assignmentCompletion: { id: string; title: string; dueOn: string; done: number; eligible: number; percent: number }[];
}

export function programStats(state: DemoState, today: string): ProgramStats {
  const rows = athleteRows(state, today);
  const gradeLabels: Record<GradeLevel, string> = { 9: "Freshmen", 10: "Sophomores", 11: "Juniors", 12: "Seniors" };
  const byGrade = ([12, 11, 10, 9] as GradeLevel[]).map((g) => ({
    grade: g,
    label: gradeLabels[g],
    count: rows.filter((r) => r.grade === g).length,
  }));
  const posCounts = new Map<PositionGroup, number>();
  for (const r of rows) {
    const g = positionGroupOf(r.athlete.basic.primaryPosition);
    if (g) posCounts.set(g, (posCounts.get(g) ?? 0) + 1);
  }
  const byPosition = POSITION_GROUPS.map((p) => ({ group: p.id, label: p.label, count: posCounts.get(p.id) ?? 0 }))
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count);

  const assignmentCompletion = state.assignments.map((as) => {
    const eligible = rows.filter((r) => !as.gradeLevels || (r.grade && as.gradeLevels.includes(r.grade)));
    const done = eligible.filter((r) => as.completedBy.includes(r.athlete.id)).length;
    return { id: as.id, title: as.title, dueOn: as.dueOn, done, eligible: eligible.length, percent: eligible.length ? Math.round((done / eligible.length) * 100) : 0 };
  });

  return {
    totalAthletes: rows.length,
    byGrade,
    byPosition,
    completeProfiles: rows.filter((r) => r.complete).length,
    missingProfiles: rows.filter((r) => r.athlete.onboarding.status !== "complete" || r.completion < 50).length,
    schoolsContacted: rows.reduce((n, r) => n + r.summary.contacted, 0),
    emailsLogged: rows.reduce((n, r) => n + r.summary.emailsLogged, 0),
    coachResponses: rows.reduce((n, r) => n + r.summary.responses, 0),
    followUpsDue: rows.reduce((n, r) => n + r.summary.followUpsDue, 0),
    athletesWithInterest: rows.filter((r) => r.summary.interest > 0).length,
    offers: rows.reduce((n, r) => n + r.summary.offers, 0),
    commitments: rows.filter((r) => r.summary.committed).length,
    inactive: rows.filter((r) => r.inactive).length,
    assignmentCompletion,
  };
}
