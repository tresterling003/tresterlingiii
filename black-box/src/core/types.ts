/** A fact is a string such as "open:safe", "have:key" or "know:order". The set of facts IS the puzzle state. */
export type Fact = string;

export interface Action {
  id: string;
  /** What the player does, for the solution viewer. */
  label: string;
  /** Hard requirements. The running game refuses the action without these. */
  requires: Fact[];
  /** What a player must have learned to do this by reasoning. The game never blocks on it (lucky or
   *  returning players may skip ahead), but the solver insists on it, so every case is fair. */
  knows?: Fact[];
  adds: Fact[];
  consumes?: Fact[];
  /** Subtle, directional, explicit. */
  hints: [string, string, string];
  /** Id of the thing in the room this happens at, so a hint can point to it. */
  at?: string;
  /** Finishing this action ends the run by this route. */
  route?: string;
  /** A way out that hints never mention until the player has found it. */
  secret?: boolean;
}

/** What the engine and the solver need to know about a room. */
export interface Puzzle { id: string; seed: string | null; title: string; actions: Action[]; goal: Fact }

export type SymbolId = 'tree' | 'moon' | 'bird' | 'eye' | 'ship' | 'key';
export type ContainerId = 'drawer' | 'suitcase' | 'safe';
export type ItemId = 'key' | 'uv' | 'photo' | 'message' | 'keycard' | 'cassette' | 'photo2';
export type PaintingSpot = 'southWall' | 'desk' | 'corridor' | 'bathroom';

export interface CaseData extends Puzzle {
  format: 1;
  id: string;
  seed: string | null;
  title: string;
  /** Reservation time, 12 hour clock. */
  time: { hour: number; minute: number; pm: boolean };
  /** Symbols in the order the mirror shows them. */
  order: SymbolId[];
  numbers: Partial<Record<SymbolId, number>>;
  /** Which painting hangs where. */
  paintings: Record<PaintingSpot, SymbolId>;
  /** Derived from order + numbers. Never authored separately. */
  code: string;
  contents: Record<ContainerId, ItemId[]>;
  text: { note: string; message: string; guest: string };
  actions: Action[];
  goal: Fact;
}

export const timeText = (t: CaseData['time']) =>
  `${t.hour}:${String(t.minute).padStart(2, '0')} ${t.pm ? 'PM' : 'AM'}`;
export const clockMinutes = (t: CaseData['time']) => (t.hour % 12 + (t.pm ? 12 : 0)) * 60 + t.minute;
