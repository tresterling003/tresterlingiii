// Undo / redo of building actions (last 30). Each entry records block changes, prop changes
// and the money spent, so undo refunds exactly what the action cost.

export interface PropChange {
  /** 'add' = the action placed this prop; 'remove' = the action removed it. */
  op: 'add' | 'remove';
  prop: { id: number; type: string; x: number; y: number; z: number; rot: number };
}

export interface HistoryEntry {
  label: string;
  /** x, y, z, old, new  (repeated) */
  blocks: number[];
  props: PropChange[];
  cost: number;
}

export interface HistoryTarget {
  setBlockRaw(x: number, y: number, z: number, b: number): void;
  addPropRaw(p: PropChange['prop']): void;
  removePropRaw(id: number): void;
  addMoney(delta: number): boolean;
  afterChange(): void;
}

const MAX = 30;

export class History {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  push(e: HistoryEntry): void {
    if (e.blocks.length === 0 && e.props.length === 0) return;
    this.undoStack.push(e);
    if (this.undoStack.length > MAX) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(t: HistoryTarget): HistoryEntry | null {
    const e = this.undoStack.pop();
    if (!e) return null;
    const b = e.blocks;
    for (let i = b.length - 5; i >= 0; i -= 5) t.setBlockRaw(b[i], b[i + 1], b[i + 2], b[i + 3]);
    for (let i = e.props.length - 1; i >= 0; i--) {
      const pc = e.props[i];
      if (pc.op === 'add') t.removePropRaw(pc.prop.id);
      else t.addPropRaw(pc.prop);
    }
    t.addMoney(e.cost);
    t.afterChange();
    this.redoStack.push(e);
    return e;
  }

  redo(t: HistoryTarget): HistoryEntry | null | 'poor' {
    const e = this.redoStack[this.redoStack.length - 1];
    if (!e) return null;
    if (!t.addMoney(-e.cost)) return 'poor';
    this.redoStack.pop();
    const b = e.blocks;
    for (let i = 0; i < b.length; i += 5) t.setBlockRaw(b[i], b[i + 1], b[i + 2], b[i + 4]);
    for (const pc of e.props) {
      if (pc.op === 'add') t.addPropRaw(pc.prop);
      else t.removePropRaw(pc.prop.id);
    }
    t.afterChange();
    this.undoStack.push(e);
    return e;
  }

  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }
}
