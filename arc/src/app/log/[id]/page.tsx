import { notFound } from "next/navigation";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { appCtx } from "@/lib/context";
import { db } from "@/lib/db";
import { Ring, Section, Stat } from "@/components/ui";
import { EXERCISE_MAP } from "@/program/exercises";
import { fmtSet, fmtTime } from "@/lib/history";
import { ACHIEVEMENTS } from "@/lib/achievements";
import { fmtDate } from "@/lib/dates";
import { findWorkout } from "@/lib/program-store";

export const dynamic = "force-dynamic";

export default async function LogPage({ params, searchParams }: { params: { id: string }; searchParams: { fresh?: string } }) {
  const c = await appCtx();
  if (!/^[0-9a-f-]{36}$/.test(params.id)) notFound();
  const log = await db.one<{ id: string; title: string; workout_key: string; status: string; scheduled_date: string; completed_at: string | null; duration_s: number | null; session_rpe: number | null; notes: string | null; summary: any; minimum: boolean; program_id: string | null }>(
    "select id, title, workout_key, status, scheduled_date::text, completed_at::text, duration_s, session_rpe, notes, summary, minimum, program_id from workout_logs where id = $1 and user_id = $2",
    [params.id, c.user.id],
  );
  if (!log) notFound();
  const sets = await db.query<{ block_id: string; set_index: number; exercise_id: string; weight_lb: number | null; reps: number | null; time_s: number | null; distance_m: number | null; is_pr: boolean; rpe: number | null; log_id: string; created_at: string }>(
    "select block_id, set_index, exercise_id, weight_lb::float8, reps, time_s::float8, distance_m::float8, is_pr, rpe::float8, log_id, created_at::text from set_logs where log_id = $1 order by created_at",
    [log.id],
  );
  const newAch = log.completed_at
    ? await db.query<{ key: string }>("select key from achievements where user_id = $1 and earned_at >= $2::timestamptz - interval '1 minute'", [c.user.id, log.completed_at])
    : [];
  const s = log.summary ?? {};
  const grouped = new Map<string, typeof sets>();
  for (const x of sets) grouped.set(x.exercise_id, [...(grouped.get(x.exercise_id) ?? []), x]);
  const prs = sets.filter((x) => x.is_pr);
  const wk = c.program && log.program_id === c.program.id ? findWorkout(c.program, log.workout_key.split(":")[0]) : null;
  const accent = wk ? c.program!.definition.phases.find((p) => p.key === wk.week.phase)?.color ?? "#D4FF3A" : "#D4FF3A";

  return (
    <main className="mx-auto max-w-md min-h-dvh pb-16">
      <div className="safe-t px-5 pb-6 stripes" style={{ background: `linear-gradient(170deg, ${accent} 0%, #0A0A0B 100%)` }}>
        <div className="flex justify-between items-center text-black/70 text-sm font-semibold pt-1">
          <Link href="/">Done</Link>
          <span>{fmtDate(log.scheduled_date)}</span>
        </div>
        <div className="mt-6 text-black/70 text-xs font-bold uppercase tracking-widest">{searchParams.fresh ? "Workout complete" : "Session"}{log.minimum ? " · 10-min minimum" : ""}</div>
        <h1 className="display text-[56px] text-black mt-1">{log.title}</h1>
      </div>

      <div className="px-5 -mt-2">
        <div className="card px-3 py-6 grid grid-cols-3 items-center">
          <Stat value={fmtTime(log.duration_s)} label="Duration" small />
          <div className="grid place-items-center">
            <Ring value={s.completion ?? 1} size={104} color={accent}>
              <div className="num text-[30px]">{Math.round((s.completion ?? 1) * 100)}%</div>
              <div className="eyebrow !text-[9px]">Target</div>
            </Ring>
          </div>
          <Stat value={log.session_rpe ?? "–"} label="Session RPE" small />
        </div>
      </div>

      {(s.volume ?? 0) > 0 && (
        <div className="px-5 mt-4">
          <div className="card p-5 flex items-end justify-between">
            <div><div className="eyebrow">Total volume</div><div className="text-xs text-muted mt-1">{grouped.size} movements</div></div>
            <div className="num text-5xl">{Number(s.volume).toLocaleString()}<span className="text-xl ml-1">lb</span></div>
          </div>
        </div>
      )}

      {(prs.length > 0 || newAch.length > 0) && (
        <Section title="Records">
          <div className="space-y-2">
            {prs.map((p, i) => (
              <div key={i} className="card p-4 flex items-center gap-3 pop" style={{ animationDelay: `${i * 120}ms` }}>
                <Trophy className="text-volt" />
                <div><div className="font-bold">New PR · {EXERCISE_MAP.get(p.exercise_id)?.name}</div><div className="text-sm text-muted">{fmtSet(p as any, EXERCISE_MAP.get(p.exercise_id)?.tracking ?? "weight_reps")}{p.distance_m ? ` · ${p.distance_m} m` : ""}</div></div>
              </div>
            ))}
            {newAch.map((a) => (
              <div key={a.key} className="card p-4 flex items-center gap-3 pop border border-volt/40">
                <div className="w-10 h-10 rounded-xl bg-volt text-bg grid place-items-center num text-xl">★</div>
                <div><div className="font-bold">{ACHIEVEMENTS[a.key]?.title}</div><div className="text-sm text-muted">{ACHIEVEMENTS[a.key]?.detail}</div></div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Movements">
        <div className="card divide-y divide-line">
          {[...grouped.entries()].map(([id, xs]) => {
            const ex = EXERCISE_MAP.get(id);
            return (
              <Link href={`/library/${id}`} key={id} className="block p-4 pressable">
                <div className="font-semibold">{ex?.name ?? id}</div>
                <div className="text-sm text-muted mt-1">{xs.map((x) => fmtSet(x as any, ex?.tracking ?? "weight_reps") + (x.is_pr ? " ★" : "")).join(" · ")}</div>
              </Link>
            );
          })}
          {!sets.length && <div className="p-4 text-muted text-sm">No sets logged.</div>}
        </div>
      </Section>

      {log.notes && (
        <Section title="Notes"><div className="card p-4 text-sm">{log.notes}</div></Section>
      )}
      <div className="px-5 mt-8"><Link href="/" className="btn btn-primary w-full py-4 text-lg">Back to Today</Link></div>
    </main>
  );
}
