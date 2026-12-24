import type { Action, CaseData, Fact } from './types';

export type EngineListener = (action: Action, silent: boolean) => void;

/** Runs a case. Knows nothing about rendering, controllers or headsets. */
export class PuzzleEngine {
  readonly facts = new Set<Fact>();
  readonly done = new Set<string>();
  private listeners: EngineListener[] = [];
  constructor(readonly data: CaseData) {}

  on(fn: EngineListener) { this.listeners.push(fn); }
  has(f: Fact) { return this.facts.has(f); }
  action(id: string) {
    const a = this.data.actions.find(x => x.id === id);
    if (!a) throw new Error(`Unknown action ${id}`);
    return a;
  }
  can(id: string) { return !this.done.has(id) && this.action(id).requires.every(f => this.facts.has(f)); }

  /** Attempts an action. Returns false, changing nothing, when requirements are missing or it already happened. */
  perform(id: string): boolean {
    if (!this.can(id)) return false;
    const a = this.action(id);
    this.done.add(id);
    a.consumes?.forEach(f => this.facts.delete(f));
    a.adds.forEach(f => this.facts.add(f));
    this.listeners.forEach(l => l(a, false));
    return true;
  }

  /** Restores a save by replaying completed actions, so facts can never disagree with the case rules. */
  restore(done: string[]) {
    const pending = new Set(done.filter(id => this.data.actions.some(a => a.id === id)));
    for (let progress = true; progress;) {
      progress = false;
      for (const id of pending) {
        if (!this.can(id)) continue;
        const a = this.action(id);
        this.done.add(id); pending.delete(id); progress = true;
        a.consumes?.forEach(f => this.facts.delete(f));
        a.adds.forEach(f => this.facts.add(f));
        this.listeners.forEach(l => l(a, true));
      }
    }
  }
}
