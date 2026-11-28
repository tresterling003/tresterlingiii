"use client";

import { Send } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Meter } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { useConsole } from "@/components/shell/console";
import { NotificationInbox } from "@/components/shell/notification-center";
import { useToday } from "@/lib/data/hooks";
import { dueLabel, timeAgo } from "@/lib/dates";
import { PIPELINE_LANES, POSITION_GROUPS, positionGroupOf } from "@/lib/domain";
import { athleteRows } from "@/lib/logic/program-stats";
import { athleteGrade, GRADE_LABELS } from "@/lib/logic/stage";
import { laneOf } from "@/lib/logic/tracker";
import type { GradeLevel } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Program-wide pipeline: live aggregation of every athlete's demo tracker. */
export function PipelinePreview() {
  const { state } = useConsole();
  const today = useToday();
  const grades: GradeLevel[] = [12, 11, 10, 9];
  const table = useMemo(() => {
    const byGrade = new Map<GradeLevel, Record<string, number>>();
    for (const g of grades) byGrade.set(g, Object.fromEntries(PIPELINE_LANES.map((l) => [l.id, 0])));
    for (const c of state.contacts) {
      const a = state.athletes.find((x) => x.id === c.athleteId);
      const g = a ? athleteGrade(a, today) : null;
      if (g) byGrade.get(g)![laneOf(c)]!++;
    }
    return byGrade;
  }, [state, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const totals = PIPELINE_LANES.map((l) => grades.reduce((n, g) => n + table.get(g)![l.id]!, 0));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {PIPELINE_LANES.map((l, i) => (
          <div key={l.id} className="rounded-md border border-line p-3">
            <p className="font-display text-sm uppercase tracking-[0.04em] text-muted">{l.label}</p>
            <p className="text-2xl font-semibold text-ink">{totals[i]}</p>
            <p className="text-[0.75rem] text-muted">{l.description}</p>
          </div>
        ))}
      </div>
      <div className="scrollbar-thin overflow-x-auto rounded-md border border-line">
        <table className="w-full min-w-[560px] text-left text-sm tabular-nums">
          <caption className="sr-only">Recruiting relationships by class and pipeline stage</caption>
          <thead className="border-b border-line bg-surface-2 text-[0.75rem] uppercase tracking-wide text-muted">
            <tr><th className="px-3 py-2">Class</th>{PIPELINE_LANES.map((l) => <th key={l.id} className="px-3 py-2 text-right">{l.label}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {grades.map((g) => (
              <tr key={g}>
                <th scope="row" className="px-3 py-2 font-medium text-ink">{GRADE_LABELS[g]}s</th>
                {PIPELINE_LANES.map((l) => <td key={l.id} className="px-3 py-2 text-right text-ink">{table.get(g)![l.id]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[0.75rem] text-subtle">Live totals from the fictional demo trackers. Drill-down by athlete is available today from <Link href="/coordinator/athletes" className="font-semibold text-primary-text hover:underline">Athletes</Link>.</p>
    </div>
  );
}

export function AssignmentsPreview() {
  const { state } = useConsole();
  const today = useToday();
  const rows = athleteRows(state, today);
  return (
    <ul className="divide-y divide-line rounded-md border border-line">
      {state.assignments.map((a) => {
        const eligible = rows.filter((r) => !a.gradeLevels || (r.grade && a.gradeLevels.includes(r.grade)));
        const done = eligible.filter((r) => a.completedBy.includes(r.athlete.id)).length;
        const p = eligible.length ? Math.round((done / eligible.length) * 100) : 0;
        return (
          <li key={a.id} className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center">
            <div className="min-w-0">
              <p className="font-semibold text-ink">{a.title}</p>
              <p className="text-[0.8125rem] text-muted">{a.description}</p>
              <p className="mt-1 text-[0.75rem] text-subtle">{a.gradeLevels ? a.gradeLevels.map((g) => `${GRADE_LABELS[g]}s`).join(", ") : "All athletes"} · {dueLabel(a.dueOn, today)}</p>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[0.8125rem]"><span className="text-muted">{done} of {eligible.length} complete</span><span className="font-semibold text-ink">{p}%</span></div>
              <Meter value={p} label={`${a.title} completion`} size="sm" />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function AnnouncementsPreview() {
  const { state } = useConsole();
  return (
    <ul className="divide-y divide-line rounded-md border border-line">
      {state.announcements.map((a) => (
        <li key={a.id} className="px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-ink">{a.title}</p>
            {a.priority === "high" ? <Badge tone="warning">Priority</Badge> : null}
            <Badge tone="muted">{a.audienceLabel}</Badge>
          </div>
          <p className="mt-0.5 text-sm text-muted">{a.body}</p>
          <p className="mt-1 text-[0.75rem] text-subtle">{a.author} · {timeAgo(a.createdAt)} · shown on athlete dashboards</p>
        </li>
      ))}
    </ul>
  );
}

type Audience = "all" | "grade" | "position" | "incomplete_profile" | "inactive";

/** Notification Center: the coordinator's own inbox (works) + compose preview (no delivery). */
export function NotificationCenterAdmin() {
  const { state } = useConsole();
  const today = useToday();
  const [tab, setTab] = useState<"inbox" | "compose">("inbox");
  const [audience, setAudience] = useState<Audience>("all");
  const [grade, setGrade] = useState<GradeLevel>(11);
  const [group, setGroup] = useState("WR");
  const rows = athleteRows(state, today);
  const recipients = rows.filter((r) => {
    switch (audience) {
      case "all": return true;
      case "grade": return r.grade === grade;
      case "position": return positionGroupOf(r.athlete.basic.primaryPosition) === group;
      case "incomplete_profile": return r.athlete.onboarding.status !== "complete" || r.completion < 80;
      case "inactive": return r.inactive;
    }
  });
  const control = "h-9 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink";
  return (
    <div>
      <div className="mb-4">
        <Segmented label="Notification Center" value={tab} onChange={setTab} options={[{ id: "inbox", label: "My inbox" }, { id: "compose", label: "Send to athletes" }]} />
      </div>
      {tab === "inbox" ? <NotificationInbox /> : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="space-y-4 rounded-lg border border-line bg-surface p-4 shadow-1">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm font-semibold text-ink" htmlFor="aud">Audience</label>
              <select id="aud" className={control} value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
                <option value="all">All athletes</option>
                <option value="grade">A class</option>
                <option value="position">A position group</option>
                <option value="incomplete_profile">Incomplete profiles</option>
                <option value="inactive">Inactive athletes</option>
              </select>
              {audience === "grade" ? (
                <select aria-label="Class" className={control} value={grade} onChange={(e) => setGrade(Number(e.target.value) as GradeLevel)}>
                  {([12, 11, 10, 9] as GradeLevel[]).map((g) => <option key={g} value={g}>{GRADE_LABELS[g]}s</option>)}
                </select>
              ) : null}
              {audience === "position" ? (
                <select aria-label="Position group" className={control} value={group} onChange={(e) => setGroup(e.target.value)}>
                  {POSITION_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                </select>
              ) : null}
            </div>
            <div className="space-y-2" aria-hidden>
              <div className="h-10 rounded-md border border-line bg-surface-2 px-3 py-2 text-sm text-subtle">Notification title</div>
              <div className="h-24 rounded-md border border-line bg-surface-2 px-3 py-2 text-sm text-subtle">Message</div>
              <div className="flex flex-wrap gap-2">
                {["Resource link", "Attach assignment", "Deadline", "Priority", "Delivery method", "Send now / schedule"].map((x) => <span key={x} className="rounded-md border border-line bg-surface-2 px-2.5 py-1.5 text-[0.8125rem] text-subtle">{x}</span>)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
              <Button disabled title="Delivery arrives in Phase 4"><Send aria-hidden />Review and send</Button>
              <span className="text-[0.8125rem] text-muted">Sending is disabled — no notifications are delivered in demo mode.</span>
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4 shadow-1">
            <p className="text-sm font-semibold text-ink">Recipient preview</p>
            <p className="text-[0.8125rem] text-muted"><span className="text-xl font-semibold text-ink" data-testid="recipient-count">{recipients.length}</span> athletes match this audience</p>
            <ul className="scrollbar-thin mt-3 max-h-64 divide-y divide-line overflow-y-auto rounded-md border border-line">
              {recipients.map((r) => (
                <li key={r.athlete.id} className={cn("flex justify-between px-3 py-1.5 text-sm")}>
                  <span className="text-ink">{r.name}</span>
                  <span className="text-muted">{r.athlete.basic.gradYear ?? "—"} · {r.athlete.basic.primaryPosition || "—"}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
