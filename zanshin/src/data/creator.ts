import type { CharacterDef, Element, Look, MoveStyle, Path, Weapon } from '../types';
import { Rng } from '../core/rng';

export const PATHS: Record<Path, { name: string; tagline: string; color: string; desc: string }> = {
  guardian: {
    name: 'Guardian',
    tagline: 'Protect the villages',
    color: '#3fb2ff',
    desc: 'Sworn to the Lantern Order of Sakuramori. Guardians defend the five lands from the Hollow Syndicate.',
  },
  outlaw: {
    name: 'Outlaw',
    tagline: 'Answer to no one',
    color: '#ff3b5c',
    desc: 'A rogue blade the Syndicate betrayed. Outlaws hunt the Hollow Mask for their own reasons, and for profit.',
  },
};

export interface Mentor {
  id: string;
  path: Path;
  name: string;
  title: string;
  quote: string;
  bonus: string;
  look: Look;
  weapon: Weapon;
  element: Element;
}

const L = (o: Partial<Look>): Look => ({
  build: 1, hairStyle: 0, hairColor: '#222', skin: '#f1c9a5', eyes: '#3a2a20', outfit: '#333', outfit2: '#777', accent: '#c33',
  mask: 'none', headband: true, scarf: false, coat: false, ...o,
});

export const MENTORS: Mentor[] = [
  { id: 'kaito', path: 'guardian', name: 'Kaito Arashi', title: 'The Storm Blade', quote: 'A blade is only as calm as the hand that holds it.', bonus: '+5% critical chance',
    look: L({ hairStyle: 4, hairColor: '#dfe4ee', outfit: '#1d2a44', outfit2: '#e8e8f0', accent: '#5a7cff', coat: true, build: 1 }), weapon: 'katana', element: 'lightning' },
  { id: 'akane', path: 'guardian', name: 'Akane Hino', title: 'The Crimson Lantern', quote: 'Burn bright. Never burn out.', bonus: '+8% jutsu damage',
    look: L({ hairStyle: 1, hairColor: '#c2262e', skin: '#f6d2b6', outfit: '#2b1a1a', outfit2: '#f2e4d0', accent: '#ff7a2a', scarf: true, build: 0 }), weapon: 'kunai', element: 'fire' },
  { id: 'iwao', path: 'guardian', name: 'Iwao Daichi', title: 'The Mountain Sage', quote: 'Be the stone the river cannot move.', bonus: '+10% health',
    look: L({ hairStyle: 3, hairColor: '#5c5c5c', skin: '#c99a75', outfit: '#5b4a2e', outfit2: '#cdb88a', accent: '#d8a45a', build: 2, headband: false }), weapon: 'staff', element: 'earth' },
  { id: 'kuro', path: 'outlaw', name: 'Kuro', title: 'The Exile', quote: 'Loyalty is a leash. Cut it.', bonus: '+5% critical chance',
    look: L({ hairStyle: 2, hairColor: '#111', skin: '#e9bf9a', outfit: '#111', outfit2: '#2a2a33', accent: '#ff3b5c', mask: 'cloth', coat: true, build: 1 }), weapon: 'katana', element: 'wind' },
  { id: 'mei', path: 'outlaw', name: 'Viper Mei', title: 'The Silent Tide', quote: 'Water wins. Give it time.', bonus: '+8% jutsu damage',
    look: L({ hairStyle: 1, hairColor: '#2c3b6e', skin: '#f3d6c0', outfit: '#1a2238', outfit2: '#7a3f8f', accent: '#3fb2ff', build: 0, headband: false, scarf: true }), weapon: 'kunai', element: 'water' },
  { id: 'jin', path: 'outlaw', name: 'One-Eyed Jin', title: 'The Iron Fist', quote: 'Talk is cheap. Bones are cheaper.', bonus: '+10% health',
    look: L({ hairStyle: 0, hairColor: '#d9a520', skin: '#b98560', outfit: '#3d1f12', outfit2: '#8a6a40', accent: '#ffb020', build: 2, headband: false }), weapon: 'fists', element: 'fire' },
];

export const mentorById = (id: string) => MENTORS.find((m) => m.id === id) ?? MENTORS[0];

export const WEAPONS: Record<Weapon, { name: string; desc: string; icon: string }> = {
  katana: { name: 'Katana', desc: 'Balanced reach and power. Charged draw-slash sends out a crescent wave.', icon: '⚔️' },
  kunai: { name: 'Twin Kunai', desc: 'The fastest weapon. Long, flowing combos and spinning finishers.', icon: '🗡️' },
  staff: { name: 'Bo Staff', desc: 'Wide sweeps that hit crowds and keep enemies at a distance.', icon: '🥢' },
  fists: { name: 'Martial Arts', desc: 'Close-range punches and kicks with huge launchers and air combos.', icon: '👊' },
};

