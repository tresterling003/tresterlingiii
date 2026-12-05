"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { X, Info, Repeat, Minus, Plus, Play, Pause, RotateCcw, Check, ChevronRight, SkipForward } from "lucide-react";
import { api, beep, unlockAudio, vibrate } from "@/lib/client";
import type { Block, Exercise, Workout } from "@/program/types";
import { demoFrames } from "@/program/demos";
import { DemoPhotos } from "@/components/DemoPhotos";

export type Rx = { weightLb: number | null; reps: number | null; repsLabel: string; target: string; detail: string | null; last: string | null; timeTargetS: number | null };
export type LoggedSet = { blockId: string; setIndex: number; exerciseId: string; weight: number | null; reps: number | null; timeS: number | null; distanceM: number | null; rpe: number | null; isPr?: boolean };

type Step = { kind: "warmup" } | { kind: "set"; b: number; s: number } | { kind: "cooldown" } | { kind: "finish" };

function buildSteps(blocks: Block[]): Step[] {
  const steps: Step[] = [{ kind: "warmup" }];
  const done = new Set<number>();
  blocks.forEach((blk, i) => {
    if (done.has(i)) return;
    if (blk.group) {
      const members = blocks.map((x, j) => ({ x, j })).filter(({ x }) => x.group === blk.group);
      members.forEach(({ j }) => done.add(j));
      const maxSets = Math.max(...members.map(({ x }) => x.sets));
      for (let s = 0; s < maxSets; s++) for (const { x, j } of members) if (s < x.sets) steps.push({ kind: "set", b: j, s });
    } else {
      done.add(i);
      for (let s = 0; s < blk.sets; s++) steps.push({ kind: "set", b: i, s });
    }
  });
  steps.push({ kind: "cooldown" }, { kind: "finish" });
  return steps;
}

const fmt = (s: number) => {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
};
const parseClock = (v: string): number | null => {
  const p = v.trim().split(":").map(Number);
  if (p.some((n) => !isFinite(n))) return null;
  if (p.length === 1) return p[0];
  if (p.length === 2) return p[0] * 60 + p[1];
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  return null;
};

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function Stepper({ value, onChange, step, label, unit, big }: { value: number; onChange: (v: number) => void; step: number; label: string; unit?: string; big?: boolean }) {
  const [edit, setEdit] = useState(false);
  return (
    <div className="flex-1">
      <div className="text-black/60 text-xs font-bold uppercase tracking-widest text-center">{label}</div>
      <div className="flex items-center justify-between mt-1">
        <button aria-label={`Less ${label}`} onClick={() => onChange(Math.max(0, +(value - step).toFixed(1)))} className="w-12 h-12 rounded-full bg-black/15 grid place-items-center active:scale-95"><Minus size={22} className="text-black" /></button>
        {edit ? (
          <input autoFocus inputMode="decimal" className="w-24 bg-transparent text-center num text-black text-6xl outline-none" defaultValue={value} onBlur={(e) => { const n = Number(e.target.value); if (isFinite(n)) onChange(Math.max(0, n)); setEdit(false); }} />
        ) : (
          <button onClick={() => setEdit(true)} className={clsx("num text-black", big ? "text-[84px]" : "text-[64px]")}>{value}<span className="text-2xl ml-1">{unit}</span></button>
        )}
        <button aria-label={`More ${label}`} onClick={() => onChange(+(value + step).toFixed(1))} className="w-12 h-12 rounded-full bg-black/15 grid place-items-center active:scale-95"><Plus size={22} className="text-black" /></button>
      </div>
    </div>
  );
}

