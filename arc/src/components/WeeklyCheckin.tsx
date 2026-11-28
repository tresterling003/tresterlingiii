"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function WeeklyCheckin() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ win: "", struggle: "", sleepAvg: "", hurting: "", nextWeek: "" });
  const [busy, setBusy] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)} className="btn btn-primary w-full py-3.5">Do this week&apos;s check-in</button>;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="card p-4 space-y-3 rise">
      <input className="field" placeholder="Biggest win this week" value={f.win} onChange={set("win")} />
      <input className="field" placeholder="Biggest struggle" value={f.struggle} onChange={set("struggle")} />
      <input className="field" inputMode="decimal" placeholder="Average sleep (hours)" value={f.sleepAvg} onChange={(e) => setF({ ...f, sleepAvg: e.target.value.replace(/[^\d.]/g, "") })} />
      <input className="field" placeholder="Anything hurting?" value={f.hurting} onChange={set("hurting")} />
      <input className="field" placeholder="One commitment for next week" value={f.nextWeek} onChange={set("nextWeek")} />
      <button disabled={busy} className="btn btn-primary w-full py-3" onClick={async () => {
        setBusy(true);
        try { await api("/api/coach/weekly", "POST", { ...f, sleepAvg: f.sleepAvg ? Number(f.sleepAvg) : null }); setOpen(false); router.refresh(); } finally { setBusy(false); }
      }}>Get my report</button>
    </div>
  );
}
