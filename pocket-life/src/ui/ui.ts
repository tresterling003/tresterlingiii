import { DAY, SPEED_NAMES, formatDate, formatTime, type SpeedIndex } from '../sim/clock';
import type { Entity } from '../sim/types';
import type { World } from '../sim/world';
import type { Slot } from '../storage/store';
import { PAINTS, SPECIES, TOOLS, TOOL_INFO, type Toolbox } from '../input/tools';
import type { Stage } from '../view/stage';
import { svg } from './icons';

export interface Actions {
  undo(): void; morning(): void; home(): void; save(): Promise<void>; sound(): boolean;
  create(name: string, seed: string): Promise<void>; open(id: string): Promise<void>; slots(): Promise<Slot[]>;
  exportFile(): void; importFile(f: File): Promise<void>; restore(): Promise<void>;
  enter(kind: 'vr' | 'mr'): Promise<void>; follow(id: string | null): void; select(id: string | null): void;
}
type Child = Node | string | null | false | undefined;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'icon') e.insertAdjacentHTML('afterbegin', svg(v as Parameters<typeof svg>[0]));
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) e.append(c);
  return e;
}

export class Ui {
  private title = h('strong');
  private time = h('b');
  private date = h('span');
  private speeds: HTMLButtonElement[] = [];
  private belt = h('div', { class: 'belt', role: 'toolbar', 'aria-label': 'Tools' });
  private options = h('div', { class: 'options' });
  private card = h('aside', { class: 'card', hidden: true, 'aria-label': 'Details' });
  private toastBox = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
  private sheet = h('dialog', { class: 'sheet' });
  private undoBtn: HTMLButtonElement;
  private xrBox = h('div', { class: 'xr' });
  private toastTimer = 0;
  private lastCard = '';
  private lastMinute = -1;

  constructor(root: HTMLElement, private stage: Stage, private tools: Toolbox, private act: Actions) {
    const icon = (name: string, label: string, run: () => void) => h('button', { class: 'round', icon: name, title: label, 'aria-label': label, onclick: run });
    const speedBar = h('div', { class: 'speeds', role: 'group', 'aria-label': 'Speed of time' });
    (['pause', 'play', 'fast', 'faster'] as const).forEach((k, i) => {
      const b = h('button', { icon: k, title: SPEED_NAMES[i]!, 'aria-label': SPEED_NAMES[i]!, onclick: () => { stage.world.execute({ do: 'speed', speed: i as SpeedIndex }); this.update(true); } });
      this.speeds.push(b);
      speedBar.append(b);
    });
    speedBar.append(h('button', { icon: 'morning', title: 'Skip to morning', 'aria-label': 'Skip to morning', onclick: () => act.morning() }));
    const sound = icon('sound', 'Sound', () => { sound.innerHTML = svg(act.sound() ? 'sound' : 'mute'); });
    this.undoBtn = icon('undo', 'Undo', () => act.undo());
    root.append(
      h('header', { class: 'top' },
        h('div', { class: 'plate' }, h('div', { class: 'when' }, this.title, h('p', {}, this.time, this.date)), speedBar),
        h('div', { class: 'corner' }, this.undoBtn, icon('home', 'See the whole island', () => act.home()), icon('people', 'Residents', () => this.showPeople()), sound, icon('menu', 'Islands and saving', () => void this.showMenu()))),
      this.card,
      h('footer', { class: 'bottom' }, this.xrBox, this.options, this.belt), this.toastBox, this.sheet);
    for (const t of TOOLS) this.belt.append(h('button', { icon: t, 'data-tool': t, title: TOOL_INFO[t].hint, onclick: () => tools.set({ tool: t }) }, h('span', {}, TOOL_INFO[t].name)));
    this.sheet.addEventListener('click', (e) => { if (e.target === this.sheet) this.sheet.close(); });
    this.syncTools();
  }

  offerXr(s: { vr: boolean; mr: boolean }): void {
    const go = (kind: 'vr' | 'mr') => () => this.act.enter(kind).catch((e: Error) => this.toast(`The headset view could not start. ${e.message}`));
    if (s.vr) this.xrBox.append(h('button', { class: 'enter', icon: 'headset', onclick: go('vr') }, 'Enter VR'));
    if (s.mr) this.xrBox.append(h('button', { class: 'enter', icon: 'room', onclick: go('mr') }, 'Place in my room'));
  }

