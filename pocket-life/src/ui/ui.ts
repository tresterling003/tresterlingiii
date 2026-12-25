import { DAY, SPEED_NAMES, formatDate, formatTime, type SpeedIndex } from '../sim/clock';
import { money } from '../sim/player';
import { DEEDS, TOP, dayIncome, upgradeCost } from '../sim/trade';
import type { Entity } from '../sim/types';
import type { World } from '../sim/world';
import type { Slot } from '../storage/store';
import { GoalCard, Fanfare, journal } from './goals';
import type { Tracked } from '../life/guide';
import { favourAsk, inPerson, lockedWhy, unlocked } from '../sim/quests';
import { TREATS, BEASTS, BUILDS, GROUPS, PAINTS, SKIES, SPECIES, TOOL_INFO, groupOf, type Toolbox } from '../input/tools';
import type { Look } from '../sim/types';
import { h, type Child } from './dom';
import { wardrobe } from './wardrobe';
import type { Stage } from '../view/stage';
import { svg } from './icons';

export interface Actions {
  undo(): void; morning(): void; home(): void; save(): Promise<void>; sound(): boolean;
  create(name: string, seed: string): Promise<void>; open(id: string): Promise<void>; slots(): Promise<Slot[]>;
  exportFile(): void; importFile(f: File): Promise<void>; restore(): Promise<void>;
  enter(kind: 'vr' | 'mr'): Promise<void>; follow(id: string | null): void; select(id: string | null): void;
  /** Go and live in the world, as this person if you have not moved in yet. */
  live(name?: string, look?: Look): void; trade(id: string): void; remove(id: string): void; makeHome(id: string): void; restyle(name: string, look: Look): void; freshLook(): Look;
  /** Follow a goal, or open the tool that does it. */
  track(t: Tracked): void; accept(id: string): boolean; drop(id: string): void; followed(): string | null; living(): boolean;
}
export class Ui {
  private title = h('strong');
  private time = h('b');
  private date = h('span');
  private speeds: HTMLButtonElement[] = [];
  private belt = h('div', { class: 'belt', role: 'toolbar', 'aria-label': 'Tools' });
  private options = h('div', { class: 'options' });
  private liveBtn!: HTMLButtonElement;
  private card = h('aside', { class: 'card', hidden: true, 'aria-label': 'Details' });
  private toastBox = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
  private sheet = h('dialog', { class: 'sheet' });
  private undoBtn: HTMLButtonElement;
  private xrBox = h('div', { class: 'xr' });
  readonly fanfare = new Fanfare();
  private goals: GoalCard;
  private toastTimer = 0;
  private lastCard = '';
  private lastMinute = -1;
  private sky = '';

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
    this.goals = new GoalCard(() => stage.world, () => this.showJournal(), (t) => act.track(t));
    root.append(
      h('header', { class: 'top' },
        h('div', { class: 'plate' }, h('div', { class: 'when' }, this.title, h('p', {}, this.time, this.date)), speedBar),
        h('div', { class: 'corner' }, this.undoBtn, icon('home', 'See the whole island', () => act.home()), icon('people', 'Residents', () => this.showPeople()), sound, icon('menu', 'Islands and saving', () => void this.showMenu()))),
      this.goals.root, this.card,
      h('footer', { class: 'bottom' }, h('div', { class: 'ways' }, (this.liveBtn = h('button', { class: 'enter live', icon: 'step', onclick: () => this.goLive() }, h('span', {}, 'Step inside'))), this.xrBox), this.options, this.belt), this.toastBox, this.sheet, this.fanfare.root);
    for (const g of GROUPS) this.belt.append(h('button', { icon: g.icon, 'data-group': g.id, onclick: () => tools.open(g.id) }, h('span', {}, g.name)));
    this.sheet.addEventListener('click', (e) => { if (e.target === this.sheet) this.sheet.close(); });
    this.syncTools();
  }

  /** First visit: make yourself. After that, straight in. */
  goLive(): void {
    if (this.stage.world.player) { this.act.live(); return; }
    this.open('Who will you be?', wardrobe(this.act.freshLook(), '', 'Move in', (name, look) => { this.sheet.close(); this.act.live(name, look); }));
  }
  offerXr(s: { vr: boolean; mr: boolean }): void {
    const go = (kind: 'vr' | 'mr') => () => this.act.enter(kind).catch((e: Error) => this.toast(`The headset view could not start. ${e.message}`));
    if (s.vr) this.xrBox.append(h('button', { class: 'enter', icon: 'headset', onclick: go('vr') }, 'Enter VR'));
    if (s.mr) this.xrBox.append(h('button', { class: 'enter', icon: 'room', onclick: go('mr') }, 'Place in my room'));
  }

  syncTools(): void {
    const t = this.tools, group = groupOf(t.tool);
    // Keep the island in view while a tool is open.
    this.liveBtn.hidden = t.tool !== 'look';
    for (const b of this.belt.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.group === group.id));
    const chips = (list: readonly { id: string; name: string; color?: string }[], on: string | null, pick: (id: never) => void) => h('div', { class: 'chips' }, ...list.map((o) => h('button', { 'data-pick': o.id, class: this.shut(o.id) ? 'shut' : '', icon: this.shut(o.id) ? 'lock' : undefined, title: this.shut(o.id) ? lockedWhy(o.id) : undefined, 'aria-pressed': String(on === o.id), onclick: () => { if (this.shut(o.id)) this.toast(lockedWhy(o.id)); else pick(o.id as never); } }, o.color && h('i', { style: `background:${o.color}` }), o.name)));
    this.options.replaceChildren();
    if (group.tools.length > 1) this.options.append(h('div', { class: 'tools' }, ...group.tools.map((k) => h('button', { icon: k, 'data-tool': k, 'aria-pressed': String(k === t.tool), onclick: () => t.set({ tool: k }) }, TOOL_INFO[k].name))));
    this.options.append(h('p', {}, TOOL_INFO[t.tool].hint));
    if (t.tool === 'paint') this.options.append(chips(PAINTS, t.paint, (paint) => t.set({ paint })));
    if (t.tool === 'plant') this.options.append(chips(SPECIES, t.species, (species) => t.set({ species })));
    if (t.tool === 'animal') this.options.append(chips(BEASTS, t.animal, (animal) => t.set({ animal })));
    if (t.tool === 'weather') this.options.append(chips(SKIES, this.stage.world?.weather.type ?? null, (sky) => t.sky(sky)), chips(TREATS, this.stage.world?.quests.rainbow ? 'rainbow' : null, (id) => t.treat(id)));
    if (t.tool === 'build') this.options.append(chips(BUILDS, t.building, (building) => t.set({ building })), h('button', { class: 'turn', icon: 'undo', title: 'Turn (R)', onclick: () => t.set({ turn: t.turn + Math.PI / 8 }) }, 'Turn'));
    if (t.usesBrush) {
      const out = h('output', {}, `${Math.round(t.radius)} m`);
      const range = h('input', { type: 'range', min: 2, max: 28, step: 1, value: Math.round(t.radius), 'aria-label': 'Brush size' });
      range.addEventListener('input', () => { t.radius = Number(range.value); out.textContent = `${range.value} m`; });
      this.options.append(h('label', { class: 'size' }, 'Brush', range, out));
    }
    this.undoBtn.disabled = !this.stage.world?.canUndo;
  }

  private shut(id: string): boolean { return !!this.stage.world && ['statue', 'balloon', 'ferris', 'carousel', 'castle', 'fireworks', 'rainbow'].includes(id) && !unlocked(this.stage.world, id); }
  showJournal(): void {
    const again = () => this.showJournal(), top = this.sheet.open ? this.sheet.scrollTop : 0;
    this.open('Your journal', ...journal(this.stage.world, this.act.living(), this.act.followed(), {
      follow: (t) => { this.sheet.close(); this.act.track(t); }, accept: (id) => { this.act.accept(id); again(); }, drop: (id) => { this.act.drop(id); again(); } }));
    this.sheet.scrollTop = top;
  }
  update(force = false): void {
    this.goals.tool = this.tools.tool;
    this.goals.update();
    const w = this.stage.world, minute = Math.floor(w.time / 60);
    if (!force && minute === this.lastMinute) return;
    this.lastMinute = minute;
    this.title.textContent = w.name;
    this.liveBtn.querySelector('span')!.textContent = w.player ? `Live as ${w.player.name!.split(' ')[0]}` : 'Step inside and live here';
    if (this.tools.tool === 'weather' && w.weather.type !== this.sky) { this.sky = w.weather.type; this.syncTools(); }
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
    const c = e.citizen, me = e.player, beast = e.animal, following = this.stage.followed === e.id, rows: Child[] = [];
    const key = JSON.stringify([e.id, e.name, following, w.quests.favours.find((f) => f.from === e.id && !f.taken)?.id, c && [c.activity.label, c.path.length > 0, c.insideId, c.memories.length, Object.values(c.relations).map((v) => Math.round(v * 20)), Math.round(c.needs.food * 20), Math.round(c.needs.company * 20)], e.building?.lightsOn, e.building?.yours, c && Math.floor((c.money ?? 0) / 100), w.historyOf(e.id).length, me && [me.homeId, me.money, me.look, me.insideId], w.player?.player!.homeId, Math.floor(w.time / DAY), !c && this.inside(w, e).map((p) => p.id)]);
    if (key === this.lastCard) return;
    this.lastCard = key;
    const link = (o: Entity | undefined) => o && h('button', { class: 'link', onclick: () => this.act.select(o.id) }, o.name ?? 'Someone');
    if (me) {
      rows.push(h('p', { class: 'doing' }, me.insideId ? `Inside ${w.entities.get(me.insideId)?.name}` : `Near ${w.describe(e.x, e.z)}`), h('dl', {}, h('dt', {}, 'Home'), h('dd', {}, link(w.entities.get(me.homeId))), h('dt', {}, 'Money'), h('dd', {}, money(me.money)), h('dt', {}, 'Shifts'), h('dd', {}, String(me.shifts))),
        h('button', { class: 'follow', onclick: () => this.open('Change your look', wardrobe(me.look, e.name!, 'Done', (name, look) => { this.sheet.close(); this.act.restyle(name, look); })) }, 'Change your look'));
    } else if (beast) rows.push(h('p', { class: 'doing' }, w.time < beast.rest ? 'Resting' : 'Wandering', h('small', {}, `Near ${w.describe(e.x, e.z)}`)));
    else if (c) {
      const at = w.entities.get(c.insideId);
      rows.push(h('p', { class: 'doing' }, c.path.length ? `On the way: ${c.activity.label.charAt(0).toLowerCase() + c.activity.label.slice(1)}` : c.activity.label, at ? h('small', {}, `Inside ${at.name}`) : null));
      const bar = (label: string, v: number) => h('div', { class: 'bar' }, h('span', {}, label), h('meter', { min: 0, max: 1, low: 0.3, value: v.toFixed(2), 'aria-label': label }));
      rows.push(bar('Well fed', c.needs.food), bar('Company', c.needs.company));
      rows.push(h('dl', {}, h('dt', {}, 'Home'), h('dd', {}, link(w.entities.get(c.homeId))), c.workId && h('dt', {}, 'Work'), c.workId && h('dd', {}, w.entities.get(c.workId)?.building ? link(w.entities.get(c.workId)) : w.entities.get(c.workId)?.name)));
      rows.push(h('dl', {}, h('dt', {}, 'Purse'), h('dd', {}, money(c.money ?? 0))));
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
    const ask = c && w.quests.favours.find((f) => f.from === e.id && !f.taken);
    if (ask) rows.splice(1, 0, h('p', { class: 'owed' }, favourAsk(w, ask)), inPerson(ask) ? h('p', { class: 'quiet' }, 'Step inside and talk to them to say yes.') : h('button', { class: 'follow yes', onclick: () => { this.act.accept(ask.id); this.update(true); } }, 'Say yes'));
    if (e.building?.type === 'house' && w.player && w.player.player!.homeId !== e.id) rows.push(h('button', { class: 'follow', onclick: () => this.act.makeHome(e.id) }, 'Make this my home'));
    const deed = e.building && DEEDS[e.building.type], mine = e.building?.yours;
    if (deed && w.player) {
      rows.push(h('h3', {}, mine ? 'Your business' : 'For sale'), h('p', { class: 'quiet' }, mine ? `Step ${mine.level} of ${TOP}. ${money(mine.last)} yesterday, about ${money(dayIncome(w, e))} so far today.` : `${deed.about}.`));
      if (!mine || mine.level < TOP) rows.push(h('button', { class: 'follow', onclick: () => this.act.trade(e.id) }, mine ? `Improve it, ${money(upgradeCost(e))}` : `Buy it, ${money(deed.cents)}`));
    }
    if (!me) rows.push(h('button', { class: 'follow away', onclick: () => this.act.remove(e.id) }, e.building ? 'Take down' : 'Send away'));
    const past = w.historyOf(e.id).slice(-4).reverse();
    if (past.length) rows.push(h('h3', {}, 'History'), h('ul', {}, ...past.map((p) => h('li', {}, p.text, h('small', {}, this.ago(p.t))))));
    const keep = this.card.scrollTop;
    this.card.replaceChildren(
      h('header', {}, c && h('span', { class: 'face', style: `--skin:${c.look.skin};--hair:${c.look.hair};--top:${c.look.top}` }),
        h('div', {}, h('h2', {}, e.name ?? (beast ? beast.species.charAt(0).toUpperCase() + beast.species.slice(1) : e.id)), h('p', {}, me ? 'You' : beast ? 'Animal' : c ? `${c.occupation}, ${c.age}` : 'Building')),
        h('button', { class: 'round', icon: 'close', 'aria-label': 'Close', onclick: () => this.act.select(null) })),
      c || beast ? h('button', { class: 'follow', 'aria-pressed': String(following), onclick: () => this.act.follow(following ? null : e.id) }, following ? 'Stop following' : 'Follow') : '', ...rows.filter(Boolean) as Node[]);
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
