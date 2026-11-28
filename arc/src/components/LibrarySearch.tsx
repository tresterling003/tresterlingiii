"use client";
import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";

type Ex = { id: string; name: string; category: string; muscles: string[]; equipment: string[]; difficulty: string; custom?: boolean };
const CATS = ["all", "upper", "lower", "core", "run", "engine", "station", "sport"];

export function LibrarySearch({ exercises }: { exercises: Ex[] }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const ql = q.toLowerCase();
  const list = exercises.filter((e) => (cat === "all" || e.category === cat) && (!ql || e.name.toLowerCase().includes(ql) || e.muscles.join(" ").toLowerCase().includes(ql) || e.equipment.join(" ").toLowerCase().includes(ql)));
  return (
    <div>
      <div className="px-5"><input className="field" placeholder="Search exercises, muscles, equipment" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar px-5 mt-3">
        {CATS.map((c) => <button key={c} onClick={() => setCat(c)} className={clsx("chip shrink-0 capitalize", cat === c && "!bg-ink !text-bg")}>{c}</button>)}
      </div>
      <div className="px-5 mt-4">
        <div className="card divide-y divide-line">
          {list.map((e) => (
            <Link key={e.id} href={`/library/${e.id}`} className="flex items-center gap-3 p-4 pressable">
              <div className="flex-1 min-w-0">
                <div className="font-semibold">{e.name}{e.custom && <span className="chip ml-2 !py-0.5">Custom</span>}</div>
                <div className="text-xs text-muted truncate">{e.muscles.join(", ")} · {e.equipment.join(", ")}</div>
              </div>
              <span className="text-[10px] uppercase text-faint font-bold">{e.difficulty}</span>
              <ChevronRight size={16} className="text-faint" />
            </Link>
          ))}
          {!list.length && <div className="p-4 text-sm text-muted">No matches.</div>}
        </div>
      </div>
    </div>
  );
}
