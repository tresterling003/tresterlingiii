import type { ContactRecord } from "@/lib/types";

/**
 * Where an athlete goes to actually finish a task.
 *
 * Every "Open", "Next Up" card and Plan row should land on the screen where
 * the work happens (the stats form, the add-school sheet, the profile section
 * in edit mode, a pre-filled email) — never on a list of tasks.
 */
export interface Destination {
  href: string;
  /** Short button label, e.g. "Add stats". */
  cta: string;
}

const RULES: [RegExp, Destination][] = [
  [/social media|post (?:your )?(?:\w+ )?highlights?/i, { href: "/athlete/social", cta: "Social page" }],
  [/season stat|statistics|\bstats\b/i, { href: "/athlete/stats", cta: "Add stats" }],
  [/target list|school list|research (?:college )?programs|add (?:more |a )?schools?|outreach/i, { href: "/athlete/tracker?add=1", cta: "Add a school" }],
  [/follow[- ]?up/i, { href: "/athlete/email?template=follow_up", cta: "Write follow-up" }],
  [/visit/i, { href: "/athlete/email?template=visit_request", cta: "Ask for a visit" }],
  [/contact (?:college )?coach|email (?:a )?coach|introduc/i, { href: "/athlete/email?template=intro", cta: "Introduce yourself" }],
  [/communication|relationship/i, { href: "/athlete/email?compose=1", cta: "Write an email" }],
  [/questionnaire/i, { href: "/athlete/tracker", cta: "Open your schools" }],
  [/hudl|film|highlight/i, { href: "/athlete/profile?edit=recruiting", cta: "Add film" }],
  [/social/i, { href: "/athlete/profile?edit=recruiting", cta: "Add socials" }],
  [/measure|testing|\b40\b|verified|athletic development/i, { href: "/athlete/profile?edit=athletic", cta: "Add numbers" }],
  [/gpa|grade check|grades|academic|transcript|counselor|\bsat\b|\bact\b|application/i, { href: "/athlete/profile?edit=academic", cta: "Update academics" }],
  [/eligib/i, { href: "/athlete/eligibility", cta: "Learn" }],
  [/profile/i, { href: "/athlete/profile", cta: "Finish profile" }],
  [/camp/i, { href: "/athlete/camps", cta: "See camps" }],
  [/offer|commit|signing|evaluate|interest/i, { href: "/athlete/tracker", cta: "Open your schools" }],
  [/division|understand|scholarship|financial aid|learn/i, { href: "/athlete/resources", cta: "Learn" }],
];

/** Pages that only list tasks. A task pointing here is re-routed to where it's done. */
const LIST_PAGES = new Set(["", "/athlete", "/athlete/roadmap", "/athlete/calendar", "/athlete/notifications"]);

/**
 * The best place to complete a task, from its title (and an explicit link if
 * it has a useful one). If the title names a school on the athlete's list,
 * school-specific tasks open that school.
 */
export function destinationFor(title: string, href?: string | null, contacts: Pick<ContactRecord, "id" | "schoolName">[] = []): Destination {
  const school = contacts
    .filter((c) => c.schoolName && title.toLowerCase().includes(c.schoolName.toLowerCase()))
    .sort((a, b) => b.schoolName.length - a.schoolName.length)[0];
  if (school && /follow[- ]?up/i.test(title)) return { href: `/athlete/email?template=follow_up&contact=${school.id}`, cta: "Write follow-up" };
  if (school) return { href: `/athlete/tracker?contact=${school.id}`, cta: "Open school" };

  const rule = RULES.find(([re]) => re.test(title))?.[1];
  const [path = "", section] = (href ?? "").split("#");
  // A rule beats a link to a list page, or a plain link to a page the rule opens more precisely.
  const preferRule = !!rule && (LIST_PAGES.has(path) || path === "/athlete/tracker" || (path === "/athlete/profile" && rule.href.startsWith("/athlete/profile")));
  if (rule && (preferRule || !href)) return rule;
  if (href) return { href: path === "/athlete/profile" && section ? `/athlete/profile?section=${section}` : href, cta: rule?.cta ?? "Open" };
  return { href: "/athlete/roadmap", cta: "Open" };
}
