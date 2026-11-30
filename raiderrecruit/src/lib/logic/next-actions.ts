import { daysBetween, dueLabel, formatDate } from "@/lib/dates";
import type { Assignment, Athlete, Camp, ContactRecord, Deadline, EmailMessage } from "@/lib/types";
import { profileCompletion } from "./completion";
import { destinationFor } from "./destinations";
import { athleteGrade } from "./stage";
import { outreachStatus } from "./outreach";
import { isFollowUpDue } from "./tracker";

export type ActionPriority = "urgent" | "high" | "normal";

export interface NextAction {
  id: string;
  title: string;
  detail: string;
  priority: ActionPriority;
  /** Short label such as "2 days overdue" or "Due in 3 days". */
  timing?: string;
  href: string;
  cta: string;
  category: "profile" | "follow_up" | "assignment" | "deadline" | "camp" | "film" | "outreach" | "measurement" | "email";
  /** Sort key: lower first. */
  sort: number;
}

export interface NextActionInput {
  athlete: Athlete;
  contacts: ContactRecord[];
  assignments: Assignment[];
  deadlines: Deadline[];
  camps: Camp[];
  today: string;
  emails?: EmailMessage[];
  /** Schools on the coach's College Finder list (sends "add schools" there). */
  collegeListSize?: number;
}

const RANK: Record<ActionPriority, number> = { urgent: 0, high: 100, normal: 200 };

/**
 * Builds the athlete's "What You Need To Do Next" list from their real state:
 * profile gaps, overdue follow-ups, assignments, deadlines and camps. Every
 * item explains why it is there and links to where the work happens.
 */
