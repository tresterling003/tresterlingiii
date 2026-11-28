"use client";

import {
  ArrowRight, Bell, CalendarClock, ChevronRight, Film, Kanban, Mail, Megaphone, MessageSquare, School,
  Send, Sparkles, Star, Target, Tent, Trophy, UserRound,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { DemoTag, SampleTag } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { StatTile } from "@/components/ui/misc";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Meter, ProgressRing } from "@/components/ui/progress";
import { useAthleteConsole } from "@/components/shell/console";
import { NotificationRow, useMyNotifications } from "@/components/shell/notifications";
import { stageForGrade } from "@/config/roadmap";
import { markNotificationRead } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { daysBetween, dueLabel, formatDate, greeting, timeAgo } from "@/lib/dates";
import { divisionShort, positionLabel } from "@/lib/domain";
import { profileCompletion } from "@/lib/logic/completion";
import { goalsFor, suggestedGoals } from "@/lib/logic/goals";
import { nextActions } from "@/lib/logic/next-actions";
import { athleteGrade, GRADE_LABELS, seasonWindow } from "@/lib/logic/stage";
import { trackerSummary } from "@/lib/logic/tracker";
import { useRouter } from "next/navigation";
import { NextActionList } from "./next-actions";

export function AthleteDashboard() {
  const { state, athlete, user } = useAthleteConsole();
  const today = useToday();
  const router = useRouter();
  const notifications = useMyNotifications();

  const grade = athleteGrade(athlete, today);
  const stage = stageForGrade(grade);
  const season = seasonWindow(today);
  const completion = profileCompletion(athlete);
  const contacts = useMemo(() => state.contacts.filter((c) => c.athleteId === athlete.id), [state.contacts, athlete.id]);
  const summary = trackerSummary(contacts, today);
  const actions = useMemo(
    () => nextActions({ athlete, contacts, assignments: state.assignments, deadlines: state.deadlines, camps: state.camps, today, emails: state.emails }),
    [athlete, contacts, state.assignments, state.deadlines, state.camps, state.emails, today],
  );
  const done = state.roadmapProgress[athlete.id] ?? [];
  const stageDone = stage ? stage.milestones.filter((m) => done.includes(m.id)).length : 0;
  const stagePct = stage ? Math.round((stageDone / stage.milestones.length) * 100) : 0;
  const goals = goalsFor(state.weeklyGoals, athlete.id);

  const deadlines = state.deadlines
    .filter((d) => (!d.athleteId || d.athleteId === athlete.id) && (!d.gradeLevels || (grade && d.gradeLevels.includes(grade))))
    .filter((d) => daysBetween(today, d.dueOn) >= 0)
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
    .slice(0, 4);
  const camps = [...state.camps].sort((a, b) => a.startsOn.localeCompare(b.startsOn)).slice(0, 3);
  const announcements = [...state.announcements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);

  const first = athlete.basic.firstName;
  const identity = [
    athlete.basic.gradYear ? `Class of ${athlete.basic.gradYear}` : null,
    athlete.basic.primaryPosition ? positionLabel(athlete.basic.primaryPosition) : null,
    athlete.basic.jerseyNumber ? `#${athlete.basic.jerseyNumber}` : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Welcome */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {identity ? <p className="eyebrow mb-1.5 text-primary-text">{identity}</p> : null}
          <h1 className="font-display text-[1.875rem] uppercase text-ink sm:text-[2.125rem]">{first ? `${greeting()}, ${first}` : "Welcome to RaiderRecruit"}</h1>
          <p className="mt-1.5 max-w-2xl text-[0.9375rem] text-muted">
            {stage ? <><span className="font-semibold text-ink">{GRADE_LABELS[stage.grade]} year · {stage.name}.</span> </> : null}
            {season.label}: {season.focus}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <ButtonLink href="/athlete/profile" variant="secondary"><UserRound aria-hidden />My profile</ButtonLink>
          <ButtonLink href="/athlete/tracker"><Kanban aria-hidden />Tracker</ButtonLink>
        </div>
      </div>

      {/* What you need to do next + progress */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <Panel className="overflow-hidden border-t-[3px] border-t-primary" aria-labelledby="next-heading">
          <PanelHeader
            id="next-heading"
            title={<span className="text-[1.375rem]">What You Need To Do Next</span>}
            description={actions.length ? `${actions.length} ${actions.length === 1 ? "item" : "items"}, most important first.` : "Nothing urgent right now."}
            icon={<Target />}
          />
          <PanelBody>
            <NextActionList actions={actions} />
          </PanelBody>
        </Panel>

        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Your progress" action={<Link href="/athlete/roadmap" className="text-[0.8125rem] font-semibold text-primary-text hover:underline">Roadmap</Link>} />
            <PanelBody className="space-y-5">
              <div className="flex items-center gap-4">
                <ProgressRing value={stagePct} label="Stage checklist completion">
                  <span className="text-xl font-semibold leading-none text-ink">{stagePct}%</span>
                </ProgressRing>
                <div className="min-w-0">
                  <p className="eyebrow text-primary-text">{stage ? `${stage.classLabel} stage` : "Stage"}</p>
                  <p className="font-display text-xl uppercase text-ink">{stage?.name ?? "Set your graduation year"}</p>
                  <p className="text-[0.8125rem] text-muted">{stage ? `${stageDone} of ${stage.milestones.length} checklist milestones complete` : "Add your graduation year to unlock your roadmap."}</p>
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <span className="text-sm font-medium text-ink">Profile completion</span>
                  <span className="text-sm font-semibold text-ink">{completion.percent}%</span>
                </div>
                <Meter value={completion.percent} label="Profile completion" />
                <p className="mt-1.5 text-[0.8125rem] text-muted">{completion.filled} of {completion.total} key fields · <Link href="/athlete/profile" className="font-semibold text-primary-text hover:underline">Complete profile</Link></p>
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="This week's goals" description={goals.length ? "Set by your recruiting coordinator." : "Suggested for your stage."} />
            <PanelBody>
              {goals.length ? (
                <ul className="space-y-3.5">
                  {goals.map((g) => (
                    <li key={g.id}>
                      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-ink">{g.label}</span>
                        <span className="shrink-0 font-semibold text-ink">{g.current}/{g.target}</span>
                      </div>
                      <Meter value={(g.current / g.target) * 100} label={g.label} size="sm" tone={g.current >= g.target ? "success" : "primary"} />
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="space-y-2">
                  {suggestedGoals(grade).map((g) => (
                    <li key={g} className="flex gap-2.5 text-sm text-ink"><Star className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />{g}</li>
                  ))}
                </ul>
              )}
            </PanelBody>
          </Panel>
        </div>
      </div>

      {/* Recruiting snapshot */}
      <section aria-labelledby="snapshot-heading">
        <div className="mb-3 flex items-end justify-between gap-2">
          <h2 id="snapshot-heading" className="font-display text-[1.0625rem] uppercase tracking-[0.03em] text-ink">Recruiting snapshot</h2>
          <Link href="/athlete/tracker" className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-primary-text hover:underline">Open tracker<ChevronRight className="size-4" aria-hidden /></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <StatTile label="Schools contacted" value={summary.contacted} context={`${summary.total} schools tracked`} icon={<Send aria-hidden />} />
          <StatTile label="Coach responses" value={summary.responses} context="Programs that replied" icon={<MessageSquare aria-hidden />} />
          <StatTile label="Follow-ups due" value={summary.followUpsDue} context={summary.followUpsDue ? "Needs attention" : "All caught up"} icon={<CalendarClock aria-hidden />} tone={summary.followUpsDue ? "warning" : undefined} />
          <StatTile label="Recruiting interest" value={summary.interest} context="Programs showing interest" icon={<Sparkles aria-hidden />} />
          <StatTile label="Offers received" value={summary.offers} context={summary.committed ? "Committed" : "Logged in your tracker"} icon={<Trophy aria-hidden />} tone={summary.offers ? "success" : undefined} />
        </div>
      </section>

      {/* Deadlines, camps, announcements */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel>
          <PanelHeader title="Upcoming deadlines" icon={<CalendarClock />} />
          <PanelBody>
            {deadlines.length ? (
              <ul className="divide-y divide-line">
                {deadlines.map((d) => {
                  const days = daysBetween(today, d.dueOn);
                  return (
                    <li key={d.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                      <DateChip iso={d.dueOn} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">{d.title}</p>
                        <p className={days <= 3 ? "text-[0.8125rem] font-semibold text-warning" : "text-[0.8125rem] text-muted"}>{dueLabel(d.dueOn, today)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted">No upcoming deadlines.</p>}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Upcoming camps" icon={<Tent />} action={<SampleTag />} />
          <PanelBody>
            <ul className="divide-y divide-line">
              {camps.map((c) => (
                <li key={c.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-ink">{c.name}</p>
                    <span className={c.cost === 0 ? "shrink-0 text-[0.8125rem] font-semibold text-success" : "shrink-0 text-[0.8125rem] font-semibold text-ink"}>{c.cost === 0 ? "Free" : `$${c.cost}`}</span>
                  </div>
                  <p className="text-[0.8125rem] text-muted">{formatDate(c.startsOn)} · {c.city}, {c.state} · {divisionShort(c.division)}</p>
                  <p className="text-[0.75rem] text-subtle">Register by {formatDate(c.registrationDeadline)}{c.cost ? " · external expense, paid to the host" : ""}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-line pt-3 text-[0.75rem] text-subtle">Fictional sample camps. Verified listings arrive with Camp Finder (Phase 8).</p>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="From your coordinator" icon={<Megaphone />} />
          <PanelBody>
            <ul className="divide-y divide-line">
              {announcements.map((a) => (
                <li key={a.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-ink">{a.title}</p>
                    {a.priority === "high" ? <span className="size-1.5 rounded-full bg-warning" aria-label="Priority" /> : null}
                  </div>
                  <p className="mt-0.5 text-[0.8125rem] text-muted">{a.body}</p>
                  <p className="mt-1 text-[0.75rem] text-subtle">{a.author} · {a.audienceLabel} · {timeAgo(a.createdAt)}</p>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      </div>

      {/* Notifications + quick tools */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel className="overflow-hidden">
          <PanelHeader
            title="Recent notifications"
            icon={<Bell />}
            action={<div className="flex items-center gap-2"><DemoTag /><Link href="/athlete/notifications" className="text-[0.8125rem] font-semibold text-primary-text hover:underline">View all</Link></div>}
          />
          <div className="divide-y divide-line border-t border-line">
            {notifications.all.slice(0, 4).map((n) => (
              <NotificationRow key={n.id} n={n} compact onOpen={(x) => { if (!x.readAt) markNotificationRead(user.id, x.id); if (x.href) router.push(x.href); }} />
            ))}
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Quick tools" />
          <PanelBody>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <QuickTool href="/athlete/profile" icon={<UserRound />} label="Update profile" />
              <QuickTool href="/athlete/tracker" icon={<Kanban />} label="Recruiting tracker" />
              <QuickTool href="/athlete/colleges" icon={<School />} label="College Finder" soon />
              <QuickTool href="/athlete/email" icon={<Mail />} label="Email Center" />
              <QuickTool href="/athlete/highlights" icon={<Film />} label="Highlight Lab" soon />
              <QuickTool href="/athlete/camps" icon={<Tent />} label="Camp Finder" soon />
            </div>
          </PanelBody>
        </Panel>
      </div>
    </div>
  );
}

function DateChip({ iso }: { iso: string }) {
  return (
    <span className="grid w-11 shrink-0 overflow-hidden rounded-md border border-line text-center">
      <span className="bg-surface-3 py-0.5 text-[0.625rem] font-bold uppercase tracking-wider text-muted">{formatDate(iso, { month: "short" })}</span>
      <span className="py-1 font-display text-lg leading-none text-ink">{formatDate(iso, { day: "numeric" })}</span>
    </span>
  );
}

function QuickTool({ href, icon, label, soon }: { href: string; icon: React.ReactNode; label: string; soon?: boolean }) {
  return (
    <Link href={href} className="group flex items-center gap-2.5 rounded-md border border-line px-3 py-2.5 transition-colors hover:border-primary/50 hover:bg-surface-2">
      <span className="text-primary-text [&_svg]:size-[18px]">{icon}</span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{label}</span>
      {soon ? <span className="text-[0.625rem] font-semibold uppercase tracking-wider text-subtle">Soon</span> : <ArrowRight className="size-4 text-subtle group-hover:text-primary-text" aria-hidden />}
    </Link>
  );
}
