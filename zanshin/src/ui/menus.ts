import { h, clear } from './dom';
import type { Game } from '../game/game';
import type { CharacterDef, GearItem, Item, Slot, StackItem, ZoneId, Element, Weapon, MoveStyle, Path, Look } from '../types';
import { PATHS, MENTORS, WEAPONS, MOVES, HAIR_STYLES, BUILDS, HAIR_COLORS, SKINS, EYES, OUTFITS, ACCENTS, MASKS, randomCharacter, mentorById } from '../data/creator';
import { ELEMENTS, jutsuFor } from '../data/jutsu';
import { ITEMS, RECIPES, MARKET, RARITY, SLOT_NAMES, SLOT_ICONS, type Recipe } from '../data/items';
import { SKILLS, JUTSU_MAX_RANK, skillCost, derive, xpToNext, SLOTS, MAX_LEVEL } from '../systems/stats';
import { QUESTS } from '../data/quests';
import { activeQuest, stepProgressText } from '../systems/quests';
import { FEATS } from '../systems/feats';
import { knownRecipes, missingFor, canCraft, craft, useItem } from '../systems/crafting';
import { equip, unequip, totalWeight, capacity, itemWeight, removeByUid, countItem, addStack, removeStack, gearScore } from '../systems/inventory';
import { loadSave, deleteSave, writeSave } from '../core/save';
import { ZONE_INFO } from '../world/zones';
import { ENEMIES } from '../data/enemies';
import { formatNumber } from '../core/math';

interface Screen {
  el: HTMLElement;
  back?: () => void;
  tab?: (d: number) => void;
}

