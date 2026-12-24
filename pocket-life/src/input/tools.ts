import type { Stage, Spot } from '../view/stage';
import { TREE_SPECIES, type Surface, type TreeSpecies } from '../sim/types';
import type { Result } from '../sim/world';

export const TOOLS = ['look', 'pull', 'raise', 'dig', 'smooth', 'flatten', 'paint', 'plant', 'stone', 'clear'] as const;
export type Tool = (typeof TOOLS)[number];
export type Species = TreeSpecies | 'mixed';

export const TOOL_INFO: Record<Tool, { name: string; hint: string; label: string }> = {
  look: { name: 'Look', hint: 'Turn the island, or pick someone to follow', label: '' },
  pull: { name: 'Pull', hint: 'Grab the ground, then lift or push it', label: 'Pulled the land' },
  raise: { name: 'Raise', hint: 'Hold to build up hills', label: 'Raised the land' },
  dig: { name: 'Dig', hint: 'Hold to carve. Below sea level it fills with water', label: 'Dug into the land' },
  smooth: { name: 'Smooth', hint: 'Soften ridges and steps', label: 'Smoothed the land' },
  flatten: { name: 'Flatten', hint: 'Level everything to where you start', label: 'Flattened the land' },
  paint: { name: 'Paint', hint: 'Change what covers the ground', label: 'Changed the ground' },
  plant: { name: 'Plant', hint: 'Drag to scatter seedlings. They grow over six days', label: 'Planted trees' },
  stone: { name: 'Stones', hint: 'Drag to scatter boulders', label: 'Placed stones' },
  clear: { name: 'Clear', hint: 'Remove trees and stones', label: 'Cleared trees and stones' },
};
export const PAINTS: { id: Surface; name: string; color: string }[] = [
  { id: 'grass', name: 'Grass', color: '#7aa446' }, { id: 'meadow', name: 'Meadow', color: '#aab54f' }, { id: 'sand', name: 'Sand', color: '#ecd9a6' },
  { id: 'soil', name: 'Soil', color: '#8c6544' }, { id: 'rock', name: 'Rock', color: '#8b8177' }, { id: 'snow', name: 'Snow', color: '#f1f4f5' }, { id: 'natural', name: 'As it was', color: 'linear-gradient(135deg,#7aa446 50%,#ecd9a6 50%)' },
];
export const SPECIES: { id: Species; name: string }[] = [
  { id: 'mixed', name: 'Mixed' }, { id: 'oak', name: 'Oak' }, { id: 'pine', name: 'Pine' }, { id: 'birch', name: 'Birch' },
  { id: 'blossom', name: 'Blossom' }, { id: 'palm', name: 'Palm' }, { id: 'bush', name: 'Bush' },
];

/** The active tool and its settings. One instance is shared by mouse, touch, controllers and hands. */
export class Toolbox {
  tool: Tool = 'look';
  radius = 8;
  paint: Surface = 'meadow';
  species: Species = 'mixed';
  onChange: () => void = () => {};
  onRefused: (why: string) => void = () => {};
  onUsed: (tool: Tool) => void = () => {};
  private anchor: Spot | null = null;
  private applied = 0;
  private wait = 0;
  private level = 0;
  private did = false;
  private why = '';

  constructor(private stage: Stage) {}
  get usesBrush() { return this.tool !== 'look'; }
  get active() { return this.anchor !== null; }
  set(p: Partial<Pick<Toolbox, 'tool' | 'radius' | 'paint' | 'species'>>): void {
    if (p.tool && p.tool !== this.tool) this.end();
    Object.assign(this, p);
    this.radius = Math.min(28, Math.max(2, this.radius));
    this.onChange();
  }
  cycle(by: number): void { this.set({ tool: TOOLS[(TOOLS.indexOf(this.tool) + by + TOOLS.length) % TOOLS.length]! }); }

  begin(at: Spot): void {
    this.anchor = at; this.applied = 0; this.wait = 0; this.did = false; this.why = '';
    this.level = this.stage.world.terrain.heightAt(at.x, at.z);
    this.stage.world.beginStroke(TOOL_INFO[this.tool].label, at.x, at.z);
  }
  /** `lift` is how far the hand has moved up since begin, in world metres. */
  update(at: Spot | null, lift: number, dt: number): void {
    const w = this.stage.world, a = this.anchor, radius = this.radius;
    if (!a) return;
    if (this.tool === 'pull') {
      const step = Math.max(-6, Math.min(6, lift - this.applied));
      if (Math.abs(step) > 0.02) { this.applied += step; this.note(w.execute({ do: 'sculpt', mode: 'raise', x: a.x, z: a.z, radius, amount: step })); }
      return;
    }
    if (!at) return;
    const { x, z } = at;
    this.wait -= dt;
    switch (this.tool) {
      case 'raise': this.note(w.execute({ do: 'sculpt', mode: 'raise', x, z, radius, amount: dt * (3 + radius * 0.55) })); break;
      case 'dig': this.note(w.execute({ do: 'sculpt', mode: 'lower', x, z, radius, amount: dt * (3 + radius * 0.55) })); break;
      case 'smooth': this.note(w.execute({ do: 'sculpt', mode: 'smooth', x, z, radius, amount: Math.min(1, dt * 14) })); break;
      case 'flatten': this.note(w.execute({ do: 'sculpt', mode: 'flatten', x, z, radius, amount: Math.min(1, dt * 7), level: this.level })); break;
      case 'paint': this.note(w.execute({ do: 'paint', x, z, radius, surface: this.paint })); break;
      case 'clear': { const r = w.execute({ do: 'clear', x, z, radius }); if (r.ok) this.note(r); break; }
      case 'plant': case 'stone': {
        // Timed, not once per frame, so slow and fast machines plant at the same rate.
        for (; this.wait <= 0; this.wait += 0.07) {
          // The first one lands exactly where you point; the rest scatter around it.
          const t = Math.random() * Math.PI * 2, d = this.did ? Math.sqrt(Math.random()) * radius : 0, px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d;
          this.note(w.execute(this.tool === 'stone' ? { do: 'rock', x: px, z: pz } : { do: 'plant', species: this.kindFor(px, pz), x: px, z: pz }));
        }
        break;
      }
    }
  }
  private kindFor(x: number, z: number): TreeSpecies {
    if (this.species !== 'mixed') return this.species;
    const h = this.stage.world.terrain.heightAt(x, z), r = Math.random();
    if (h < 1.5) return r < 0.8 ? 'palm' : 'bush';
    if (h > 9) return r < 0.85 ? 'pine' : 'bush';
    return TREE_SPECIES[r < 0.4 ? 0 : r < 0.6 ? 2 : r < 0.75 ? 1 : r < 0.87 ? 4 : 5]!;
  }
  private note(r: Result): void {
    if (r.ok) { this.did = true; this.onUsed(this.tool); } else this.why = r.why;
  }
  end(): void {
    if (!this.anchor) return;
    this.anchor = null;
    this.stage.world.endStroke();
    if (!this.did && this.why) this.onRefused(this.why);
    this.onChange();
  }
}
