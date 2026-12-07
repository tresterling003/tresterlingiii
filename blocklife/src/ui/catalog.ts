// Build catalog: a bottom sheet with Kits / Blocks / Home / Tech tabs, 3D thumbnails, prices,
// lock badges, the kit material picker and the tier unlock button. Plus the quick material
// popover that opens from the chip above the hotbar.
import type { Item } from '../build/items';
import { ICONS } from './icons';
import { escapeHtml } from './overlays';

export type CatTab = 'kits' | 'blocks' | 'home' | 'tech';

export interface CatEntry {
  item: Item;
  name: string;
  desc: string;
  price: string;
  tierName: string;
  locked: boolean;
  icon: string;
  sel: boolean;
}

export interface MatEntry {
  id: number;
  name: string;
  icon: string;
  locked: boolean;
  tierName: string;
}

export interface TierInfo {
  current: string;
  next: { name: string; cost: string } | null;
  money: string;
  creative: boolean;
  afford: boolean;
}

export interface CatalogHost {
  entries(tab: CatTab): CatEntry[];
  materials(): MatEntry[];
  kitMat(): number;
  setKitMat(m: number): void;
  tierInfo(): TierInfo;
  unlockNext(): void;
  pick(item: Item): void;
  close(): void;
}

const TABS: [CatTab, string][] = [
  ['kits', 'Kits'],
  ['blocks', 'Blocks'],
  ['home', 'Home'],
  ['tech', 'Tech'],
];

export class Catalog {
  readonly el: HTMLDivElement;
  private host: CatalogHost;
  tab: CatTab = 'kits';
  private body: HTMLElement;
  private head: HTMLElement;
  private entries: CatEntry[] = [];

  constructor(parent: HTMLElement, host: CatalogHost) {
    this.host = host;
    const el = document.createElement('div');
    el.className = 'sheet-wrap hidden';
    el.innerHTML = `
      <div class="sheet" role="dialog" aria-label="Build catalog">
        <div class="sheet-top">
          <div class="tabs">${TABS.map(([k, l]) => `<button class="tab" data-tab="${k}">${l}</button>`).join('')}</div>
          <button class="btn icon-btn small" data-close aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="sheet-head"></div>
        <div class="sheet-body scroll"></div>
      </div>`;
    parent.appendChild(el);
    this.el = el;
    this.body = el.querySelector('.sheet-body')!;
    this.head = el.querySelector('.sheet-head')!;
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === el) this.host.close();
    });
    el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-tab],[data-close],[data-i],[data-m],[data-unlock]') as HTMLElement | null;
      if (!t) return;
      if (t.dataset.tab) {
        this.tab = t.dataset.tab as CatTab;
        this.body.scrollTop = 0;
        this.render();
      } else if (t.dataset.close !== undefined) this.host.close();
      else if (t.dataset.i !== undefined) {
        const en = this.entries[Number(t.dataset.i)];
        if (en) this.host.pick(en.item);
      } else if (t.dataset.m !== undefined) {
        this.host.setKitMat(Number(t.dataset.m));
        this.render();
      } else if (t.dataset.unlock !== undefined) {
        this.host.unlockNext();
        this.render();
      }
    });
  }

  get visible(): boolean {
    return !this.el.classList.contains('hidden');
  }

  open(tab?: CatTab): void {
    if (tab) this.tab = tab;
    this.el.classList.remove('hidden');
    this.render();
  }

  hide(): void {
    this.el.classList.add('hidden');
  }

  /** Re-render in place (thumbnails arrived, money changed…). */
  refresh(): void {
    if (this.visible) this.render();
  }

  private render(): void {
    this.el.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const ti = this.host.tierInfo();
    let head = `<div class="tier-banner">`;
    if (ti.creative) head += `<span><b>Creative</b> · everything is free and unlocked</span>`;
    else {
      head += `<span>Tier <b>${ti.current}</b> · ${ti.money}</span>`;
      if (ti.next)
        head += `<button class="btn gold small" data-unlock ${ti.afford ? '' : 'disabled'}>${ICONS.lock} Unlock ${ti.next.name} · ${ti.next.cost}</button>`;
      else head += `<span class="sub">All tiers unlocked</span>`;
    }
    head += `</div>`;
    if (this.tab === 'kits') {
      const cur = this.host.kitMat();
      head += `<div class="mat-row"><span class="lbl">Material</span><div class="mats">${this.host
        .materials()
        .map(
          (m) =>
            `<button class="mat${m.id === cur ? ' on' : ''}${m.locked ? ' locked' : ''}" data-m="${m.id}" title="${escapeHtml(m.name)}${
              m.locked ? ` (${m.tierName} tier)` : ''
            }" aria-label="${escapeHtml(m.name)}"><img src="${m.icon}" alt="">${m.locked ? `<span class="lock">${ICONS.lock}</span>` : ''}</button>`,
        )
        .join('')}</div></div>`;
    }
    this.head.innerHTML = head;
    this.entries = this.host.entries(this.tab);
    if (!this.entries.length) {
      this.body.innerHTML = `<div class="empty">${
        this.tab === 'home' ? 'Beds, sofas, fridges and more move in with the life sim.' : 'Computers, server racks and power arrive with the life sim.'
      }</div>`;
      return;
    }
    this.body.innerHTML = `<div class="cat-grid">${this.entries
      .map(
        (en, i) => `
        <button class="cat-card${en.locked ? ' locked' : ''}${en.sel ? ' sel' : ''}" data-i="${i}" title="${escapeHtml(en.desc)}">
          <span class="thumb">${en.icon ? `<img src="${en.icon}" alt="">` : ''}</span>
          <span class="nm">${escapeHtml(en.name)}</span>
          <span class="pr">${en.locked ? `${ICONS.lock}${en.tierName}` : en.price}</span>
        </button>`,
      )
      .join('')}</div>`;
  }
}

/** Small material picker that pops up from the chip above the hotbar. */
export class MatPopover {
  readonly el: HTMLDivElement;
  onPick: (m: number) => void = () => {};
  onClose: () => void = () => {};

  constructor(parent: HTMLElement) {
    const el = document.createElement('div');
    el.className = 'mat-pop-wrap hidden';
    parent.appendChild(el);
    this.el = el;
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === el) this.onClose();
    });
    el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-m]') as HTMLElement | null;
      if (t) this.onPick(Number(t.dataset.m));
    });
  }

  get visible(): boolean {
    return !this.el.classList.contains('hidden');
  }

  show(list: MatEntry[], cur: number): void {
    this.el.innerHTML = `<div class="mat-pop"><div class="mats">${list
      .map(
        (m) =>
          `<button class="mat${m.id === cur ? ' on' : ''}${m.locked ? ' locked' : ''}" data-m="${m.id}" title="${escapeHtml(m.name)}" aria-label="${escapeHtml(
            m.name,
          )}"><img src="${m.icon}" alt="">${m.locked ? `<span class="lock">${ICONS.lock}</span>` : ''}</button>`,
      )
      .join('')}</div></div>`;
    this.el.classList.remove('hidden');
  }

  hide(): void {
    this.el.classList.add('hidden');
  }
}
