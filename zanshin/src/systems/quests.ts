import type { SaveData, ZoneId } from '../types';
import { QUESTS, questById, type Quest, type Step } from '../data/quests';
import { countItem, addStack, generateGear } from './inventory';
import { grantXp } from './stats';
import { Rng } from '../core/rng';

export type QEvent =
  | { type: 'talk'; npc: string }
  | { type: 'kill'; what: string; zone: ZoneId }
  | { type: 'boss'; id: string }
  | { type: 'combo'; n: number }
  | { type: 'jutsu' }
  | { type: 'craft' }
  | { type: 'buy' }
  | { type: 'inventory' }
  | { type: 'zone'; zone: ZoneId; night: boolean }
  | { type: 'reach'; zone: ZoneId; poi: string }
  | { type: 'meditate'; zone: ZoneId; poi: string };

export interface QResult {
  progressed: boolean;
  stepDone: boolean;
  questDone: Quest | null;
}

export function activeQuest(save: SaveData): Quest | null {
  return save.quest.active ? questById(save.quest.active) ?? null : null;
}

export function currentStep(save: SaveData): Step | null {
  const q = activeQuest(save);
  if (!q) return null;
  return q.steps[save.quest.step] ?? null;
}

export function stepTarget(step: Step): number {
  switch (step.t) {
    case 'kill': return step.n;
    case 'combo': return 1;
    case 'jutsu': return step.n;
    case 'craft': return step.n;
    case 'collect': return step.n;
    default: return 1;
  }
}

function matches(step: Step, ev: QEvent, save: SaveData): number {
  switch (step.t) {
    case 'talk': return ev.type === 'talk' && ev.npc === step.npc ? 1 : 0;
    case 'kill': return ev.type === 'kill' && step.what.includes(ev.what) && (!step.zone || step.zone === ev.zone) ? 1 : 0;
    case 'boss': return ev.type === 'boss' && ev.id === step.boss ? 1 : 0;
    case 'combo': return ev.type === 'combo' && ev.n >= step.n ? 1 : 0;
    case 'jutsu': return ev.type === 'jutsu' ? 1 : 0;
    case 'craft': return ev.type === 'craft' ? 1 : 0;
    case 'buy': return ev.type === 'buy' ? 1 : 0;
    case 'collect': return countItem(save.inventory, step.item) >= step.n ? -1 : 0; // -1 = complete
    case 'travel': return ev.type === 'zone' && ev.zone === step.zone && (!step.night || ev.night) ? 1 : 0;
    case 'goto': return ev.type === 'reach' && ev.zone === step.zone && ev.poi === step.poi ? 1 : 0;
    case 'meditate': return ev.type === 'meditate' && ev.zone === step.zone && ev.poi === step.poi ? 1 : 0;
    case 'shard': return 0;
  }
}

export function handleQuestEvent(save: SaveData, ev: QEvent): QResult {
  const res: QResult = { progressed: false, stepDone: false, questDone: null };
  const q = activeQuest(save);
  if (!q) return res;
  const step = q.steps[save.quest.step];
  if (!step) return res;
  const m = matches(step, ev, save);
  if (m === 0) return res;
  res.progressed = true;
  if (m === -1) save.quest.progress = stepTarget(step);
  else save.quest.progress += m;
  if (save.quest.progress >= stepTarget(step)) {
    res.stepDone = true;
    save.quest.step++;
    save.quest.progress = 0;
    if (save.quest.step >= q.steps.length) {
      res.questDone = q;
      save.quest.done.push(q.id);
      const idx = QUESTS.findIndex((x) => x.id === q.id);
      const next = QUESTS[idx + 1];
      save.quest.active = next ? next.id : null;
      save.quest.step = 0;
    } else {
      // a collect step may already be satisfied
      const ns = q.steps[save.quest.step];
      if (ns.t === 'collect' && countItem(save.inventory, ns.item) >= ns.n) {
        const more = handleQuestEvent(save, { type: 'inventory' });
        if (more.questDone) res.questDone = more.questDone;
      }
    }
  }
  return res;
}

export interface Reward {
  xp: number;
  mon: number;
  levels: number;
  items: { id: string; qty: number }[];
  gear: string[];
}

export function applyQuestReward(save: SaveData, q: Quest, rng: Rng): Reward {
  const r = q.reward;
  const levels = grantXp(save, r.xp);
  save.mon += r.mon;
  const gearNames: string[] = [];
  for (const it of r.items ?? []) addStack(save.inventory, it.id, it.qty);
  for (const g of r.gear ?? []) {
    const gi = generateGear(g.slot, g.rarity, save.level, rng);
    save.inventory.push(gi);
    gearNames.push(gi.name);
  }
  return { xp: r.xp, mon: r.mon, levels, items: r.items ?? [], gear: gearNames };
}

export function stepProgressText(save: SaveData): string {
  const s = currentStep(save);
  if (!s) return '';
  const target = stepTarget(s);
  if (s.t === 'collect') return `${s.text} (${Math.min(countItem(save.inventory, s.item), s.n)}/${s.n})`;
  if (target > 1) return `${s.text} (${save.quest.progress}/${target})`;
  return s.text;
}