const HUB_TABS = [
  { id: 'character', label: 'Character', icon: '👤' },
  { id: 'inventory', label: 'Inventory', icon: '🎒' },
  { id: 'jutsu', label: 'Jutsu & Skills', icon: '✦' },
  { id: 'quests', label: 'Quests', icon: '📜' },
  { id: 'map', label: 'Map & Travel', icon: '🗺️' },
  { id: 'feats', label: 'Feats', icon: '🏆' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
];

const NAMES = ['Ren', 'Sora', 'Hikari', 'Kaede', 'Daiki', 'Yuki', 'Rin', 'Takeo', 'Asuka', 'Haru', 'Kenji', 'Mio', 'Riku', 'Nao', 'Shin', 'Akira', 'Hana', 'Jiro', 'Emi', 'Kazu'];

function money(n: number) {
  return `${formatNumber(n)} 両`;
}

/** All full-screen and panel menus, with gamepad / keyboard focus navigation. */
export class Menus {
  readonly root: HTMLElement;
  private g: Game;
  private screen: Screen | null = null;
  private focused: HTMLElement | null = null;
  private loadingEl: HTMLElement;
  private hubTab = 'character';
  private typeT = 0;
  private typeTarget = '';
  private typeEl: HTMLElement | null = null;

  constructor(parent: HTMLElement, g: Game) {
    this.g = g;
    this.root = h('div', 'menus');
    this.loadingEl = h('div', 'loading', h('div', 'ld-glyph', '残'), h('div', 'ld-text'), h('div', 'ld-tip'));
    parent.append(this.root, this.loadingEl);
    this.root.addEventListener('pointermove', (e) => {
      const t = (e.target as HTMLElement).closest('[data-f]') as HTMLElement | null;
      if (t && t !== this.focused && e.pointerType === 'mouse') this.focus(t, false);
    });
  }

  get isOpen() {
    return !!this.screen;
  }

  // ---------------------------------------------------------------------------------
  // navigation
  private open(s: Screen) {
    this.screen?.el.remove();
    this.screen = s;
    this.root.append(s.el);
    this.root.classList.add('on');
    this.focused = null;
    requestAnimationFrame(() => this.autoFocus());
  }

  close() {
    this.screen?.el.remove();
    this.screen = null;
    this.focused = null;
    this.typeEl = null;
    this.root.classList.remove('on');
  }

  private autoFocus() {
    if (!this.screen) return;
    const pref = this.screen.el.querySelector('[data-autofocus]') as HTMLElement | null;
    const first = pref ?? this.items()[0];
    if (first) this.focus(first, false);
  }

  private items(): HTMLElement[] {
    if (!this.screen) return [];
    return Array.from(this.screen.el.querySelectorAll<HTMLElement>('[data-f]')).filter((e) => e.offsetParent !== null && !e.hasAttribute('disabled'));
  }

  private focus(el: HTMLElement, scroll = true) {
    this.focused?.classList.remove('focus');
    this.focused = el;
    el.classList.add('focus');
    if (scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private move(dx: number, dy: number) {
    const items = this.items();
    if (!items.length) return;
    if (!this.focused || !items.includes(this.focused)) {
      this.focus(items[0]);
      return;
    }
    const r = this.focused.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best: HTMLElement | null = null;
    let bs = Infinity;
    for (const it of items) {
      if (it === this.focused) continue;
      const b = it.getBoundingClientRect();
      const x = b.left + b.width / 2 - cx, y = b.top + b.height / 2 - cy;
      const along = x * dx + y * dy;
      if (along <= 2) continue;
      const across = Math.abs(x * dy - y * dx);
      const s = along + across * 2.2;
      if (s < bs) {
        bs = s;
        best = it;
      }
    }
    if (best) {
      this.focus(best);
      this.g.audio.ui('click');
    }
  }

  update(dt: number) {
    // dialog typewriter
    if (this.typeEl && this.typeEl.textContent!.length < this.typeTarget.length) {
      this.typeT += dt * 55;
      this.typeEl.textContent = this.typeTarget.slice(0, Math.floor(this.typeT));
    }
    if (!this.screen) return;
    const inp = this.g.input;
    const typing = document.activeElement?.tagName === 'INPUT';
    if (!typing) {
      if (inp.pressed('uiUp')) this.move(0, -1);
      if (inp.pressed('uiDown')) this.move(0, 1);
      if (inp.pressed('uiLeft')) this.move(-1, 0);
      if (inp.pressed('uiRight')) this.move(1, 0);
      if (inp.pressed('uiOk') && this.focused) {
        inp.consume('uiOk');
        inp.consume('jump');
        this.focused.click();
      }
    }
    if (inp.pressed('uiTabL') && this.screen.tab && !typing) this.screen.tab(-1);
    if (inp.pressed('uiTabR') && this.screen.tab && !typing) this.screen.tab(1);
    if ((inp.pressed('uiBack') || (inp.pressed('pause') && this.g.state === 'menu')) && this.screen?.back) {
      inp.consume('uiBack');
      inp.consume('pause');
      if (typing) (document.activeElement as HTMLElement).blur();
      else this.screen.back();
    }
  }

  private btn(label: string | Node, onClick: () => void, cls = 'btn', attrs: Record<string, unknown> = {}) {
    const b = h('button', { class: cls, 'data-f': '', ...attrs }, label);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      this.g.audio.ui('click');
      onClick();
    });
    return b;
  }

  loading(on: boolean, name = '') {
    this.loadingEl.classList.toggle('on', on);
    if (on) {
      (this.loadingEl.children[1] as HTMLElement).textContent = `Travelling to ${name}…`;
      const tips = [
        'Light, light, heavy launches enemies into the air. Jump after them for an air combo!',
        'Dodge just before a hit lands for a Perfect Dodge and slow motion.',
        'Press block just as an attack lands to Parry and stagger the attacker.',
        'Red flashes mean an unblockable attack: dodge it!',
        'While stunned or knocked down, press dodge to Substitute (25 ki).',
        'Hold heavy to charge a crescent wave.',
        'Spirit Shards hide on rooftops and peaks. Climb everything.',
        'Craft Tier 1 armour at the Forge using ore and silk.',
        'Overweight bags slow you down. Sell junk at the Marketplace.',
      ];
      (this.loadingEl.children[2] as HTMLElement).textContent = '💡 ' + tips[Math.floor(Math.random() * tips.length)];
    }
  }

  // ---------------------------------------------------------------------------------
  // Title
  showTitle() {
    const save = loadSave();
    const el = h('div', 'scr title');
    const logo = h('div', 'logo', h('div', 'logo-k', '残心'), h('div', 'logo-main', 'ZANSHIN'), h('div', 'logo-sub', 'SHINOBI UNIVERSE ONLINE'));
    const menu = h('div', 'title-menu');
    if (save) {
      menu.append(this.btn(h('span', {}, 'Continue', h('small', {}, `${save.char.name} · Lv ${save.level} · ${ZONE_INFO[save.zone].name}`)), () => {
        this.close();
        this.g.continueGame(save);
      }, 'btn big primary', { 'data-autofocus': '' }));
    }
    menu.append(this.btn(save ? 'New Character' : 'Play', () => {
      if (save && !confirm('Start a new character? Your current save will be replaced when you finish the creator.')) return;
      this.g.startCreator();
    }, save ? 'btn big' : 'btn big primary', save ? {} : { 'data-autofocus': '' }));
    menu.append(this.btn('Settings', () => this.showSettingsStandalone(), 'btn'));
    menu.append(this.btn('Controls', () => this.showControls(() => this.showTitle()), 'btn'));
    const dev = h('div', 'title-dev', '🎮 Controller · ⌨️ Keyboard & mouse · 📱 Touch');
    const foot = h('div', 'title-foot', 'An original fan-made anime action RPG. Not affiliated with any existing franchise.');
    el.append(logo, menu, dev, foot);
    this.open({ el });
  }

  private showSettingsStandalone() {
    const el = h('div', 'scr panel-scr');
    const body = h('div', 'panel');
    body.append(h('h2', {}, 'Settings'), this.settingsBody(true), this.btn('Back', () => this.showTitle(), 'btn'));
    el.append(body);
    this.open({ el, back: () => this.showTitle() });
  }

  showControls(back: () => void) {
    const el = h('div', 'scr panel-scr');
    const body = h('div', 'panel wide');
    body.append(h('h2', {}, 'Controls'), this.controlsBody(), this.btn('Back', back, 'btn', { 'data-autofocus': '' }));
    el.append(body);
    this.open({ el, back });
  }

  private controlsBody() {
    const rows: [string, string, string, string][] = [
      ['Move', 'WASD / arrows', 'Left stick', 'Left half: floating stick'],
      ['Camera', 'Mouse (click to capture)', 'Right stick', 'Drag right side'],
      ['Light attack', 'Left mouse', 'X', '⚔'],
      ['Heavy attack (hold = charge)', 'Right mouse', 'Y', '💥'],
      ['Jump / double jump / glide (hold)', 'Space', 'A', '⤒'],
      ['Dodge (hold = sprint) · air dash', 'Shift', 'B', '💨'],
      ['Block / parry (tap on hit)', 'Q / Ctrl', 'LB', '🛡'],
      ['Jutsu 1–4', '1 2 3 4', 'RB + X / Y / B / A', '1–4'],
      ['Ultimate', 'R', 'RB + LB', '奥'],
      ['Throw shuriken', 'F', 'RT', '✴'],
      ['Lock-on / switch target', 'Tab · Z / X', 'LT · D-pad ← →', '◎'],
      ['Interact / talk', 'E', 'D-pad ↑', '✋'],
      ['Eat ration / ki pill', 'H', 'D-pad ↓', '🍙'],
      ['Substitution (when hit, 25 ki)', 'Shift', 'B', '💨'],
      ['Menu · Map · Bag', 'Esc · M · I', 'Start · View', '☰ 🗺️ 🎒'],
    ];
    const t = h('table', 'controls');
    t.append(h('tr', {}, h('th', {}, 'Action'), h('th', {}, '⌨️ Keyboard'), h('th', {}, '🎮 Controller'), h('th', {}, '📱 Touch')));
    for (const r of rows) t.append(h('tr', {}, ...r.map((c) => h('td', {}, c))));
    const combos = h('div', 'combos',
      h('h3', {}, 'Combos'),
      h('p', {}, '⚔ ⚔ ⚔ ⚔ – full string · ⚔ ⚔ 💥 – launcher (then jump or keep 💥 held to follow) · ⚔×4 then 💥 – ground slam · in the air: ⚔ ⚔ ⚔ – air combo, 💥 – dive slam · hold 💥 – crescent wave'),
    );
    return h('div', 'ctl-wrap', t, combos);
  }

  // ---------------------------------------------------------------------------------
  // Character creator
  showCreator() {
    const char: CharacterDef = randomCharacter();
    char.name = '';
    let step = 0;
    const steps = ['Path', 'Mentor', 'Element', 'Weapon', 'Movement', 'Look', 'Name'];
    const el = h('div', 'scr creator');
    const nav = h('div', 'cr-steps');
    const panel = h('div', 'cr-panel');
    const footer = h('div', 'cr-foot');
    const info = h('div', 'cr-info');
    el.append(h('div', 'cr-side', h('div', 'cr-title', 'Create your Shinobi'), nav, panel, footer), info);
    const refresh = () => this.g.setPreview(char);
    refresh();

    const card = (title: string, sub: string, selected: boolean, onClick: () => void, extra?: Node, color?: string) => {
      const b = this.btn(h('div', 'card-in', extra ?? '', h('div', 'card-t', title), h('div', 'card-s', sub)), onClick, `card${selected ? ' sel' : ''}`);
      if (color) b.style.setProperty('--c', color);
      return b;
    };
    const swatches = (label: string, list: string[], cur: string, set: (c: string) => void) => {
      const row = h('div', 'sw-row', h('div', 'sw-label', label));
      const box = h('div', 'sw-box');
      for (const c of list) {
        const b = this.btn('', () => {
          set(c);
          refresh();
          render();
        }, `sw${c === cur ? ' sel' : ''}`);
        b.style.background = c;
        box.append(b);
      }
      row.append(box);
      return row;
    };
    const chips = (label: string, list: string[], cur: number, set: (i: number) => void) => {
      const row = h('div', 'sw-row', h('div', 'sw-label', label));
      const box = h('div', 'sw-box');
      list.forEach((name, i) => box.append(this.btn(name, () => {
        set(i);
        refresh();
        render();
      }, `chip${i === cur ? ' sel' : ''}`)));
      row.append(box);
      return row;
    };
    const toggle = (label: string, key: 'headband' | 'scarf' | 'coat') =>
      this.btn(`${char.look[key] ? '☑' : '☐'} ${label}`, () => {
        char.look[key] = !char.look[key];
        refresh();
        render();
      }, `chip${char.look[key] ? ' sel' : ''}`);

    const render = () => {
      clear(nav);
      steps.forEach((s, i) => nav.append(this.btn(`${i + 1}. ${s}`, () => {
        step = i;
        render();
      }, `cr-step${i === step ? ' sel' : ''}${i < step ? ' done' : ''}`)));
      clear(panel);
      clear(info);
      const keepFocus = this.focused?.textContent;
      switch (step) {
        case 0:
          panel.append(h('h3', {}, 'Choose your path'));
          for (const id of ['guardian', 'outlaw'] as Path[]) {
            const p = PATHS[id];
            panel.append(card(p.name, p.tagline, char.path === id, () => {
              char.path = id;
              if (mentorById(char.mentor).path !== id) char.mentor = MENTORS.find((m) => m.path === id)!.id;
              render();
            }, h('div', 'card-icon', id === 'guardian' ? '🏮' : '🗡️'), p.color));
          }
          info.append(h('h2', {}, PATHS[char.path].name), h('p', {}, PATHS[char.path].desc), h('p', 'muted', 'Your path changes how characters speak to you in the story.'));
          break;
        case 1:
          panel.append(h('h3', {}, 'Choose a mentor'));
          for (const m of MENTORS.filter((x) => x.path === char.path)) {
            panel.append(card(m.name, `${m.title} · ${m.bonus}`, char.mentor === m.id, () => {
              char.mentor = m.id;
              char.element = m.element;
              char.weapon = m.weapon;
              render();
              refresh();
            }, h('div', 'card-icon', ELEMENTS[m.element].glyph), ELEMENTS[m.element].css));
          }
          {
            const m = mentorById(char.mentor);
            info.append(h('h2', {}, m.name), h('div', 'muted', m.title), h('blockquote', {}, `“${m.quote}”`), h('p', {}, `Bonus: ${m.bonus}`), h('p', 'muted', `Mentors suggest a style (${ELEMENTS[m.element].name}, ${WEAPONS[m.weapon].name}). You can change it in the next steps.`));
          }
          break;
        case 2:
          panel.append(h('h3', {}, 'Choose your element'));
          for (const id of Object.keys(ELEMENTS) as Element[]) {
            const e = ELEMENTS[id];
            panel.append(card(`${e.name} · ${e.art}`, e.desc, char.element === id, () => {
              char.element = id;
              render();
            }, h('div', 'card-icon', e.glyph), e.css));
          }
          {
            const list = h('div', 'jlist');
            for (const j of jutsuFor(char.element)) list.append(h('div', 'jrow', h('b', {}, j.slot === 4 ? `ULT · ${j.name}` : j.name), h('span', {}, j.desc)));
            info.append(h('h2', {}, ELEMENTS[char.element].art), list);
          }
          break;
        case 3:
          panel.append(h('h3', {}, 'Choose your weapon'));
          for (const id of Object.keys(WEAPONS) as Weapon[]) {
            const w = WEAPONS[id];
            panel.append(card(w.name, w.desc, char.weapon === id, () => {
              char.weapon = id;
              render();
              refresh();
            }, h('div', 'card-icon', w.icon)));
          }
          info.append(h('h2', {}, WEAPONS[char.weapon].name), h('p', {}, WEAPONS[char.weapon].desc));
          break;
        case 4:
          panel.append(h('h3', {}, 'Choose a movement style'));
          for (const id of Object.keys(MOVES) as MoveStyle[]) {
            const m = MOVES[id];
            panel.append(card(m.name, m.desc, char.move === id, () => {
              char.move = id;
              render();
            }, h('div', 'card-icon', m.icon)));
          }
          info.append(h('h2', {}, MOVES[char.move].name), h('p', {}, MOVES[char.move].desc), h('p', 'muted', 'Every style can wall-run, air dash and sprint (hold dodge).'));
          break;
        case 5: {
          const L = char.look;
          panel.append(
            h('h3', {}, 'Appearance'),
            chips('Build', BUILDS, L.build, (i) => (L.build = i)),
            chips('Hair', HAIR_STYLES, L.hairStyle, (i) => (L.hairStyle = i)),
            swatches('Hair colour', HAIR_COLORS, L.hairColor, (c) => (L.hairColor = c)),
            swatches('Skin', SKINS, L.skin, (c) => (L.skin = c)),
            swatches('Eyes', EYES, L.eyes, (c) => (L.eyes = c)),
            swatches('Outfit', OUTFITS, L.outfit, (c) => (L.outfit = c)),
            swatches('Trim', OUTFITS, L.outfit2, (c) => (L.outfit2 = c)),
            swatches('Accent', ACCENTS, L.accent, (c) => (L.accent = c)),
            chips('Mask', MASKS.filter((m) => m.starter).map((m) => m.name), Math.max(0, MASKS.filter((m) => m.starter).findIndex((m) => m.id === L.mask)), (i) => (L.mask = MASKS.filter((m) => m.starter)[i].id)),
            h('div', 'sw-row', h('div', 'sw-label', 'Extras'), h('div', 'sw-box', toggle('Headband', 'headband'), toggle('Scarf', 'scarf'), toggle('Coat', 'coat'))),
          );
          break;
        }
        case 6: {
          panel.append(h('h3', {}, 'Name your shinobi'));
          const input = h('input', { class: 'name-in', maxlength: '16', placeholder: 'Enter a name', value: char.name, 'data-f': '' }) as HTMLInputElement;
          input.addEventListener('input', () => (char.name = input.value.replace(/[<>]/g, '')));
          input.addEventListener('click', () => input.focus());
          panel.append(input, this.btn('🎲 Random name', () => {
            char.name = NAMES[Math.floor(Math.random() * NAMES.length)];
            input.value = char.name;
          }, 'btn'));
          const m = mentorById(char.mentor);
          info.append(h('h2', {}, 'Summary'), h('div', 'summary',
            h('div', {}, `Path: ${PATHS[char.path].name}`),
            h('div', {}, `Mentor: ${m.name}`),
            h('div', {}, `Element: ${ELEMENTS[char.element].name}`),
            h('div', {}, `Weapon: ${WEAPONS[char.weapon].name}`),
            h('div', {}, `Movement: ${MOVES[char.move].name}`),
          ));
          break;
        }
      }
      clear(footer);
      footer.append(
        this.btn(step === 0 ? 'Title' : 'Back', () => {
          if (step === 0) {
            this.g.setPreview(null);
            this.g.state = 'title';
            this.showTitle();
          } else {
            step--;
            render();
          }
        }, 'btn'),
        this.btn('🎲', () => {
          const keepName = char.name;
          Object.assign(char, randomCharacter(), { name: keepName });
          refresh();
          render();
        }, 'btn icon', { title: 'Randomize' }),
        this.btn(step === steps.length - 1 ? 'Begin ▶' : 'Next ▶', () => {
          if (step < steps.length - 1) {
            step++;
            render();
            return;
          }
          if (!char.name.trim()) char.name = NAMES[Math.floor(Math.random() * NAMES.length)];
          char.name = char.name.trim().slice(0, 16);
          this.close();
          this.g.newGame(structuredClone(char));
        }, 'btn primary', { 'data-autofocus': '' }),
      );
      // restore focus on re-render
      requestAnimationFrame(() => {
        const items = this.items();
        const again = keepFocus ? items.find((i) => i.textContent === keepFocus) : null;
        if (again) this.focus(again, false);
        else if (!this.focused || !this.focused.isConnected) this.autoFocus();
      });
    };
    render();
    this.open({
      el,
      back: () => {
        if (step > 0) {
          step--;
          render();
        }
      },
      tab: (d) => {
        step = Math.max(0, Math.min(steps.length - 1, step + d));
        render();
      },
    });
  }

  // ---------------------------------------------------------------------------------
  // Pause hub
  openHub(tab = 'character') {
    if (tab === 'hub') tab = this.hubTab;
    this.hubTab = HUB_TABS.some((t) => t.id === tab) ? tab : 'character';
    const el = h('div', 'scr hub');
    const tabs = h('div', 'hub-tabs');
    const body = h('div', 'hub-body');
    const head = h('div', 'hub-head');
    el.append(head, tabs, body);
    const render = () => {
      const s = this.g.save;
      clear(head);
      head.append(
        h('div', 'hh-name', `${s.char.name}`, h('span', {}, ` Lv ${s.level} · ${PATHS[s.char.path].name} · ${ELEMENTS[s.char.element].art}`)),
        h('div', 'hh-right', h('span', 'hh-mon', money(s.mon)), h('span', 'hh-cr', `CR ${derive(s).cr}`), h('span', 'hh-sp', s.skillPoints ? `✦ ${s.skillPoints} skill pt` : ''), this.btn('✕', () => this.closeHub(), 'btn icon close')),
      );
      clear(tabs);
      tabs.append(h('span', 'tabhint', this.g.input.device === 'pad' ? 'LB' : 'Q'));
      for (const t of HUB_TABS) tabs.append(this.btn(`${t.icon} ${t.label}`, () => {
        this.hubTab = t.id;
        render();
      }, `tab${t.id === this.hubTab ? ' sel' : ''}`));
      tabs.append(h('span', 'tabhint', this.g.input.device === 'pad' ? 'RB' : 'E'));
      clear(body);
      switch (this.hubTab) {
        case 'character': body.append(this.characterTab(render)); break;
        case 'inventory': body.append(this.inventoryTab(render)); break;
        case 'jutsu': body.append(this.jutsuTab(render)); break;
        case 'quests': body.append(this.questsTab()); break;
        case 'map': body.append(this.mapTab()); break;
        case 'feats': body.append(this.featsTab()); break;
        case 'settings': body.append(this.settingsTab()); break;
      }
      requestAnimationFrame(() => {
        if (!this.focused || !this.focused.isConnected) {
          const sel = tabs.querySelector('.tab.sel') as HTMLElement | null;
          const first = body.querySelector('[data-f]') as HTMLElement | null;
          if (first) this.focus(first, false);
          else if (sel) this.focus(sel, false);
        }
      });
    };
    render();
    this.open({
      el,
      back: () => this.closeHub(),
      tab: (d) => {
        const i = HUB_TABS.findIndex((t) => t.id === this.hubTab);
        this.hubTab = HUB_TABS[(i + d + HUB_TABS.length) % HUB_TABS.length].id;
        this.focused = null;
        this.g.audio.ui('click');
        render();
      },
    });
  }

  private closeHub() {
    this.close();
    this.g.audio.ui('back');
    this.g.resume();
  }

  private gearRow(g: GearItem | undefined, slot: Slot) {
    if (!g) return h('div', 'gear-empty', `${SLOT_ICONS[slot]} ${SLOT_NAMES[slot]}: empty`);
    const st = g.stats;
    const parts = [st.might && `Might ${Math.round(st.might)}`, st.vitality && `Vit ${Math.round(st.vitality)}`, st.defense && `Def ${Math.round(st.defense)}`, st.focus && `Focus ${Math.round(st.focus)}`, st.crit && `Crit ${st.crit.toFixed(1)}%`].filter(Boolean);
    return h('div', 'gear-info', h('div', { class: 'gear-name', style: { color: RARITY[g.rarity].color } }, `${SLOT_ICONS[slot]} ${g.name}`), h('div', 'gear-stats', `iLv ${g.level} · ${parts.join(' · ')}`));
  }

  private characterTab(render: () => void) {
    const s = this.g.save;
    const d = derive(s);
    const wrap = h('div', 'cols3');
    const eq = h('div', 'col', h('h3', {}, 'Equipment'));
    for (const slot of SLOTS) {
      const g = s.equipped[slot];
      const row = h('div', 'eq-row', h('div', 'eq-slot', SLOT_NAMES[slot]), this.gearRow(g, slot));
      if (g) row.append(this.btn('Unequip', () => {
        unequip(s, slot);
        this.g.refreshCharacter();
        render();
      }, 'btn small'));
      eq.append(row);
    }
    const st = h('div', 'col', h('h3', {}, 'Stats'));
    const rows: [string, string][] = [
      ['Combat Rating', String(d.cr)],
      ['Max Health', String(d.maxHp)],
      ['Max Ki', String(d.maxKi)],
      ['Might', String(Math.round(d.stats.might))],
      ['Vitality', String(Math.round(d.stats.vitality))],
      ['Defense', `${Math.round(d.stats.defense)} (−${Math.round(d.reduction * 100)}% dmg)`],
      ['Focus', String(Math.round(d.stats.focus))],
      ['Critical', `${Math.round(d.critChance * 100)}%`],
      ['Move speed', `${Math.round(d.speedMul * 100)}%`],
      ['Level', `${s.level}${s.level < MAX_LEVEL ? ` · ${s.xp}/${xpToNext(s.level)} XP` : ' (max)'}`],
      ['Mentor', `${mentorById(s.char.mentor).name} (${mentorById(s.char.mentor).bonus})`],
      ['Play time', `${Math.floor(s.playTime / 3600)}h ${Math.floor((s.playTime % 3600) / 60)}m`],
    ];
    for (const [k, v] of rows) st.append(h('div', 'stat-row', h('span', {}, k), h('b', {}, v)));
    // appearance editor
    const look = h('div', 'col', h('h3', {}, 'Look'));
    const L = s.char.look;
    const apply = () => {
      this.g.refreshCharacter();
      render();
    };
    const sw = (label: string, list: string[], key: 'hairColor' | 'outfit' | 'outfit2' | 'accent') => {
      const box = h('div', 'sw-box');
      for (const c of list) {
        const b = this.btn('', () => {
          L[key] = c;
          apply();
        }, `sw${L[key] === c ? ' sel' : ''}`);
        b.style.background = c;
        box.append(b);
      }
      return h('div', 'sw-row', h('div', 'sw-label', label), box);
    };
    look.append(sw('Hair', HAIR_COLORS, 'hairColor'), sw('Outfit', OUTFITS, 'outfit'), sw('Trim', OUTFITS, 'outfit2'), sw('Accent', ACCENTS, 'accent'));
    const masks = h('div', 'sw-box');
    for (const m of MASKS) {
      if (!s.ownedCosmetics.includes(m.id)) continue;
      masks.append(this.btn(m.name, () => {
        L.mask = m.id;
        apply();
      }, `chip${L.mask === m.id ? ' sel' : ''}`));
    }
    look.append(h('div', 'sw-row', h('div', 'sw-label', 'Mask'), masks));
    const tg = (label: string, key: 'headband' | 'scarf' | 'coat') => this.btn(`${L[key] ? '☑' : '☐'} ${label}`, () => {
      L[key] = !L[key];
      apply();
    }, `chip${L[key] ? ' sel' : ''}`);
    look.append(h('div', 'sw-row', h('div', 'sw-label', 'Extras'), h('div', 'sw-box', tg('Headband', 'headband'), tg('Scarf', 'scarf'), tg('Coat', 'coat'))));
    look.append(h('p', 'muted', 'Buy more masks at the Marketplace (Accessories).'));
    wrap.append(eq, st, look);
    return wrap;
  }

  private inventoryTab(render: () => void) {
    const s = this.g.save;
    const wrap = h('div', 'inv');
    const w = totalWeight(s.inventory), cap = capacity(s);
    const wb = h('div', 'weight', h('div', 'w-label', `Inventory & Weight · ${w.toFixed(1)} / ${cap}`), h('div', 'w-bar', h('div', { class: `w-fill${w > cap ? ' over' : ''}`, style: { width: `${Math.min(100, (w / cap) * 100)}%` } })));
    const filters = ['All', 'Gear', 'Materials', 'Consumables', 'Other'];
    const state = (this as unknown as { invFilter?: string; invSel?: string });
    const f = state.invFilter ?? 'All';
    const fbar = h('div', 'chips');
    for (const x of filters) fbar.append(this.btn(x, () => {
      state.invFilter = x;
      render();
    }, `chip${x === f ? ' sel' : ''}`));
    const list = h('div', 'inv-list');
    const detail = h('div', 'inv-detail');
    const match = (it: Item) => {
      if (f === 'All') return true;
      if (f === 'Gear') return it.kind === 'gear';
      if (it.kind === 'gear') return false;
      const k = ITEMS[it.id]?.kind;
      if (f === 'Materials') return k === 'material';
      if (f === 'Consumables') return k === 'consumable';
      return k !== 'material' && k !== 'consumable';
    };
    const items = s.inventory.filter(match).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'gear' ? -1 : 1) || (a.kind === 'gear' && b.kind === 'gear' ? b.rarity - a.rarity : 0));
    if (!items.length) list.append(h('div', 'muted', 'Nothing here yet.'));
    const showDetail = (it: Item) => {
      state.invSel = it.uid;
      clear(detail);
      if (it.kind === 'gear') {
        const cur = s.equipped[it.slot];
        detail.append(h('h3', { style: { color: RARITY[it.rarity].color } }, it.name), h('div', 'muted', `${RARITY[it.rarity].name} ${SLOT_NAMES[it.slot]} · item level ${it.level} · ${it.weight} kg`));
        const keys: (keyof GearItem['stats'])[] = ['might', 'vitality', 'defense', 'focus', 'crit'];
        const tbl = h('div', 'cmp');
        for (const k of keys) {
          const v = it.stats[k], c = cur?.stats[k] ?? 0;
          if (!v && !c) continue;
          const diff = v - c;
          tbl.append(h('div', 'cmp-row', h('span', {}, k[0].toUpperCase() + k.slice(1)), h('b', {}, k === 'crit' ? v.toFixed(1) : String(Math.round(v))), h('i', { class: diff > 0 ? 'up' : diff < 0 ? 'down' : '' }, diff ? `${diff > 0 ? '▲' : '▼'} ${Math.abs(k === 'crit' ? +diff.toFixed(1) : Math.round(diff))}` : '')));
        }
        detail.append(tbl, h('div', 'muted', cur ? `Equipped: ${cur.name} (score ${gearScore(cur)} → ${gearScore(it)})` : 'Nothing equipped in this slot.'));
        detail.append(h('div', 'row', this.btn('Equip', () => {
          equip(s, it.uid);
          this.g.refreshCharacter();
          state.invSel = undefined;
          render();
        }, 'btn primary', { 'data-autofocus': '' }), this.btn(`Sell ${money(it.value)}`, () => {
          removeByUid(s.inventory, it.uid);
          s.mon += it.value;
          this.g.audio.ui('buy');
          render();
        }, 'btn')));
      } else {
        const d = ITEMS[it.id];
        detail.append(h('h3', {}, `${d.icon} ${d.name}`), h('div', 'muted', `${d.kind} · ×${it.qty} · ${(d.weight * it.qty).toFixed(1)} kg`), h('p', {}, d.desc));
        const row = h('div', 'row');
        if (d.kind === 'consumable') row.append(this.btn('Use', () => {
          const p = this.g.player!;
          if (d.heal) p.healLeft += p.maxHp * d.heal;
          if (d.ki) p.ki = Math.min(p.maxKi, p.ki + p.maxKi * d.ki);
          removeStack(s.inventory, it.id, 1);
          this.g.audio.pickup();
          render();
        }, 'btn primary'));
        if (d.kind === 'blueprint' || d.kind === 'bag' || d.kind === 'cosmetic') row.append(this.btn(d.kind === 'blueprint' ? 'Learn' : d.kind === 'bag' ? 'Equip bag' : 'Unlock', () => {
          const r = useItem(s, it.id);
          this.g.toast(r.msg, r.ok ? 'good' : 'warn');
          render();
        }, 'btn primary'));
        if (d.kind !== 'key') {
          row.append(this.btn(`Sell 1 · ${money(d.value)}`, () => {
            removeStack(s.inventory, it.id, 1);
            s.mon += d.value;
            this.g.audio.ui('buy');
            render();
          }, 'btn'));
          if (it.qty > 1) row.append(this.btn(`Sell all · ${money(d.value * it.qty)}`, () => {
            s.mon += d.value * it.qty;
            removeStack(s.inventory, it.id, it.qty);
            this.g.audio.ui('buy');
            render();
          }, 'btn'));
        }
        detail.append(row);
      }
    };
    for (const it of items) {
      const isG = it.kind === 'gear';
      const name = isG ? it.name : `${ITEMS[it.id].icon} ${ITEMS[it.id].name}`;
      const color = isG ? RARITY[it.rarity].color : '';
      const b = this.btn(h('div', 'inv-row', h('span', { class: 'inv-name', style: { color } }, isG ? `${SLOT_ICONS[it.slot]} ${name}` : name), h('span', 'inv-q', isG ? `iLv ${it.level}` : `×${(it as StackItem).qty}`), h('span', 'inv-w', `${itemWeight(it).toFixed(1)}kg`)), () => showDetail(it), `inv-item${state.invSel === it.uid ? ' sel' : ''}`);
      list.append(b);
    }
    const sel = items.find((i) => i.uid === state.invSel) ?? items[0];
    if (sel) showDetail(sel);
    wrap.append(wb, fbar, h('div', 'inv-cols', list, detail));
    return wrap;
  }

  private jutsuTab(render: () => void) {
    const s = this.g.save;
    const wrap = h('div', 'cols2');
    const jl = h('div', 'col', h('h3', {}, `${ELEMENTS[s.char.element].art} · Skill points: ${s.skillPoints}`));
    const list = jutsuFor(s.char.element);
    list.forEach((j) => {
      const rank = s.jutsuRanks[j.slot] ?? 1;
      const locked = j.slot === 4 ? !s.ultUnlocked : s.level < j.unlock;
      const cost = skillCost(rank);
      const pips = h('div', 'pips', ...Array.from({ length: JUTSU_MAX_RANK }, (_, i) => h('i', { class: i < rank ? 'on' : '' })));
      const card = h('div', `jcard${locked ? ' locked' : ''}`, h('div', 'jc-glyph', j.slot === 4 ? '奥' : String(j.slot + 1)),
        h('div', 'jc-body', h('div', 'jc-name', `${j.name}${locked ? (j.slot === 4 ? ' 🔒 (defeat Zaruk or reach Lv 12)' : ` 🔒 Lv ${j.unlock}`) : ''}`), h('div', 'jc-desc', j.desc), h('div', 'jc-meta', j.slot === 4 ? 'Uses the ultimate meter' : `${j.cost} ki · ${j.cd}s cooldown · seals: ${j.seal}`), pips));
      if (!locked && rank < JUTSU_MAX_RANK) card.append(this.btn(`+ Rank (${cost})`, () => {
        if (s.skillPoints < cost) return this.g.toast('Not enough skill points', 'warn');
        s.skillPoints -= cost;
        s.jutsuRanks[j.slot] = rank + 1;
        this.g.audio.levelUp();
        render();
      }, `btn small${s.skillPoints >= cost ? ' primary' : ''}`));
      card.style.setProperty('--c', ELEMENTS[s.char.element].css);
      jl.append(card);
    });
    const sk = h('div', 'col', h('h3', {}, 'Skills'));
    for (const k of SKILLS) {
      const r = s.skills[k.id] ?? 0;
      const row = h('div', 'skill', h('div', 'sk-icon', k.icon), h('div', 'sk-body', h('div', 'sk-name', `${k.name} ${r}/${k.max}`), h('div', 'sk-desc', k.desc), h('div', 'pips', ...Array.from({ length: k.max }, (_, i) => h('i', { class: i < r ? 'on' : '' })))));
      if (r < k.max) row.append(this.btn('+1', () => {
        if (s.skillPoints < 1) return this.g.toast('Not enough skill points. Level up and unlock feats!', 'warn');
        s.skillPoints--;
        s.skills[k.id] = r + 1;
        this.g.audio.levelUp();
        this.g.refreshCharacter();
        render();
      }, `btn small${s.skillPoints > 0 ? ' primary' : ''}`));
      sk.append(row);
    }
    sk.append(h('p', 'muted', 'Earn skill points by levelling up (+1 each) and by unlocking every third feat.'));
    wrap.append(jl, sk);
    return wrap;
  }

  private questsTab() {
    const s = this.g.save;
    const wrap = h('div', 'cols2');
    const cur = h('div', 'col');
    const q = activeQuest(s);
    if (q) {
      cur.append(h('div', 'muted', q.chapter), h('h2', {}, q.name), h('p', {}, q.summary));
      const ol = h('ol', 'steps');
      q.steps.forEach((st, i) => ol.append(h('li', { class: i < s.quest.step ? 'done' : i === s.quest.step ? 'cur' : '' }, i === s.quest.step ? stepProgressText(s) : st.text)));
      cur.append(ol, h('div', 'muted', `Reward: ${q.reward.xp} XP · ${money(q.reward.mon)}${q.reward.gear ? ` · ${q.reward.gear.map((g) => RARITY[g.rarity].name + ' ' + SLOT_NAMES[g.slot]).join(', ')}` : ''}`));
    } else cur.append(h('h2', {}, 'All story quests complete!'), h('p', {}, 'Hunt Spirit Shards, take bounties, max your jutsu and collect every feat.'));
    if (s.bounty) {
      const b = s.bounty;
      cur.append(h('h3', {}, '📜 Bounty'), h('p', {}, `Defeat ${b.n} × ${b.target === 'any' ? 'enemies' : ENEMIES[b.target]?.name ?? b.target} in ${ZONE_INFO[b.zone].name} (${b.progress}/${b.n}) · ${money(b.reward)}`));
    }
    const done = h('div', 'col', h('h3', {}, 'Story'));
    for (const qq of QUESTS) {
      const st = s.quest.done.includes(qq.id) ? '✓' : qq.id === s.quest.active ? '▶' : '·';
      done.append(h('div', `qrow ${st === '✓' ? 'done' : st === '▶' ? 'cur' : 'future'}`, `${st} ${qq.chapter}: ${st === '·' ? '???' : qq.name}`));
    }
    wrap.append(cur, done);
    return wrap;
  }

  unlockedZones(): ZoneId[] {
    const s = this.g.save;
    const out = new Set<ZoneId>(['village']);
    for (const q of QUESTS) {
      if (!s.quest.done.includes(q.id) && s.quest.active !== q.id) continue;
      for (const st of q.steps) if (st.t === 'travel') out.add(st.zone);
    }
    return [...out];
  }

  private mapTab() {
    const g = this.g;
    const z = g.zone!;
    const wrap = h('div', 'mapwrap');
    const c = h('canvas', { class: 'bigmap', width: 520, height: 520 });
    const ctx = c.getContext('2d')!;
    ctx.drawImage(z.map, 0, 0, 520, 520);
    const toPx = (x: number, zz: number): [number, number] => [(x / z.mapScale + 0.5) * 520, (zz / z.mapScale + 0.5) * 520];
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    for (const it of z.interactables) {
      if (it.kind === 'ore' || (it.kind === 'shard' && g.save.shards.includes(it.id))) continue;
      const [x, y] = toPx(it.pos.x, it.pos.z);
      const icon = { travel: '⛩️', forge: '⚒️', market: '🏪', board: '📜', meditate: '🧘', shard: '✨', npc: '', ore: '', chest: '🎁' }[it.kind];
      if (icon) ctx.fillText(icon, x, y + 5);
    }
    for (const n of g.npcs) {
      const [x, y] = toPx(n.pos.x, n.pos.z);
      ctx.fillStyle = n.marker === '!' || n.marker === '?' ? '#ffd23f' : '#9fe0a0';
      ctx.beginPath();
      ctx.arc(x, y, n.marker === '!' || n.marker === '?' ? 6 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const qt = g.questTarget();
    if (qt) {
      const [x, y] = toPx(qt.x, qt.z);
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('◆', x, y + 5);
    }
    const p = g.player!;
    const [px, py] = toPx(p.pos.x, p.pos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-p.yaw + Math.PI);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    const side = h('div', 'travel', h('h3', {}, 'Fast travel'), h('p', 'muted', 'Travel between lands from any shrine or from this map.'));
    const unlocked = this.unlockedZones();
    for (const id of Object.keys(ZONE_INFO) as ZoneId[]) {
      const info = ZONE_INFO[id];
      const ok = unlocked.includes(id);
      const here = id === g.zoneId && !g.night;
      const b = this.btn(h('div', 'tr-in', h('b', {}, `${info.name}${here ? ' (here)' : ''}`), h('span', {}, ok ? `${info.levels} · ${info.desc}` : '🔒 Continue the story to unlock')), () => {
        if (!ok) return this.g.toast('Locked: continue the story to unlock this land.', 'warn');
        if (here) return;
        this.close();
        this.g.state = 'play';
        this.g.travel(id, { night: false });
      }, `tr-btn${ok ? '' : ' locked'}`);
      b.style.setProperty('--c', info.color);
      side.append(b);
    }
    if (g.save.nightUnlocked || g.wantsNight()) {
      const here = g.zoneId === 'village' && g.night;
      side.append(this.btn(h('div', 'tr-in', h('b', {}, `Sakuramori · Night${here ? ' (here)' : ''}`), h('span', {}, 'The village under siege by starlight.')), () => {
        if (here) return;
        this.close();
        this.g.state = 'play';
        this.g.travel('village', { night: true });
      }, 'tr-btn night'));
    }
    wrap.append(h('div', 'mapcol', h('div', 'map-title', `${z.name}${g.night ? ' · Night' : ''} · ${z.subtitle}`), c), side);
    return wrap;
  }

  private featsTab() {
    const s = this.g.save;
    const wrap = h('div', 'feats');
    const c = s.counters;
    wrap.append(h('div', 'feat-stats',
      h('span', {}, `🏆 ${s.feats.length}/${FEATS.length} feats`),
      h('span', {}, `✨ ${s.shards.length}/20 shards`),
      h('span', {}, `⚔ ${c.kills ?? 0} defeated`),
      h('span', {}, `🔥 best combo ${c.bestCombo ?? 0}`),
      h('span', {}, `👹 ${c.bosses ?? 0} bosses`),
      h('span', {}, `💨 ${c.perfect ?? 0} perfect dodges`),
    ));
    const grid = h('div', 'feat-grid');
    for (const f of FEATS) {
      const got = s.feats.includes(f.id);
      grid.append(h('div', `feat${got ? ' got' : ''}`, h('div', 'f-icon', got ? f.icon : '🔒'), h('div', 'f-name', f.name), h('div', 'f-desc', f.desc)));
    }
    wrap.append(grid);
    return wrap;
  }

  private settingsTab() {
    const wrap = h('div', 'cols2');
    const left = h('div', 'col', h('h3', {}, 'Settings'), this.settingsBody(false));
    const right = h('div', 'col', h('h3', {}, 'Game'),
      this.btn('💾 Save game', () => {
        this.g.persist();
        this.g.toast('Game saved', 'good');
      }, 'btn'),
      this.btn('🎮 Controls', () => this.showControls(() => {
        this.openHub('settings');
      }), 'btn'),
      this.btn('🏠 Save & quit to title', () => {
        this.g.persist();
        location.reload();
      }, 'btn'),
      this.btn('🗑️ Delete save', () => {
        if (confirm('Delete your character and all progress? This cannot be undone.')) {
          deleteSave();
          location.reload();
        }
      }, 'btn danger'),
      h('p', 'muted', 'Progress saves automatically every 30 seconds, on travel and when you open this menu.'),
    );
    wrap.append(left, right);
    return wrap;
  }

  private settingsBody(standalone: boolean) {
    const g = this.g;
    const s = g.settings;
    const box = h('div', 'settings');
    const row = (label: string, ctl: HTMLElement) => h('div', 'set-row', h('span', {}, label), ctl);
    const choice = <T extends string>(vals: T[], labels: string[], cur: T, set: (v: T) => void) => {
      const b = h('div', 'seg');
      vals.forEach((v, i) => b.append(this.btn(labels[i], () => {
        set(v);
        Array.from(b.children).forEach((c, k) => c.classList.toggle('sel', k === i));
      }, `chip${v === cur ? ' sel' : ''}`)));
      return b;
    };
    const slider = (min: number, max: number, step: number, cur: number, set: (v: number) => void, fmt = (v: number) => v.toFixed(2)) => {
      const val = h('b', {}, fmt(cur));
      const dec = this.btn('−', () => upd(-step), 'btn icon small');
      const inc = this.btn('+', () => upd(step), 'btn icon small');
      const bar = h('div', 'sl-bar', h('div', 'sl-fill'));
      let v = cur;
      const draw = () => {
        val.textContent = fmt(v);
        (bar.firstChild as HTMLElement).style.width = `${((v - min) / (max - min)) * 100}%`;
      };
      const upd = (d: number) => {
        v = Math.round(Math.max(min, Math.min(max, v + d)) / step) * step;
        set(v);
        draw();
      };
      bar.addEventListener('pointerdown', (e) => {
        const r = bar.getBoundingClientRect();
        v = min + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (max - min);
        v = Math.round(v / step) * step;
        set(v);
        draw();
      });
      draw();
      return h('div', 'slider', dec, bar, inc, val);
    };
    const flip = (cur: boolean, set: (v: boolean) => void) => {
      let v = cur;
      const b = this.btn(v ? 'On' : 'Off', () => {
        v = !v;
        set(v);
        b.textContent = v ? 'On' : 'Off';
        b.classList.toggle('sel', v);
      }, `chip${v ? ' sel' : ''}`);
      return b;
    };
    const save = () => g.applySettings();
    box.append(
      row('Graphics quality', choice(['low', 'medium', 'high'] as const as unknown as ('low' | 'medium' | 'high')[], ['Low (phones)', 'Medium', 'High'], s.quality, (v) => {
        if (standalone) {
          s.quality = v;
          save();
        } else g.setQuality(v);
      })),
      row('Camera sensitivity', slider(0.3, 2.5, 0.1, s.sensitivity, (v) => { s.sensitivity = v; save(); }, (v) => v.toFixed(1))),
      row('Invert camera Y', flip(s.invertY, (v) => { s.invertY = v; save(); })),
      row('Camera distance', slider(0.6, 1.8, 0.1, s.camDistance, (v) => { s.camDistance = v; save(); }, (v) => v.toFixed(1))),
      row('Music volume', slider(0, 1, 0.05, s.music, (v) => { s.music = v; save(); }, (v) => `${Math.round(v * 100)}%`)),
      row('Effects volume', slider(0, 1, 0.05, s.sfx, (v) => { s.sfx = v; save(); }, (v) => `${Math.round(v * 100)}%`)),
      row('Touch button size', slider(0.7, 1.4, 0.05, s.touchScale, (v) => { s.touchScale = v; save(); }, (v) => `${Math.round(v * 100)}%`)),
      row('Touch button opacity', slider(0.3, 1, 0.05, s.touchOpacity, (v) => { s.touchOpacity = v; save(); }, (v) => `${Math.round(v * 100)}%`)),
      row('Vibration / rumble', flip(s.rumble, (v) => { s.rumble = v; save(); })),
      row('Show FPS', flip(s.showFps, (v) => { s.showFps = v; save(); })),
    );
    if (document.fullscreenEnabled) box.append(row('Fullscreen', this.btn('Toggle', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.().catch(() => {});
    }, 'chip')));
    return box;
  }

  // ---------------------------------------------------------------------------------
  // Dialog
  openDialog(name: string, title: string, lines: string[], onDone: () => void) {
    let i = 0;
    const el = h('div', 'scr dialog-scr');
    const text = h('div', 'dlg-text');
    const box = h('div', 'dialog', h('div', 'dlg-name', name, h('span', {}, title)), text);
    const next = this.btn('▶', () => advance(), 'btn dlg-next', { 'data-autofocus': '' });
    box.append(next);
    el.append(box);
    el.addEventListener('click', () => advance());
    const show = () => {
      this.typeTarget = lines[i];
      this.typeT = 0;
      text.textContent = '';
      this.typeEl = text;
      next.textContent = i < lines.length - 1 ? '▶' : '✓';
    };
    const advance = () => {
      if (this.typeEl && text.textContent!.length < this.typeTarget.length) {
        text.textContent = this.typeTarget;
        return;
      }
      i++;
      if (i >= lines.length) {
        this.typeEl = null;
        this.close();
        this.g.resume();
        onDone();
        return;
      }
      this.g.audio.ui('click');
      show();
    };
    show();
    this.open({ el, back: () => advance() });
    // interact / jump also advance
    const onKey = () => {
      if (!this.screen || this.screen.el !== el) return;
      const inp = this.g.input;
      if (inp.pressed('interact') || inp.pressed('light')) {
        inp.consume('interact');
        inp.consume('light');
        advance();
      }
      requestAnimationFrame(onKey);
    };
    requestAnimationFrame(onKey);
  }

  // ---------------------------------------------------------------------------------
  // Craft & Forge
  openForge() {
    const s = this.g.save;
    let sel: Recipe | null = null;
    const el = h('div', 'scr hub forge');
    const render = () => {
      clear(el);
      const head = h('div', 'hub-head', h('div', 'hh-name', '⚒️ Craft & Forge', h('span', {}, ' · Smith Tetsu\'s workshop')), h('div', 'hh-right', h('span', 'hh-mon', money(s.mon)), this.btn('✕', () => this.closeHub(), 'btn icon close')));
      const known = knownRecipes(s);
      const prep = h('div', 'col', h('h3', {}, 'Preparation'));
      for (const r of RECIPES) {
        const k = known.includes(r);
        const ok = k && canCraft(s, r);
        prep.append(this.btn(h('div', 'rc-row', h('span', {}, `${r.icon} ${k ? r.name : '??? (blueprint needed)'}`), h('i', { class: ok ? 'ok' : '' }, ok ? '●' : '')), () => {
          sel = r;
          render();
        }, `rc${sel === r ? ' sel' : ''}${k ? '' : ' unknown'}`));
      }
      if (!sel) sel = known[0] ?? null;
      const mid = h('div', 'col craft-mid');
      if (sel) {
        const r = sel;
        const k = known.includes(r);
        mid.append(h('div', 'cm-icon', r.icon), h('h2', {}, r.name));
        if ('gear' in r.output) mid.append(h('p', { style: { color: RARITY[r.output.rarity].color } }, `${RARITY[r.output.rarity].name} ${SLOT_NAMES[r.output.gear]} · item level ${Math.min(30, s.level + r.output.levelBonus)}`));
        else mid.append(h('p', {}, `Makes ${ITEMS[r.output.item].name} ×${r.output.qty}`));
        const need = h('div', 'needs');
        for (const m of missingFor(s, r)) need.append(h('div', `need${m.have >= m.need ? ' ok' : ''}`, `${ITEMS[m.id].icon} ${ITEMS[m.id].name}`, h('b', {}, `${m.have}/${m.need}`)));
        if (r.mon) need.append(h('div', `need${s.mon >= r.mon ? ' ok' : ''}`, '両 Mon', h('b', {}, `${formatNumber(r.mon)}`)));
        mid.append(need);
        mid.append(this.btn(k ? 'Craft' : 'Blueprint required', () => {
          if (!k) return this.g.toast('Find or buy the blueprint for this recipe first.', 'warn');
          const res = craft(s, r, this.g.rng);
          if (!res.ok) {
            this.g.audio.ui('error');
            return this.g.toast(res.reason ?? 'Cannot craft', 'warn');
          }
          this.g.audio.ui('buy');
          this.g.audio.hit(0.8);
          this.g.toast(res.gear ? `Forged: ${res.gear.name}!` : `Crafted ${ITEMS[res.item!.id].name} ×${res.item!.qty}`, 'good');
          this.g.questEvent({ type: 'craft' });
          render();
        }, `btn big${k && canCraft(s, r) ? ' primary' : ''}`, { 'data-autofocus': '' }));
      }
      const inv = h('div', 'col', h('h3', {}, 'Inventory & Weight'));
      const w = totalWeight(s.inventory), cap = capacity(s);
      inv.append(h('div', 'w-bar', h('div', { class: `w-fill${w > cap ? ' over' : ''}`, style: { width: `${Math.min(100, (w / cap) * 100)}%` } })), h('div', 'muted', `${w.toFixed(1)} / ${cap} kg`));
      for (const it of s.inventory) {
        if (it.kind !== 'stack' || ITEMS[it.id].kind !== 'material') continue;
        inv.append(h('div', 'mat-row', h('span', {}, `${ITEMS[it.id].icon} ${ITEMS[it.id].name}`), h('b', {}, `×${it.qty}`)));
      }
      inv.append(h('p', 'muted', 'Mine ore rocks (✨ crystals) and defeat enemies for materials.'));
      el.append(head, h('div', 'hub-body', h('div', 'cols3', prep, mid, inv)));
      requestAnimationFrame(() => {
        if (!this.focused || !this.focused.isConnected) this.autoFocus();
      });
    };
    render();
    this.open({ el, back: () => this.closeHub() });
  }

  // ---------------------------------------------------------------------------------
  // Marketplace
  openMarket() {
    const s = this.g.save;
    let mode: 'buy' | 'sell' = 'buy';
    let cat = 'All';
    let rarity = -1;
    let sort: 'price' | 'price-' | 'name' = 'price';
    let q = '';
    const el = h('div', 'scr hub market');
    const render = () => {
      clear(el);
      const head = h('div', 'hub-head', h('div', 'hh-name', '🏪 Marketplace'), h('div', 'hh-right', h('span', 'hh-mon', money(s.mon)), this.btn('✕', () => this.closeHub(), 'btn icon close')));
      const tools = h('div', 'mk-tools');
      tools.append(this.btn('Buy', () => { mode = 'buy'; render(); }, `tab${mode === 'buy' ? ' sel' : ''}`), this.btn('Sell', () => { mode = 'sell'; render(); }, `tab${mode === 'sell' ? ' sel' : ''}`));
      const search = h('input', { class: 'mk-search', placeholder: '🔍 Search', value: q }) as HTMLInputElement;
      search.addEventListener('input', () => {
        q = search.value.toLowerCase();
        drawGrid();
      });
      tools.append(search);
      const cats = ['All', 'Consumables', 'Materials', 'Bags', 'Accessories', 'Blueprints'];
      const catBar = h('div', 'chips');
      for (const c of cats) catBar.append(this.btn(c, () => { cat = c; render(); }, `chip${cat === c ? ' sel' : ''}`));
      const rBar = h('div', 'chips');
      rBar.append(this.btn('Any rarity', () => { rarity = -1; render(); }, `chip${rarity === -1 ? ' sel' : ''}`));
      RARITY.forEach((r, i) => {
        const b = this.btn(r.name, () => { rarity = i; render(); }, `chip${rarity === i ? ' sel' : ''}`);
        b.style.color = r.color;
        rBar.append(b);
      });
      rBar.append(this.btn(sort === 'price' ? 'Price ▲' : sort === 'price-' ? 'Price ▼' : 'Name', () => {
        sort = sort === 'price' ? 'price-' : sort === 'price-' ? 'name' : 'price';
        render();
      }, 'chip'));
      const grid = h('div', 'mk-grid');
      const drawGrid = () => {
        clear(grid);
        if (mode === 'buy') {
          let list = MARKET.filter((l) => (cat === 'All' || l.category === cat) && (rarity < 0 || l.rarity === rarity) && ITEMS[l.item].name.toLowerCase().includes(q));
          list = list.sort((a, b) => (sort === 'name' ? ITEMS[a.item].name.localeCompare(ITEMS[b.item].name) : sort === 'price' ? a.price - b.price : b.price - a.price));
          for (const l of list) {
            const d = ITEMS[l.item];
            const lockedLv = l.minLevel && s.level < l.minLevel;
            const owned = d.kind === 'cosmetic' && d.cosmetic && s.ownedCosmetics.includes(d.cosmetic);
            const known = d.kind === 'blueprint' && d.recipe && s.recipes.includes(d.recipe);
            const cardEl = h('div', 'mk-card', h('div', 'mk-icon', d.icon), h('div', { class: 'mk-name', style: { color: RARITY[l.rarity].color } }, d.name), h('div', 'mk-desc', d.desc), h('div', 'mk-price', money(l.price)));
            const b = this.btn(owned ? 'Owned' : known ? 'Known' : lockedLv ? `Lv ${l.minLevel}` : 'Buy', () => {
              if (owned || known) return;
              if (lockedLv) return this.g.toast(`Requires level ${l.minLevel}`, 'warn');
              if (s.mon < l.price) {
                this.g.audio.ui('error');
                return this.g.toast('Not enough Mon', 'warn');
              }
              s.mon -= l.price;
              addStack(s.inventory, l.item, 1);
              this.g.audio.ui('buy');
              this.g.toast(`Bought ${d.name}${d.kind === 'blueprint' || d.kind === 'bag' || d.kind === 'cosmetic' ? ' · use it from your Inventory' : ''}`, 'good');
              s.counters.bought = (s.counters.bought ?? 0) + 1;
              this.g.questEvent({ type: 'buy' });
              render();
            }, `btn buy${owned || known || lockedLv || s.mon < l.price ? ' dim' : ''}`);
            cardEl.append(b);
            grid.append(cardEl);
          }
          if (!list.length) grid.append(h('div', 'muted', 'No listings match.'));
        } else {
          for (const it of s.inventory) {
            const isG = it.kind === 'gear';
            const name = isG ? it.name : ITEMS[it.id].name;
            if (!name.toLowerCase().includes(q)) continue;
            if (!isG && ITEMS[it.id].kind === 'key') continue;
            const value = isG ? it.value : ITEMS[it.id].value;
            const cardEl = h('div', 'mk-card', h('div', 'mk-icon', isG ? SLOT_ICONS[it.slot] : ITEMS[it.id].icon), h('div', { class: 'mk-name', style: { color: isG ? RARITY[it.rarity].color : '' } }, name), h('div', 'mk-desc', isG ? `iLv ${it.level} · ${RARITY[it.rarity].name}` : `×${it.qty}`), h('div', 'mk-price', money(value)));
            cardEl.append(this.btn('Sell', () => {
              if (isG) removeByUid(s.inventory, it.uid);
              else removeStack(s.inventory, it.id, 1);
              s.mon += value;
              this.g.audio.ui('buy');
              render();
            }, 'btn buy'));
            grid.append(cardEl);
          }
          if (!grid.children.length) grid.append(h('div', 'muted', 'Nothing to sell.'));
        }
      };
      drawGrid();
      el.append(head, h('div', 'hub-body', tools, catBar, rBar, grid));
      requestAnimationFrame(() => {
        if (!this.focused || !this.focused.isConnected) this.autoFocus();
      });
    };
    render();
    this.open({ el, back: () => this.closeHub(), tab: (d) => { mode = d > 0 ? 'sell' : 'buy'; render(); } });
  }

  // ---------------------------------------------------------------------------------
  // Bounty board
  openBoard() {
    const g = this.g;
    const s = g.save;
    const el = h('div', 'scr panel-scr');
    const types = [...new Set(g.zone!.camps.filter((c) => !c.event).flatMap((c) => c.types))].filter((t) => t !== 'dummy');
    const render = () => {
      clear(el);
      const p = h('div', 'panel');
      p.append(h('h2', {}, '📜 Bounty Board'), h('p', 'muted', 'Take a contract. Defeat the targets in this land for Mon and XP.'));
      if (s.bounty) {
        const b = s.bounty;
        p.append(h('div', 'bounty cur', h('b', {}, `Active: ${b.n} × ${b.target === 'any' ? 'any enemy' : ENEMIES[b.target]?.name}`), h('span', {}, `${ZONE_INFO[b.zone].name} · ${b.progress}/${b.n} · ${money(b.reward)}`)), this.btn('Abandon', () => {
          s.bounty = null;
          render();
        }, 'btn small danger'));
      }
      const lvl = Math.max(1, s.level);
      const offers = [...types.slice(0, 3).map((t) => ({ target: t, n: 5 + Math.floor(lvl / 4) })), { target: 'any', n: 12 }];
      for (const o of offers) {
        const reward = Math.round((o.n * 25 + lvl * 30) * (o.target === 'any' ? 1.1 : 1));
        p.append(this.btn(h('div', 'bounty', h('b', {}, `Defeat ${o.n} × ${o.target === 'any' ? 'any enemy' : ENEMIES[o.target]?.name ?? o.target}`), h('span', {}, `${g.zone!.name} · reward ${money(reward)} + XP`)), () => {
          s.bounty = { id: `${o.target}_${Date.now()}`, zone: g.zoneId, target: o.target, n: o.n, progress: 0, reward };
          g.toast('Bounty accepted!', 'good');
          this.closeHub();
        }, 'bounty-btn'));
      }
      p.append(this.btn('Close', () => this.closeHub(), 'btn'));
      el.append(p);
      requestAnimationFrame(() => this.autoFocus());
    };
    render();
    this.open({ el, back: () => this.closeHub() });
  }

  // ---------------------------------------------------------------------------------
  showDeath() {
    const el = h('div', 'scr death');
    el.append(h('div', 'death-k', '敗'), h('div', 'death-t', 'DEFEATED'), h('p', {}, 'Even a master falls. Rise again.'), this.btn('Respawn at shrine', () => this.g.respawn(), 'btn big primary', { 'data-autofocus': '' }));
    this.open({ el });
  }
}

export type { Look };
void writeSave;
void countItem;
