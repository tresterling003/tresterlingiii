"use client";

import { Check, ExternalLink, Loader2, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useAthleteConsole } from "@/components/shell/console";
import { addSchool } from "@/lib/data/actions";
import { DIVISIONS, divisionShort } from "@/lib/domain";
import { findDuplicateSchool } from "@/lib/logic/tracker";
import { findSchool } from "@/lib/schools/client";
import type { CoachRole, FoundCoach, SchoolLookupResult } from "@/lib/schools/types";
import type { Division, StaffContact } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Pill } from "./ui";

type Step = "search" | "loading" | "result" | "manual";

const ROLE_ORDER: CoachRole[] = ["position", "recruiting", "coordinator", "head"];

function roleText(role: CoachRole, position: string): string {
  if (role === "position") return position ? `${position} coach` : "Position coach";
  if (role === "recruiting") return "Recruiting";
  if (role === "coordinator") return "Coordinator";
  return "Head coach";
}

function host(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

const toStaff = (c: FoundCoach): StaffContact => ({ name: c.name, title: c.title, email: c.email, phone: c.phone, x: c.x, profileUrl: c.profileUrl });

/**
 * "Add a school": the athlete types a name and RaiderRecruit reads the
 * school's official athletics site for the current coaching staff, then
 * suggests the athlete's position coach. Typing it in by hand always works.
 */
export function AddSchoolSheet({ open, onClose, onAdded, initialQuery }: { open: boolean; onClose: () => void; onAdded: (contactId: string) => void; /** Look this school up right away (College Finder). */ initialQuery?: string }) {
  const { state, athlete, user } = useAthleteConsole();
  const toast = useToast();
  const position = athlete.basic.primaryPosition;
  const [step, setStep] = useState<Step>("search");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<SchoolLookupResult | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [division, setDivision] = useState<Division | "">("");
  const [showAll, setShowAll] = useState(false);
  const [manual, setManual] = useState({ school: "", coach: "", title: "", email: "" });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep("search"); setError(""); setResult(null); setPicked(null); setDivision(""); setShowAll(false);
    setManual({ school: "", coach: "", title: "", email: "" });
    if (initialQuery) {
      setQuery(initialQuery);
      void lookup(initialQuery);
      return;
    }
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const lookup = async (q: string, title?: string) => {
    if (q.trim().length < 2) { setError("Type a school name."); return; }
    setError(""); setStep("loading"); setShowAll(false);
    const r = await findSchool(q.trim(), position, title);
    if (!r.ok) { setError(r.error); setStep("search"); return; }
    setResult(r);
    setPicked(r.bestIndex);
    setDivision(r.school.division ?? "");
    setStep("result");
  };

  const dupe = result ? findDuplicateSchool(state.contacts, athlete.id, result.school.name) : undefined;

  const save = () => {
    if (!result) return;
    if (!division) { setError("Pick a division."); return; }
    const coach = picked !== null ? result.coaches[picked] ?? null : null;
    const staffPage = result.sources.find((s) => s.label !== "Wikipedia") ?? result.sources[0];
    const r = addSchool(user.id, athlete.id, {
      schoolName: result.school.name, division, conference: result.school.conference, city: result.school.city, state: result.school.state,
      coach: coach ? toStaff(coach) : null,
      otherCoaches: result.coaches.filter((_, i) => i !== picked).map(toStaff),
      source: staffPage ? { label: host(staffPage.url), url: staffPage.url, checkedOn: result.checkedAt } : undefined,
    });
    if (!r.ok) { setError(r.error); return; }
    toast(`Added ${result.school.name}`);
    onAdded(r.contactId);
  };

  const saveManual = () => {
    if (!division) { setError("Pick a division."); return; }
    if (!manual.coach.trim()) { setError("Add the coach's name. Find it on the school's football staff page."); return; }
    const r = addSchool(user.id, athlete.id, {
      schoolName: manual.school, division,
      coach: { name: manual.coach, title: manual.title || "Coach", email: manual.email || undefined },
    });
    if (!r.ok) { setError(r.error); return; }
    toast(`Added ${manual.school.trim()}`);
    onAdded(r.contactId);
  };

  const coaches = result?.coaches ?? [];
  const highlighted = coaches.map((c, i) => ({ c, i })).filter(({ c, i }) => showAll || c.roles.length > 0 || i === picked);
  const visible = highlighted.length ? highlighted : coaches.slice(0, 8).map((c, i) => ({ c, i }));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={step === "manual" ? "Add it yourself" : "Add a school"}
      footer={
        step === "result" && result ? (
          dupe ? (
            <Pill className="w-full" onClick={() => onAdded(dupe.id)}>Already on your list · open it</Pill>
          ) : (
            <Pill className="w-full" onClick={save} data-testid="add-school-confirm">Add {result.school.name}</Pill>
          )
        ) : step === "manual" ? (
          <Pill className="w-full" onClick={saveManual} data-testid="manual-save">Add school</Pill>
        ) : undefined
      }
    >
      <div className="px-5 py-4">
        {step === "search" || step === "loading" ? (
          <form onSubmit={(e) => { e.preventDefault(); void lookup(query); }} className="space-y-4">
            <label className="relative block">
              <span className="sr-only">School name</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-subtle" aria-hidden />
              <input
                ref={inputRef} id="school-query" value={query} onChange={(e) => setQuery(e.target.value)} disabled={step === "loading"}
                placeholder="Texas Tech, SMU, Tarleton State…" autoComplete="off" enterKeyHint="search"
                className="h-14 w-full rounded-full bg-surface-2 pl-12 pr-4 text-lg text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            {error ? <p className="text-sm font-semibold text-danger" role="alert">{error}</p> : null}
            <Pill type="submit" className="w-full" disabled={step === "loading"} data-testid="find-school">
              {step === "loading" ? <><Loader2 className="animate-spin" aria-hidden />Finding the coaching staff…</> : "Find coaches"}
            </Pill>
            <p className="text-center text-sm text-muted">We read the school&apos;s official athletics site for its current staff, then find your {position || "position"} coach.</p>
            <button type="button" onClick={() => { setStep("manual"); setError(""); setManual((m) => ({ ...m, school: query })); }} className="mx-auto block text-sm font-semibold text-primary-text underline-offset-2 hover:underline" data-testid="manual-school">
              Add it yourself instead
            </button>
          </form>
        ) : null}

        {step === "result" && result ? (
          <div className="space-y-5" data-testid="school-result">
            <div>
              <p className="font-display text-3xl font-bold uppercase leading-none text-ink">{result.school.name}</p>
              <p className="mt-1 text-sm text-muted">
                {[result.school.division ? divisionShort(result.school.division) : null, result.school.conference, [result.school.city, result.school.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
              </p>
              {result.candidates.length ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted">Not it?</span>
                  {result.candidates.map((c) => (
                    <button key={c.title} type="button" onClick={() => void lookup(result.query, c.title)} className="h-9 rounded-full bg-surface-2 px-3 font-semibold text-ink hover:bg-surface-3">{c.label}</button>
                  ))}
                </div>
              ) : null}
            </div>

            {result.notes.map((n) => <p key={n} className="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-ink">{n}</p>)}

            {!result.school.division ? (
              <div>
                <p className="mb-2 font-semibold text-ink">Division</p>
                <DivisionPicker value={division} onChange={setDivision} />
              </div>
            ) : null}

            {coaches.length ? (
              <div>
                <p className="mb-2 font-semibold text-ink">Who gets your emails?</p>
                <ul className="space-y-2" role="radiogroup" aria-label="Coach">
                  {visible.map(({ c, i }) => (
                    <li key={c.name}>
                      <button
                        type="button" role="radio" aria-checked={picked === i} onClick={() => setPicked(i)} data-testid="coach-option"
                        className={cn("flex w-full items-start gap-3 rounded-2xl px-4 py-3 text-left", picked === i ? "bg-primary-soft ring-2 ring-primary" : "bg-surface-2 hover:bg-surface-3")}
                      >
                        <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2", picked === i ? "border-primary bg-primary text-primary-fg" : "border-line-strong")}>
                          {picked === i ? <Check className="size-3.5" aria-hidden /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold text-ink">{c.name}</span>
                          <span className="block text-sm text-muted">{c.title}</span>
                          <span className="mt-1 flex flex-wrap gap-1.5">
                            {ROLE_ORDER.filter((r) => c.roles.includes(r)).map((r) => (
                              <span key={r} className={cn("rounded-full px-2 py-0.5 text-[0.75rem] font-bold", r === "position" ? "bg-primary text-primary-fg" : "bg-surface text-ink")}>{roleText(r, position)}</span>
                            ))}
                            <span className="text-[0.75rem] text-subtle">{c.email ? c.email : "No email listed"}</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {!showAll && coaches.length > visible.length ? (
                  <button type="button" onClick={() => setShowAll(true)} className="mt-2 text-sm font-semibold text-primary-text">Show all {coaches.length} staff</button>
                ) : null}
              </div>
            ) : null}

            {error ? <p className="text-sm font-semibold text-danger" role="alert">{error}</p> : null}

            <div className="space-y-1 text-[0.8125rem] text-muted">
              {result.sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-ink">
                  <ExternalLink className="size-3.5" aria-hidden />{s.label}: {host(s.url)}
                </a>
              ))}
              <p>Checked today. Staff change often, especially in December. Double-check before you send.</p>
            </div>
            <button type="button" onClick={() => { setStep("search"); setError(""); }} className="text-sm font-semibold text-primary-text">Search again</button>
          </div>
        ) : null}

        {step === "manual" ? (
          <div className="space-y-4" data-testid="manual-form">
            <ManualField id="ms-school" label="School" value={manual.school} onChange={(v) => setManual({ ...manual, school: v })} placeholder="Sample State University" />
            <div>
              <p className="mb-2 text-sm font-semibold text-ink">Division</p>
              <DivisionPicker value={division} onChange={setDivision} />
            </div>
            <ManualField id="ms-coach" label="Coach's name" value={manual.coach} onChange={(v) => setManual({ ...manual, coach: v })} placeholder="From the school's football staff page" />
            <ManualField id="ms-title" label="Their title" value={manual.title} onChange={(v) => setManual({ ...manual, title: v })} placeholder="Wide Receivers Coach" />
            <ManualField id="ms-email" label="Their email (if listed)" value={manual.email} onChange={(v) => setManual({ ...manual, email: v })} placeholder="Only from the official site" type="email" />
            {error ? <p className="text-sm font-semibold text-danger" role="alert">{error}</p> : null}
            <p className="text-sm text-muted">Copy it exactly from the school&apos;s official football staff page. Never guess an email.</p>
            <button type="button" onClick={() => { setStep("search"); setError(""); }} className="text-sm font-semibold text-primary-text">Back to search</button>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}

function DivisionPicker({ value, onChange }: { value: Division | ""; onChange: (d: Division) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Division">
      {DIVISIONS.map((d) => (
        <button key={d.id} type="button" role="radio" aria-checked={value === d.id} onClick={() => onChange(d.id)} className={cn("h-10 rounded-full px-4 text-sm font-bold", value === d.id ? "bg-ink text-surface" : "bg-surface-2 text-ink")}>
          {d.short}
        </button>
      ))}
    </div>
  );
}

function ManualField({ id, label, value, onChange, placeholder, type = "text" }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>
      <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-12 w-full rounded-xl bg-surface-2 px-4 text-base text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-ring" />
    </label>
  );
}
