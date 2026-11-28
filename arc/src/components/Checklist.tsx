"use client";
import { useState } from "react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { api } from "@/lib/client";

export function SavedChecklist({ items, initial }: { items: { id: string; label: string }[]; initial: Record<string, boolean> }) {
  const [state, setState] = useState(initial);
  const done = items.filter((i) => state[i.id]).length;
  return (
    <div className="card p-2">
      <div className="px-2 pt-2 pb-1 text-xs text-muted">{done}/{items.length} done</div>
      {items.map((i) => (
        <button key={i.id} onClick={() => { const v = !state[i.id]; setState({ ...state, [i.id]: v }); api("/api/settings", "PATCH", { checklist: { [i.id]: v } }).catch(() => {}); }} className="w-full flex items-center gap-3 p-2.5 text-left">
          <span className={clsx("w-6 h-6 rounded-full border-2 grid place-items-center shrink-0", state[i.id] ? "bg-volt border-volt" : "border-line")}>{state[i.id] && <Check size={14} className="text-bg" strokeWidth={3} />}</span>
          <span className={clsx("text-sm", state[i.id] && "text-muted line-through")}>{i.label}</span>
        </button>
      ))}
    </div>
  );
}
