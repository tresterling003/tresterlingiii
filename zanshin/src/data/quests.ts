import type { ZoneId } from '../types';

export type Line = string | { guardian: string; outlaw: string };

export type Step =
  | { t: 'talk'; npc: string; text: string; lines: Line[] }
  | { t: 'goto'; zone: ZoneId; poi: string; r: number; text: string }
  | { t: 'kill'; what: string[]; n: number; zone?: ZoneId; text: string; event?: string }
  | { t: 'boss'; boss: string; zone: ZoneId; poi: string; text: string }
  | { t: 'combo'; n: number; text: string }
  | { t: 'jutsu'; n: number; text: string }
  | { t: 'craft'; n: number; text: string }
  | { t: 'buy'; text: string }
  | { t: 'collect'; item: string; n: number; text: string }
  | { t: 'travel'; zone: ZoneId; text: string; night?: boolean }
  | { t: 'meditate'; zone: ZoneId; poi: string; text: string }
  | { t: 'shard'; text: string };

export interface Quest {
  id: string;
  name: string;
  chapter: string;
  summary: string;
  level: number;
  steps: Step[];
  reward: { xp: number; mon: number; items?: { id: string; qty: number }[]; gear?: { slot: 'head' | 'chest' | 'hands' | 'legs' | 'feet' | 'weapon'; rarity: 1 | 2 | 3 | 4 }[] };
}

