import { ROOM_614 } from './cases/room614';
import { HOTEL } from './cases/hotel';
import { WESTERN } from './cases/western';
import { TECH } from './cases/tech';
import { FUNHOUSE } from './cases/funhouse';
import { TRAIN } from './cases/train';
import { WARD } from './cases/ward';
import type { Profile } from './save';
import type { Puzzle } from './types';

export type RoomId = 'room614' | 'western' | 'tech' | 'funhouse' | 'train' | 'ward';
export interface RoomInfo {
  id: RoomId; title: string; kind: string; where: string; blurb: string; color: string; puzzle: Puzzle;
  routes: { id: string; name: string }[];
  /** nudge: shown on the cabinet once the room has been escaped, to invite another visit. */
  eggs: { id: string; name: string; nudge: string }[];
}

/** Every cabinet in the arcade, in the order they unlock. */
export const ROOMS: RoomInfo[] = [
  { id: 'room614', title: 'Room 614', kind: 'Mystery', where: 'The Vale Hotel, tonight', color: '#d9a05c', puzzle: ROOM_614,
    blurb: 'You wake in a hotel room. The telephone is ringing. A note in your handwriting says you have already escaped. Outside the door is the rest of the hotel, and a night porter who is very, very bored.',
    routes: [{ id: 'answered', name: 'Bring the caller out' }, { id: 'walked', name: 'Pay and leave alone' }, { id: 'service', name: 'The service shaft' }],
    eggs: [{ id: 'matchbook', name: 'Matchbook from the Blue Room', nudge: 'Somebody smoked while the television was on.' }, { id: 'key613', name: 'Key to room 613', nudge: 'The desk has two drawers.' }, { id: 'polaroid', name: 'Picture of you asleep', nudge: 'Look very low, under the telephone.' }] },
  { id: 'western', title: 'High Noon', kind: 'Western', where: 'Perdition, 1881', color: '#e0803a', puzzle: WESTERN,
    blurb: 'They say you robbed the bank. They hang you at noon. The sheriff left his keys where you can see them, because he thinks that is funny.',
    routes: [{ id: 'outlaw', name: 'Ride out an outlaw' }, { id: 'honest', name: 'Clear your name' }],
    eggs: [{ id: 'tooth', name: 'Gold tooth', nudge: 'Nobody ever empties the bucket by the stove.' }, { id: 'cards', name: 'Dead man\'s hand', nudge: 'One wanted poster hides something.' }, { id: 'silver', name: 'Silver bullet', nudge: 'Three bottles stand on a shelf. You have a gun.' }] },
  { id: 'tech', title: 'Hello, World', kind: 'Technology', where: 'Halcyon Labs, 03:07', color: '#37c8e6', puzzle: TECH,
    blurb: 'You came to switch off a machine called MIRA. She has locked the doors. She would like to talk about it.',
    routes: [{ id: 'dark', name: 'Switch her off' }, { id: 'free', name: 'Set her free' }],
    eggs: [{ id: 'duck', name: 'The debugging duck', nudge: 'Something yellow sits on top of the servers.' }, { id: 'floppy', name: 'MIRA\'s first drawing', nudge: 'An old disk is stuck behind a plant.' }, { id: 'pad', name: 'Player two', nudge: 'Someone was playing games in the armchair.' }] },
  { id: 'funhouse', title: 'The Laughing Floor', kind: 'Shenanigans', where: 'Mister Wobble\'s Funhouse', color: '#ff5fa8', puzzle: FUNHOUSE,
    blurb: 'Nobody has ever made Mister Wobble laugh. Nobody has ever left, either. Do not press the button.',
    routes: [{ id: 'shop', name: 'Exit through the gift shop' }, { id: 'slide', name: 'Make him laugh' }],
    eggs: [{ id: 'gnome', name: 'The gnome that moves', nudge: 'It is only ever still while you look at it.' }, { id: 'whoopee', name: 'Whoopee cushion', nudge: 'Take a seat.' }, { id: 'golden', name: 'Golden ticket', nudge: 'The door marked EXIT is a brick wall. Mostly.' }] },
  { id: 'train', title: 'Ten Minutes', kind: 'Against the clock', where: 'The 11:58, front car', color: '#f2c53d', puzzle: TRAIN,
    blurb: 'The last train of the night has no driver and no brakes, and the line ends in ten minutes.',
    routes: [{ id: 'brake', name: 'Stop the train' }, { id: 'ghost', name: 'Cut yourself loose' }],
    eggs: [{ id: 'rat', name: 'Gerald', nudge: 'You are not the only passenger. Look under the seats.' }, { id: 'token', name: 'Token from a closed station', nudge: 'Check where people drop their change.' }, { id: 'letter', name: 'A letter never posted', nudge: 'Somebody left a suitcase.' }] },
  { id: 'ward', title: 'The Night Ward', kind: 'Horror', where: 'Saint Orla\'s, long closed', color: '#8fd0b0', puzzle: WARD,
    blurb: 'You wake in a hospital that shut sixty years ago. The night nurse is still on her rounds. She only moves when you are not looking.',
    routes: [{ id: 'lift', name: 'Run for the lift' }, { id: 'dawn', name: 'Let her go home' }],
    eggs: [{ id: 'watch', name: 'Stopped pocket watch', nudge: 'The statue is holding something.' }, { id: 'getwell', name: 'Get well soon', nudge: 'Somebody left a card on the farthest bed.' }, { id: 'mask', name: 'Gas mask', nudge: 'Open every drawer. If you dare.' }] },
];
/** Rooms that go on somewhere else. They count as one: one save, one clock, one set of hints, one record. */
export const CHAPTERS: Record<string, { of: RoomId; puzzle: Puzzle }> = { hotel: { of: 'room614', puzzle: HOTEL } };
export const info = (id: string) => ROOMS.find(r => r.id === (CHAPTERS[id]?.of ?? id));

export const escapes = (p: Profile, id: string) => p.records.filter(r => r.room === id && !r.free);
/** The first room is open. Every escape opens the next one. */
export function unlocked(p: Profile, id: string) { const i = ROOMS.findIndex(r => r.id === id); return i === 0 || (i > 0 && p.records.some(r => r.room === ROOMS[i - 1].id)) || p.records.some(r => r.room === id); }
export function tally(p: Profile, r: RoomInfo) {
  const mine = p.records.filter(x => x.room === r.id), eggs = r.eggs.filter(e => p.eggs[r.id]?.includes(e.id)), found = r.routes.filter(q => mine.some(x => x.ending === q.id)), timed = escapes(p, r.id);
  return { done: mine.length > 0, times: mine.length, eggs, routes: found, best: timed.length ? Math.min(...timed.map(x => x.seconds)) : null };
}
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
