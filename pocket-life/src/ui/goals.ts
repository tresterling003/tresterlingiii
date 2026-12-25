import { formatDate } from '../sim/clock';
import { money } from '../sim/player';
import { nextFete } from '../sim/fete';
import { dayIncome, owned } from '../sim/trade';
import { CHAPTERS, FISH, SHELLS, favourAsk, inPerson, nextRank, rank, taskInfo, type Notice } from '../sim/quests';
import type { World } from '../sim/world';
import { chapterFor, entries, favourEntry, type Tracked } from '../life/guide';
import { h, type Child } from './dom';
import { svg } from './icons';

const icon = (name: Parameters<typeof svg>[0]) => { const e = h('i', { class: 'ic' }); e.innerHTML = svg(name); return e; };
const count = (have: number, need: number) => (need > 1 ? h('small', { class: 'n' }, `${have}/${need}`) : null);

/** The short list beside the miniature: this chapter's goals, and who needs a hand. */
export class GoalCard {
  readonly root = h('section', { class: 'goals', 'aria-label': 'Goals' });
  private key = '';
  private small = matchMedia('(max-width: 760px)').matches;
  /** The open tool. The card folds away to leave room to work. */
  tool = 'look';
  constructor(private world: () => World, private journal: () => void, private pick: (t: Tracked) => void) {}
  update(): void {
    const w = this.world(), q = w.quests, c = chapterFor(w, false), all = entries(w), asking = q.favours.filter((f) => !f.taken).length, key = JSON.stringify([w.id, c?.id, q.stars, q.done.length, all.map((t) => [t.key, t.title, t.have]), asking, this.small, this.tool]);
    if (key === this.key) return;
    this.key = key;
    const row = (t: Tracked) => h('button', { class: 'goal', title: t.how, onclick: () => this.pick(t) }, h('i', { class: 'box' }), h('span', {}, t.title), count(t.have, t.need));
    const goals = all.filter((t) => t.kind === 'goal'), favours = all.filter((t) => t.kind === 'favour'), done = c?.goals.filter((g) => q.done.includes(g.id)) ?? [];
    this.root.replaceChildren(
      h('button', { class: 'rank', onclick: () => this.journal(), 'aria-label': 'Open your journal' }, icon('star'), h('b', {}, String(q.stars)), h('span', {}, rank(q.stars)[1]), h('small', {}, this.small && asking ? `${asking} asking` : 'Journal')),
      ...(this.small || this.tool !== 'look' ? [...favours, ...goals].filter((t) => this.tool === 'look' || t.tool === this.tool).slice(0, 1).map(row) : [
        c ? h('h2', {}, c.name) : h('h2', {}, 'Every chapter finished'),
        ...done.map((g) => h('p', { class: 'goal done' }, h('i', { class: 'box' }, icon('check')), h('span', {}, g.text))), ...goals.map(row),
        c && h('p', { class: 'prize' }, icon('gift'), h('span', {}, c.prize)),
        ...(favours.length ? [h('h2', {}, 'Favours'), ...favours.map(row)] : []),
        asking ? h('button', { class: 'ask', onclick: () => this.journal() }, `${asking} ${asking === 1 ? 'person needs' : 'people need'} a hand`) : null,
      ].filter(Boolean) as Node[]));
  }
}

