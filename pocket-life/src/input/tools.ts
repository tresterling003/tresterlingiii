import { TALL, type Stage, type Spot } from '../view/stage';
import { TREE_SPECIES, type AnimalSpecies, type BuildingType, type Surface, type TreeSpecies, type WeatherType } from '../sim/types';
import { PLOTS, type Result } from '../sim/world';

export const TOOLS = ['look', 'land', 'pull', 'raise', 'dig', 'smooth', 'flatten', 'paint', 'plant', 'stone', 'clear', 'build', 'road', 'remove', 'person', 'animal', 'weather'] as const;
export type Tool = (typeof TOOLS)[number];
export type Species = TreeSpecies | 'mixed';
export const GROUPS = [
  { id: 'look', name: 'Look', icon: 'look', tools: ['look'] },
  { id: 'land', name: 'Land', icon: 'raise', tools: ['land', 'pull', 'raise', 'dig', 'smooth', 'flatten', 'paint'] },
  { id: 'nature', name: 'Nature', icon: 'plant', tools: ['plant', 'stone', 'clear'] },
  { id: 'build', name: 'Build', icon: 'build', tools: ['build', 'road', 'remove'] },
  { id: 'life', name: 'Life', icon: 'person', tools: ['person', 'animal'] },
  { id: 'weather', name: 'Weather', icon: 'weather', tools: ['weather'] },
] as const satisfies { id: string; name: string; icon: string; tools: readonly Tool[] }[];
export const groupOf = (t: Tool) => GROUPS.find((g) => (g.tools as readonly Tool[]).includes(t))!;

