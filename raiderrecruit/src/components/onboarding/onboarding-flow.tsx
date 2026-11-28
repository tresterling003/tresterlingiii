"use client";

import { ArrowLeft, ArrowRight, Check, CircleAlert, Lock, LogOut, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { Badge, DemoTag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/form";
import { Meter } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { useAthleteConsole } from "@/components/shell/console";
import { AcademicFields, AthleticFields, BasicFields, RecruitingFields } from "@/components/profile/fields";
import { completeOnboarding, saveProfileSection, setOnboardingStep } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { PUBLIC_FIELDS } from "@/lib/domain";
import { profileCompletion } from "@/lib/logic/completion";
import { athleteStage } from "@/lib/logic/stage";
import {
  academicToForm, athleticToForm, basicToForm, parseAcademic, parseAthletic, parseBasic, parseRecruiting, recruitingToForm,
  type AcademicForm, type AthleticForm, type BasicForm, type RecruitingForm,
} from "@/lib/validation";
import type { Athlete, ProfileSection, PublicFieldKey } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEPS: { key: ProfileSection | "review"; title: string; short: string; description: string }[] = [
  { key: "basic", title: "Basic information", short: "Basics", description: "Your name, class and position. Your graduation year builds your personal roadmap." },
  { key: "athletic", title: "Athletic information", short: "Athletic", description: "Size, measurements and production. Enter what you know — coaches will verify measurements later." },
  { key: "academic", title: "Academic information", short: "Academic", description: "Grades matter in recruiting. This section is private to you and your coordinator." },
  { key: "recruiting", title: "Recruiting information", short: "Recruiting", description: "Film, social accounts, where you stand today, and what you're looking for in a college." },
  { key: "review", title: "Review and finish", short: "Review", description: "Check your answers and choose what could appear on a future public profile." },
];

type Forms = { basic: BasicForm; athletic: AthleticForm; academic: AcademicForm; recruiting: RecruitingForm };

const draftKey = (athleteId: string) => `raiderrecruit.onboarding.draft.${athleteId}`;

function initialForms(a: Athlete): Forms {
  const base: Forms = {
    basic: basicToForm(a.basic),
    athletic: athleticToForm(a.athletic),
    academic: academicToForm(a.academic),
    recruiting: recruitingToForm(a.recruiting),
  };
  try {
    const raw = localStorage.getItem(draftKey(a.id));
    if (raw) return { ...base, ...(JSON.parse(raw) as Partial<Forms>) };
  } catch {
    // ignore corrupt drafts
  }
  return base;
}

export function OnboardingFlow() {
  const { athlete, user } = useAthleteConsole();
  const today = useToday();
  const router = useRouter();
  const toast = useToast();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const [step, setStep] = useState(() => Math.min(athlete.onboarding.status === "complete" ? 0 : athlete.onboarding.step, STEPS.length - 1));
  const [forms, setForms] = useState<Forms>(() => initialForms(athlete));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [publicFields, setPublic] = useState<PublicFieldKey[]>(athlete.publicFields);
  const [finishing, setFinishing] = useState(false);

  // Persist the in-progress draft so leaving the page never loses typing.
  useEffect(() => {
    try {
      localStorage.setItem(draftKey(athlete.id), JSON.stringify(forms));
    } catch {
      // ignore
    }
  }, [forms, athlete.id]);

  useEffect(() => {
    headingRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  const current = STEPS[step]!;
  const setField = <S extends keyof Forms>(section: S) => <K extends keyof Forms[S]>(k: K, v: Forms[S][K]) => {
    setForms((f) => ({ ...f, [section]: { ...f[section], [k]: v } }));
    setErrors((e) => {
      if (!e[k as string]) return e;
      const next = { ...e };
      delete next[k as string];
      return next;
    });
  };

  const saveStep = (): boolean => {
    const key = current.key;
    if (key === "review") return true;
    const opts = { onboardingStep: step + 1 };
    let res: ReturnType<typeof saveProfileSection>;
    if (key === "basic") {
      const r = parseBasic(forms.basic);
      if (!r.ok) return setErrors(r.errors), false;
      res = saveProfileSection(user.id, athlete.id, { section: "basic", value: r.value }, opts);
    } else if (key === "athletic") {
      const r = parseAthletic(forms.athletic);
      if (!r.ok) return setErrors(r.errors), false;
      res = saveProfileSection(user.id, athlete.id, { section: "athletic", value: r.value }, opts);
    } else if (key === "academic") {
      const r = parseAcademic(forms.academic);
      if (!r.ok) return setErrors(r.errors), false;
      res = saveProfileSection(user.id, athlete.id, { section: "academic", value: r.value }, opts);
    } else {
      const r = parseRecruiting(forms.recruiting);
      if (!r.ok) return setErrors(r.errors), false;
      res = saveProfileSection(user.id, athlete.id, { section: "recruiting", value: r.value }, opts);
    }
    if (!res.ok) {
      setErrors({ _form: res.error });
      return false;
    }
    setErrors({});
    return true;
  };

  const next = () => {
    if (!saveStep()) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const skip = () => {
    // Discard this step's unsaved edits and move on; it can be completed later.
    const key = current.key as ProfileSection;
    setForms((f) => ({
      ...f,
      [key]: key === "athletic" ? athleticToForm(athlete.athletic) : key === "academic" ? academicToForm(athlete.academic) : recruitingToForm(athlete.recruiting),
    }));
    setErrors({});
    setOnboardingStep(user.id, athlete.id, step + 1);
    setStep((s) => s + 1);
  };

  const finish = () => {
    setFinishing(true);
    const res = completeOnboarding(user.id, athlete.id, publicFields);
    if (!res.ok) {
      setFinishing(false);
      return toast(res.error, "error");
    }
    try {
      localStorage.removeItem(draftKey(athlete.id));
    } catch {
      // ignore
    }
    toast("Profile setup complete");
    router.push("/athlete");
  };

  const errorCount = Object.keys(errors).length;
  const completion = profileCompletion(athlete);
  const stage = athleteStage(athlete, today);

  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line bg-surface">
        <div className="console-stripe h-[3px]" aria-hidden />
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
          <Wordmark size="sm" />
          <span className="hidden text-subtle sm:inline" aria-hidden>/</span>
          <span className="eyebrow hidden text-primary-text sm:inline">Athlete setup</span>
          <DemoTag className="ml-1" />
          <Link href="/athlete" className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold text-muted hover:bg-surface-3 hover:text-ink">
            <LogOut className="size-4" aria-hidden />
            <span>Finish later</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:py-10">
        {/* Step rail */}
        <nav aria-label="Setup steps" className="lg:pt-1">
          <div className="lg:hidden">
            <div className="mb-2 flex items-baseline justify-between text-sm">
              <span className="font-semibold text-ink">Step {step + 1} of {STEPS.length}</span>
              <span className="text-muted">{current.short}</span>
            </div>
            <Meter value={((step + 1) / STEPS.length) * 100} label="Setup progress" size="sm" />
          </div>
          <ol className="hidden space-y-1 lg:block">
            {STEPS.map((s, i) => {
              const state = i < step ? "done" : i === step ? "current" : "todo";
              return (
                <li key={s.key}>
                  <button
                    type="button"
                    disabled={i > Math.max(step, athlete.onboarding.step)}
                    onClick={() => setStep(i)}
                    aria-current={state === "current" ? "step" : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm transition-colors disabled:cursor-default",
                      state === "current" ? "bg-surface font-semibold text-ink shadow-1 ring-1 ring-line" : "text-muted enabled:hover:bg-surface-3 enabled:hover:text-ink",
                    )}
                  >
                    <span className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full text-[0.75rem] font-bold",
                      state === "done" ? "bg-success text-white dark:text-navy-950" : state === "current" ? "bg-primary text-primary-fg" : "bg-surface-3 text-muted",
                    )}>
                      {state === "done" ? <Check className="size-3.5" aria-hidden /> : i + 1}
                    </span>
                    {s.short}
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-6 hidden text-[0.8125rem] text-muted lg:block">Your progress saves each time you continue. Skip anything you don&apos;t have yet.</p>
        </nav>

        {/* Step content */}
        <main id="main" className="min-w-0">
          <div key={step} className="animate-fade-up rounded-lg border border-line bg-surface shadow-1">
            <div className="border-b border-line px-5 py-5 sm:px-7">
              <p className="eyebrow text-primary-text">Step {step + 1} of {STEPS.length}</p>
              <h1 ref={headingRef} tabIndex={-1} className="mt-1 font-display text-[1.75rem] uppercase text-ink outline-none">{current.title}</h1>
              <p className="mt-1 text-[0.9375rem] text-muted">{current.description}</p>
            </div>

            <form
              className="px-5 py-6 sm:px-7"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (current.key === "review") finish();
                else next();
              }}
            >
              {errorCount ? (
                <div role="alert" className="mb-5 flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{errors._form ?? `Please fix ${errorCount === 1 ? "the highlighted field" : `the ${errorCount} highlighted fields`} to continue.`}</span>
                </div>
              ) : null}

              {current.key === "basic" ? <BasicFields form={forms.basic} set={setField("basic")} errors={errors} today={today} idPrefix="ob-b" /> : null}
              {current.key === "athletic" ? <AthleticFields form={forms.athletic} set={setField("athletic")} errors={errors} athlete={athlete} idPrefix="ob-a" /> : null}
              {current.key === "academic" ? <AcademicFields form={forms.academic} set={setField("academic")} errors={errors} idPrefix="ob-ac" /> : null}
              {current.key === "recruiting" ? (
                <div className="space-y-8">
                  <SubSection title="Film and social media"><RecruitingFields part="links" form={forms.recruiting} set={setField("recruiting")} errors={errors} idPrefix="ob-r" /></SubSection>
                  <SubSection title="Where you stand today"><RecruitingFields part="status" form={forms.recruiting} set={setField("recruiting")} errors={errors} idPrefix="ob-r" /></SubSection>
                  <SubSection title="What you're looking for"><RecruitingFields part="preferences" form={forms.recruiting} set={setField("recruiting")} errors={errors} idPrefix="ob-r" /></SubSection>
                </div>
              ) : null}
              {current.key === "review" ? (
                <Review athlete={athlete} completion={completion.percent} stageName={stage?.name ?? null} onEdit={setStep} publicFields={publicFields} setPublic={setPublic} />
              ) : null}

              <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center">
                {step > 0 ? (
                  <Button variant="ghost" onClick={() => { setErrors({}); setStep(step - 1); }}>
                    <ArrowLeft aria-hidden />Back
                  </Button>
                ) : null}
                <div className="flex flex-col-reverse gap-2 sm:ml-auto sm:flex-row sm:items-center">
                  {current.key !== "basic" && current.key !== "review" ? (
                    <Button variant="secondary" onClick={skip} data-testid="onboarding-skip">Skip for now</Button>
                  ) : null}
                  {current.key === "review" ? (
                    <Button type="submit" size="lg" disabled={finishing} data-testid="onboarding-finish"><Check aria-hidden />Finish setup</Button>
                  ) : (
                    <Button type="submit" size="lg" data-testid="onboarding-continue">Save and continue<ArrowRight aria-hidden /></Button>
                  )}
                </div>
              </div>
              {current.key === "basic" ? <p className="mt-3 text-right text-[0.8125rem] text-muted">Name and graduation year are required to build your roadmap.</p> : null}
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}

function SubSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 font-display text-[1.0625rem] uppercase tracking-[0.03em] text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Review({
  athlete, completion, stageName, onEdit, publicFields, setPublic,
}: { athlete: Athlete; completion: number; stageName: string | null; onEdit: (step: number) => void; publicFields: PublicFieldKey[]; setPublic: (f: PublicFieldKey[]) => void }) {
  const c = useMemo(() => profileCompletion(athlete), [athlete]);
  const sections: { step: number; key: ProfileSection; label: string; private?: boolean }[] = [
    { step: 0, key: "basic", label: "Basic information" },
    { step: 1, key: "athletic", label: "Athletic information" },
    { step: 2, key: "academic", label: "Academic information", private: true },
    { step: 3, key: "recruiting", label: "Recruiting information" },
  ];
  return (
    <div className="space-y-7">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border border-line bg-surface-2 p-4">
          <p className="text-[0.8125rem] font-medium text-muted">Profile completion</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{completion}%</p>
          <Meter value={completion} label="Profile completion" size="sm" className="mt-2" />
        </div>
        <div className="rounded-md border border-line bg-surface-2 p-4">
          <p className="text-[0.8125rem] font-medium text-muted">Your recruiting stage</p>
          <p className="mt-1 font-display text-2xl uppercase text-ink">{stageName ?? "—"}</p>
          <p className="text-[0.8125rem] text-muted">Your dashboard will show what to do next.</p>
        </div>
      </div>

      <ul className="divide-y divide-line rounded-md border border-line">
        {sections.map((s) => {
          const sec = c.bySection[s.key];
          return (
            <li key={s.key} className="flex items-center gap-3 px-4 py-3">
              <span className={cn("grid size-6 place-items-center rounded-full", sec.filled === sec.total ? "bg-success text-white dark:text-navy-950" : "bg-surface-3 text-muted")}>
                {sec.filled === sec.total ? <Check className="size-3.5" aria-hidden /> : <span className="text-[0.6875rem] font-bold">{sec.filled}</span>}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-semibold text-ink">{s.label}{s.private ? <Badge tone="primary" icon={<Lock aria-hidden />}>Private</Badge> : null}</p>
                <p className="text-[0.8125rem] text-muted">{sec.filled} of {sec.total} key fields</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => onEdit(s.step)}><Pencil aria-hidden />Edit</Button>
            </li>
          );
        })}
      </ul>

      <section>
        <h2 className="font-display text-[1.0625rem] uppercase tracking-[0.03em] text-ink">Future public profile (optional)</h2>
        <p className="mt-1 text-sm text-muted">
          Public recruiting pages aren&apos;t available yet and will launch only after district approval. Choose what you&apos;d be comfortable sharing later — everything stays off unless you turn it on, and you can change this any time.
        </p>
        <div className="mt-4 grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
          {PUBLIC_FIELDS.map((f) => (
            <Switch
              key={f.key}
              label={f.label}
              description={f.sensitive ? "Sensitive — private by default" : undefined}
              checked={publicFields.includes(f.key)}
              onChange={(on) => setPublic(on ? [...publicFields, f.key] : publicFields.filter((x) => x !== f.key))}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