/** Everything there is to do, and everything done. */
export function journal(w: World, living: boolean, chosen: string | null, act: { follow(t: Tracked): void; accept(id: string): void; drop(id: string): void }): Child[] {
  const q = w.quests, all = entries(w, living), [, name] = rank(q.stars), next = nextRank(q.stars), from = rank(q.stars)[0], now = chapterFor(w, living);
  const row = (t: Tracked, extra?: Child) => h('li', { class: t.key === chosen ? 'on' : '' }, h('div', {}, h('b', {}, t.title), h('small', {}, t.how), t.need > 1 && h('meter', { min: 0, max: t.need, value: t.have, 'aria-label': `${t.have} of ${t.need}` })), t.need > 1 && h('small', { class: 'n' }, `${t.have}/${t.need}`), h('button', { class: 'mini', onclick: () => act.follow(t) }, t.tool && !living ? 'Do it' : 'Follow'), extra);
  const favours = q.favours.map((f) => { const who = w.entities.get(f.from)!; return f.taken ? row(favourEntry(w, f), h('button', { class: 'mini plain', onclick: () => act.drop(f.id) }, 'Drop')) : h('li', {}, h('span', { class: 'face', style: `--skin:${who.citizen!.look.skin};--hair:${who.citizen!.look.hair};--top:${who.citizen!.look.top}` }), h('div', {}, h('b', {}, who.name!), h('small', {}, favourAsk(w, f))), inPerson(f) ? h('small', { class: 'n' }, 'Ask in person') : h('button', { class: 'mini', onclick: () => act.accept(f.id) }, 'Say yes')); });
  return [
    h('div', { class: 'standing' }, icon('star'), h('div', {}, h('b', {}, `${name}, ${q.stars} ${q.stars === 1 ? 'star' : 'stars'}`), h('meter', { min: 0, max: 1, value: next ? (q.stars - from) / (next[0] - from) : 1, 'aria-label': 'Progress to the next rank' }), h('small', {}, next ? `${next[0] - q.stars} more to become ${next[1]}` : 'The highest rank there is'))),
    q.owed > 0 && h('p', { class: 'owed' }, `${money(q.owed)} in prizes is waiting for the day you move in.`),
    now && h('h3', {}, `Chapter ${CHAPTERS.indexOf(now) + 1}: ${now.name}`), now && h('p', { class: 'quiet' }, `Finish it to unlock: ${now.prize}.`),
    now && h('ul', { class: 'todo' }, ...all.filter((t) => t.kind === 'goal').map((t) => row(t)), ...now.goals.filter((g) => q.done.includes(g.id)).map((g) => h('li', { class: 'done' }, icon('check'), h('div', {}, h('b', {}, g.text))))),
    h('h3', {}, 'Favours'), favours.length ? h('ul', { class: 'todo' }, ...favours) : h('p', { class: 'quiet' }, 'Nobody needs anything just now. Someone soon will.'),
    h('h3', {}, `Today, ${formatDate(w.time).split(',')[0]}`), h('p', { class: 'quiet' }, 'New tasks every morning. Finish all three for a star.'),
    h('ul', { class: 'todo' }, ...q.daily.tasks.map((t) => { const e = all.find((x) => x.key === `daily-${t.key}`); return e ? row(e) : h('li', { class: 'done' }, icon('check'), h('div', {}, h('b', {}, taskInfo(t.key).text(t.need)))); })),
    h('h3', {}, 'Coming up'), h('ul', { class: 'log' }, h('li', {}, nextFete(w), h('small', {}, 'On the green, every Wednesday and Saturday'))),
    h('h3', {}, 'Your businesses'), owned(w).length ? h('ul', { class: 'log' }, ...owned(w).map((b) => h('li', {}, b.name!, h('small', {}, `Step ${b.building!.yours!.level}. ${money(b.building!.yours!.last)} yesterday, about ${money(dayIncome(w, b))} so far today`)))) : h('p', { class: 'quiet' }, 'None yet. Buy one at its door, or pick a building on the miniature.'),
    h('h3', {}, 'Collections'),
    h('ul', { class: 'shelf' },
      h('li', {}, h('b', {}, `${q.counts.shell ?? 0}/${SHELLS}`), h('small', {}, 'golden shells')), h('li', {}, h('b', {}, q.dash === null ? 'None yet' : `${q.dash.toFixed(1)} s`), h('small', {}, q.medals.length ? `dash best, ${q.medals[q.medals.length - 1]}` : 'dash best')), h('li', {}, h('b', {}, String(q.counts.favour ?? 0)), h('small', {}, 'favours done')), h('li', {}, h('b', {}, String(q.counts.harvest ?? 0)), h('small', {}, 'crops picked')), h('li', {}, h('b', {}, String(q.counts.round ?? 0)), h('small', {}, 'courier rounds')), h('li', {}, h('b', {}, String(q.counts.dance ?? 0)), h('small', {}, 'dances')),
      ...Object.entries(FISH).map(([k, f]) => h('li', { class: q.fish[k] === undefined ? 'dim' : '' }, h('b', {}, q.fish[k] === undefined ? '?' : `${q.fish[k]} cm`), h('small', {}, q.fish[k] === undefined && f.night ? 'bites at night' : q.fish[k] === undefined ? 'not caught yet' : f.name)))),
    h('h3', {}, 'Chapters'), h('ul', { class: 'log' }, ...CHAPTERS.map((c, i) => h('li', {}, `${i + 1}. ${c.name}`, h('small', {}, `${q.done.includes(c.id) ? 'Finished. Unlocked' : `${c.goals.filter((g) => q.done.includes(g.id)).length} of ${c.goals.length} goals. Unlocks`}: ${c.prize}`)))),
  ];
}

/** Celebrations, one after another. */
export class Fanfare {
  readonly root = h('div', { class: 'cheer', role: 'status', 'aria-live': 'polite' });
  private queue: Notice[] = [];
  private busy = false;
  add(n: Notice): void { this.queue.push(n); if (!this.busy) this.next(); }
  private next(): void {
    const n = this.queue.shift();
    this.busy = !!n;
    if (!n) return;
    const big = n.kind === 'chapter' || n.kind === 'rank', card = h('div', { class: `win ${big ? 'big' : ''}` }, icon(n.kind === 'chapter' ? 'gift' : 'star'), h('div', {}, h('b', {}, n.title), h('span', {}, n.text)));
    if (big) for (let i = 0; i < 26; i++) card.append(h('u', { style: `--x:${(Math.random() - 0.5) * 420}px;--y:${-60 - Math.random() * 190}px;--r:${Math.random() * 720}deg;background:${['#c8553d', '#f2b84b', '#2f6a5e', '#7cc4e0', '#fffaf0'][i % 5]}` }));
    this.root.replaceChildren(card);
    setTimeout(() => { card.classList.add('off'); setTimeout(() => { card.remove(); this.next(); }, 260); }, this.queue.length > 1 && !big ? 1700 : big ? 4200 : 3000);
  }
}
