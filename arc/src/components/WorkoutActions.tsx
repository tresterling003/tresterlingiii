"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { api } from "@/lib/client";

const REASONS: { id: string; label: string; legit: boolean }[] = [
  { id: "sick", label: "Sick", legit: true },
  { id: "injury", label: "Injured / pain", legit: true },
  { id: "emergency", label: "Family emergency", legit: true },
  { id: "recovery", label: "Planned recovery", legit: true },
  { id: "tired", label: "Tired", legit: false },
  { id: "busy", label: "Too busy", legit: false },
  { id: "tomorrow", label: "I'll do it tomorrow", legit: false },
  { id: "other", label: "Other", legit: false },
];

export function WorkoutActions({ wkey, status, logId, accent, tomorrowDefault, canSkip }: { wkey: string; status: "new" | "in_progress" | "completed"; logId?: string; accent: string; tomorrowDefault: string; canSkip: boolean }) {
  const router = useRouter();
  const [sheet, setSheet] = useState<null | "skip" | "move">(null);
  const [reason, setReason] = useState<string | null>(null);
  const [excuse, setExcuse] = useState("");
  const [date, setDate] = useState(tomorrowDefault);
  const [time, setTime] = useState("15:15");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function skip() {
    if (!reason) return;
    setBusy(true); setErr("");
    try {
      const r = await api("/api/workouts/skip", "POST", { key: wkey, reason, excuse: excuse || undefined, moveTo: reason === "tomorrow" ? date : undefined, moveTime: reason === "tomorrow" ? time : undefined });
      setMsg(r.message);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  async function move() {
    setBusy(true); setErr("");
    try { await api("/api/workouts/move", "POST", { key: wkey, date, time }); setSheet(null); router.refresh(); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <>
      <div className="fixed bottom-0 inset-x-0 z-30 bg-gradient-to-t from-bg via-bg to-transparent pt-8 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div className="mx-auto max-w-md px-5 space-y-2.5">
          {status === "completed" ? (
            <div className="flex gap-2">
              <a href={`/log/${logId}`} className="btn btn-white flex-1 py-4 text-lg">See session</a>
              <a href={`/workout/${wkey}/play?again=1`} className="btn btn-ghost px-5 py-4">Repeat</a>
            </div>
          ) : (
            <>
              <a href={`/workout/${wkey}/play`} className="btn w-full py-4 text-xl display !not-italic" style={{ background: accent, color: "#0A0A0B" }}>
                {status === "in_progress" ? "Resume workout" : "Start workout"}
              </a>
              <div className="flex gap-2">
                <a href={`/workout/${wkey}/play?min=1`} className="btn btn-ghost flex-1 py-3 text-sm">10-min minimum</a>
                {canSkip && <button onClick={() => setSheet("skip")} className="btn btn-ghost flex-1 py-3 text-sm">Not today</button>}
                <button onClick={() => setSheet("move")} className="btn btn-ghost px-4 py-3 text-sm">Move</button>
              </div>
            </>
          )}
        </div>
      </div>

      {sheet && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end" onClick={() => !busy && (setSheet(null), msg && router.refresh())}>
          <div className="w-full max-w-md mx-auto bg-surface rounded-t-[28px] p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] rise" onClick={(e) => e.stopPropagation()}>
            <div className="w-10 h-1 rounded-full bg-line mx-auto mb-4" />
            {msg ? (
              <>
                <h3 className="display text-3xl">Coach</h3>
                <p className="mt-3 text-ink">{msg}</p>
                <button className="btn btn-primary w-full py-3 mt-5" onClick={() => { setSheet(null); router.push("/"); router.refresh(); }}>OK</button>
              </>
            ) : sheet === "skip" ? (
              <>
                <h3 className="display text-3xl">Why not today?</h3>
                <p className="text-sm text-muted mt-1">Sick, injured, emergency and planned recovery don't break your streak. The rest go in your weekly report.</p>
                <div className="grid grid-cols-2 gap-2 mt-4">
                  {REASONS.map((r) => (
                    <button key={r.id} onClick={() => setReason(r.id)} className={clsx("rounded-2xl px-3 py-3 text-sm font-semibold text-left border", reason === r.id ? "border-volt bg-raised" : "border-line bg-bg")}>
                      {r.label}
                      <div className={clsx("text-[10px] mt-0.5 font-medium", r.legit ? "text-good" : "text-warn")}>{r.legit ? "Streak safe" : "Counts as a miss"}</div>
                    </button>
                  ))}
                </div>
                {reason === "tomorrow" && (
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
                    <input type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
                    <p className="col-span-2 text-xs text-muted">The deal: pick the exact time. It goes on your schedule and your "tomorrow" count.</p>
                  </div>
                )}
                {reason && !["sick", "injury", "emergency", "recovery", "tomorrow"].includes(reason) && (
                  <input className="field mt-3" placeholder="The excuse, word for word" value={excuse} onChange={(e) => setExcuse(e.target.value)} />
                )}
                {(reason === "tired" || reason === "busy") && (
                  <a href={`/workout/${wkey}/play?min=1`} className="block mt-3 rounded-2xl bg-volt text-bg font-bold p-3 text-center">Do the 10-minute minimum instead</a>
                )}
                {err && <p className="text-bad text-sm mt-2">{err}</p>}
                <button disabled={!reason || busy} onClick={skip} className="btn btn-ghost w-full py-3 mt-4">Log it</button>
              </>
            ) : (
              <>
                <h3 className="display text-3xl">Move workout</h3>
                <p className="text-sm text-muted mt-1">Planning ahead isn&apos;t skipping. Pick the new day and time.</p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
                  <input type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
                {err && <p className="text-bad text-sm mt-2">{err}</p>}
                <button disabled={busy} onClick={move} className="btn btn-primary w-full py-3 mt-4">Move it</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
