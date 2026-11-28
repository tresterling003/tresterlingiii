import Link from "next/link";
import clsx from "clsx";
import { Check, X as XIcon } from "lucide-react";
import { appCtx } from "@/lib/context";
import { Screen, TopBar, TYPE_COLOR, TYPE_LABEL } from "@/components/ui";
import { statusOf } from "@/lib/stats";
import { addDays, dayShort, fmtDate } from "@/lib/dates";
import { weekIndexFor } from "@/lib/program-store";

export const dynamic = "force-dynamic";

export default async function Plan({ searchParams }: { searchParams: { w?: string } }) {
  const c = await appCtx();
  const p = c.program;
  if (!p || !p.start_date) return <Screen><TopBar title="Plan" /><p className="px-5 text-muted">No active program.</p></Screen>;
  const def = p.definition;
  const current = Math.max(1, weekIndexFor(p, c.today) ?? def.weeks.length);
  const n = Math.min(def.weeks.length, Math.max(1, Number(searchParams.w) || current));
  const week = def.weeks.find((w) => w.n === n)!;
  const phase = def.phases.find((x) => x.key === week.phase)!;
  const monday = addDays(p.start_date, (n - 1) * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const items = c.sched.filter((s) => s.date >= monday && s.date <= days[6]);
  const totalWeeks = def.weeks.length;

  return (
    <Screen>
      <TopBar title="Plan" eyebrow={def.name} right={<Link href="/programs" className="chip">Programs</Link>} />

      {/* Arc timeline */}
      <div className="px-5">
        <div className="flex gap-1 h-2 rounded-full overflow-hidden">
          {def.phases.map((ph) => {
            const len = ph.weeks[1] - ph.weeks[0] + 1;
            const active = ph.key === phase.key;
            return <div key={ph.key} style={{ flex: len, background: ph.color, opacity: active ? 1 : 0.35 }} />;
          })}
        </div>
        <div className="relative h-3">
          <div className="absolute -top-0.5 w-0.5 h-3 bg-ink" style={{ left: `${((current - 0.5) / totalWeeks) * 100}%` }} />
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar mt-1 pb-1 -mx-5 px-5">
          {def.phases.map((ph) => (
            <Link key={ph.key} href={`/plan?w=${ph.weeks[0]}`} className={clsx("chip shrink-0", ph.key === phase.key && "!text-bg")} style={ph.key === phase.key ? { background: ph.color } : undefined}>
              {ph.name}
            </Link>
          ))}
        </div>
      </div>

      <div className="px-5 mt-5">
        <div className="rounded-xl3 p-5 stripes" style={{ background: `linear-gradient(160deg, ${phase.color}, ${phase.color}55 70%, #141416)` }}>
          <div className="text-black/70 text-xs font-bold uppercase tracking-widest">{phase.name} · {phase.subtitle}</div>
          <div className="flex items-end justify-between mt-1">
            <h2 className="display text-[56px] text-black">Week {n}</h2>
            <span className="chip !bg-black/80 mb-2">{week.type === "build" ? "Build" : week.type === "deload" ? "Deload" : week.type === "test" ? "Test" : week.type === "taper" ? "Taper" : week.type === "race" ? "Race" : "Recovery"}</span>
          </div>
          <p className="text-black/80 text-sm font-medium">{week.focus}</p>
          <p className="text-black/60 text-xs mt-2">{fmtDate(monday, false)} – {fmtDate(days[6], false)}</p>
        </div>
        <div className="flex justify-between mt-3">
          <Link aria-disabled={n <= 1} href={`/plan?w=${Math.max(1, n - 1)}`} className={clsx("chip", n <= 1 && "opacity-30 pointer-events-none")}>‹ Week {n - 1}</Link>
          {n !== current && <Link href={`/plan?w=${current}`} className="chip">This week</Link>}
          <Link aria-disabled={n >= totalWeeks} href={`/plan?w=${Math.min(totalWeeks, n + 1)}`} className={clsx("chip", n >= totalWeeks && "opacity-30 pointer-events-none")}>Week {n + 1} ›</Link>
        </div>
      </div>

      <div className="px-5 mt-5 space-y-2">
        {days.map((d) => {
          const its = items.filter((s) => s.date === d);
          return (
            <div key={d} className={clsx("card p-3 flex gap-3", d === c.today && "!border-ink")}>
              <div className="w-11 text-center pt-1">
                <div className="text-[10px] text-muted font-bold uppercase">{dayShort(d)}</div>
                <div className="num text-2xl">{Number(d.slice(8))}</div>
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                {its.length === 0 && <div className="text-faint text-sm py-2">Rest</div>}
                {its.map((s) => {
                  const st = statusOf(s, c.today, c.logs, c.skips);
                  return (
                    <Link key={s.key} href={`/workout/${s.key}`} className="flex items-center gap-3 rounded-2xl bg-raised px-3 py-2.5 pressable">
                      <div className="w-1 self-stretch rounded-full" style={{ background: TYPE_COLOR[s.workout.type] }} />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold truncate">{s.workout.title}</div>
                        <div className="text-xs text-muted">{TYPE_LABEL[s.workout.type]} · {s.workout.durationMin} min{s.workout.optional ? " · optional" : ""}{s.date !== s.originalDate ? ` · moved from ${fmtDate(s.originalDate)}` : ""}</div>
                      </div>
                      {st === "done" || st === "minimum" ? <span className="w-7 h-7 rounded-full bg-good grid place-items-center"><Check size={15} className="text-bg" strokeWidth={3} /></span>
                        : st === "missed" && !s.workout.optional ? <span className="w-7 h-7 rounded-full border-2 border-bad grid place-items-center"><XIcon size={14} className="text-bad" /></span>
                        : st === "excused" ? <span className="text-[10px] text-muted font-semibold">EXCUSED</span> : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Screen>
  );
}
