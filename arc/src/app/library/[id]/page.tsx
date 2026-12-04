import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, Section, TopBar } from "@/components/ui";
import { EXERCISE_MAP, personalNote } from "@/program/exercises";
import type { Exercise } from "@/program/types";
import { e1rm, fmtSet } from "@/lib/history";
import { fmtDate } from "@/lib/dates";
import { LineChart } from "@/components/Charts";

import { DemoPhotos } from "@/components/DemoPhotos";
import { demoFrames } from "@/program/demos";

export const dynamic = "force-dynamic";

export default async function ExercisePage({ params }: { params: { id: string } }) {
  const u = await pageUser();
  const custom = await db.one<{ data: Exercise }>("select data from custom_exercises where id = $1 and user_id = $2", [params.id, u.id]);
  const ex = EXERCISE_MAP.get(params.id) ?? custom?.data;
  if (!ex) notFound();
  const sets = await db.query<{ day: string; weight_lb: number | null; reps: number | null; time_s: number | null; distance_m: number | null; rpe: number | null; is_pr: boolean; log_id: string }>(
    "select created_at::date::text as day, weight_lb::float8, reps, time_s::float8, distance_m::float8, rpe::float8, is_pr, log_id from set_logs where user_id = $1 and exercise_id = $2 order by created_at desc limit 300",
    [u.id, params.id],
  );
  const sessions = new Map<string, typeof sets>();
  for (const s of sets) sessions.set(s.log_id, [...(sessions.get(s.log_id) ?? []), s]);
  const chart = ex.tracking === "weight_reps"
    ? [...sessions.values()].map((xs) => ({ x: xs[0].day, y: Math.max(...xs.filter((s) => s.weight_lb && s.reps).map((s) => e1rm(s.weight_lb!, s.reps!, s.rpe)), 0) })).filter((p) => p.y > 0).reverse()
    : [];
  const alts = ex.alternatives.map((a) => EXERCISE_MAP.get(a)).filter(Boolean) as Exercise[];
  return (
    <Screen>
      <TopBar back="/library" eyebrow={`${ex.category} · ${ex.difficulty}`} />
      <div className="px-5"><h1 className="display text-[48px]">{ex.name}</h1>
        <div className="flex flex-wrap gap-2 mt-3">{ex.muscles.map((m) => <span key={m} className="chip">{m}</span>)}</div>
        <div className="text-sm text-muted mt-2">Equipment: {ex.equipment.join(", ") || "—"}</div>
      </div>
      {personalNote(ex, u.profile.limits) && <Section><div className="card p-4 text-sm"><span className="text-volt font-semibold">For you: </span>{personalNote(ex, u.profile.limits)}</div></Section>}
      <Section title="Form cues"><ul className="card p-4 space-y-2 text-sm">{ex.cues.map((c, i) => <li key={i} className="flex gap-2"><span className="text-volt">•</span>{c}</li>)}</ul></Section>
      {ex.mistakes.length > 0 && <Section title="Common mistakes"><ul className="card p-4 space-y-2 text-sm">{ex.mistakes.map((c, i) => <li key={i} className="flex gap-2"><span className="text-bad">×</span>{c}</li>)}</ul></Section>}
      <Section title="Demo"><DemoPhotos exerciseId={ex.id} />{(ex.demo?.url || ex.demo?.source || !demoFrames(ex.id)) && <div className="card p-4 text-sm text-muted mt-2">{ex.demo?.url ? <a href={ex.demo.url} className="underline" target="_blank" rel="noreferrer">{ex.demo.source}</a> : <>{ex.demo?.source ?? "Demo not added yet"}. Official video links are only added once checked.</>}</div>}</Section>
      {alts.length > 0 && <Section title="Alternatives"><div className="flex flex-wrap gap-2">{alts.map((a) => <Link key={a.id} href={`/library/${a.id}`} className="chip !py-2">{a.name}</Link>)}</div></Section>}
      <Section title="Your history">
        {chart.length > 1 && <div className="card p-4 mb-3"><div className="eyebrow mb-2">Estimated max</div><LineChart data={chart} unit="lb" /></div>}
        <div className="card divide-y divide-line">
          {[...sessions.values()].slice(0, 20).map((xs, i) => (
            <div key={i} className="p-4"><div className="text-xs text-muted">{fmtDate(xs[0].day)}</div><div className="text-sm mt-1">{xs.slice().reverse().map((s) => fmtSet(s as any, ex.tracking) + (s.is_pr ? " ★" : "")).join(" · ")}</div></div>
          ))}
          {!sessions.size && <div className="p-4 text-sm text-muted">Not logged yet.</div>}
        </div>
      </Section>
    </Screen>
  );
}
