"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, Flame, Sparkles, Mountain, Timer } from "lucide-react";
import { api } from "@/lib/client";

type T = { id: string; name: string; blurb: string; schedule: string; minWeeks: number; maxWeeks: number; defaultWeeks: number; eventLabel?: string; note?: string };
const ICON: Record<string, any> = { athlete: Dumbbell, shred: Flame, pilates: Sparkles, "arc-season": Mountain, hyrox: Timer };
const COLOR: Record<string, string> = { athlete: "#FFB020", shred: "#FF5A1F", pilates: "#3AA0FF", "arc-season": "#D4FF3A", hyrox: "#35D07F" };

export function TemplatePicker({ templates, recommended, defaultEvent, after = "/plan" }: { templates: T[]; recommended?: string; defaultEvent?: string | null; after?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(recommended ?? null);
  const [eventDate, setEventDate] = useState(defaultEvent ?? "");
  const [startDate, setStartDate] = useState("");
  const [preview, setPreview] = useState<string>("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function check(id: string, ev: string, st: string) {
    setErr(""); setPreview("");
    if (!ev && !st) return;
    try {
      const r = await api("/api/programs", "POST", { action: "template_preview", template: id, eventDate: ev || undefined, startDate: st || undefined });
      setPreview(r.plan.message);
    } catch (e) { setErr((e as Error).message); }
  }
  async function add(id: string, activate: boolean) {
    if (activate && !confirm("Start this program now? Your current program is paused (all its history stays).")) return;
    setBusy(true); setErr("");
    try {
      await api("/api/programs", "POST", { action: "template", template: id, eventDate: eventDate || undefined, startDate: startDate || undefined, activate });
      setOpen(null); setEventDate(""); setStartDate(""); setPreview("");
      router.push(activate ? after : "/programs");
      router.refresh();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      {templates.map((t) => {
        const Icon = ICON[t.id] ?? Dumbbell;
        const isOpen = open === t.id;
        return (
          <div key={t.id} className="card overflow-hidden">
            <button className="w-full text-left p-4 flex gap-4 pressable" onClick={() => { setOpen(isOpen ? null : t.id); setEventDate(defaultEvent ?? ""); setStartDate(""); setPreview(""); setErr(""); }}>
              <div className="w-12 h-12 rounded-2xl grid place-items-center shrink-0" style={{ background: COLOR[t.id] + "22", color: COLOR[t.id] }}><Icon size={24} /></div>
              <div className="min-w-0">
                <div className="font-bold">{t.name}{recommended === t.id && <span className="chip !bg-volt !text-bg ml-2 !py-0.5 align-middle">For you</span>}</div>
                <div className="text-xs text-muted mt-0.5">{t.minWeeks === t.maxWeeks ? `${t.defaultWeeks} weeks` : `${t.minWeeks}–${t.maxWeeks} weeks (default ${t.defaultWeeks})`} · {t.schedule}</div>
              </div>
            </button>
            {isOpen && (
              <div className="px-4 pb-4 space-y-3 rise">
                <p className="text-sm text-muted">{t.blurb}</p>
                {t.note && <p className="text-xs rounded-xl bg-raised p-3">{t.note}</p>}
                {t.eventLabel && (
                  <label className="block text-sm font-semibold">{t.eventLabel} (optional)
                    <input type="date" className="field mt-1" value={eventDate} onChange={(e) => { setEventDate(e.target.value); check(t.id, e.target.value, startDate); }} />
                    <span className="block text-xs text-muted font-normal mt-1">Set it and the program fits itself to the date: peak and taper land right before it. Leave it empty for the standard {t.defaultWeeks} weeks.</span>
                  </label>
                )}
                {t.id !== "arc-season" && (
                  <label className="block text-sm font-semibold">Start (optional)
                    <input type="date" className="field mt-1" value={startDate} onChange={(e) => { setStartDate(e.target.value); check(t.id, eventDate, e.target.value); }} />
                    <span className="block text-xs text-muted font-normal mt-1">Default: next Monday. Programs always start on a Monday.</span>
                  </label>
                )}
                {preview && <p className="text-sm text-good">{preview}</p>}
                {err && <p className="text-sm text-bad">{err}</p>}
                <div className="flex gap-2">
                  <button disabled={busy || !!err} onClick={() => add(t.id, true)} className="btn btn-primary flex-1 py-3">Start this program</button>
                  <button disabled={busy || !!err} onClick={() => add(t.id, false)} className="btn btn-ghost px-4 py-3">Save for later</button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