export const TOOL_INFO: Record<Tool, { name: string; hint: string; label: string }> = {
  look: { name: 'Look', hint: 'Turn the island, or pick someone to follow', label: '' },
  land: { name: 'New land', hint: 'Hold over the sea to raise new land', label: 'Raised new land' },
  pull: { name: 'Pull', hint: 'Grab the ground, then lift or push it', label: 'Pulled the land' },
  raise: { name: 'Raise', hint: 'Hold to build up hills', label: 'Raised the land' },
  dig: { name: 'Dig', hint: 'Hold to carve. Below sea level it fills with water', label: 'Dug into the land' },
  smooth: { name: 'Smooth', hint: 'Soften ridges and steps', label: 'Smoothed the land' },
  flatten: { name: 'Flatten', hint: 'Level everything to where you start', label: 'Flattened the land' },
  paint: { name: 'Paint', hint: 'Change what covers the ground', label: 'Changed the ground' },
  plant: { name: 'Plant', hint: 'Drag to scatter seedlings. They grow over six days', label: 'Planted trees' },
  stone: { name: 'Stones', hint: 'Drag to scatter boulders', label: 'Placed stones' },
  clear: { name: 'Clear', hint: 'Remove trees, stones and roads you laid', label: 'Cleared the ground' },
  build: { name: 'Buildings', hint: 'Press, slide into place, and let go to build', label: '' },
  road: { name: 'Road', hint: 'Drag along the ground to lay a road', label: '' },
  remove: { name: 'Remove', hint: 'Pick a building, person or animal to take away', label: '' },
  person: { name: 'People', hint: 'Tap the ground to welcome someone new', label: 'Welcomed newcomers' },
  animal: { name: 'Animals', hint: 'Tap or drag to add animals', label: 'Added animals' },
  weather: { name: 'Weather', hint: 'Choose the sky. It changes by itself again after a while', label: '' },
};
export const BUILDS: { id: BuildingType; name: string }[] = [
  { id: 'house', name: 'House' }, { id: 'flats', name: 'Flats' }, { id: 'cafe', name: 'Café' }, { id: 'grocery', name: 'Grocer' }, { id: 'hall', name: 'School' },
  { id: 'barn', name: 'Barn' }, { id: 'windmill', name: 'Windmill' }, { id: 'lighthouse', name: 'Lighthouse' }, { id: 'boathouse', name: 'Boathouse' },
  { id: 'statue', name: 'Statue' }, { id: 'balloon', name: 'Balloon' }, { id: 'ferris', name: 'Ferris wheel' }, { id: 'carousel', name: 'Carousel' }, { id: 'castle', name: 'Castle' },
];
export const BEASTS: { id: AnimalSpecies; name: string }[] = [
  { id: 'sheep', name: 'Sheep' }, { id: 'cow', name: 'Cow' }, { id: 'horse', name: 'Horse' }, { id: 'deer', name: 'Deer' }, { id: 'dog', name: 'Dog' }, { id: 'rabbit', name: 'Rabbit' }, { id: 'chicken', name: 'Chicken' }, { id: 'duck', name: 'Duck' },
];
export const SKIES: { id: WeatherType; name: string }[] = [{ id: 'clear', name: 'Clear' }, { id: 'cloudy', name: 'Cloudy' }, { id: 'rain', name: 'Rain' }, { id: 'storm', name: 'Storm' }, { id: 'snow', name: 'Snow' }, { id: 'fog', name: 'Fog' }];
/** Rewards you can set off whenever you like. */
export const TREATS = [{ id: 'party', name: 'Party' }, { id: 'fireworks', name: 'Fireworks' }, { id: 'rainbow', name: 'Rainbow' }] as const;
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
  building: BuildingType = 'house';
  animal: AnimalSpecies = 'sheep';
  /** Extra turn on top of facing the nearest road. */
  turn = 0;
  private last = new Map<string, Tool>();
  private track: [number, number][] = [];
  private latest: Spot | null = null;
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
  /** Tools that work by pressing on the ground. The rest pick things or act at once. */
  get usesGround() { return !['look', 'remove', 'weather'].includes(this.tool); }
  get usesBrush() { return this.usesGround && !['build', 'road', 'person', 'animal'].includes(this.tool); }
  get active() { return this.anchor !== null; }
  set(p: Partial<Pick<Toolbox, 'tool' | 'radius' | 'paint' | 'species' | 'building' | 'animal' | 'turn'>>): void {
    if (p.tool && p.tool !== this.tool) this.cancel();
    Object.assign(this, p);
    this.last.set(groupOf(this.tool).id, this.tool);
    this.radius = Math.min(28, Math.max(2, this.radius));
    this.onChange();
  }
  /** Open a group on whichever of its tools was used last. */
  open(group: string): void { const g = GROUPS.find((x) => x.id === group)!; this.set({ tool: this.last.get(g.id) ?? g.tools[0] }); }
  sky(type: WeatherType): void { this.stage.world.execute({ do: 'weather', type }); this.onUsed('weather'); this.onChange(); }
  treat(id: (typeof TREATS)[number]['id']): void { const r = this.stage.world.execute({ do: id }); if (!r.ok) this.onRefused(r.why); this.onChange(); }
  /** Buildings face the nearest road unless turned by hand. */
  private facing(x: number, z: number): number {
    let best = 26, ry = this.stage.place.yaw * -1;
    for (const r of this.stage.world.roads) for (let i = 0; i + 1 < r.points.length; i++) {
      const [ax, az] = r.points[i]!, [bx, bz] = r.points[i + 1]!, t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))), dx = ax + (bx - ax) * t - x, dz = az + (bz - az) * t - z, d = Math.hypot(dx, dz);
      if (d < best) { best = d; ry = Math.atan2(dx, dz); }
    }
    return ry + this.turn;
  }
  /** Show what would happen at this spot before anything is pressed. */
  preview(at: Spot | null): void {
    const s = this.stage;
    if (this.tool === 'build' && at) {
      const ry = this.facing(at.x, at.z), [w, d] = PLOTS[this.building];
      s.showPlan({ x: at.x, z: at.z, ry, w, d, h: TALL[this.building]! * 0.8, ok: !s.world.buildRefusal(this.building, at.x, at.z, ry) });
    } else s.showPlan(null);
    s.showTrack(this.tool === 'road' && this.track.length ? this.track : null);
    s.showBrush(at && this.usesGround && this.tool !== 'build' ? at : null, this.usesBrush ? this.radius : 1.6);
  }
  cycle(by: number): void { this.set({ tool: TOOLS[(TOOLS.indexOf(this.tool) + by + TOOLS.length) % TOOLS.length]! }); }

  begin(at: Spot): void {
    this.anchor = this.latest = at; this.track = [[at.x, at.z]];
    this.applied = 0; this.wait = 0; this.did = false; this.why = '';
    this.level = this.stage.world.terrain.heightAt(at.x, at.z);
    if (this.tool !== 'build' && this.tool !== 'road') this.stage.world.beginStroke(TOOL_INFO[this.tool].label, at.x, at.z);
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
    this.latest = at;
    const { x, z } = at;
    this.wait -= dt;
    switch (this.tool) {
      case 'land': this.note(w.execute({ do: 'sculpt', mode: 'land', x, z, radius: Math.max(5, radius), amount: dt * (3 + radius * 0.35) })); break;
      case 'road': { const l = this.track[this.track.length - 1]!; if (Math.hypot(x - l[0], z - l[1]) > 2) this.track.push([x, z]); break; }
      case 'person': if (this.wait <= 0) { this.wait = 0.7; this.note(w.execute({ do: 'person', x, z })); } break;
      case 'animal': if (this.wait <= 0) { this.wait = 0.3; const d = this.did ? 2.5 : 0, t = Math.random() * 6.28; this.note(w.execute({ do: 'animal', species: this.animal, x: x + Math.cos(t) * d, z: z + Math.sin(t) * d })); } break;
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
  end(): void { this.finish(true); }
  /** Let go without building anything, for example when a second finger lands. */
  cancel(): void { this.finish(false); }
  private finish(commit: boolean): void {
    if (!this.anchor) return;
    const at = this.latest!, w = this.stage.world;
    // A tap can be over before the next frame, so make sure it still counts.
    if (commit && !this.did && !this.why && ['plant', 'stone', 'person', 'animal'].includes(this.tool)) this.update(at, 0, 0.001);
    this.anchor = null;
    if (commit && this.tool === 'build') this.note(w.execute({ do: 'build', type: this.building, x: at.x, z: at.z, ry: this.facing(at.x, at.z) }));
    else if (commit && this.tool === 'road') this.note(w.execute({ do: 'road', points: this.track }));
    else w.endStroke();
    this.track = [];
    if (commit && !this.did && this.why) this.onRefused(this.why);
    this.onChange();
  }
}
