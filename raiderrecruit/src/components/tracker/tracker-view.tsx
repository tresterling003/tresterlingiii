"use client";

import {
  ArrowDownUp, AtSign, CalendarClock, ChevronRight, ClipboardCheck, ExternalLink, Kanban, LayoutList, Mail, MessageSquare, Phone,
  Plus, Search, Table2, Tent, UserRound, Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge, SampleTag, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { daysBetween, dueLabel, formatDate } from "@/lib/dates";
import { channelLabel, DIVISIONS, divisionShort, PIPELINE_LANES, RECRUITING_STATUSES, statusMeta } from "@/lib/domain";
import { isFollowUpDue, laneOf, trackerSummary } from "@/lib/logic/tracker";
import type { Channel, ContactRecord, Division, RecruitingStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

type View = "list" | "table" | "pipeline";
type SortKey = "school" | "last" | "follow";

const CHANNEL_ICON: Record<Channel, typeof Mail> = {
  email: Mail, social_dm: AtSign, phone: Phone, text: MessageSquare, in_person: Users, camp: Tent, questionnaire: ClipboardCheck, other: MessageSquare,
};

/**
 * Recruiting contact tracker (Phase 1 preview). Read-only view of sample
 * records with list, table and pipeline layouts, filtering and detail.
 * Adding schools and logging communication arrive in Phase 3.
 */
export function TrackerBoard({ contacts, today, readOnlyNote }: { contacts: ContactRecord[]; today: string; readOnlyNote?: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [view, setView] = useState<View>("list");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<RecruitingStatus | "any" | "due">("any");
  const [division, setDivision] = useState<Division | "any">("any");
  const [sort, setSort] = useState<SortKey>("follow");
  const openId = params.get("contact");
  const open = contacts.find((c) => c.id === openId) ?? null;

  const setOpen = (id: string | null) => {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("contact", id);
    else sp.delete("contact");
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = contacts.filter((c) => {
      if (q && !`${c.schoolName} ${c.coachName} ${c.city} ${c.state}`.toLowerCase().includes(q)) return false;
      if (status === "due" && !isFollowUpDue(c, today)) return false;
      if (status !== "any" && status !== "due" && c.status !== status) return false;
      if (division !== "any" && c.division !== division) return false;
      return true;
    });
    const far = "9999-12-31";
    return list.sort((a, b) => {
      if (sort === "school") return a.schoolName.localeCompare(b.schoolName);
      if (sort === "last") return (b.lastContactedOn ?? "").localeCompare(a.lastContactedOn ?? "");
      return (a.followUpOn ?? far).localeCompare(b.followUpOn ?? far);
    });
  }, [contacts, query, status, division, sort, today]);

  const summary = trackerSummary(contacts, today);

  return (
    <div>
      {/* Summary strip */}
      <dl className="mb-4 grid grid-cols-3 overflow-hidden rounded-lg border border-line bg-surface shadow-1 sm:grid-cols-6">
        {[
          ["Tracked", summary.total],
          ["Contacted", summary.contacted],
          ["Responses", summary.responses],
          ["Follow-ups due", summary.followUpsDue],
          ["Interest", summary.interest],
          ["Offers", summary.offers],
        ].map(([label, value], i) => (
          <div key={label} className={cn("px-4 py-3", i > 0 && "border-l border-line", i === 3 && "max-sm:border-l-0", i >= 3 && "max-sm:border-t")}>
            <dt className="truncate text-[0.75rem] font-medium text-muted">{label}</dt>
            <dd className={cn("text-xl font-semibold text-ink", label === "Follow-ups due" && Number(value) > 0 && "text-warning")}>{value}</dd>
          </div>
        ))}
      </dl>

      {/* Controls */}
      <div className="mb-4 flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <Segmented<View>
          label="Tracker view"
          value={view}
          onChange={setView}
          options={[
            { id: "list", label: "List", icon: <LayoutList aria-hidden /> },
            { id: "table", label: "Table", icon: <Table2 aria-hidden /> },
            { id: "pipeline", label: "Pipeline", icon: <Kanban aria-hidden /> },
          ]}
        />
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1">
            <span className="sr-only">Search schools and coaches</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search schools or coaches"
              className="h-9 w-full rounded-md border border-line-strong bg-surface pl-8 pr-3 text-sm text-ink placeholder:text-subtle focus:border-ring focus:outline-none focus:ring-3 focus:ring-ring/20"
            />
          </label>
          <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="h-9 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink">
            <option value="any">All statuses</option>
            <option value="due">Follow-up due now</option>
            {RECRUITING_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <select aria-label="Filter by division" value={division} onChange={(e) => setDivision(e.target.value as typeof division)} className="h-9 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink">
            <option value="any">All divisions</option>
            {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.short}</option>)}
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="h-9 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink">
            <option value="follow">Sort: next follow-up</option>
            <option value="last">Sort: last contact</option>
            <option value="school">Sort: school A–Z</option>
          </select>
          {readOnlyNote === undefined ? (
            <Button variant="secondary" disabled title="Adding schools arrives in Phase 3" className="ml-auto">
              <Plus aria-hidden />Add school
            </Button>
          ) : null}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Panel><EmptyState icon={<Search />} title="No schools match these filters">Try clearing the search or choosing a different status.</EmptyState></Panel>
      ) : view === "list" ? (
        <ListView items={filtered} today={today} onOpen={setOpen} />
      ) : view === "table" ? (
        <TableView items={filtered} today={today} onOpen={setOpen} sort={sort} setSort={setSort} />
      ) : (
        <PipelineView items={filtered} today={today} onOpen={setOpen} />
      )}

      {contacts.some((c) => c.isSample) ? <p className="mt-4 text-[0.75rem] text-subtle">Records marked Sample are fictional demo schools and coaches. Real coach details come only from official athletics sites.</p> : null}

      <ContactSheet contact={open} today={today} onClose={() => setOpen(null)} />
    </div>
  );
}

