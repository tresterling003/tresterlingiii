"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useAthleteConsole } from "@/components/shell/console";
import { saveSeasonStats } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { POSITION_GROUPS } from "@/lib/domain";
import { currentSeason, parseStats, STAT_FIELDS, statGroupFor, statLine } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { Pill } from "./ui";

export function StatsView() {
  const { athlete, user } = useAthleteConsole();
  const today = useToday();
  const router = useRouter();
  const toast = useToast();
  const group = statGroupFor(athlete.basic.primaryPosition);
  const fields = STAT_FIELDS[group];
  const thisSeason = currentSeason(today);
  const saved = athlete.athletic.seasonStats;
  const [season, setSeason] = useState(saved?.season ?? thisSeason);
  const [form, setForm] = useState<Record<string, string>>(() =>
    saved && saved.season === (saved?.season ?? thisSeason) ? Object.fromEntries(Object.entries(saved.values).map(([k, v]) => [k, String(v)])) : {},
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const parsed = parseStats(group, form);
  const preview = parsed.ok ? statLine(group, season, parsed.values) : "";
  const groupLabel = POSITION_GROUPS.find((g) => g.id === group)?.label ?? "Athlete";

  const save = () => {
    const r = parseStats(group, form);
    if (!r.ok) return setErrors(r.errors);
    if (!Object.keys(r.values).length) return setErrors({ _form: "Fill in at least one box." });
    const res = saveSeasonStats(user.id, athlete.id, season, r.values, statLine(group, season, r.values));
    if (!res.ok) return setErrors({ _form: res.error });
    toast("Stats saved");
    router.push("/athlete/me");
  };

  return (
    <div className="animate-fade-up">
      <Link href="/athlete/me" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden />Me</Link>
      <p className="mb-1 text-sm font-semibold text-muted">{groupLabel}</p>
      <h1 className="display-xl mb-6 text-ink">Season stats</h1>

      <div className="mb-6 flex gap-2" role="radiogroup" aria-label="Season">
        {[thisSeason, thisSeason - 1].map((y) => (
          <button key={y} type="button" role="radio" aria-checked={season === y} onClick={() => setSeason(y)} className={cn("h-11 rounded-full px-5 font-bold", season === y ? "bg-ink text-surface" : "bg-surface-2 text-ink")}>
            {y}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3" data-testid="stats-form">
        {fields.map((f) => (
          <label key={f.key} className={cn("block rounded-2xl bg-surface-2 p-4", errors[f.key] && "ring-2 ring-danger")}>
            <input
              id={`stat-${f.key}`}
              inputMode={f.decimals ? "decimal" : "numeric"}
              value={form[f.key] ?? ""}
              placeholder="0"
              onChange={(e) => {
                setForm((x) => ({ ...x, [f.key]: e.target.value }));
                setErrors((x) => { const n = { ...x }; delete n[f.key]; delete n._form; return n; });
              }}
              className="w-full bg-transparent font-display text-[2.5rem] font-bold leading-none text-ink placeholder:text-subtle/50 focus:outline-none"
              aria-label={f.label}
            />
            <span className="mt-1 block text-[0.75rem] font-bold uppercase tracking-wider text-muted">{f.label}</span>
            {errors[f.key] ? <span role="alert" className="mt-1 block text-sm font-semibold text-danger">{errors[f.key]}</span> : null}
          </label>
        ))}
      </div>

      <div className="mt-6 rounded-2xl border-2 border-dashed border-line-strong p-4">
        <p className="text-[0.75rem] font-bold uppercase tracking-wider text-muted">Coaches will see</p>
        <p className="mt-1 font-semibold text-ink" data-testid="stats-preview">{preview || "Fill in your numbers above."}</p>
      </div>

      {errors._form ? <p role="alert" className="mt-4 font-semibold text-danger">{errors._form}</p> : null}
      <Pill className="mt-6 w-full" onClick={save} data-testid="save-stats">Save stats</Pill>
      <p className="mt-3 text-center text-[0.8125rem] text-subtle">Use your real season numbers. Your coordinator can see them.</p>
    </div>
  );
}
