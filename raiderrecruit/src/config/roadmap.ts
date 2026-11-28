import type { GradeLevel } from "@/lib/types";

/**
 * Grade-based roadmap milestones.
 *
 * These are program guidance, not governing-body rules. Any future task whose
 * guidance depends on NCAA / NAIA / NJCAA rules must carry a source URL and a
 * verification date and be editable by the coordinator (Phase 2 data model:
 * roadmap_tasks.source_url, roadmap_tasks.source_verified_on).
 */
export interface RoadmapStage {
  grade: GradeLevel;
  classLabel: string;
  name: string;
  summary: string;
  milestones: { id: string; title: string }[];
}

export const ROADMAP: RoadmapStage[] = [
  {
    grade: 9,
    classLabel: "Freshman",
    name: "Build the Foundation",
    summary: "Learn how recruiting works, build strong academic habits, and start collecting film.",
    milestones: [
      { id: "fr-understand", title: "Understand college recruiting" },
      { id: "fr-academics", title: "Develop academic habits" },
      { id: "fr-eligibility", title: "Understand eligibility requirements" },
      { id: "fr-film", title: "Begin collecting film" },
      { id: "fr-development", title: "Establish athletic development goals" },
      { id: "fr-divisions", title: "Learn about college football divisions" },
    ],
  },
  {
    grade: 10,
    classLabel: "Sophomore",
    name: "Build Your Presence",
    summary: "Create your recruiting profile, clean up social media, and get verified measurements.",
    milestones: [
      { id: "so-profile", title: "Create a recruiting profile" },
      { id: "so-social", title: "Establish professional social media" },
      { id: "so-highlights", title: "Create position-specific highlights" },
      { id: "so-research", title: "Research college programs" },
      { id: "so-communication", title: "Learn professional communication" },
      { id: "so-measurements", title: "Establish verified athletic measurements" },
    ],
  },
  {
    grade: 11,
    classLabel: "Junior",
    name: "Increase Exposure",
    summary: "Build a balanced target list, contact coaches, and attend the right camps.",
    milestones: [
      { id: "jr-target-list", title: "Develop a balanced college target list" },
      { id: "jr-contact", title: "Contact college coaches" },
      { id: "jr-questionnaires", title: "Complete recruiting questionnaires" },
      { id: "jr-camps", title: "Attend appropriate prospect camps" },
      { id: "jr-film", title: "Update highlight films" },
      { id: "jr-relationships", title: "Build relationships with college programs" },
      { id: "jr-eligibility", title: "Maintain academic eligibility" },
    ],
  },
  {
    grade: 12,
    classLabel: "Senior",
    name: "Secure an Opportunity",
    summary: "Expand outreach, evaluate interest and offers, and navigate commitment and signing.",
    milestones: [
      { id: "sr-outreach", title: "Expand recruiting outreach" },
      { id: "sr-follow-up", title: "Follow up with coaches" },
      { id: "sr-evaluate", title: "Evaluate recruiting interest" },
      { id: "sr-aid", title: "Research scholarships and financial aid" },
      { id: "sr-visits", title: "Schedule college visits" },
      { id: "sr-applications", title: "Complete college applications" },
      { id: "sr-offers", title: "Evaluate offers" },
      { id: "sr-signing", title: "Navigate commitment and signing" },
    ],
  },
];

export function stageForGrade(grade: GradeLevel | null): RoadmapStage | null {
  return ROADMAP.find((s) => s.grade === grade) ?? null;
}
