import type { Difficulty } from './hints';
import { BUDGET } from './hints';
import { mmss, ROOMS } from './rooms';

/** The whole game: six rooms inside one machine, an arcade to come back to after each, and a story that remembers how every room was left. */
export interface NightPart { room: string; route: string; seconds: number; hints: number }
export interface NightSave {
  version: 2; difficulty: Difficulty; /** The street, the old arcade and the fall into the machine are behind the player. */ intro: boolean; /** Room 614 is shuffled for people who have finished the game before. */ seed: string | null;
  /** The room being played, counted from 0. 6: only the box is left. */
  at: number;
  /** Spent in finished rooms and lost attempts. The running room keeps its own count until it ends. */
  hints: number; seconds: number;
  /** Hints lost to failed attempts at the room being played. */ spent: number;
  /** Steps of the running room already paid for in a lost attempt. */
  paid: string[]; parts: NightPart[]; /** room.secret, found this night. */ eggs: string[];
}
export interface NightRecord { when: string; seconds: number; hints: number; difficulty: Difficulty; kind: number; eggs: number }

export const newNight = (difficulty: Difficulty, seed: string | null = null): NightSave => ({ version: 2, difficulty, intro: false, seed, at: 0, spent: 0, hints: 0, seconds: 0, paid: [], parts: [], eggs: [] });
export function readNight(n: NightSave | null): NightSave | null {
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (!n || n.version !== 2 || typeof n.intro !== 'boolean' || !num(n.spent) || !['easy', 'medium', 'hard'].includes(n.difficulty) || !num(n.at) || !num(n.hints) || !num(n.seconds)) return null;
  if (!Array.isArray(n.parts) || !Array.isArray(n.paid) || !Array.isArray(n.eggs) || n.parts.length !== n.at || n.at > ROOMS.length) return null;
  if (!n.parts.every((p, i) => p?.room === ROOMS[i].id && ROOMS[i].routes.some(r => r.id === p.route) && num(p.seconds) && num(p.hints))) return null;
  return { ...n, seed: n.seed ?? null };
}
/** Hints left for the room that starts now. Every room has its own, but losing it does not give them back. */
export const nightBudget = (n: NightSave) => Math.max(0, BUDGET[n.difficulty] - n.spent);
export function lostAttempt(n: NightSave, seconds: number, hints: number, paid: Iterable<string>): NightSave { return { ...n, seconds: n.seconds + seconds, hints: n.hints + hints, spent: n.spent + hints, paid: [...new Set([...n.paid, ...paid])] }; }
export function leftRoom(n: NightSave, route: string, seconds: number, hints: number): NightSave {
  return { ...n, at: n.at + 1, seconds: n.seconds + seconds, hints: n.hints + hints, spent: 0, paid: [], parts: [...n.parts, { room: ROOMS[n.at].id, route, seconds: Math.round(seconds), hints }] };
}

/** Who is stuck in each room, and the way out that takes them along. */
export const STUCK_THERE: Record<string, { who: string; route: string }> = {
  room614: { who: 'the caller', route: 'answered' }, western: { who: 'the town', route: 'honest' }, tech: { who: 'MIRA', route: 'free' },
  funhouse: { who: 'Mister Wobble', route: 'slide' }, train: { who: 'the last passenger', route: 'ghost' }, ward: { who: 'the nurse', route: 'dawn' },
};
/** What comes back to the player on the way out of each room. Together they say who they are and what they did. */
export const MEMORY: Record<string, string> = {
  room614: 'Something comes back. A hotel. You stayed a month, and drew doors on every napkin in the place.',
  western: 'Something comes back. A toy gallows made of matchsticks, and two people laughing at it until they cried.',
  tech: 'Something comes back. You wrote a small program that said hello. It was somebody else who taught it to say your name.',
  funhouse: 'Something comes back. A joke. It was not a good joke. He laughed at it anyway, every single time.',
  train: 'Something comes back. The last train, and running for it. There were two of you running. Only one of you was on it.',
  ward: 'Something comes back. A locked door, and a voice behind it, still cheerful: very funny, boss. You can open it now.',
};

const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`), cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export type Last = 'alone' | 'together' | 'stay';
/** He only takes the hand of somebody who came back for most of the others. */
export const saved = (n: NightSave) => n.parts.filter(p => STUCK_THERE[p.room].route === p.route).length;
export const trusts = (n: NightSave) => saved(n) >= 4;
const LAST: Record<Last, string> = {
  together: 'He looks at your hand for a long time. Then he takes it, and complains about how cold it is. The street door opens. It is not painted on any more.',
  stay: 'You sit down where he used to sit. He stands at the door for a while with his coat on, and says he will come back for you. You believe him. He believed you, too.',
  alone: 'You do not look back. Behind you, very politely, somebody says: good night, boss.',
};
/** The last page of the story. It depends on who came out with you, and on what you did about him. */
export function ending(n: NightSave, how: Last = 'alone'): { title: string; kind: number; lines: string[] } {
  const out = n.parts.filter(p => STUCK_THERE[p.room].route === p.route).map(p => STUCK_THERE[p.room].who), left = n.parts.filter(p => STUCK_THERE[p.room].route !== p.route).map(p => STUCK_THERE[p.room].who), k = out.length;
  const times = n.parts.map(p => `${ROOMS.find(r => r.id === p.room)!.title} ${mmss(p.seconds)}`).join(' · ');
  const story = !left.length ? 'You let every one of them out. When you open the street door they are all standing there: the caller, the town, MIRA in somebody\'s telephone, Mister Wobble, the last passenger and the nurse. They are pretending they were not waiting for you.'
    : !k ? 'You got out six times, and every time you got out alone. The box is quiet now. It is the kind of quiet that knows you will be back.'
    : `${cap(list(out))} came out with you. ${cap(list(left))} did not. If you put your ear to the box you can still hear ${left.length > 1 ? 'them' : 'somebody'} in there.`;
  return { title: how === 'stay' ? 'PLAYER TWO' : how === 'together' ? (!left.length ? 'EVERYBODY OUT' : 'TOGETHER') : !left.length ? 'ALL BUT ONE' : !k ? 'OUT, ALONE' : 'MORNING', kind: k, lines: [story, LAST[how], `The whole night took ${mmss(n.seconds)} · Hints used ${n.hints} · Let out ${k} of 6 · Secrets ${n.eggs.length} of ${ROOMS.reduce((s, r) => s + r.eggs.length, 0)}`, times] };
}
