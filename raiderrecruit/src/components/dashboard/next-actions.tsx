"use client";

import { ArrowRight, CalendarClock, CheckCircle2, ClipboardList, Film, Gauge, Mail, MessageSquare, Send, Tent, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { NextAction } from "@/lib/logic/next-actions";
import { cn } from "@/lib/utils";

const ICON: Record<NextAction["category"], typeof Film> = {
  profile: UserRound,
  follow_up: MessageSquare,
  assignment: ClipboardList,
  deadline: CalendarClock,
  camp: Tent,
  film: Film,
  outreach: Send,
  measurement: Gauge,
  email: Mail,
};

/**
 * The "What You Need To Do Next" list. Used on the athlete dashboard and,
 * read-only, in the coordinator's athlete view.
 */
export function NextActionList({ actions, limit = 5, readOnly = false }: { actions: NextAction[]; limit?: number; readOnly?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  if (actions.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-dashed border-line-strong px-4 py-6">
        <CheckCircle2 className="size-5 text-success" aria-hidden />
        <div>
          <p className="font-semibold text-ink">You&apos;re caught up.</p>
          <p className="text-sm text-muted">Nothing is due right now. Check back after your next game or coach conversation.</p>
        </div>
      </div>
    );
  }
  const shown = expanded ? actions : actions.slice(0, limit);
  return (
    <div>
      <ol className="divide-y divide-line overflow-hidden rounded-md border border-line" data-testid="next-actions">
        {shown.map((a, i) => {
          const Icon = ICON[a.category];
          return (
            <li key={a.id} className="group relative flex gap-3 bg-surface px-3.5 py-3.5 sm:px-4">
              {a.priority === "urgent" ? <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-danger" /> : a.priority === "high" ? <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-warning" /> : null}
              <span className="flex shrink-0 flex-col items-center gap-1.5 pt-0.5">
                <span className="font-display text-[0.9375rem] leading-none text-subtle">{String(i + 1).padStart(2, "0")}</span>
              </span>
              <span className={cn("mt-0.5 hidden size-8 shrink-0 place-items-center rounded-md sm:grid [&_svg]:size-4", a.priority === "urgent" ? "bg-danger-soft text-danger" : a.priority === "high" ? "bg-warning-soft text-warning" : "bg-primary-soft text-primary-soft-fg")}>
                <Icon aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="font-semibold text-ink">{a.title}</p>
                  {a.priority === "urgent" ? <Badge tone="danger">{a.timing?.includes("overdue") ? "Overdue" : "Do this first"}</Badge> : null}
                  {a.priority === "high" ? <Badge tone="warning">Priority</Badge> : null}
                </div>
                <p className="mt-0.5 text-sm text-muted">{a.detail}</p>
                {a.timing ? <p className={cn("mt-1 text-[0.8125rem] font-semibold", a.timing.includes("overdue") ? "text-danger" : "text-ink")}>{a.timing}</p> : null}
              </div>
              {!readOnly ? (
                <Link
                  href={a.href}
                  className="mt-0.5 inline-flex h-8 shrink-0 items-center gap-1 self-start rounded-md border border-line-strong px-2.5 text-[0.8125rem] font-semibold text-ink transition-colors hover:border-primary hover:text-primary-text"
                >
                  <span className="hidden sm:inline">{a.cta}</span>
                  <ArrowRight className="size-4" aria-hidden />
                  <span className="sr-only sm:hidden">{a.cta}</span>
                </Link>
              ) : null}
            </li>
          );
        })}
      </ol>
      {actions.length > limit ? (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-3 text-sm font-semibold text-primary-text hover:underline">
          {expanded ? "Show fewer" : `Show ${actions.length - limit} more`}
        </button>
      ) : null}
    </div>
  );
}
