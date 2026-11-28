"use client";
import { useState } from "react";
import clsx from "clsx";
import { api } from "@/lib/client";
import { useRouter } from "next/navigation";

function Scale({ label, value, onChange, low, high }: { label: string; value: number | null; onChange: (v: number) => void; low: string; high: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="font-semibold">{label}</span><span className="text-faint text-xs">{low} → {high}</span></div>
      <div className="grid grid-cols-5 gap-1.5 mt-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => onChange(n)} className={clsx("py-2 rounded-xl font-bold", value === n ? "bg-ink text-bg" : "bg-raised text-muted")}>{n}</button>
        ))}
      </div>
    </div>
  );
}

export function CheckinCard({ day, initial }: { day: string; initial?: { sleepH: number | null; soreness: number | null; energy: number | null; stress: number | null; pain: string | null } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sleepH, setSleepH] = useState<string>(initial?.sleepH?.toString() ?? "");
  const [soreness, setSoreness] = useState<number | null>(initial?.soreness ?? null);
  const [energy, setEnergy] = useState<number | null>(initial?.energy ?? null);
  const [stress, setStress] = useState<number | null>(initial?.stress ?? null);
  const [pain, setPain] = useState(initial?.pain ?? "");
  const [busy, setBusy] = useState(false);
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="card w-full p-4 text-left pressable flex items-center justify-between">
        <div>
          <div className="font-semibold">{initial ? "Update today's check-in" : "Morning check-in"}</div>
          <div className="text-sm text-muted">Sleep, soreness, energy. 15 seconds. Sets your readiness.</div>
        </div>
        <span className="chip">{initial ? "Edit" : "Start"}</span>
      </button>
    );
  async function save() {
    setBusy(true);
    try {
      await api("/api/checkin", "POST", { day, sleepH: sleepH ? Number(sleepH) : null, soreness, energy, stress, pain: pain || null });
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card p-4 space-y-4 rise">
      <div>
        <label className="text-sm font-semibold">Hours of sleep</label>
        <input className="field mt-2" inputMode="decimal" placeholder="e.g. 7" value={sleepH} onChange={(e) => setSleepH(e.target.value.replace(/[^\d.]/g, ""))} />
      </div>
      <Scale label="Soreness" value={soreness} onChange={setSoreness} low="none" high="wrecked" />
      <Scale label="Energy" value={energy} onChange={setEnergy} low="empty" high="charged" />
      <Scale label="Stress" value={stress} onChange={setStress} low="calm" high="maxed" />
      <div>
        <label className="text-sm font-semibold">Any pain? (where)</label>
        <input className="field mt-2" placeholder="Leave empty if none" value={pain} onChange={(e) => setPain(e.target.value)} />
      </div>
      <button onClick={save} disabled={busy} className="btn btn-primary w-full py-3">Save check-in</button>
    </div>
  );
}
