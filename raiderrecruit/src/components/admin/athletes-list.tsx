"use client";

import { ArrowDownUp, Download, QrCode, Search, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, EmptyState } from "@/components/ui/misc";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Meter } from "@/components/ui/progress";
import { useConsole } from "@/components/shell/console";
import { useAppMode } from "@/lib/demo/use-store";
import { AddPlayerSheet, TeamCodeSheet, useRosterExport } from "./roster-tools";
import { useToday } from "@/lib/data/hooks";
import { POSITION_GROUPS, positionGroupOf } from "@/lib/domain";
import { athleteRows, type AthleteRow } from "@/lib/logic/program-stats";
import { GRADE_LABELS } from "@/lib/logic/stage";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "all", label: "All athletes" },
  { id: "follow_ups", label: "Follow-ups due" },
  { id: "profiles", label: "Incomplete profiles" },
  { id: "not_onboarded", label: "Not onboarded" },
  { id: "inactive", label: "Inactive" },
  { id: "interest", label: "Receiving interest" },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];
type SortKey = "name" | "class" | "profile" | "contacted" | "active";

function matches(r: AthleteRow, f: FilterId) {
  switch (f) {
    case "all": return true;
    case "follow_ups": return r.summary.followUpsDue > 0;
    case "profiles": return r.athlete.onboarding.status !== "complete" || r.completion < 50;
    case "not_onboarded": return r.athlete.onboarding.status !== "complete";
    case "inactive": return r.inactive;
    case "interest": return r.summary.interest > 0;
  }
}