export function nextActions({ athlete, contacts, assignments, deadlines, camps, today, emails = [], collegeListSize = 0 }: NextActionInput): NextAction[] {
  const out: NextAction[] = [];
  const grade = athleteGrade(athlete, today);
  const completion = profileCompletion(athlete, today);

  if (athlete.onboarding.status !== "complete") {
    out.push({
      id: "onboarding",
      title: "Set up your profile",
      detail: "Takes about 2 minutes.",
      priority: "urgent",
      href: "/onboarding",
      cta: "Start",
      category: "profile",
      sort: RANK.urgent,
    });
  }

  // Overdue and due follow-ups with college coaches.
  for (const c of contacts.filter((c) => c.athleteId === athlete.id && isFollowUpDue(c, today))) {
    const overdue = c.followUpOn ? -daysBetween(today, c.followUpOn) : 0;
    out.push({
      id: `follow-${c.id}`,
      title: `Follow up with ${c.schoolName}`,
      detail: `Last contact ${formatDate(c.lastContactedOn)} · ${c.coachName}`,
      priority: overdue > 0 ? "urgent" : "high",
      timing: c.followUpOn ? dueLabel(c.followUpOn, today) : "Due now",
      href: `/athlete/email?template=follow_up&contact=${c.id}`,
      cta: "Write follow-up",
      category: "follow_up",
      sort: (overdue > 0 ? RANK.urgent : RANK.high) - Math.min(overdue, 60),
    });
  }

  // Emails the coordinator returned, and approved emails waiting to be sent.
  const mine = emails.filter((e) => e.athleteId === athlete.id);
  const returned = mine.filter((e) => e.status === "returned");
  if (returned.length) {
    out.push({
      id: "email-returned",
      title: returned.length === 1 ? `Fix your email to ${returned[0]!.to.school}` : `Fix ${returned.length} emails`,
      detail: returned[0]!.reviewNote ? `Coach says: "${returned[0]!.reviewNote}"` : "Your coordinator asked for changes.",
      priority: "urgent",
      href: "/athlete/email?tab=outbox",
      cta: "Fix it",
      category: "email",
      sort: RANK.urgent + 1,
    });
  }
  const ready = mine.filter((e) => e.status === "ready");
  if (ready.length) {
    out.push({
      id: "email-ready",
      title: ready.length === 1 ? `Send your email to ${ready[0]!.to.school}` : `Send ${ready.length} emails`,
      detail: "Approved and ready to go.",
      priority: "high",
      href: "/athlete/email?tab=outbox",
      cta: "Send",
      category: "email",
      sort: RANK.high + 1,
    });
  }

  const myContacts = contacts.filter((c) => c.athleteId === athlete.id);

  // Coordinator assignments not yet complete.
  for (const a of assignments) {
    if (a.completedBy.includes(athlete.id)) continue;
    if (a.gradeLevels && (!grade || !a.gradeLevels.includes(grade))) continue;
    const d = daysBetween(today, a.dueOn);
    if (d > 21) continue;
    out.push({
      id: `assign-${a.id}`,
      title: a.title,
      detail: a.description,
      priority: d < 0 ? "urgent" : d <= 3 ? "high" : "normal",
      timing: dueLabel(a.dueOn, today),
      ...destinationFor(a.title, a.href, myContacts),
      category: "assignment",
      sort: (d < 0 ? RANK.urgent : d <= 3 ? RANK.high : RANK.normal) + d,
    });
  }

  // Film and profile gaps that matter most for exposure.
  if (athlete.onboarding.status === "complete") {
    if (!athlete.recruiting.hudlUrl.trim()) {
      out.push({
        id: "hudl",
        title: "Add your Hudl link",
        detail: "Coaches watch film first.",
        priority: grade && grade >= 11 ? "high" : "normal",
        href: "/athlete/profile?edit=recruiting",
        cta: "Add link",
        category: "film",
        sort: (grade && grade >= 11 ? RANK.high : RANK.normal) + 5,
      });
    }
    if (!athlete.recruiting.highlightUrl.trim() && grade && grade >= 10) {
      out.push({
        id: "highlight",
        title: "Add your highlight film",
        detail: "It's the first thing coaches watch.",
        priority: grade >= 11 ? "high" : "normal",
        href: "/athlete/profile?edit=recruiting",
        cta: "Add film link",
        category: "film",
        sort: (grade >= 11 ? RANK.high : RANK.normal) + 6,
      });
    }
    const unverified = (["forty", "shuttle", "vertical", "broad"] as const).filter(
      (k) => athlete.athletic[k].value !== null && athlete.athletic[k].source !== "verified",
    );
    if (unverified.length && grade && grade >= 10) {
      out.push({
        id: "verify",
        title: "Get your numbers verified",
        detail: `${unverified.length} ${unverified.length === 1 ? "is" : "are"} self-reported. Verified numbers count more.`,
        priority: "normal",
        href: "/athlete/profile?section=athletic",
        cta: "View",
        category: "measurement",
        sort: RANK.normal + 30,
      });
    }
    if (!athlete.athletic.seasonStats && grade && grade >= 10) {
      const m = Number(today.split("-")[1]);
      const inSeason = m >= 8 || m === 1;
      out.push({
        id: "stats",
        title: "Add your season stats",
        detail: "Coaches want numbers.",
        priority: inSeason ? "high" : "normal",
        href: "/athlete/stats",
        cta: "Add stats",
        category: "profile",
        sort: (inSeason ? RANK.high : RANK.normal) + 4,
      });
    }
    // Required profile items (film has its own items above). Coaches need these before an email lands.
    const gaps = completion.missing.filter((m) => m.key !== "film");
    if (gaps.length) {
      const first = gaps.slice(0, 3).map((m) => m.label.toLowerCase());
      out.push({
        id: "profile-gaps",
        title: "Finish your profile",
        detail: `Still needed: ${first.join(", ")}${gaps.length > 3 ? ` +${gaps.length - 3}` : ""}`,
        priority: "high",
        href: `/athlete/profile?edit=${gaps[0]!.section}`,
        cta: "Finish it",
        category: "profile",
        sort: RANK.high + 8,
      });
    }
  }

  // Upcoming deadlines that apply to this athlete.
  for (const d of deadlines) {
    if (d.athleteId && d.athleteId !== athlete.id) continue;
    if (d.gradeLevels && (!grade || !d.gradeLevels.includes(grade))) continue;
    const days = daysBetween(today, d.dueOn);
    if (days < 0 || days > 14) continue;
    if (d.category === "assignment") continue; // assignments are listed above
    out.push({
      id: `deadline-${d.id}`,
      title: d.title,
      detail: formatDate(d.dueOn),
      priority: days <= 3 ? "high" : "normal",
      timing: dueLabel(d.dueOn, today),
      ...destinationFor(d.title, d.href, myContacts),
      category: "deadline",
      sort: (days <= 3 ? RANK.high : RANK.normal) + days,
    });
  }

  // Camp registration windows closing soon.
  for (const c of camps) {
    const days = daysBetween(today, c.registrationDeadline);
    if (days < 0 || days > 14) continue;
    out.push({
      id: `camp-${c.id}`,
      title: `Decide on ${c.name}`,
      detail: `Sign up by ${formatDate(c.registrationDeadline)} · ${c.cost === 0 ? "Free" : `$${c.cost}, paid to the camp`}`,
      priority: days <= 3 ? "high" : "normal",
      timing: `Closes in ${days} day${days === 1 ? "" : "s"}`,
      href: "/athlete/camps",
      cta: "View camp",
      category: "camp",
      sort: (days <= 3 ? RANK.high : RANK.normal) + days + 10,
    });
  }

  // The recruiting loop: build the list, email every coach on it, keep in touch.
  if (athlete.onboarding.status === "complete" && grade) {
    const o = outreachStatus(athlete, grade, contacts, emails, today);
    const t = o.targets;
    const n = o.active.length;
    const addHref = collegeListSize ? "/athlete/colleges" : "/athlete/tracker?add=1";
    // With almost nothing on the list, adding schools is the most important thing to do.
    if (n < t.schools) {
      const few = n < 3;
      out.push({
        id: "target-list",
        title: n === 0 ? "Add your first schools" : `Add ${t.schools - n} more school${t.schools - n === 1 ? "" : "s"}`,
        detail: n === 0 ? `Pick ${Math.min(3, t.schools)} schools you'd love to play for. The app finds their coaches.` : `You have ${n}. Aim for ${t.schools}.`,
        priority: few ? "high" : "normal",
        href: addHref,
        cta: n === 0 ? "Find schools" : "Add schools",
        category: "outreach",
        sort: (few ? RANK.high : RANK.normal) + 10,
      });
    }
    if (o.notEmailed.length) {
      const one = o.notEmailed.length === 1 ? o.notEmailed[0]! : null;
      out.push({
        id: "email-new",
        title: one ? `Email ${one.schoolName}` : `Email ${o.notEmailed.length} coaches`,
        detail: one ? `Introduce yourself to ${one.coachName || "their coach"}. The app writes it with you.` : "They're on your list but haven't heard from you yet.",
        priority: "high",
        href: one ? `/athlete/email?template=intro&contact=${one.id}` : "/athlete/email?template=intro",
        cta: "Write emails",
        category: "outreach",
        sort: RANK.high + 11,
      });
    } else if (n > 0 && !o.inProgress && (o.daysSinceOutreach === null || o.daysSinceOutreach >= t.nudgeAfterDays)) {
      // Everyone has heard from them, but not lately.
      out.push({
        id: "keep-in-touch",
        title: "Send coaches an update",
        detail: o.daysSinceOutreach === null ? "Keep your name in front of them." : `It's been ${o.daysSinceOutreach} days. New film, stats or grades are all good reasons.`,
        priority: "high",
        href: "/athlete/email?compose=1",
        cta: "Write an update",
        category: "outreach",
        sort: RANK.high + 12,
      });
    }
  }

  return out.sort((a, b) => a.sort - b.sort);
}
