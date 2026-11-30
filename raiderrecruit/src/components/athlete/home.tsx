"use client";

import { ArrowRight, ChevronRight, Megaphone } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { ProgressRing } from "@/components/ui/progress";
import { useAthleteConsole } from "@/components/shell/console";
import { stageForGrade } from "@/config/roadmap";
import { useToday } from "@/lib/data/hooks";
import { timeAgo } from "@/lib/dates";
import { profileCompletion } from "@/lib/logic/completion";
import { nextActions, type NextAction } from "@/lib/logic/next-actions";
import { athleteGrade, GRADE_LABELS } from "@/lib/logic/stage";
import type { OutreachStatus } from "@/lib/logic/outreach";
import { trackerSummary } from "@/lib/logic/tracker";
import { cn } from "@/lib/utils";
import { GetRecruitedCard, useOutreach, usePlanProgress } from "./outreach";
import { campsFor } from "./program-pages";
import { Card, PillLink, SectionTitle } from "./ui";

export function AthleteHome() {
  const { state, athlete } = useAthleteConsole();
  const today = useToday();
  const contacts = useMemo(() => state.contacts.filter((c) => c.athleteId === athlete.id), [state.contacts, athlete.id]);
  // Camps for this class that the athlete hasn't decided on yet.
  const camps = useMemo(
    () => campsFor(state, athlete, today).filter((c) => !state.campRsvps.some((r) => r.campId === c.id && r.athleteId === athlete.id && r.status !== "interested")),
    [state, athlete, today],
  );
  const actions = useMemo(
    () => nextActions({ athlete, contacts, assignments: state.assignments, deadlines: state.deadlines, camps, today, emails: state.emails, collegeListSize: state.colleges.length }),
    [athlete, contacts, state.assignments, state.deadlines, camps, state.emails, state.colleges.length, today],
  );
  const grade = athleteGrade(athlete, today);
  const stage = stageForGrade(grade);
  const summary = trackerSummary(contacts, today);
  const profile = profileCompletion(athlete, today).percent;
  const plan = usePlanProgress();
  const planPct = plan?.percent ?? 0;
  const outreach = useOutreach();
  const latest = state.announcements
    .filter((a) => !a.gradeLevels?.length || (grade !== null && a.gradeLevels.includes(grade)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const [top, ...rest] = actions;

  return (
    <div className="animate-fade-up space-y-8">
      <header>
        {stage ? <p className="mb-1 text-sm font-semibold text-muted">{GRADE_LABELS[stage.grade]} · {stage.name}</p> : null}
        <h1 className="display-xl text-ink">{athlete.basic.firstName ? `Hey, ${athlete.basic.firstName}` : "Welcome"}</h1>
      </header>

      {top ? <NextUp action={top} total={actions.length} /> : <GetRecruitedCard heading="You're on track" sub="Keep it going. Coaches remember players who stay in touch." />}

      {athlete.onboarding.status === "complete" && grade ? <WeekStrip o={outreach} /> : null}

      {rest.length ? (
        <section>
          <SectionTitle action={<Link href="/athlete/roadmap" className="text-sm font-semibold text-primary-text">Plan</Link>}>Then</SectionTitle>
          <ul className="space-y-2" data-testid="next-actions">
            {rest.slice(0, 3).map((a) => (
              <li key={a.id}>
                <Link href={a.href} className="flex min-h-16 items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 hover:bg-surface-3">
                  <span className={cn("size-2.5 shrink-0 rounded-full", a.priority === "urgent" ? "bg-danger" : a.priority === "high" ? "bg-warning" : "bg-steel-300")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{a.title}</span>
                    {a.timing ? <span className={cn("block text-sm", a.timing.includes("overdue") ? "font-semibold text-danger" : "text-muted")}>{a.timing}</span> : null}
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-subtle" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Link href="/athlete/tracker" className="grid grid-cols-3 gap-2 rounded-2xl bg-surface-2 p-5 hover:bg-surface-3" aria-label="Open your schools">
        <Stat value={summary.contacted} label="Schools" />
        <Stat value={summary.responses} label="Replies" />
        <Stat value={summary.offers} label="Offers" />
      </Link>

      <div className="grid grid-cols-2 gap-3">
        <RingTile href="/athlete/me" value={profile} label="Profile" />
        <RingTile href="/athlete/roadmap" value={planPct} label="Plan" />
      </div>

      {latest ? (
        <Card>
          <p className="mb-1 flex items-center gap-2 text-[0.75rem] font-bold uppercase tracking-wider text-primary-text"><Megaphone className="size-4" aria-hidden />From Coach · {timeAgo(latest.createdAt)}</p>
          <p className="text-lg font-semibold text-ink">{latest.title}</p>
          <p className="mt-1 line-clamp-2 text-muted">{latest.body}</p>
        </Card>
      ) : null}
    </div>
  );
}

function NextUp({ action, total }: { action: NextAction; total: number }) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-primary p-6 text-white shadow-2 sm:p-8" data-testid="next-up">
      <svg className="pointer-events-none absolute -right-10 -top-6 h-48 w-48 opacity-15" viewBox="0 0 32 32" aria-hidden>
        <path d="M4 22 16 10l12 12" fill="none" stroke="white" strokeWidth="4" />
        <path d="M4 14 16 2l12 12" fill="none" stroke="white" strokeWidth="4" />
      </svg>
      <p className="text-[0.75rem] font-bold uppercase tracking-[0.14em] text-white/75">Next up{total > 1 ? ` · 1 of ${total}` : ""}</p>
      <h2 className="mt-2 font-display text-[2rem] font-bold uppercase leading-[0.95] sm:text-[2.5rem]">{action.title}</h2>
      {action.timing ? (
        <p className={cn("mt-3 inline-flex rounded-full px-3 py-1 text-sm font-bold", action.timing.includes("overdue") ? "bg-white text-danger" : "bg-white/15 text-white")}>{action.timing}</p>
      ) : (
        <p className="mt-2 line-clamp-2 text-white/85">{action.detail}</p>
      )}
      <div className="mt-6">
        <PillLink href={action.href} tone="white" className="w-full sm:w-auto">{action.cta}<ArrowRight aria-hidden /></PillLink>
      </div>
    </section>
  );
}

/** This week's recruiting goals at a glance. */
function WeekStrip({ o }: { o: OutreachStatus }) {
  const t = o.targets;
  const items = [
    { label: "Emails this week", value: Math.min(o.sentThisWeek, t.emailsPerWeek), goal: t.emailsPerWeek, href: "/athlete/email?compose=1" },
    { label: "Schools on your list", value: Math.min(o.active.length, t.schools), goal: t.schools, href: "/athlete/tracker" },
  ];
  return (
    <section className="grid grid-cols-2 gap-3" data-testid="week-strip" aria-label="Recruiting goals">
      {items.map((i) => (
        <Link key={i.label} href={i.href} className="rounded-2xl bg-surface-2 p-4 hover:bg-surface-3">
          <p className="text-[0.75rem] font-bold uppercase tracking-wider text-muted">{i.label}</p>
          <p className="mt-1 font-display text-2xl font-bold text-ink">{i.value}<span className="text-base text-muted"> / {i.goal}</span></p>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <span className={cn("block h-full rounded-full", i.value >= i.goal ? "bg-success" : "bg-primary")} style={{ width: `${Math.round((i.value / i.goal) * 100)}%` }} />
          </span>
        </Link>
      ))}
    </section>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="text-center">
      <p className="stat-number text-ink">{value}</p>
      <p className="mt-1 text-[0.75rem] font-bold uppercase tracking-wider text-muted">{label}</p>
    </div>
  );
}

function RingTile({ href, value, label }: { href: string; value: number; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-4 rounded-2xl bg-surface-2 p-4 hover:bg-surface-3">
      <ProgressRing value={value} label={label} size={60} stroke={6}>
        <span className="text-sm font-bold text-ink">{value}%</span>
      </ProgressRing>
      <span className="font-display text-xl font-bold uppercase text-ink">{label}</span>
    </Link>
  );
}
