"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { api } from "@/lib/client";
import type { Settings } from "@/lib/settings";

const LEVEL_SAMPLES = [
  "Morning. One session at a time: let's make it 3 this week.",
  "Strength A at 3:15. Week so far: 2/5. Streak: 6.",
  "Streak 6. 2/5 this week. Somebody in your age group is training right now.",
  "You've said \"tomorrow\" 3 times this month. 285 days to race day. Go.",
  "STILL NOT LOGGED. 3 \"tomorrows\" this month. 10 MINUTES. NOW.",
];
const NAMES = ["Supportive", "Standard", "Competitive", "Tough Love", "Drill Sergeant"];

export function SettingsForm({ name: initialName, settings }: { name: string; settings: Settings }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [s, setS] = useState(settings);
  const [saved, setSaved] = useState("");
  const [err, setErr] = useState("");
  const r = s.reminders;
  const setR = (patch: Partial<Settings["reminders"]>) => setS({ ...s, reminders: { ...r, ...patch } });
  const setT = (patch: Partial<Settings["targets"]>) => setS({ ...s, targets: { ...s.targets, ...patch } });
  async function save() {
    setErr(""); setSaved("");
    try { await api("/api/settings", "PATCH", { name, settings: s }); setSaved("Saved."); router.refresh(); } catch (e) { setErr((e as Error).message); }
  }
  const num = (v: string) => Number(v.replace(/[^\d.]/g, "")) || 0;
  return (
    <div className="px-5 space-y-6">
      <section id="accountability">
        <h2 className="eyebrow mb-2">Accountability level</h2>
        <div className="space-y-2">
          {NAMES.map((n, i) => (
            <button key={n} onClick={() => setS({ ...s, level: i + 1 })} className={clsx("w-full text-left card p-4", s.level === i + 1 && "!border-volt")}>
              <div className="flex justify-between"><span className="font-bold">{i + 1}. {n}</span>{s.level === i + 1 && <span className="chip !bg-volt !text-bg">On</span>}</div>
              <div className="text-sm text-muted mt-1 italic">&ldquo;{LEVEL_SAMPLES[i]}&rdquo;</div>
            </button>
          ))}
        </div>
        <p className="text-xs text-faint mt-2">Every level respects sick days, injuries, emergencies and planned recovery: log them and the streak is safe.</p>
      </section>

      <section>
        <h2 className="eyebrow mb-2">Reminders</h2>
        <div className="card p-4 space-y-3 text-sm">
          <Toggle label="Reminders on" value={r.enabled} onChange={(v) => setR({ enabled: v })} />
          <Field label="Night-before reminder"><input type="time" className="field !py-2 !w-32" value={r.nightBefore} onChange={(e) => setR({ nightBefore: e.target.value })} /></Field>
          <Field label="Morning reminder"><input type="time" className="field !py-2 !w-32" value={r.morning} onChange={(e) => setR({ morning: e.target.value })} /></Field>
          <Field label="Usual training time"><input type="time" className="field !py-2 !w-32" value={s.trainingTime} onChange={(e) => setS({ ...s, trainingTime: e.target.value })} /></Field>
          <Toggle label="Escalate when a workout isn't logged" value={r.escalate} onChange={(v) => setR({ escalate: v })} />
          <Toggle label="Midday water check" value={r.water} onChange={(v) => setR({ water: v })} />
          <Field label="Max per day"><input className="field !py-2 !w-20 text-right" inputMode="numeric" value={r.maxPerDay} onChange={(e) => setR({ maxPerDay: Math.min(20, Math.max(1, num(e.target.value))) })} /></Field>
          <Field label="Quiet hours"><span className="flex gap-1"><input type="time" className="field !py-2 !w-28" value={r.quietStart} onChange={(e) => setR({ quietStart: e.target.value })} /><input type="time" className="field !py-2 !w-28" value={r.quietEnd} onChange={(e) => setR({ quietEnd: e.target.value })} /></span></Field>
          <Field label="Pause all until"><span className="flex gap-1 items-center"><input type="date" className="field !py-2 !w-40" value={r.pausedUntil ?? ""} onChange={(e) => setR({ pausedUntil: e.target.value || null })} />{r.pausedUntil && <button className="text-xs text-muted" onClick={() => setR({ pausedUntil: null })}>Clear</button>}</span></Field>
          <p className="text-xs text-faint">Reminders are checked once an hour, so one set for 4:00 arrives between 4:00 and 4:59. They stop for the day as soon as the workout is logged, skipped with a reason, or an Apple Watch workout of 20+ minutes is imported.</p>
        </div>
      </section>

      <section>
        <h2 className="eyebrow mb-2">Event / race</h2>
        <div className="card p-4 space-y-3 text-sm">
          <input className="field" placeholder="Event name" value={s.raceName} onChange={(e) => setS({ ...s, raceName: e.target.value })} />
          <Field label="Race date"><input type="date" className="field !py-2 !w-44" value={s.raceDate ?? ""} onChange={(e) => setS({ ...s, raceDate: e.target.value || null })} /></Field>
        </div>
      </section>

      <section>
        <h2 className="eyebrow mb-2">Targets</h2>
        <div className="card p-4 space-y-3 text-sm">
          <Field label="Goal weight (lb)"><input className="field !py-2 !w-24 text-right" inputMode="decimal" value={s.targets.weight} onChange={(e) => setT({ weight: num(e.target.value) })} /></Field>
          <Field label="Water (oz)"><input className="field !py-2 !w-24 text-right" inputMode="numeric" value={s.targets.waterOz} onChange={(e) => setT({ waterOz: num(e.target.value) })} /></Field>
          <Field label="Protein anchors / day"><input className="field !py-2 !w-24 text-right" inputMode="numeric" value={s.targets.proteinAnchors} onChange={(e) => setT({ proteinAnchors: Math.min(6, num(e.target.value)) })} /></Field>
          <Field label="Steps"><input className="field !py-2 !w-24 text-right" inputMode="numeric" value={s.targets.steps} onChange={(e) => setT({ steps: num(e.target.value) })} /></Field>
          <Field label="Sleep (h)"><input className="field !py-2 !w-24 text-right" inputMode="decimal" value={s.targets.sleepH} onChange={(e) => setT({ sleepH: num(e.target.value) })} /></Field>
        </div>
      </section>

      <section>
        <h2 className="eyebrow mb-2">You</h2>
        <div className="card p-4 space-y-3 text-sm">
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="block">Your why (shown when you want to quit)<textarea className="field mt-2 h-24" value={s.why} onChange={(e) => setS({ ...s, why: e.target.value })} /></label>
        </div>
      </section>

      {err && <p className="text-bad text-sm">{err}</p>}
      <div className="sticky bottom-24 z-10"><button onClick={save} className="btn btn-primary w-full py-4 text-lg shadow-lift">Save settings</button>{saved && <p className="text-center text-good text-sm mt-2">{saved}</p>}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3"><span className="font-medium">{label}</span>{children}</div>;
}
function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!value)} className="w-full flex items-center justify-between">
      <span className="font-medium">{label}</span>
      <span className={clsx("w-12 h-7 rounded-full p-1 transition", value ? "bg-volt" : "bg-line")}><span className={clsx("block w-5 h-5 rounded-full bg-bg transition", value && "translate-x-5")} /></span>
    </button>
  );
}
