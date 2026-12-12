import type { Element } from '../types';

export type JutsuKind =
  | 'bolt' | 'cone' | 'nova' | 'pillar' | 'dash' | 'line' | 'chain' | 'teleport' | 'heal' | 'guard' | 'leap' | 'stun'
  | 'ult_meteor' | 'ult_dragon' | 'ult_storm' | 'ult_tornado' | 'ult_fist';

export interface JutsuDef {
  id: string;
  element: Element;
  slot: number; // 0..3, 4 = ultimate
  name: string;
  seal: string; // hand-seal shout shown in the cut-in
  desc: string;
  kind: JutsuKind;
  cost: number; // ki
  cd: number; // seconds
  dmg: number; // multiplier on Might
  unlock: number; // level
}

export const ELEMENTS: Record<Element, { name: string; art: string; color: number; color2: number; css: string; glyph: string; desc: string }> = {
  fire: { name: 'Fire', art: 'Flame Arts', color: 0xff5a1f, color2: 0xffd23f, css: '#ff6a2a', glyph: '炎', desc: 'Raw power. Explosions, burning ground and a meteor storm.' },
  water: { name: 'Water', art: 'Tide Arts', color: 0x2fa8ff, color2: 0xbff4ff, css: '#3fb2ff', glyph: '水', desc: 'Control and healing. Pull enemies in, launch them, mend wounds.' },
  lightning: { name: 'Lightning', art: 'Storm Arts', color: 0x9b7bff, color2: 0xe9f0ff, css: '#a98bff', glyph: '雷', desc: 'Speed and precision. Chain strikes and blink attacks.' },
  wind: { name: 'Wind', art: 'Gale Arts', color: 0x46e6a0, color2: 0xe6fff4, css: '#4fe8a8', glyph: '風', desc: 'Range and mobility. Cutting waves, cyclones and aerial slams.' },
  earth: { name: 'Earth', art: 'Stone Arts', color: 0xd09a4e, color2: 0xfff0c8, css: '#d8a45a', glyph: '岩', desc: 'Toughness. Stone armour, spikes, quakes and a titan fist.' },
};

const J = (id: string, element: Element, slot: number, name: string, seal: string, kind: JutsuKind, cost: number, cd: number, dmg: number, unlock: number, desc: string): JutsuDef => ({
  id, element, slot, name, seal, kind, cost, cd, dmg, unlock, desc,
});

