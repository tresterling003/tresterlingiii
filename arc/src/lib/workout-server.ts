import "server-only";
import type { Block, Workout } from "@/program/types";
import { EXERCISE_MAP } from "@/program/exercises";

/** The 10-minute minimum version of a workout: first block (or superset), max 2 sets, efforts capped at 10 min. */
export function minimumBlocks(w: Workout): Block[] {
  const first = w.blocks[0];
  if (!first) return [];
  const group = first.group ? w.blocks.filter((b) => b.group === first.group) : [first];
  return group.map((b) => ({
    ...b,
    sets: Math.min(2, b.sets),
    durationS: b.durationS ? Math.min(600, b.durationS) : b.durationS,
    distanceM: b.distanceM && b.distanceM > 1609 ? 1609 : b.distanceM,
    note: (b.note ? b.note + " " : "") + "(10-minute minimum)",
  }));
}

export function plannedSets(blocks: Block[]) {
  return blocks.reduce((n, b) => n + b.sets, 0);
}

export function isUpper(exId: string) {
  return EXERCISE_MAP.get(exId)?.category === "upper";
}
