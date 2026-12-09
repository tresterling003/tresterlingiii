/*
 * Live score on the TVs: a score box at the top (or bottom) of the pictures, or a big
 * scoreboard that fills the picture area. The numbers pop when they change.
 */
import { SPORT_RULES, isScoreStale, leader } from '../shared/score';
import type { LiveScore } from '../shared/types';
import { fitText, h } from './dom';

interface Side {
  name: HTMLElement;
  pts: HTMLElement;
  chip: HTMLElement;
  root: HTMLElement;
}

function side(kind: 'home' | 'away', prefix: 'lsb' | 'sf'): Side {
  const chip = h('span', { class: `${prefix}-chip` });
  const name = h('span', { class: `${prefix}-name condensed` });
  const pts = h('span', { class: `${prefix}-pts condensed` });
  const root = h('div', { class: `${prefix}-team ${kind}` }, chip, name, pts);
  return { name, pts, chip, root };
}

function liveTag(prefix: 'lsb' | 'sf'): HTMLElement {
  return h('span', { class: `${prefix}-live` }, h('span', { class: `${prefix}-dot` }), 'Live');
}

/** Restart a one-off CSS animation (the score pop). */
function replay(el: HTMLElement, cls: string): void {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

export class ScoreOverlay {
  /** The small score box over the pictures. */
  readonly bug: HTMLElement;
  /** The whole-picture scoreboard. */
  readonly full: HTMLElement;
  private readonly bugHome = side('home', 'lsb');
  private readonly bugAway = side('away', 'lsb');
  private readonly bugPeriod = h('span', { class: 'lsb-period condensed' });
  private readonly bugNote = h('div', { class: 'lsb-note' });
  private readonly fullHome = side('home', 'sf');
  private readonly fullAway = side('away', 'sf');
  private readonly fullSport = h('span', { class: 'sf-sport' });
  private readonly fullPeriod = h('div', { class: 'sf-period condensed' });
  private readonly fullNote = h('div', { class: 'sf-note' });
  private last: LiveScore | null = null;
  private key = '';
  /** True while the big scoreboard covers the pictures (the slideshow waits). */
  fullOn = false;
  /** True while either kind of score is showing. */
  on = false;

  constructor() {
    this.bug = h(
      'div',
      { class: 'score-bug hidden' },
      h(
        'div',
        { class: 'lsb-box' },
        h('div', { class: 'lsb-row' }, liveTag('lsb'), this.bugHome.root, this.bugAway.root, this.bugPeriod),
        this.bugNote,
      ),
    );
    this.full = h(
      'div',
      { class: 'score-full hidden' },
      h('div', { class: 'sf-top' }, liveTag('sf'), this.fullSport),
      h('div', { class: 'sf-board' }, this.fullHome.root, h('div', { class: 'sf-mid' }, this.fullPeriod), this.fullAway.root),
      this.fullNote,
    );
  }

  /** Shows, updates or hides the score. Returns true when the big scoreboard is up. */
  update(score: LiveScore | null | undefined, now: number, clockAtTop: boolean): boolean {
    const live = score && !isScoreStale(score, now) ? score : null;
    const key = JSON.stringify([live, clockAtTop]);
    if (key === this.key) return this.fullOn;
    this.key = key;

    const prev = this.last;
    this.last = live;
    this.on = !!live;
    this.fullOn = !!live && live.display === 'full';
    this.bug.classList.toggle('hidden', !live || this.fullOn);
    this.full.classList.toggle('hidden', !this.fullOn);
    if (!live) return false;

    // Keep clear of the clock box: if it sits at the top, the score box goes to the bottom.
    this.bug.classList.toggle('at-bottom', clockAtTop);

    const homeName = live.home_name.trim() || 'Home';
    const awayName = live.away_name.trim() || 'Away';
    const ahead = leader(live);
    const awayColor = live.away_color || '';
    const sameGame = !!prev && prev.sport === live.sport && prev.home_name === live.home_name && prev.away_name === live.away_name;

    for (const [s, name, pts, kind] of [
      [this.bugHome, homeName, live.home_score, 'home'],
      [this.bugAway, awayName, live.away_score, 'away'],
      [this.fullHome, homeName, live.home_score, 'home'],
      [this.fullAway, awayName, live.away_score, 'away'],
    ] as const) {
      s.name.textContent = name;
      s.pts.textContent = String(pts);
      s.root.classList.toggle('lead', ahead === kind);
      s.root.classList.toggle('trail', !!ahead && ahead !== kind);
      if (kind === 'away') s.chip.style.background = awayColor;
      const before = prev ? (kind === 'home' ? prev.home_score : prev.away_score) : pts;
      if (sameGame && before !== pts) replay(s.pts, before < pts ? 'bump' : 'drop');
    }

    const period = live.period.trim();
    this.bugPeriod.textContent = period;
    this.bugPeriod.classList.toggle('hidden', !period);
    this.bugNote.textContent = live.note.trim();
    this.bugNote.classList.toggle('hidden', !live.note.trim());

    this.fullSport.textContent = SPORT_RULES[live.sport]?.label ?? '';
    this.fullPeriod.textContent = period;
    this.fullPeriod.classList.toggle('hidden', !period);
    this.fullNote.textContent = live.note.trim();
    this.fullNote.classList.toggle('hidden', !live.note.trim());
    if (this.fullOn) {
      fitText(this.fullHome.name, 76, 36, 4);
      fitText(this.fullAway.name, 76, 36, 4);
    }
    if (!prev || !sameGame) {
      replay(this.bug, 'enter');
      replay(this.full, 'enter');
    }
    return this.fullOn;
  }
}
