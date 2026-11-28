"use client";

import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ChipGroup, Field, Input, Select, Textarea } from "@/components/ui/form";
import {
  AID_OPTIONS, DIVISIONS, ELIGIBILITY_OPTIONS, GPA_SCALES, MEASUREMENTS, POSITIONS, TRAVEL_OPTIONS, formatInchesAsFeet,
} from "@/lib/domain";
import { gradeFromGradYear, gradYearOptions, GRADE_LABELS } from "@/lib/logic/stage";
import type { AcademicForm, AthleticForm, BasicForm, RecruitingForm } from "@/lib/validation";
import type { Athlete, Division } from "@/lib/types";

type Errors = Record<string, string>;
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
      <Field label="Current grade" htmlFor={id("gradeLevel")} error={errors.gradeLevel} optional hint={derived ? `Leave blank to use ${GRADE_LABELS[derived].toLowerCase()} (from your graduation year).` : "Leave blank to calculate from your graduation year."}>
        <Select id={id("gradeLevel")} value={form.gradeLevel} onChange={(e) => set("gradeLevel", e.target.value)} invalid={!!errors.gradeLevel}>
          <option value="">Automatic</option>
          <option value="9">9th — Freshman</option>
          <option value="10">10th — Sophomore</option>
          <option value="11">11th — Junior</option>
          <option value="12">12th — Senior</option>
        </Select>
      </Field>
      <Field label="Primary position" htmlFor={id("primaryPosition")} error={errors.primaryPosition}>
        <Select id={id("primaryPosition")} value={form.primaryPosition} onChange={(e) => set("primaryPosition", e.target.value)} invalid={!!errors.primaryPosition}>
          <PositionOptions />
        </Select>
      </Field>
      <Field label="Secondary position" htmlFor={id("secondaryPosition")} error={errors.secondaryPosition} optional>
        <Select id={id("secondaryPosition")} value={form.secondaryPosition} onChange={(e) => set("secondaryPosition", e.target.value)} invalid={!!errors.secondaryPosition}>
          <PositionOptions />
        </Select>
      </Field>
      <Field label="Jersey number" htmlFor={id("jerseyNumber")} error={errors.jerseyNumber} optional>
        <Input id={id("jerseyNumber")} value={form.jerseyNumber} onChange={(e) => set("jerseyNumber", e.target.value.replace(/[^\d]/g, "").slice(0, 2))} inputMode="numeric" className="max-w-[120px]" invalid={!!errors.jerseyNumber} />
      </Field>
    </div>
  );
}

