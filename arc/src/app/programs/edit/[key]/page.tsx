import { notFound } from "next/navigation";
import { appCtx } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, TopBar } from "@/components/ui";
import { WorkoutEditor } from "@/components/WorkoutEditor";
import { EXERCISES } from "@/program/exercises";
import { findWorkout } from "@/lib/program-store";

export const dynamic = "force-dynamic";

export default async function EditWorkout({ params }: { params: { key: string } }) {
  const c = await appCtx();
  if (!c.program) notFound();
  const f = findWorkout(c.program, params.key);
  if (!f) notFound();
  const custom = await db.query<{ id: string; data: any }>("select id, data from custom_exercises where user_id = $1", [c.user.id]);
  const exercises = [...EXERCISES.map((e) => ({ id: e.id, name: e.name, tracking: e.tracking })), ...custom.map((x) => ({ id: x.id, name: x.data.name, tracking: x.data.tracking }))].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Screen>
      <TopBar title="Edit workout" back={`/workout/${params.key}`} />
      <WorkoutEditor mode="edit" wkey={params.key} initialTitle={f.workout.title} initialBlocks={f.workout.blocks} exercises={exercises} />
    </Screen>
  );
}
