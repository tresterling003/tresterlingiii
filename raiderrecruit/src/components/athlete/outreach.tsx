"use client";

import { Check, ChevronRight, Mail, Plus, Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { useAthleteConsole } from "@/components/shell/console";
import { stageForGrade } from "@/config/roadmap";
import { remindOutreach } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { outreachReminder, outreachStatus, planProgress, type OutreachStatus, type PlanProgress } from "@/lib/logic/outreach";
import { athleteGrade } from "@/lib/logic/stage";
import { cn } from "@/lib/utils";

/** The signed-in player's outreach numbers (schools, emails, days since reaching out). */
export function useOutreach(): OutreachStatus {
  const { state, athlete } = useAthleteConsole();
  const today = useToday();
  return useMemo(() => outreachStatus(athlete, athleteGrade(athlete, today), state.contacts, state.emails, today), [athlete, state.contacts, state.emails, today]);
}

/** This year's checklist: required items count, optional ones don't. */
export function usePlanProgress(): PlanProgress | null {
  const { state, athlete } = useAthleteConsole();
  const today = useToday();
  return useMemo(() => {
    const stage = stageForGrade(athleteGrade(athlete, today));
    if (!stage) return null;
    return planProgress(stage, state.roadmapProgress[athlete.id] ?? [], { athlete, contacts: state.contacts, emails: state.emails, campRsvps: state.campRsvps, today });
  }, [athlete, state.roadmapProgress, state.contacts, state.emails, state.campRsvps, today]);
}

/** Where "add schools" should go: Coach's list if there is one, otherwise search. */
export function useAddSchoolsHref(): string {
  const { state } = useAthleteConsole();
  return state.colleges.length ? "/athlete/colleges" : "/athlete/tracker?add=1";
}

export function emailHrefFor(o: OutreachStatus): string {
  return o.notEmailed.length === 1 ? `/athlete/email?template=intro&contact=${o.notEmailed[0]!.id}` : "/athlete/email?template=intro";
}

interface Step { key: string; done: boolean; title: string; detail: string; href: string; cta: string; icon: React.ReactNode }

/**
 * The recruiting loop that never ends: build the list, email every coach on
 * it, keep in touch every week. Shown on Plan (and Home) so a player who
 * finished their checklist always knows what to do next.
 */
export function GetRecruitedCard({ heading, sub }: { heading: string; sub?: string }) {
  const o = useOutreach();
  const addHref = useAddSchoolsHref();
  const n = o.active.length;
  const t = o.targets;
  const steps: Step[] = [
    {
      key: "list", done: n >= t.schools, icon: <Plus />,
      title: n >= t.schools ? `${n} schools on your list` : `Get to ${t.schools} schools`,
      detail: n >= t.schools ? "Nice list. Add more anytime." : `You have ${n}. Add ${t.schools - n} more.`,
      href: addHref, cta: "Add schools",
    },
    {
      key: "email", done: n > 0 && o.notEmailed.length === 0 && o.missingEmail.length === 0, icon: <Mail />,
      title: o.notEmailed.length ? `Email ${o.notEmailed.length === 1 ? o.notEmailed[0]!.schoolName : `${o.notEmailed.length} coaches`}` : "Email every coach on your list",
      detail: o.notEmailed.length ? "They're on your list but haven't heard from you." : o.missingEmail.length ? `${o.missingEmail.length} school${o.missingEmail.length === 1 ? " needs" : "s need"} a coach email first.` : n ? "Everyone on your list has heard from you." : "Add schools first.",
      href: o.notEmailed.length ? emailHrefFor(o) : o.missingEmail.length ? `/athlete/tracker?contact=${o.missingEmail[0]!.id}` : addHref,
      cta: o.notEmailed.length ? "Write emails" : o.missingEmail.length ? "Add coach" : "Add schools",
    },
    {
      key: "weekly", done: o.sentThisWeek >= t.emailsPerWeek, icon: <Send />,
      title: `Send ${t.emailsPerWeek} email${t.emailsPerWeek === 1 ? "" : "s"} a week`,
      detail: `${Math.min(o.sentThisWeek, t.emailsPerWeek)} of ${t.emailsPerWeek} this week.${o.daysSinceOutreach !== null ? ` Last one ${o.daysSinceOutreach === 0 ? "today" : `${o.daysSinceOutreach} day${o.daysSinceOutreach === 1 ? "" : "s"} ago`}.` : ""} Intros, follow-ups, film and stats updates all count.`,
      href: "/athlete/email?compose=1", cta: "Write one",
    },
  ];
  return (
    <section className="rounded-3xl bg-primary p-5 text-white shadow-2 sm:p-6" data-testid="get-recruited">
      <p className="text-[0.75rem] font-bold uppercase tracking-[0.14em] text-white/75">Get recruited</p>
      <h2 className="mt-1 font-display text-[1.75rem] font-bold uppercase leading-[0.95]">{heading}</h2>
      {sub ? <p className="mt-1.5 text-white/85">{sub}</p> : null}
      <ol className="mt-4 space-y-2">
        {steps.map((s, i) => (
          <li key={s.key}>
            <Link href={s.href} className="flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-3 hover:bg-white/15" data-testid={`recruit-step-${s.key}`}>
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold", s.done ? "bg-white text-primary" : "border-2 border-white/60")}>
                {s.done ? <Check className="size-5" strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-sm text-white/80">{s.detail}</span>
              </span>
              <span className="hidden shrink-0 text-sm font-semibold sm:inline">{s.cta}</span>
              <ChevronRight className="size-5 shrink-0 text-white/80" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Once per app open: if the player hasn't reached out to a coach in a while,
 * drop a reminder in their bell (at most one a week). Renders nothing.
 */
export function OutreachNudge() {
  const { state, athlete, user } = useAthleteConsole();
  const today = useToday();
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current || user.id !== athlete.userId) return;
    ran.current = true;
    if (outreachReminder(athlete, athleteGrade(athlete, today), state.contacts, state.emails, state.notifications, today, state.colleges.length)) {
      remindOutreach(user.id, athlete.id);
    }
  }, [athlete, state, today, user.id]);
  return null;
}