export function AthleticFields({ form, set, errors, idPrefix = "a", athlete }: Props<AthleticForm> & { athlete: Athlete }) {
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Height" htmlFor={id("heightFt")} error={errors.heightFt || errors.heightIn} optional>
          <div className="flex gap-2">
            <Input id={id("heightFt")} aria-label="Height, feet" value={form.heightFt} onChange={(e) => set("heightFt", e.target.value)} inputMode="numeric" suffix="ft" invalid={!!errors.heightFt} />
            <Input id={id("heightIn")} aria-label="Height, inches" value={form.heightIn} onChange={(e) => set("heightIn", e.target.value)} inputMode="numeric" suffix="in" invalid={!!errors.heightIn} />
          </div>
        </Field>
        <Field label="Weight" htmlFor={id("weightLb")} error={errors.weightLb} optional>
          <Input id={id("weightLb")} value={form.weightLb} onChange={(e) => set("weightLb", e.target.value)} inputMode="numeric" suffix="lb" invalid={!!errors.weightLb} />
        </Field>
        <Field label="Varsity seasons" htmlFor={id("varsityYears")} error={errors.varsityYears} optional>
          <Input id={id("varsityYears")} value={form.varsityYears} onChange={(e) => set("varsityYears", e.target.value)} inputMode="numeric" invalid={!!errors.varsityYears} />
        </Field>
      </div>

      <div>
        <p className="text-sm font-semibold text-ink">Measurements</p>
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

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Athletic statistics" htmlFor={id("stats")} error={errors.stats} optional hint="Your most recent season. Example: 41 receptions, 688 yards, 7 TD.">
          <Textarea id={id("stats")} value={form.stats} onChange={(e) => set("stats", e.target.value)} invalid={!!errors.stats} />
        </Field>
        <Field label="Awards and accomplishments" htmlFor={id("awards")} error={errors.awards} optional hint="All-district, team captain, academic all-state…">
          <Textarea id={id("awards")} value={form.awards} onChange={(e) => set("awards", e.target.value)} invalid={!!errors.awards} />
        </Field>
      </div>
      <Field label="Other sports" htmlFor={id("otherSports")} error={errors.otherSports} optional hint="Multi-sport athletes stand out. Example: Track (100m, 4x100), basketball.">
        <Input id={id("otherSports")} value={form.otherSports} onChange={(e) => set("otherSports", e.target.value)} invalid={!!errors.otherSports} />
      </Field>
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
        <Field label="GPA" htmlFor={id("gpa")} error={errors.gpa} optional>
          <div className="flex gap-2">
            <Input id={id("gpa")} value={form.gpa} onChange={(e) => set("gpa", e.target.value)} inputMode="decimal" className="max-w-[130px]" invalid={!!errors.gpa} />
            <Select aria-label="GPA scale" value={form.gpaScale} onChange={(e) => set("gpaScale", e.target.value)}>
              {GPA_SCALES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
          </div>
        </Field>
        <Field label="Intended college major" htmlFor={id("intendedMajor")} error={errors.intendedMajor} optional hint={'"Undecided" is a perfectly good answer.'}>
          <Input id={id("intendedMajor")} value={form.intendedMajor} onChange={(e) => set("intendedMajor", e.target.value)} invalid={!!errors.intendedMajor} />
        </Field>
        <Field label="SAT score" htmlFor={id("sat")} error={errors.sat} optional hint="If you've taken it.">
          <Input id={id("sat")} value={form.sat} onChange={(e) => set("sat", e.target.value)} inputMode="numeric" invalid={!!errors.sat} />
        </Field>
        <Field label="ACT score" htmlFor={id("act")} error={errors.act} optional hint="If you've taken it.">
          <Input id={id("act")} value={form.act} onChange={(e) => set("act", e.target.value)} inputMode="numeric" invalid={!!errors.act} />
        </Field>
      </div>
      <Field label="Academic interests" htmlFor={id("academicInterests")} error={errors.academicInterests} optional>
        <Textarea id={id("academicInterests")} value={form.academicInterests} onChange={(e) => set("academicInterests", e.target.value)} className="min-h-[64px]" invalid={!!errors.academicInterests} />
      </Field>
      <Field label="Eligibility progress" htmlFor={id("eligibilityStatus")} error={errors.eligibilityStatus} optional hint="Requirements are set by each governing body. Your coordinator will share the current official sources.">
        <Select id={id("eligibilityStatus")} value={form.eligibilityStatus} onChange={(e) => set("eligibilityStatus", e.target.value)}>
          <option value="">Select one</option>
          {ELIGIBILITY_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </Select>
      </Field>
    </div>
  );
}

export function RecruitingFields({ form, set, errors, idPrefix = "r", part = "all" }: Props<RecruitingForm> & { part?: "all" | "links" | "status" | "preferences" }) {
  const id = (k: string) => `${idPrefix}-${k}`;
  const show = (p: "links" | "status" | "preferences") => part === "all" || part === p;
  return (
    <div className="space-y-6">
      {show("links") ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hudl profile" htmlFor={id("hudlUrl")} error={errors.hudlUrl} optional hint="Example: https://www.hudl.com/profile/…">
            <Input id={id("hudlUrl")} value={form.hudlUrl} onChange={(e) => set("hudlUrl", e.target.value)} inputMode="url" placeholder="https://www.hudl.com/profile/" invalid={!!errors.hudlUrl} />
          </Field>
          <Field label="Highlight film link" htmlFor={id("highlightUrl")} error={errors.highlightUrl} optional hint="Hudl or YouTube link to your best highlight film.">
            <Input id={id("highlightUrl")} value={form.highlightUrl} onChange={(e) => set("highlightUrl", e.target.value)} inputMode="url" placeholder="https://" invalid={!!errors.highlightUrl} />
          </Field>
          <Field label="X (Twitter) handle" htmlFor={id("socialX")} error={errors.socialX} optional hint="Recruiting accounts only.">
            <Input id={id("socialX")} value={form.socialX} onChange={(e) => set("socialX", e.target.value)} placeholder="@yourname" invalid={!!errors.socialX} />
          </Field>
          <Field label="Instagram handle" htmlFor={id("socialInstagram")} error={errors.socialInstagram} optional>
            <Input id={id("socialInstagram")} value={form.socialInstagram} onChange={(e) => set("socialInstagram", e.target.value)} placeholder="@yourname" invalid={!!errors.socialInstagram} />
          </Field>
          <Field label="Other recruiting profile" htmlFor={id("socialOther")} error={errors.socialOther} optional className="sm:col-span-2" hint="Any other profile link you use for recruiting.">
            <Input id={id("socialOther")} value={form.socialOther} onChange={(e) => set("socialOther", e.target.value)} inputMode="url" placeholder="https://" invalid={!!errors.socialOther} />
          </Field>
        </div>
      ) : null}
      {show("status") ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Schools already contacted" htmlFor={id("schoolsContacted")} error={errors.schoolsContacted} optional hint="List any programs you've reached out to. Your tracker will organize these in Phase 3.">
            <Textarea id={id("schoolsContacted")} value={form.schoolsContacted} onChange={(e) => set("schoolsContacted", e.target.value)} invalid={!!errors.schoolsContacted} />
          </Field>
          <Field label="Existing recruiting interest" htmlFor={id("existingInterest")} error={errors.existingInterest} optional hint="Camp invites, letters, coach visits or calls.">
            <Textarea id={id("existingInterest")} value={form.existingInterest} onChange={(e) => set("existingInterest", e.target.value)} invalid={!!errors.existingInterest} />
          </Field>
          <Field label="Offers received" htmlFor={id("offers")} error={errors.offers} optional>
            <Textarea id={id("offers")} value={form.offers} onChange={(e) => set("offers", e.target.value)} className="min-h-[64px]" invalid={!!errors.offers} />
          </Field>
          <Field label="Recruiting goals" htmlFor={id("goals")} error={errors.goals} optional hint="What does a great college fit look like for you?">
            <Textarea id={id("goals")} value={form.goals} onChange={(e) => set("goals", e.target.value)} className="min-h-[64px]" invalid={!!errors.goals} />
          </Field>
        </div>
      ) : null}
      {show("preferences") ? (
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-[0.8125rem] font-semibold text-ink">Preferred college divisions <span className="font-normal text-subtle">Optional</span></p>
            <ChipGroup<Division>
              label="Preferred college divisions"
              options={DIVISIONS.map((d) => ({ id: d.id, label: d.short }))}
              value={form.preferredDivisions}
              onChange={(v) => set("preferredDivisions", v)}
            />
            <p className="mt-1.5 text-[0.8125rem] text-muted">Choose every level you&apos;d consider. A balanced list usually includes more than one.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Willingness to travel" htmlFor={id("travelPreference")} error={errors.travelPreference} optional>
              <Select id={id("travelPreference")} value={form.travelPreference} onChange={(e) => set("travelPreference", e.target.value)}>
                <option value="">Select one</option>
                {TRAVEL_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </Select>
            </Field>
            <Field label="Preferred college locations" htmlFor={id("preferredLocations")} error={errors.preferredLocations} optional hint="States or regions, e.g. Texas, Oklahoma.">
              <Input id={id("preferredLocations")} value={form.preferredLocations} onChange={(e) => set("preferredLocations", e.target.value)} invalid={!!errors.preferredLocations} />
            </Field>
            <Field label="How important is financial aid?" htmlFor={id("aidImportance")} error={errors.aidImportance} optional>
              <Select id={id("aidImportance")} value={form.aidImportance} onChange={(e) => set("aidImportance", e.target.value)}>
                <option value="">Select one</option>
                {AID_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </Select>
            </Field>
            <Field label="Other financial considerations" htmlFor={id("financialNotes")} error={errors.financialNotes} optional hint="Private. Only you and your coordinator can see this.">
              <Input id={id("financialNotes")} value={form.financialNotes} onChange={(e) => set("financialNotes", e.target.value)} invalid={!!errors.financialNotes} />
            </Field>
          </div>
        </div>
      ) : null}
    </div>
  );
}
