import * as THREE from 'three';
import { SPEED_NAMES, formatDate, formatTime, type SpeedIndex } from '../sim/clock';
import type { Stage } from '../view/stage';
import { ICONS, svg } from '../ui/icons';
import { PAINTS, SPECIES, TOOLS, TOOL_INFO, type Toolbox } from './tools';

const W = 768, H = 640, WIDE = 0.27, TALL = (WIDE * H) / W;
interface Button { x: number; y: number; w: number; h: number; run: () => void }

/** A wooden board carried in the off hand. Touch it with the other hand or point at it and pull the trigger. */
export class Palette {
  readonly board = new THREE.Group();
  private canvas = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private face: THREE.Mesh;
  private dot: THREE.Mesh;
  private buttons: Button[] = [];
  private icons = new Map<string, HTMLImageElement>();
  private stale = true;
  private minute = -1;
  private hot = -1;
  message = '';
  onLeave: () => void = () => {};
  onRecentre: () => void = () => {};

  constructor(private stage: Stage, private tools: Toolbox) {
    this.canvas.width = W; this.canvas.height = H;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const r = 0.018, s = new THREE.Shape(), w = WIDE / 2 + 0.012, h = TALL / 2 + 0.012;
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    const wood = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), new THREE.MeshLambertMaterial({ color: '#8a6040' }));
    wood.position.z = -0.0115;
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, TALL), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.0035, 16), new THREE.MeshBasicMaterial({ color: '#c8553d', toneMapped: false }));
    this.dot.position.z = 0.001;
    this.dot.visible = false;
    this.board.add(wood, this.face, this.dot);
    this.board.position.set(0.02, 0.1, -0.07);
    this.board.rotation.x = -0.85;
    for (const k of Object.keys(ICONS) as (keyof typeof ICONS)[]) for (const c of ['#2f2a24', '#fffaf0']) {
      const img = new Image();
      img.onload = () => { this.stale = true; };
      img.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg(k, c).replace('width="24" height="24"', 'width="96" height="96"'))}`;
      this.icons.set(k + c, img);
    }
  }
  refresh(): void { this.stale = true; }

  /** Where a ray crosses the board, in canvas pixels, or null. */
  private at(ray: THREE.Ray, reach: number): { x: number; y: number; d: number } | null {
    const m = new THREE.Matrix4().copy(this.face.matrixWorld).invert(), o = ray.origin.clone().applyMatrix4(m), d = ray.direction.clone().transformDirection(m);
    if (d.z >= -0.05 || o.z < -0.01) return null;
    const t = -o.z / d.z, x = o.x + d.x * t, y = o.y + d.y * t;
    if (t > reach || Math.abs(x) > WIDE / 2 || Math.abs(y) > TALL / 2) return null;
    return { x: (x / WIDE + 0.5) * W, y: (0.5 - y / TALL) * H, d: t };
  }
  /** Highlight what is pointed at. Returns the distance to the board, or null when it is missed. */
  hover(ray: THREE.Ray | null): number | null {
    const p = ray && this.board.visible ? this.at(ray, 1.2) : null, hot = p ? this.buttons.findIndex((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) : -1;
    if (hot !== this.hot) { this.hot = hot; this.stale = true; }
    this.dot.visible = !!p;
    if (p) this.dot.position.set((p.x / W - 0.5) * WIDE, (0.5 - p.y / H) * TALL, 0.001);
    return p ? p.d : null;
  }
  press(): boolean {
    const b = this.buttons[this.hot];
    if (!b) return false;
    b.run();
    this.stale = true;
    return true;
  }

  update(): void {
    const min = Math.floor(this.stage.world.time / 60);
    if (min !== this.minute && (this.stage.world.speed < 2 || min % 15 === 0)) { this.minute = min; this.stale = true; }
    if (!this.stale || !this.board.visible) return;
    this.stale = false;
    this.draw();
    this.tex.needsUpdate = true;
  }

  private draw(): void {
    const g = this.canvas.getContext('2d')!, { tools, stage } = this, w = stage.world, INK = '#2f2a24', font = (n: number, b = 600) => (g.font = `${b} ${n}px "Bricolage Grotesque Variable", sans-serif`);
    this.buttons = [];
    g.fillStyle = '#f6efdf'; g.fillRect(0, 0, W, H);
    g.textBaseline = 'middle';
    const button = (x: number, y: number, bw: number, bh: number, on: boolean, run: () => void, icon?: keyof typeof ICONS, label?: string, swatch?: string) => {
      const i = this.buttons.push({ x, y, w: bw, h: bh, run }) - 1;
      g.fillStyle = on ? '#2f6a5e' : i === this.hot ? '#e2d3b2' : '#ebe0c8';
      g.beginPath(); g.roundRect(x, y, bw, bh, 18); g.fill();
      if (swatch) { g.fillStyle = swatch.startsWith('linear') ? '#cfc49a' : swatch; g.beginPath(); g.arc(x + bw / 2, y + bh / 2 - 12, 22, 0, 7); g.fill(); }
      const img = icon && this.icons.get(icon + (on ? '#fffaf0' : INK)), size = label ? 50 : 54;
      if (img?.complete && img.naturalWidth) g.drawImage(img, x + (bw - size) / 2, y + (bh - size) / 2 - (label ? 14 : 0), size, size);
      if (label) { g.fillStyle = on ? '#fffaf0' : INK; font(icon || swatch ? 21 : 24); g.textAlign = 'center'; g.fillText(label, x + bw / 2, icon || swatch ? y + bh - 20 : y + bh / 2 + 1); }
    };
    g.fillStyle = INK; g.textAlign = 'left'; font(40, 700); g.fillText(formatTime(w.time), 28, 42);
    font(24, 500); g.fillStyle = '#6a5f50'; g.fillText(formatDate(w.time), 28, 80);
    (['pause', 'play', 'fast', 'faster'] as const).forEach((k, i) => button(404 + i * 86, 20, 78, 72, w.speed === i, () => { w.execute({ do: 'speed', speed: i as SpeedIndex }); this.message = SPEED_NAMES[i]!; }, k));
    TOOLS.forEach((t, i) => button(24 + (i % 5) * 146, 112 + Math.floor(i / 5) * 122, 136, 112, tools.tool === t, () => { tools.set({ tool: t }); this.message = TOOL_INFO[t].hint; }, t, TOOL_INFO[t].name));
    const y = 362;
    if (tools.tool === 'paint') PAINTS.forEach((o, i) => button(24 + i * 104, y, 96, 92, tools.paint === o.id, () => tools.set({ paint: o.id }), undefined, o.name === 'As it was' ? 'Reset' : o.name, o.color));
    else if (tools.tool === 'plant') SPECIES.forEach((o, i) => button(24 + i * 104, y, 96, 92, tools.species === o.id, () => tools.set({ species: o.id }), undefined, o.name));
    else {
      const sel = w.entities.get(stage.selected);
      g.textAlign = 'left'; g.fillStyle = INK; font(28, 700); g.fillText(sel?.name ?? TOOL_INFO[tools.tool].name, 28, y + 24, 710);
      g.fillStyle = '#6a5f50'; font(24, 500);
      g.fillText(sel?.citizen ? `${sel.citizen.occupation}, ${sel.citizen.age}. ${sel.citizen.activity.label}` : sel ? 'A building on your island' : TOOL_INFO[tools.tool].hint, 28, y + 62, 710);
    }
    button(24, 472, 92, 80, false, () => tools.set({ radius: tools.radius / 1.3 }), undefined, 'Less');
    g.textAlign = 'center'; g.fillStyle = INK; font(24); g.fillText(`Brush ${Math.round(tools.radius)} m`, 196, 513);
    button(276, 472, 92, 80, false, () => tools.set({ radius: tools.radius * 1.3 }), undefined, 'More');
    button(392, 472, 84, 80, false, () => { this.message = w.undo() ? 'Undone' : 'Nothing to undo'; }, 'undo');
    button(484, 472, 84, 80, false, () => { w.advanceToMorning(); this.message = 'A new morning'; }, 'morning');
    button(576, 472, 84, 80, false, () => this.onRecentre(), 'home');
    button(668, 472, 76, 80, false, () => this.onLeave(), 'close');
    g.fillStyle = '#6a5f50'; font(23, 500); g.textAlign = 'left'; g.fillText(this.message, 28, 596, 710);
  }
}
