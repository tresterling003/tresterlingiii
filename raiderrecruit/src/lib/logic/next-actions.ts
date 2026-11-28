import { daysBetween, dueLabel, formatDate } from "@/lib/dates";
import type { Assignment, Athlete, Camp, ContactRecord, Deadline, EmailMessage } from "@/lib/types";
import { profileCompletion } from "./completion";
import { athleteGrade } from "./stage";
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
}

const RANK: Record<ActionPriority, number> = { urgent: 0, high: 100, normal: 200 };

/**
 * Builds the athlete's "What You Need To Do Next" list from their real state:
 * profile gaps, overdue follow-ups, assignments, deadlines and camps. Every
 * item explains why it is there and links to where the work happens.
 */
export function nextActions({ athlete, contacts, assignments, deadlines, camps, today, emails = [] }: NextActionInput): NextAction[] {
  const out: NextAction[] = [];
  const grade = athleteGrade(athlete, today);
  const completion = profileCompletion(athlete);

  if (athlete.onboarding.status !== "complete") {
    out.push({
      id: "onboarding",
      title: "Finish setting up your recruiting profile",
      detail: `Your profile is ${completion.percent}% complete. Setup takes about 10 minutes and you can skip anything you don't have yet.`,
      priority: "urgent",
      href: "/onboarding",
      cta: "Continue setup",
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
      detail: `${c.coachName}, ${c.coachPosition}. Last contact ${formatDate(c.lastContactedOn)}. A short, professional follow-up keeps you on their radar.`,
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
      title: returned.length === 1 ? `Revise your email to ${returned[0]!.to.school}` : `Revise ${returned.length} emails your coordinator returned`,
      detail: returned[0]!.reviewNote ? `Coordinator note: "${returned[0]!.reviewNote}"` : "Your coordinator asked for changes before it's sent.",
      priority: "urgent",
      href: "/athlete/email?tab=outbox",
      cta: "Open outbox",
      category: "email",
      sort: RANK.urgent + 1,
    });
  }
  const ready = mine.filter((e) => e.status === "ready");
  if (ready.length) {
    out.push({
      id: "email-ready",
      title: ready.length === 1 ? `Send your email to ${ready[0]!.to.school}` : `Send ${ready.length} prepared recruiting emails`,
      detail: "They're approved and ready. Send each one from your school email, then log it so your tracker and follow-up reminders stay current.",
      priority: "high",
      href: "/athlete/email?tab=outbox",
      cta: "Open outbox",
      category: "email",
      sort: RANK.high + 1,
    });
  }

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
      href: "/athlete/roadmap",
      cta: "View assignment",
      category: "assignment",
      sort: (d < 0 ? RANK.urgent : d <= 3 ? RANK.high : RANK.normal) + d,
    });
  }

  // Film and profile gaps that matter most for exposure.
  if (athlete.onboarding.status === "complete") {
    if (!athlete.recruiting.hudlUrl.trim()) {
      out.push({
        id: "hudl",
        title: "Add your Hudl profile link",
        detail: "College coaches evaluate film first. Adding your Hudl link lets every future email and profile include it automatically.",
        priority: grade && grade >= 11 ? "high" : "normal",
        href: "/athlete/profile#recruiting",
        cta: "Add link",
        category: "film",
        sort: (grade && grade >= 11 ? RANK.high : RANK.normal) + 5,
      });
    }
    if (!athlete.recruiting.highlightUrl.trim() && grade && grade >= 10) {
      out.push({
        id: "highlight",
        title: "Add your highlight film",
        detail: "A position-specific highlight film is the first thing most coaches will watch.",
        priority: grade >= 11 ? "high" : "normal",
        href: "/athlete/profile#recruiting",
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
        title: "Get your measurements verified",
        detail: `${unverified.length} of your measurements are self-reported. Verified numbers from a supervised testing session carry more weight with coaches.`,
        priority: "normal",
        href: "/athlete/profile#athletic",
        cta: "Review measurements",
        category: "measurement",
        sort: RANK.normal + 30,
      });
    }
    if (completion.percent < 100 && completion.missing.length) {
      const first = completion.missing.slice(0, 3).map((m) => m.label.toLowerCase());
      out.push({
        id: "profile-gaps",
        title: "Fill in the rest of your profile",
        detail: `Still missing: ${first.join(", ")}${completion.missing.length > 3 ? `, and ${completion.missing.length - 3} more` : ""}.`,
        priority: "normal",
        href: "/athlete/profile",
        cta: "Edit profile",
        category: "profile",
        sort: RANK.normal + 40,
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
      detail: "Upcoming recruiting deadline.",
      priority: days <= 3 ? "high" : "normal",
      timing: dueLabel(d.dueOn, today),
      href: d.href ?? "/athlete/calendar",
      cta: "View details",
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
      detail: `Registration closes ${formatDate(c.registrationDeadline)}. ${c.cost === 0 ? "This camp is free." : `Camp fee $${c.cost} is paid to the official provider (external expense).`}`,
      priority: days <= 3 ? "high" : "normal",
      timing: `Closes in ${days} day${days === 1 ? "" : "s"}`,
      href: "/athlete/camps",
      cta: "View camp",
      category: "camp",
      sort: (days <= 3 ? RANK.high : RANK.normal) + days + 10,
    });
  }

  // Juniors and seniors with a thin target list.
  const active = contacts.filter((c) => c.athleteId === athlete.id && c.status !== "no_longer_pursuing");
  if (athlete.onboarding.status === "complete" && grade && grade >= 11 && active.length < 10) {
    out.push({
      id: "target-list",
      title: "Grow your college target list",
      detail: `You're tracking ${active.length} ${active.length === 1 ? "school" : "schools"}. A balanced list across several divisions gives you more realistic options.`,
      priority: "normal",
      href: "/athlete/tracker",
      cta: "Open tracker",
      category: "outreach",
      sort: RANK.normal + 50,
    });
  }

  return out.sort((a, b) => a.sort - b.sort);
}
