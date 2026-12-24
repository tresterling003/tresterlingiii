import type { PuzzleEngine } from './engine';
import { routes } from './solver';
import type { Action } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard';
/** Hints for one whole escape, not per puzzle. */
export const BUDGET: Record<Difficulty, number> = { easy: 5, medium: 3, hard: 0 };
export interface Hint { action: Action; text: string; again: boolean; left: number }

/**
 * Hints that are worth spending. Each one is worked out from what this player has really done, names the next
 * thing to do on the way out they are closest to, and says where it is. Asking again about the same step is
 * free and gives the full answer, so one hint always buys one solved step.
 */
export class Hints {
  used = 0;
  /** Steps already paid for. */
  paid = new Set<string>();
  constructor(private engine: PuzzleEngine, public budget = BUDGET.medium) {}
  get left() { return Math.max(0, this.budget - this.used); }
  /** The step this player should do next, on the shortest way out. */
  target(): Action | null {
    const e = this.engine; if (e.has(e.data.goal)) return null;
    for (const know of [true, false]) {
      const best = routes(e.data, e.facts, e.done, know).filter(r => r.solvable && r.plan.length && (!r.end.secret || r.plan.length === 1)).sort((a, b) => a.plan.length - b.plan.length)[0];
      if (best) return best.plan[0];
    }
    return null;
  }
  /** null: nothing left to hint at. 'empty': the budget is spent. Neither costs anything. */
  next(): Hint | 'empty' | null {
    const a = this.target(); if (!a) return null;
    const again = this.paid.has(a.id);
    if (!again) { if (!this.left) return 'empty'; this.used++; this.paid.add(a.id); }
    return { action: a, text: a.hints[again ? 2 : 1], again, left: this.left };
  }
}

/** Where something is, in the words you would use standing next to the player. Angles in radians, yaw 0 looks along -z. */
export function whereabouts(eye: { x: number; y: number; z: number }, yaw: number, at: { x: number; y: number; z: number }): string {
  const dx = at.x - eye.x, dz = at.z - eye.z, d = Math.hypot(dx, dz);
  let a = Math.atan2(-dx, -dz) - yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); // + is left
  const deg = Math.abs(a) * 180 / Math.PI, side = a > 0 ? 'left' : 'right';
  const way = deg < 25 ? 'Straight ahead' : deg < 65 ? `Ahead and to your ${side}` : deg < 115 ? `To your ${side}` : deg < 155 ? `Behind you, to the ${side}` : 'Right behind you';
  const steps = Math.max(1, Math.round(d / 0.75)), far = d < 1.1 ? 'within reach' : `${steps} steps away`;
  const h = at.y < 0.45 ? ', low down' : at.y > 1.95 ? ', high up' : '';
  return `${way}, ${far}${h}.`;
}