export const QUESTS: Quest[] = [
  {
    id: 'q1', name: 'The Way of Zanshin', chapter: 'Chapter 1', level: 1,
    summary: 'Your mentor waits at the training grounds to test your skills.',
    steps: [
      { t: 'talk', npc: 'mentor', text: 'Speak with your mentor in the training grounds', lines: [
        { guardian: 'So you are the new recruit, {name}. The Lantern Order needs every blade. The Hollow Syndicate stole a Spirit Scroll last night.', outlaw: '{name}. The Syndicate left you for dead. Good: dead people are underestimated. Let us see if you can still fight.' },
        'Zanshin means remaining mind: staying aware even after the strike lands. Show me. Strike those training dummies with a full combo.',
      ] },
      { t: 'combo', n: 5, text: 'Land a 5-hit combo on the training dummies' },
      { t: 'jutsu', n: 3, text: 'Use your jutsu 3 times' },
      { t: 'kill', what: ['dummy'], n: 4, text: 'Destroy 4 training dummies' },
      { t: 'kill', what: ['sparring'], n: 1, text: 'Defeat your sparring partner Daisuke', event: 'sparring' },
      { t: 'talk', npc: 'mentor', text: 'Report to your mentor', lines: [
        'Not bad. Your guard is sloppy, but your heart is in the right place.',
        'Smoke! That is coming from the main gate. The Syndicate is attacking. Go, now!',
      ] },
    ],
    reward: { xp: 300, mon: 300, items: [{ id: 'ration', qty: 3 }], gear: [{ slot: 'hands', rarity: 2 }] },
  },
  {
    id: 'q2', name: 'Smoke at the Gate', chapter: 'Chapter 1', level: 2,
    summary: 'The Hollow Syndicate is attacking the great south gate of Sakuramori.',
    steps: [
      { t: 'goto', zone: 'village', poi: 'gate', r: 22, text: 'Run to the great south gate' },
      { t: 'kill', what: ['bandit', 'thrower', 'brute'], n: 8, zone: 'village', text: 'Drive back the Syndicate raiders', event: 'siege' },
      { t: 'boss', boss: 'gorrum', zone: 'village', poi: 'gate', text: 'Defeat Gorrum, the Iron Oni' },
      { t: 'talk', npc: 'captain', text: 'Speak with Captain Hoshi at the gate', lines: [
        { guardian: 'You held the gate, {name}! The whole watch saw it. The Lantern Order owes you.', outlaw: 'An outlaw saving our gate. I will not forget this, {name}, whatever the council says.' },
        'Gorrum was only muscle. A raider talked: the Syndicate is after all four Spirit Scrolls. Without them the shrines fall silent and the land goes dark.',
        'Before you chase them, get properly equipped. Smith Tetsu at the forge can make you real armour.',
      ] },
    ],
    reward: { xp: 700, mon: 600, items: [{ id: 'iron_ore', qty: 2 }, { id: 'silk', qty: 3 }] },
  },
  {
    id: 'q3', name: 'Steel and Coin', chapter: 'Chapter 2', level: 4,
    summary: 'Gear up at the forge and the marketplace before you leave the village.',
    steps: [
      { t: 'talk', npc: 'smith', text: 'Visit Smith Tetsu at the forge', lines: [
        'Hah! The gate hero. Your gear looks like it was made of rice paper.',
        'Bring me iron ore. Bandits carry it, and so do the ore rocks around the village wall. Then use my forge to craft something. Watch your carry weight!',
      ] },
      { t: 'collect', item: 'iron_ore', n: 3, text: 'Gather 3 Iron Ore (ore rocks or bandits)' },
      { t: 'craft', n: 1, text: 'Craft an item at the Craft & Forge station' },
      { t: 'buy', text: 'Buy anything from the Marketplace' },
      { t: 'talk', npc: 'mentor', text: 'Return to your mentor', lines: [
        'You look like a real shinobi now. Good.',
        'Our scouts tracked the Syndicate west to Sunscar Canyon, the desert of the sand villages. They are going for the Sun Scroll. Use the travel shrine by the gate.',
      ] },
    ],
    reward: { xp: 600, mon: 400, items: [{ id: 'ki_pill', qty: 2 }] },
  },
  {
    id: 'q4', name: 'Sands of Sunscar', chapter: 'Chapter 3', level: 7,
    summary: 'Recover the Sun Scroll from the Syndicate in Sunscar Canyon.',
    steps: [
      { t: 'travel', zone: 'desert', text: 'Travel to Sunscar Canyon (travel shrine or map)' },
      { t: 'talk', npc: 'scout', text: 'Meet Scout Sayo at the canyon gate', lines: [
        'You are the one from Sakuramori? Keep your head down. The heat here kills slower than the raiders, but it still kills.',
        'The Syndicate hired Zaruk, the Tyrant of the Dunes. His raiders hold the canyon. Thin them out, then head for the Wind Keep, the great dome.',
      ] },
      { t: 'kill', what: ['raider', 'sand_slinger', 'golem'], n: 8, zone: 'desert', text: 'Defeat Sunscar raiders' },
      { t: 'boss', boss: 'zaruk', zone: 'desert', poi: 'keep', text: 'Defeat Zaruk at the Wind Keep' },
      { t: 'talk', npc: 'scout', text: 'Return the Sun Scroll to Scout Sayo', lines: [
        'The Sun Scroll! You actually did it.',
        'Zaruk was carrying a letter sealed with a white mask. "The Tide Scroll next. Mirror Falls." Hurry!',
      ] },
    ],
    reward: { xp: 1600, mon: 1200, items: [{ id: 'scroll_sun', qty: 1 }, { id: 'spirit_crystal', qty: 1 }] },
  },
  {
    id: 'q5', name: 'The Mirror Falls', chapter: 'Chapter 4', level: 12,
    summary: 'Find the hermit of the Mirror Falls and awaken your true power.',
    steps: [
      { t: 'travel', zone: 'falls', text: 'Travel to the Mirror Falls' },
      { t: 'talk', npc: 'hermit', text: 'Find Old Kawa, the hermit of the falls', lines: [
        'Hmm. Another young blade full of noise. The Syndicate came too. They woke Mizuchi, the spirit of the lake.',
        'You cannot beat a spirit with an angry mind. Sit behind the great waterfall and meditate. Find your stillness and your power will follow.',
      ] },
      { t: 'meditate', zone: 'falls', poi: 'meditate', text: 'Meditate on the ledge behind the great waterfall' },
      { t: 'kill', what: ['ronin', 'wraith'], n: 6, zone: 'falls', text: 'Clear the Syndicate from the lake shore' },
      { t: 'boss', boss: 'mizuchi', zone: 'falls', poi: 'lake', text: 'Calm Mizuchi, Spirit of the Falls' },
      { t: 'talk', npc: 'hermit', text: 'Speak with Old Kawa', lines: [
        'The lake is still again. And the Tide Scroll, safe. You have learned something after all.',
        'The man behind this hides in Rainspire, the city where it never stops raining. He calls himself the Hollow Mask.',
      ] },
    ],
    reward: { xp: 2600, mon: 2000, items: [{ id: 'scroll_tide', qty: 1 }, { id: 'elixir', qty: 2 }] },
  },
  {
    id: 'q6', name: 'City of Endless Rain', chapter: 'Chapter 5', level: 18,
    summary: 'Infiltrate Rainspire and confront the Hollow Mask.',
    steps: [
      { t: 'travel', zone: 'rain', text: 'Travel to Rainspire' },
      { t: 'talk', npc: 'informant', text: 'Meet the informant Nezumi in the alley', lines: [
        'Psst. Over here. Nobody walks these streets at night unless they want to disappear.',
        'His agents wear white masks. Take enough of them down and he will come out himself. He always does. He has an ego.',
      ] },
      { t: 'kill', what: ['agent', 'enforcer'], n: 10, zone: 'rain', text: 'Defeat Hollow agents in Rainspire' },
      { t: 'boss', boss: 'hollow', zone: 'rain', poi: 'monolith', text: 'Confront the Hollow Mask at the Monolith' },
      { t: 'talk', npc: 'informant', text: 'Talk to Nezumi', lines: [
        'He... vanished! Into smoke, laughing. I heard him: "Let the stars fall on Sakuramori."',
        'He is going to your village. Tonight. Go!',
      ] },
    ],
    reward: { xp: 4000, mon: 3000, items: [{ id: 'storm_shard', qty: 3 }] },
  },
  {
    id: 'q7', name: 'Starfall over Sakuramori', chapter: 'Finale', level: 24,
    summary: 'The Hollow Mask is raining fire on your home. End this.',
    steps: [
      { t: 'travel', zone: 'village', night: true, text: 'Return to Sakuramori (night)' },
      { t: 'goto', zone: 'village', poi: 'overlook', r: 18, text: 'Climb to the Guardian Overlook above the village' },
      { t: 'boss', boss: 'hollow_final', zone: 'village', poi: 'overlook', text: 'Defeat the Hollow Mask' },
      { t: 'talk', npc: 'mentor', text: 'Speak with your mentor', lines: [
        { guardian: 'It is over. The sky is quiet again. Sakuramori will tell your story for a hundred years, {name}.', outlaw: 'You did it, {name}. An outlaw saved the village that would not have you. Funny how that works.' },
        'Zanshin. Remaining mind. The fight is over, but stay watchful. There are always more shadows.',
        'The bounty board will keep you busy, and there are Spirit Shards hidden in every land. Go: the world is yours.',
      ] },
    ],
    reward: { xp: 8000, mon: 10000, items: [{ id: 'elixir', qty: 3 }] },
  },
];

export const questById = (id: string) => QUESTS.find((q) => q.id === id);
