"use client";

import { ArrowRight, Check, ChevronRight, Megaphone } from "lucide-react";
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
import { trackerSummary } from "@/lib/logic/tracker";
import { cn } from "@/lib/utils";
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
    () => nextActions({ athlete, contacts, assignments: state.assignments, deadlines: state.deadlines, camps, today, emails: state.emails }),
    [athlete, contacts, state.assignments, state.deadlines, camps, state.emails, today],
  );
  const grade = athleteGrade(athlete, today);
  const stage = stageForGrade(grade);
  const summary = trackerSummary(contacts, today);
  const profile = profileCompletion(athlete).percent;
  const done = state.roadmapProgress[athlete.id] ?? [];
  const planPct = stage ? Math.round((stage.milestones.filter((m) => done.includes(m.id)).length / stage.milestones.length) * 100) : 0;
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

      {top ? <NextUp action={top} total={actions.length} /> : <AllClear />}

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

function AllClear() {
  return (
    <section className="rounded-3xl bg-success-soft p-6 sm:p-8">
      <span className="grid size-12 place-items-center rounded-full bg-success text-white dark:text-navy-950"><Check className="size-6" aria-hidden /></span>
      <h2 className="mt-4 font-display text-[2rem] font-bold uppercase leading-none text-ink">You&apos;re all caught up</h2>
      <p className="mt-2 text-muted">Nothing due right now.</p>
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
