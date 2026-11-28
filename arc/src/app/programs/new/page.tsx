import { pageUser } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, TopBar } from "@/components/ui";
import { WorkoutEditor } from "@/components/WorkoutEditor";
import { EXERCISES } from "@/program/exercises";
import { todayIn } from "@/lib/dates";

export default async function NewWorkout() {
  const u = await pageUser();
  const custom = await db.query<{ id: string; data: any }>("select id, data from custom_exercises where user_id = $1", [u.id]);
  const exercises = [...EXERCISES.map((e) => ({ id: e.id, name: e.name, tracking: e.tracking })), ...custom.map((c) => ({ id: c.id, name: c.data.name, tracking: c.data.tracking }))].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Screen>
      <TopBar title="New workout" back="/programs" />
      <WorkoutEditor mode="new" initialTitle="" initialBlocks={[]} exercises={exercises} defaultDate={todayIn(u.timezone)} />
    </Screen>
  );
}