export const JUTSU: JutsuDef[] = [
  // Fire
  J('phoenix_bolt', 'fire', 0, 'Phoenix Bolt', 'Tora · Uma', 'bolt', 14, 2.2, 1.8, 1, 'Spit a blazing bird of fire that explodes on impact.'),
  J('blazing_fan', 'fire', 1, 'Blazing Fan', 'Hebi · Tori', 'cone', 22, 6, 2.4, 3, 'A roaring cone of flame that sets enemies alight.'),
  J('inferno_pillar', 'fire', 2, 'Inferno Pillar', 'I · Tora · Saru', 'pillar', 30, 9, 3.6, 6, 'The ground under your target erupts into a column of fire, launching it.'),
  J('flame_step', 'fire', 3, 'Flame Step', 'Uma', 'dash', 18, 7, 2.2, 10, 'Dash through enemies leaving a trail of fire.'),
  J('crimson_starfall', 'fire', 4, 'Crimson Starfall', 'Tora · Ryu · Tori · Tora', 'ult_meteor', 0, 1, 2.6, 12, 'ULTIMATE: Call blazing meteors down across the battlefield.'),
  // Water
  J('tide_orb', 'water', 0, 'Tide Orb', 'Ne · Ushi', 'bolt', 14, 2.2, 1.7, 1, 'A spinning orb of water that seeks the nearest foe.'),
  J('whirlpool_ring', 'water', 1, 'Whirlpool Ring', 'Ushi · Tatsu', 'nova', 24, 7, 2.2, 3, 'A ring of rushing water that drags enemies in and lifts them up.'),
  J('torrent_lance', 'water', 2, 'Torrent Lance', 'Tatsu · Hebi · Ne', 'line', 28, 8, 3.4, 6, 'A pressurised beam of water that pierces everything in a line.'),
  J('healing_rain', 'water', 3, 'Healing Rain', 'Hitsuji', 'heal', 30, 16, 0, 10, 'Restore a large part of your health over a few seconds.'),
  J('leviathan_surge', 'water', 4, 'Leviathan Surge', 'Tatsu · Ushi · Tori · Tatsu', 'ult_dragon', 0, 1, 2.8, 12, 'ULTIMATE: A colossal water dragon crashes through every enemy around you.'),
  // Lightning
  J('thunder_needle', 'lightning', 0, 'Thunder Needle', 'Saru · Ne', 'bolt', 12, 1.8, 1.6, 1, 'A crackling needle of lightning, very fast.'),
  J('chain_spark', 'lightning', 1, 'Chain Spark', 'Ne · Tori', 'chain', 22, 6, 2.0, 3, 'Lightning leaps between up to five enemies.'),
  J('thunderstep', 'lightning', 2, 'Thunderstep Strike', 'Saru · Tatsu · Ne', 'teleport', 24, 7, 3.4, 6, 'Blink to your target in a flash and strike with a thunderclap.'),
  J('storm_cage', 'lightning', 3, 'Storm Cage', 'Ushi', 'stun', 26, 12, 1.2, 10, 'A field of lightning that stuns everything nearby.'),
  J('heavens_wrath', 'lightning', 4, "Heaven's Wrath", 'Saru · Tori · Ne · Saru', 'ult_storm', 0, 1, 3.0, 12, 'ULTIMATE: The sky splits; lightning strikes every enemy again and again.'),
  // Wind
  J('crescent_gale', 'wind', 0, 'Crescent Gale', 'Tori · I', 'bolt', 13, 2, 1.7, 1, 'A razor wind crescent that cuts through every enemy in its path.'),
  J('cyclone', 'wind', 1, 'Cyclone', 'I · Tatsu', 'nova', 22, 7, 2.1, 3, 'Spin up a cyclone that sucks enemies in and throws them into the air.'),
  J('vacuum_palm', 'wind', 2, 'Vacuum Palm', 'Tori · Uma · I', 'cone', 24, 7, 3.0, 6, 'A blast of compressed air that hurls enemies away.'),
  J('sky_step', 'wind', 3, 'Sky Step', 'Tori', 'leap', 20, 8, 3.0, 10, 'Leap into the sky on the wind and crash down in a shockwave.'),
  J('tempest_dragon', 'wind', 4, 'Tempest Dragon', 'I · Tatsu · Tori · I', 'ult_tornado', 0, 1, 2.7, 12, 'ULTIMATE: A towering tornado tears across the field, shredding enemies.'),
  // Earth
  J('stone_spikes', 'earth', 0, 'Stone Spikes', 'I · Hitsuji', 'line', 14, 2.4, 1.8, 1, 'A line of stone spikes bursts from the ground.'),
  J('boulder_toss', 'earth', 1, 'Boulder Toss', 'Ushi · I', 'bolt', 22, 6, 2.6, 3, 'Rip a boulder from the earth and hurl it.'),
  J('granite_skin', 'earth', 2, 'Granite Skin', 'Hitsuji · Ushi', 'guard', 24, 15, 0, 6, 'Stone armour: take 60% less damage for 8 seconds.'),
  J('quake_stomp', 'earth', 3, 'Quake Stomp', 'I', 'stun', 26, 10, 2.2, 10, 'Stamp the ground, knocking down and stunning nearby enemies.'),
  J('titan_fist', 'earth', 4, "Titan's Fist", 'I · Ushi · Hitsuji · I', 'ult_fist', 0, 1, 3.2, 12, 'ULTIMATE: A gigantic stone fist erupts and smashes the area.'),
];

export function jutsuFor(el: Element): JutsuDef[] {
  return JUTSU.filter((j) => j.element === el).sort((a, b) => a.slot - b.slot);
}
