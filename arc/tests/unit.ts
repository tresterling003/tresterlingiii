import { buildArcSeason } from "../src/program/arc-season";
import { buildTemplate, planTemplate, TEMPLATES } from "../src/program/templates";
import { EXERCISE_MAP } from "../src/program/exercises";
import { programSchema } from "../src/program/schema";
import type { ProgramDefinition } from "../src/program/types";

let errors = 0;
const fail = (...m: unknown[]) => { console.error(...m); errors++; };

function check(p: ProgramDefinition, label: string) {
  const keys = new Set<string>();
  let workouts = 0;
  if (!programSchema.safeParse(p).success) fail(label, "schema", programSchema.safeParse(p).error?.issues[0]);
  for (const w of p.weeks) {
    if (!p.phases.some((ph) => w.n >= ph.weeks[0] && w.n <= ph.weeks[1])) fail(label, "week without phase", w.n);
    const days = new Set<number>();
    for (const wo of w.workouts) {
      workouts++;
      if (keys.has(wo.key)) fail(label, "dup key", wo.key);
      keys.add(wo.key);
      if (days.has(wo.day)) fail(label, "two workouts same day", wo.key);
      days.add(wo.day);
      if (!wo.key.startsWith(`w${String(w.n).padStart(2, "0")}d${wo.day}`)) fail(label, "key/day mismatch", wo.key);
      const ids = new Set<string>();
      for (const b of wo.blocks) {
        if (!EXERCISE_MAP.has(b.exerciseId)) fail(label, "unknown exercise", b.exerciseId, wo.key);
        if (ids.has(b.id)) fail(label, "dup block id", b.id, wo.key);
        ids.add(b.id);
        if (b.sets < 1) fail(label, "bad sets", wo.key, b.id);
      }
    }
  }
  return workouts;
}

const season = buildArcSeason();
console.log(`ARC season: ${season.weeks.length} weeks, ${check(season, "season")} workouts`);
for (const t of TEMPLATES.filter((x) => x.id !== "arc-season")) {
  for (let w = t.minWeeks; w <= t.maxWeeks; w++) {
    for (const dow of [0, 2, 5, 6]) {
      const ev = t.eventLabel ? new Date(Date.UTC(2027, 4, 3 + dow)).toISOString().slice(0, 10) : undefined; // May 3 2027 is a Monday
      const p = buildTemplate(t.id, w, ev);
      if (p.weeks.length !== w) fail(t.id, "length", p.weeks.length, w);
      check(p, `${t.id}/${w}w/dow${dow}`);
      if (ev) {
        const last = p.weeks[p.weeks.length - 1];
        if (!last.workouts.some((x) => x.day === dow && (x.type === "race" || x.title === "BEACH DAY"))) fail(t.id, w, "event not on its day", dow);
      }
    }
  }
  const p = buildTemplate(t.id, t.defaultWeeks);
  console.log(`${t.name}: ${t.minWeeks}–${t.maxWeeks} weeks, default ${t.defaultWeeks}: ${check(p, t.id)} workouts`);
}
// planning
const today = "2026-11-30";
const short = planTemplate("athlete", today, { eventDate: "2027-01-09" });
if (short.ok) fail("too-short event should be refused");
const fit = planTemplate("athlete", today, { eventDate: "2027-03-20" });
if (!fit.ok || fit.weeks < 10 || fit.weeks > 20) fail("fit", fit);
const far = planTemplate("shred", today, { eventDate: "2027-12-18" });
if (!far.ok || far.weeks !== 16) fail("far", far);
console.log("plans:", short.message.slice(0, 60), "|", fit.ok && fit.message.slice(0, 40), "|", far.ok && far.message.slice(0, 60));
console.log(`errors ${errors}`);
if (errors) process.exit(1);

// Personalization: every program for very different people stays valid.
import { personalize } from "../src/program/personalize";
import { profileSchema, settingsFor, targetsFor } from "../src/lib/profile";
const people = [
  profileSchema.parse({ sex: "female", age: 30, heightIn: 65, weightLb: 145, goal: "pilates", experience: "new", limits: ["back", "pregnancy"], daysPerWeek: 3, sessionMin: 30, equipment: ["reformer", "dumbbells"] }),
  profileSchema.parse({ sex: "male", age: 40, heightIn: 70, weightLb: 210, goalWeightLb: 190, goal: "lean", experience: "returning", limits: ["knee", "shoulder"], daysPerWeek: 4, sessionMin: 45, equipment: ["dumbbells", "pullup", "bench"] }),
  profileSchema.parse({ sex: "na", goal: "hyrox", experience: "athlete", limits: [], daysPerWeek: 6, sessionMin: 75, equipment: ["gym", "sled", "skierg", "rower", "bike"] }),
  profileSchema.parse({ goal: "athletic", experience: "experienced", limits: ["wrist", "tailbone", "ankle"], daysPerWeek: 2, sessionMin: 20, equipment: [] }),
];
let pc = 0;
for (const p of people) {
  for (const t of TEMPLATES.filter((x) => x.id !== "arc-season")) {
    const def = personalize(buildTemplate(t.id, t.defaultWeeks, undefined, p.sex), p, "Test");
    check(def, `personalized ${t.id}/${p.goal}`);
    for (const w of def.weeks) {
      const req = w.workouts.filter((x) => !x.optional).length;
      if (w.type !== "race" && req > p.daysPerWeek) fail(t.id, p.goal, "too many required days", w.n, req);
    }
    pc++;
  }
  const s = settingsFor(p, "Test");
  if (!s.targets.calories || s.targets.proteinG < 80) fail("targets", p.goal, s.targets);
}
console.log(`personalized ${pc} program/person combos; e.g. ${JSON.stringify(targetsFor(people[1]))}`);
console.log(`errors after personalization ${errors}`);
if (errors) process.exit(1);