export function Player(props: {
  wkey: string;
  workout: Workout;
  blocks: Block[];
  rx: Record<string, Rx>;
  exercises: Record<string, Exercise>;
  existing: LoggedSet[];
  accent: string;
  minimum: boolean;
  again: boolean;
  lastWeights: Record<string, number | null>;
  swapOptions?: Record<string, string[]>;
}) {
  const { workout, blocks, rx, exercises, accent } = props;
  const router = useRouter();
  const steps = useMemo(() => buildSteps(blocks), [blocks]);
  const [logId, setLogId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [i, setI] = useState(0);
  const [logged, setLogged] = useState<Record<string, LoggedSet>>(() => Object.fromEntries(props.existing.map((s) => [`${s.blockId}:${s.setIndex}`, s])));
  const [override, setOverride] = useState<Record<string, string>>({});
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [sheet, setSheet] = useState<null | "info" | "swap" | "exit">(null);
  const [toast, setToast] = useState<string | null>(null);
  const [startedAt] = useState(Date.now());
  const now = useNow(true);

  // Start or resume the log.
  useEffect(() => {
    api("/api/workouts/start", "POST", { key: props.wkey, minimum: props.minimum, again: props.again })
      .then((r) => {
        if (r.completed) router.replace(`/log/${r.logId}`);
        else {
          setLogId(r.logId);
          const saved = Number(localStorage.getItem(`arc:step:${r.logId}`));
          if (r.resumed && saved > 0 && saved < steps.length) setI(saved);
          else if (r.resumed && props.existing.length) {
            const firstOpen = steps.findIndex((st) => st.kind === "set" && !props.existing.some((e) => e.blockId === blocks[st.b].id && e.setIndex === st.s));
            if (firstOpen > 0) setI(firstOpen);
          }
        }
      })
      .catch((e) => setErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (logId) localStorage.setItem(`arc:step:${logId}`, String(i)); }, [i, logId]);

  // Rest countdown beeps.
  const restLeft = rest ? Math.max(0, (rest.until - now) / 1000) : 0;
  const lastBeep = useRef<number>(-1);
  useEffect(() => {
    if (!rest) return;
    const s = Math.ceil(restLeft);
    if (s !== lastBeep.current && s <= 3 && s >= 1) { beep(660, 120); lastBeep.current = s; }
    if (restLeft <= 0) { beep(990, 300); vibrate([200, 100, 200]); setRest(null); lastBeep.current = -1; }
  }, [restLeft, rest]);

  const step = steps[i];
  const setsTotal = steps.filter((s) => s.kind === "set").length;
  const setsDone = Object.keys(logged).length;
  const progress = Math.min(1, setsDone / Math.max(1, setsTotal));

  function next() { setI((x) => Math.min(steps.length - 1, x + 1)); }

  async function logSet(data: Omit<LoggedSet, "blockId" | "setIndex" | "exerciseId">) {
    if (step.kind !== "set" || !logId) return;
    const blk = blocks[step.b];
    const exerciseId = override[blk.id] ?? blk.exerciseId;
    const entry: LoggedSet = { blockId: blk.id, setIndex: step.s, exerciseId, ...data };
    setLogged((l) => ({ ...l, [`${blk.id}:${step.s}`]: entry }));
    unlockAudio();
    // Optimistic: rest starts immediately; the save and PR check finish in the background.
    const restS = blk.restS ?? 0;
    const nextStep = steps[i + 1];
    if (restS > 0 && nextStep?.kind === "set") setRest({ until: Date.now() + restS * 1000, total: restS });
    next();
    try {
      const r = await api("/api/workouts/set", "POST", { logId, blockId: blk.id, exerciseId, setIndex: step.s, weight: data.weight, reps: data.reps, timeS: data.timeS, distanceM: data.distanceM, rpe: data.rpe });
      if (r.isPr) {
        setLogged((l) => ({ ...l, [`${blk.id}:${step.s}`]: { ...entry, isPr: true } }));
        setToast(r.prText);
        beep(1320, 180); setTimeout(() => beep(1760, 260), 200); vibrate([100, 50, 100, 50, 300]);
        setTimeout(() => setToast(null), 3500);
      }
    } catch (e) { setErr((e as Error).message); }
  }

  if (err && !logId) return <div className="p-8 text-bad">{err}</div>;

  const toastEl = toast ? (
    <div className="fixed top-[max(env(safe-area-inset-top),1rem)] inset-x-4 z-50 rounded-2xl bg-black text-volt p-4 pop border border-volt/40">
      <div className="display text-3xl">New PR</div>
      <div className="text-sm text-ink mt-1">{toast}</div>
    </div>
  ) : null;
  const errEl = err ? <div className="fixed bottom-24 inset-x-4 z-50 rounded-2xl bg-bad text-black p-3 text-sm font-semibold" onClick={() => setErr("")}>{err} (tap to dismiss)</div> : null;

  // ---------------------------------------------------------------- REST SCREEN
  if (rest) {
    const nx = step.kind === "set" ? blocks[step.b] : null;
    const nxEx = nx ? exercises[override[nx.id] ?? nx.exerciseId] : null;
    return (
      <main className="fixed inset-0 bg-bg flex flex-col safe-t" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="px-5 flex items-center justify-between"><span className="eyebrow">Rest</span><span className="text-xs text-muted">{setsDone}/{setsTotal} sets</span></div>
        <div className="flex-1 grid place-items-center">
          <div className="text-center">
            <div className="num text-volt text-[150px] leading-none">{fmt(restLeft)}</div>
            <div className="h-1.5 w-64 bg-raised rounded-full mx-auto mt-6 overflow-hidden"><div className="h-full bg-volt" style={{ width: `${(1 - restLeft / rest.total) * 100}%` }} /></div>
            <div className="flex gap-3 justify-center mt-8">
              <button onClick={() => setRest((r) => r && { ...r, until: r.until + 30000, total: r.total + 30 })} className="btn btn-ghost px-5 py-3">+30 s</button>
              <button onClick={() => setRest(null)} className="btn btn-white px-6 py-3"><SkipForward size={18} /> Skip rest</button>
            </div>
          </div>
        </div>
        {toastEl}
        {errEl}
        {nx && nxEx && (
          <div className="px-5 pb-6">
            <div className="card p-4">
              <div className="eyebrow">Up next</div>
              <div className="display text-3xl mt-1">{nxEx.name}</div>
              <div className="text-sm text-muted mt-1">Set {(step as any).s + 1} of {nx.sets} · {rx[nx.id]?.target}</div>
            </div>
          </div>
        )}
      </main>
    );
  }

  // ---------------------------------------------------------------- WARM-UP / COOLDOWN
  if (step.kind === "warmup" || step.kind === "cooldown") {
    const items = step.kind === "warmup" ? workout.warmup : workout.cooldown;
    return (
      <main className="fixed inset-0 bg-bg flex flex-col safe-t overflow-y-auto" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <PlayerTop progress={progress} onExit={() => setSheet("exit")} label={step.kind === "warmup" ? "Warm-up" : "Cooldown"} />
        <div className="px-5 flex-1">
          <h1 className="display text-[64px] mt-4">{step.kind === "warmup" ? "Warm up" : "Cool down"}</h1>
          <Checklist items={items} />
        </div>
        <div className="px-5 pb-6 pt-4 flex gap-2">
          {i > 0 && <button onClick={() => setI(i - 1)} className="btn btn-ghost px-5 py-4">Back</button>}
          <button onClick={() => { unlockAudio(); next(); }} className="btn flex-1 py-4 text-lg font-bold" style={{ background: accent, color: "#0A0A0B" }}>
            {step.kind === "warmup" ? "Start first set" : "Finish"} <ChevronRight size={20} />
          </button>
        </div>
        {sheet === "exit" && <ExitSheet onClose={() => setSheet(null)} logId={logId} hasSets={setsDone > 0} />}
      </main>
    );
  }

  // ---------------------------------------------------------------- FINISH
  if (step.kind === "finish") return <FinishScreen logId={logId} setsDone={setsDone} setsTotal={setsTotal} elapsed={(now - startedAt) / 1000} onBack={() => setI(i - 1)} accent={accent} />;

  // ---------------------------------------------------------------- SET SCREEN
  const blk = blocks[step.b];
  const exId = override[blk.id] ?? blk.exerciseId;
  const ex = exercises[exId];
  const r = rx[blk.id];
  const key = `${blk.id}:${step.s}`;
  const prevInBlock = step.s > 0 ? logged[`${blk.id}:${step.s - 1}`] : undefined;
  const already = logged[key];
  const groupMembers = blk.group ? blocks.filter((x) => x.group === blk.group) : [];

  return (
    <main className="fixed inset-0 flex flex-col overflow-y-auto" style={{ background: accent, paddingBottom: "env(safe-area-inset-bottom)" }}>
      <DemoBackdrop exerciseId={exId} />
      <div className="safe-t relative z-10">
        <PlayerTop progress={progress} onExit={() => setSheet("exit")} label={`Set ${step.s + 1} of ${blk.sets}`} dark />
      </div>
      <div className="px-5 flex-1 flex flex-col relative z-10">
        {blk.group && <div className="text-black/60 text-xs font-bold uppercase tracking-widest mt-2">Superset · {groupMembers.map((g) => g.label).join(" + ")}</div>}
        <div className="flex items-start justify-between gap-2 mt-2">
          <h1 className="display text-black text-[52px]">{ex?.name ?? exId}</h1>
          <div className="flex gap-2 pt-2 shrink-0">
            <button aria-label="Form cues" onClick={() => setSheet("info")} className="w-11 h-11 rounded-full bg-black/15 grid place-items-center"><Info size={20} className="text-black" /></button>
            {!!ex?.alternatives?.length && <button aria-label="Swap exercise" onClick={() => setSheet("swap")} className="w-11 h-11 rounded-full bg-black/15 grid place-items-center"><Repeat size={20} className="text-black" /></button>}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-black/75 text-sm font-semibold mt-1">
          <span>Target: {r?.target}{r?.repsLabel && ex?.tracking !== "distance_time" && ex?.tracking !== "duration" ? ` × ${r.repsLabel}${blk.perSide ? "/side" : ""}` : ""}</span>
          {blk.distanceM && !r?.target?.match(/\d\s?k?m$/) && <span>Distance: {blk.distanceM >= 1000 ? `${blk.distanceM / 1000} km` : `${blk.distanceM} m`}</span>}
          {blk.rir !== undefined && <span>{blk.rir} reps in reserve</span>}
        </div>
        {r?.detail && <div className="text-black/60 text-xs mt-1">{r.detail}</div>}
        {r?.last && <div className="text-black/60 text-xs mt-1">Last time: {r.last}</div>}
        {blk.note && <div className="text-black/70 text-sm mt-2 font-medium">{blk.note}</div>}

        <div className="flex-1 flex flex-col justify-center py-6">
          <SetInput key={key} tracking={ex?.tracking ?? "weight_reps"} blk={blk} rx={r} prev={already ?? prevInBlock} lastWeight={props.lastWeights[exId] ?? null} onLog={logSet} />
        </div>
      </div>

      {toastEl}
      {errEl}
      {sheet === "info" && ex && <InfoSheet ex={ex} onClose={() => setSheet(null)} />}
      {sheet === "swap" && ex && (
        <SwapSheet
          blk={blk}
          current={exId}
          options={props.swapOptions?.[blk.id] ?? exercises[blk.exerciseId]?.alternatives ?? []}
          exercises={exercises}
          onClose={() => setSheet(null)}
          onPick={(id) => { setOverride((o) => ({ ...o, [blk.id]: id })); setSheet(null); }}
        />
      )}
      {sheet === "exit" && <ExitSheet onClose={() => setSheet(null)} logId={logId} hasSets={setsDone > 0} />}
      {i > 1 && (
        <button onClick={() => setI(i - 1)} className="fixed left-5 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] text-black/60 text-xs font-semibold">‹ Previous</button>
      )}
      {!already && (
        <button onClick={next} className="fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] text-black/60 text-xs font-semibold">Skip set ›</button>
      )}
    </main>
  );
}

function PlayerTop({ progress, onExit, label, dark }: { progress: number; onExit: () => void; label: string; dark?: boolean }) {
  return (
    <div className="px-5 pt-1">
      <div className="flex items-center justify-between">
        <button aria-label="Exit workout" onClick={onExit} className={clsx("w-10 h-10 -ml-2 grid place-items-center", dark ? "text-black" : "text-ink")}><X size={24} /></button>
        <span className={clsx("text-xs font-bold uppercase tracking-widest", dark ? "text-black/70" : "text-muted")}>{label}</span>
        <span className="w-10" />
      </div>
      <div className={clsx("h-1 rounded-full mt-2 overflow-hidden", dark ? "bg-black/15" : "bg-raised")}>
        <div className={clsx("h-full transition-all", dark ? "bg-black" : "bg-volt")} style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}

function Checklist({ items }: { items: string[] }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  return (
    <ul className="mt-6 space-y-2">
      {items.map((t, i) => (
        <li key={i}>
          <button onClick={() => setDone((d) => { const n = new Set(d); n.has(i) ? n.delete(i) : n.add(i); return n; })} className={clsx("w-full text-left card p-4 flex items-center gap-3", done.has(i) && "opacity-50")}>
            <span className={clsx("w-6 h-6 rounded-full border-2 grid place-items-center shrink-0", done.has(i) ? "bg-volt border-volt" : "border-line")}>{done.has(i) && <Check size={14} className="text-bg" strokeWidth={3} />}</span>
            <span className={clsx(done.has(i) && "line-through")}>{t}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function SetInput({ tracking, blk, rx, prev, lastWeight, onLog }: { tracking: string; blk: Block; rx?: Rx; prev?: LoggedSet; lastWeight: number | null; onLog: (d: { weight: number | null; reps: number | null; timeS: number | null; distanceM: number | null; rpe: number | null }) => void }) {
  const [weight, setWeight] = useState<number>(prev?.weight ?? rx?.weightLb ?? lastWeight ?? 0);
  const [reps, setReps] = useState<number>(prev?.reps ?? rx?.reps ?? 0);
  const [rpe, setRpe] = useState<number | null>(null);
  const [sw, setSw] = useState<{ start: number | null; acc: number }>({ start: null, acc: prev?.timeS ? prev.timeS * 1000 : 0 });
  const now = useNow(sw.start !== null);
  const elapsed = (sw.acc + (sw.start ? now - sw.start : 0)) / 1000;
  const [manual, setManual] = useState("");
  const [dist, setDist] = useState<string>(prev?.distanceM ? String(prev.distanceM) : "");
  const [hr, setHr] = useState("");
  const running = sw.start !== null;
  const toggle = () => { unlockAudio(); setSw((s) => (s.start ? { start: null, acc: s.acc + (Date.now() - s.start) } : { start: Date.now(), acc: s.acc })); };
  const reset = () => setSw({ start: null, acc: 0 });

  // Countdown for fixed-duration efforts (e.g. 1 min SkiErg intervals, timed holds).
  const target = blk.durationS ?? null;
  const countdown = tracking !== "duration" && target ? Math.max(0, target - elapsed) : null;
  const doneRef = useRef(false);
  useEffect(() => {
    if (countdown !== null && countdown <= 0 && running && !doneRef.current) {
      doneRef.current = true; beep(990, 400); vibrate([300, 100, 300]);
      setSw((s) => ({ start: null, acc: target! * 1000 }));
    }
  }, [countdown, running, target]);

  const rpeRow = (
    <div className="mt-6">
      <div className="text-black/60 text-xs font-bold uppercase tracking-widest text-center">Effort (RPE, optional)</div>
      <div className="grid grid-cols-5 gap-1.5 mt-2">
        {[6, 7, 8, 9, 10].map((n) => (
          <button key={n} onClick={() => setRpe(rpe === n ? null : n)} className={clsx("py-2 rounded-xl font-bold", rpe === n ? "bg-black text-volt" : "bg-black/10 text-black")}>{n}</button>
        ))}
      </div>
    </div>
  );
  const LogBtn = ({ onClick, label = "Log set", disabled }: { onClick: () => void; label?: string; disabled?: boolean }) => (
    <button disabled={disabled} onClick={onClick} className="mt-6 w-full rounded-full bg-black text-ink py-5 display text-3xl !not-italic active:scale-[.98] transition disabled:opacity-40">{label}</button>
  );

  if (tracking === "weight_reps") {
    return (
      <div>
        <div className="flex gap-4">
          <Stepper label="lb" value={weight} onChange={setWeight} step={5} big />
        </div>
        <div className="flex gap-4 mt-4">
          <Stepper label={`Reps${blk.perSide ? " / side" : ""}`} value={reps} onChange={setReps} step={1} />
        </div>
        {rpeRow}
        <LogBtn onClick={() => onLog({ weight, reps, timeS: null, distanceM: null, rpe })} disabled={reps <= 0} />
      </div>
    );
  }
  if (tracking === "reps") {
    return (
      <div>
        <Stepper label={`Reps${blk.perSide ? " / side" : ""}`} value={reps} onChange={setReps} step={1} big />
        {rpeRow}
        <LogBtn onClick={() => onLog({ weight: null, reps, timeS: null, distanceM: null, rpe })} disabled={reps <= 0} />
      </div>
    );
  }
  if (tracking === "check") {
    return <LogBtn onClick={() => onLog({ weight: null, reps: null, timeS: null, distanceM: null, rpe: null })} label="Done" />;
  }

  const clock = (
    <div className="text-center">
      <div className="num text-black text-[110px] leading-none">{fmt(countdown ?? elapsed)}</div>
      <div className="text-black/60 text-xs font-bold uppercase tracking-widest mt-1">
        {countdown !== null ? "Remaining" : tracking === "duration" && target ? `Elapsed · target ${Math.round(target / 60)} min` : rx?.timeTargetS ? `Target ${fmt(rx.timeTargetS)}` : "Stopwatch"}
      </div>
      <div className="flex justify-center gap-3 mt-5">
        <button aria-label={running ? "Pause" : "Start"} onClick={toggle} className="w-20 h-20 rounded-full bg-black text-volt grid place-items-center active:scale-95">{running ? <Pause size={34} /> : <Play size={34} className="ml-1" />}</button>
        <button aria-label="Reset" onClick={() => { doneRef.current = false; reset(); }} className="w-14 h-14 self-center rounded-full bg-black/15 grid place-items-center"><RotateCcw size={22} className="text-black" /></button>
      </div>
    </div>
  );

  if (tracking === "time") {
    return (
      <div>
        {clock}
        <LogBtn onClick={() => onLog({ weight: null, reps: null, timeS: Math.round(elapsed) || target || 0, distanceM: null, rpe: null })} disabled={!elapsed && !target} />
      </div>
    );
  }

  if (tracking === "distance_time") {
    const fixedTime = !blk.distanceM && !!target; // e.g. 1 min hard: log meters
    const manualS = manual ? parseClock(manual) : null;
    return (
      <div>
        {clock}
        {fixedTime ? (
          <input className="mt-5 w-full rounded-2xl bg-black/10 text-black placeholder:text-black/40 text-center text-2xl font-bold py-3 outline-none" inputMode="numeric" placeholder="Meters covered" value={dist} onChange={(e) => setDist(e.target.value.replace(/\D/g, ""))} />
        ) : (
          <input className="mt-5 w-full rounded-2xl bg-black/10 text-black placeholder:text-black/40 text-center text-2xl font-bold py-3 outline-none" inputMode="numeric" placeholder="Or type the time (m:ss)" value={manual} onChange={(e) => setManual(e.target.value.replace(/[^\d:]/g, ""))} />
        )}
        <LogBtn
          onClick={() => onLog({ weight: rx?.weightLb ?? null, reps: null, timeS: fixedTime ? target : Math.round(manualS ?? elapsed), distanceM: fixedTime ? (dist ? Number(dist) : null) : blk.distanceM ?? null, rpe: null })}
          disabled={fixedTime ? !dist && !elapsed : !(manualS ?? elapsed)}
        />
      </div>
    );
  }

  // duration (easy runs, bike flush, basketball)
  const mins = Math.round(elapsed / 60);
  return (
    <div>
      {clock}
      <div className="grid grid-cols-2 gap-2 mt-5">
        <input className="rounded-2xl bg-black/10 text-black placeholder:text-black/40 text-center text-xl font-bold py-3 outline-none" inputMode="decimal" placeholder="Distance (mi)" value={dist} onChange={(e) => setDist(e.target.value.replace(/[^\d.]/g, ""))} />
        <input className="rounded-2xl bg-black/10 text-black placeholder:text-black/40 text-center text-xl font-bold py-3 outline-none" inputMode="numeric" placeholder="Avg HR" value={hr} onChange={(e) => setHr(e.target.value.replace(/\D/g, ""))} />
      </div>
      <p className="text-black/60 text-xs text-center mt-2">Tip: run the Apple Watch Workout app too; ARC imports it through Health.</p>
      <LogBtn
        label={elapsed ? `Log ${mins} min` : `Log ${target ? Math.round(target / 60) : 0} min`}
        onClick={() => onLog({ weight: null, reps: null, timeS: Math.round(elapsed) || target || 0, distanceM: dist ? Math.round(Number(dist) * 1609.34) : null, rpe: null })}
      />
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-surface text-ink rounded-t-[28px] p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] max-h-[85dvh] overflow-y-auto rise" onClick={(e) => e.stopPropagation()}>
        <div className="w-10 h-1 rounded-full bg-line mx-auto mb-4" />
        <h3 className="display text-3xl mb-2">{title}</h3>
        {children}
      </div>
    </div>
  );
}

/** Full-screen, faint start/finish photos crossfading behind the set screen. */
function DemoBackdrop({ exerciseId }: { exerciseId: string }) {
  const f = demoFrames(exerciseId);
  if (!f) return null;
  return (
    <div key={exerciseId} aria-hidden className="fixed inset-0 pointer-events-none overflow-hidden demo-backdrop">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={f[0]} alt="" className="demo-frame" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={f[1]} alt="" className="demo-frame demo-frame-b" />
    </div>
  );
}

function SwapSheet({ blk, current, options, exercises, onClose, onPick }: { blk: Block; current: string; options: string[]; exercises: Record<string, Exercise>; onClose: () => void; onPick: (id: string) => void }) {
  const router = useRouter();
  const [everywhere, setEverywhere] = useState(false);
  const [err, setErr] = useState("");
  const original = blk.swappedFrom ?? blk.exerciseId;
  const ids = [blk.exerciseId, ...(blk.swappedFrom ? [blk.swappedFrom] : []), ...options].filter((id, idx, a) => a.indexOf(id) === idx && exercises[id]);
  async function pick(id: string) {
    setErr("");
    if (everywhere) {
      try {
        await api("/api/swaps", "POST", { from: original, to: id === original ? null : id });
        router.refresh();
      } catch (e) {
        return setErr((e as Error).message);
      }
    }
    onPick(id);
  }
  return (
    <Sheet onClose={onClose} title="Swap exercise">
      <p className="text-sm text-muted">{everywhere ? `Replaces ${exercises[original]?.name ?? original} in every workout of your program, starting now. Undo it in Coach.` : "Swaps this exercise for the rest of today's sets."}</p>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-raised p-1 text-sm font-semibold">
        <button onClick={() => setEverywhere(false)} className={clsx("rounded-full py-2", !everywhere && "bg-ink text-bg")}>Just today</button>
        <button onClick={() => setEverywhere(true)} className={clsx("rounded-full py-2", everywhere && "bg-ink text-bg")}>Every workout</button>
      </div>
      <div className="mt-2 divide-y divide-line">
        {ids.map((id) => (
          <button key={id} onClick={() => pick(id)} className="w-full text-left py-3 flex items-center justify-between">
            <span className="font-semibold">{exercises[id]?.name ?? id}{id === blk.exerciseId ? " (planned)" : id === blk.swappedFrom ? " (original)" : ""}</span>
            {current === id && <Check size={18} className="text-volt" />}
          </button>
        ))}
      </div>
      {err && <p className="text-bad text-sm mt-2">{err}</p>}
    </Sheet>
  );
}

function InfoSheet({ ex, onClose }: { ex: Exercise; onClose: () => void }) {
  return (
    <Sheet title={ex.name} onClose={onClose}>
      <div className="text-xs text-muted">{ex.muscles.join(" · ")}</div>
      {ex.personal && <div className="mt-3 rounded-2xl bg-raised p-3 text-sm"><span className="font-semibold text-volt">For you: </span>{ex.personal}</div>}
      <h4 className="eyebrow mt-4">Form cues</h4>
      <ul className="mt-2 space-y-1.5 text-sm">{ex.cues.map((c, i) => <li key={i} className="flex gap-2"><span className="text-volt">•</span>{c}</li>)}</ul>
      <h4 className="eyebrow mt-4">Common mistakes</h4>
      <ul className="mt-2 space-y-1.5 text-sm">{ex.mistakes.map((c, i) => <li key={i} className="flex gap-2"><span className="text-bad">×</span>{c}</li>)}</ul>
      <h4 className="eyebrow mt-4">Demo</h4>
      <DemoPhotos exerciseId={ex.id} />
      {(ex.demo?.url || ex.demo?.source || !demoFrames(ex.id)) && <p className="text-sm text-muted mt-1">{ex.demo?.url ? <a className="underline" href={ex.demo.url} target="_blank" rel="noreferrer">{ex.demo.source}</a> : ex.demo?.source ?? "Demo not added yet"}</p>}
    </Sheet>
  );
}

function ExitSheet({ onClose, logId, hasSets }: { onClose: () => void; logId: string | null; hasSets: boolean }) {
  const router = useRouter();
  return (
    <Sheet title="Leave workout?" onClose={onClose}>
      <p className="text-sm text-muted">{hasSets ? "Your logged sets are saved. Resume any time from Today." : "Nothing logged yet."}</p>
      <div className="mt-4 space-y-2">
        <button className="btn btn-white w-full py-3" onClick={onClose}>Keep going</button>
        <button className="btn btn-ghost w-full py-3" onClick={() => router.push("/")}>Leave (resume later)</button>
        {logId && (
          <button className="btn w-full py-3 text-bad" onClick={async () => { await api("/api/workouts/discard", "POST", { logId }); router.push("/"); router.refresh(); }}>Discard this session</button>
        )}
      </div>
    </Sheet>
  );
}

function FinishScreen({ logId, setsDone, setsTotal, elapsed, onBack, accent }: { logId: string | null; setsDone: number; setsTotal: number; elapsed: number; onBack: () => void; accent: string }) {
  const router = useRouter();
  const [rpe, setRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function finish() {
    if (!logId) return;
    setBusy(true); setErr("");
    try {
      await api("/api/workouts/finish", "POST", { logId, sessionRpe: rpe, notes: notes || null });
      localStorage.removeItem(`arc:step:${logId}`);
      router.replace(`/log/${logId}?fresh=1`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  return (
    <main className="fixed inset-0 bg-bg flex flex-col safe-t overflow-y-auto" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="px-5 flex-1">
        <div className="eyebrow mt-4">Finish</div>
        <h1 className="display text-[64px] mt-1">That&apos;s work.</h1>
        <div className="card grid grid-cols-2 p-5 mt-4">
          <div className="text-center"><div className="num text-5xl">{setsDone}<span className="text-faint text-2xl">/{setsTotal}</span></div><div className="eyebrow mt-1">Sets</div></div>
          <div className="text-center"><div className="num text-5xl">{fmt(elapsed)}</div><div className="eyebrow mt-1">Time</div></div>
        </div>
        <h2 className="eyebrow mt-6">How hard was the whole session? (1–10)</h2>
        <div className="grid grid-cols-5 gap-1.5 mt-2">
          {Array.from({ length: 10 }, (_, k) => k + 1).map((n) => (
            <button key={n} onClick={() => setRpe(n)} className={clsx("py-3 rounded-xl font-bold", rpe === n ? "text-bg" : "bg-raised text-muted")} style={rpe === n ? { background: accent } : undefined}>{n}</button>
          ))}
        </div>
        <h2 className="eyebrow mt-6">Notes</h2>
        <textarea className="field mt-2 h-24" placeholder="How did it feel? Wrist? Anything to remember?" value={notes} onChange={(e) => setNotes(e.target.value)} />
        {err && <p className="text-bad text-sm mt-2">{err}</p>}
      </div>
      <div className="px-5 pb-6 pt-4 flex gap-2">
        <button onClick={onBack} className="btn btn-ghost px-5 py-4">Back</button>
        <button disabled={busy || !setsDone} onClick={finish} className="btn btn-primary flex-1 py-4 text-lg">{busy ? "Saving…" : "Finish workout"}</button>
      </div>
    </main>
  );
}
