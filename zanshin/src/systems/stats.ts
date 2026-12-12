import type { GearItem, SaveData, Slot, Stats } from '../types';
import { mentorById } from '../data/creator';

export const MAX_LEVEL = 30;
export const SLOTS: Slot[] = ['head', 'chest', 'hands', 'legs', 'feet', 'weapon'];

export function xpToNext(level: number): number {
  if (level >= MAX_LEVEL) return Infinity;
  // Near-linear curve (tuned so the story keeps players close to each boss's level).
  return Math.round(90 * Math.pow(level, 0.95));
}

/** Adds XP and returns the number of levels gained. Mutates save. */
export function grantXp(save: SaveData, xp: number): number {
  let gained = 0;
  if (save.level >= MAX_LEVEL) return 0;
  save.xp += Math.max(0, Math.round(xp));
  while (save.level < MAX_LEVEL && save.xp >= xpToNext(save.level)) {
    save.xp -= xpToNext(save.level);
    save.level++;
    save.skillPoints += 1;
    gained++;
  }
  if (save.level >= MAX_LEVEL) save.xp = 0;
  return gained;
}

export interface SkillDef { id: string; name: string; icon: string; max: number; per: number; desc: string }
export const SKILLS: SkillDef[] = [
  { id: 'might', name: 'Might', icon: '💥', max: 10, per: 4, desc: '+4% damage per rank' },
  { id: 'vitality', name: 'Vitality', icon: '❤️', max: 10, per: 6, desc: '+6% max health per rank' },
  { id: 'flow', name: 'Ki Flow', icon: '🌀', max: 10, per: 6, desc: '+6% max ki and ki regeneration per rank' },
  { id: 'agility', name: 'Agility', icon: '💨', max: 10, per: 3, desc: '+3% move speed and -5% dodge cost per rank' },
  { id: 'precision', name: 'Precision', icon: '🎯', max: 10, per: 2, desc: '+2% critical chance per rank' },
  { id: 'ultimate', name: 'Overdrive', icon: '🔥', max: 5, per: 10, desc: '+10% ultimate meter gain per rank' },
];
export const JUTSU_MAX_RANK = 5;

export function baseStats(level: number): Stats {
  return { might: 10 + level * 3, vitality: 10 + level * 3, defense: 4 + level * 1.5, focus: 10 + level * 2, crit: 5 };
}

export function gearStats(equipped: Partial<Record<Slot, GearItem>>): Stats {
  const s: Stats = { might: 0, vitality: 0, defense: 0, focus: 0, crit: 0 };
  for (const slot of SLOTS) {
    const g = equipped[slot];
    if (!g) continue;
    s.might += g.stats.might;
    s.vitality += g.stats.vitality;
    s.defense += g.stats.defense;
    s.focus += g.stats.focus;
    s.crit += g.stats.crit;
  }
  return s;
}

export function combatRating(equipped: Partial<Record<Slot, GearItem>>): number {
  let sum = 0;
  for (const slot of SLOTS) {
    const g = equipped[slot];
    sum += g ? g.level * (1 + g.rarity * 0.25) : 0;
  }
  return Math.round((sum / SLOTS.length) * 4 + 10);
}

export interface Derived {
  stats: Stats;
  maxHp: number;
  maxKi: number;
  attack: number;
  jutsuPower: number;
  reduction: number; // 0..0.8 damage reduction
  critChance: number; // 0..1
  speedMul: number;
  dodgeCostMul: number;
  ultGain: number;
  cr: number;
}

export function derive(save: SaveData): Derived {
  const b = baseStats(save.level);
  const g = gearStats(save.equipped);
  const sk = (id: string) => save.skills[id] ?? 0;
  const stats: Stats = {
    might: b.might + g.might,
    vitality: b.vitality + g.vitality,
    defense: b.defense + g.defense,
    focus: b.focus + g.focus,
    crit: b.crit + g.crit,
  };
  const mentor = mentorById(save.char.mentor);
  const bonusHp = mentor.bonus.includes('health') ? 1.1 : 1;
  const bonusJutsu = mentor.bonus.includes('jutsu') ? 1.08 : 1;
  const bonusCrit = mentor.bonus.includes('critical') ? 0.05 : 0;
  const maxHp = Math.round((120 + stats.vitality * 9) * (1 + sk('vitality') * 0.06) * bonusHp);
  const maxKi = Math.round((90 + stats.focus * 1.5) * (1 + sk('flow') * 0.06));
  const attack = stats.might * (1 + sk('might') * 0.04);
  return {
    stats,
    maxHp,
    maxKi,
    attack,
    jutsuPower: attack * bonusJutsu,
    reduction: Math.min(0.75, stats.defense / (stats.defense + 120)),
    critChance: Math.min(0.75, stats.crit / 100 + sk('precision') * 0.02 + bonusCrit),
    speedMul: 1 + sk('agility') * 0.03,
    dodgeCostMul: 1 - sk('agility') * 0.05,
    ultGain: 1 + sk('ultimate') * 0.1,
    cr: combatRating(save.equipped),
  };
}

export function rollDamage(attack: number, mult: number, reduction: number, critChance: number, rnd: number, rnd2: number): { dmg: number; crit: boolean } {
  const crit = rnd < critChance;
  const spread = 0.9 + rnd2 * 0.2;
  const dmg = attack * mult * spread * (crit ? 1.75 : 1) * (1 - reduction);
  return { dmg: Math.max(1, Math.round(dmg)), crit };
}

export function enemyLevelStats(baseHp: number, baseDmg: number, level: number) {
  return {
    hp: Math.round(baseHp * (1 + 0.32 * (level - 1))),
    dmg: Math.round(baseDmg * (1 + 0.16 * (level - 1))),
    defense: 2 + level * 1.4,
  };
}

export function skillCost(rank: number): number {
  return rank < 5 ? 1 : 2;
}
