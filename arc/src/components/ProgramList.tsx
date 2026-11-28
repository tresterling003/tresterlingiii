"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { api } from "@/lib/client";

type P = { id: string; name: string; kind: string; status: string; start_date: string | null; weeks: number; logged: number };

export function ProgramList({ programs, today }: { programs: P[]; today: string }) {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [json, setJson] = useState("");
  const [openImport, setOpenImport] = useState(false);
  const [activating, setActivating] = useState<string | null>(null);
  const [start, setStart] = useState(today);
  const act = async (data: object) => { setErr(""); try { await api("/api/programs", "POST", data); router.refresh(); } catch (e) { setErr((e as Error).message); } };
  return (
    <div className="px-5 space-y-3">
      {err && <p className="text-bad text-sm">{err}</p>}
      {programs.map((p) => (
        <div key={p.id} className={clsx("card p-4", p.status === "active" && "!border-volt")}>
          <div className="flex justify-between gap-3">
            <div className="min-w-0">
              <div className="font-bold truncate">{p.name}</div>
              <div className="text-xs text-muted capitalize">{p.kind} · {p.weeks} weeks · {p.status}{p.start_date ? ` · starts ${p.start_date}` : ""} · {p.logged} logged</div>
            </div>
            {p.status === "active" && <span className="chip !bg-volt !text-bg h-fit">Active</span>}
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            {p.status !== "active" && <button className="chip !py-2" onClick={() => setActivating(p.id)}>Activate</button>}
            <button className="chip !py-2" onClick={() => act({ action: "duplicate", id: p.id })}>Duplicate</button>
            <a className="chip !py-2" href={`/api/programs/${p.id}/export`}>Export JSON</a>
            <button className="chip !py-2" onClick={() => { const n = prompt("New name", p.name); if (n) act({ action: "rename", id: p.id, name: n }); }}>Rename</button>
            {p.status !== "active" && p.status !== "archived" && <button className="chip !py-2" onClick={() => act({ action: "archive", id: p.id })}>Archive</button>}
            {p.status !== "active" && p.logged === 0 && <button className="chip !py-2 !text-bad" onClick={() => confirm("Delete this program?") && act({ action: "delete", id: p.id })}>Delete</button>}
          </div>
          {activating === p.id && (
            <div className="mt-3 flex gap-2">
              <input type="date" className="field !py-2" value={start} onChange={(e) => setStart(e.target.value)} />
              <button className="btn btn-primary px-4" onClick={() => { act({ action: "activate", id: p.id, startDate: start }); setActivating(null); }}>Start</button>
            </div>
          )}
        </div>
      ))}
      <div className="card p-4">
        {!openImport ? (
          <button className="w-full text-left font-semibold" onClick={() => setOpenImport(true)}>Import a program (JSON)</button>
        ) : (
          <div className="space-y-2">
            <div className="font-semibold">Import a program</div>
            <p className="text-xs text-muted">Paste a program in ARC&apos;s format (<code>arc-program/1</code>), for example one written by an AI coach. Export any program to see the format. It arrives as a draft; activate it when you&apos;re ready.</p>
            <textarea className="field h-40 font-mono text-xs" value={json} onChange={(e) => setJson(e.target.value)} placeholder='{"format":"arc-program/1", ...}' />
            <label className="btn btn-ghost w-full py-2.5 cursor-pointer">Choose a .json file<input type="file" accept="application/json,.json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setJson(await f.text()); }} /></label>
            <button className="btn btn-primary w-full py-3" onClick={() => act({ action: "import", json })}>Import</button>
          </div>
        )}
      </div>
      <button className="btn btn-ghost w-full py-3" onClick={() => act({ action: "reload_season" })}>Add a fresh copy of the ARC season (draft)</button>
    </div>
  );
}
