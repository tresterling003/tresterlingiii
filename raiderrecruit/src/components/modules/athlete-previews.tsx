"use client";

import { Check, Circle, ClipboardList, Lock, Search } from "lucide-react";
import { Badge, SampleTag } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/misc";
import { Meter } from "@/components/ui/progress";
import { useAthleteConsole } from "@/components/shell/console";
import { ROADMAP } from "@/config/roadmap";
import { useToday } from "@/lib/data/hooks";
import { daysBetween, dueLabel, formatDate } from "@/lib/dates";
import { DIVISIONS, divisionShort, ELIGIBILITY_OPTIONS, POSITION_GROUPS } from "@/lib/domain";
import { athleteGrade } from "@/lib/logic/stage";
import { cn } from "@/lib/utils";

const disabledControl = "h-9 rounded-md border border-line bg-surface-2 px-2.5 text-sm text-subtle";

export function RoadmapPreview() {
  const { state, athlete } = useAthleteConsole();
  const today = useToday();
  const grade = athleteGrade(athlete, today);
  const done = state.roadmapProgress[athlete.id] ?? [];
  const assignments = state.assignments.filter((a) => !a.gradeLevels || (grade && a.gradeLevels.includes(grade)));
  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {ROADMAP.map((stage) => {
          const n = stage.milestones.filter((m) => done.includes(m.id)).length;
          const current = stage.grade === grade;
          return (
            <section key={stage.grade} className={cn("rounded-lg border bg-surface p-4", current ? "border-primary ring-1 ring-primary" : "border-line")} aria-label={`${stage.classLabel}: ${stage.name}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="eyebrow text-primary-text">{stage.classLabel}</p>
                {current ? <Badge tone="primary">You are here</Badge> : null}
              </div>
              <h3 className="mt-1 font-display text-lg uppercase text-ink">{stage.name}</h3>
              <p className="mt-1 text-[0.8125rem] text-muted">{stage.summary}</p>
              <Meter value={(n / stage.milestones.length) * 100} label={`${stage.classLabel} progress`} size="sm" className="mt-3" />
              <p className="mt-1 text-[0.75rem] text-muted">{n} of {stage.milestones.length} complete</p>
              <ul className="mt-3 space-y-1.5">
                {stage.milestones.map((m) => {
                  const ok = done.includes(m.id);
                  return (
                    <li key={m.id} className="flex gap-2 text-[0.8125rem]">
                      {ok ? <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-label="Complete" /> : <Circle className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-label="Not complete" />}
                      <span className={ok ? "text-muted" : "text-ink"}>{m.title}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <div>
        <h3 className="mb-2 flex items-center gap-2 font-display text-[1.0625rem] uppercase tracking-[0.03em] text-ink"><ClipboardList className="size-4 text-primary-text" aria-hidden />Assignments from your coordinator</h3>
        <ul className="divide-y divide-line rounded-md border border-line">
          {assignments.map((a) => {
            const complete = a.completedBy.includes(athlete.id);
            return (
              <li key={a.id} className="flex items-start gap-3 px-4 py-3">
                {complete ? <Check className="mt-0.5 size-4 text-success" aria-label="Complete" /> : <Circle className="mt-0.5 size-4 text-subtle" aria-label="Not complete" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{a.title}</p>
                  <p className="text-[0.8125rem] text-muted">{a.description}</p>
                </div>
                <span className={cn("shrink-0 text-[0.8125rem] font-semibold", complete ? "text-success" : daysBetween(today, a.dueOn) <= 3 ? "text-warning" : "text-ink")}>{complete ? "Done" : dueLabel(a.dueOn, today)}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-[0.75rem] text-subtle">Milestone progress is demonstration data. Checking off tasks, submissions and approvals arrive in Phase 2.</p>
      </div>
    </div>
  );
}

export function CollegeFinderPreview() {
  return (
    <div>
      <div className="flex flex-wrap gap-2" aria-hidden>
        <div className={cn(disabledControl, "flex min-w-[220px] flex-1 items-center gap-2")}><Search className="size-4" />Search programs</div>
        {["Division", "State", "Distance from Sunnyvale", "Conference", "Academic programs", "School size", "Tuition", "Public / private"].map((f) => (
          <div key={f} className={cn(disabledControl, "flex items-center")}>{f}</div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {DIVISIONS.map((d) => <Badge key={d.id} tone="muted">{d.label}</Badge>)}
      </div>
      <EmptyState className="mt-4 rounded-md border border-dashed border-line-strong" icon={<Lock />} title="No college data is connected yet">
        RaiderRecruit won&apos;t show programs or coach contacts until they come from verified sources with a last-verified date.
      </EmptyState>
    </div>
  );
}

const TEMPLATES = [
  ["Initial recruiting introduction", "First contact with a program"],
  ["Follow-up email", "When you haven't heard back"],
  ["Updated highlight film", "Share new film"],
  ["Season statistics update", "Share current production"],
  ["Camp introduction", "Before you attend their camp"],
  ["Post-camp thank-you", "Within days of the camp"],
  ["College visit request", "Ask about an unofficial visit"],
  ["Academic accomplishment", "Honor roll, test scores, awards"],
  ["Athletic accomplishment", "All-district, records, milestones"],
  ["Continued recruiting interest", "Stay on their radar"],
  ["Thank-you email", "After a call, visit or offer"],
  ["Commitment communication", "Professional, respectful close-out"],
];
const VARIABLES = ["Athlete name", "Graduation year", "Position", "Height", "Weight", "GPA", "Hudl link", "School name", "Coach name", "Statistics", "Verified measurements", "Recruiting profile link"];

export function EmailPreview() {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div>
        <p className="mb-2 text-sm font-semibold text-ink">Template library</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {TEMPLATES.map(([t, d]) => (
            <li key={t} className="rounded-md border border-line px-3 py-2.5">
              <p className="text-sm font-medium text-ink">{t}</p>
              <p className="text-[0.75rem] text-muted">{d}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-4">
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Personalization variables</p>
          <div className="flex flex-wrap gap-1.5">
            {VARIABLES.map((v) => <code key={v} className="rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-[0.75rem] text-ink">{`{${v}}`}</code>)}
          </div>
        </div>
        <div className="rounded-md border border-warning/30 bg-warning-soft p-3.5 text-[0.8125rem] text-ink">
          <p className="font-semibold">Sending is disabled.</p>
          <p className="mt-1 text-muted">During development the Email Center runs in preview/sandbox mode. No message will be sent until a district-approved email integration is explicitly enabled.</p>
        </div>
      </div>
    </div>
  );
}

export function HighlightPreview() {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
      {POSITION_GROUPS.filter((g) => g.id !== "ATH").map((g) => (
        <li key={g.id} className="rounded-md border border-line px-3 py-3">
          <p className="font-display text-base uppercase text-ink">{g.label}</p>
          <p className="text-[0.75rem] text-muted">Position guide · checklist</p>
        </li>
      ))}
    </ul>
  );
}

export function SocialPreview() {
  const items = ["Professional bio", "Highlight post", "Game-day post", "Camp announcement", "Academic accomplishment", "Athletic accomplishment", "Coach direct message", "Offer announcement", "Commitment announcement"];
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <ul className="grid gap-2 sm:grid-cols-3">
        {items.map((i) => <li key={i} className="rounded-md border border-line px-3 py-2.5 text-sm font-medium text-ink">{i}</li>)}
      </ul>
      <div className="rounded-md border border-line bg-surface-2 p-3.5 text-[0.8125rem] text-muted">
        <p className="font-semibold text-ink">Never pay for exposure.</p>
        <p className="mt-1">The Social Media Center will include scam education: no legitimate college requires a fee to be &ldquo;seen,&rdquo; and you should never share passwords or payment details with a recruiting service.</p>
      </div>
    </div>
  );
}

export function CampPreview() {
  const { state } = useAthleteConsole();
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2" aria-hidden>
        {["Date", "Location", "Distance", "Cost", "Division", "Position", "Class", "Registration deadline"].map((f) => <div key={f} className={cn(disabledControl, "flex items-center")}>{f}</div>)}
      </div>
      <div className="scrollbar-thin overflow-x-auto rounded-md border border-line">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line bg-surface-2 text-[0.75rem] uppercase tracking-wide text-muted">
            <tr><th className="px-3 py-2">Camp</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Location</th><th className="px-3 py-2">Division</th><th className="px-3 py-2">Register by</th><th className="px-3 py-2">Cost</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {state.camps.map((c) => (
              <tr key={c.id}>
                <td className="px-3 py-2.5"><span className="font-medium text-ink">{c.name}</span> <SampleTag className="ml-1" /></td>
                <td className="px-3 py-2.5 text-ink">{formatDate(c.startsOn)}</td>
                <td className="px-3 py-2.5 text-ink">{c.city}, {c.state}</td>
                <td className="px-3 py-2.5 text-ink">{divisionShort(c.division)}</td>
                <td className="px-3 py-2.5 text-ink">{formatDate(c.registrationDeadline)}</td>
                <td className="px-3 py-2.5">{c.cost === 0 ? <Badge tone="success">Free</Badge> : <span className="text-ink">${c.cost} <span className="text-[0.75rem] text-muted">external expense</span></span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[0.75rem] text-subtle">Fictional sample camps. Registration and payment will always happen with the official camp provider — RaiderRecruit never collects payments.</p>
    </div>
  );
}

export function CalendarPreview() {
  const { state, athlete } = useAthleteConsole();
  const today = useToday();
  const grade = athleteGrade(athlete, today);
  const events = [
    ...state.deadlines.filter((d) => (!d.athleteId || d.athleteId === athlete.id) && (!d.gradeLevels || (grade && d.gradeLevels.includes(grade)))).map((d) => ({ id: d.id, date: d.dueOn, title: d.title, kind: "Deadline" })),
    ...state.camps.map((c) => ({ id: c.id, date: c.startsOn, title: `${c.name} (sample)`, kind: "Camp" })),
  ].filter((e) => daysBetween(today, e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <ul className="divide-y divide-line rounded-md border border-line">
      {events.map((e) => (
        <li key={e.id} className="flex items-center gap-4 px-4 py-2.5">
          <span className="w-24 shrink-0 text-sm font-semibold text-ink">{formatDate(e.date, { weekday: "short", month: "short", day: "numeric" })}</span>
          <span className="min-w-0 flex-1 text-sm text-ink">{e.title}</span>
          <Badge tone={e.kind === "Camp" ? "neutral" : "primary"}>{e.kind}</Badge>
        </li>
      ))}
    </ul>
  );
}

export function EligibilityPreview() {
  const { athlete } = useAthleteConsole();
  const status = ELIGIBILITY_OPTIONS.find((o) => o.id === athlete.academic.eligibilityStatus)?.label ?? "Not recorded";
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="rounded-md border border-line px-4 py-3">
        <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-subtle">Your eligibility progress</p>
        <p className="mt-0.5 font-semibold text-ink">{status}</p>
      </div>
      <p className="max-w-xl text-[0.8125rem] text-muted">
        Eligibility requirements are set by governing bodies and change over time. RaiderRecruit will link to the official source for every requirement, show when it was last verified, and let your coordinator update guidance — rules are never hard-coded.
      </p>
    </div>
  );
}

export function ResourcesPreview() {
  const items = ["How recruiting works", "College football divisions explained", "Communicating with coaches", "Recruiting terminology glossary", "Frequently asked questions", "Recruiting scam prevention", "Financial aid basics", "Parent and guardian guide"];
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((i) => <li key={i} className="rounded-md border border-line px-3 py-2.5 text-sm font-medium text-ink">{i}</li>)}
    </ul>
  );
}
