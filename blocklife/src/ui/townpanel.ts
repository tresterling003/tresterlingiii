// Town panel (Goals / Town / People / Buildings) and the morning report card.
import type { DayReport, Demand } from '../sim/town';
import { ICONS } from './icons';
import { escapeHtml } from './overlays';

export interface TownView {
  levelName: string;
  pop: number;
  next: { name: string; pop: number; unlocks: string } | null;
  happy: number;
  money: string;
  forecast: string;
  creative: boolean;
  goals: { text: string; reward: number; due: string | null; story: boolean }[];
  demand: Demand;
  power: { made: number; used: number; nightShort: boolean; outage: boolean; base: number };
  residents: { name: string; happy: number; home: string; job: string; note: string; shirt: number }[];
  units: { icon: string; title: string; detail: string; ok: boolean; missing: string }[];
}

export type TownTab = 'goals' | 'town' | 'people' | 'buildings';

export function face(h: number): string {
  return h >= 75 ? '😄' : h >= 55 ? '🙂' : h >= 35 ? '😐' : h >= 20 ? '🙁' : '😟';
}

const TABS: [TownTab, string][] = [
  ['goals', 'Goals'],
  ['town', 'Town'],
  ['people', 'People'],
  ['buildings', 'Buildings'],
];

export class TownPanel {
  readonly el: HTMLDivElement;
  tab: TownTab = 'goals';
  private body: HTMLElement;
  private view: () => TownView;
  onClose: () => void = () => {};

  constructor(parent: HTMLElement, view: () => TownView) {
    this.view = view;
    const el = document.createElement('div');
    el.className = 'sheet-wrap hidden';
    el.innerHTML = `
      <div class="sheet town-sheet" role="dialog" aria-label="Town">
        <div class="sheet-top">
          <div class="tabs">${TABS.map(([k, l]) => `<button class="tab" data-tab="${k}">${l}</button>`).join('')}</div>
          <button class="btn icon-btn small" data-close aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="sheet-body scroll town-body"></div>
      </div>`;
    parent.appendChild(el);
    this.el = el;
    this.body = el.querySelector('.town-body')!;
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === el) this.onClose();
    });
    el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-tab],[data-close]') as HTMLElement | null;
      if (!t) return;
      if (t.dataset.tab) {
        this.tab = t.dataset.tab as TownTab;
        this.render();
      } else this.onClose();
    });
  }

  get visible(): boolean {
    return !this.el.classList.contains('hidden');
  }

  open(tab?: TownTab): void {
    if (tab) this.tab = tab;
    this.el.classList.remove('hidden');
    this.render();
  }

  hide(): void {
    this.el.classList.add('hidden');
  }

  refresh(): void {
    if (this.visible) this.render();
  }

  private render(): void {
    this.el.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const v = this.view();
    const top = this.body.scrollTop;
    let h = `<div class="town-head"><div class="lvl">${escapeHtml(v.levelName)}</div><div class="meta">${ICONS.people}<b>${v.pop}</b> resident${v.pop === 1 ? '' : 's'} · ${
      v.pop ? `${face(v.happy)} ${Math.round(v.happy)}% happy` : 'nobody yet'
    }</div>`;
    if (v.next) {
      const frac = Math.min(1, v.pop / v.next.pop);
      h += `<div class="lvl-bar"><i style="width:${Math.round(frac * 100)}%"></i></div><div class="sub">${v.pop}/${v.next.pop} residents to <b>${escapeHtml(
        v.next.name,
      )}</b> · unlocks ${escapeHtml(v.next.unlocks)}</div>`;
    }
    h += `</div>`;
    if (this.tab === 'goals') {
      h += v.goals.length
        ? `<div class="goal-list">${v.goals
            .map(
              (g) =>
                `<div class="goal-row${g.story ? ' story' : ''}"><span class="gi">${g.story ? '★' : '!'}</span><span class="gt">${escapeHtml(g.text)}</span>${
                  g.due ? `<span class="due">⏱ ${g.due}</span>` : ''
                }${g.reward ? `<span class="rw">+$${g.reward}</span>` : ''}</div>`,
            )
            .join('')}</div>`
        : `<div class="empty">No goals right now. Keep growing!</div>`;
      h += `<p class="hint">Story goals (★) have no deadline. Requests (!) do: miss one and residents get upset.</p>`;
    } else if (this.tab === 'town') {
      const bar = (label: string, val: number, hint: string) =>
        `<div class="dem"><span>${label}</span><div class="bar"><i style="width:${Math.round(val * 100)}%"></i></div><span class="sub">${hint}</span></div>`;
      h += `<h3>What the town wants</h3>`;
      h += bar('Homes', v.demand.homes, 'beds in homes');
      h += bar('Jobs', v.demand.jobs, 'desks, counters');
      h += bar('Shops', v.demand.shops, 'within 60 m of homes');
      h += bar('Fun', v.demand.fun, 'parks, cafés, arcades');
      h += `<h3>Money</h3><div class="kv"><span>Now</span><b>${v.creative ? 'Creative' : v.money}</b></div><div class="kv"><span>Each morning (about)</span><b>${v.forecast}</b></div>`;
      h += `<h3>Power</h3>`;
      h += `<div class="kv"><span>Made / used now</span><b class="${v.power.outage ? 'bad' : ''}">${v.power.made.toFixed(0)} / ${v.power.used.toFixed(0)} ⚡</b></div>`;
      h += `<p class="sub">Includes ${v.power.base} ⚡ from the old town grid. Desks, shops and gadgets need more: solar panels (daytime), wind turbines or generators (day and night).</p>`;
      if (v.power.outage) h += `<p class="bad">Power cut! Residents are unhappy and powered things stop working.</p>`;
      else if (v.power.nightShort) h += `<p class="bad">Not enough power at night: solar stops after sunset.</p>`;
    } else if (this.tab === 'people') {
      h += v.residents.length
        ? `<div class="people">${v.residents
            .map(
              (r) =>
                `<div class="person"><span class="dot" style="background:#${r.shirt.toString(16).padStart(6, '0')}"></span><div class="pi"><b>${escapeHtml(
                  r.name,
                )}</b> ${face(r.happy)} ${Math.round(r.happy)}%<div class="sub">${escapeHtml(r.home)} · ${escapeHtml(r.job)}</div>${
                  r.note ? `<div class="note">${escapeHtml(r.note)}</div>` : ''
                }</div></div>`,
            )
            .join('')}</div>`
        : `<div class="empty">No residents yet. Build a home: a room with a bed, a toilet and a fridge.</div>`;
    } else {
      h += v.units.length
        ? `<div class="units">${v.units
            .map(
              (u) =>
                `<div class="unit${u.ok ? '' : ' bad'}"><span class="ui">${u.icon}</span><div><b>${escapeHtml(u.title)}</b><div class="sub">${escapeHtml(u.detail)}</div>${
                  u.missing ? `<div class="note">Needs: ${escapeHtml(u.missing)}</div>` : ''
                }</div></div>`,
            )
            .join('')}</div>`
        : `<div class="empty">No buildings yet. Furniture inside walls and a roof makes a building.</div>`;
      h += `<p class="hint">Homes: bed + toilet + fridge or stove. Offices: computer desks. Shops: counter + shelf. Cafés: café counter + café table. Parks: a bench near trees.</p>`;
    }
    this.body.innerHTML = h;
    this.body.scrollTop = top;
  }
}

