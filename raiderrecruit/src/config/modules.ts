/**
 * Development status and planned scope for every module that is not fully
 * built yet. Preview pages render from this file so status stays accurate in
 * one place. Keep it in sync with FEATURE_CHECKLIST.md.
 */
export type DevStatus = "Planned" | "In Development" | "Implemented" | "Tested" | "Blocked";

export interface ModuleDef {
  id: string;
  title: string;
  phase: number;
  status: DevStatus;
  summary: string;
  capabilities: string[];
  /** Approvals, services or data that must exist before launch. */
  requirements?: string[];
  /** Implemented features the athlete or coordinator can use today. */
  availableNow?: { label: string; href: string }[];
}

export const MODULES: Record<string, ModuleDef> = {
  roadmap: {
    id: "roadmap", title: "My Roadmap", phase: 2, status: "Planned",
    summary: "A grade-by-grade recruiting plan that turns each stage into tasks with instructions, examples, deadlines and progress tracking.",
    capabilities: [
      "Task instructions, examples and educational resources for every milestone",
      "Deadlines, automatic reminders and completion status",
      "Required submissions with coordinator approval where needed",
      "Assignments from your recruiting coordinator in one list",
      "Guidance that depends on governing-body rules carries a source link and a verification date",
    ],
    availableNow: [{ label: "What You Need To Do Next on your Overview", href: "/athlete" }, { label: "Complete your profile", href: "/athlete/profile" }],
  },
  "college-finder": {
    id: "college-finder", title: "College Finder", phase: 5, status: "Planned",
    summary: "Search college football programs across every level and get explained recommendations based on your profile and preferences.",
    capabilities: [
      "NCAA Division I FBS and FCS, Division II, Division III, NAIA and junior college programs",
      "Filter by state, distance from Sunnyvale, division, conference, academics, size, tuition and public or private",
      "Official athletic websites, recruiting questionnaires and coaching staff with source links",
      "Last-verified dates on every record so you know how current it is",
      "Recommendations that explain why a school fits — never a guarantee of recruitment",
    ],
    requirements: [
      "A verified college data source and a review process (no fabricated programs or coach contacts)",
      "Coordinator tools to maintain records and verification dates",
    ],
    availableNow: [{ label: "Set your preferred divisions and locations", href: "/athlete/profile#recruiting" }],
  },
  tracker: {
    id: "tracker", title: "Recruiting Tracker", phase: 3, status: "In Development",
    summary: "Every school you communicate with, every message, and the next step for each.",
    capabilities: [
      "Add schools, coaches and verified contact information",
      "Log emails, direct messages, calls and visits that happen outside RaiderRecruit",
      "Schedule follow-ups and get reminders when they're due",
      "Questionnaire, camp, visit, interest and offer tracking",
      "Duplicate prevention so you never contact the same program twice by accident",
    ],
  },
  "email-center": {
    id: "email-center", title: "Email Center", phase: 6, status: "In Development",
    summary: "Write professional, individually personalized recruiting emails from templates — then review every one before it is sent.",
    capabilities: [
      "Templates for introductions, follow-ups, film and stat updates, camps, visits, thank-yous and commitments",
      "Variables such as your name, position, measurements, GPA (only if you choose) and Hudl link",
      "One personalized email per coach — never one message with every coach copied",
      "Individual previews, your approval, and optional coordinator approval before sending",
      "Sending limits, duplicate prevention, follow-up reminders and history in your tracker",
    ],
    requirements: [
      "District-approved email infrastructure with delegated authorization (RaiderRecruit will never ask for your email password)",
      "Sandbox/preview mode during development — no real emails are sent until the integration is approved and explicitly enabled",
    ],
  },
  "highlight-lab": {
    id: "highlight-lab", title: "Highlight Lab", phase: 7, status: "Planned",
    summary: "Learn exactly how to build recruiting film that college coaches want to watch, position by position.",
    capabilities: [
      "Position guides: QB, RB, WR, TE, OL, DL, LB, CB, S and specialists",
      "What coaches evaluate at your position and how to pick clips",
      "How to identify yourself in a play, title your film, and when to update it",
      "How to use Hudl and distribute film professionally",
      "Completion checklists, submissions, coordinator feedback and approval tracking",
    ],
    availableNow: [{ label: "Add your Hudl and highlight links", href: "/athlete/profile#recruiting" }],
  },
  social: {
    id: "social", title: "Social Media Center", phase: 7, status: "Planned",
    summary: "Promote yourself professionally without buying exposure packages.",
    capabilities: [
      "Professional bio, highlight, game-day, camp and accomplishment post generators",
      "Coach direct-message, offer and commitment announcement templates",
      "Posting calendar, etiquette, and examples of what not to post",
      "Online safety and recruiting scam education",
      "Template-based copy — no paid AI service required",
    ],
    availableNow: [{ label: "Add your recruiting social accounts", href: "/athlete/profile#recruiting" }],
  },
  "camp-finder": {
    id: "camp-finder", title: "Camp Finder", phase: 8, status: "Planned",
    summary: "Find legitimate college-run prospect camps, prioritizing free opportunities, and track what you attend.",
    capabilities: [
      "Filter by date, location, distance, cost, division, position, class and registration deadline",
      "Official registration links, sources and verification dates on every listing",
      "Pre-camp, during-camp and post-camp checklists",
      "Registration and payment happen only with the official provider — never inside RaiderRecruit",
    ],
    requirements: ["Verified camp listings maintained by the coordinator"],
  },
  calendar: {
    id: "calendar", title: "Recruiting Calendar", phase: 8, status: "Planned",
    summary: "Assignments, camps, visits, testing days and academic deadlines in one calendar.",
    capabilities: ["Month, week and agenda views", "Registration and deadline reminders", "Coordinator-published program events"],
  },
  eligibility: {
    id: "eligibility", title: "Eligibility", phase: 9, status: "Planned",
    summary: "Track the academic steps that keep your college options open.",
    capabilities: [
      "Personal eligibility checklist and counselor check-ins",
      "Requirements linked to official sources with verification dates — never hard-coded rules",
      "Private by default: academic information is visible only to you and authorized staff",
    ],
    availableNow: [{ label: "Record your eligibility progress (private)", href: "/athlete/profile#academic" }],
  },
  resources: {
    id: "resources", title: "Resources", phase: 7, status: "Planned",
    summary: "Recruiting education for athletes and families, free of charge.",
    capabilities: ["Recruiting education modules", "Terminology glossary and FAQs", "Scam prevention guide", "Parent and guardian resources"],
  },

  "admin-pipeline": {
    id: "admin-pipeline", title: "Recruiting Pipeline", phase: 3, status: "In Development",
    summary: "Program-wide view of every athlete's recruiting relationships by stage.",
    capabilities: ["Pipeline by stage, grade and position", "Drill into any athlete's tracker", "Stalled-relationship and overdue follow-up alerts"],
  },
  "admin-assignments": {
    id: "admin-assignments", title: "Assignments", phase: 2, status: "Planned",
    summary: "Assign recruiting tasks with deadlines to the whole team, a class, a position group or one athlete.",
    capabilities: ["Templates from the grade-based roadmap", "Due dates, reminders and required submissions", "Approval workflow and completion tracking"],
  },
  "admin-announcements": {
    id: "admin-announcements", title: "Announcements", phase: 4, status: "Planned",
    summary: "Publish program announcements that appear on athlete dashboards.",
    capabilities: ["Audience targeting", "Scheduling and pinning", "Read tracking"],
  },
  "admin-notifications": {
    id: "admin-notifications", title: "Notification Center", phase: 4, status: "Planned",
    summary: "Send announcements, reminders and assignments to exactly the right athletes.",
    capabilities: [
      "Target all athletes, individuals, classes, position groups, custom groups, or athletes with incomplete work or profiles",
      "Title, message, resource link, optional assignment and deadline, priority",
      "Immediate or scheduled delivery with recipient preview and confirmation",
      "Delivery, read and acknowledgment tracking with retries and no duplicates",
    ],
    requirements: [
      "Scheduled background jobs and delivery records (database)",
      "District-approved email provider and web push keys before any off-app delivery",
    ],
  },
  "admin-colleges": {
    id: "admin-colleges", title: "College Database", phase: 5, status: "Planned",
    summary: "Maintain verified college program records, staff and recruiting contacts.",
    capabilities: ["Source URLs and last-verified dates on every field group", "Bulk import with review", "Coordinator recommendations to individual athletes"],
    requirements: ["Verified data source — no fabricated programs or coach contact information"],
  },
  "admin-email": {
    id: "admin-email", title: "Email Management", phase: 6, status: "In Development",
    summary: "Manage templates, approval rules and sending limits for athlete outreach.",
    capabilities: ["Template library management", "Optional coordinator approval queue", "Sending limits and duplicate rules", "Delivery history where supported"],
    requirements: ["District-approved email infrastructure and delegated authorization"],
  },
  "admin-highlights": {
    id: "admin-highlights", title: "Highlight Reviews", phase: 7, status: "Planned",
    summary: "Review athlete highlight submissions, leave feedback, and approve film.",
    capabilities: ["Submission queue", "Timestamped feedback", "Approval tracking"],
  },
  "admin-camps": {
    id: "admin-camps", title: "Camps", phase: 8, status: "Planned",
    summary: "Curate verified camp listings and see which athletes are attending.",
    capabilities: ["Verified listings with source and date", "Free vs external-expense labeling", "Attendance and follow-up tracking"],
  },
  "admin-resources": {
    id: "admin-resources", title: "Resources", phase: 7, status: "Planned",
    summary: "Create and organize recruiting education for athletes and families.",
    capabilities: ["Resource library", "Educational modules", "Parent resource center"],
  },
  "admin-reports": {
    id: "admin-reports", title: "Reports", phase: 9, status: "Planned",
    summary: "Exportable recruiting reports and printable prospect sheets.",
    capabilities: ["Team prospect sheets", "Printable athlete recruiting cards", "CSV export", "Program recruiting summaries"],
    requirements: ["District approval for any export that includes student data"],
  },
};
