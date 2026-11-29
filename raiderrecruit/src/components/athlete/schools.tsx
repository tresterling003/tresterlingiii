"use client";

import { ChevronRight, Kanban, List, Plus, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ContactSheet } from "@/components/tracker/tracker-view";
import { useAthleteConsole } from "@/components/shell/console";
import { useToast } from "@/components/ui/toast";
import { removeSchool, setPrimaryCoach } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { daysBetween, dueLabel, formatDate } from "@/lib/dates";
import { divisionShort, statusMeta } from "@/lib/domain";
import { isFollowUpDue } from "@/lib/logic/tracker";
import type { ContactRecord } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AddSchoolSheet } from "./add-school";
import { Pill, ScreenTitle } from "./ui";

type Group = "needs" | "todo" | "waiting" | "talking" | "closed";

export function groupOf(c: ContactRecord, today: string): Group {
  if (c.status === "committed" || c.status === "no_longer_pursuing") return "closed";
  if (isFollowUpDue(c, today) || c.status === "coach_responded") return "needs";
  const lane = statusMeta(c.status).lane;
  if (lane === "research") return "todo";
  if (lane === "outreach") return "waiting";
  return "talking";
}

const GROUPS: { id: Group; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "todo", label: "To contact" },
  { id: "waiting", label: "Waiting" },
  { id: "talking", label: "Talking" },
  { id: "closed", label: "Closed" },
];