export const MOVES: Record<MoveStyle, { name: string; desc: string; icon: string }> = {
  glide: { name: 'Wind Glide', desc: 'Hold jump in the air to glide across the village. Triple jump. Air dash.', icon: '🪁' },
  flash: { name: 'Flash Step', desc: 'Blazing sprint with afterimages. Run straight up any wall.', icon: '⚡' },
  leap: { name: 'Shadow Leap', desc: 'Huge acrobatic jumps, wall-jumps and flips. Land softly from any height.', icon: '🌙' },
};

export const HAIR_STYLES = ['Spiky', 'Ponytail', 'Messy', 'Top Knot', 'Long'];
export const BUILDS = ['Lean', 'Athletic', 'Broad'];
export const HAIR_COLORS = ['#1b1b1f', '#4a2d1c', '#8a5a2b', '#d9a520', '#f2e27a', '#e8e8f0', '#c2262e', '#ff7aa8', '#7a3f8f', '#2c3b6e', '#2fa8ff', '#3e8c4a'];
export const SKINS = ['#ffe0c7', '#f6d2b6', '#f1c9a5', '#e0ac85', '#c99a75', '#a87452', '#7d5237', '#5a3a26'];
export const EYES = ['#3a2a20', '#2a63c9', '#3e8c4a', '#c2262e', '#9b7bff', '#d9a520', '#111111', '#dfe4ee'];
export const OUTFITS = ['#1b1b22', '#26324d', '#2b1a1a', '#1f3b2c', '#3d1f12', '#4b3b66', '#e8e8f0', '#ff6a2a', '#2fa8ff', '#c2262e', '#5b4a2e', '#7a7f8a'];
export const ACCENTS = ['#ff3b5c', '#ff7a2a', '#ffd23f', '#4fe8a8', '#3fb2ff', '#a98bff', '#ffffff', '#111111'];

export interface Cosmetic { id: string; name: string; price: number; desc: string; starter?: boolean }
export const MASKS: Cosmetic[] = [
  { id: 'none', name: 'No Mask', price: 0, desc: '', starter: true },
  { id: 'cloth', name: 'Cloth Face Mask', price: 0, desc: 'Classic lower-face wrap.', starter: true },
  { id: 'fox', name: 'Fox Mask', price: 0, desc: 'White fox spirit mask with red markings.', starter: true },
  { id: 'cat', name: 'Cat Mask', price: 3000, desc: 'Sleek feline mask. Popular with rooftop runners.' },
  { id: 'crow', name: 'Crow Mask', price: 5000, desc: 'Long-beaked mountain-crow mask.' },
  { id: 'oni', name: 'Oni Mask', price: 8000, desc: 'Red demon mask with horns. Terrifies bandits.' },
  { id: 'hollow', name: 'Hollow Mask', price: 0, desc: 'Taken from the Syndicate leader. Not for sale.' },
];

export function randomCharacter(seed = Date.now()): CharacterDef {
  const r = new Rng(seed);
  const path: Path = r.chance(0.5) ? 'guardian' : 'outlaw';
  const mentors = MENTORS.filter((m) => m.path === path);
  const els: Element[] = ['fire', 'water', 'lightning', 'wind', 'earth'];
  const ws: Weapon[] = ['katana', 'kunai', 'staff', 'fists'];
  const ms: MoveStyle[] = ['glide', 'flash', 'leap'];
  const first = ['Ren', 'Sora', 'Hikari', 'Kaede', 'Daiki', 'Yuki', 'Rin', 'Takeo', 'Asuka', 'Haru', 'Kenji', 'Mio', 'Riku', 'Nao', 'Shin'];
  return {
    name: r.pick(first),
    path,
    mentor: r.pick(mentors).id,
    element: r.pick(els),
    weapon: r.pick(ws),
    move: r.pick(ms),
    look: {
      build: r.int(0, 2),
      hairStyle: r.int(0, HAIR_STYLES.length - 1),
      hairColor: r.pick(HAIR_COLORS),
      skin: r.pick(SKINS),
      eyes: r.pick(EYES),
      outfit: r.pick(OUTFITS),
      outfit2: r.pick(OUTFITS),
      accent: r.pick(ACCENTS),
      mask: r.pick(['none', 'none', 'cloth', 'fox']),
      headband: r.chance(0.6),
      scarf: r.chance(0.5),
      coat: r.chance(0.35),
    },
  };
}
