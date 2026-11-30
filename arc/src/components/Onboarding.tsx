"use client";
import { useState } from "react";
import clsx from "clsx";
import { api } from "@/lib/client";

type Opt = { id: string; label: string };
type P = Record<string, any>;

const EXP: Opt[] = [
  { id: "new", label: "New to training" },
  { id: "returning", label: "Coming back after time off" },
  { id: "experienced", label: "Training consistently for a year+" },
  { id: "athlete", label: "Former or current competitive athlete" },
];
const LEVELS = ["Supportive", "Standard", "Competitive", "Tough Love", "Drill Sergeant"];
const LEVEL_SAMPLES = [
  "One session at a time. Let's make it 3 this week.",
  "Workout at 5:30. Week so far: 2/4.",
  "Streak 6. Somebody in your age group is training right now.",
  "You've said \"tomorrow\" 3 times this month. Go.",
  "STILL NOT LOGGED. 10 MINUTES. NOW.",
];

function Chips({ options, value, onChange, multi }: { options: Opt[]; value: string | string[]; onChange: (v: any) => void; multi?: boolean }) {
  const sel = (id: string) => (multi ? (value as string[]).includes(id) : value === id);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button type="button" key={o.id} onClick={() => onChange(multi ? (sel(o.id) ? (value as string[]).filter((x) => x !== o.id) : [...(value as string[]), o.id]) : o.id)}
          className={clsx("rounded-2xl px-3.5 py-2.5 text-sm font-semibold border text-left", sel(o.id) ? "bg-volt text-bg border-volt" : "bg-raised border-line")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
function Q({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="font-semibold">{label}</div>
      {hint && <div className="text-xs text-muted -mt-1">{hint}</div>}
      {children}
    </div>
  );
}
const num = (v: string) => (v === "" ? null : Number(v.replace(/[^\d.]/g, "")));

export function Onboarding({ name, goals, limits, equipment, initial }: { name: string; goals: Opt[]; limits: Opt[]; equipment: Opt[]; initial: P }) {
  const [p, setP] = useState<P>(initial);
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setP((x) => ({ ...x, [k]: v }));
  const bm = (k: string, v: any) => setP((x) => ({ ...x, benchmarks: { ...x.benchmarks, [k]: v } }));
  const [ft, setFt] = useState(initial.heightIn ? String(Math.floor(initial.heightIn / 12)) : "");
  const [inch, setInch] = useState(initial.heightIn ? String(initial.heightIn % 12) : "");
  const [mile, setMile] = useState(initial.benchmarks?.mileS ? `${Math.floor(initial.benchmarks.mileS / 60)}:${String(initial.benchmarks.mileS % 60).padStart(2, "0")}` : "");

  const steps: { title: string; sub: string; body: React.ReactNode }[] = [
    {
      title: `Hey ${name}.`, sub: "A few questions, like a coach would ask on day one. About 3 minutes.",
      body: (
        <>
          <Q label="Sex" hint="Used for calorie targets and race divisions.">
            <Chips options={[{ id: "male", label: "Male" }, { id: "female", label: "Female" }, { id: "na", label: "Prefer not to say" }]} value={p.sex} onChange={(v) => set("sex", v)} />
          </Q>
          <div className="grid grid-cols-3 gap-2">
            <Q label="Age"><input className="field" inputMode="numeric" value={p.age ?? ""} onChange={(e) => set("age", num(e.target.value))} /></Q>
            <Q label="Height"><div className="flex gap-1"><input className="field !px-2" inputMode="numeric" placeholder="ft" value={ft} onChange={(e) => setFt(e.target.value)} /><input className="field !px-2" inputMode="numeric" placeholder="in" value={inch} onChange={(e) => setInch(e.target.value)} /></div></Q>
            <Q label="Weight (lb)"><input className="field" inputMode="decimal" value={p.weightLb ?? ""} onChange={(e) => set("weightLb", num(e.target.value))} /></Q>
          </div>
          <Q label="Goal weight (lb)" hint="Optional."><input className="field" inputMode="decimal" value={p.goalWeightLb ?? ""} onChange={(e) => set("goalWeightLb", num(e.target.value))} /></Q>
        </>
      ),
    },
    {
      title: "What are you training for?", sub: "Pick the one that matters most right now. You can add other programs later.",
      body: (
        <>
          <Chips options={goals} value={p.goal} onChange={(v) => set("goal", v)} />
          <Q label="Is there an event you're training for?" hint="Optional: a race, competition, wedding, beach trip. Programs fit themselves to the date.">
            <input className="field" placeholder="Event name (optional)" value={p.eventName} onChange={(e) => set("eventName", e.target.value)} />
            <input className="field" type="date" value={p.eventDate ?? ""} onChange={(e) => set("eventDate", e.target.value || null)} />
          </Q>
        </>
      ),
    },
    {
      title: "Your training history", sub: "Honest beats impressive.",
      body: (
        <>
          <Chips options={EXP} value={p.experience} onChange={(v) => set("experience", v)} />
          <Q label="Sports or training background" hint="Optional. For example: played soccer in college, did CrossFit for a year."><textarea className="field h-20" value={p.background} onChange={(e) => set("background", e.target.value)} /></Q>
        </>
      ),
    },
    {
      title: "Anything to work around?", sub: "Injuries, surgeries, pain. ARC swaps exercises so you never train through it.",
      body: (
        <>
          <Chips multi options={limits} value={p.limits} onChange={(v) => set("limits", v)} />
          <Q label="Details" hint="Optional. For example: knee surgery in 2022, fine now except jumping."><textarea className="field h-20" value={p.limitsNote} onChange={(e) => set("limitsNote", e.target.value)} /></Q>
          {p.limits.includes("pregnancy") && <p className="text-xs rounded-xl bg-raised p-3 text-warn">Pregnant or postpartum: check with your doctor or midwife before starting, and stop anything that doesn&apos;t feel right. ARC keeps calories at maintenance and avoids lying-on-the-back and high-impact work.</p>}
        </>
      ),
    },
    {
      title: "Your week", sub: "Plan for a busy week, not your best week.",
      body: (
        <>
          <Q label="Days a week you can realistically train"><Chips options={[2, 3, 4, 5, 6].map((d) => ({ id: String(d), label: String(d) }))} value={String(p.daysPerWeek)} onChange={(v) => set("daysPerWeek", Number(v))} /></Q>
          <Q label="Minutes per session"><Chips options={[20, 30, 45, 60, 75].map((d) => ({ id: String(d), label: `${d}` }))} value={String(p.sessionMin)} onChange={(v) => set("sessionMin", Number(v))} /></Q>
          <Q label="Usual training time"><input className="field" type="time" value={p.trainingTime} onChange={(e) => set("trainingTime", e.target.value)} /></Q>
          <Q label="What you have access to"><Chips multi options={equipment} value={p.equipment} onChange={(v) => set("equipment", v)} /></Q>
        </>
      ),
    },
    {
      title: "Where you're starting", sub: "Rough guesses are fine. Leave blank anything you don't know: week 1 includes tests.",
      body: (
        <div className="grid grid-cols-2 gap-3">
          <Q label="Mile time (m:ss)"><input className="field" inputMode="numeric" placeholder="9:30" value={mile} onChange={(e) => setMile(e.target.value)} /></Q>
          <Q label="Max push-ups"><input className="field" inputMode="numeric" value={p.benchmarks.pushups ?? ""} onChange={(e) => bm("pushups", num(e.target.value))} /></Q>
          <Q label="Max pull-ups"><input className="field" inputMode="numeric" value={p.benchmarks.pullups ?? ""} onChange={(e) => bm("pullups", num(e.target.value))} /></Q>
          <Q label="Bench max (lb)"><input className="field" inputMode="numeric" value={p.benchmarks.bench ?? ""} onChange={(e) => bm("bench", num(e.target.value))} /></Q>
          <Q label="Squat max (lb)"><input className="field" inputMode="numeric" value={p.benchmarks.squat ?? ""} onChange={(e) => bm("squat", num(e.target.value))} /></Q>
          <Q label="Deadlift max (lb)"><input className="field" inputMode="numeric" value={p.benchmarks.deadlift ?? ""} onChange={(e) => bm("deadlift", num(e.target.value))} /></Q>
        </div>
      ),
    },
    {
      title: "Food", sub: "No crash diets. ARC sets targets you can actually live with.",
      body: (
        <>
          <Q label="How much tracking will you actually do?">
            <Chips options={[{ id: "none", label: "None: just tell me what to eat" }, { id: "protein", label: "Protein only" }, { id: "full", label: "Calories and macros" }]} value={p.tracking} onChange={(v) => set("tracking", v)} />
          </Q>
          <Q label="Water a day right now (oz)" hint="A normal water bottle is about 16–24 oz."><input className="field" inputMode="numeric" value={p.waterNowOz ?? ""} onChange={(e) => set("waterNowOz", num(e.target.value))} /></Q>
          <Q label="Allergies or foods you don't eat" hint="Optional."><input className="field" value={p.diet} onChange={(e) => set("diet", e.target.value)} /></Q>
        </>
      ),
    },
    {
      title: "How should your coach talk to you?", sub: "You can change this any time in Settings.",
      body: (
        <>
          <div className="space-y-2">
            {LEVELS.map((l, i) => (
              <button type="button" key={l} onClick={() => set("level", i + 1)} className={clsx("w-full text-left card p-3", p.level === i + 1 && "!border-volt")}>
                <div className="font-bold">{i + 1}. {l}</div>
                <div className="text-xs text-muted italic">&ldquo;{LEVEL_SAMPLES[i]}&rdquo;</div>
              </button>
            ))}
          </div>
          <Q label="Why are you doing this?" hint="One or two sentences. ARC shows it back to you on the days you want to quit."><textarea className="field h-24" value={p.why} onChange={(e) => set("why", e.target.value)} /></Q>
        </>
      ),
    },
  ];
  const last = step === steps.length - 1;

  async function finish() {
    setBusy(true); setErr("");
    const heightIn = ft ? Number(ft) * 12 + (Number(inch) || 0) : null;
    const m = /^(\d{1,2}):(\d{2})$/.exec(mile.trim());
    try {
      await api("/api/onboarding", "POST", { ...p, heightIn, benchmarks: { ...p.benchmarks, mileS: m ? Number(m[1]) * 60 + Number(m[2]) : null } });
      window.location.href = "/onboarding/program";
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  const s = steps[step];
  return (
    <div className="px-5 pb-10">
      <div className="flex gap-1 mt-2">{steps.map((_, i) => <div key={i} className={clsx("h-1 flex-1 rounded-full", i <= step ? "bg-volt" : "bg-raised")} />)}</div>
      <div className="eyebrow mt-5">Step {step + 1} of {steps.length}</div>
      <h1 className="display text-[44px] mt-1">{s.title}</h1>
      <p className="text-muted mt-2">{s.sub}</p>
      <div className="mt-6 space-y-5 rise" key={step}>{s.body}</div>
      {err && <p className="text-bad text-sm mt-4">{err}</p>}
      <div className="flex gap-2 mt-8">
        {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="btn btn-ghost px-6 py-4">Back</button>}
        <button type="button" disabled={busy} onClick={() => (last ? finish() : setStep(step + 1))} className="btn btn-primary flex-1 py-4 text-lg">{last ? (busy ? "Saving…" : "See my programs") : "Next"}</button>
      </div>
    </div>
  );
}
