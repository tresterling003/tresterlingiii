import { describe, expect, it } from 'vitest';
import type { CharacterDef, SaveData, StackItem } from '../src/types';
import { newSave, migrate } from '../src/core/save';
import { Rng } from '../src/core/rng';
import { randomCharacter, MENTORS, mentorById } from '../src/data/creator';
import { ITEMS, RECIPES, MARKET } from '../src/data/items';
import { ENEMIES, BOSSES } from '../src/data/enemies';
import { QUESTS, questById } from '../src/data/quests';
import { ELEMENTS, jutsuFor } from '../src/data/jutsu';
import { xpToNext, grantXp, derive, rollDamage, MAX_LEVEL, skillCost, enemyLevelStats } from '../src/systems/stats';
import { addStack, removeStack, countItem, totalWeight, capacity, equip, unequip, generateGear, rollRarity, gearScore, removeByUid } from '../src/systems/inventory';
import { knownRecipes, canCraft, craft, useItem, missingFor } from '../src/systems/crafting';
import { handleQuestEvent, activeQuest, currentStep, applyQuestReward, stepProgressText, type QEvent } from '../src/systems/quests';
import { checkFeats, FEATS } from '../src/systems/feats';

function char(): CharacterDef {
  const c = randomCharacter(42);
  c.name = 'Tester';
  return c;
}

function fresh(): SaveData {
  return newSave(char());
}

describe('levels and stats', () => {
  it('xp curve grows with level and caps', () => {
    for (let l = 1; l < MAX_LEVEL - 1; l++) expect(xpToNext(l + 1)).toBeGreaterThan(xpToNext(l));
    expect(xpToNext(MAX_LEVEL)).toBe(Infinity);
  });

  it('grantXp levels up, gives skill points and stops at the cap', () => {
    const s = fresh();
    const gained = grantXp(s, xpToNext(1) + xpToNext(2) + 5);
    expect(gained).toBe(2);
    expect(s.level).toBe(3);
    expect(s.skillPoints).toBe(2);
    expect(s.xp).toBe(5);
    grantXp(s, 1e9);
    expect(s.level).toBe(MAX_LEVEL);
    expect(s.xp).toBe(0);
    expect(grantXp(s, 1000)).toBe(0);
  });

  it('derive reacts to level, skills and gear', () => {
    const s = fresh();
    const d1 = derive(s);
    expect(d1.maxHp).toBeGreaterThan(100);
    expect(d1.maxKi).toBeGreaterThan(50);
    expect(d1.reduction).toBeGreaterThan(0);
    expect(d1.reduction).toBeLessThan(0.75);
    s.skills.vitality = 5;
    expect(derive(s).maxHp).toBeGreaterThan(d1.maxHp);
    s.level = 20;
    expect(derive(s).stats.might).toBeGreaterThan(d1.stats.might);
    const rng = new Rng(7);
    s.equipped.head = generateGear('head', 4, 20, rng);
    expect(derive(s).cr).toBeGreaterThan(d1.cr);
  });

  it('rollDamage applies crits, spread and reduction', () => {
    const base = rollDamage(100, 1, 0, 0, 0.5, 0.5);
    expect(base.crit).toBe(false);
    expect(base.dmg).toBe(100);
    const crit = rollDamage(100, 1, 0, 0.5, 0.1, 0.5);
    expect(crit.crit).toBe(true);
    expect(crit.dmg).toBe(175);
    expect(rollDamage(100, 1, 0.5, 0, 0.9, 0.5).dmg).toBe(50);
    expect(rollDamage(0.1, 1, 0.9, 0, 0.9, 0).dmg).toBe(1);
  });

  it('skill costs and enemy scaling increase', () => {
    expect(skillCost(2)).toBeGreaterThanOrEqual(skillCost(1));
    const a = enemyLevelStats(100, 10, 1), b = enemyLevelStats(100, 10, 10);
    expect(b.hp).toBeGreaterThan(a.hp);
    expect(b.dmg).toBeGreaterThan(a.dmg);
  });
});

