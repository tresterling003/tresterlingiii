"use client";

import { BookOpen, CalendarDays, Check, ChevronRight, Clapperboard, ExternalLink, Plus, School, ShieldCheck, Tent } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useAthleteConsole } from "@/components/shell/console";
import { cancelFilmReview, requestFilmReview, setCampRsvp } from "@/lib/data/program-actions";
import { useToday } from "@/lib/data/hooks";
import { daysBetween, dueLabel, formatDate, timeAgo } from "@/lib/dates";
import { DIVISIONS, divisionShort, ELIGIBILITY_OPTIONS } from "@/lib/domain";
import { athleteGrade } from "@/lib/logic/stage";
import { findDuplicateSchool, isFollowUpDue } from "@/lib/logic/tracker";
import type { Athlete, Camp, CampRsvp, CollegeEntry, DemoState, Division, GradeLevel } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AddSchoolSheet } from "./add-school";
import { Card, Pill, PillLink, ScreenTitle, SectionTitle } from "./ui";

const forGrade = (levels: GradeLevel[] | null | undefined, grade: GradeLevel | null) => !levels?.length || (grade !== null && levels.includes(grade));

/** Camps the athlete should see: right class, not more than a few days past. */
export function campsFor(state: Pick<DemoState, "camps">, athlete: Athlete, today: string): Camp[] {
  const grade = athleteGrade(athlete, today);
  return state.camps.filter((c) => forGrade(c.gradeLevels, grade)).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}

