"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

const KINDS = [
  { id: "weight", label: "Weight", unit: "lb" },
  { id: "waist", label: "Waist (belly button)", unit: "in" },
  { id: "chest", label: "Chest", unit: "in" },
  { id: "arm", label: "Arm (flexed)", unit: "in" },
  { id: "thigh", label: "Thigh", unit: "in" },
  { id: "rhr", label: "Resting HR", unit: "bpm" },
];

export function MetricLogger({ today }: { today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)} className="btn btn-primary w-full py-3.5">Log weight & measurements</button>;
  return (
    <div className="card p-4 space-y-3 rise">
      <input type="date" className="field" value={day} onChange={(e) => setDay(e.target.value)} />
      {KINDS.map((k) => (
        <div key={k.id} className="flex items-center gap-3">
          <label className="flex-1 text-sm font-semibold">{k.label}</label>
          <input className="field !w-28 text-right" inputMode="decimal" placeholder={k.unit} value={vals[k.id] ?? ""} onChange={(e) => setVals({ ...vals, [k.id]: e.target.value.replace(/[^\d.]/g, "") })} />
        </div>
      ))}
      <button disabled={busy} className="btn btn-primary w-full py-3" onClick={async () => {
        setBusy(true);
        try {
          for (const [kind, v] of Object.entries(vals)) if (v) await api("/api/metrics", "POST", { kind, value: Number(v), day });
          setOpen(false); setVals({}); router.refresh();
        } finally { setBusy(false); }
      }}>Save</button>
    </div>
  );
}
