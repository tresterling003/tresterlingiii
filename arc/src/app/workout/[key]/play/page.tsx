import { notFound } from "next/navigation";
import { appCtx } from "@/lib/context";
import { db } from "@/lib/db";
import { findWorkout } from "@/lib/program-store";
import { loadHistory, prescribe, lastSession } from "@/lib/history";
import { minimumBlocks } from "@/lib/workout-server";
import { EXERCISE_MAP, personalNote } from "@/program/exercises";
import type { Exercise } from "@/program/types";
import { Player, type LoggedSet, type Rx } from "@/components/Player";
import { candidatesFor } from "@/program/swaps";

export const dynamic = "force-dynamic";

export default async function Play({ params, searchParams }: { params: { key: string }; searchParams: { min?: string; again?: string } }) {
  const c = await appCtx();
  if (!c.program) notFound();
  const found = findWorkout(c.program, params.key);
  if (!found) notFound();
  const minimum = searchParams.min === "1";
  const again = searchParams.again === "1";
  const blocks = minimum ? minimumBlocks(found.workout) : found.workout.blocks;
  const h = await loadHistory(c.user.id, c.user.settings);
  const inProg = c.logs.find((l) => l.workout_key === params.key && l.program_id === c.program!.id && l.status === "in_progress");
  const existingRows = inProg
    ? await db.query<{ block_id: string; set_index: number; exercise_id: string; weight_lb: string | null; reps: number | null; time_s: string | null; distance_m: string | null; rpe: string | null; is_pr: boolean }>(
        "select block_id, set_index, exercise_id, weight_lb, reps, time_s, distance_m, rpe, is_pr from set_logs where log_id = $1",
        [inProg.id],
      )
    : [];
  const existing: LoggedSet[] = existingRows.map((r) => ({
    blockId: r.block_id, setIndex: r.set_index, exerciseId: r.exercise_id,
    weight: r.weight_lb === null ? null : Number(r.weight_lb), reps: r.reps, timeS: r.time_s === null ? null : Number(r.time_s),
    distanceM: r.distance_m === null ? null : Number(r.distance_m), rpe: r.rpe === null ? null : Number(r.rpe), isPr: r.is_pr,
  }));

  const custom = await db.query<{ id: string; data: Exercise }>("select id, data from custom_exercises where user_id = $1", [c.user.id]);
  const exMap = new Map<string, Exercise>([...EXERCISE_MAP, ...custom.map((x) => [x.id, { ...x.data, id: x.id }] as [string, Exercise])]);
  const exercises: Record<string, Exercise> = {};
  const lastWeights: Record<string, number | null> = {};
  const swapOptions: Record<string, string[]> = {};
  for (const b of blocks) {
    const original = b.swappedFrom ?? b.exerciseId;
    swapOptions[b.id] = [...(exMap.get(b.exerciseId)?.alternatives ?? []), ...candidatesFor(original, exMap).map((x) => x.id)];
    for (const id of [b.exerciseId, original, ...swapOptions[b.id]]) {
      const e = exMap.get(id);
      if (e) exercises[id] = { ...e, personal: personalNote(e, c.user.profile.limits) };
      const ls = lastSession(h, id, inProg?.id).filter((s) => s.weight_lb);
      lastWeights[id] = ls.length ? Math.max(...ls.map((s) => s.weight_lb as number)) : null;
    }
  }
  const rx: Record<string, Rx> = {};
  for (const b of blocks) rx[b.id] = prescribe(b, h, inProg?.id);
  const phase = c.program.definition.phases.find((p) => p.key === found.week.phase);

  return (
    <Player wkey={params.key} workout={found.workout} blocks={blocks} rx={rx} exercises={exercises} existing={existing} accent={phase?.color ?? "#3AA0FF"} minimum={minimum} again={again} lastWeights={lastWeights} swapOptions={swapOptions} />
  );
}