function FollowUp({ c, today }: { c: ContactRecord; today: string }) {
  if (!c.followUpOn) return <span className="text-subtle">—</span>;
  const due = isFollowUpDue(c, today);
  const overdue = daysBetween(today, c.followUpOn) < 0;
  return (
    <span className={cn("font-medium", overdue ? "text-danger" : due ? "text-warning" : "text-ink")}>
      {formatDate(c.followUpOn)}
      {due ? <span className="ml-1 text-[0.75rem] font-semibold">({dueLabel(c.followUpOn, today).toLowerCase()})</span> : null}
    </span>
  );
}

function ListView({ items, today, onOpen }: { items: ContactRecord[]; today: string; onOpen: (id: string) => void }) {
  return (
    <ul className="space-y-2.5" data-testid="tracker-list">
      {items.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => onOpen(c.id)} className="group grid w-full gap-3 rounded-lg border border-line bg-surface p-4 text-left shadow-1 transition-colors hover:border-primary/50 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_20px] sm:items-center">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate font-semibold text-ink">{c.schoolName}</p>
                {c.isSample ? <SampleTag /> : null}
              </div>
              <p className="text-[0.8125rem] text-muted">{divisionShort(c.division)} · {c.city}, {c.state}</p>
              <p className="mt-1 truncate text-[0.8125rem] text-muted">{c.coachName} · {c.coachPosition}</p>
            </div>
            <div className="min-w-0">
              <StatusBadge status={c.status} />
              <p className="mt-1 text-[0.8125rem] text-muted">Last contact {formatDate(c.lastContactedOn)}{c.method ? ` · ${channelLabel(c.method)}` : ""}</p>
            </div>
            <div className="min-w-0 text-[0.8125rem]">
              <p className="text-muted">Next follow-up</p>
              <FollowUp c={c} today={today} />
            </div>
            <ChevronRight className="hidden size-5 text-subtle group-hover:text-primary-text sm:block" aria-hidden />
            {c.nextAction ? <p className="border-t border-line pt-2.5 text-[0.8125rem] text-ink sm:col-span-4"><span className="font-semibold">Next: </span>{c.nextAction}</p> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

function TableView({ items, today, onOpen, sort, setSort }: { items: ContactRecord[]; today: string; onOpen: (id: string) => void; sort: SortKey; setSort: (s: SortKey) => void }) {
  const SortHead = ({ k, children }: { k: SortKey; children: React.ReactNode }) => (
    <th scope="col" aria-sort={sort === k ? (k === "last" ? "descending" : "ascending") : "none"} className="px-3 py-2.5">
      <button type="button" onClick={() => setSort(k)} className={cn("inline-flex items-center gap-1 font-semibold", sort === k ? "text-ink" : "text-muted hover:text-ink")}>
        {children}<ArrowDownUp className="size-3.5" aria-hidden />
      </button>
    </th>
  );
  return (
    <Panel className="overflow-hidden">
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[880px] text-left text-sm" data-testid="tracker-table">
          <thead className="border-b border-line bg-surface-2 text-[0.75rem] uppercase tracking-wide">
            <tr>
              <SortHead k="school">School</SortHead>
              <th scope="col" className="px-3 py-2.5 font-semibold text-muted">Coach</th>
              <th scope="col" className="px-3 py-2.5 font-semibold text-muted">Status</th>
              <SortHead k="last">Last contact</SortHead>
              <SortHead k="follow">Follow-up</SortHead>
              <th scope="col" className="px-3 py-2.5 font-semibold text-muted">Questionnaire</th>
              <th scope="col" className="px-3 py-2.5 font-semibold text-muted">Interest</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {items.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-surface-2" onClick={() => onOpen(c.id)}>
                <td className="px-3 py-2.5">
                  <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(c.id); }} className="text-left font-semibold text-ink hover:text-primary-text">{c.schoolName}</button>
                  <div className="text-[0.75rem] text-muted">{divisionShort(c.division)} · {c.state}</div>
                </td>
                <td className="px-3 py-2.5"><div className="text-ink">{c.coachName}</div><div className="text-[0.75rem] text-muted">{c.coachPosition}</div></td>
                <td className="px-3 py-2.5"><StatusBadge status={c.status} /></td>
                <td className="px-3 py-2.5 text-ink">{formatDate(c.lastContactedOn)}</td>
                <td className="px-3 py-2.5"><FollowUp c={c} today={today} /></td>
                <td className="px-3 py-2.5 text-ink">{c.questionnaire === "submitted" ? "Submitted" : c.questionnaire === "not_available" ? "N/A" : "Not started"}</td>
                <td className="px-3 py-2.5 capitalize text-ink">{c.interestLevel === "none" ? "—" : c.interestLevel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function PipelineView({ items, today, onOpen }: { items: ContactRecord[]; today: string; onOpen: (id: string) => void }) {
  return (
    <div className="scrollbar-thin -mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0" data-testid="tracker-pipeline">
      <div className="grid min-w-[1040px] grid-cols-5 gap-3">
        {PIPELINE_LANES.map((lane) => {
          const cards = items.filter((c) => laneOf(c) === lane.id);
          return (
            <section key={lane.id} aria-label={lane.label} className="flex min-h-[220px] flex-col rounded-lg border border-line bg-surface-2">
              <header className="border-b border-line px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-[0.9375rem] uppercase tracking-[0.04em] text-ink">{lane.label}</h3>
                  <span className="rounded-full bg-surface px-2 text-[0.75rem] font-semibold text-muted ring-1 ring-line">{cards.length}</span>
                </div>
                <p className="text-[0.75rem] text-muted">{lane.description}</p>
              </header>
              <ul className="flex-1 space-y-2 p-2">
                {cards.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => onOpen(c.id)} className="w-full rounded-md border border-line bg-surface p-2.5 text-left shadow-1 transition-colors hover:border-primary/50">
                      <p className="text-sm font-semibold leading-snug text-ink">{c.schoolName}</p>
                      <p className="text-[0.75rem] text-muted">{divisionShort(c.division)} · {c.state}</p>
                      <div className="mt-2"><StatusBadge status={c.status} className="text-[0.75rem]" /></div>
                      {c.followUpOn && !["no_longer_pursuing", "committed"].includes(c.status) ? (
                        <p className="mt-1 text-[0.75rem] text-muted">Follow-up <FollowUp c={c} today={today} /></p>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** School detail drawer. Athletes get a "Write email" action; others see it read-only. */
export function ContactSheet({ contact: c, today, onClose, athleteActions = false, onMakePrimary, onRemove }: {
  contact: ContactRecord | null; today: string; onClose: () => void; athleteActions?: boolean;
  /** Athlete only: switch which coach at this school gets their emails. */
  onMakePrimary?: (coachName: string) => void;
  /** Athlete only: remove a school added by mistake. */
  onRemove?: () => void;
}) {
  const emailHref = c ? `/athlete/email?template=${c.firstContactedOn ? "follow_up" : "intro"}&contact=${c.id}` : "/athlete/email";
  return (
    <Sheet
      open={!!c}
      onClose={onClose}
      title={c?.schoolName ?? ""}
      description={c ? <span className="inline-flex items-center gap-2">{[DIVISIONS.find((d) => d.id === c.division)?.label, c.conference, [c.city, c.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")} {c.isSample ? <SampleTag /> : null}</span> : null}
      footer={athleteActions && c && c.status !== "no_longer_pursuing" && c.coachName ? (
        <Link href={emailHref} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-base font-semibold text-primary-fg hover:bg-primary-hover" data-testid="write-email">
          <Mail className="size-[18px]" aria-hidden />{c.firstContactedOn ? "Write a follow-up" : "Introduce yourself"}
        </Link>
      ) : undefined}
    >
      {c ? (
        <div className="space-y-5 px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <StatusBadge status={c.status} />
            {isFollowUpDue(c, today) && c.followUpOn ? <Badge tone="warning">{dueLabel(c.followUpOn, today)}</Badge> : null}
          </div>

          <section className="rounded-md border border-line p-3.5" data-testid="coach-card">
            <p className="eyebrow mb-2 text-muted">{athleteActions ? "Your emails go to" : "Coach"}</p>
            {c.coachName ? (
              <div className="flex items-start gap-3">
                <span className="grid size-9 place-items-center rounded-md bg-surface-3 text-muted"><UserRound className="size-4" aria-hidden /></span>
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-ink">{c.coachName}</p>
                  <p className="text-muted">{c.coachPosition}</p>
                  {c.coachEmail ? <p className="mt-1 break-all text-muted">{c.coachEmail}</p> : <p className="mt-1 text-muted">No email listed on the official site</p>}
                  {c.coachPhone ? <p className="text-muted">{c.coachPhone}</p> : null}
                  {c.coachX ? <a href={`https://x.com/${c.coachX}`} target="_blank" rel="noopener noreferrer" className="text-primary-text hover:underline">@{c.coachX} on X</a> : null}
                  {c.isSample ? <p className="mt-1 text-[0.75rem] font-semibold text-warning">Sample contact — not a real coach or address</p> : null}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted">No coach picked yet.{c.otherCoaches?.length ? " Pick one below." : ""}</p>
            )}
            {c.source ? (
              <a href={c.source.url} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center gap-1.5 text-[0.75rem] text-muted hover:text-ink">
                <ExternalLink className="size-3.5" aria-hidden />From {c.source.label} · checked {formatDate(c.source.checkedOn, { month: "short", day: "numeric", year: "numeric" })}
              </a>
            ) : !c.isSample ? <p className="mt-3 text-[0.75rem] text-muted">Added by hand. Double-check it on the official staff page.</p> : null}
          </section>

          {c.otherCoaches?.length ? (
            <details className="rounded-md border border-line p-3.5" open={!c.coachName}>
              <summary className="cursor-pointer text-sm font-semibold text-ink">Other coaches at {c.schoolName} ({c.otherCoaches.length})</summary>
              <ul className="mt-3 space-y-2.5">
                {c.otherCoaches.map((o) => (
                  <li key={o.name} className="flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{o.name}</p>
                      <p className="text-muted">{o.title}</p>
                      {o.email ? <p className="break-all text-[0.75rem] text-subtle">{o.email}</p> : null}
                    </div>
                    {onMakePrimary ? (
                      <button type="button" onClick={() => onMakePrimary(o.name)} className="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-[0.8125rem] font-semibold text-ink hover:bg-surface-3">Email them</button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Item label="First contacted">{formatDate(c.firstContactedOn, { month: "short", day: "numeric", year: "numeric" })}</Item>
            <Item label="Last contacted">{formatDate(c.lastContactedOn, { month: "short", day: "numeric", year: "numeric" })}</Item>
            <Item label="Method">{channelLabel(c.method)}</Item>
            <Item label="Next follow-up"><FollowUp c={c} today={today} /></Item>
            <Item label="Questionnaire">{c.questionnaire === "submitted" ? "Submitted" : c.questionnaire === "not_available" ? "Not available" : "Not started"}</Item>
            <Item label="Camp attended">{c.campAttended ? "Yes" : "No"}</Item>
            <Item label="College visit">{c.visit === "none" ? "None" : c.visit[0]!.toUpperCase() + c.visit.slice(1)}</Item>
            <Item label="Interest level">{c.interestLevel === "none" ? "—" : c.interestLevel[0]!.toUpperCase() + c.interestLevel.slice(1)}</Item>
            <Item label="Offer">{c.offer ? "Offer received" : "No"}</Item>
            <Item label="Pipeline stage">{PIPELINE_LANES.find((l) => l.id === statusMeta(c.status).lane)!.label}</Item>
          </dl>

          {c.nextAction ? (
            <div className="rounded-md border-l-[3px] border-primary bg-primary-soft px-3.5 py-2.5 text-sm text-ink">
              <span className="font-semibold">Next recommended action: </span>{c.nextAction}
            </div>
          ) : null}
          {c.notes ? <div><p className="eyebrow mb-1 text-muted">Notes</p><p className="text-sm text-ink">{c.notes}</p></div> : null}

          <section>
            <p className="eyebrow mb-2 text-muted">Communication history</p>
            {c.interactions.length ? (
              <ol className="relative space-y-3 border-l border-line pl-5">
                {[...c.interactions].sort((a, b) => b.on.localeCompare(a.on)).map((i) => {
                  const Icon = CHANNEL_ICON[i.channel];
                  return (
                    <li key={i.id} className="relative">
                      <span className={cn("absolute -left-[31px] grid size-5 place-items-center rounded-full ring-4 ring-surface", i.direction === "inbound" ? "bg-success text-white dark:text-navy-950" : "bg-primary text-primary-fg")}>
                        <Icon className="size-3" aria-hidden />
                      </span>
                      <p className="text-sm text-ink">{i.summary}</p>
                      <p className="text-[0.75rem] text-muted">{formatDate(i.on, { month: "short", day: "numeric", year: "numeric" })} · {channelLabel(i.channel)} · {i.direction === "inbound" ? "From coach" : "You sent"}</p>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-sm text-muted">No communication logged yet.</p>
            )}
          </section>
          {onRemove && !c.isSample && !c.interactions.length ? (
            <button type="button" onClick={onRemove} className="text-sm font-semibold text-danger hover:underline">Remove {c.schoolName}</button>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[0.75rem] font-semibold uppercase tracking-wide text-subtle">{label}</dt>
      <dd className="mt-0.5 text-ink">{children}</dd>
    </div>
  );
}
