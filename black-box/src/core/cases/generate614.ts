import { Rng } from '../rng';
import { validate } from '../solver';
import type { CaseData, ContainerId, ItemId, PaintingSpot, SymbolId } from '../types';
import { buildRoom614, ROOM_614 } from './room614';

const NOTES = [
  'You have already\nescaped this room\nonce.',
  'Do not call the\nfront desk.\nThey are not there.',
  'This is not your\nhandwriting.\nLook again.',
  'You asked me not\nto let you leave.\nI am sorry.',
  'It is always\nthe same night.',
];
const MESSAGES = [
  'The mirror remembers\nwhat the room forgets.',
  'Ask your reflection.\nIt was here first.',
  'I wrote it on the glass\nso only we would see.',
];
const GUESTS = ['A. N. OTHER', 'M. HOLLIS', 'E. WARD', 'J. ASHDOWN', 'R. VANE', 'THE USUAL GUEST'];
const CAPACITY: Record<ContainerId, number> = { drawer: 2, suitcase: 4, safe: 3 };

/** Makes one candidate. May be unsolvable: that is the validator's job to catch. */
export function propose614(rng: Rng, seed: string): CaseData {
  const symbols = rng.shuffle<SymbolId>(['tree', 'moon', 'bird', 'eye', 'ship', 'key']).slice(0, 4);
  const digits = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const spots: PaintingSpot[] = ['southWall', 'desk', 'corridor', 'bathroom'];
  const hung = rng.shuffle(symbols);
  const contents: Record<ContainerId, ItemId[]> = { drawer: [], suitcase: [], safe: [] };
  for (const item of rng.shuffle<ItemId>(['key', 'uv', 'photo', 'message', 'keycard', 'cassette', 'photo2'])) {
    contents[rng.pick((Object.keys(contents) as ContainerId[]).filter(c => contents[c].length < CAPACITY[c]))].push(item);
  }
  return buildRoom614({
    id: 'room614', seed, title: 'Room 614',
    time: { hour: rng.int(1, 12), minute: rng.int(0, 11) * 5, pm: rng.next() < 0.6 },
    order: symbols,
    numbers: Object.fromEntries(symbols.map((s, i) => [s, digits[i]])),
    paintings: Object.fromEntries(spots.map((p, i) => [p, hung[i]])) as Record<PaintingSpot, SymbolId>,
    contents,
    text: { note: rng.pick(NOTES), message: rng.pick(MESSAGES), guest: rng.pick(GUESTS) },
  });
}

export interface Generated { data: CaseData; attempts: number; fallback: boolean }

/** Generate, validate, retry. Falls back to the handcrafted case rather than ever serving a broken one. */
export function generate614(seed: string, maxAttempts = 200): Generated {
  const rng = new Rng(`614:${seed}`);
  for (let attempts = 1; attempts <= maxAttempts; attempts++) {
    const data = propose614(rng, seed);
    // 12:00 AM is what the blinking clock already shows, and every container must matter.
    if (data.time.hour === 12 && data.time.minute === 0) continue;
    const v = validate(data, false);
    if (!v.ok) continue;
    const steps = new Set(v.plan.map(a => a.id));
    if (!['clock.set', 'suitcase.unlock', 'mirror.reveal', 'safe.open', 'photo.place'].every(s => steps.has(s))) continue;
    if (!validate(data, true).ok) continue;
    return { data, attempts, fallback: false };
  }
  return { data: ROOM_614, attempts: maxAttempts, fallback: true };
}

export const dailySeed = (d = new Date()) => `daily-${d.toISOString().slice(0, 10)}`;
