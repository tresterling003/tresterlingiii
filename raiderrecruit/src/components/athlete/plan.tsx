"use client";

import { Check, ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { ProgressRing } from "@/components/ui/progress";
import { useAthleteConsole } from "@/components/shell/console";
import { ROADMAP, stageForGrade } from "@/config/roadmap";
import { toggleAssignment, toggleMilestone } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { daysBetween, dueLabel, formatDate } from "@/lib/dates";
import { destinationFor } from "@/lib/logic/destinations";
import { athleteGrade, GRADE_LABELS } from "@/lib/logic/stage";
import { cn } from "@/lib/utils";
import { Card, ScreenTitle, SectionTitle } from "./ui";

/**
 * A to-do: tap the dot to check it off, tap the row or the arrow to go
 * straight to the screen where it gets done.
 */
function TaskRow({ done, title, sub, onToggle, href, cta, testId }: { done: boolean; title: string; sub?: string; onToggle: () => void; href: string; cta: string; testId: string }) {
  return (
    <div className="flex min-h-16 items-center rounded-2xl bg-surface-2 pl-1.5 pr-1.5" data-testid={testId}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`${done ? "Mark not done" : "Mark done"}: ${title}`}
        onClick={onToggle}
        data-testid={`${testId}-check`}
        className="grid size-12 shrink-0 place-items-center rounded-full hover:bg-surface-3"
      >
        <span className={cn("grid size-8 place-items-center rounded-full border-2 transition-colors", done ? "border-success bg-success text-white dark:text-navy-950" : "border-line-strong")}>
          {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}
        </span>
      </button>
      <Link href={href} data-testid={`${testId}-go`} aria-label={`${cta}: ${title}`} className="flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-xl py-3 pl-1 pr-1 hover:bg-surface-3">
        <span className="min-w-0 flex-1">
          <span className={cn("block font-semibold", done ? "text-muted line-through decoration-2" : "text-ink")}>{title}</span>
          {sub ? <span className="block text-sm text-muted">{sub}</span> : null}
        </span>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-primary-text shadow-1">
          <ChevronRight className="size-5" aria-hidden />
        </span>
      </Link>
    </div>
  );
}

export function PlanView() {
  const { state, athlete, user } = useAthleteConsole();
  const today = useToday();
  const grade = athleteGrade(athlete, today);
  const stage = stageForGrade(grade);
  const done = state.roadmapProgress[athlete.id] ?? [];
  const contacts = state.contacts.filter((c) => c.athleteId === athlete.id);

  if (!stage) {
    return (
      <div className="animate-fade-up">
        <ScreenTitle title="Your plan" />
        <Card><p className="text-ink">Add your graduation year in <span className="font-semibold">Me → Edit profile</span> to unlock your plan.</p></Card>
      </div>
    );
  }

  const n = stage.milestones.filter((m) => done.includes(m.id)).length;
  const pct = Math.round((n / stage.milestones.length) * 100);
  const assignments = state.assignments.filter((a) => !a.gradeLevels || (grade && a.gradeLevels.includes(grade)));
  const deadlines = state.deadlines
    .filter((d) => d.category !== "assignment" && (!d.athleteId || d.athleteId === athlete.id) && (!d.gradeLevels || (grade && d.gradeLevels.includes(grade))))
    .filter((d) => daysBetween(today, d.dueOn) >= 0)
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
    .slice(0, 3);
  const others = ROADMAP.filter((s) => s.grade !== stage.grade);

  return (
    <div className="animate-fade-up space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-sm font-semibold text-muted">{GRADE_LABELS[stage.grade]} year</p>
          <h1 className="display-xl text-ink">{stage.name}</h1>
        </div>
        <ProgressRing value={pct} label="Plan progress" size={84} stroke={8}>
          <span className="font-display text-2xl font-bold text-ink">{pct}%</span>
        </ProgressRing>
      </div>

      <section>
        <SectionTitle>To do this year</SectionTitle>
        <div className="space-y-2">
          {stage.milestones.map((m) => (
            <TaskRow key={m.id} done={done.includes(m.id)} title={m.title} onToggle={() => toggleMilestone(user.id, athlete.id, m.id)} testId="milestone" {...destinationFor(m.title, null, contacts)} />
          ))}
        </div>
      </section>

      {assignments.length ? (
        <section>
          <SectionTitle>From Coach</SectionTitle>
          <div className="space-y-2">
            {assignments.map((a) => {
              const isDone = a.completedBy.includes(athlete.id);
              return <TaskRow key={a.id} done={isDone} title={a.title} sub={isDone ? "Done" : dueLabel(a.dueOn, today)} onToggle={() => toggleAssignment(user.id, athlete.id, a.id)} testId="assignment" {...destinationFor(a.title, a.href, contacts)} />;
            })}
          </div>
        </section>
      ) : null}

      {deadlines.length ? (
        <section>
          <SectionTitle>Coming up</SectionTitle>
          <ul className="space-y-2">
            {deadlines.map((d) => (
              <li key={d.id}>
                <Link href={destinationFor(d.title, d.href, contacts).href} className="flex items-center gap-4 rounded-2xl bg-surface-2 px-4 py-3 hover:bg-surface-3">
                  <span className="w-12 shrink-0 text-center">
                    <span className="block text-[0.6875rem] font-bold uppercase text-muted">{formatDate(d.dueOn, { month: "short" })}</span>
                    <span className="block font-display text-2xl font-bold leading-none text-ink">{formatDate(d.dueOn, { day: "numeric" })}</span>
                  </span>
                  <span className="min-w-0 flex-1 font-semibold text-ink">{d.title}</span>
                  <ChevronRight className="size-5 shrink-0 text-subtle" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <details className="group rounded-2xl bg-surface-2 px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-ink">
          Other years
          <ChevronDown className="size-5 text-subtle transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <ul className="mt-3 space-y-3">
          {others.map((s) => {
            const c = s.milestones.filter((m) => done.includes(m.id)).length;
            return (
              <li key={s.grade}>
                <p className="text-sm font-bold text-ink">{s.classLabel} · {s.name} <span className="font-normal text-muted">({c}/{s.milestones.length})</span></p>
                <p className="text-sm text-muted">{s.milestones.map((m) => m.title).join(" · ")}</p>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}
