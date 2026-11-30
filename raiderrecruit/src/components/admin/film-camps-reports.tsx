"use client";

import { BarChart3, Clapperboard, Download, ExternalLink, Pencil, Plus, Tent, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState, StatTile } from "@/components/ui/misc";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useConsole } from "@/components/shell/console";
import { addCamp, removeCamp, reviewFilm, updateCamp, type CampInput } from "@/lib/data/program-actions";
import { useToday } from "@/lib/data/hooks";
import { addDays, daysBetween, formatDate, timeAgo } from "@/lib/dates";
import { DIVISIONS, divisionShort } from "@/lib/domain";
import { outreachStatus } from "@/lib/logic/outreach";
import { athleteRows } from "@/lib/logic/program-stats";
import { GRADE_LABELS } from "@/lib/logic/stage";
import type { Camp, FilmReview } from "@/lib/types";
import { PipelinePreview } from "@/components/modules/admin-previews";
import { GradePicker } from "./publish-tools";
import { useRosterExport } from "./roster-tools";

const nameOf = (state: { athletes: { id: string; basic: { firstName: string; lastName: string } }[] }, id: string) => {
  const a = state.athletes.find((x) => x.id === id);
  return a ? `${a.basic.firstName} ${a.basic.lastName}`.trim() : "Former player";
};

// ---------------------------------------------------------------------------
// Highlight reviews
// ---------------------------------------------------------------------------