export class ReportCard {
  readonly el: HTMLDivElement;
  onClose: () => void = () => {};

  constructor(parent: HTMLElement) {
    const el = document.createElement('div');
    el.className = 'overlay hidden report';
    parent.appendChild(el);
    this.el = el;
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  get visible(): boolean {
    return !this.el.classList.contains('hidden');
  }

  show(r: DayReport, money: string, pop: number, happy: number): void {
    const fmt = (v: number) => `${v < 0 ? '−' : '+'}$${Math.abs(v).toFixed(Number.isInteger(v) ? 0 : 2)}`;
    const list = (title: string, items: string[], cls = '') =>
      items.length ? `<h3>${title}</h3><ul class="${cls}">${items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>` : '';
    this.el.innerHTML = `
      <div class="card">
        <h2>☀️ Good morning! Day ${r.day}</h2>
        <p>${ICONS.people} ${pop} resident${pop === 1 ? '' : 's'}${pop ? ` · ${face(happy)} ${Math.round(happy)}% happy` : ''}</p>
        <div class="ledger">${
          r.lines.length
            ? r.lines.map(([l, v]) => `<div class="kv"><span>${escapeHtml(l)}</span><b class="${v < 0 ? 'bad' : 'good'}">${fmt(v)}</b></div>`).join('')
            : `<div class="sub">No money moved yesterday.</div>`
        }<div class="kv total"><span>Total</span><b class="${r.total < 0 ? 'bad' : 'good'}">${fmt(Math.round(r.total * 100) / 100)}</b></div>
        <div class="kv"><span>Money now</span><b>${money}</b></div></div>
        ${list('Moved in 🏠', r.movedIn, 'good')}
        ${list('Moved out', r.movedOut, 'bad')}
        ${list('Missed requests', r.failed, 'bad')}
        ${list('Watch out', r.warnings, 'warn')}
        ${list('New requests', r.newGoals)}
        <div class="col" style="margin-top:14px"><button class="btn go" data-a="ok">Let's go!</button></div>
      </div>`;
    this.el.classList.remove('hidden');
    this.el.querySelector('[data-a="ok"]')!.addEventListener('click', () => this.onClose());
  }

  hide(): void {
    this.el.classList.add('hidden');
  }
}