describe('inventory', () => {
  it('stacks, counts and removes items', () => {
    const inv: SaveData['inventory'] = [];
    addStack(inv, 'iron_ore', 3);
    addStack(inv, 'iron_ore', 2);
    expect(countItem(inv, 'iron_ore')).toBe(5);
    expect(removeStack(inv, 'iron_ore', 6)).toBe(false);
    expect(countItem(inv, 'iron_ore')).toBe(5);
    expect(removeStack(inv, 'iron_ore', 5)).toBe(true);
    expect(countItem(inv, 'iron_ore')).toBe(0);
    expect(inv.length).toBe(0);
  });

  it('tracks weight and bag capacity', () => {
    const s = fresh();
    const w0 = totalWeight(s.inventory);
    addStack(s.inventory, 'iron_ore', 4);
    expect(totalWeight(s.inventory)).toBeCloseTo(w0 + ITEMS.iron_ore.weight * 4, 5);
    const cap = capacity(s);
    s.bagBonus = 25;
    expect(capacity(s)).toBe(cap + 25);
  });

  it('equips gear, swapping the old piece back into the bag', () => {
    const s = fresh();
    const rng = new Rng(3);
    const old = s.equipped.chest!;
    const g = generateGear('chest', 3, 5, rng);
    s.inventory.push(g);
    equip(s, g.uid);
    expect(s.equipped.chest!.uid).toBe(g.uid);
    expect(s.inventory.some((i) => i.uid === old.uid)).toBe(true);
    expect(s.inventory.some((i) => i.uid === g.uid)).toBe(false);
    expect(unequip(s, 'chest')).toBe(true);
    expect(s.equipped.chest).toBeUndefined();
    expect(removeByUid(s.inventory, g.uid)?.uid).toBe(g.uid);
  });

  it('generates sensible gear for every slot and rarity', () => {
    const rng = new Rng(11);
    for (const slot of ['head', 'chest', 'hands', 'legs', 'feet', 'weapon'] as const) {
      for (const r of [0, 1, 2, 3, 4] as const) {
        const g = generateGear(slot, r, 10, rng);
        expect(g.slot).toBe(slot);
        expect(g.rarity).toBe(r);
        expect(g.name.length).toBeGreaterThan(2);
        expect(gearScore(g)).toBeGreaterThan(0);
      }
    }
    const hi = generateGear('weapon', 4, 20, rng), lo = generateGear('weapon', 0, 20, rng);
    expect(gearScore(hi)).toBeGreaterThan(gearScore(lo));
    for (let i = 0; i < 200; i++) {
      const r = rollRarity(rng);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(4);
    }
  });
});

describe('crafting', () => {
  it('starter recipes are known and rations can be crafted from the starting bag', () => {
    const s = fresh();
    const known = knownRecipes(s);
    expect(known.length).toBeGreaterThan(0);
    const ration = RECIPES.find((r) => r.id === 'ration')!;
    expect(canCraft(s, ration)).toBe(true);
    const before = countItem(s.inventory, 'ration');
    const res = craft(s, ration, new Rng(1));
    expect(res.ok).toBe(true);
    expect(countItem(s.inventory, 'ration')).toBe(before + 3);
    expect(s.mon).toBe(490);
  });

  it('refuses when materials are missing and reports what is missing', () => {
    const s = fresh();
    const upper = RECIPES.find((r) => r.id === 't1_upper')!;
    expect(missingFor(s, upper).map((m) => m.id)).toContain('iron_ore');
    const res = craft(s, upper, new Rng(1));
    expect(res.ok).toBe(false);
    addStack(s.inventory, 'iron_ore', 3);
    const ok = craft(s, upper, new Rng(1));
    expect(ok.ok).toBe(true);
    expect(ok.gear?.slot).toBe('chest');
    expect(countItem(s.inventory, 'iron_ore')).toBe(0);
  });

  it('blueprints teach recipes, bags raise capacity, cosmetics unlock masks', () => {
    const s = fresh();
    const bp = Object.values(ITEMS).find((i) => i.kind === 'blueprint' && i.recipe)!;
    addStack(s.inventory, bp.id, 1);
    expect(useItem(s, bp.id).ok).toBe(true);
    expect(s.recipes).toContain(bp.recipe);
    expect(useItem(s, bp.id).ok).toBe(false);
    const bag = Object.values(ITEMS).find((i) => i.kind === 'bag' && i.bag)!;
    addStack(s.inventory, bag.id, 1);
    const cap = capacity(s);
    expect(useItem(s, bag.id).ok).toBe(true);
    expect(capacity(s)).toBeGreaterThan(cap);
    const cos = Object.values(ITEMS).find((i) => i.kind === 'cosmetic' && i.cosmetic && !s.ownedCosmetics.includes(i.cosmetic))!;
    addStack(s.inventory, cos.id, 1);
    expect(useItem(s, cos.id).ok).toBe(true);
    expect(s.ownedCosmetics).toContain(cos.cosmetic);
  });
});

