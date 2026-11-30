"use client";

import { ArrowLeft, Check, ExternalLink, Eye, Lock, Pencil, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Meter, ProgressRing } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { useAthleteConsole } from "@/components/shell/console";
import { saveProfileSection, setPublicFields } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { formatDate } from "@/lib/dates";
import {
  AID_OPTIONS, DIVISIONS, ELIGIBILITY_OPTIONS, GPA_SCALES, MEASUREMENTS, PUBLIC_FIELDS, TRAVEL_OPTIONS,
  formatHeight, formatInchesAsFeet, positionLabel,
} from "@/lib/domain";
import { profileCompletion } from "@/lib/logic/completion";
import { athleteGrade, GRADE_LABELS } from "@/lib/logic/stage";
import {
  academicToForm, athleticToForm, basicToForm, parseAcademic, parseAthletic, parseBasic, parseRecruiting, recruitingToForm,
  type AcademicForm, type AthleticForm, type BasicForm, type RecruitingForm,
} from "@/lib/validation";
import type { Athlete, ProfileSection, PublicFieldKey } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AcademicFields, AthleticFields, BasicFields, PrivateNote, RecruitingFields } from "./fields";

const SECTION_TITLES: Record<ProfileSection, string> = {
  basic: "Basic information",
  athletic: "Athletic information",
  academic: "Academic information",
  recruiting: "Recruiting information",
};

