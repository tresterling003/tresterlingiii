import type { PuzzleEngine } from './engine';
import { solve } from './solver';

/** Three-level hints. The solver works out the next useful step from the player's real state. */
export class Hints {
  used = 0;
  private step = '';
  private level = 0;
  constructor(private engine: PuzzleEngine) {}
  next(): { text: string; level: number; step: string } | null {
    const e = this.engine;
    const target = solve(e.data, e.facts, e.done).plan[0] ?? solve(e.data, e.facts, e.done, false).plan[0];
    if (!target) return null;
    this.level = target.id === this.step ? Math.min(3, this.level + 1) : 1;
    this.step = target.id;
    this.used++;
    return { text: target.hints[this.level - 1], level: this.level, step: target.id };
  }
}
