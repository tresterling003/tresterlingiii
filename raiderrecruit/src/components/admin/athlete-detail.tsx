"use client";

import { ArrowLeft, Eye, Lock, ShieldCheck, Star, UserX } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { NextActionList } from "@/components/dashboard/next-actions";
import { MeasurementValue } from "@/components/profile/profile-view";
import { TrackerBoard } from "@/components/tracker/tracker-view";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Avatar, EmptyState, StatTile } from "@/components/ui/misc";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Meter, ProgressRing } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { useConsole } from "@/components/shell/console";
import { stageForGrade } from "@/config/roadmap";
import { can } from "@/lib/auth/permissions";
import { logAthleteView, verifyMeasurement } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { daysBetween, formatDate, timeAgo } from "@/lib/dates";
import {
  AID_OPTIONS, DIVISIONS, ELIGIBILITY_OPTIONS, GPA_SCALES, MEASUREMENTS, PUBLIC_FIELDS, TRAVEL_OPTIONS, formatHeight, positionLabel,
} from "@/lib/domain";
import { profileCompletion } from "@/lib/logic/completion";
import { nextActions } from "@/lib/logic/next-actions";
import { outreachStatus, planProgress } from "@/lib/logic/outreach";
import { athleteGrade, GRADE_LABELS } from "@/lib/logic/stage";
import { trackerSummary } from "@/lib/logic/tracker";
import type { Athlete } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EmailStatusBadge } from "@/components/email/shared";
import { InviteLinkFor, RemovePlayer } from "./roster-tools";

type Tab = "overview" | "profile" | "tracker" | "emails" | "film";