export function HighlightReviewsAdmin() {
  const { state } = useConsole();
  const [open, setOpen] = useState<FilmReview | null>(null);
  const pending = state.filmReviews.filter((r) => r.status === "pending").sort((a, b) => a.requestedAt.localeCompare(b.requestedAt));
  const done = state.filmReviews.filter((r) => r.status === "reviewed").sort((a, b) => (b.reviewedAt ?? "").localeCompare(a.reviewedAt ?? ""));
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Recruiting data" title="Highlight Reviews" description="Athletes send their film for your eye before it goes to coaches. Tell them what's working, what to fix, and whether it's ready." />
      <Panel className="mb-5">
        <PanelHeader title={`Waiting for you (${pending.length})`} icon={<Clapperboard />} />
        <PanelBody>
          {pending.length ? (
            <ul className="divide-y divide-line" data-testid="film-queue">
              {pending.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{nameOf(state, r.athleteId)}</p>
                    <a href={r.filmUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-sm text-primary-text hover:underline">{r.filmUrl}</a>
                    {r.note ? <p className="text-sm text-muted">&ldquo;{r.note}&rdquo;</p> : null}
                    <p className="text-[0.75rem] text-subtle">Sent {timeAgo(r.requestedAt)}</p>
                  </div>
                  <Button onClick={() => setOpen(r)} data-testid="review-film">Review</Button>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="All caught up">When an athlete sends film from their Highlight Lab, it shows here.</EmptyState>}
        </PanelBody>
      </Panel>
      {done.length ? (
        <Panel>
          <PanelHeader title="Reviewed" />
          <PanelBody>
            <ul className="divide-y divide-line text-sm">
              {done.slice(0, 50).map((r) => (
                <li key={r.id} className="py-2.5">
                  <p className="font-semibold text-ink">{nameOf(state, r.athleteId)} <Badge tone={r.ready === "ready" ? "success" : "warning"}>{r.ready === "ready" ? "Ready to send" : "Not yet"}</Badge></p>
                  {r.fixNext ? <p className="text-muted">Fix next: {r.fixNext}</p> : null}
                  <p className="text-[0.75rem] text-subtle">{r.reviewedBy} · {r.reviewedAt ? timeAgo(r.reviewedAt) : ""}</p>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      ) : null}
      <FilmReviewSheet review={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function FilmReviewSheet({ review, onClose }: { review: FilmReview | null; onClose: () => void }) {
  const { state, user } = useConsole();
  const toast = useToast();
  const [f, setF] = useState({ working: "", fixNext: "", ready: "not_yet" as "ready" | "not_yet" });
  const [error, setError] = useState<string | null>(null);
  const send = () => {
    if (!review) return;
    const r = reviewFilm(user.id, review.id, f);
    if (!r.ok) return setError(r.error);
    toast("Feedback sent");
    setF({ working: "", fixNext: "", ready: "not_yet" });
    setError(null);
    onClose();
  };
  return (
    <Sheet open={!!review} onClose={onClose} title={review ? `Film: ${nameOf(state, review.athleteId)}` : ""} footer={<Button className="w-full" onClick={send} data-testid="send-film-feedback">Send feedback</Button>}>
      {review ? (
        <div className="space-y-4 px-5 py-4">
          <a href={review.filmUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-primary-text hover:underline"><ExternalLink className="size-4" aria-hidden />Watch the film</a>
          {review.note ? <p className="rounded-md bg-surface-2 p-3 text-sm text-ink">They asked: &ldquo;{review.note}&rdquo;</p> : null}
          <Field label="What's working" htmlFor="fr-working"><Textarea id="fr-working" rows={3} value={f.working} onChange={(e) => setF({ ...f, working: e.target.value })} placeholder="First clip is great: shows your speed right away." /></Field>
          <Field label="Fix next" htmlFor="fr-fix"><Textarea id="fr-fix" rows={3} value={f.fixNext} onChange={(e) => setF({ ...f, fixNext: e.target.value })} placeholder="Put your best 3 plays first. Add a spot shadow so coaches find you." /></Field>
          <div className="flex gap-2" role="radiogroup" aria-label="Ready to send">
            {(["ready", "not_yet"] as const).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={f.ready === v} onClick={() => setF({ ...f, ready: v })} className={`h-10 flex-1 rounded-md text-sm font-semibold ${f.ready === v ? "bg-ink text-surface" : "bg-surface-3 text-ink"}`}>
                {v === "ready" ? "Ready to send coaches" : "Not yet"}
              </button>
            ))}
          </div>
          {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
        </div>
      ) : null}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Camps
// ---------------------------------------------------------------------------

const RSVP = { interested: "Interested", registered: "Registered", attended: "Attended", not_going: "Not going" } as const;

export function CampsAdmin() {
  const { state } = useConsole();
  const today = useToday();
  const [editing, setEditing] = useState<Camp | "new" | null>(null);
  const upcoming = state.camps.filter((c) => daysBetween(today, c.startsOn) >= -1);
  const past = state.camps.filter((c) => daysBetween(today, c.startsOn) < -1);
  const going = (id: string) => state.campRsvps.filter((r) => r.campId === id && r.status !== "not_going");
  const list = (camps: Camp[]) => (
    <ul className="space-y-3">
      {camps.map((c) => {
        const rs = going(c.id);
        return (
          <li key={c.id}>
            <Panel>
              <PanelBody>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{c.name} {c.isSample ? <Badge tone="muted">Sample</Badge> : null}</p>
                    <p className="text-sm text-muted">{[c.host, divisionShort(c.division), [c.city, c.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
                    <p className="text-[0.8125rem] text-muted">{formatDate(c.startsOn, { weekday: "short", month: "short", day: "numeric" })} · sign up by {formatDate(c.registrationDeadline, { month: "short", day: "numeric" })} · {c.cost ? `$${c.cost}, paid to the camp` : "Free"}</p>
                    {c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[0.8125rem] text-primary-text hover:underline"><ExternalLink className="size-3.5" aria-hidden />Official registration</a> : null}
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setEditing(c)}><Pencil aria-hidden />Edit</Button>
                </div>
                <p className="mt-3 text-sm text-ink"><span className="font-semibold">{rs.length} going or interested</span>{rs.length ? `: ${rs.map((r) => `${nameOf(state, r.athleteId)} (${RSVP[r.status].toLowerCase()})`).join(", ")}` : ""}</p>
              </PanelBody>
            </Panel>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Recruiting data" title="Camps" description="Post the camps your athletes should consider. They mark interested or registered, and you see who's going. Camp costs are paid to the camp, never through this app." actions={<Button onClick={() => setEditing("new")} data-testid="new-camp"><Plus aria-hidden />Add camp</Button>} />
      {!state.camps.length ? (
        <Panel><EmptyState icon={<Tent />} title="No camps posted" action={<Button onClick={() => setEditing("new")}><Plus aria-hidden />Add camp</Button>}>Add a camp with its official registration link.</EmptyState></Panel>
      ) : (
        <div className="space-y-6">
          {upcoming.length ? list(upcoming) : <p className="text-sm text-muted">No upcoming camps.</p>}
          {past.length ? <details><summary className="cursor-pointer text-sm font-semibold text-muted">Past camps ({past.length})</summary><div className="mt-3">{list(past)}</div></details> : null}
        </div>
      )}
      <CampSheet editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function CampSheet({ editing, onClose }: { editing: Camp | "new" | null; onClose: () => void }) {
  const { user } = useConsole();
  const today = useToday();
  const toast = useToast();
  const existing = editing && editing !== "new" ? editing : null;
  const blank = (): CampInput => ({ name: "", host: "", division: "FCS", city: "", state: "TX", startsOn: addDays(today, 30), registrationDeadline: addDays(today, 21), cost: 0, positions: "", url: "", notes: "", gradeLevels: null, notify: true });
  const [f, setF] = useState<CampInput>(blank);
  const [key, setKey] = useState<string | null>(null);
  const k = existing?.id ?? (editing ? "new" : null);
  if (k !== key) {
    setKey(k);
    setF(existing ? { name: existing.name, host: existing.host, division: existing.division, city: existing.city, state: existing.state, startsOn: existing.startsOn, registrationDeadline: existing.registrationDeadline, cost: existing.cost, positions: existing.positions, url: existing.url ?? "", notes: existing.notes ?? "", gradeLevels: existing.gradeLevels ?? null } : blank());
  }
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const r = existing ? updateCamp(user.id, existing.id, f) : addCamp(user.id, f);
    if (!r.ok) return setError(r.error);
    toast(existing ? "Camp updated" : "Camp posted");
    setError(null);
    onClose();
  };
  return (
    <Sheet open={!!editing} onClose={onClose} title={existing ? "Edit camp" : "Add a camp"} footer={
      <div className="flex gap-2">
        {existing ? <Button variant="danger" onClick={() => { removeCamp(user.id, existing.id); toast("Camp removed", "info"); onClose(); }}><Trash2 aria-hidden />Remove</Button> : null}
        <Button className="ml-auto" onClick={save} data-testid="save-camp">{existing ? "Save" : "Post camp"}</Button>
      </div>
    }>
      <div className="space-y-4 px-5 py-4">
        <Field label="Camp name" htmlFor="cp-name"><Input id="cp-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Summer Prospect Camp" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hosted by" htmlFor="cp-host"><Input id="cp-host" value={f.host} onChange={(e) => setF({ ...f, host: e.target.value })} placeholder="School name" /></Field>
          <Field label="Division" htmlFor="cp-div"><Select id="cp-div" value={f.division} onChange={(e) => setF({ ...f, division: e.target.value as CampInput["division"] })}>{DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.short}</option>)}</Select></Field>
        </div>
        <div className="grid grid-cols-[1fr_80px] gap-3">
          <Field label="City" htmlFor="cp-city"><Input id="cp-city" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
          <Field label="State" htmlFor="cp-state"><Input id="cp-state" value={f.state} maxLength={2} onChange={(e) => setF({ ...f, state: e.target.value.toUpperCase() })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Camp date" htmlFor="cp-date"><Input id="cp-date" type="date" value={f.startsOn} onChange={(e) => setF({ ...f, startsOn: e.target.value })} /></Field>
          <Field label="Sign up by" htmlFor="cp-deadline"><Input id="cp-deadline" type="date" value={f.registrationDeadline} onChange={(e) => setF({ ...f, registrationDeadline: e.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cost ($)" htmlFor="cp-cost" hint="0 = free"><Input id="cp-cost" type="number" min={0} value={String(f.cost)} onChange={(e) => setF({ ...f, cost: Number(e.target.value) })} /></Field>
          <Field label="Positions" htmlFor="cp-pos" optional><Input id="cp-pos" value={f.positions} onChange={(e) => setF({ ...f, positions: e.target.value })} placeholder="All positions" /></Field>
        </div>
        <Field label="Official registration link" htmlFor="cp-url"><Input id="cp-url" inputMode="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://" /></Field>
        <Field label="Notes for athletes" htmlFor="cp-notes" optional><Textarea id="cp-notes" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <div><p className="mb-1.5 text-[0.8125rem] font-semibold text-ink">Who it&apos;s for</p><GradePicker value={f.gradeLevels ?? []} onChange={(g) => setF({ ...f, gradeLevels: g.length ? g : null })} /></div>
        {!existing ? <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="size-4" checked={!!f.notify} onChange={(e) => setF({ ...f, notify: e.target.checked })} />Notify those athletes</label> : null}
        {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export function ReportsAdmin() {
  const { state } = useConsole();
  const today = useToday();
  const exportCsv = useRosterExport();
  const rows = useMemo(() => athleteRows(state, today), [state, today]);
  const [sort, setSort] = useState<"name" | "emails" | "schools" | "profile">("name");
  const sent = (id: string) => state.emails.filter((e) => e.athleteId === id && e.status === "sent_manual").length;
  const sorted = [...rows].sort((a, b) =>
    sort === "name" ? a.name.localeCompare(b.name)
      : sort === "emails" ? sent(b.athlete.id) - sent(a.athlete.id)
        : sort === "schools" ? b.summary.total - a.summary.total
          : b.completion - a.completion);
  const totals = {
    players: rows.length,
    emails: state.emails.filter((e) => e.status === "sent_manual").length,
    replies: rows.reduce((n, r) => n + r.summary.responses, 0),
    offers: rows.reduce((n, r) => n + r.summary.offers, 0),
    film: state.filmReviews.filter((r) => r.ready === "ready").length,
  };
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Library & reports" title="Reports" description="How every player is doing, in one table. Export it as a spreadsheet anytime." actions={<Button variant="secondary" onClick={exportCsv} disabled={!rows.length} data-testid="export-report"><Download aria-hidden />Export spreadsheet</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Players" value={totals.players} />
        <StatTile label="Emails sent" value={totals.emails} />
        <StatTile label="Coach replies" value={totals.replies} />
        <StatTile label="Offers" value={totals.offers} />
        <StatTile label="Film ready" value={totals.film} />
      </div>
      {!rows.length ? <Panel><EmptyState icon={<BarChart3 />} title="No players yet">Reports fill in as your team joins.</EmptyState></Panel> : (
        <Panel className="overflow-hidden">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm" data-testid="report-table">
              <thead className="border-b border-line bg-surface-2 text-[0.75rem] uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-2.5"><button type="button" onClick={() => setSort("name")} className="font-semibold uppercase tracking-wide hover:text-ink">Player</button></th>
                  <th className="px-3 py-2.5">Class</th>
                  <th className="px-3 py-2.5"><button type="button" onClick={() => setSort("profile")} className="font-semibold uppercase tracking-wide hover:text-ink">Profile</button></th>
                  <th className="px-3 py-2.5 text-right"><button type="button" onClick={() => setSort("schools")} className="font-semibold uppercase tracking-wide hover:text-ink">Schools</button></th>
                  <th className="px-3 py-2.5 text-right"><button type="button" onClick={() => setSort("emails")} className="font-semibold uppercase tracking-wide hover:text-ink">Emails sent</button></th>
                  <th className="px-3 py-2.5 text-right">Replies</th>
                  <th className="px-3 py-2.5 text-right">Offers</th>
                  <th className="px-3 py-2.5">Last reached out</th>
                  <th className="px-3 py-2.5">Film</th>
                  <th className="px-3 py-2.5">Stats</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {sorted.map((r) => {
                  const film = r.athlete.recruiting.highlightUrl || r.athlete.recruiting.hudlUrl;
                  return (
                    <tr key={r.athlete.id}>
                      <td className="px-3 py-2.5"><Link href={`/coordinator/athletes/${r.athlete.id}`} className="font-semibold text-ink hover:text-primary-text">{r.name}</Link></td>
                      <td className="px-3 py-2.5 text-ink">{r.athlete.basic.gradYear ?? "—"} {r.grade ? <span className="text-muted">{GRADE_LABELS[r.grade]}</span> : null}</td>
                      <td className="px-3 py-2.5 text-ink">{r.completion}%</td>
                      <td className="px-3 py-2.5 text-right text-ink">{r.summary.total}</td>
                      <td className="px-3 py-2.5 text-right text-ink">{sent(r.athlete.id)}</td>
                      <td className="px-3 py-2.5 text-right text-ink">{r.summary.responses}</td>
                      <td className="px-3 py-2.5 text-right text-ink">{r.summary.offers}</td>
                      <td className="px-3 py-2.5">{(() => {
                        const d = outreachStatus(r.athlete, r.grade, state.contacts, state.emails, today).daysSinceOutreach;
                        return d === null ? <Badge tone="warning">Never</Badge> : d >= 14 ? <Badge tone="warning">{d} days ago</Badge> : <span className="text-ink">{d === 0 ? "Today" : `${d} days ago`}</span>;
                      })()}</td>
                      <td className="px-3 py-2.5">{film ? <Badge tone="success">Added</Badge> : <Badge tone="warning">Missing</Badge>}</td>
                      <td className="px-3 py-2.5">{r.athlete.athletic.seasonStats ? <Badge tone="success">{r.athlete.athletic.seasonStats.season}</Badge> : <Badge tone="warning">Missing</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

export function PipelineAdmin() {
  const { state } = useConsole();
  const today = useToday();
  const rows = athleteRows(state, today).filter((r) => r.summary.total > 0).sort((a, b) => b.summary.offers - a.summary.offers || b.summary.responses - a.summary.responses || b.summary.total - a.summary.total);
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Recruiting" title="Recruiting Pipeline" description="Every relationship your players have with college programs, by class and stage." />
      <Panel className="mb-5"><PanelBody><PipelinePreview /></PanelBody></Panel>
      <Panel>
        <PanelHeader title="By player" description="Who has the most going on. Tap a name to see their schools." />
        <PanelBody>
          {rows.length ? (
            <ul className="divide-y divide-line text-sm" data-testid="pipeline-players">
              {rows.map((r) => (
                <li key={r.athlete.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                  <Link href={`/coordinator/athletes/${r.athlete.id}`} className="min-w-40 flex-1 font-semibold text-ink hover:text-primary-text">{r.name}</Link>
                  <span className="tabular-nums text-muted">{r.summary.total} schools</span>
                  <span className="tabular-nums text-muted">{r.summary.responses} replies</span>
                  {r.summary.offers ? <Badge tone="success">{r.summary.offers} offer{r.summary.offers === 1 ? "" : "s"}</Badge> : null}
                  {r.summary.committed ? <Badge tone="primary">Committed</Badge> : null}
                  {r.summary.followUpsDue ? <Badge tone="warning">{r.summary.followUpsDue} follow-up{r.summary.followUpsDue === 1 ? "" : "s"} due</Badge> : null}
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No schools yet">As players add schools to their list, they show here.</EmptyState>}
        </PanelBody>
      </Panel>
    </div>
  );
}
