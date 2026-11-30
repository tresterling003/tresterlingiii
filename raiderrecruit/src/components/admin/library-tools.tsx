"use client";

import { BookOpen, Building2, ExternalLink, Loader2, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/misc";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { useConsole } from "@/components/shell/console";
import { addCollege, addResource, removeCollege, removeResource, updateCollege } from "@/lib/data/program-actions";
import { formatDate } from "@/lib/dates";
import { DIVISIONS, divisionShort } from "@/lib/domain";
import { findSchool } from "@/lib/schools/client";
import type { SchoolLookupResult } from "@/lib/schools/types";
import type { CollegeEntry, Division, ResourceCategory } from "@/lib/types";

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const toStaff = (r: SchoolLookupResult) => r.coaches.map((c) => ({ name: c.name, title: c.title, email: c.email, phone: c.phone, x: c.x, profileUrl: c.profileUrl }));
const sourceOf = (r: SchoolLookupResult) => {
  const s = r.sources.find((x) => x.label !== "Wikipedia") ?? r.sources[0];
  return s ? { label: host(s.url), url: s.url, checkedOn: r.checkedAt } : undefined;
};

// ---------------------------------------------------------------------------
// College database
// ---------------------------------------------------------------------------

export function CollegesAdmin() {
  const { state, user } = useConsole();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<SchoolLookupResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [division, setDivision] = useState<Division | "">("");
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const [filter, setFilter] = useState<Division | "all">("all");

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true); setError(null); setFound(null);
    const r = await findSchool(q.trim(), "");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setFound(r);
    setDivision(r.school.division ?? "");
  };
  const add = () => {
    if (!found) return;
    if (!division) return setError("Pick a division.");
    const r = addCollege(user.id, { name: found.school.name, division, conference: found.school.conference, city: found.school.city, state: found.school.state, website: found.school.website, coaches: toStaff(found), source: sourceOf(found) });
    if (!r.ok) return setError(r.error);
    toast(`Added ${found.school.name}`);
    setFound(null); setQ("");
  };
  const refresh = async (c: CollegeEntry) => {
    setRefreshing(c.id);
    const r = await findSchool(c.name, "");
    setRefreshing(null);
    if (!r.ok || !r.coaches.length) return toast(r.ok ? "Couldn't read their staff page right now." : r.error, "error");
    updateCollege(user.id, c.id, { coaches: toStaff(r), source: sourceOf(r) });
    toast(`Updated ${c.name}'s staff`);
  };
  const shown = state.colleges.filter((c) => filter === "all" || c.division === filter);

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Recruiting data" title="College Database" description="Your program's list of schools, with each current coaching staff read from the school's official site. Athletes browse it in College Finder and add schools in one tap." />
      <Panel className="mb-5">
        <PanelBody className="space-y-4">
          <form onSubmit={search} className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">School name</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a school: Texas Tech, Tarleton State, Navarro…" className="pl-9" data-testid="college-query" />
            </label>
            <Button type="submit" disabled={busy} data-testid="college-find">{busy ? <Loader2 className="animate-spin" aria-hidden /> : <Search aria-hidden />}Find</Button>
          </form>
          {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
          {found ? (
            <div className="rounded-md border border-line p-4" data-testid="college-found">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{found.school.name}</p>
                  <p className="text-sm text-muted">{[found.school.division ? divisionShort(found.school.division) : null, found.school.conference, [found.school.city, found.school.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
                  <p className="mt-1 text-[0.8125rem] text-muted">{found.coaches.length} staff found{found.coaches.some((c) => c.email) ? `, ${found.coaches.filter((c) => c.email).length} with emails` : ""}</p>
                  {found.notes.map((n) => <p key={n} className="mt-1 text-[0.8125rem] text-warning">{n}</p>)}
                </div>
                {!found.school.division ? (
                  <Select aria-label="Division" value={division} onChange={(e) => setDivision(e.target.value as Division)} className="w-36">
                    <option value="">Division…</option>
                    {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.short}</option>)}
                  </Select>
                ) : null}
                <Button onClick={add} data-testid="college-add"><Plus aria-hidden />Add to list</Button>
              </div>
            </div>
          ) : null}
        </PanelBody>
      </Panel>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {(["all", ...DIVISIONS.map((d) => d.id)] as const).map((d) => (
          <button key={d} type="button" onClick={() => setFilter(d)} aria-pressed={filter === d} className={`h-8 rounded-md border px-3 text-[0.8125rem] font-semibold ${filter === d ? "border-primary bg-primary-soft text-primary-soft-fg" : "border-line bg-surface text-muted"}`}>
            {d === "all" ? `All (${state.colleges.length})` : `${divisionShort(d)} (${state.colleges.filter((c) => c.division === d).length})`}
          </button>
        ))}
      </div>
      {!shown.length ? (
        <Panel><EmptyState icon={<Building2 />} title="No schools on the list yet">Search above to add the schools your athletes should look at.</EmptyState></Panel>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" data-testid="college-list">
          {shown.map((c) => (
            <li key={c.id}>
              <Panel className="h-full">
                <PanelBody>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink">{c.name}</p>
                      <p className="text-sm text-muted">{[c.division ? divisionShort(c.division) : null, c.conference, [c.city, c.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
                    </div>
                    <Button variant="ghost" size="sm" aria-label={`Refresh ${c.name} staff`} onClick={() => refresh(c)} disabled={refreshing === c.id}><RefreshCw className={refreshing === c.id ? "animate-spin" : undefined} aria-hidden /></Button>
                    <Button variant="ghost" size="sm" aria-label={`Remove ${c.name}`} onClick={() => removeCollege(user.id, c.id)}><Trash2 aria-hidden /></Button>
                  </div>
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-muted">{c.coaches.length} coaches & staff</summary>
                    <ul className="mt-2 space-y-1">
                      {c.coaches.slice(0, 40).map((s) => <li key={s.name} className="text-ink">{s.name} <span className="text-muted">· {s.title}{s.email ? ` · ${s.email}` : ""}</span></li>)}
                    </ul>
                  </details>
                  {c.source ? <a href={c.source.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[0.75rem] text-muted hover:text-ink"><ExternalLink className="size-3" aria-hidden />{c.source.label} · checked {formatDate(c.source.checkedOn, { month: "short", day: "numeric", year: "numeric" })}</a> : null}
                </PanelBody>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------

export const RESOURCE_CATEGORIES: ResourceCategory[] = ["Eligibility", "Recruiting", "Academics", "Camps", "Film", "Paying for college", "Other"];

export function ResourcesAdmin() {
  const { state, user } = useConsole();
  const toast = useToast();
  const [f, setF] = useState({ title: "", url: "", description: "", category: "Recruiting" as ResourceCategory });
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    const r = addResource(user.id, f);
    if (!r.ok) return setError(r.error);
    setError(null);
    setF({ title: "", url: "", description: "", category: f.category });
    toast("Resource added");
  };
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Library" title="Resources" description="Links your athletes and families should have: eligibility, financial aid, your own guides. Athletes see these on their Resources page." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel>
          <PanelHeader title="Add a link" icon={<BookOpen />} />
          <PanelBody className="space-y-4">
            <Field label="Title" htmlFor="rs-title"><Input id="rs-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Our recruiting timeline (PDF)" /></Field>
            <Field label="Link" htmlFor="rs-url"><Input id="rs-url" inputMode="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://" /></Field>
            <Field label="What it's for" htmlFor="rs-desc" optional><Textarea id="rs-desc" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
            <Field label="Category" htmlFor="rs-cat">
              <Select id="rs-cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ResourceCategory })}>
                {RESOURCE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </Field>
            {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
            <Button onClick={add} data-testid="add-resource"><Plus aria-hidden />Add</Button>
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Library" />
          <PanelBody>
            {state.resources.length ? (
              <ul className="divide-y divide-line" data-testid="resource-list">
                {state.resources.map((r) => (
                  <li key={r.id} className="flex items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-text hover:underline">{r.title}</a>
                      {r.description ? <p className="text-sm text-muted">{r.description}</p> : null}
                      <p className="mt-0.5 text-[0.75rem] text-subtle">{r.category} · {host(r.url)}{r.builtIn ? " · official site" : ""}</p>
                    </div>
                    <Badge tone="neutral">{r.category}</Badge>
                    <Button variant="ghost" size="sm" aria-label={`Remove ${r.title}`} onClick={() => removeResource(user.id, r.id)}><Trash2 aria-hidden /></Button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No resources yet.</p>}
          </PanelBody>
        </Panel>
      </div>
    </div>
  );
}
