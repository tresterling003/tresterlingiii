"use client";
import { useState } from "react";
import { Droplet, Beef, Apple } from "lucide-react";
import clsx from "clsx";
import { api } from "@/lib/client";

export function DailyGoals({ day, water, anchors, fruit, waterTarget, anchorTarget, steps, stepsTarget }: {
  day: string; water: number; anchors: number; fruit: boolean; waterTarget: number; anchorTarget: number; steps: number | null; stepsTarget: number;
}) {
  const [w, setW] = useState(water);
  const [a, setA] = useState(anchors);
  const [f, setF] = useState(fruit);
  async function addWater(d: number) {
    setW((x) => Math.max(0, x + d));
    try { const r = await api("/api/nutrition", "POST", { day, waterDelta: d }); setW(r.water_oz); } catch {}
  }
  async function setAnchors(n: number) {
    const v = n === a ? n - 1 : n;
    setA(v);
    try { await api("/api/nutrition", "POST", { day, proteinAnchors: v }); } catch {}
  }
  async function toggleFruit() {
    setF(!f);
    try { await api("/api/nutrition", "POST", { day, fruit: !f }); } catch {}
  }
  const wPct = Math.min(1, w / waterTarget);
  return (
    <div className="card p-4 space-y-4">
      <div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold"><Droplet size={18} className="text-sky" /> Water</div>
          <div className="num text-2xl">{w}<span className="text-muted text-base not-italic font-sans font-medium"> / {waterTarget} oz</span></div>
        </div>
        <div className="h-2 rounded-full bg-raised mt-2 overflow-hidden"><div className="h-full bg-sky rounded-full transition-all" style={{ width: `${wPct * 100}%` }} /></div>
        <div className="flex gap-2 mt-3">
          {[8, 16, 32].map((d) => (
            <button key={d} onClick={() => addWater(d)} className="btn btn-ghost flex-1 py-2 text-sm">+{d}</button>
          ))}
          <button onClick={() => addWater(-8)} className="btn btn-ghost px-3 py-2 text-sm text-muted" aria-label="Undo 8 oz">−8</button>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold"><Beef size={18} className="text-ember" /> Protein anchors</div>
        <div className="flex gap-1.5">
          {Array.from({ length: anchorTarget }, (_, i) => (
            <button key={i} aria-label={`Protein anchor ${i + 1}`} onClick={() => setAnchors(i + 1)} className={clsx("w-8 h-8 rounded-full border-2 transition", i < a ? "bg-ember border-ember" : "border-line")} />
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between">
        <button onClick={toggleFruit} className="flex items-center gap-2 font-semibold">
          <Apple size={18} className={f ? "text-good" : "text-faint"} /> Fruit today
          <span className={clsx("chip", f && "!bg-good !text-bg")}>{f ? "Yes" : "Not yet"}</span>
        </button>
        <div className="text-sm text-muted">{steps !== null ? <><span className="num text-xl text-ink">{steps.toLocaleString()}</span> / {stepsTarget.toLocaleString()} steps</> : "Steps: connect Health"}</div>
      </div>
    </div>
  );
}