export function AthletesList() {
  const { state } = useConsole();
  const today = useToday();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const rows = useMemo(() => athleteRows(state, today), [state, today]);
  const mode = useAppMode();
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState(false);
  const exportCsv = useRosterExport();
  const invited = (r: AthleteRow) => state.users.find((u) => u.id === r.athlete.userId)?.joined === false;

  const filterParam = params.get("filter");
  const filter: FilterId = FILTERS.some((f) => f.id === filterParam) ? (filterParam as FilterId) : "all";
  const [query, setQuery] = useState("");
  const [gradYear, setGradYear] = useState("any");
  const [group, setGroup] = useState("any");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 });

  const setFilter = (f: FilterId) => {
    const sp = new URLSearchParams(params.toString());
    if (f === "all") sp.delete("filter");
    else sp.set("filter", f);
    router.replace(sp.toString() ? `${pathname}?${sp}` : pathname, { scroll: false });
  };

  const years = Array.from(new Set(rows.map((r) => r.athlete.basic.gradYear).filter(Boolean) as number[])).sort();

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) =>
      matches(r, filter) &&
      (!q || r.name.toLowerCase().includes(q)) &&
      (gradYear === "any" || String(r.athlete.basic.gradYear) === gradYear) &&
      (group === "any" || positionGroupOf(r.athlete.basic.primaryPosition) === group),
    );
    const val = (r: AthleteRow): string | number => {
      switch (sort.key) {
        case "name": return `${r.athlete.basic.lastName} ${r.athlete.basic.firstName}`.toLowerCase() || "zzz";
        case "class": return r.athlete.basic.gradYear ?? 9999;
        case "profile": return r.completion;
        case "contacted": return r.summary.contacted;
        case "active": return r.daysSinceActive;
      }
    };
    return list.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir);
  }, [rows, filter, query, gradYear, group, sort]);

  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "profile" || key === "contacted" ? -1 : 1 }));

  const Th = ({ k, children, className }: { k?: SortKey; children: React.ReactNode; className?: string }) => (
    <th scope="col" className={cn("px-3 py-2.5 font-semibold", className)} aria-sort={k && sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
      {k ? (
        <button type="button" onClick={() => toggleSort(k)} className={cn("inline-flex items-center gap-1", sort.key === k ? "text-ink" : "text-muted hover:text-ink")}>
          {children}<ArrowDownUp className="size-3.5" aria-hidden />
        </button>
      ) : <span className="text-muted">{children}</span>}
    </th>
  );

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Roster"
        title="Athletes"
        description={mode === "live" ? `${rows.length} player${rows.length === 1 ? "" : "s"} on your roster. Open anyone to see everything they've entered.` : `${rows.length} fictional demo athletes. Open any athlete to review their recruiting information.`}
        actions={
          <>
            <Button onClick={() => setAdding(true)} data-testid="add-player"><UserPlus aria-hidden />Add player</Button>
            <Button variant="secondary" onClick={() => setInviting(true)} data-testid="invite-team"><QrCode aria-hidden />Team code</Button>
            <Button variant="secondary" onClick={exportCsv} disabled={!rows.length} data-testid="export-roster"><Download aria-hidden />Export</Button>
          </>
        }
      />

      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin" role="tablist" aria-label="Athlete filters">
        {FILTERS.map((f) => {
          const n = rows.filter((r) => matches(r, f.id)).length;
          const on = filter === f.id;
          return (
            <button
              key={f.id}
              role="tab"
              aria-selected={on}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-[0.8125rem] font-semibold transition-colors", on ? "border-primary bg-primary-soft text-primary-soft-fg" : "border-line bg-surface text-muted hover:text-ink")}
            >
              {f.label}<span className={cn("rounded-full px-1.5 text-[0.6875rem]", on ? "bg-primary text-primary-fg" : "bg-surface-3 text-muted")}>{n}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search athletes</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name" className="h-9 w-full rounded-md border border-line-strong bg-surface pl-8 pr-3 text-sm text-ink placeholder:text-subtle focus:border-ring focus:outline-none focus:ring-3 focus:ring-ring/20" />
        </label>
        <select aria-label="Class" value={gradYear} onChange={(e) => setGradYear(e.target.value)} className="h-9 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink">
          <option value="any">All classes</option>
          {years.map((y) => <option key={y} value={y}>Class of {y}</option>)}
        </select>
        <select aria-label="Position group" value={group} onChange={(e) => setGroup(e.target.value)} className="h-9 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink">
          <option value="any">All positions</option>
          {POSITION_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
        </select>
      </div>

      <AddPlayerSheet open={adding} onClose={() => setAdding(false)} />
      <TeamCodeSheet open={inviting} onClose={() => setInviting(false)} />

      {rows.length === 0 ? (
        <Panel>
          <EmptyState icon={<Users />} title="No players yet" action={<div className="flex flex-wrap justify-center gap-2"><Button onClick={() => setInviting(true)}><QrCode aria-hidden />Share the team code</Button><Button variant="secondary" onClick={() => setAdding(true)}><UserPlus aria-hidden />Add a player</Button></div>}>
            Share the team code in your team group chat, or add players yourself and send each one their link.
          </EmptyState>
        </Panel>
      ) : shown.length === 0 ? (
        <Panel><EmptyState icon={<Users />} title="No athletes match">Try a different filter or search.</EmptyState></Panel>
      ) : (
        <>
          {/* Desktop table */}
          <Panel className="hidden overflow-hidden md:block">
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm" data-testid="athletes-table">
                <thead className="border-b border-line bg-surface-2 text-[0.75rem] uppercase tracking-wide">
                  <tr>
                    <Th k="name">Athlete</Th>
                    <Th k="class">Class</Th>
                    <Th>Position</Th>
                    <Th k="profile">Profile</Th>
                    <Th k="contacted" className="text-right">Contacted</Th>
                    <Th className="text-right">Responses</Th>
                    <Th className="text-right">Follow-ups</Th>
                    <Th>Interest</Th>
                    <Th k="active">Last active</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {shown.map((r) => (
                    <tr key={r.athlete.id} className="cursor-pointer hover:bg-surface-2" onClick={() => router.push(`/coordinator/athletes/${r.athlete.id}`)}>
                      <td className="px-3 py-2.5">
                        <Link href={`/coordinator/athletes/${r.athlete.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-2.5 font-semibold text-ink hover:text-primary-text">
                          <Avatar name={r.name} size={28} />
                          <span>{r.name}{r.athlete.basic.jerseyNumber ? <span className="ml-1.5 font-normal text-muted">#{r.athlete.basic.jerseyNumber}</span> : null}</span>
                          {invited(r) ? <Badge tone="warning">Invited</Badge> : null}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-ink">{r.athlete.basic.gradYear ?? "—"}<div className="text-[0.75rem] text-muted">{r.grade ? GRADE_LABELS[r.grade] : ""}</div></td>
                      <td className="px-3 py-2.5 text-ink">{r.athlete.basic.primaryPosition || "—"}</td>
                      <td className="px-3 py-2.5">
                        {r.athlete.onboarding.status !== "complete" ? <Badge tone="warning">Not onboarded</Badge> : (
                          <div className="flex items-center gap-2"><Meter value={r.completion} label={`${r.name} profile`} size="sm" className="w-20" /><span className="text-[0.8125rem] font-semibold text-ink">{r.completion}%</span></div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right text-ink">{r.summary.contacted}</td>
                      <td className="px-3 py-2.5 text-right text-ink">{r.summary.responses}</td>
                      <td className={cn("px-3 py-2.5 text-right", r.summary.followUpsDue ? "font-semibold text-warning" : "text-ink")}>{r.summary.followUpsDue}</td>
                      <td className="px-3 py-2.5">
                        {r.summary.committed ? <Badge tone="success">Committed</Badge> : r.summary.offers ? <Badge tone="success">{r.summary.offers} offer{r.summary.offers > 1 ? "s" : ""}</Badge> : r.summary.interest ? <Badge tone="primary">{r.summary.interest} interested</Badge> : <span className="text-subtle">—</span>}
                      </td>
                      <td className={cn("px-3 py-2.5", r.inactive ? "font-semibold text-danger" : "text-ink")}>{r.daysSinceActive === 0 ? "Today" : `${r.daysSinceActive}d ago`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Mobile cards */}
          <ul className="space-y-2.5 md:hidden">
            {shown.map((r) => (
              <li key={r.athlete.id}>
                <Link href={`/coordinator/athletes/${r.athlete.id}`} className="block rounded-lg border border-line bg-surface p-3.5 shadow-1">
                  <div className="flex items-center gap-3">
                    <Avatar name={r.name} size={34} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">{r.name}</p>
                      <p className="text-[0.75rem] text-muted">{r.athlete.basic.gradYear ? `Class of ${r.athlete.basic.gradYear}` : "No class"}{r.athlete.basic.primaryPosition ? ` · ${r.athlete.basic.primaryPosition}` : ""}</p>
                    </div>
                    {invited(r) ? <Badge tone="warning">Invited</Badge> : r.athlete.onboarding.status !== "complete" ? <Badge tone="warning">Not onboarded</Badge> : <span className="text-sm font-semibold text-ink">{r.completion}%</span>}
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center text-[0.75rem]">
                    <div><p className="font-semibold text-ink">{r.summary.contacted}</p><p className="text-muted">Contacted</p></div>
                    <div><p className="font-semibold text-ink">{r.summary.responses}</p><p className="text-muted">Responses</p></div>
                    <div><p className={cn("font-semibold", r.summary.followUpsDue ? "text-warning" : "text-ink")}>{r.summary.followUpsDue}</p><p className="text-muted">Follow-ups</p></div>
                    <div><p className={cn("font-semibold", r.inactive ? "text-danger" : "text-ink")}>{r.daysSinceActive}d</p><p className="text-muted">Last active</p></div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
