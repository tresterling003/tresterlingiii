import { buildArcSeason } from "../src/program/arc-season";
import { EXERCISE_MAP } from "../src/program/exercises";

const p = buildArcSeason();
let errors = 0;
const keys = new Set<string>();
let workouts = 0;
for (const w of p.weeks) {
  const days = new Set<number>();
  for (const wo of w.workouts) {
    workouts++;
    if (keys.has(wo.key)) { console.error("dup key", wo.key); errors++; }
    keys.add(wo.key);
    if (days.has(wo.day)) { console.error("two workouts same day", wo.key); errors++; }
    days.add(wo.day);
    if (!wo.key.startsWith(`w${String(w.n).padStart(2, "0")}d${wo.day}`)) { console.error("key/day mismatch", wo.key, wo.day); errors++; }
    const ids = new Set<string>();
    for (const b of wo.blocks) {
      if (!EXERCISE_MAP.has(b.exerciseId)) { console.error("unknown exercise", b.exerciseId, wo.key); errors++; }
      if (ids.has(b.id)) { console.error("dup block id", b.id, wo.key); errors++; }
      ids.add(b.id);
      if (b.sets < 1) { console.error("bad sets", wo.key, b.id); errors++; }
    }
  }
}
console.log(`weeks ${p.weeks.length}, workouts ${workouts}, errors ${errors}`);
if (errors) process.exit(1);