function Empty({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <Card className="py-10 text-center">
      <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface text-primary-text [&_svg]:size-6">{icon}</span>
      <p className="font-display text-xl font-bold uppercase text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-muted">{children}</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Camps
// ---------------------------------------------------------------------------

const RSVP_LABEL: Record<CampRsvp["status"], string> = { interested: "Interested", registered: "Registered", attended: "Went", not_going: "Not going" };

export function CampsView() {
  const { state, athlete, user } = useAthleteConsole();
  const today = useToday();
  const toast = useToast();
  const camps = campsFor(state, athlete, today);
  const upcoming = camps.filter((c) => daysBetween(today, c.startsOn) >= 0);
  const past = camps.filter((c) => daysBetween(today, c.startsOn) < 0).reverse();
  const rsvp = (id: string) => state.campRsvps.find((r) => r.campId === id && r.athleteId === athlete.id);
  const set = (c: Camp, status: CampRsvp["status"]) => {
    const cur = rsvp(c.id)?.status;
    const r = setCampRsvp(user.id, athlete.id, c.id, cur === status ? null : status);
    if (!r.ok) return toast(r.error, "error");
    if (cur !== status) toast(status === "registered" ? "Nice. Coach can see you're going." : `Marked ${RSVP_LABEL[status].toLowerCase()}`);
  };
  const card = (c: Camp, isPast: boolean) => {
    const mine = rsvp(c.id)?.status;
    const closes = daysBetween(today, c.registrationDeadline);
    const options: CampRsvp["status"][] = isPast ? ["attended", "not_going"] : ["interested", "registered", "not_going"];
    return (
      <li key={c.id}>
        <Card data-testid="camp-card">
          <p className="text-sm font-semibold text-muted">{formatDate(c.startsOn, { weekday: "short", month: "short", day: "numeric" })}{c.city ? ` · ${[c.city, c.state].filter(Boolean).join(", ")}` : ""}</p>
          <p className="mt-0.5 text-lg font-semibold text-ink">{c.name}{c.isSample ? <span className="ml-2 text-sm font-normal text-subtle">(sample)</span> : null}</p>
          <p className="text-muted">{[c.host, divisionShort(c.division), c.positions].filter(Boolean).join(" · ")}</p>
          <p className="mt-2 text-sm text-ink">
            {c.cost ? `$${c.cost}, paid to the camp` : "Free"}
            {!isPast ? <span className={cn("ml-2", closes < 0 ? "text-muted" : closes <= 3 ? "font-semibold text-danger" : "text-muted")}>{closes < 0 ? "Sign-up closed" : `Sign up ${dueLabel(c.registrationDeadline, today).toLowerCase()}`}</span> : null}
          </p>
          {c.notes ? <p className="mt-2 text-sm text-muted">{c.notes}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {options.map((o) => (
              <button key={o} type="button" onClick={() => set(c, o)} aria-pressed={mine === o} data-testid={`camp-${o}`}
                className={cn("inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors", mine === o ? "bg-ink text-surface" : "bg-surface text-ink hover:bg-surface-3")}>
                {mine === o ? <Check className="size-4" aria-hidden /> : null}{RSVP_LABEL[o]}
              </button>
            ))}
            {c.url && !isPast ? <a href={c.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-fg hover:bg-primary-hover">Register<ExternalLink className="size-4" aria-hidden /></a> : null}
          </div>
        </Card>
      </li>
    );
  };
  return (
    <div className="animate-fade-up">
      <ScreenTitle sub="Picked by your coach" title="Camps" />
      {upcoming.length ? <ul className="space-y-3">{upcoming.map((c) => card(c, false))}</ul> : <Empty icon={<Tent />} title="No camps yet">When Coach posts a camp for your class, it shows up here.</Empty>}
      {past.length ? (
        <section className="mt-8">
          <SectionTitle>Past camps</SectionTitle>
          <ul className="space-y-3">{past.slice(0, 10).map((c) => card(c, true))}</ul>
        </section>
      ) : null}
      <p className="mt-6 text-sm text-subtle">You register and pay on the camp&apos;s official site. RaiderRecruit never takes payments.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Highlight Lab
// ---------------------------------------------------------------------------

const FILM_TIPS = [
  "Put your best 3 to 5 plays first. Coaches decide fast.",
  "Keep it 3 to 5 minutes. Quality over quantity.",
  "Mark yourself before the snap (arrow or spot shadow) so coaches know who to watch.",
  "Open with a title card: name, number, position, class, school, height, weight.",
  "Use your most recent season. Update it as soon as new film is ready.",
];

export function HighlightLab() {
  const { state, athlete, user } = useAthleteConsole();
  const toast = useToast();
  const film = athlete.recruiting.highlightUrl || athlete.recruiting.hudlUrl;
  const mine = state.filmReviews.filter((r) => r.athleteId === athlete.id).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const pending = mine.find((r) => r.status === "pending");
  const [url, setUrl] = useState(film);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const send = () => {
    const r = requestFilmReview(user.id, athlete.id, { filmUrl: url.trim(), note });
    if (!r.ok) return setError(r.error);
    setError(null); setNote("");
    toast("Sent to Coach for review");
  };
  return (
    <div className="animate-fade-up space-y-8">
      <ScreenTitle sub="Your film" title="Highlight Lab" />
      <Card>
        <p className="text-sm font-semibold text-muted">Your highlight film</p>
        {film ? (
          <a href={film} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-2 break-all font-semibold text-primary-text hover:underline"><ExternalLink className="size-4 shrink-0" aria-hidden />{film}</a>
        ) : <p className="mt-1 text-ink">No film link yet.</p>}
        <PillLink href="/athlete/profile?edit=recruiting" size="md" tone="outline" className="mt-4">{film ? "Change link" : "Add your film link"}</PillLink>
      </Card>

      <section>
        <SectionTitle>Get Coach&apos;s eyes on it</SectionTitle>
        {pending ? (
          <Card data-testid="film-pending">
            <p className="font-semibold text-ink">Waiting on Coach</p>
            <p className="mt-1 break-all text-sm text-muted">{pending.filmUrl} · sent {timeAgo(pending.requestedAt)}</p>
            <Pill tone="ghost" size="md" className="mt-3 -ml-3" onClick={() => { cancelFilmReview(user.id, pending.id); toast("Request cancelled", "info"); }}>Cancel request</Pill>
          </Card>
        ) : (
          <Card className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-ink">Film link</span>
              <input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://www.hudl.com/video/…" className="h-12 w-full rounded-xl border border-line bg-surface px-4 text-ink" data-testid="film-url" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-ink">Anything you want Coach to look at? <span className="font-normal text-muted">(optional)</span></span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Is my first clip strong enough?" className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-ink" />
            </label>
            {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
            <Pill onClick={send} className="w-full" data-testid="request-film-review"><Clapperboard aria-hidden />Ask Coach to review</Pill>
          </Card>
        )}
      </section>

      {mine.some((r) => r.status === "reviewed") ? (
        <section>
          <SectionTitle>Coach&apos;s feedback</SectionTitle>
          <ul className="space-y-3" data-testid="film-feedback">
            {mine.filter((r) => r.status === "reviewed").map((r) => (
              <li key={r.id}>
                <Card>
                  <p className={cn("text-sm font-bold uppercase tracking-wider", r.ready === "ready" ? "text-success" : "text-warning")}>{r.ready === "ready" ? "Ready to send to coaches" : "Not ready yet"}</p>
                  {r.working ? <p className="mt-2 text-ink"><span className="font-semibold">What&apos;s working: </span>{r.working}</p> : null}
                  {r.fixNext ? <p className="mt-1 text-ink"><span className="font-semibold">Fix next: </span>{r.fixNext}</p> : null}
                  <p className="mt-2 text-sm text-subtle">{r.reviewedBy} · {r.reviewedAt ? timeAgo(r.reviewedAt) : ""}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <SectionTitle>What coaches want to see</SectionTitle>
        <Card>
          <ul className="space-y-2.5">
            {FILM_TIPS.map((t) => <li key={t} className="flex gap-2.5 text-ink"><Check className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden /><span>{t}</span></li>)}
          </ul>
        </Card>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

export function ResourcesView({ category, title = "Resources", sub = "From your coach" }: { category?: string; title?: string; sub?: string }) {
  const { state } = useAthleteConsole();
  const list = state.resources.filter((r) => !category || r.category === category);
  const groups = useMemo(() => {
    const m = new Map<string, typeof list>();
    for (const r of list) m.set(r.category, [...(m.get(r.category) ?? []), r]);
    return [...m.entries()];
  }, [list]);
  return (
    <div className="animate-fade-up space-y-8">
      {title ? <ScreenTitle sub={sub} title={title} /> : null}
      {!list.length ? <Empty icon={<BookOpen />} title="Nothing here yet">Coach adds helpful links here.</Empty> : groups.map(([cat, items]) => (
        <section key={cat}>
          {!category ? <SectionTitle>{cat}</SectionTitle> : null}
          <ul className="space-y-2" data-testid="athlete-resources">
            {items.map((r) => (
              <li key={r.id}>
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="flex min-h-16 items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 hover:bg-surface-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{r.title}</span>
                    <span className="block text-sm text-muted">{r.description || host(r.url)}</span>
                  </span>
                  <ExternalLink className="size-5 shrink-0 text-subtle" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Eligibility
// ---------------------------------------------------------------------------

export function EligibilityView() {
  const { athlete } = useAthleteConsole();
  const status = ELIGIBILITY_OPTIONS.find((o) => o.id === athlete.academic.eligibilityStatus)?.label ?? "Not recorded";
  return (
    <div className="animate-fade-up space-y-8">
      <ScreenTitle sub="Academics" title="Eligibility" />
      <Card>
        <p className="text-sm font-semibold text-muted">Your status</p>
        <p className="mt-1 flex items-center gap-2 text-xl font-semibold text-ink"><ShieldCheck className="size-6 text-primary-text" aria-hidden />{status}</p>
        <PillLink href="/athlete/profile?edit=academic" size="md" tone="outline" className="mt-4">Update</PillLink>
      </Card>
      <p className="text-muted">Rules change. Always check the official sites below, and ask your counselor which core courses count.</p>
      <ResourcesView category="Eligibility" title="" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// College Finder (the program's college list)
// ---------------------------------------------------------------------------

export function CollegeFinder() {
  const { state, athlete } = useAthleteConsole();
  const [division, setDivision] = useState<Division | "all">("all");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState<CollegeEntry | null>(null);
  const shown = state.colleges.filter((c) => (division === "all" || c.division === division) && (!q.trim() || `${c.name} ${c.city} ${c.state} ${c.conference}`.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <div className="animate-fade-up">
      <ScreenTitle sub="Your coach's list" title="College Finder" action={<PillLink href="/athlete/tracker?add=1" size="md" tone="outline"><Plus aria-hidden />Other school</PillLink>} />
      {!state.colleges.length ? (
        <Empty icon={<School />} title="No list yet">Coach hasn&apos;t added schools yet. You can still add any school from your Schools tab.</Empty>
      ) : (
        <>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search schools" aria-label="Search schools" className="mb-3 h-12 w-full rounded-xl border border-line bg-surface px-4 text-ink" />
          <div className="mb-4 flex flex-wrap gap-2">
            {(["all", ...DIVISIONS.map((d) => d.id)] as const).filter((d) => d === "all" || state.colleges.some((c) => c.division === d)).map((d) => (
              <button key={d} type="button" onClick={() => setDivision(d)} aria-pressed={division === d} className={cn("h-9 rounded-full px-4 text-sm font-semibold", division === d ? "bg-ink text-surface" : "bg-surface-2 text-ink hover:bg-surface-3")}>
                {d === "all" ? "All" : divisionShort(d)}
              </button>
            ))}
          </div>
          <ul className="space-y-2" data-testid="college-finder">
            {shown.map((c) => {
              const onList = findDuplicateSchool(state.contacts, athlete.id, c.name);
              return (
                <li key={c.id}>
                  <div className="flex min-h-16 items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{c.name}</span>
                      <span className="block truncate text-sm text-muted">{[c.division ? divisionShort(c.division) : null, c.conference, [c.city, c.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                    </span>
                    {onList ? (
                      <Link href={`/athlete/tracker?contact=${onList.id}`} className="inline-flex h-10 items-center gap-1 rounded-full bg-surface px-4 text-sm font-semibold text-ink">On your list<ChevronRight className="size-4" aria-hidden /></Link>
                    ) : (
                      <button type="button" onClick={() => setAdding(c)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-fg hover:bg-primary-hover" data-testid="finder-add"><Plus className="size-4" aria-hidden />Add</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {!shown.length ? <p className="mt-4 text-muted">No schools match.</p> : null}
        </>
      )}
      <AddSchoolSheet open={!!adding} initialQuery={adding?.name} onClose={() => setAdding(null)} onAdded={() => setAdding(null)} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Calendar (agenda)
// ---------------------------------------------------------------------------

interface AgendaItem { id: string; date: string; title: string; kind: string; href: string }

export function CalendarView() {
  const { state, athlete } = useAthleteConsole();
  const today = useToday();
  const grade = athleteGrade(athlete, today);
  const items = useMemo<AgendaItem[]>(() => {
    const out: AgendaItem[] = [];
    for (const a of state.assignments) if (forGrade(a.gradeLevels, grade) && !a.completedBy.includes(athlete.id)) out.push({ id: a.id, date: a.dueOn, title: a.title, kind: "Assignment", href: "/athlete/roadmap" });
    for (const d of state.deadlines) if ((!d.athleteId || d.athleteId === athlete.id) && forGrade(d.gradeLevels, grade)) out.push({ id: d.id, date: d.dueOn, title: d.title, kind: "Deadline", href: d.href ?? "/athlete/roadmap" });
    for (const c of campsFor(state, athlete, today)) {
      const going = state.campRsvps.find((r) => r.campId === c.id && r.athleteId === athlete.id)?.status;
      if (going === "not_going") continue;
      out.push({ id: `${c.id}-reg`, date: c.registrationDeadline, title: `Sign up: ${c.name}`, kind: "Camp", href: "/athlete/camps" });
      out.push({ id: c.id, date: c.startsOn, title: c.name, kind: going === "registered" ? "Camp · going" : "Camp", href: "/athlete/camps" });
    }
    for (const c of state.contacts) if (c.athleteId === athlete.id && c.followUpOn && (isFollowUpDue(c, today) || daysBetween(today, c.followUpOn) >= 0)) out.push({ id: `fu-${c.id}`, date: c.followUpOn, title: `Follow up: ${c.schoolName}`, kind: "Follow-up", href: `/athlete/email?template=follow_up&contact=${c.id}` });
    return out.filter((e) => daysBetween(today, e.date) >= -7).sort((a, b) => a.date.localeCompare(b.date));
  }, [state, athlete, grade, today]);
  const months = useMemo(() => {
    const m = new Map<string, AgendaItem[]>();
    for (const e of items) { const k = e.date.slice(0, 7); m.set(k, [...(m.get(k) ?? []), e]); }
    return [...m.entries()];
  }, [items]);
  return (
    <div className="animate-fade-up space-y-8">
      <ScreenTitle sub="What's coming up" title="Calendar" />
      {!items.length ? <Empty icon={<CalendarDays />} title="Nothing scheduled">Assignments, camps and follow-ups show up here.</Empty> : months.map(([k, list]) => (
        <section key={k}>
          <SectionTitle>{formatDate(`${k}-01`, { month: "long", year: "numeric" })}</SectionTitle>
          <ul className="space-y-2" data-testid="agenda">
            {list.map((e) => {
              const late = daysBetween(today, e.date) < 0;
              return (
                <li key={e.id}>
                  <Link href={e.href} className="flex min-h-16 items-center gap-4 rounded-2xl bg-surface-2 px-4 py-3 hover:bg-surface-3">
                    <span className="w-12 shrink-0 text-center">
                      <span className="block text-[0.75rem] font-bold uppercase text-muted">{formatDate(e.date, { weekday: "short" })}</span>
                      <span className={cn("block font-display text-2xl font-bold", late ? "text-danger" : "text-ink")}>{Number(e.date.slice(8, 10))}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{e.title}</span>
                      <span className={cn("block text-sm", late ? "font-semibold text-danger" : "text-muted")}>{e.kind}{late ? " · overdue" : ""}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-subtle" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
