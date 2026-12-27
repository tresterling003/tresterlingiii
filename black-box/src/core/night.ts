import type { Difficulty } from './hints';
import { BUDGET } from './hints';
import { mmss, ROOMS } from './rooms';

/** The whole game: all six rooms in one go, one set of hints, one clock, and a story that remembers how you left each room. */
export interface NightPart { room: string; route: string; seconds: number; hints: number }
export interface NightSave {
  version: 1; difficulty: Difficulty; /** Room 614 is shuffled for people who have finished the game before. */ seed: string | null;
  /** The room being played, counted from 0. 6: only the box is left. */
  at: number;
  /** Spent in finished rooms and lost attempts. The running room keeps its own count until it ends. */
  hints: number; seconds: number;
  /** Steps of the running room already paid for in a lost attempt. */
  paid: string[]; parts: NightPart[]; /** room.secret, found this night. */ eggs: string[];
}
export interface NightRecord { when: string; seconds: number; hints: number; difficulty: Difficulty; kind: number; eggs: number }

export const newNight = (difficulty: Difficulty, seed: string | null = null): NightSave => ({ version: 1, difficulty, seed, at: 0, hints: 0, seconds: 0, paid: [], parts: [], eggs: [] });
export function readNight(n: NightSave | null): NightSave | null {
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (!n || n.version !== 1 || !['easy', 'medium', 'hard'].includes(n.difficulty) || !num(n.at) || !num(n.hints) || !num(n.seconds)) return null;
  if (!Array.isArray(n.parts) || !Array.isArray(n.paid) || !Array.isArray(n.eggs) || n.parts.length !== n.at || n.at > ROOMS.length) return null;
  if (!n.parts.every((p, i) => p?.room === ROOMS[i].id && ROOMS[i].routes.some(r => r.id === p.route) && num(p.seconds) && num(p.hints))) return null;
  return { ...n, seed: n.seed ?? null };
}
/** Hints left for the room that starts now. */
export const nightBudget = (n: NightSave) => Math.max(0, BUDGET[n.difficulty] - n.hints);
export function lostAttempt(n: NightSave, seconds: number, hints: number, paid: Iterable<string>): NightSave { return { ...n, seconds: n.seconds + seconds, hints: n.hints + hints, paid: [...new Set([...n.paid, ...paid])] }; }
export function leftRoom(n: NightSave, route: string, seconds: number, hints: number): NightSave {
  return { ...n, at: n.at + 1, seconds: n.seconds + seconds, hints: n.hints + hints, paid: [], parts: [...n.parts, { room: ROOMS[n.at].id, route, seconds: Math.round(seconds), hints }] };
}

/** Who is stuck in each room, and the way out that takes them along. */
export const STUCK_THERE: Record<string, { who: string; route: string }> = {
  room614: { who: 'the caller', route: 'answered' }, western: { who: 'the town', route: 'honest' }, tech: { who: 'MIRA', route: 'free' },
  funhouse: { who: 'Mister Wobble', route: 'slide' }, train: { who: 'the last passenger', route: 'ghost' }, ward: { who: 'the nurse', route: 'dawn' },
};
export const premise = (d: Difficulty) => `There is a black box with your name on it, and six rooms inside, one after another. Somebody is stuck in every one of them. You can take them with you, or you can just leave. ${BUDGET[d] ? `You have ${BUDGET[d]} hints for the whole night.` : 'There are no hints tonight.'}`;
/** What happens between one room and the next. */
export const BRIDGE: Record<string, Record<string, string>> = {
  room614: {
    answered: 'You answered, and the voice said your name. The hotel door does not open on a hallway. It opens on hot dust, a bell, and the sound of somebody building a gallows.',
    walked: 'You let it ring. It is still ringing when the hallway runs out of carpet and turns to dust. Somewhere ahead, somebody is building a gallows.',
    service: 'You climb down the shaft for a long time. The ladder turns into a rope. The rope turns into a noose. Somebody says good morning.',
  },
  western: {
    outlaw: 'You ride until the stars go square and begin to blink. They are not stars. They are the lights of a great many computers. One of them says hello.',
    honest: 'The marshal shakes your hand and holds the door for you. Behind it is a cold room full of blue light, and a machine that has been hoping for company.',
  },
  tech: {
    dark: 'Her light goes out. In the quiet you can hear music, the kind with a tuba in it. There is one more door, behind the last machine. It has stripes.',
    free: 'She says thank you from somewhere above the ocean. The door she left open for you has stripes on it. Behind it, somebody is telling a joke badly.',
  },
  funhouse: {
    shop: 'The till in the gift shop prints your receipt. It is a train ticket, one way, for tonight. The platform is already under your feet.',
    slide: 'You slide for much too long, with his laugh behind you, and land sitting down. It is a train seat. The train is moving. Nobody is driving.',
  },
  train: {
    brake: 'The train stops one metre from the wall. You step off and your legs give way. When you open your eyes there is a bed, and a curtain, and a nurse at the far end, standing very still.',
    ghost: 'He tips his hat and goes up the stairs, to whoever left the lamp on. You follow, but your stairs lead somewhere else. It smells of floor polish. It is very quiet.',
  },
  ward: {
    lift: 'There is one button in the lift that you have not seen before. It says ARCADE. You remember now. You had it put there.',
    dawn: 'The sun comes in. The door of the ward opens on a carpet with stars on it. You know that carpet. You chose it.',
  },
};

const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`), cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The last page of the story. It depends on who came out with you. */
export function ending(n: NightSave): { title: string; kind: number; lines: string[] } {
  const out = n.parts.filter(p => STUCK_THERE[p.room].route === p.route).map(p => STUCK_THERE[p.room].who), left = n.parts.filter(p => STUCK_THERE[p.room].route !== p.route).map(p => STUCK_THERE[p.room].who), k = out.length;
  const times = n.parts.map(p => `${ROOMS.find(r => r.id === p.room)!.title} ${mmss(p.seconds)}`).join(' · ');
  const story = !left.length ? 'You let every one of them out. When you open the street door they are all standing there: the caller, the town, MIRA in somebody\'s telephone, Mister Wobble, the last passenger and the nurse. They are pretending they were not waiting for you.'
    : !k ? 'You got out six times, and every time you got out alone. The box is quiet now. It is the kind of quiet that knows you will be back.'
    : `${cap(list(out))} came out with you. ${cap(list(left))} did not. If you put your ear to the box you can still hear ${left.length > 1 ? 'them' : 'somebody'} in there.`;
  return { title: !left.length ? 'EVERYBODY OUT' : !k ? 'OUT, ALONE' : 'MORNING', kind: k, lines: [story, `The whole night took ${mmss(n.seconds)} · Hints used ${n.hints} · Let out ${k} of 6 · Secrets ${n.eggs.length} of ${ROOMS.reduce((s, r) => s + r.eggs.length, 0)}`, times] };
}