export function ProfileView() {
  const { athlete } = useAthleteConsole();
  const today = useToday();
  const completion = profileCompletion(athlete, today);
  const name = `${athlete.basic.firstName} ${athlete.basic.lastName}`.trim() || "Your profile";

  // Arriving from a to-do: "?edit=recruiting" opens that section ready to fill in;
  // "?section=athletic" (or an old-style #hash) just scrolls to it.
  const params = useSearchParams();
  const edit = (params.get("edit") ?? "") as ProfileSection | "";
  const target = edit || params.get("section") || "";
  useEffect(() => {
    const id = target || window.location.hash.slice(1);
    if (id) window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }, [target]);

  return (
    <div className="animate-fade-up">
      <Link href="/athlete/me" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden />Me</Link>
      <h1 className="display-xl mb-6 text-ink">{name}</h1>
      <div className="mb-5 rounded-2xl bg-surface-2 p-4 lg:hidden" data-testid="profile-needed">
        <div className="flex items-center gap-3">
          <ProgressRing value={completion.percent} label="Profile completion" size={52} stroke={5}>
            <span className="text-xs font-bold text-ink">{completion.percent}%</span>
          </ProgressRing>
          <p className="text-sm text-ink">
            {completion.missing.length ? <><span className="font-semibold">Still needed:</span> {completion.missing.map((m) => m.label.toLowerCase()).join(", ")}</> : <span className="font-semibold">Everything required is done.</span>}
            <span className="block text-muted">Only required items count. Optional ones never lower it.</span>
          </p>
        </div>
        {completion.missing.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {[...new Set(completion.missing.map((m) => m.section))].map((sec) => (
              <Link key={sec} href={`/athlete/profile?edit=${sec}`} className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-fg hover:bg-primary-hover">Fill in {SECTION_TITLES[sec].replace(" information", "").toLowerCase()}</Link>
            ))}
          </div>
        ) : null}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <BasicSection athlete={athlete} autoEdit={edit === "basic"} />
          <AthleticSection athlete={athlete} autoEdit={edit === "athletic"} />
          <AcademicSection athlete={athlete} autoEdit={edit === "academic"} />
          <RecruitingSection athlete={athlete} autoEdit={edit === "recruiting"} />
          <VisibilitySection athlete={athlete} />
        </div>
        <aside className="hidden space-y-5 lg:sticky lg:top-20 lg:block lg:self-start">
          <Panel>
            <PanelHeader title="Profile strength" />
            <PanelBody>
              <div className="flex items-center gap-4">
                <ProgressRing value={completion.percent} label="Profile completion" size={76} stroke={7}>
                  <span className="text-lg font-semibold text-ink" data-testid="profile-completion">{completion.percent}%</span>
                </ProgressRing>
                <p className="text-sm text-muted">{completion.filled} of {completion.total} required items done. Optional items never lower this.</p>
              </div>
              <ul className="mt-4 space-y-3">
                {(Object.keys(SECTION_TITLES) as ProfileSection[]).map((s) => (
                  <li key={s}>
                    <a href={`#${s}`} className="mb-1 flex justify-between text-[0.8125rem] font-medium text-ink hover:text-primary-text">
                      <span>{SECTION_TITLES[s]}</span>
                      <span>{completion.bySection[s].filled}/{completion.bySection[s].total}</span>
                    </a>
                    <Meter value={completion.bySection[s].percent} label={`${SECTION_TITLES[s]} completion`} size="sm" tone={completion.bySection[s].percent === 100 ? "success" : "primary"} />
                  </li>
                ))}
              </ul>
              {completion.missing.length ? (
                <div className="mt-4 border-t border-line pt-3">
                  <p className="text-[0.8125rem] font-semibold text-ink">Still needed</p>
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {completion.missing.map((m) => (
                      <li key={m.key}><a href={`#${m.section}`} className="inline-block rounded-[4px] border border-line px-1.5 py-0.5 text-[0.75rem] text-muted hover:border-primary/50 hover:text-ink">{m.label}</a></li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {completion.optionalMissing.length ? (
                <div className="mt-4 border-t border-line pt-3">
                  <p className="text-[0.8125rem] font-semibold text-ink">Nice to have <span className="font-normal text-subtle">· optional</span></p>
                  <p className="mt-1 text-[0.75rem] text-muted">{completion.optionalMissing.map((m) => m.label).join(", ")}</p>
                </div>
              ) : null}
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title="Your privacy" icon={<ShieldCheck />} />
            <PanelBody className="space-y-2 text-[0.8125rem] text-muted">
              <p><span className="font-semibold text-ink">Who can see this profile:</span> you and your recruiting coordinator.</p>
              <p>Academic and financial details stay private. Public recruiting pages are not enabled yet; your visibility choices below are saved for when they launch after district approval.</p>
            </PanelBody>
          </Panel>
        </aside>
      </div>
    </div>
  );
}

// --- Section scaffolding ---------------------------------------------------------------

function SectionPanel({
  id, title, description, editing, onEdit, children, badge, filled, total,
}: { id: string; title: string; description?: string; editing: boolean; onEdit: () => void; children: ReactNode; badge?: ReactNode; filled: number; total: number }) {
  return (
    <Panel id={id} className="scroll-mt-24" aria-labelledby={`${id}-title`}>
      <PanelHeader
        id={`${id}-title`}
        title={<span className="inline-flex items-center gap-2">{title}{badge}</span>}
        description={description}
        action={
          <div className="flex items-center gap-3">
            <span className={cn("text-[0.8125rem] font-semibold", filled === total ? "text-success" : "text-muted")}>{filled}/{total}</span>
            {!editing ? (
              <Button size="sm" variant="secondary" onClick={onEdit} data-testid={`edit-${id}`}>
                <Pencil aria-hidden />Edit
              </Button>
            ) : null}
          </div>
        }
      />
      <PanelBody>{children}</PanelBody>
    </Panel>
  );
}

function FormActions({ onCancel, saving }: { onCancel: () => void; saving?: boolean }) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
      <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      <Button type="submit" disabled={saving}><Check aria-hidden />Save changes</Button>
    </div>
  );
}

function useSection<F>(init: () => F, autoEdit = false) {
  const [editing, setEditing] = useState(autoEdit);
  const [form, setForm] = useState<F>(init);
  useEffect(() => {
    if (autoEdit) { setForm(init()); setEditing(true); }
    // Open once when arriving with ?edit=; later edits are the athlete's choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoEdit]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const start = () => { setForm(init()); setErrors({}); setEditing(true); };
  const cancel = () => { setEditing(false); setErrors({}); };
  const set = <K extends keyof F>(k: K, v: F[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => {
      if (!e[k as string]) return e;
      const next = { ...e };
      delete next[k as string];
      return next;
    });
  };
  return { editing, setEditing, form, set, errors, setErrors, start, cancel };
}

function DataGrid({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <dl className={cn("grid gap-x-6 gap-y-4", cols === 3 ? "sm:grid-cols-2 xl:grid-cols-3" : "sm:grid-cols-2")}>{children}</dl>;
}

function Datum({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  const empty = children === null || children === undefined || children === "" || children === false;
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-full")}>
      <dt className="text-[0.75rem] font-semibold uppercase tracking-wide text-subtle">{label}</dt>
      <dd className={cn("mt-0.5 text-[0.9375rem]", empty ? "text-subtle italic" : "text-ink")}>{empty ? "Not added" : children}</dd>
    </div>
  );
}

function useSaved() {
  const toast = useToast();
  return (label: string) => toast(`${label} saved`);
}

// --- Sections ---------------------------------------------------------------------------

function BasicSection({ athlete, autoEdit = false }: { athlete: Athlete; autoEdit?: boolean }) {
  const { user } = useAthleteConsole();
  const today = useToday();
  const s = useSection<BasicForm>(() => basicToForm(athlete.basic), autoEdit);
  const saved = useSaved();
  const c = profileCompletion(athlete).bySection.basic;
  const grade = athleteGrade(athlete, today);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseBasic(s.form);
    if (!r.ok) return s.setErrors(r.errors);
    const res = saveProfileSection(user.id, athlete.id, { section: "basic", value: r.value });
    if (res.ok) { s.setEditing(false); saved("Basic information"); } else s.setErrors({ _form: res.error });
  };
  return (
    <SectionPanel id="basic" title="Basic information" editing={s.editing} onEdit={s.start} filled={c.filled} total={c.total}>
      {s.editing ? (
        <form onSubmit={submit} noValidate>
          <BasicFields form={s.form} set={s.set} errors={s.errors} today={today} />
          <FormActions onCancel={s.cancel} />
        </form>
      ) : (
        <DataGrid>
          <Datum label="Name">{`${athlete.basic.firstName} ${athlete.basic.lastName}`.trim()}</Datum>
          <Datum label="Graduation year">{athlete.basic.gradYear}</Datum>
          <Datum label="Grade">{grade ? `${grade}th — ${GRADE_LABELS[grade]}` : null}</Datum>
          <Datum label="Primary position">{athlete.basic.primaryPosition ? positionLabel(athlete.basic.primaryPosition) : null}</Datum>
          <Datum label="Secondary position">{athlete.basic.secondaryPosition ? positionLabel(athlete.basic.secondaryPosition) : null}</Datum>
          <Datum label="Jersey number">{athlete.basic.jerseyNumber ? `#${athlete.basic.jerseyNumber}` : null}</Datum>
          <Datum label="Cell number">{athlete.basic.phone}</Datum>
        </DataGrid>
      )}
    </SectionPanel>
  );
}

export function MeasurementValue({ athlete, k }: { athlete: Athlete; k: (typeof MEASUREMENTS)[number]["key"] }) {
  const m = athlete.athletic[k];
  const def = MEASUREMENTS.find((x) => x.key === k)!;
  if (m.value === null) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>{m.value} {def.unit}{k === "broad" ? <span className="text-muted"> ({formatInchesAsFeet(m.value)})</span> : null}</span>
      {m.source === "verified" ? (
        <Badge tone="success" icon={<ShieldCheck aria-hidden />} title={`Verified by ${m.verifiedBy ?? "staff"}${m.verifiedOn ? ` on ${formatDate(m.verifiedOn, { month: "short", day: "numeric", year: "numeric" })}` : ""}`}>Verified</Badge>
      ) : (
        <Badge tone="muted">Self-reported</Badge>
      )}
    </span>
  );
}

function AthleticSection({ athlete, autoEdit = false }: { athlete: Athlete; autoEdit?: boolean }) {
  const { user } = useAthleteConsole();
  const s = useSection<AthleticForm>(() => athleticToForm(athlete.athletic), autoEdit);
  const saved = useSaved();
  const c = profileCompletion(athlete).bySection.athletic;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseAthletic(s.form);
    if (!r.ok) return s.setErrors(r.errors);
    const res = saveProfileSection(user.id, athlete.id, { section: "athletic", value: r.value });
    if (res.ok) { s.setEditing(false); saved("Athletic information"); } else s.setErrors({ _form: res.error });
  };
  const a = athlete.athletic;
  return (
    <SectionPanel id="athletic" title="Athletic information" editing={s.editing} onEdit={s.start} filled={c.filled} total={c.total}>
      {s.editing ? (
        <form onSubmit={submit} noValidate>
          <AthleticFields form={s.form} set={s.set} errors={s.errors} athlete={athlete} />
          <FormActions onCancel={s.cancel} />
        </form>
      ) : (
        <DataGrid>
          <Datum label="Height">{a.heightIn !== null ? formatHeight(a.heightIn) : null}</Datum>
          <Datum label="Weight">{a.weightLb !== null ? `${a.weightLb} lb` : null}</Datum>
          <Datum label="Varsity seasons">{a.varsityYears}</Datum>
          {MEASUREMENTS.map((m) => (
            <Datum key={m.key} label={m.label}>{a[m.key].value !== null ? <MeasurementValue athlete={athlete} k={m.key} /> : null}</Datum>
          ))}
          <Datum label="Other sports">{a.otherSports}</Datum>
          <Datum label="Athletic statistics" wide>{a.stats}</Datum>
          <Datum label="Awards and accomplishments" wide>{a.awards}</Datum>
        </DataGrid>
      )}
    </SectionPanel>
  );
}

function AcademicSection({ athlete, autoEdit = false }: { athlete: Athlete; autoEdit?: boolean }) {
  const { user } = useAthleteConsole();
  const s = useSection<AcademicForm>(() => academicToForm(athlete.academic), autoEdit);
  const saved = useSaved();
  const c = profileCompletion(athlete).bySection.academic;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseAcademic(s.form);
    if (!r.ok) return s.setErrors(r.errors);
    const res = saveProfileSection(user.id, athlete.id, { section: "academic", value: r.value });
    if (res.ok) { s.setEditing(false); saved("Academic information"); } else s.setErrors({ _form: res.error });
  };
  const ac = athlete.academic;
  return (
    <SectionPanel
      id="academic"
      title="Academic information"
      badge={<Badge tone="primary" icon={<Lock aria-hidden />}>Private</Badge>}
      editing={s.editing}
      onEdit={s.start}
      filled={c.filled}
      total={c.total}
    >
      {s.editing ? (
        <form onSubmit={submit} noValidate>
          <AcademicFields form={s.form} set={s.set} errors={s.errors} />
          <FormActions onCancel={s.cancel} />
        </form>
      ) : (
        <div className="space-y-4">
          <DataGrid>
            <Datum label="GPA">{ac.gpa !== null ? `${ac.gpa} (${GPA_SCALES.find((x) => x.id === ac.gpaScale)!.label})` : null}</Datum>
            <Datum label="Intended major">{ac.intendedMajor}</Datum>
            <Datum label="Eligibility progress">{ELIGIBILITY_OPTIONS.find((o) => o.id === ac.eligibilityStatus)?.label}</Datum>
            <Datum label="SAT">{ac.sat}</Datum>
            <Datum label="ACT">{ac.act}</Datum>
            <Datum label="Academic interests">{ac.academicInterests}</Datum>
          </DataGrid>
          <PrivateNote />
        </div>
      )}
    </SectionPanel>
  );
}

function ExternalUrl({ url }: { url: string }) {
  if (!url) return null;
  let label = url;
  try {
    const u = new URL(url);
    label = `${u.hostname.replace(/^www\./, "")}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    // show raw
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 font-medium text-primary-text hover:underline">
      <span className="truncate">{label}</span>
      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
    </a>
  );
}

function RecruitingSection({ athlete, autoEdit = false }: { athlete: Athlete; autoEdit?: boolean }) {
  const { user } = useAthleteConsole();
  const s = useSection<RecruitingForm>(() => recruitingToForm(athlete.recruiting), autoEdit);
  const saved = useSaved();
  const c = profileCompletion(athlete).bySection.recruiting;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseRecruiting(s.form);
    if (!r.ok) return s.setErrors(r.errors);
    const res = saveProfileSection(user.id, athlete.id, { section: "recruiting", value: r.value });
    if (res.ok) { s.setEditing(false); saved("Recruiting information"); } else s.setErrors({ _form: res.error });
  };
  const r = athlete.recruiting;
  return (
    <SectionPanel id="recruiting" title="Recruiting information" editing={s.editing} onEdit={s.start} filled={c.filled} total={c.total}>
      {s.editing ? (
        <form onSubmit={submit} noValidate>
          <RecruitingFields form={s.form} set={s.set} errors={s.errors} />
          <FormActions onCancel={s.cancel} />
        </form>
      ) : (
        <DataGrid cols={2}>
          <Datum label="Hudl profile">{r.hudlUrl ? <ExternalUrl url={r.hudlUrl} /> : null}</Datum>
          <Datum label="Highlight film">{r.highlightUrl ? <ExternalUrl url={r.highlightUrl} /> : null}</Datum>
          <Datum label="X (Twitter)">{r.socialX ? `@${r.socialX}` : null}</Datum>
          <Datum label="Instagram">{r.socialInstagram ? `@${r.socialInstagram}` : null}</Datum>
          <Datum label="Preferred divisions">{r.preferredDivisions.length ? r.preferredDivisions.map((d) => DIVISIONS.find((x) => x.id === d)!.short).join(", ") : null}</Datum>
          <Datum label="Willingness to travel">{TRAVEL_OPTIONS.find((o) => o.id === r.travelPreference)?.label}</Datum>
          <Datum label="Preferred locations">{r.preferredLocations}</Datum>
          <Datum label="Financial aid importance">{AID_OPTIONS.find((o) => o.id === r.aidImportance)?.label}</Datum>
          <Datum label="Recruiting goals" wide>{r.goals}</Datum>
          <Datum label="Existing recruiting interest" wide>{r.existingInterest}</Datum>
          <Datum label="Schools already contacted" wide>{r.schoolsContacted}</Datum>
          <Datum label="Offers received" wide>{r.offers}</Datum>
        </DataGrid>
      )}
    </SectionPanel>
  );
}

function VisibilitySection({ athlete }: { athlete: Athlete }) {
  const { user } = useAthleteConsole();
  const toast = useToast();
  const [fields, setFields] = useState<PublicFieldKey[]>(athlete.publicFields);
  const dirty = useMemo(() => [...fields].sort().join() !== [...athlete.publicFields].sort().join(), [fields, athlete.publicFields]);
  const toggle = (k: PublicFieldKey, on: boolean) => setFields((f) => (on ? [...f, k] : f.filter((x) => x !== k)));
  const save = () => {
    const r = setPublicFields(user.id, athlete.id, fields);
    if (r.ok) toast("Visibility choices saved");
    else toast(r.error, "error");
  };
  return (
    <Panel id="visibility" className="scroll-mt-24">
      <PanelHeader
        title={<span className="inline-flex items-center gap-2">Public profile visibility <Badge tone="muted" icon={<Eye aria-hidden />}>Not public yet</Badge></span>}
        description="Choose what may appear on a future shareable recruiting page. Everything is off until you turn it on."
      />
      <PanelBody>
        <div className="mb-4 rounded-md border border-line bg-surface-2 px-3.5 py-3 text-[0.8125rem] text-muted">
          Public recruiting pages are <span className="font-semibold text-ink">not enabled</span>. They will launch (Phase 7) only after district approval and privacy safeguards are in place. Nothing you choose here is published today.
        </div>
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {PUBLIC_FIELDS.map((f) => (
            <Switch
              key={f.key}
              label={f.label}
              description={f.sensitive ? "Sensitive — private by default" : undefined}
              checked={fields.includes(f.key)}
              onChange={(on) => toggle(f.key, on)}
            />
          ))}
        </div>
        <div className="mt-5 flex items-center justify-end gap-2 border-t border-line pt-4">
          {dirty ? <span className="mr-auto text-[0.8125rem] text-warning">Unsaved changes</span> : null}
          <Button variant="ghost" disabled={!dirty} onClick={() => setFields(athlete.publicFields)}>Reset</Button>
          <Button disabled={!dirty} onClick={save}><Check aria-hidden />Save visibility</Button>
        </div>
      </PanelBody>
    </Panel>
  );
}