/** Builds the events a player would generate to finish a step. */
function eventsFor(s: SaveData): QEvent[] {
  const st = currentStep(s)!;
  switch (st.t) {
    case 'talk': return [{ type: 'talk', npc: st.npc }];
    case 'kill': return Array.from({ length: st.n }, () => ({ type: 'kill', what: st.what[0], zone: st.zone ?? 'village' }) as QEvent);
    case 'boss': return [{ type: 'boss', id: st.boss }];
    case 'combo': return [{ type: 'combo', n: st.n }];
    case 'jutsu': return Array.from({ length: st.n }, () => ({ type: 'jutsu' }) as QEvent);
    case 'craft': return Array.from({ length: st.n }, () => ({ type: 'craft' }) as QEvent);
    case 'buy': return [{ type: 'buy' }];
    case 'collect': addStack(s.inventory, st.item, st.n); return [{ type: 'inventory' }];
    case 'travel': return [{ type: 'zone', zone: st.zone, night: !!st.night }];
    case 'goto': return [{ type: 'reach', zone: st.zone, poi: st.poi }];
    case 'meditate': return [{ type: 'meditate', zone: st.zone, poi: st.poi }];
    case 'shard': return [];
  }
}

describe('quests', () => {
  it('the whole story can be completed in order', () => {
    const s = fresh();
    const rng = new Rng(5);
    const finished: string[] = [];
    let guard = 0;
    while (activeQuest(s) && guard++ < 500) {
      const evs = eventsFor(s);
      expect(evs.length, `step ${s.quest.active}#${s.quest.step} has no way to complete`).toBeGreaterThan(0);
      for (const ev of evs) {
        const r = handleQuestEvent(s, ev);
        if (r.questDone) {
          finished.push(r.questDone.id);
          applyQuestReward(s, r.questDone, rng);
        }
      }
    }
    expect(finished).toEqual(QUESTS.map((q) => q.id));
    expect(s.quest.done.length).toBe(QUESTS.length);
    expect(s.level).toBeGreaterThan(10);
  });

  it('unrelated events do not progress a step', () => {
    const s = fresh();
    const step = s.quest.step;
    handleQuestEvent(s, { type: 'kill', what: 'dummy', zone: 'village' });
    handleQuestEvent(s, { type: 'talk', npc: 'nobody' });
    expect(s.quest.step).toBe(step);
    expect(s.quest.progress).toBe(0);
  });

  it('counts kill progress and shows it in the tracker', () => {
    const s = fresh();
    while (currentStep(s)!.t !== 'kill') for (const e of eventsFor(s)) handleQuestEvent(s, e);
    const st = currentStep(s)!;
    if (st.t !== 'kill') throw new Error('expected kill step');
    handleQuestEvent(s, { type: 'kill', what: st.what[0], zone: st.zone ?? 'village' });
    expect(s.quest.progress).toBe(st.n > 1 ? 1 : 0);
    if (st.n > 1) expect(stepProgressText(s)).toContain(`(1/${st.n})`);
  });

  it('collect steps complete immediately when the bag already holds the items', () => {
    const s = fresh();
    // advance to the first collect step
    while (currentStep(s) && currentStep(s)!.t !== 'collect') {
      const evs = eventsFor(s);
      for (const e of evs) handleQuestEvent(s, e);
    }
    const st = currentStep(s)!;
    if (st.t !== 'collect') throw new Error('expected collect step');
    const before = s.quest.step;
    addStack(s.inventory, st.item, st.n);
    handleQuestEvent(s, { type: 'inventory' });
    expect(s.quest.step).toBe(before + 1);
  });
});

