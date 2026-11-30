"use client";

import { Check, ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ProgressRing } from "@/components/ui/progress";
import { useAthleteConsole } from "@/components/shell/console";
import { ROADMAP, stageForGrade } from "@/config/roadmap";
import { toggleAssignment, toggleMilestone } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { daysBetween, dueLabel, formatDate } from "@/lib/dates";
import { destinationFor } from "@/lib/logic/destinations";
import type { MilestoneState } from "@/lib/logic/outreach";
import { athleteGrade, GRADE_LABELS } from "@/lib/logic/stage";
import { cn } from "@/lib/utils";
import { GetRecruitedCard, usePlanProgress } from "./outreach";
import { HighlightCaption } from "./social";
import { Card, Pill, PillLink, ScreenTitle, SectionTitle } from "./ui";

/**
 * A to-do. Tap the dot to check it off, tap the row to open the steps, or tap
 * the arrow to go straight to the screen where it gets done. Items the app can
 * see are done (film added, schools on the list, first email sent) check
 * themselves off.
 */
function TaskRow({ done, auto, title, sub, steps, detail, extra, onToggle, href, cta, testId, optional }: {
  done: boolean; auto?: boolean; title: string; sub?: string; steps?: string[]; detail?: string; extra?: React.ReactNode; onToggle: () => void; href: string; cta: string; testId: string; optional?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const hasMore = !!(steps?.length || detail);
  return (
    <div className="rounded-2xl bg-surface-2" data-testid={testId} data-done={done ? "true" : "false"}>
      <div className="flex min-h-16 items-center pl-1.5 pr-1.5">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-disabled={auto || undefined}
          aria-label={`${done ? "Mark not done" : "Mark done"}: ${title}`}
          onClick={() => { if (!auto) onToggle(); }}
          data-testid={`${testId}-check`}
          className={cn("grid size-12 shrink-0 place-items-center rounded-full", auto ? "cursor-default" : "hover:bg-surface-3")}
        >
          <span className={cn("grid size-8 place-items-center rounded-full border-2 transition-colors", done ? "border-success bg-success text-white dark:text-navy-950" : "border-line-strong")}>
            {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={hasMore ? open : undefined}
          disabled={!hasMore}
          data-testid={`${testId}-open`}
          className="flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-xl py-3 pl-1 pr-2 text-left hover:bg-surface-3 disabled:hover:bg-transparent"
        >
          <span className="min-w-0 flex-1">
            <span className={cn("block font-semibold", done ? "text-muted line-through decoration-2" : "text-ink")}>{title}</span>
            {sub || optional || auto ? (
              <span className="block text-sm text-muted">{[auto && done ? "Done automatically" : null, sub, optional ? "Optional" : null].filter(Boolean).join(" · ")}</span>
            ) : null}
          </span>
          {hasMore ? <ChevronDown className={cn("size-5 shrink-0 text-subtle transition-transform", open && "rotate-180")} aria-hidden /> : null}
        </button>
        <Link href={href} data-testid={`${testId}-go`} aria-label={`${cta}: ${title}`} className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-primary-text shadow-1 hover:bg-surface-3">
          <ChevronRight className="size-5" aria-hidden />
        </Link>
      </div>
      {open && hasMore ? (
        <div className="pb-4 pl-[3.75rem] pr-4" data-testid={`${testId}-steps`}>
          {detail ? <p className="mb-2 text-ink">{detail}</p> : null}
          {steps?.length ? (
            <ol className="space-y-1.5">
              {steps.map((st, i) => (
                <li key={st} className="flex gap-2.5 text-ink">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-surface text-[0.6875rem] font-bold text-muted">{i + 1}</span>
                  <span>{st}</span>
                </li>
              ))}
            </ol>
          ) : null}
          {extra}
          <div className="mt-3 flex flex-wrap gap-2">
            <PillLink href={href} size="md">{cta}<ChevronRight aria-hidden /></PillLink>
            {!auto ? <Pill tone="outline" size="md" onClick={onToggle}>{done ? "Not done yet" : "Mark done"}</Pill> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PlanView() {
  const { state, athlete, user } = useAthleteConsole();
  const today = useToday();
  const grade = athleteGrade(athlete, today);
  const stage = stageForGrade(grade);
  const progress = usePlanProgress();
  const done = state.roadmapProgress[athlete.id] ?? [];
  const contacts = state.contacts.filter((c) => c.athleteId === athlete.id);

  if (!stage || !progress) {
    return (
      <div className="animate-fade-up">
        <ScreenTitle title="Your plan" />
        <Card><p className="text-ink">Add your graduation year in <span className="font-semibold">Me → Edit profile</span> to unlock your plan.</p></Card>
      </div>
    );
  }

  const pct = progress.percent;
  const assignments = state.assignments.filter((a) => !a.gradeLevels || (grade && a.gradeLevels.includes(grade)));
  const deadlines = state.deadlines
    .filter((d) => d.category !== "assignment" && (!d.athleteId || d.athleteId === athlete.id) && (!d.gradeLevels || (grade && d.gradeLevels.includes(grade))))
    .filter((d) => daysBetween(today, d.dueOn) >= 0)
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
    .slice(0, 3);
  const others = ROADMAP.filter((s) => s.grade !== stage.grade);
  const row = (m: MilestoneState) => (
    <TaskRow
      key={m.milestone.id}
      done={m.done}
      auto={m.auto}
      title={m.milestone.title}
      steps={m.milestone.steps}
      optional={m.milestone.optional}
      extra={m.milestone.caption ? <HighlightCaption /> : undefined}
      onToggle={() => toggleMilestone(user.id, athlete.id, m.milestone.id)}
      testId="milestone"
      {...destinationFor(m.milestone.title, null, contacts)}
    />
  );
  const finished = progress.complete;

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

      {finished ? <GetRecruitedCard heading="Checklist done. Now get recruited." sub="Coaches can't recruit you if they don't know you. Do these every week." /> : null}

      <section>
        <SectionTitle>To do this year <span className="ml-1 text-base font-semibold normal-case tracking-normal text-muted">{progress.doneCount} of {progress.total}</span></SectionTitle>
        <div className="space-y-2" data-testid="required-milestones">{progress.required.map(row)}</div>
      </section>

      {assignments.length ? (
        <section>
          <SectionTitle>From Coach</SectionTitle>
          <div className="space-y-2">
            {assignments.map((a) => {
              const isDone = a.completedBy.includes(athlete.id);
              return <TaskRow key={a.id} done={isDone} title={a.title} sub={isDone ? "Done" : dueLabel(a.dueOn, today)} detail={a.description || undefined} onToggle={() => toggleAssignment(user.id, athlete.id, a.id)} testId="assignment" {...destinationFor(a.title, a.href, contacts)} />;
            })}
          </div>
        </section>
      ) : null}

      {!finished ? <GetRecruitedCard heading="Every week: get on coaches' radar" /> : null}

      {progress.optional.length ? (
        <section>
          <SectionTitle>Extra credit <span className="ml-1 text-base font-semibold normal-case tracking-normal text-muted">optional, doesn&apos;t count toward your %</span></SectionTitle>
          <div className="space-y-2" data-testid="optional-milestones">{progress.optional.map(row)}</div>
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
            const req = s.milestones.filter((m) => !m.optional);
            const c = req.filter((m) => done.includes(m.id)).length;
            return (
              <li key={s.grade}>
                <p className="text-sm font-bold text-ink">{s.classLabel} · {s.name} <span className="font-normal text-muted">({c}/{req.length})</span></p>
                <p className="text-sm text-muted">{s.milestones.map((m) => m.title).join(" · ")}</p>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}
