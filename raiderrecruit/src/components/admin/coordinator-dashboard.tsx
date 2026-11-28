"use client";

import {
  Activity, AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, ClipboardList, Handshake, Mail, MessageSquare,
  Send, Sparkles, Trophy, UserCheck, Users,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ChartPanel } from "@/components/charts/bar-list";
import { DemoTag } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Avatar, StatTile } from "@/components/ui/misc";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Meter } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { useConsole } from "@/components/shell/console";
import { branding } from "@/config/branding";
import { useToday } from "@/lib/data/hooks";
import { daysBetween, dueLabel, formatDate, timeAgo } from "@/lib/dates";
import { athleteRows, programStats, INACTIVE_AFTER_DAYS } from "@/lib/logic/program-stats";
import { seniorClassYear } from "@/lib/logic/stage";
import { pct } from "@/lib/utils";

type AttentionTab = "follow_ups" | "profiles" | "inactive";

export function CoordinatorDashboard() {
  const { state } = useConsole();
  const today = useToday();
  const stats = useMemo(() => programStats(state, today), [state, today]);
  const rows = useMemo(() => athleteRows(state, today), [state, today]);
  const [tab, setTab] = useState<AttentionTab>("follow_ups");
  const senior = seniorClassYear(today);

  const attention = {
    follow_ups: rows.filter((r) => r.summary.followUpsDue > 0).sort((a, b) => b.summary.followUpsDue - a.summary.followUpsDue),
    profiles: rows.filter((r) => r.athlete.onboarding.status !== "complete" || r.completion < 50).sort((a, b) => a.completion - b.completion),
    inactive: rows.filter((r) => r.inactive).sort((a, b) => b.daysSinceActive - a.daysSinceActive),
  };

  const upcoming = [
    ...state.assignments.map((a) => ({ id: a.id, title: a.title, dueOn: a.dueOn, kind: "Assignment" })),
    ...state.deadlines.filter((d) => d.category !== "assignment" && d.category !== "camp" && !d.athleteId).map((d) => ({ id: d.id, title: d.title, dueOn: d.dueOn, kind: "Deadline" })),
    ...state.camps.map((c) => ({ id: c.id, title: `${c.name} registration (sample)`, dueOn: c.registrationDeadline, kind: "Camp" })),
  ].filter((x) => daysBetween(today, x.dueOn) >= 0 && daysBetween(today, x.dueOn) <= 45).sort((a, b) => a.dueOn.localeCompare(b.dueOn)).slice(0, 6);

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-1.5 text-steel-500 dark:text-steel-300">Coordinator Console · {senior - 1}–{String(senior).slice(2)} school year</p>
          <h1 className="font-display text-[1.875rem] uppercase text-ink sm:text-[2.125rem]">Program overview</h1>
          <p className="mt-1.5 text-[0.9375rem] text-muted">Recruiting activity across {branding.programName}. <DemoTag className="ml-1 align-middle" label="Demo data" /></p>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/coordinator/notifications" variant="secondary"><Send aria-hidden />Notification Center</ButtonLink>
          <ButtonLink href="/coordinator/athletes"><Users aria-hidden />Athletes</ButtonLink>
        </div>
      </div>

      {state.emails.some((e) => e.status === "pending_approval") ? (
        <Link href="/coordinator/email" className="flex items-center gap-3 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm font-semibold text-ink transition-colors hover:border-warning" data-testid="approval-alert">
          <Mail className="size-4 text-warning" aria-hidden />
          {(() => { const n = state.emails.filter((e) => e.status === "pending_approval").length; return `${n} recruiting email${n === 1 ? "" : "s"} waiting for your approval`; })()}
          <ArrowRight className="ml-auto size-4" aria-hidden />
        </Link>
      ) : null}

      {/* KPI rows */}
      <section aria-label="Program totals" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Registered athletes" value={stats.totalAthletes} context={`${stats.byGrade.map((g) => g.count).join(" / ")} by class (12→9)`} icon={<Users aria-hidden />} />
        <StatTile label="Complete profiles" value={stats.completeProfiles} context={`${pct(stats.completeProfiles, stats.totalAthletes)}% · ${stats.missingProfiles} missing or incomplete`} icon={<UserCheck aria-hidden />} />
        <StatTile label="Schools contacted" value={stats.schoolsContacted} context={`${stats.emailsLogged} outreach emails logged`} icon={<Mail aria-hidden />} />
        <StatTile label="Coach responses" value={stats.coachResponses} context={`${pct(stats.coachResponses, stats.schoolsContacted)}% response rate`} icon={<MessageSquare aria-hidden />} />
        <StatTile label="Follow-ups due" value={stats.followUpsDue} context={`${attention.follow_ups.length} athletes affected`} icon={<CalendarClock aria-hidden />} tone={stats.followUpsDue ? "warning" : undefined} />
        <StatTile label="Athletes with interest" value={stats.athletesWithInterest} context="Programs showing interest" icon={<Sparkles aria-hidden />} />
        <StatTile label="Offers received" value={stats.offers} context="Logged by athletes" icon={<Trophy aria-hidden />} tone={stats.offers ? "success" : undefined} />
        <StatTile label="Commitments" value={stats.commitments} context={`${stats.inactive} inactive athletes`} icon={<Handshake aria-hidden />} />
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel className="flex flex-col">
          <PanelHeader title="Needs attention" icon={<AlertTriangle />} description="Athletes who may need a nudge from you." />
          <div className="px-4 sm:px-5">
            <Segmented<AttentionTab>
              label="Needs attention"
              size="sm"
              value={tab}
              onChange={setTab}
              options={[
                { id: "follow_ups", label: `Follow-ups (${attention.follow_ups.length})` },
                { id: "profiles", label: `Profiles (${attention.profiles.length})` },
                { id: "inactive", label: `Inactive (${attention.inactive.length})` },
              ]}
            />
          </div>
          <PanelBody className="mt-3 flex-1">
            {attention[tab].length === 0 ? (
              <p className="flex items-center gap-2 py-6 text-sm text-muted"><CheckCircle2 className="size-4 text-success" aria-hidden />Nothing here right now.</p>
            ) : (
              <ul className="divide-y divide-line rounded-md border border-line">
                {attention[tab].slice(0, 6).map((r) => (
                  <li key={r.athlete.id}>
                    <Link href={`/coordinator/athletes/${r.athlete.id}`} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-surface-2">
                      <Avatar name={r.name} size={30} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{r.name}</p>
                        <p className="text-[0.75rem] text-muted">{r.athlete.basic.gradYear ? `Class of ${r.athlete.basic.gradYear}` : "No class yet"}{r.athlete.basic.primaryPosition ? ` · ${r.athlete.basic.primaryPosition}` : ""}</p>
                      </div>
                      <span className="shrink-0 text-right text-[0.8125rem]">
                        {tab === "follow_ups" ? <span className="font-semibold text-warning">{r.summary.followUpsDue} due</span> : null}
                        {tab === "profiles" ? <span className="font-semibold text-ink">{r.athlete.onboarding.status !== "complete" ? "Not onboarded" : `${r.completion}%`}</span> : null}
                        {tab === "inactive" ? <span className="font-semibold text-ink">{r.daysSinceActive} days</span> : null}
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-subtle" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href={`/coordinator/athletes?filter=${tab}`} className="mt-3 inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-primary-text hover:underline">
              View all in Athletes<ArrowRight className="size-4" aria-hidden />
            </Link>
            {tab === "inactive" ? <p className="mt-1 text-[0.75rem] text-subtle">Inactive = no sign-in for {INACTIVE_AFTER_DAYS}+ days.</p> : null}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Upcoming deadlines" icon={<CalendarClock />} description="Next 45 days, program-wide." />
          <PanelBody>
            <ul className="divide-y divide-line">
              {upcoming.map((u) => (
                <li key={u.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{u.title}</p>
                    <p className="text-[0.75rem] text-muted">{u.kind} · {formatDate(u.dueOn, { weekday: "short", month: "short", day: "numeric" })}</p>
                  </div>
                  <span className={daysBetween(today, u.dueOn) <= 7 ? "shrink-0 text-[0.8125rem] font-semibold text-warning" : "shrink-0 text-[0.8125rem] text-muted"}>{dueLabel(u.dueOn, today).replace("Due ", "")}</span>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <ChartPanel
          title="Athletes by class"
          unit="athletes"
          data={stats.byGrade.map((g) => ({ label: g.label, sublabel: `Class of ${senior + (12 - g.grade)}`, value: g.count }))}
        />
        <ChartPanel
          title="Athletes by position"
          unit="athletes"
          description="Primary position group"
          data={stats.byPosition.map((p) => ({ label: p.label, value: p.count }))}
        />
        <Panel>
          <PanelHeader title="Assignment completion" icon={<ClipboardList />} action={<Link href="/coordinator/assignments" className="text-[0.8125rem] font-semibold text-primary-text hover:underline">Assignments</Link>} />
          <PanelBody>
            <ul className="space-y-4">
              {stats.assignmentCompletion.map((a) => (
                <li key={a.id}>
                  <div className="mb-1 flex items-baseline justify-between gap-3">
                    <p className="text-sm font-medium text-ink">{a.title}</p>
                    <p className="shrink-0 text-sm font-semibold tabular-nums text-ink">{a.percent}%</p>
                  </div>
                  <Meter value={a.percent} label={`${a.title} completion`} size="sm" tone={a.percent >= 80 ? "success" : "primary"} />
                  <p className="mt-1 text-[0.75rem] text-muted">{a.done} of {a.eligible} athletes · {dueLabel(a.dueOn, today)}</p>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      </div>

      <Panel>
        <PanelHeader title="Recent recruiting activity" icon={<Activity />} description="Logged by athletes and staff." action={<DemoTag />} />
        <PanelBody>
          <ul className="grid gap-x-8 md:grid-cols-2">
            {state.activity.slice(0, 10).map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 border-b border-line py-2.5">
                <Link href={`/coordinator/athletes/${e.athleteId}`} className="min-w-0 text-sm text-ink hover:text-primary-text">{e.summary}</Link>
                <span className="shrink-0 text-[0.75rem] text-subtle">{timeAgo(e.at)}</span>
              </li>
            ))}
          </ul>
        </PanelBody>
      </Panel>
    </div>
  );
}