  syncTools(): void {
    const t = this.tools;
    for (const b of this.belt.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tool === t.tool));
    this.options.replaceChildren();
    this.options.append(h('p', {}, TOOL_INFO[t.tool].hint));
    if (t.tool === 'paint') this.options.append(h('div', { class: 'chips' }, ...PAINTS.map((o) => { const b = h('button', { 'aria-pressed': t.paint === o.id, onclick: () => t.set({ paint: o.id }) }, h('i', { style: `background:${o.color}` }), o.name); b.setAttribute('aria-pressed', String(t.paint === o.id)); return b; })));
    if (t.tool === 'plant') this.options.append(h('div', { class: 'chips' }, ...SPECIES.map((o) => { const b = h('button', { onclick: () => t.set({ species: o.id }) }, o.name); b.setAttribute('aria-pressed', String(t.species === o.id)); return b; })));
    if (t.usesBrush) {
      const out = h('output', {}, `${Math.round(t.radius)} m`);
      const range = h('input', { type: 'range', min: 2, max: 28, step: 1, value: Math.round(t.radius), 'aria-label': 'Brush size' });
      range.addEventListener('input', () => { t.radius = Number(range.value); out.textContent = `${range.value} m`; });
      this.options.append(h('label', { class: 'size' }, 'Brush', range, out));
    }
    this.undoBtn.disabled = !this.stage.world?.canUndo;
  }

  update(force = false): void {
    const w = this.stage.world, minute = Math.floor(w.time / 60);
    if (!force && minute === this.lastMinute) return;
    this.lastMinute = minute;
    this.title.textContent = w.name;
    this.time.textContent = formatTime(w.time);
    this.date.textContent = formatDate(w.time);
    this.speeds.forEach((b, i) => b.setAttribute('aria-pressed', String(w.speed === i)));
    this.undoBtn.disabled = !w.canUndo;
    this.drawCard();
  }

  private ago(t: number): string {
    const d = Math.floor(this.stage.world.time / DAY) - Math.floor(t / DAY);
    return d <= 0 ? `Today, ${formatTime(t)}` : d === 1 ? 'Yesterday' : `${d} days ago`;
  }
  private drawCard(): void {
    const w = this.stage.world, e = w.entities.get(this.stage.selected);
    this.card.hidden = !e;
    if (!e) { this.lastCard = ''; return; }
    const c = e.citizen, following = this.stage.followed === e.id, rows: Child[] = [];
    const key = JSON.stringify([e.id, e.name, following, c && [c.activity.label, c.path.length > 0, c.insideId, c.memories.length, Object.values(c.relations).map((v) => Math.round(v * 20)), Math.round(c.needs.food * 20), Math.round(c.needs.company * 20)], e.building?.lightsOn, w.historyOf(e.id).length, Math.floor(w.time / DAY), !c && this.inside(w, e).map((p) => p.id)]);
    if (key === this.lastCard) return;
    this.lastCard = key;
    const link = (o: Entity | undefined) => o && h('button', { class: 'link', onclick: () => this.act.select(o.id) }, o.name ?? 'Someone');
    if (c) {
      const at = w.entities.get(c.insideId);
      rows.push(h('p', { class: 'doing' }, c.path.length ? `On the way: ${c.activity.label.charAt(0).toLowerCase() + c.activity.label.slice(1)}` : c.activity.label, at ? h('small', {}, `Inside ${at.name}`) : null));
      const bar = (label: string, v: number) => h('div', { class: 'bar' }, h('span', {}, label), h('meter', { min: 0, max: 1, low: 0.3, value: v.toFixed(2), 'aria-label': label }));
      rows.push(bar('Well fed', c.needs.food), bar('Company', c.needs.company));
      rows.push(h('dl', {}, h('dt', {}, 'Home'), h('dd', {}, link(w.entities.get(c.homeId))), c.workId && h('dt', {}, 'Work'), c.workId && h('dd', {}, w.entities.get(c.workId)?.building ? link(w.entities.get(c.workId)) : w.entities.get(c.workId)?.name)));
      const known = Object.entries(c.relations).sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (known.length) rows.push(h('h3', {}, 'Closest to'), h('ul', { class: 'people' }, ...known.map(([id, v]) => h('li', {}, link(w.entities.get(id)), h('small', {}, w.entities.get(id)?.citizen?.homeId === c.homeId ? 'family' : v >= 0.5 ? 'friend' : 'acquaintance')))));
      const mem = c.memories.slice(-5).reverse();
      rows.push(h('h3', {}, 'Remembers'), mem.length ? h('ul', {}, ...mem.map((m) => h('li', {}, m.text, h('small', {}, this.ago(m.t))))) : h('p', { class: 'quiet' }, 'Nothing notable yet'));
    } else {
      const inside = this.inside(w, e), lives = w.citizens().filter((p) => p.citizen!.homeId === e.id), works = w.citizens().filter((p) => p.citizen!.workId === e.id);
      const list = (t: string, people: Entity[]) => { if (people.length) rows.push(h('h3', {}, t), h('ul', { class: 'people' }, ...people.map((p) => h('li', {}, link(p), h('small', {}, p.citizen!.occupation))))); };
      rows.push(h('p', { class: 'doing' }, inside.length ? `${inside.length} inside now` : 'Nobody inside', h('small', {}, e.building?.lightsOn ? 'Lights on' : 'Lights off')));
      list('Home of', lives); list('Works here', works);
    }
    const past = w.historyOf(e.id).slice(-4).reverse();
    if (past.length) rows.push(h('h3', {}, 'History'), h('ul', {}, ...past.map((p) => h('li', {}, p.text, h('small', {}, this.ago(p.t))))));
    const keep = this.card.scrollTop;
    this.card.replaceChildren(
      h('header', {}, c && h('span', { class: 'face', style: `--skin:${c.look.skin};--hair:${c.look.hair};--top:${c.look.top}` }),
        h('div', {}, h('h2', {}, e.name ?? e.id), h('p', {}, c ? `${c.occupation}, ${c.age}` : 'Building')),
        h('button', { class: 'round', icon: 'close', 'aria-label': 'Close', onclick: () => this.act.select(null) })),
      c ? h('button', { class: 'follow', 'aria-pressed': String(following), onclick: () => this.act.follow(following ? null : e.id) }, following ? 'Stop following' : 'Follow') : '', ...rows.filter(Boolean) as Node[]);
    this.card.scrollTop = keep;
  }
  private inside(w: World, e: Entity): Entity[] { return w.citizens().filter((p) => p.citizen!.insideId === e.id); }

  private open(title: string, ...kids: Child[]): void {
    this.sheet.replaceChildren(h('header', {}, h('h2', {}, title), h('button', { class: 'round', icon: 'close', 'aria-label': 'Close', onclick: () => this.sheet.close() })), ...(kids.filter(Boolean) as Node[]));
    if (!this.sheet.open) this.sheet.showModal();
  }
  private showPeople(): void {
    const w = this.stage.world;
    this.open('Residents', h('ul', { class: 'list' }, ...w.citizens().map((e) => h('li', {}, h('button', { onclick: () => { this.sheet.close(); this.act.follow(e.id); } },
      h('span', { class: 'face', style: `--skin:${e.citizen!.look.skin};--hair:${e.citizen!.look.hair};--top:${e.citizen!.look.top}` }), h('b', {}, e.name!), h('small', {}, `${e.citizen!.occupation}. ${e.citizen!.activity.label}`))))));
  }
  private async showMenu(): Promise<void> {
    const w = this.stage.world, slots = await this.act.slots(), run = (f: () => Promise<void> | void) => async () => { try { await f(); this.sheet.close(); } catch (e) { this.toast((e as Error).message); } };
    const name = h('input', { type: 'text', maxlength: 28, placeholder: 'Name, e.g. Heron Rock', 'aria-label': 'Island name' }), seed = h('input', { type: 'text', maxlength: 40, placeholder: 'Seed (optional)', 'aria-label': 'Seed' });
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { const f = file.files?.[0]; if (f) void run(() => this.act.importFile(f))(); } });
    this.open('Your islands',
      h('ul', { class: 'list' }, ...slots.map((s) => { const b = h('button', { onclick: run(() => this.act.open(s.id)) }, h('b', {}, s.name), h('small', {}, `${formatDate(s.time)}. Saved ${new Date(s.savedOn).toLocaleString()}`)); if (s.id === w.id) b.setAttribute('aria-current', 'true'); return h('li', {}, b); })),
      h('div', { class: 'row' }, h('button', { icon: 'save', onclick: run(() => this.act.save()) }, 'Save now'), h('button', { onclick: run(() => this.act.restore()) }, 'Go back one save'), h('button', { onclick: run(() => this.act.exportFile()) }, 'Export file'), h('button', { onclick: () => file.click() }, 'Import file'), file),
      h('h3', {}, 'New island'), h('p', { class: 'quiet' }, 'The same seed always makes the same island. Your other islands are kept.'),
      h('form', { class: 'new', onsubmit: (e: Event) => { e.preventDefault(); void run(() => this.act.create(name.value.trim(), seed.value.trim()))(); } }, name, seed, h('button', { icon: 'plus' }, 'Create')),
      h('h3', {}, 'What has happened'), h('ul', { class: 'log' }, ...w.history.slice(-12).reverse().map((e) => h('li', {}, e.text, h('small', {}, this.ago(e.t))))));
  }
  toast(text: string): void {
    this.toastBox.textContent = text;
    this.toastBox.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastBox.classList.remove('on'), 2600);
  }
}