export function SchoolsView() {
  const { state, athlete, user } = useAthleteConsole();
  const today = useToday();
  const toast = useToast();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [filter, setFilter] = useState<Group | "all">("all");
  const [view, setView] = useState<"list" | "board">("list");
  const [query, setQuery] = useState("");
  const contacts = useMemo(() => state.contacts.filter((c) => c.athleteId === athlete.id), [state.contacts, athlete.id]);
  const open = contacts.find((c) => c.id === params.get("contact")) ?? null;
  const setOpen = (id: string | null) => router.replace(id ? `${pathname}?contact=${id}` : pathname, { scroll: false });
  const adding = params.get("add") === "1";
  const setAdding = (on: boolean) => router.replace(on ? `${pathname}?add=1` : pathname, { scroll: false });

  const order: Record<Group, number> = { needs: 0, talking: 1, waiting: 2, todo: 3, closed: 4 };
  const shown = contacts
    .filter((c) => (filter === "all" || groupOf(c, today) === filter) && (!query || c.schoolName.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => order[groupOf(a, today)] - order[groupOf(b, today)] || a.schoolName.localeCompare(b.schoolName));
  const count = (g: Group) => contacts.filter((c) => groupOf(c, today) === g).length;

  return (
    <div className="animate-fade-up">
      <ScreenTitle
        title="Schools"
        sub={`${contacts.length} on your list`}
        action={
          <div className="flex items-center gap-2">
            <div className="flex rounded-full bg-surface-2 p-1" role="radiogroup" aria-label="View">
              {([["list", List, "List"], ["board", Kanban, "Board"]] as const).map(([id, Icon, label]) => (
                <button key={id} type="button" role="radio" aria-checked={view === id} aria-label={label} title={label} onClick={() => setView(id)} className={cn("grid size-10 place-items-center rounded-full", view === id ? "bg-surface text-ink shadow-1" : "text-subtle")}>
                  <Icon className="size-5" aria-hidden />
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setAdding(true)} aria-label="Add a school" title="Add a school" className="grid size-12 place-items-center rounded-full bg-primary text-primary-fg shadow-1 hover:bg-primary-hover" data-testid="add-school">
              <Plus className="size-6" aria-hidden />
            </button>
          </div>
        }
      />

      <label className="relative mb-3 block">
        <span className="sr-only">Search schools</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-subtle" aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="h-12 w-full rounded-full bg-surface-2 pl-12 pr-4 text-base text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-ring" />
      </label>

      <div className="scrollbar-thin -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 pb-1" role="tablist" aria-label="Filter">
        {[{ id: "all" as const, label: "All", n: contacts.length }, ...GROUPS.filter((g) => g.id !== "closed").map((g) => ({ ...g, n: count(g.id) }))].map((g) => (
          <button key={g.id} type="button" role="tab" aria-selected={filter === g.id} onClick={() => setFilter(g.id)} className={cn("h-10 shrink-0 rounded-full px-4 text-sm font-bold", filter === g.id ? "bg-ink text-surface" : "bg-surface-2 text-ink")}>
            {g.label} <span className="opacity-60">{g.n}</span>
          </button>
        ))}
      </div>

      {contacts.length === 0 ? (
        <div className="rounded-3xl bg-surface-2 p-8 text-center">
          <p className="font-display text-2xl font-bold uppercase text-ink">No schools yet</p>
          <p className="mt-1 text-muted">Type a school. We&apos;ll find your position coach.</p>
          <Pill className="mt-5" onClick={() => setAdding(true)}><Plus aria-hidden />Add a school</Pill>
        </div>
      ) : view === "list" ? (
        <ul className="space-y-2" data-testid="tracker-list">
          {shown.map((c) => <SchoolCard key={c.id} c={c} today={today} onOpen={() => setOpen(c.id)} />)}
        </ul>
      ) : (
        <div className="scrollbar-thin -mx-5 overflow-x-auto px-5 pb-2" data-testid="tracker-pipeline">
          <div className="grid min-w-[880px] grid-cols-4 gap-3">
            {GROUPS.filter((g) => g.id !== "closed").map((g) => (
              <section key={g.id} aria-label={g.label} className="rounded-2xl bg-surface-2 p-2">
                <h2 className="px-2 py-2 font-display text-lg font-bold uppercase text-ink">{g.label} <span className="text-subtle">{count(g.id)}</span></h2>
                <ul className="space-y-2">
                  {contacts.filter((c) => groupOf(c, today) === g.id).map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => setOpen(c.id)} className="w-full rounded-xl bg-surface p-3 text-left shadow-1 hover:ring-2 hover:ring-primary/30">
                        <p className="font-semibold leading-snug text-ink">{c.schoolName}</p>
                        <p className="text-sm text-muted">{statusMeta(c.status).label}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}

      {contacts.some((c) => c.isSample) ? <p className="mt-6 text-center text-[0.75rem] text-subtle">Schools marked Sample are fictional demo records.</p> : null}
      <ContactSheet
        contact={open} today={today} onClose={() => setOpen(null)} athleteActions
        onMakePrimary={(name) => { const r = setPrimaryCoach(user.id, open!.id, name); toast(r.ok ? `Emails will go to ${name}` : r.error); }}
        onRemove={() => { const name = open!.schoolName; const r = removeSchool(user.id, open!.id); if (r.ok) { setOpen(null); toast(`Removed ${name}`); } else toast(r.error); }}
      />
      <AddSchoolSheet open={adding} onClose={() => setAdding(false)} onAdded={(id) => setOpen(id)} />
    </div>
  );
}

function SchoolCard({ c, today, onOpen }: { c: ContactRecord; today: string; onOpen: () => void }) {
  const g = groupOf(c, today);
  const due = isFollowUpDue(c, today) && c.followUpOn;
  const overdue = due && daysBetween(today, c.followUpOn!) < 0;
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex min-h-20 w-full items-center gap-4 rounded-2xl bg-surface-2 px-4 py-3 text-left hover:bg-surface-3">
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-full font-display text-lg font-bold", g === "needs" ? "bg-warning text-white dark:text-navy-950" : g === "talking" ? "bg-success text-white dark:text-navy-950" : "bg-surface text-ink")}>
          {c.schoolName.split(" ").filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[1.0625rem] font-bold text-ink">{c.schoolName}</span>
          <span className={cn("block truncate text-sm", overdue ? "font-semibold text-danger" : due ? "font-semibold text-warning" : "text-muted")}>
            {due ? `Follow up · ${dueLabel(c.followUpOn!, today).toLowerCase()}` : c.status === "coach_responded" ? "Coach replied · write back" : `${statusMeta(c.status).label} · ${divisionShort(c.division)}`}
          </span>
          {c.lastContactedOn && !due ? <span className="block text-[0.75rem] text-subtle">Last contact {formatDate(c.lastContactedOn)}</span> : null}
        </span>
        <ChevronRight className="size-5 shrink-0 text-subtle" aria-hidden />
      </button>
    </li>
  );
}
