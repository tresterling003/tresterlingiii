import type { GradeLevel } from "@/lib/types";

/**
 * Grade-based roadmap milestones.
 *
 * These are program guidance, not governing-body rules. Any future task whose
 * guidance depends on NCAA / NAIA / NJCAA rules must carry a source URL and a
 * verification date and be editable by the coordinator (Phase 2 data model:
 * roadmap_tasks.source_url, roadmap_tasks.source_verified_on).
 */
/** Facts in the player's own data that complete a milestone automatically. */
export type AutoCheck =
  | "divisions" | "eligibility" | "film" | "highlight" | "profile" | "verified"
  | "schools3" | "targetList" | "emailed1" | "emailed10" | "followedUp" | "camp" | "replied" | "visit";

export interface Milestone {
  id: string;
  title: string;
  /** Optional milestones are worth doing but don't count toward the plan percentage. */
  optional?: boolean;
  /** Two or three plain steps, shown when the row is opened. */
  steps: string[];
  /** Checks itself off when the player's data shows it's done. */
  auto?: AutoCheck;
  /** Shows a ready-made post to copy when the row is opened. */
  caption?: "highlight";
}

export interface RoadmapStage {
  grade: GradeLevel;
  classLabel: string;
  name: string;
  summary: string;
  milestones: Milestone[];
}

