import type { SaveData } from '../types';

export interface Feat {
  id: string;
  name: string;
  desc: string;
  icon: string;
  check: (s: SaveData) => boolean;
}

const c = (s: SaveData, k: string) => s.counters[k] ?? 0;

export const FEATS: Feat[] = [
  { id: 'first_blood', name: 'First Blood', desc: 'Defeat your first enemy.', icon: '🩸', check: (s) => c(s, 'kills') >= 1 },
  { id: 'kills_100', name: 'Hundred Cuts', desc: 'Defeat 100 enemies.', icon: '⚔️', check: (s) => c(s, 'kills') >= 100 },
  { id: 'kills_500', name: 'Legend of the Blade', desc: 'Defeat 500 enemies.', icon: '🗡️', check: (s) => c(s, 'kills') >= 500 },
  { id: 'combo_20', name: 'Flowing Water', desc: 'Land a 20-hit combo.', icon: '🌊', check: (s) => c(s, 'bestCombo') >= 20 },
  { id: 'combo_50', name: 'Thousand Strikes', desc: 'Land a 50-hit combo.', icon: '💫', check: (s) => c(s, 'bestCombo') >= 50 },
  { id: 'air_10', name: 'Sky Dancer', desc: 'Land 10 hits in one air combo.', icon: '🪽', check: (s) => c(s, 'bestAir') >= 10 },
  { id: 'perfect_10', name: 'Untouchable', desc: 'Perform 10 perfect dodges.', icon: '👻', check: (s) => c(s, 'perfectDodges') >= 10 },
  { id: 'parry_10', name: 'Iron Wall', desc: 'Perfect-block 10 attacks.', icon: '🛡️', check: (s) => c(s, 'parries') >= 10 },
  { id: 'sub_5', name: 'Just a Log', desc: 'Escape with Substitution 5 times.', icon: '🪵', check: (s) => c(s, 'substitutions') >= 5 },
  { id: 'ult_1', name: 'Awakened', desc: 'Unleash your first ultimate jutsu.', icon: '🔥', check: (s) => c(s, 'ults') >= 1 },
  { id: 'ult_25', name: 'Overdrive', desc: 'Unleash 25 ultimate jutsu.', icon: '☄️', check: (s) => c(s, 'ults') >= 25 },
  { id: 'level_10', name: 'Chunin Spirit', desc: 'Reach level 10.', icon: '⭐', check: (s) => s.level >= 10 },
  { id: 'level_20', name: 'Jonin Spirit', desc: 'Reach level 20.', icon: '🌟', check: (s) => s.level >= 20 },
  { id: 'level_30', name: 'Shadow Master', desc: 'Reach level 30.', icon: '👑', check: (s) => s.level >= 30 },
  { id: 'boss_gorrum', name: 'Gatekeeper', desc: 'Defeat Gorrum, the Iron Oni.', icon: '👹', check: (s) => c(s, 'boss_gorrum') >= 1 },
  { id: 'boss_zaruk', name: 'Dune Breaker', desc: 'Defeat Zaruk.', icon: '🏜️', check: (s) => c(s, 'boss_zaruk') >= 1 },
  { id: 'boss_mizuchi', name: 'Still Waters', desc: 'Calm Mizuchi.', icon: '🐉', check: (s) => c(s, 'boss_mizuchi') >= 1 },
  { id: 'boss_hollow', name: 'Unmasked', desc: 'Defeat the Hollow Mask for good.', icon: '🎭', check: (s) => c(s, 'boss_hollow_final') >= 1 },
  { id: 'craft_5', name: 'Apprentice Smith', desc: 'Craft 5 items.', icon: '🔨', check: (s) => c(s, 'crafted') >= 5 },
  { id: 'rich', name: 'Merchant Prince', desc: 'Hold 20 000 Mon at once.', icon: '💰', check: (s) => s.mon >= 20000 },
  { id: 'shards_5', name: 'Spirit Seeker', desc: 'Find 5 Spirit Shards.', icon: '✨', check: (s) => s.shards.length >= 5 },
  { id: 'shards_all', name: 'Spirit Sage', desc: 'Find all 20 Spirit Shards.', icon: '🌠', check: (s) => s.shards.length >= 20 },
  { id: 'wall_100', name: 'Gravity Optional', desc: 'Wall-run for 100 meters in total.', icon: '🧗', check: (s) => c(s, 'wallRun') >= 100 },
  { id: 'travel_all', name: 'Wanderer', desc: 'Visit all four lands.', icon: '🗺️', check: (s) => c(s, 'z_village') + c(s, 'z_desert') + c(s, 'z_falls') + c(s, 'z_rain') >= 4 },
  { id: 'bounty_5', name: 'Bounty Hunter', desc: 'Complete 5 bounties.', icon: '📜', check: (s) => c(s, 'bounties') >= 5 },
];

/** Returns newly earned feats and records them. Every 3 feats grant a skill point. */
export function checkFeats(save: SaveData): Feat[] {
  const out: Feat[] = [];
  for (const f of FEATS) {
    if (save.feats.includes(f.id)) continue;
    if (f.check(save)) {
      save.feats.push(f.id);
      out.push(f);
      if (save.feats.length % 3 === 0) save.skillPoints += 1;
    }
  }
  return out;
}
