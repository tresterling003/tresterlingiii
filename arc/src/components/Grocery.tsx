"use client";
import { useState } from "react";
import clsx from "clsx";
import { Check, Trash2 } from "lucide-react";
import { api } from "@/lib/client";

type Item = { id: string; name: string; category: string; checked: boolean };

export function Grocery({ initial }: { initial: Item[] }) {
  const [items, setItems] = useState(initial);
  const [name, setName] = useState("");
  const reload = async () => setItems(await api("/api/grocery", "GET"));
  const cats = Array.from(new Set(items.map((i) => i.category)));
  return (
    <div className="card p-4">
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; await api("/api/grocery", "POST", { name }); setName(""); reload(); }}>
        <input className="field !py-2.5" placeholder="Add item" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-primary px-4">Add</button>
      </form>
      {!items.length && (
        <button className="btn btn-ghost w-full py-3 mt-3" onClick={async () => { await api("/api/grocery", "PATCH", { action: "reset_default" }); reload(); }}>Load ARC&apos;s starter grocery list</button>
      )}
      {cats.map((c) => (
        <div key={c} className="mt-4">
          <div className="eyebrow mb-1">{c}</div>
          {items.filter((i) => i.category === c).map((i) => (
            <div key={i.id} className="flex items-center gap-3 py-1.5">
              <button aria-label={`Toggle ${i.name}`} onClick={async () => { setItems(items.map((x) => (x.id === i.id ? { ...x, checked: !x.checked } : x))); await api("/api/grocery", "PATCH", { action: "toggle", id: i.id, checked: !i.checked }); }} className={clsx("w-6 h-6 rounded-full border-2 grid place-items-center shrink-0", i.checked ? "bg-good border-good" : "border-line")}>{i.checked && <Check size={14} className="text-bg" strokeWidth={3} />}</button>
              <span className={clsx("flex-1 text-sm", i.checked && "line-through text-muted")}>{i.name}</span>
              <button aria-label={`Delete ${i.name}`} onClick={async () => { setItems(items.filter((x) => x.id !== i.id)); await api("/api/grocery", "PATCH", { action: "delete", id: i.id }); }}><Trash2 size={15} className="text-faint" /></button>
            </div>
          ))}
        </div>
      ))}
      {items.some((i) => i.checked) && <button className="btn btn-ghost w-full py-2.5 mt-4 text-sm" onClick={async () => { await api("/api/grocery", "PATCH", { action: "clear_checked" }); reload(); }}>Uncheck all (new week)</button>}
    </div>
  );
}
