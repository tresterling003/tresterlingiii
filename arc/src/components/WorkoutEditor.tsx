"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import type { Block } from "@/program/types";

type Ex = { id: string; name: string; tracking: string };

export function WorkoutEditor({ mode, wkey, initialTitle, initialBlocks, exercises, defaultDate }: { mode: "edit" | "new"; wkey?: string; initialTitle: string; initialBlocks: Block[]; exercises: Ex[]; defaultDate?: string }) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [blocks, setBlocks] = useState<Block[]>(initialBlocks);
  const [date, setDate] = useState(defaultDate ?? "");
  const [type, setType] = useState("strength");
  const [minutes, setMinutes] = useState(45);
  const [add, setAdd] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const name = (id: string) => exercises.find((e) => e.id === id)?.name ?? id;
  const upd = (i: number, patch: Partial<Block>) => setBlocks(blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const move = (i: number, d: number) => { const n = [...blocks]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); setBlocks(n); };
  function addEx(id: string) {
    const ex = exercises.find((e) => e.id === id);
    if (!ex) return;
    const nid = "x" + Math.random().toString(36).slice(2, 7);
    const base: Block = { id: nid, exerciseId: id, label: String.fromCharCode(65 + blocks.length), sets: 3, restS: 90 };
    if (ex.tracking === "weight_reps") Object.assign(base, { reps: "8-10", load: { type: "progress" } });
    else if (ex.tracking === "reps") Object.assign(base, { reps: 10, load: { type: "bodyweight" } });
    else if (ex.tracking === "distance_time") Object.assign(base, { sets: 1, distanceM: 1000 });
    else if (ex.tracking === "duration" || ex.tracking === "time") Object.assign(base, { sets: 1, durationS: 1200 });
    setBlocks([...blocks, base]); setAdd("");
  }
  async function save() {
    setBusy(true); setErr("");
    try {
      const clean = blocks.map((b, i) => ({ ...b, label: b.group ? b.label : String.fromCharCode(65 + i) }));
      if (mode === "edit") { await api("/api/programs/workout", "PATCH", { key: wkey, title, blocks: clean }); router.push(`/workout/${wkey}`); }
      else {
        const r = await api("/api/programs/workout", "POST", { date, workout: { title, type, objective: "Custom workout.", durationMin: minutes, warmup: ["5 min easy cardio", "Ramp-up sets of the first exercise"], cooldown: ["5 min easy walk", "Stretch what you trained"], blocks: clean } });
        router.push(`/workout/${r.key}`);
      }
      router.refresh();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  return (
    <div className="px-5 space-y-3">
      <input className="field text-lg font-semibold" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Workout name" />
      {mode === "new" && (
        <div className="grid grid-cols-3 gap-2">
          <input type="date" className="field !px-2 text-sm" value={date} onChange={(e) => setDate(e.target.value)} />
          <select className="field !px-2 text-sm" value={type} onChange={(e) => setType(e.target.value)}>{["strength", "run", "engine", "arena", "sport", "recovery"].map((t) => <option key={t}>{t}</option>)}</select>
          <input className="field !px-2 text-sm" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(Number(e.target.value.replace(/\D/g, "")) || 0)} aria-label="Minutes" />
        </div>
      )}
      {blocks.map((b, i) => {
        const ex = exercises.find((e) => e.id === b.exerciseId);
        return (
          <div key={b.id} className="card p-3">
            <div className="flex items-center gap-2">
              <div className="flex-1 font-semibold">{name(b.exerciseId)}</div>
              <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="p-1 disabled:opacity-20"><ArrowUp size={16} /></button>
              <button aria-label="Move down" disabled={i === blocks.length - 1} onClick={() => move(i, 1)} className="p-1 disabled:opacity-20"><ArrowDown size={16} /></button>
              <button aria-label="Remove" onClick={() => setBlocks(blocks.filter((_, j) => j !== i))} className="p-1"><Trash2 size={16} className="text-bad" /></button>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
              <label>Sets<input className="field !py-2 mt-1" inputMode="numeric" value={b.sets} onChange={(e) => upd(i, { sets: Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1) })} /></label>
              {b.distanceM !== undefined ? (
                <label>Meters<input className="field !py-2 mt-1" inputMode="numeric" value={b.distanceM} onChange={(e) => upd(i, { distanceM: Number(e.target.value.replace(/\D/g, "")) || 1 })} /></label>
              ) : b.durationS !== undefined ? (
                <label>Seconds<input className="field !py-2 mt-1" inputMode="numeric" value={b.durationS} onChange={(e) => upd(i, { durationS: Number(e.target.value.replace(/\D/g, "")) || 5 })} /></label>
              ) : (
                <label>Reps<input className="field !py-2 mt-1" value={b.reps ?? ""} onChange={(e) => upd(i, { reps: /^\d+$/.test(e.target.value) ? Number(e.target.value) : e.target.value })} /></label>
              )}
              <label>Rest (s)<input className="field !py-2 mt-1" inputMode="numeric" value={b.restS ?? 0} onChange={(e) => upd(i, { restS: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></label>
            </div>
            <select className="field !py-2 mt-2 text-sm" value={b.exerciseId} onChange={(e) => upd(i, { exerciseId: e.target.value })}>
              {exercises.filter((x) => x.tracking === ex?.tracking).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
        );
      })}
      <select className="field" value={add} onChange={(e) => addEx(e.target.value)}>
        <option value="">+ Add exercise</option>
        {exercises.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
      {err && <p className="text-bad text-sm">{err}</p>}
      <button disabled={busy || !blocks.length || !title || (mode === "new" && !date)} onClick={save} className="btn btn-primary w-full py-4 text-lg">{mode === "edit" ? "Save changes" : "Add to my plan"}</button>
    </div>
  );
}
