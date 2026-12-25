import { formatTime } from '../sim/clock';
import type { Life, Panel } from '../life/life';
import type { Walker } from '../input/walker';
import { h } from './dom';
import { svg } from './icons';

/** What you see on the page while living in the world. */
export class Hud {
  readonly root = h('div', { class: 'hud', hidden: true });
  private time = h('b');
  private place = h('span');
  private money = h('b', { class: 'money' });
  private food = h('meter', { min: 0, max: 1, low: 0.25, 'aria-label': 'Food' });
  private energy = h('meter', { min: 0, max: 1, low: 0.25, 'aria-label': 'Energy' });
  private prompt = h('div', { class: 'prompt' });
  private panel = h('section', { class: 'talk', hidden: true, 'aria-label': 'Conversation' });
  private order = h('p', { class: 'order', hidden: true });
  private dot = h('i', { class: 'dot' });
  private veil = h('div', { class: 'veil' });
  private stick = h('div', { class: 'stick', hidden: true }, h('i'));
  private goal = h('button', { class: 'track', title: 'Journal (G)', onclick: () => this.walker.onGoals() });
  private needle = h('i', { class: 'needle' });
  private goalText = h('b');
  private goalWay = h('small');
  private bikeBtn = h('button', { class: 'chunky', icon: 'step', onclick: () => this.life.bicycle() }, h('span', {}, 'Bicycle'));
  private shown: Panel | null = null;
  private promptKey = '';
  private bagBtn: HTMLButtonElement;

  constructor(private life: Life, private walker: Walker, private touch: boolean) {
    this.bagBtn = h('button', { class: 'chunky', icon: 'bag', onclick: () => life.bag() }, h('span', {}, 'Bag'));
    this.needle.innerHTML = svg('arrow');
    this.goal.append(this.needle, h('span', {}, this.goalText, this.goalWay));
    this.root.append(this.veil, this.dot, this.stick,
      h('header', { class: 'me' },
        h('div', { class: 'left' }, h('div', { class: 'plate' }, h('div', { class: 'when' }, h('p', {}, this.time, this.money), this.place), h('div', { class: 'needs' }, h('label', {}, 'Food', this.food), h('label', {}, 'Energy', this.energy))), this.goal),
        h('div', { class: 'side' }, this.bikeBtn, this.bagBtn, h('button', { class: 'chunky', icon: 'home', onclick: () => walker.rise() }, h('span', {}, 'Back to the miniature')))),
      h('div', { class: 'low' }, this.order, this.panel, this.prompt));
  }
  update(): void {
    const { life, walker } = this, on = walker.mode === 'walk' && life.active;
    this.root.hidden = !on;
    if (!on) return;
    const s = life.status(), set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
    set(this.time, formatTime(life.world.time)); set(this.place, s.place); set(this.money, s.money);
    this.food.value = s.food; this.energy.value = s.energy;
    this.veil.style.opacity = String(life.fade);
    this.dot.hidden = !!life.panel;
    this.order.hidden = !life.doing || !!life.panel;
    set(this.order, life.doing);
    this.bikeBtn.hidden = !life.me.player!.bike || !!life.here;
    this.goal.hidden = !life.tracked || !!life.race || !!life.line;
    if (life.tracked) { const t = life.tracked, way = life.way(); set(this.goalText, `${t.title}${t.need > 1 ? ` ${t.have}/${t.need}` : ''}`); set(this.goalWay, way.text); this.needle.style.opacity = way.turn === null ? '0.35' : '1'; this.needle.style.transform = `rotate(${way.turn === null ? 0 : -way.turn}rad)`; }
    const st = walker.stick;
    this.stick.hidden = !st;
    if (st) { this.stick.style.transform = `translate(${st.x}px, ${st.y}px)`; (this.stick.firstChild as HTMLElement).style.transform = `translate(${st.dx * 44}px, ${st.dy * 44}px)`; }
    const t = life.target, key = t && !life.panel ? `${t.first.label}|${t.second?.label ?? ''}` : '';
    if (key !== this.promptKey) {
      this.promptKey = key;
      const b = (letter: string, label: string, second: boolean) => h('button', { onclick: () => life.use(second) }, this.touch ? null : h('kbd', {}, letter), label);
      this.prompt.replaceChildren(...(key ? [b('E', t!.first.label, false), ...(t!.second ? [b('F', t!.second.label, true)] : [])] : []));
    }
    this.prompt.hidden = !!life.panel;
    if (life.panel !== this.shown) this.draw(life.panel);
  }
  private draw(p: Panel | null): void {
    this.shown = p;
    this.panel.hidden = !p;
    if (!p) { this.walker.release(); return; }
    this.panel.replaceChildren(
      h('header', {}, p.look && h('span', { class: 'face', style: `--skin:${p.look.skin};--hair:${p.look.hair};--top:${p.look.top}` }), h('div', {}, h('h2', {}, p.title), h('p', { 'aria-live': 'polite' }, p.text))),
      h('div', { class: 'choices' }, ...p.choices.map((c, i) => h('button', { onclick: () => c.run() }, this.touch || i > 8 ? null : h('kbd', {}, String(i + 1)), c.label, c.hint && h('small', {}, c.hint)))));
  }
}
