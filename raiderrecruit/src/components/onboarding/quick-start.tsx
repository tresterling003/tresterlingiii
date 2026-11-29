"use client";

import { ArrowLeft, Check, Lock, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand/wordmark";
import { Pill } from "@/components/athlete/ui";
import { useToast } from "@/components/ui/toast";
import { useAthleteConsole } from "@/components/shell/console";
import { completeOnboarding, saveProfileSection, setOnboardingStep } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { DIVISIONS, POSITIONS } from "@/lib/domain";
import { gradeFromGradYear, gradYearOptions, GRADE_LABELS } from "@/lib/logic/stage";
import {
  academicToForm, athleticToForm, basicToForm, parseAcademic, parseAthletic, parseBasic, parseRecruiting, recruitingToForm,
  type AcademicForm, type AthleticForm, type BasicForm, type RecruitingForm,
} from "@/lib/validation";
import type { Division } from "@/lib/types";
import { cn } from "@/lib/utils";

type StepId = "name" | "year" | "position" | "size" | "film" | "gpa" | "levels" | "done";

const input = "h-14 w-full rounded-2xl bg-surface-2 px-4 text-lg text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-ring";

/**
 * Athlete setup, one question per screen. Every answer saves right away and
 * everything except name and graduation year can be skipped.
 */
export function QuickStart() {
  const { athlete, user } = useAthleteConsole();
  const today = useToday();
  const router = useRouter();
  const toast = useToast();
  // The step list is fixed so a saved step number always means the same screen.
  const steps: StepId[] = ["name", "year", "position", "size", "film", "gpa", "levels", "done"];
  const hasName = !!(athlete.basic.firstName && athlete.basic.lastName);
  const [i, setI] = useState(() => {
    const saved = athlete.onboarding.status === "complete" ? 0 : athlete.onboarding.step;
    return Math.min(Math.max(saved, hasName ? 1 : 0), steps.length - 2);
  });
  const step = steps[i]!;
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState({ first: athlete.basic.firstName, last: athlete.basic.lastName });
  const [size, setSize] = useState(() => { const f = athleticToForm(athlete.athletic); return { ft: f.heightFt, inch: f.heightIn, lb: f.weightLb }; });
  const [film, setFilm] = useState(athlete.recruiting.hudlUrl);
  const [gpa, setGpa] = useState(athlete.academic.gpa === null ? "" : String(athlete.academic.gpa));
  const [levels, setLevels] = useState<Division[]>(athlete.recruiting.preferredDivisions);

  const go = (next: number) => {
    setError(null);
    setI(next);
    setOnboardingStep(user.id, athlete.id, next);
    window.scrollTo({ top: 0 });
  };
  const advance = () => go(i + 1);

  const saveBasic = (patch: Partial<BasicForm>) => {
    const r = parseBasic({ ...basicToForm(athlete.basic), ...patch });
    if (!r.ok) return setError(Object.values(r.errors)[0] ?? "Check that answer."), false;
    saveProfileSection(user.id, athlete.id, { section: "basic", value: r.value }, { onboardingStep: i + 1 });
    return true;
  };
  const saveAthletic = (patch: Partial<AthleticForm>) => {
    const r = parseAthletic({ ...athleticToForm(athlete.athletic), ...patch });
    if (!r.ok) return setError(Object.values(r.errors)[0] ?? "Check that answer."), false;
    saveProfileSection(user.id, athlete.id, { section: "athletic", value: r.value }, { onboardingStep: i + 1 });
    return true;
  };
  const saveAcademic = (patch: Partial<AcademicForm>) => {
    const r = parseAcademic({ ...academicToForm(athlete.academic), ...patch });
    if (!r.ok) return setError(Object.values(r.errors)[0] ?? "Check that answer."), false;
    saveProfileSection(user.id, athlete.id, { section: "academic", value: r.value }, { onboardingStep: i + 1 });
    return true;
  };
  const saveRecruiting = (patch: Partial<RecruitingForm>) => {
    const r = parseRecruiting({ ...recruitingToForm(athlete.recruiting), ...patch });
    if (!r.ok) return setError(Object.values(r.errors)[0] ?? "Check that answer."), false;
    saveProfileSection(user.id, athlete.id, { section: "recruiting", value: r.value }, { onboardingStep: i + 1 });
    return true;
  };

  const finish = () => {
    const r = completeOnboarding(user.id, athlete.id, athlete.publicFields);
    if (!r.ok) return setError(r.error);
    toast("You're all set");
    router.push("/athlete");
  };

  const skippable = step === "position" || step === "size" || step === "film" || step === "gpa" || step === "levels";
  const progress = Math.round((i / (steps.length - 1)) * 100);

  return (
    <div data-console="athlete" className="min-h-dvh bg-bg">
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col px-5 pb-8 pt-4">
        <div className="flex items-center gap-3">
          {i > (hasName ? 1 : 0) && step !== "done" ? (
            <button type="button" onClick={() => go(i - 1)} aria-label="Back" className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink"><ArrowLeft className="size-5" aria-hidden /></button>
          ) : <BrandMark size={32} />}
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-label="Setup progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${progress}%` }} />
          </div>
          {skippable ? (
            <button type="button" onClick={advance} className="h-11 rounded-full px-3 text-sm font-bold text-muted hover:text-ink" data-testid="onboarding-skip">Skip</button>
          ) : null}
          {step !== "done" ? (
            <Link href="/athlete" aria-label="Finish later" title="Finish later" className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink hover:bg-surface-3"><X className="size-5" aria-hidden /></Link>
          ) : null}
        </div>

        <main id="main" key={step} className="flex flex-1 animate-fade-up flex-col pt-10">
          {step === "name" ? (
            <Question title="What's your name?">
              <div className="space-y-3">
                <input id="ob-b-firstName" aria-label="First name" placeholder="First name" autoComplete="given-name" className={input} value={name.first} onChange={(e) => setName((n) => ({ ...n, first: e.target.value }))} />
                <input id="ob-b-lastName" aria-label="Last name" placeholder="Last name" autoComplete="family-name" className={input} value={name.last} onChange={(e) => setName((n) => ({ ...n, last: e.target.value }))} />
              </div>
              <Next error={error} disabled={!name.first.trim() || !name.last.trim()} onClick={() => {
                // Name is saved with the graduation year on the next screen.
                if (!/^[\p{L}][\p{L}\p{M}' .-]*$/u.test(name.first.trim()) || !/^[\p{L}][\p{L}\p{M}' .-]*$/u.test(name.last.trim())) return setError("Use letters only.");
                advance();
              }} />
            </Question>
          ) : null}

          {step === "year" ? (
            <Question title="When do you graduate?">
              <div className="grid grid-cols-2 gap-3" data-testid="year-options">
                {gradYearOptions(today).map((y) => {
                  const g = gradeFromGradYear(y, today);
                  const on = athlete.basic.gradYear === y;
                  return (
                    <button key={y} type="button" onClick={() => { if (saveBasic({ firstName: name.first, lastName: name.last, gradYear: String(y) })) advance(); }} className={cn("rounded-2xl p-5 text-left transition-colors", on ? "bg-primary text-primary-fg" : "bg-surface-2 text-ink hover:bg-surface-3")}>
                      <span className="block font-display text-4xl font-bold leading-none">{y}</span>
                      <span className={cn("mt-1 block text-sm font-semibold", on ? "text-white/80" : "text-muted")}>{g ? GRADE_LABELS[g] : ""}</span>
                    </button>
                  );
                })}
              </div>
              {error ? <p role="alert" className="mt-4 font-semibold text-danger">{error}</p> : null}
            </Question>
          ) : null}

          {step === "position" ? (
            <Question title="What do you play?">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" data-testid="position-options">
                {POSITIONS.map((p) => {
                  const on = athlete.basic.primaryPosition === p.code;
                  return (
                    <button key={p.code} type="button" title={p.label} onClick={() => { if (saveBasic({ primaryPosition: p.code })) advance(); }} className={cn("rounded-2xl px-2 py-4 text-center transition-colors", on ? "bg-primary text-primary-fg" : "bg-surface-2 text-ink hover:bg-surface-3")}>
                      <span className="block font-display text-2xl font-bold leading-none">{p.code}</span>
                      <span className={cn("mt-1 block truncate text-[0.6875rem] font-semibold", on ? "text-white/80" : "text-muted")}>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </Question>
          ) : null}

          {step === "size" ? (
            <Question title="How big are you?">
              <div className="grid grid-cols-3 gap-3">
                <label className="block"><span className="mb-1.5 block text-sm font-semibold text-muted">Feet</span><input inputMode="numeric" className={input} value={size.ft} onChange={(e) => setSize((s) => ({ ...s, ft: e.target.value }))} placeholder="6" aria-label="Height feet" /></label>
                <label className="block"><span className="mb-1.5 block text-sm font-semibold text-muted">Inches</span><input inputMode="numeric" className={input} value={size.inch} onChange={(e) => setSize((s) => ({ ...s, inch: e.target.value }))} placeholder="1" aria-label="Height inches" /></label>
                <label className="block"><span className="mb-1.5 block text-sm font-semibold text-muted">Pounds</span><input inputMode="numeric" className={input} value={size.lb} onChange={(e) => setSize((s) => ({ ...s, lb: e.target.value }))} placeholder="180" aria-label="Weight" /></label>
              </div>
              <Next error={error} onClick={() => { if (saveAthletic({ heightFt: size.ft, heightIn: size.inch, weightLb: size.lb })) advance(); }} />
            </Question>
          ) : null}

          {step === "film" ? (
            <Question title="Got film?" sub="Paste your Hudl profile link.">
              <input inputMode="url" className={input} value={film} onChange={(e) => setFilm(e.target.value)} placeholder="hudl.com/profile/…" aria-label="Hudl profile link" />
              <Next error={error} disabled={!film.trim()} onClick={() => { if (saveRecruiting({ hudlUrl: film })) advance(); }} />
            </Question>
          ) : null}

          {step === "gpa" ? (
            <Question title="What's your GPA?" sub={<span className="inline-flex items-center gap-1.5"><Lock className="size-4" aria-hidden />Private. Only you and your coach see it.</span>}>
              <input inputMode="decimal" className={input} value={gpa} onChange={(e) => setGpa(e.target.value)} placeholder="3.5" aria-label="GPA" />
              <Next error={error} disabled={!gpa.trim()} onClick={() => { if (saveAcademic({ gpa })) advance(); }} />
            </Question>
          ) : null}

          {step === "levels" ? (
            <Question title="Where do you want to play?" sub="Pick all that fit.">
              <div className="grid grid-cols-2 gap-2">
                {DIVISIONS.map((d) => {
                  const on = levels.includes(d.id);
                  return (
                    <button key={d.id} type="button" aria-pressed={on} onClick={() => setLevels((l) => (on ? l.filter((x) => x !== d.id) : [...l, d.id]))} className={cn("flex items-center gap-3 rounded-2xl px-4 py-4 text-left font-bold transition-colors", on ? "bg-primary text-primary-fg" : "bg-surface-2 text-ink hover:bg-surface-3")}>
                      <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2", on ? "border-white bg-white text-primary" : "border-line-strong")}>{on ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : null}</span>
                      {d.short}
                    </button>
                  );
                })}
              </div>
              <Next error={error} disabled={!levels.length} onClick={() => { if (saveRecruiting({ preferredDivisions: levels })) advance(); }} />
            </Question>
          ) : null}

          {step === "done" ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <span className="grid size-24 place-items-center rounded-full bg-primary text-white"><Check className="size-12" strokeWidth={3} aria-hidden /></span>
              <h1 className="display-xl mt-8 text-ink">You&apos;re set</h1>
              <p className="mt-3 text-lg text-muted">Your plan is ready. Add more anytime in Me.</p>
              <Pill className="mt-10 w-full" onClick={finish} data-testid="onboarding-finish">Let&apos;s go</Pill>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}

function Question({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <h1 className="display-xl text-ink">{title}</h1>
      {sub ? <p className="mt-2 text-lg text-muted">{sub}</p> : null}
      <div className="mt-8 flex flex-1 flex-col">{children}</div>
    </div>
  );
}

function Next({ onClick, disabled, error }: { onClick: () => void; disabled?: boolean; error: string | null }) {
  return (
    <div className="mt-auto pt-8">
      {error ? <p role="alert" className="mb-3 font-semibold text-danger">{error}</p> : null}
      <Pill className="w-full" onClick={onClick} disabled={disabled} data-testid="onboarding-continue">Next</Pill>
    </div>
  );
}
