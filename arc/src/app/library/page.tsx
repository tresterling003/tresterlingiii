import { pageUser } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, TopBar } from "@/components/ui";
import { EXERCISES } from "@/program/exercises";
import { LibrarySearch } from "@/components/LibrarySearch";
import { CustomExerciseForm } from "@/components/CustomExerciseForm";

export default async function Library() {
  const u = await pageUser();
  const custom = await db.query<{ id: string; data: any }>("select id, data from custom_exercises where user_id = $1", [u.id]);
  const all = [...EXERCISES.map((e) => ({ id: e.id, name: e.name, category: e.category, muscles: e.muscles, equipment: e.equipment, difficulty: e.difficulty })),
    ...custom.map((c) => ({ id: c.id, name: c.data.name, category: c.data.category, muscles: c.data.muscles ?? [], equipment: c.data.equipment ?? [], difficulty: "custom", custom: true }))]
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Screen>
      <TopBar title="Library" back="/more" eyebrow={`${all.length} exercises`} />
      <LibrarySearch exercises={all} />
      <div className="px-5 mt-4"><CustomExerciseForm /></div>
    </Screen>
  );
}
