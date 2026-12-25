import * as THREE from 'three';
import { matter } from '../view/look';
import { SPEED_NAMES, formatDate, formatTime, type SpeedIndex } from '../sim/clock';
import type { Stage } from '../view/stage';
import { ICONS, svg } from '../ui/icons';
import type { Life } from '../life/life';
import { chapterNow, rank } from '../sim/quests';
import { TREATS, BEASTS, BUILDS, GROUPS, PAINTS, SKIES, SPECIES, TOOL_INFO, groupOf, type Toolbox } from './tools';

const W = 768, H = 640, WIDE = 0.27, TALL = (WIDE * H) / W;
interface Button { id: string; x: number; y: number; w: number; h: number; run: () => void }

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
  onLive: () => void = () => {};
  private lifeKey = '';
  onLeave: () => void = () => {};
  onGoals: () => void = () => {};
  private page = 0;
  private paged: unknown = null;
  onRecentre: () => void = () => {};

  constructor(private stage: Stage, private tools: Toolbox, private life: Life) {
    this.canvas.width = W; this.canvas.height = H;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const r = 0.018, s = new THREE.Shape(), w = WIDE / 2 + 0.012, h = TALL / 2 + 0.012;
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    const wood = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), matter({ color: '#8a6040' }, true));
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
    const { life } = this;
    if (life.active) { const s = life.status(), key = JSON.stringify([life.target?.first.label, life.target?.second?.label, life.panel?.title, life.panel?.text, life.doing, life.tracked?.title, life.tracked?.have, life.way().text, s.money, s.place]); if (key !== this.lifeKey) { this.lifeKey = key; this.stale = true; } }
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
      const i = this.buttons.push({ id: label ?? icon ?? '', x, y, w: bw, h: bh, run }) - 1;
      g.fillStyle = on ? '#2f6a5e' : i === this.hot ? '#e2d3b2' : '#ebe0c8';
      g.beginPath(); g.roundRect(x, y, bw, bh, 18); g.fill();
      if (swatch) { g.fillStyle = swatch.startsWith('linear') ? '#cfc49a' : swatch; g.beginPath(); g.arc(x + bw / 2, y + bh / 2 - 12, 22, 0, 7); g.fill(); }
      const img = icon && this.icons.get(icon + (on ? '#fffaf0' : INK)), size = label ? (bh < 100 ? 40 : 50) : 54;
      if (img?.complete && img.naturalWidth) g.drawImage(img, x + (bw - size) / 2, y + (bh - size) / 2 - (label ? 12 : 0), size, size);
      if (label) { g.fillStyle = on ? '#fffaf0' : INK; font(icon || swatch ? 21 : 24); g.textAlign = 'center'; g.fillText(label, x + bw / 2, icon || swatch ? y + bh - 17 : y + bh / 2 + 1, bw - 8); }
    };
    g.fillStyle = INK; g.textAlign = 'left'; font(40, 700); g.fillText(formatTime(w.time), 28, 42);
    font(24, 500); g.fillStyle = '#6a5f50'; g.fillText(formatDate(w.time), 28, 80);
    (['pause', 'play', 'fast', 'faster'] as const).forEach((k, i) => button(404 + i * 86, 20, 78, 72, w.speed === i, () => { w.execute({ do: 'speed', speed: i as SpeedIndex }); this.message = SPEED_NAMES[i]!; }, k));
    if (this.life.active) { this.drawLife(g, button, font); return; }
    const group = groupOf(tools.tool), y = 300;
    GROUPS.forEach((k, i) => button(24 + i * 121, 108, 113, 88, group === k, () => { tools.open(k.id); this.message = TOOL_INFO[tools.tool].hint; }, k.icon, k.name));
    if (group.tools.length > 1) group.tools.forEach((t, i, all) => { const w = Math.min(720 / all.length, 146); button(24 + i * w, 206, w - 8, 84, tools.tool === t, () => { tools.set({ tool: t }); this.message = TOOL_INFO[t].hint; }, t, TOOL_INFO[t].name); });
    const chips = (list: { id: string; name: string; color?: string }[], on: string, pick: (id: never) => void) => { const per = Math.ceil(list.length / (list.length > 7 ? 2 : 1)), w = 720 / per, h = list.length > 7 ? 74 : 88; list.forEach((o, i) => button(24 + (i % per) * w, y + Math.floor(i / per) * (h + 8), w - 8, h, on === o.id, () => pick(o.id as never), undefined, o.name === 'As it was' ? 'Reset' : o.name, o.color)); };
    if (tools.tool === 'paint') chips(PAINTS, tools.paint, (paint) => tools.set({ paint }));
    else if (tools.tool === 'plant') chips(SPECIES, tools.species, (species) => tools.set({ species }));
    else if (tools.tool === 'build') chips([...BUILDS, { id: 'turn', name: 'Turn' }], tools.building, (id) => (id === 'turn' ? tools.set({ turn: tools.turn + Math.PI / 8 }) : tools.set({ building: id })));
    else if (tools.tool === 'animal') chips(BEASTS, tools.animal, (animal) => tools.set({ animal }));
    else if (tools.tool === 'weather') chips([...SKIES, ...TREATS], w.weather.type, (sky) => (sky === 'fireworks' || sky === 'rainbow' || sky === 'party' ? tools.treat(sky) : tools.sky(sky)));
    else {
      const sel = w.entities.get(stage.selected);
      g.textAlign = 'left'; g.fillStyle = INK; font(28, 700); g.fillText(sel?.name ?? TOOL_INFO[tools.tool].name, 28, y + 34, 710);
      g.fillStyle = '#6a5f50'; font(24, 500);
      g.fillText(sel?.citizen ? `${sel.citizen.occupation}, ${sel.citizen.age}. ${sel.citizen.activity.label}` : sel ? 'On your island' : TOOL_INFO[tools.tool].hint, 28, y + 72, 710);
    }
    { const c = chapterNow(w); g.textAlign = 'left'; g.fillStyle = '#a4432e'; font(21, 650); if (tools.tool === 'look') g.fillText(`${rank(w.quests.stars)[1]}, ${w.quests.stars} stars. ${c ? `${c.name}: ${c.goals.filter((x) => w.quests.done.includes(x.id)).length} of ${c.goals.length} goals` : 'Every chapter finished'}`, 28, 440, 710); }
    button(24, 472, 92, 80, false, () => tools.set({ radius: tools.radius / 1.3 }), undefined, 'Less');
    g.textAlign = 'center'; g.fillStyle = INK; font(24); g.fillText(`Brush ${Math.round(tools.radius)} m`, 196, 513);
    button(276, 472, 92, 80, false, () => tools.set({ radius: tools.radius * 1.3 }), undefined, 'More');
    button(392, 472, 84, 80, false, () => { this.message = w.undo() ? 'Undone' : 'Nothing to undo'; }, 'undo');
    button(484, 472, 84, 80, false, () => { w.advanceToMorning(); this.message = 'A new morning'; }, 'morning');
    button(576, 472, 84, 80, false, () => this.onRecentre(), 'home');
    button(668, 472, 76, 80, false, () => this.onLeave(), 'close');
    button(500, 562, 244, 64, true, () => this.onLive(), undefined, w.player ? `Live as ${w.player.name!.split(' ')[0]}` : 'Step inside');
    g.fillStyle = '#6a5f50'; font(23, 500); g.textAlign = 'left'; g.fillText(this.message, 28, 596, 456);
  }
  /** The board while living in the world: how you are, what is in reach, and any conversation. */
  private drawLife(g: CanvasRenderingContext2D, button: (x: number, y: number, bw: number, bh: number, on: boolean, run: () => void, icon?: keyof typeof ICONS, label?: string) => void, font: (n: number, b?: number) => string): void {
    const { life } = this, s = life.status(), INK = '#2f2a24', SOFT = '#6a5f50';
    const text = (t: string, x: number, y: number, size: number, bold: number, color: string, width: number, lines = 1) => {
      font(size, bold); g.fillStyle = color; g.textAlign = 'left';
      let line = '', n = 0;
      for (const word of t.split(' ')) {
        if (g.measureText(`${line} ${word}`).width > width && n < lines - 1) { g.fillText(line, x, y + n++ * size * 1.25, width); line = word; } else line = line ? `${line} ${word}` : word;
      }
      g.fillText(line, x, y + n * size * 1.25, width);
    };
    const bar = (x: number, label: string, v: number) => { text(label, x, 134, 22, 600, SOFT, 80); g.fillStyle = '#ddceae'; g.beginPath(); g.roundRect(x + 82, 124, 150, 20, 10); g.fill(); g.fillStyle = v < 0.25 ? '#c8553d' : '#2f6a5e'; g.beginPath(); g.roundRect(x + 82, 124, Math.max(20, 150 * v), 20, 10); g.fill(); };
    text(s.money, 28, 134, 30, 700, INK, 150); bar(200, 'Food', s.food); bar(480, 'Energy', s.energy);
    const p = life.panel;
    if (p) {
      text(p.title, 28, 184, 27, 700, INK, 710); text(p.text, 28, 222, 24, 500, SOFT, 710, 3);
      if (this.paged !== p.title) { this.paged = p.title; this.page = 0; }
      const n = p.choices.length, per = n > 9 ? 8 : 9, shown: { label: string; hint?: string; run: () => void }[] = p.choices.slice(this.page * per, (this.page + 1) * per);
      if (n > 9) shown.push({ label: 'More', run: () => { this.page = (this.page + 1) % Math.ceil(n / per); } });
      shown.forEach((c, i) => button(24 + (i % 3) * 242, 316 + Math.floor(i / 3) * 78, 232, 70, false, () => { c.run(); this.stale = true; }, undefined, c.label));
    } else {
      text(s.place, 28, 184, 27, 700, INK, 710);
      if (!life.doing && life.tracked) text(`${life.tracked.title}. ${life.way().text}`, 28, 226, 24, 600, '#a4432e', 710, 3);
      if (life.doing) text(life.doing, 28, 226, 25, 600, '#a4432e', 710, 3);
      const t = life.target;
      if (t) { button(24, 330, 720, 84, true, () => life.use(), undefined, t.first.label); if (t.second) button(24, 424, 720, 74, false, () => life.use(true), undefined, t.second.label); }
      else text('Point at a door, a person or an object', 28, 366, 25, 500, SOFT, 710);
      text(this.message, 28, 530, 23, 500, SOFT, 710);
    }
    button(24, 562, 200, 64, false, () => life.bag(), undefined, p ? 'Close' : 'Bag');
    if (!p) button(234, 562, 180, 64, false, () => this.onGoals(), undefined, 'Goals');
    button(424, 562, 320, 64, false, () => this.onLive(), undefined, 'Back to the miniature');
  }
}