describe('data integrity', () => {
  it('quest references point at real enemies, bosses and quests', () => {
    for (const q of QUESTS) {
      expect(questById(q.id)).toBe(q);
      for (const st of q.steps) {
        if (st.t === 'kill') for (const w of st.what) expect(ENEMIES[w], `${q.id}: enemy ${w}`).toBeTruthy();
        if (st.t === 'boss') expect(BOSSES[st.boss], `${q.id}: boss ${st.boss}`).toBeTruthy();
        if (st.t === 'collect') expect(ITEMS[st.item]).toBeTruthy();
      }
    }
  });

  it('recipes, market listings and drops reference real items', () => {
    for (const r of RECIPES) {
      for (const i of r.inputs) expect(ITEMS[i.id], `recipe ${r.id} input ${i.id}`).toBeTruthy();
      if ('item' in r.output) expect(ITEMS[r.output.item], `recipe ${r.id} output`).toBeTruthy();
    }
    for (const l of MARKET) expect(ITEMS[l.item], `listing ${l.id}`).toBeTruthy();
    for (const e of Object.values(ENEMIES)) for (const d of e.drops) expect(ITEMS[d.id], `${e.id} drop ${d.id}`).toBeTruthy();
    for (const it of Object.values(ITEMS)) if (it.kind === 'blueprint') expect(RECIPES.some((r) => r.id === it.recipe), `${it.id} teaches a real recipe`).toBe(true);
  });

  it('every element has four jutsu and an ultimate, every mentor is valid', () => {
    for (const el of Object.keys(ELEMENTS) as (keyof typeof ELEMENTS)[]) {
      const list = jutsuFor(el);
      expect(list.length).toBe(5);
      expect(list.map((j) => j.slot).sort()).toEqual([0, 1, 2, 3, 4]);
    }
    for (const m of MENTORS) {
      expect(mentorById(m.id)).toBe(m);
      expect(ELEMENTS[m.element]).toBeTruthy();
    }
  });

  it('feats are unique and award skill points every third feat', () => {
    expect(new Set(FEATS.map((f) => f.id)).size).toBe(FEATS.length);
    const s = fresh();
    s.counters = { kills: 1e6, bestCombo: 1e6, bosses: 1e6, perfect: 1e6, jutsu: 1e6, crafted: 1e6, bought: 1e6, wallRun: 1e6, bounties: 1e6, z_village: 1, z_desert: 1, z_falls: 1, z_rain: 1 };
    const got = checkFeats(s);
    expect(got.length).toBeGreaterThan(3);
    expect(s.skillPoints).toBe(Math.floor(s.feats.length / 3));
    expect(checkFeats(s).length).toBe(0);
  });
});

describe('save data', () => {
  it('new saves start in the village on the first quest with starter gear', () => {
    const s = fresh();
    expect(s.zone).toBe('village');
    expect(s.quest.active).toBe('q1');
    expect(s.equipped.weapon).toBeTruthy();
    expect(countItem(s.inventory, 'ration')).toBe(3);
    expect((s.inventory.find((i) => i.kind === 'stack') as StackItem).qty).toBeGreaterThan(0);
  });

  it('migrate fills in missing fields and rejects foreign data', () => {
    const s = fresh();
    const partial = JSON.parse(JSON.stringify(s));
    delete partial.counters;
    delete partial.recipes;
    delete partial.shards;
    const m = migrate(partial)!;
    expect(m.counters).toEqual({});
    expect(m.recipes).toEqual([]);
    expect(m.shards).toEqual([]);
    expect(m.char.name).toBe('Tester');
    expect(migrate({ version: 99 } as unknown as SaveData)).toBeNull();
    expect(migrate(null as unknown as SaveData)).toBeNull();
  });

  it('round-trips through JSON', () => {
    const s = fresh();
    const back = migrate(JSON.parse(JSON.stringify(s)))!;
    expect(back.level).toBe(s.level);
    expect(back.inventory.length).toBe(s.inventory.length);
    expect(derive(back).maxHp).toBe(derive(s).maxHp);
  });
});
