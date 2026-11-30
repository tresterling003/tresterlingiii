"use client";

import { ChevronDown, Lock } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ChipGroup, Field, Input, Select, Textarea } from "@/components/ui/form";
import {
  AID_OPTIONS, DIVISIONS, ELIGIBILITY_OPTIONS, GPA_SCALES, MEASUREMENTS, POSITIONS, TRAVEL_OPTIONS, formatInchesAsFeet,
} from "@/lib/domain";
import { gradeFromGradYear, gradYearOptions, GRADE_LABELS } from "@/lib/logic/stage";
import type { AcademicForm, AthleticForm, BasicForm, RecruitingForm } from "@/lib/validation";
import type { Athlete, Division } from "@/lib/types";

type Errors = Record<string, string>;

/** Optional extras, folded away so the required fields are all you see first. */
export function MoreOptional({ children, label = "More details", open }: { children: ReactNode; label?: string; open?: boolean }) {
  return (
    <details className="group rounded-md border border-line" open={open} data-testid="more-optional">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-ink">
        <span>{label} <span className="font-normal text-subtle">· optional</span></span>
        <ChevronDown className="size-4 text-subtle transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}

/** A dropdown of common answers with "Other" for anything else. */
function SelectOrOther({ id, value, options, onChange, placeholder = "Select one" }: { id: string; value: string; options: string[]; onChange: (v: string) => void; placeholder?: string }) {
  const known = !value || options.includes(value);
  const [other, setOther] = useState(!known);
  return (
    <div className="space-y-2">
      <Select id={id} value={other ? "__other" : value} onChange={(e) => {
        if (e.target.value === "__other") { setOther(true); onChange(""); } else { setOther(false); onChange(e.target.value); }
      }}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
        <option value="__other">Other…</option>
      </Select>
      {other ? <Input aria-label="Other" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Type it in" /> : null}
    </div>
  );
}

const MAJORS = [
  "Undecided", "Business", "Kinesiology / Exercise Science", "Sports Management", "Engineering", "Computer Science",
  "Education", "Criminal Justice", "Communications", "Nursing / Health Sciences", "Biology / Pre-Med", "Psychology",
  "Agriculture", "Construction Management", "Finance / Accounting",
];

const GOALS = [
  "Play college football", "Earn a scholarship", "Play right away", "Get a great education",
  "Stay close to home", "Compete for championships", "Play at the highest level I can",
];

const splitGoals = (v: string) => v.split(/\s*;\s*/).map((x) => x.trim()).filter(Boolean);
type Props<F> = { form: F; set: <K extends keyof F>(k: K, v: F[K]) => void; errors: Errors; idPrefix?: string };

function PositionOptions() {
  const sides = ["Offense", "Defense", "Special Teams", "Multiple"] as const;
  return (
    <>
      <option value="">Select a position</option>
      {sides.map((side) => (
        <optgroup key={side} label={side}>
          {POSITIONS.filter((p) => p.side === side).map((p) => (
            <option key={p.code} value={p.code}>{p.label} ({p.code})</option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

export function BasicFields({ form, set, errors, idPrefix = "b", today }: Props<BasicForm> & { today: string }) {
  const id = (k: string) => `${idPrefix}-${k}`;
  const derived = gradeFromGradYear(form.gradYear ? Number(form.gradYear) : null, today);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="First name" htmlFor={id("firstName")} error={errors.firstName}>
        <Input id={id("firstName")} value={form.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="given-name" invalid={!!errors.firstName} />
      </Field>
      <Field label="Last name" htmlFor={id("lastName")} error={errors.lastName}>
        <Input id={id("lastName")} value={form.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="family-name" invalid={!!errors.lastName} />
      </Field>
      <Field label="Graduation year" htmlFor={id("gradYear")} error={errors.gradYear} hint="Your high school graduation year sets your roadmap.">
        <Select id={id("gradYear")} value={form.gradYear} onChange={(e) => set("gradYear", e.target.value)} invalid={!!errors.gradYear}>
          <option value="">Select year</option>
          {gradYearOptions(today).map((y) => {
            const g = gradeFromGradYear(y, today);
            return <option key={y} value={y}>{y}{g ? ` — ${GRADE_LABELS[g]}` : ""}</option>;
          })}
        </Select>
      </Field>
      <Field label="Position" htmlFor={id("primaryPosition")} error={errors.primaryPosition}>
        <Select id={id("primaryPosition")} value={form.primaryPosition} onChange={(e) => set("primaryPosition", e.target.value)} invalid={!!errors.primaryPosition}>
          <PositionOptions />
        </Select>
      </Field>
      <Field label="Jersey number" htmlFor={id("jerseyNumber")} error={errors.jerseyNumber} optional>
        <Input id={id("jerseyNumber")} value={form.jerseyNumber} onChange={(e) => set("jerseyNumber", e.target.value.replace(/[^\d]/g, "").slice(0, 2))} inputMode="numeric" className="max-w-[120px]" invalid={!!errors.jerseyNumber} />
      </Field>
      <Field label="Cell number" htmlFor={id("phone")} error={errors.phone} optional hint="Goes at the bottom of your recruiting emails so coaches can call or text you.">
        <Input id={id("phone")} type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value.slice(0, 20))} placeholder="(469) 555-0123" invalid={!!errors.phone} />
      </Field>
      <div className="sm:col-span-2">
        <MoreOptional label="Second position, grade">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Secondary position" htmlFor={id("secondaryPosition")} error={errors.secondaryPosition} optional>
              <Select id={id("secondaryPosition")} value={form.secondaryPosition} onChange={(e) => set("secondaryPosition", e.target.value)} invalid={!!errors.secondaryPosition}>
                <PositionOptions />
              </Select>
            </Field>
            <Field label="Current grade" htmlFor={id("gradeLevel")} error={errors.gradeLevel} optional hint={derived ? `Leave on Automatic to use ${GRADE_LABELS[derived].toLowerCase()} (from your graduation year).` : "Leave on Automatic to calculate from your graduation year."}>
              <Select id={id("gradeLevel")} value={form.gradeLevel} onChange={(e) => set("gradeLevel", e.target.value)} invalid={!!errors.gradeLevel}>
                <option value="">Automatic</option>
                <option value="9">9th — Freshman</option>
                <option value="10">10th — Sophomore</option>
                <option value="11">11th — Junior</option>
                <option value="12">12th — Senior</option>
              </Select>
            </Field>
          </div>
        </MoreOptional>
      </div>
    </div>
  );
}

export function AthleticFields({ form, set, errors, idPrefix = "a", athlete }: Props<AthleticForm> & { athlete: Athlete }) {
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Height" htmlFor={id("heightFt")} error={errors.heightFt || errors.heightIn}>
          <div className="flex gap-2">
            <Select id={id("heightFt")} aria-label="Height, feet" value={form.heightFt} onChange={(e) => set("heightFt", e.target.value)} invalid={!!errors.heightFt}>
              <option value="">ft</option>
              {[4, 5, 6, 7].map((f) => <option key={f} value={String(f)}>{f} ft</option>)}
            </Select>
            <Select id={id("heightIn")} aria-label="Height, inches" value={form.heightIn} onChange={(e) => set("heightIn", e.target.value)} invalid={!!errors.heightIn}>
              <option value="">in</option>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={String(i)}>{i} in</option>)}
            </Select>
          </div>
        </Field>
        <Field label="Weight" htmlFor={id("weightLb")} error={errors.weightLb}>
          <Input id={id("weightLb")} value={form.weightLb} onChange={(e) => set("weightLb", e.target.value)} inputMode="numeric" suffix="lb" invalid={!!errors.weightLb} />
        </Field>
      </div>

      <div>
        <p className="text-sm font-semibold text-ink">Measurements <span className="font-normal text-subtle">· optional</span></p>
        <p className="mb-3 text-[0.8125rem] text-muted">
          Enter your best recent numbers. They stay <span className="font-semibold">self-reported</span> until your coordinator verifies them at a supervised testing session. Changing a verified number resets it to self-reported.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MEASUREMENTS.map((m) => {
            const cur = athlete.athletic[m.key];
            const verified = cur.source === "verified" && String(cur.value ?? "") === form[m.key];
            return (
              <Field
                key={m.key}
                label={m.label}
                htmlFor={id(m.key)}
                error={errors[m.key]}
                hint={m.key === "broad" && form.broad ? formatInchesAsFeet(Number(form.broad)) || m.hint : m.hint}
                badge={verified ? <Badge tone="success">Verified</Badge> : null}
              >
                <Input id={id(m.key)} value={form[m.key]} onChange={(e) => set(m.key, e.target.value)} inputMode="decimal" suffix={m.unit} invalid={!!errors[m.key]} />
              </Field>
            );
          })}
        </div>
      </div>

      <p className="rounded-md bg-surface-2 px-3.5 py-3 text-sm text-ink">
        Season stats have their own boxes for your position. <Link href="/athlete/stats" className="font-semibold text-primary-text hover:underline">Enter season stats</Link>
      </p>
      <MoreOptional label="Varsity seasons, awards, other sports">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Varsity seasons" htmlFor={id("varsityYears")} error={errors.varsityYears} optional>
            <Select id={id("varsityYears")} value={form.varsityYears} onChange={(e) => set("varsityYears", e.target.value)} invalid={!!errors.varsityYears}>
              <option value="">Select</option>
              {[0, 1, 2, 3, 4].map((n) => <option key={n} value={String(n)}>{n}</option>)}
            </Select>
          </Field>
          <Field label="Other sports" htmlFor={id("otherSports")} error={errors.otherSports} optional hint="Example: Track (100m, 4x100), basketball.">
            <Input id={id("otherSports")} value={form.otherSports} onChange={(e) => set("otherSports", e.target.value)} invalid={!!errors.otherSports} />
          </Field>
          <Field label="Awards and accomplishments" htmlFor={id("awards")} error={errors.awards} optional hint="All-district, team captain, academic all-state…" className="sm:col-span-2">
            <Textarea id={id("awards")} value={form.awards} onChange={(e) => set("awards", e.target.value)} invalid={!!errors.awards} />
          </Field>
          <Field label="Stats in your own words" htmlFor={id("stats")} error={errors.stats} optional hint="Only if your season stats boxes don't cover it." className="sm:col-span-2">
            <Textarea id={id("stats")} value={form.stats} onChange={(e) => set("stats", e.target.value)} invalid={!!errors.stats} />
          </Field>
        </div>
      </MoreOptional>
    </div>
  );
}

export function PrivateNote() {
  return (
    <div className="flex gap-2.5 rounded-md border border-line bg-surface-2 px-3.5 py-3 text-[0.8125rem] text-muted">
      <Lock className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
      <p><span className="font-semibold text-ink">Private by default.</span> Academic information is visible only to you and authorized staff (your recruiting coordinator). It never appears on a public page unless you turn it on.</p>
    </div>
  );
}

export function AcademicFields({ form, set, errors, idPrefix = "ac" }: Props<AcademicForm>) {
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <div className="space-y-4">
      <PrivateNote />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="GPA" htmlFor={id("gpa")} error={errors.gpa}>
          <div className="flex gap-2">
            <Input id={id("gpa")} value={form.gpa} onChange={(e) => set("gpa", e.target.value)} inputMode="decimal" className="max-w-[130px]" invalid={!!errors.gpa} />
            <Select aria-label="GPA scale" value={form.gpaScale} onChange={(e) => set("gpaScale", e.target.value)}>
              {GPA_SCALES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
          </div>
        </Field>
        <Field label="Intended college major" htmlFor={id("intendedMajor")} error={errors.intendedMajor} optional hint={'"Undecided" is a perfectly good answer.'}>
          <SelectOrOther id={id("intendedMajor")} value={form.intendedMajor} options={MAJORS} onChange={(v) => set("intendedMajor", v)} />
        </Field>
        <Field label="Eligibility progress" htmlFor={id("eligibilityStatus")} error={errors.eligibilityStatus} optional hint="See the Eligibility page for the official sites." className="sm:col-span-2">
          <Select id={id("eligibilityStatus")} value={form.eligibilityStatus} onChange={(e) => set("eligibilityStatus", e.target.value)}>
            <option value="">Select one</option>
            {ELIGIBILITY_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </Select>
        </Field>
      </div>
      <MoreOptional label="Test scores, academic interests">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="SAT score" htmlFor={id("sat")} error={errors.sat} optional hint="If you've taken it.">
            <Input id={id("sat")} value={form.sat} onChange={(e) => set("sat", e.target.value)} inputMode="numeric" invalid={!!errors.sat} />
          </Field>
          <Field label="ACT score" htmlFor={id("act")} error={errors.act} optional hint="If you've taken it.">
            <Input id={id("act")} value={form.act} onChange={(e) => set("act", e.target.value)} inputMode="numeric" invalid={!!errors.act} />
          </Field>
          <Field label="Academic interests" htmlFor={id("academicInterests")} error={errors.academicInterests} optional className="sm:col-span-2">
            <Textarea id={id("academicInterests")} value={form.academicInterests} onChange={(e) => set("academicInterests", e.target.value)} className="min-h-[64px]" invalid={!!errors.academicInterests} />
          </Field>
        </div>
      </MoreOptional>
    </div>
  );
}

export function RecruitingFields({ form, set, errors, idPrefix = "r", part = "all" }: Props<RecruitingForm> & { part?: "all" | "links" | "status" | "preferences" }) {
  const id = (k: string) => `${idPrefix}-${k}`;
  const show = (p: "links" | "status" | "preferences") => part === "all" || part === p;
  return (
    <div className="space-y-6">
      {show("links") ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">Film is the first thing coaches look at. One link is enough: your Hudl profile or a highlight video.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Hudl profile" htmlFor={id("hudlUrl")} error={errors.hudlUrl} hint="Example: https://www.hudl.com/profile/…">
              <Input id={id("hudlUrl")} value={form.hudlUrl} onChange={(e) => set("hudlUrl", e.target.value)} inputMode="url" placeholder="https://www.hudl.com/profile/" invalid={!!errors.hudlUrl} />
            </Field>
            <Field label="Highlight film link" htmlFor={id("highlightUrl")} error={errors.highlightUrl} hint="Hudl or YouTube link to your best highlight film.">
              <Input id={id("highlightUrl")} value={form.highlightUrl} onChange={(e) => set("highlightUrl", e.target.value)} inputMode="url" placeholder="https://" invalid={!!errors.highlightUrl} />
            </Field>
          </div>
        </div>
      ) : null}
      {show("preferences") ? (
        <div>
          <p className="mb-1.5 text-[0.8125rem] font-semibold text-ink">Levels you&apos;d play at</p>
          <ChipGroup<Division>
            label="Preferred college divisions"
            options={DIVISIONS.map((d) => ({ id: d.id, label: d.short }))}
            value={form.preferredDivisions}
            onChange={(v) => set("preferredDivisions", v)}
          />
          <p className="mt-1.5 text-[0.8125rem] text-muted">Pick every level you&apos;d consider. More than one gives you more chances.</p>
        </div>
      ) : null}
      {show("status") ? (
        <div>
          <p className="mb-1.5 text-[0.8125rem] font-semibold text-ink">Your goals <span className="font-normal text-subtle">· optional, pick any</span></p>
          <ChipGroup<string>
            label="Recruiting goals"
            options={GOALS.map((g) => ({ id: g, label: g }))}
            value={splitGoals(form.goals).filter((g) => GOALS.includes(g))}
            onChange={(v) => set("goals", [...v, ...splitGoals(form.goals).filter((g) => !GOALS.includes(g))].join("; "))}
          />
        </div>
      ) : null}
      {show("preferences") ? (
        <Field label="How far would you go for college?" htmlFor={id("travelPreference")} error={errors.travelPreference} optional>
          <Select id={id("travelPreference")} value={form.travelPreference} onChange={(e) => set("travelPreference", e.target.value)}>
            <option value="">Select one</option>
            {TRAVEL_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </Select>
        </Field>
      ) : null}
      <MoreOptional label="Social media, interest so far, money">
        <div className="space-y-4">
          {show("links") ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="X (Twitter) handle" htmlFor={id("socialX")} error={errors.socialX} optional hint="Recruiting accounts only.">
                <Input id={id("socialX")} value={form.socialX} onChange={(e) => set("socialX", e.target.value)} placeholder="@yourname" invalid={!!errors.socialX} />
              </Field>
              <Field label="Instagram handle" htmlFor={id("socialInstagram")} error={errors.socialInstagram} optional>
                <Input id={id("socialInstagram")} value={form.socialInstagram} onChange={(e) => set("socialInstagram", e.target.value)} placeholder="@yourname" invalid={!!errors.socialInstagram} />
              </Field>
              <Field label="Other recruiting profile" htmlFor={id("socialOther")} error={errors.socialOther} optional className="sm:col-span-2">
                <Input id={id("socialOther")} value={form.socialOther} onChange={(e) => set("socialOther", e.target.value)} inputMode="url" placeholder="https://" invalid={!!errors.socialOther} />
              </Field>
            </div>
          ) : null}
          {show("status") ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Existing recruiting interest" htmlFor={id("existingInterest")} error={errors.existingInterest} optional hint="Camp invites, letters, coach visits or calls.">
                <Textarea id={id("existingInterest")} value={form.existingInterest} onChange={(e) => set("existingInterest", e.target.value)} invalid={!!errors.existingInterest} />
              </Field>
              <Field label="Offers received" htmlFor={id("offers")} error={errors.offers} optional>
                <Textarea id={id("offers")} value={form.offers} onChange={(e) => set("offers", e.target.value)} invalid={!!errors.offers} />
              </Field>
              <Field label="Schools already contacted" htmlFor={id("schoolsContacted")} error={errors.schoolsContacted} optional hint="Better: add them on your Schools tab so the app tracks follow-ups." className="sm:col-span-2">
                <Textarea id={id("schoolsContacted")} value={form.schoolsContacted} onChange={(e) => set("schoolsContacted", e.target.value)} className="min-h-[64px]" invalid={!!errors.schoolsContacted} />
              </Field>
            </div>
          ) : null}
          {show("preferences") ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="States or regions you like" htmlFor={id("preferredLocations")} error={errors.preferredLocations} optional hint="e.g. Texas, Oklahoma.">
                <Input id={id("preferredLocations")} value={form.preferredLocations} onChange={(e) => set("preferredLocations", e.target.value)} invalid={!!errors.preferredLocations} />
              </Field>
              <Field label="How important is financial aid?" htmlFor={id("aidImportance")} error={errors.aidImportance} optional>
                <Select id={id("aidImportance")} value={form.aidImportance} onChange={(e) => set("aidImportance", e.target.value)}>
                  <option value="">Select one</option>
                  {AID_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </Select>
              </Field>
              <Field label="Other financial considerations" htmlFor={id("financialNotes")} error={errors.financialNotes} optional hint="Private. Only you and your coordinator can see this." className="sm:col-span-2">
                <Input id={id("financialNotes")} value={form.financialNotes} onChange={(e) => set("financialNotes", e.target.value)} invalid={!!errors.financialNotes} />
              </Field>
            </div>
          ) : null}
        </div>
      </MoreOptional>
    </div>
  );
}
