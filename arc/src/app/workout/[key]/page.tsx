import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { appCtx } from "@/lib/context";
import { Section, Stat } from "@/components/ui";
import { findWorkout } from "@/lib/program-store";
import { loadHistory, prescribe } from "@/lib/history";
import { EXERCISE_MAP } from "@/program/exercises";
import { WorkoutActions } from "@/components/WorkoutActions";
import { addDays, fmtDate } from "@/lib/dates";
import { TYPE_LABEL } from "@/components/ui";

export const dynamic = "force-dynamic";

function setsLabel(b: { sets: number; reps?: number | string; durationS?: number; distanceM?: number; perSide?: boolean }, repsLabel: string) {
  const per = b.perSide ? " /side" : "";
  if (b.distanceM) return `${b.sets > 1 ? b.sets + " × " : ""}${b.distanceM >= 1000 ? b.distanceM / 1000 + " km" : b.distanceM + " m"}`;
  if (b.durationS) return `${b.sets > 1 ? b.sets + " × " : ""}${b.durationS >= 120 ? Math.round(b.durationS / 60) + " min" : b.durationS + " s"}`;
  return `${b.sets} × ${repsLabel || "—"}${per}`;
}

export default async function WorkoutPage({ params }: { params: { key: string } }) {
  const c = await appCtx();
  if (!c.program) notFound();
  const found = findWorkout(c.program, params.key);
  if (!found) notFound();
  const { week, workout } = found;
  const s = c.sched.find((x) => x.key === workout.key)!;
  const phase = c.program.definition.phases.find((p) => p.key === week.phase);
  const accent = phase?.color ?? "#3AA0FF";
  const h = await loadHistory(c.user.id, c.user.settings);
  const log = c.logs.filter((l) => l.workout_key === workout.key && l.program_id === c.program!.id && l.status !== "skipped").pop();
  const status = log?.status === "completed" ? "completed" : log?.status === "in_progress" ? "in_progress" : "new";
  const totalSets = workout.blocks.reduce((n, b) => n + b.sets, 0);

  return (
    <main className="mx-auto max-w-md min-h-dvh pb-48">
      <div className="relative overflow-hidden stripes" style={{ background: `linear-gradient(170deg, ${accent} 0%, ${accent}B3 55%, #0A0A0B 100%)` }}>
        <div className="safe-t px-5 pb-8">
          <div className="flex justify-between items-center">
            <Link href="/" className="inline-flex items-center text-black/70 text-sm font-semibold -ml-1"><ChevronLeft size={20} /> Today</Link>
            <Link href={`/programs/edit/${workout.key}`} className="text-black/70 text-sm font-semibold">Edit</Link>
          </div>
          <div className="mt-6 text-black/70 text-xs font-bold uppercase tracking-widest">{phase?.name} · Week {week.n} · {fmtDate(s.date)}</div>
          <h1 className="display text-[58px] text-black mt-2">{workout.title}</h1>
          <p className="text-black/80 mt-2 font-medium">{workout.objective}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="chip !bg-black/80">{TYPE_LABEL[workout.type]}</span>
            {workout.location && <span className="chip !bg-black/80">{workout.location}</span>}
            {workout.optional && <span className="chip !bg-black/80">Optional</span>}
          </div>
        </div>
      </div>

      <div className="px-5 -mt-1">
        <div className="card px-4 py-5 grid grid-cols-3">
          <Stat value={workout.durationMin} label="Minutes" />
          <Stat value={workout.blocks.length} label="Exercises" />
          <Stat value={totalSets} label="Sets" />
        </div>
      </div>

      {workout.challenge && (
        <Section title="Challenge">
          <div className="card p-4 border-l-4" style={{ borderLeftColor: "#FF5A1F" }}><p className="font-semibold">{workout.challenge}</p></div>
        </Section>
      )}

      <Section title="Warm-up">
        <ol className="card p-4 space-y-2 text-sm">
          {workout.warmup.map((w, i) => (<li key={i} className="flex gap-3"><span className="text-faint w-4">{i + 1}</span><span>{w}</span></li>))}
        </ol>
      </Section>

      <Section title="Workout">
        <div className="card divide-y divide-line">
          {workout.blocks.map((b) => {
            const ex = EXERCISE_MAP.get(b.exerciseId);
            const rx = prescribe(b, h);
            return (
              <Link key={b.id} href={`/library/${b.exerciseId}`} className="flex gap-3 p-4 pressable">
                <div className="w-10 shrink-0">
                  <div className="num text-2xl" style={{ color: b.group ? accent : "#F5F5F2" }}>{b.label ?? b.id.toUpperCase()}</div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{ex?.name ?? b.exerciseId}</div>
                  {b.swappedFrom && <div className="text-xs text-volt mt-0.5">Swapped in for {EXERCISE_MAP.get(b.swappedFrom)?.name ?? b.swappedFrom}</div>}
                  <div className="text-sm text-muted mt-0.5">{setsLabel(b, rx.repsLabel)}{b.restS ? ` · rest ${b.restS >= 60 ? Math.round(b.restS / 6) / 10 + " min" : b.restS + " s"}` : ""}{b.rir !== undefined ? ` · ${b.rir} RIR` : ""}</div>
                  {b.note && <div className="text-xs text-faint mt-1">{b.note}</div>}
                  {rx.last && <div className="text-xs text-muted mt-1">Last: {rx.last}</div>}
                </div>
                <div className="text-right shrink-0">
                  <div className="num text-xl">{rx.target}</div>
                  {rx.detail && <div className="text-[10px] text-faint max-w-[110px] leading-tight mt-0.5">{rx.detail}</div>}
                </div>
              </Link>
            );
          })}
        </div>
        {workout.blocks.some((b) => b.group) && <p className="text-xs text-muted mt-2">Colored letters are supersets: alternate them, rest after the pair.</p>}
        <Link href="/coach" className="text-xs text-muted mt-2 inline-block underline underline-offset-2">Missing equipment? Ask the coach to swap an exercise</Link>
      </Section>

      <Section title="Cooldown">
        <ol className="card p-4 space-y-2 text-sm">
          {workout.cooldown.map((w, i) => (<li key={i} className="flex gap-3"><span className="text-faint w-4">{i + 1}</span><span>{w}</span></li>))}
        </ol>
      </Section>

      {(workout.notes?.length || workout.progression) && (
        <Section title="Coach notes">
          <div className="card p-4 space-y-2 text-sm text-muted">
            {workout.notes?.map((n, i) => <p key={i}>{n}</p>)}
            {workout.progression && <p><span className="text-ink font-semibold">Progression: </span>{workout.progression}</p>}
          </div>
        </Section>
      )}

      <WorkoutActions wkey={workout.key} status={status} logId={log?.id} accent={accent} tomorrowDefault={addDays(c.today, 1)} canSkip={s.date <= c.today && !workout.optional} />
    </main>
  );
}
