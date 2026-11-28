"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function CustomExerciseForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", category: "upper", tracking: "weight_reps", muscles: "", equipment: "", cues: "" });
  const [err, setErr] = useState("");
  if (!open) return <button onClick={() => setOpen(true)} className="btn btn-ghost w-full py-3">+ Add a custom exercise</button>;
  return (
    <div className="card p-4 space-y-2 rise">
      <input className="field" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <select className="field" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{["upper", "lower", "core", "engine", "run", "station", "sport", "mobility"].map((c) => <option key={c}>{c}</option>)}</select>
        <select className="field" value={f.tracking} onChange={(e) => setF({ ...f, tracking: e.target.value })}>
          <option value="weight_reps">Weight × reps</option><option value="reps">Reps</option><option value="time">Time hold</option><option value="distance_time">Distance for time</option><option value="duration">Duration</option><option value="check">Just done</option>
        </select>
      </div>
      <input className="field" placeholder="Muscles (comma separated)" value={f.muscles} onChange={(e) => setF({ ...f, muscles: e.target.value })} />
      <input className="field" placeholder="Equipment (comma separated)" value={f.equipment} onChange={(e) => setF({ ...f, equipment: e.target.value })} />
      <textarea className="field h-20" placeholder="Form cues (one per line)" value={f.cues} onChange={(e) => setF({ ...f, cues: e.target.value })} />
      {err && <p className="text-bad text-sm">{err}</p>}
      <button className="btn btn-primary w-full py-3" onClick={async () => {
        try {
          const split = (s: string, sep: RegExp) => s.split(sep).map((x) => x.trim()).filter(Boolean);
          const r = await api("/api/exercises", "POST", { ...f, muscles: split(f.muscles, /,/), equipment: split(f.equipment, /,/), cues: split(f.cues, /\n/) });
          router.push(`/library/${r.id}`);
        } catch (e) { setErr((e as Error).message); }
      }}>Save exercise</button>
    </div>
  );
}