export function AthleteDetail({ athleteId }: { athleteId: string }) {
  const { state, user } = useConsole();
  const today = useToday();
  const [tab, setTab] = useState<Tab>("overview");
  const athlete = state.athletes.find((a) => a.id === athleteId) ?? null;

  useEffect(() => {
    if (athlete) logAthleteView(user.id, athlete.id);
  }, [athlete?.id, user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const contacts = useMemo(() => state.contacts.filter((c) => c.athleteId === athleteId), [state.contacts, athleteId]);

  if (!athlete) {
    return (
      <EmptyState icon={<UserX />} title="Athlete not found" action={<ButtonLink href="/coordinator/athletes" variant="secondary">Back to athletes</ButtonLink>}>
        This record may have been removed, or the link is incorrect.
      </EmptyState>
    );
  }
  if (!can(user, "athlete.read", athlete)) {
    return <EmptyState icon={<Lock />} title="Not authorized">You don&apos;t have access to this athlete&apos;s record.</EmptyState>;
  }

  const name = `${athlete.basic.firstName} ${athlete.basic.lastName}`.trim() || "Unnamed athlete";
  const grade = athleteGrade(athlete, today);
  const stage = stageForGrade(grade);
  const completion = profileCompletion(athlete, today);
  const summary = trackerSummary(contacts, today);
  const done = state.roadmapProgress[athlete.id] ?? [];
  const plan = stage ? planProgress(stage, done, { athlete, contacts: state.contacts, emails: state.emails, campRsvps: state.campRsvps, today }) : null;
  const outreach = outreachStatus(athlete, grade, state.contacts, state.emails, today);
  const actions = nextActions({ athlete, contacts, assignments: state.assignments, deadlines: state.deadlines, camps: state.camps, today, emails: state.emails, collegeListSize: state.colleges.length });
  const activity = state.activity.filter((e) => e.athleteId === athlete.id).slice(0, 6);
  const inactiveDays = daysBetween(athlete.lastActiveAt.slice(0, 10), today);

  return (
    <div className="animate-fade-up">
      <Link href="/coordinator/athletes" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />All athletes
      </Link>

      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar name={name} size={56} className="text-xl" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow text-steel-500 dark:text-steel-300">{[athlete.basic.gradYear && `Class of ${athlete.basic.gradYear}`, grade && GRADE_LABELS[grade], athlete.basic.primaryPosition && positionLabel(athlete.basic.primaryPosition), athlete.basic.jerseyNumber && `#${athlete.basic.jerseyNumber}`].filter(Boolean).join(" · ") || "Profile not started"}</p>
          <h1 className="font-display text-[1.875rem] uppercase text-ink" data-testid="athlete-name">{name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted">
            {athlete.onboarding.status === "complete" ? <Badge tone="success">Onboarded</Badge> : <Badge tone="warning">Onboarding {athlete.onboarding.status === "in_progress" ? "in progress" : "not started"}</Badge>}
            <span>Last active {timeAgo(athlete.lastActiveAt)}</span>
            {inactiveDays >= 21 ? <Badge tone="danger">Inactive</Badge> : null}
          </div>
        </div>
      </div>

      <div className="mb-5 space-y-3">
        <InviteLinkFor u={state.users.find((u) => u.id === athlete.userId)} />
        <div className="flex flex-wrap items-center gap-2">
          {can(user, "program.publish") ? <ButtonLink href={`/coordinator/outreach?player=${athlete.id}`} size="sm" data-testid="recommend-player"><Star aria-hidden />Recommend to colleges</ButtonLink> : null}
          {can(user, "roster.manage") ? <RemovePlayer athleteId={athlete.id} name={name} /> : null}
        </div>
      </div>

      <div className="mb-5 flex items-start gap-2.5 rounded-md border border-line bg-surface px-3.5 py-3 text-[0.8125rem] text-muted shadow-1">
        <Eye className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
        <p><span className="font-semibold text-ink">Authorized coordinator view.</span> You can see this athlete&apos;s full record, including private academic information, because you are their recruiting coordinator. Record views and verifications are written to the administrative activity log. Editing stays with the athlete.</p>
      </div>

      <div className="mb-5">
        <Segmented<Tab>
          label="Athlete record sections"
          value={tab}
          onChange={setTab}
          options={[
            { id: "overview", label: "Overview" },
            { id: "profile", label: "Profile" },
            { id: "tracker", label: `Schools (${contacts.length})` },
            { id: "emails", label: `Emails (${state.emails.filter((e) => e.athleteId === athlete.id).length})` },
            { id: "film", label: "Film & camps" },
          ]}
        />
      </div>

      {tab === "overview" ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatTile label="Schools contacted" value={summary.contacted} context={`${summary.total} tracked`} />
            <StatTile label="Coach responses" value={summary.responses} />
            <StatTile label="Follow-ups due" value={summary.followUpsDue} tone={summary.followUpsDue ? "warning" : undefined} />
            <StatTile label="Interest" value={summary.interest} />
            <StatTile label="Offers" value={summary.offers} context={summary.committed ? "Committed" : undefined} />
          </div>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Panel>
              <PanelHeader title="What this athlete sees next" description="Their personalized action list, read-only." />
              <PanelBody><NextActionList actions={actions} readOnly /></PanelBody>
            </Panel>
            <div className="space-y-5">
              <Panel>
                <PanelHeader title="Progress" />
                <PanelBody className="space-y-4">
                  <div className="flex items-center gap-4">
                    <ProgressRing value={plan?.percent ?? 0} label="Stage checklist" size={72} stroke={7}>
                      <span className="text-sm font-semibold text-ink">{plan ? `${plan.doneCount}/${plan.total}` : "—"}</span>
                    </ProgressRing>
                    <div>
                      <p className="eyebrow text-primary-text">{stage?.classLabel ?? "No stage"}</p>
                      <p className="font-display text-lg uppercase text-ink">{stage?.name ?? "Graduation year missing"}</p>
                      <p className="text-[0.8125rem] text-muted" data-testid="outreach-line">{outreach.active.length} schools · {outreach.sent} emails sent · {outreach.daysSinceOutreach === null ? "hasn't reached out yet" : `last reached out ${outreach.daysSinceOutreach === 0 ? "today" : `${outreach.daysSinceOutreach}d ago`}`}</p>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-sm"><span className="font-medium text-ink">Profile completion</span><span className="font-semibold text-ink">{completion.percent}%</span></div>
                    <Meter value={completion.percent} label="Profile completion" />
                    {completion.missing.length ? <p className="mt-1.5 text-[0.75rem] text-muted">Missing: {completion.missing.map((m) => m.label).join(", ")}</p> : null}
                  </div>
                </PanelBody>
              </Panel>
              <Panel>
                <PanelHeader title="Recent activity" />
                <PanelBody>
                  {activity.length ? (
                    <ul className="divide-y divide-line">
                      {activity.map((e) => (
                        <li key={e.id} className="flex justify-between gap-3 py-2 text-sm first:pt-0"><span className="text-ink">{e.summary}</span><span className="shrink-0 text-[0.75rem] text-subtle">{timeAgo(e.at)}</span></li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-muted">No recent activity.</p>}
                </PanelBody>
              </Panel>
            </div>
          </div>
        </div>
      ) : null}

      {tab === "profile" ? <ProfileReadOnly athlete={athlete} /> : null}
      {tab === "emails" ? <AthleteEmails athleteId={athlete.id} /> : null}
      {tab === "film" ? <AthleteFilmAndCamps athlete={athlete} /> : null}
      {tab === "tracker" ? (
        contacts.length ? <TrackerBoard contacts={contacts} today={today} readOnlyNote="" /> : <Panel><EmptyState title="No schools tracked yet">This athlete hasn&apos;t added any schools to their tracker.</EmptyState></Panel>
      ) : null}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const empty = children === null || children === undefined || children === "";
  return (
    <div className="grid grid-cols-[150px_1fr] gap-3 py-2 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className={empty ? "italic text-subtle" : "text-ink"}>{empty ? "Not added" : children}</dd>
    </div>
  );
}

function ProfileReadOnly({ athlete }: { athlete: Athlete }) {
  const { user } = useConsole();
  const toast = useToast();
  const b = athlete.basic, a = athlete.athletic, ac = athlete.academic, r = athlete.recruiting;
  const canPrivate = can(user, "athlete.read_private", athlete);
  const canVerify = can(user, "athlete.verify_measurement", athlete);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel>
        <PanelHeader title="Basic information" />
        <PanelBody>
          <dl className="divide-y divide-line">
            <Row label="Name">{`${b.firstName} ${b.lastName}`.trim()}</Row>
            <Row label="Graduation year">{b.gradYear}</Row>
            <Row label="Primary position">{b.primaryPosition ? positionLabel(b.primaryPosition) : null}</Row>
            <Row label="Secondary position">{b.secondaryPosition ? positionLabel(b.secondaryPosition) : null}</Row>
            <Row label="Jersey">{b.jerseyNumber ? `#${b.jerseyNumber}` : null}</Row>
          </dl>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Athletic information" description={canVerify ? "Verify measurements you recorded at a supervised session." : undefined} />
        <PanelBody>
          <dl className="divide-y divide-line">
            <Row label="Height / weight">{a.heightIn !== null || a.weightLb !== null ? `${formatHeight(a.heightIn)} · ${a.weightLb ?? "—"} lb` : null}</Row>
            {MEASUREMENTS.map((m) => (
              <div key={m.key} className="grid grid-cols-[150px_1fr_auto] items-center gap-3 py-2 text-sm">
                <dt className="text-muted">{m.label}</dt>
                <dd className={a[m.key].value === null ? "italic text-subtle" : "text-ink"}>{a[m.key].value === null ? "Not added" : <MeasurementValue athlete={athlete} k={m.key} />}</dd>
                {canVerify && a[m.key].value !== null && a[m.key].source !== "verified" ? (
                  <Button size="sm" variant="secondary" data-testid={`verify-${m.key}`} onClick={() => {
                    const res = verifyMeasurement(user.id, athlete.id, m.key);
                    toast(res.ok ? `${m.label} verified` : res.error, res.ok ? "success" : "error");
                  }}>
                    <ShieldCheck aria-hidden />Verify
                  </Button>
                ) : <span />}
              </div>
            ))}
            <Row label="Statistics">{a.stats}</Row>
            <Row label="Awards">{a.awards}</Row>
            <Row label="Other sports">{a.otherSports}</Row>
          </dl>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title={<span className="inline-flex items-center gap-2">Academic information <Badge tone="primary" icon={<Lock aria-hidden />}>Private</Badge></span>} description="Visible to the athlete and their coordinator only." />
        <PanelBody>
          {canPrivate ? (
            <dl className="divide-y divide-line">
              <Row label="GPA">{ac.gpa !== null ? `${ac.gpa} (${GPA_SCALES.find((s) => s.id === ac.gpaScale)!.label})` : null}</Row>
              <Row label="Intended major">{ac.intendedMajor}</Row>
              <Row label="SAT / ACT">{ac.sat || ac.act ? `${ac.sat ?? "—"} / ${ac.act ?? "—"}` : null}</Row>
              <Row label="Eligibility">{ELIGIBILITY_OPTIONS.find((o) => o.id === ac.eligibilityStatus)?.label}</Row>
              <Row label="Interests">{ac.academicInterests}</Row>
            </dl>
          ) : <p className="text-sm text-muted">Restricted.</p>}
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Recruiting information" />
        <PanelBody>
          <dl className="divide-y divide-line">
            <Row label="Hudl">{r.hudlUrl ? <a className="break-all text-primary-text hover:underline" href={r.hudlUrl} target="_blank" rel="noopener noreferrer">{r.hudlUrl}</a> : null}</Row>
            <Row label="Highlight film">{r.highlightUrl ? <a className="break-all text-primary-text hover:underline" href={r.highlightUrl} target="_blank" rel="noopener noreferrer">{r.highlightUrl}</a> : null}</Row>
            <Row label="Divisions">{r.preferredDivisions.map((d) => DIVISIONS.find((x) => x.id === d)!.short).join(", ")}</Row>
            <Row label="Travel">{TRAVEL_OPTIONS.find((o) => o.id === r.travelPreference)?.label}</Row>
            <Row label="Financial aid">{AID_OPTIONS.find((o) => o.id === r.aidImportance)?.label}</Row>
            <Row label="Goals">{r.goals}</Row>
          </dl>
        </PanelBody>
      </Panel>
      <Panel className="lg:col-span-2">
        <PanelHeader title="Future public profile choices" description="What the athlete opted to share once public pages exist. Nothing is public today." />
        <PanelBody>
          <ul className="flex flex-wrap gap-1.5">
            {PUBLIC_FIELDS.map((f) => {
              const on = athlete.publicFields.includes(f.key);
              return <li key={f.key}><span className={cn("inline-flex rounded-[4px] border px-2 py-0.5 text-[0.75rem] font-medium", on ? "border-success/40 bg-success-soft text-success" : "border-line text-subtle")}>{f.label}: {on ? "shared" : "private"}</span></li>;
            })}
          </ul>
          <p className="mt-2 text-[0.75rem] text-subtle">Profile last updated {formatDate(athlete.updatedAt, { month: "short", day: "numeric", year: "numeric" })}.</p>
        </PanelBody>
      </Panel>
    </div>
  );
}

function AthleteEmails({ athleteId }: { athleteId: string }) {
  const { state } = useConsole();
  const emails = state.emails.filter((e) => e.athleteId === athleteId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [open, setOpen] = useState<string | null>(null);
  if (!emails.length) return <Panel><EmptyState title="No emails yet">Emails this athlete prepares show here with their status.</EmptyState></Panel>;
  return (
    <Panel>
      <ul className="divide-y divide-line" data-testid="athlete-emails">
        {emails.map((e) => (
          <li key={e.id} className="px-4 py-3">
            <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)} className="flex w-full items-start gap-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink">{e.to.school}</span>
                <span className="block truncate text-sm text-muted">{e.subject}</span>
                <span className="block text-[0.75rem] text-subtle">To {e.to.name} · {formatDate(e.sentAt ?? e.createdAt, { month: "short", day: "numeric", year: "numeric" })}</span>
              </span>
              <EmailStatusBadge status={e.status} />
            </button>
            {open === e.id ? <pre className="mt-3 whitespace-pre-wrap rounded-md bg-surface-2 p-3 font-sans text-sm leading-relaxed text-ink">{e.body}</pre> : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function AthleteFilmAndCamps({ athlete }: { athlete: Athlete }) {
  const { state } = useConsole();
  const reviews = state.filmReviews.filter((r) => r.athleteId === athlete.id);
  const rsvps = state.campRsvps.filter((r) => r.athleteId === athlete.id);
  const label = { interested: "Interested", registered: "Registered", attended: "Attended", not_going: "Not going" } as const;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel>
        <PanelHeader title="Film" description={athlete.recruiting.highlightUrl || athlete.recruiting.hudlUrl || "No film link yet"} />
        <PanelBody>
          {reviews.length ? (
            <ul className="space-y-3">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-md border border-line p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <a href={r.filmUrl} target="_blank" rel="noopener noreferrer" className="truncate font-semibold text-primary-text hover:underline">{r.filmUrl}</a>
                    <Badge tone={r.status === "reviewed" ? "success" : "warning"}>{r.status === "reviewed" ? "Reviewed" : "Waiting"}</Badge>
                  </div>
                  {r.note ? <p className="mt-1 text-muted">&ldquo;{r.note}&rdquo;</p> : null}
                  {r.working ? <p className="mt-2 text-ink"><span className="font-semibold">Working: </span>{r.working}</p> : null}
                  {r.fixNext ? <p className="mt-1 text-ink"><span className="font-semibold">Fix next: </span>{r.fixNext}</p> : null}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No film review requests yet.</p>}
          <ButtonLink href="/coordinator/highlights" variant="secondary" size="sm" className="mt-3">Open Highlight Reviews</ButtonLink>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Camps" />
        <PanelBody>
          {rsvps.length ? (
            <ul className="divide-y divide-line text-sm">
              {rsvps.map((r) => {
                const camp = state.camps.find((c) => c.id === r.campId);
                return camp ? (
                  <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0"><span className="block truncate font-semibold text-ink">{camp.name}</span><span className="text-[0.75rem] text-muted">{formatDate(camp.startsOn, { month: "short", day: "numeric" })}</span></span>
                    <Badge tone={r.status === "registered" || r.status === "attended" ? "success" : "neutral"}>{label[r.status]}</Badge>
                  </li>
                ) : null;
              })}
            </ul>
          ) : <p className="text-sm text-muted">Hasn&apos;t marked any camps yet.</p>}
        </PanelBody>
      </Panel>
    </div>
  );
}
