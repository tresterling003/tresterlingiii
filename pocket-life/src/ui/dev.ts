import type * as THREE from 'three';
import { checkWorld } from '../sim/save';
import type { Stage } from '../view/stage';

/** Developer panel, toggled with F2: frame statistics plus the raw record and history of any entity. */
export class DevPanel {
  private box = document.createElement('div');
  private stats = document.createElement('pre');
  private find = document.createElement('input');
  private record = document.createElement('pre');
  private frames: number[] = [];
  private simMs = 0;
  private next = 0;

  constructor(private stage: Stage, private renderer: THREE.WebGLRenderer) {
    this.box.className = 'dev';
    this.box.hidden = true;
    this.find.placeholder = 'entity id or name';
    this.find.addEventListener('input', () => this.inspect());
    this.box.append(this.stats, this.find, this.record);
    document.body.append(this.box);
    addEventListener('keydown', (e) => { if (e.key === 'F2') { e.preventDefault(); this.box.hidden = !this.box.hidden; if (!this.box.hidden && stage.selected) { this.find.value = stage.selected; this.inspect(); } } });
  }
  private inspect(): void {
    const w = this.stage.world, q = this.find.value.trim().toLowerCase();
    const e = q ? w.entities.get(q) ?? [...w.entities.values()].find((x) => x.name?.toLowerCase().includes(q)) : undefined;
    this.record.textContent = e ? JSON.stringify({ ...e, history: w.historyOf(e.id) }, null, 1) : q ? 'No match' : '';
  }
  frame(dt: number, simMs: number): void {
    this.frames.push(dt);
    if (this.frames.length > 90) this.frames.shift();
    this.simMs += (simMs - this.simMs) * 0.1;
    if (this.box.hidden || performance.now() < this.next) return;
    this.next = performance.now() + 500;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length, i = this.renderer.info, w = this.stage.world, bad = checkWorld(w);
    this.stats.textContent = `${(1 / avg).toFixed(0)} fps  worst ${(Math.max(...this.frames) * 1000).toFixed(1)} ms  sim ${this.simMs.toFixed(2)} ms\n${i.render.calls} draws  ${(i.render.triangles / 1000).toFixed(0)}k triangles\n${w.entities.size} entities  ${w.history.length} events  world ${bad.length ? bad[0] : 'healthy'}\nseed ${w.seed}  scale 1:${(1 / this.stage.place.scale).toFixed(0)}`;
    if (document.activeElement !== this.find) this.inspect();
  }
}