export const ROADMAP: RoadmapStage[] = [
  {
    grade: 9,
    classLabel: "Freshman",
    name: "Build the Foundation",
    summary: "Learn how recruiting works, build strong academic habits, and start collecting film.",
    milestones: [
      { id: "fr-understand", title: "Understand college recruiting", steps: ["Read the recruiting guides in Resources.", "Ask your coach what it takes to play in college."] },
      { id: "fr-academics", title: "Develop academic habits", steps: ["Every class counts toward your college GPA, starting now.", "Add your GPA to your profile and keep it updated."] },
      { id: "fr-eligibility", title: "Understand eligibility requirements", auto: "eligibility", steps: ["Open the Eligibility page and read the official sites.", "Ask your counselor which of your classes count as core courses.", "Set your eligibility progress in your profile."] },
      { id: "fr-film", title: "Begin collecting film", auto: "film", steps: ["Save your best plays from games and practice on Hudl.", "Add your Hudl link to your profile."] },
      { id: "fr-post", title: "Post your highlights on social media", optional: true, caption: "highlight", steps: ["Copy the caption below.", "Post your best plays on X or Instagram with it."] },
      { id: "fr-development", title: "Establish athletic development goals", optional: true, steps: ["Pick one speed goal and one strength goal for the offseason.", "Add your 40 time to your profile when you have one."] },
      { id: "fr-divisions", title: "Learn about college football divisions", optional: true, auto: "divisions", steps: ["Read the divisions guide in Resources.", "Pick every level you'd play at in your profile."] },
    ],
  },
  {
    grade: 10,
    classLabel: "Sophomore",
    name: "Build Your Presence",
    summary: "Create your recruiting profile, clean up social media, and get verified measurements.",
    milestones: [
      { id: "so-profile", title: "Create a recruiting profile", auto: "profile", steps: ["Fill in everything your profile marks as required.", "Optional items help, but you can add them later."] },
      { id: "so-highlights", title: "Create position-specific highlights", auto: "highlight", steps: ["Put your best 3 to 5 plays first. Keep it 3 to 5 minutes.", "Add the link in Highlight Lab and ask Coach to review it."] },
      { id: "so-research", title: "Research college programs", auto: "schools3", steps: ["Browse Coach's list in College Finder.", "Add at least 3 schools you'd be excited to play for."] },
      { id: "so-communication", title: "Learn professional communication", auto: "emailed1", steps: ["Use the Email tab: it writes the email for you.", "Send your first introduction to a coach on your list."] },
      { id: "so-post", title: "Post your highlights on social media", caption: "highlight", steps: ["Copy the caption below. It has your film link.", "Post it on X and Instagram, then pin it to your profile."] },
      { id: "so-social", title: "Establish professional social media", optional: true, steps: ["Remove anything you wouldn't want a coach to see.", "Use a clear photo and your class, position and school in your bio."] },
      { id: "so-measurements", title: "Establish verified athletic measurements", optional: true, auto: "verified", steps: ["Ask Coach when the next testing day is.", "Verified numbers count more than self-reported ones."] },
    ],
  },
  {
    grade: 11,
    classLabel: "Junior",
    name: "Increase Exposure",
    summary: "Build a balanced target list, contact coaches, and attend the right camps.",
    milestones: [
      { id: "jr-target-list", title: "Develop a balanced college target list", auto: "targetList", steps: ["Get to 10 or more schools on your list.", "Mix levels: include at least two divisions."] },
      { id: "jr-contact", title: "Contact college coaches", auto: "emailed10", steps: ["Email every school on your list. The Email tab writes it for you.", "Aim for 10 coaches emailed."] },
      { id: "jr-film", title: "Update highlight films", steps: ["Add your newest plays to the front.", "Send the new link to coaches with a film update email."] },
      { id: "jr-post", title: "Post your highlights on social media", caption: "highlight", steps: ["Copy the caption below. It has your film link.", "Post it on X and Instagram, pin it, and tag the schools you're interested in."] },
      { id: "jr-eligibility", title: "Maintain academic eligibility", steps: ["Keep your GPA up and your profile updated.", "Check the Eligibility page for official steps."] },
      { id: "jr-questionnaires", title: "Complete recruiting questionnaires", optional: true, steps: ["Find the recruiting questionnaire on each school's football website.", "Fill it out, then mention it in your next email."] },
      { id: "jr-camps", title: "Attend appropriate prospect camps", optional: true, auto: "camp", steps: ["Look at the camps Coach posted.", "Mark the ones you're going to. You register on the camp's site."] },
      { id: "jr-relationships", title: "Build relationships with college programs", optional: true, auto: "replied", steps: ["Follow up when a coach writes back.", "Send updates when you have new film, stats or grades."] },
    ],
  },
  {
    grade: 12,
    classLabel: "Senior",
    name: "Secure an Opportunity",
    summary: "Expand outreach, evaluate interest and offers, and navigate commitment and signing.",
    milestones: [
      { id: "sr-outreach", title: "Expand recruiting outreach", auto: "emailed10", steps: ["Get to 20 schools on your list, across more than one level.", "Email every one of them."] },
      { id: "sr-follow-up", title: "Follow up with coaches", auto: "followedUp", steps: ["Follow up two weeks after any email without a reply.", "The app tells you when each follow-up is due."] },
      { id: "sr-post", title: "Post your senior highlights on social media", caption: "highlight", steps: ["Copy the caption below. It has your film link.", "Post it on X and Instagram, pin it, and tag the schools you're interested in."] },
      { id: "sr-aid", title: "Research scholarships and financial aid", steps: ["Open the financial aid links in Resources.", "Talk with your family about what you'll need."] },
      { id: "sr-applications", title: "Complete college applications", steps: ["Apply to the schools showing interest in you.", "Ask your counselor about deadlines and fee waivers."] },
      { id: "sr-evaluate", title: "Evaluate recruiting interest", optional: true, steps: ["Look at which schools write back and how often.", "Ask Coach which ones look serious."] },
      { id: "sr-visits", title: "Schedule college visits", optional: true, auto: "visit", steps: ["Ask schools that show interest about a visit.", "The Email tab has a visit request email."] },
      { id: "sr-offers", title: "Evaluate offers", optional: true, steps: ["Write down what each offer includes.", "Go over every offer with your family and Coach."] },
      { id: "sr-signing", title: "Navigate commitment and signing", optional: true, steps: ["Ask Coach to walk you through signing day.", "Don't sign anything without your family and Coach."] },
    ],
  },
];

export function stageForGrade(grade: GradeLevel | null): RoadmapStage | null {
  return ROADMAP.find((s) => s.grade === grade) ?? null;
}
