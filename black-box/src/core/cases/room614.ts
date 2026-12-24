import { timeText, type Action, type CaseData, type ContainerId, type ItemId, type PaintingSpot, type SymbolId } from '../types';

const PLACE: Record<PaintingSpot, string> = {
  southWall: 'on the wall beside the luggage rack', desk: 'above the desk',
  corridor: 'in the entry corridor', bathroom: 'in the bathroom',
};
const BOX: Record<ContainerId, string> = {
  drawer: 'the compartment under the clock', suitcase: 'the suitcase', safe: 'the safe',
};

type Truth = Omit<CaseData, 'actions' | 'code' | 'goal' | 'format'>;

/** Turns the facts of a case into its full puzzle graph. Used by the handcrafted case and by the generator. */
export function buildRoom614(t: Truth): CaseData {
  const where = (i: ItemId) => (Object.keys(t.contents) as ContainerId[]).find(c => t.contents[c].includes(i))!;
  const code = t.order.map(s => t.numbers[s]).join('');
  const take = (i: ItemId, name: string, extra: string[] = []): Action => ({
    id: `take.${i}`, label: `Take the ${name} from ${BOX[where(i)]}`,
    requires: [`open:${where(i)}`], adds: [`have:${i}`, ...extra],
    hints: ['You opened something. Did you empty it?', `Look again inside ${BOX[where(i)]}.`, `Take the ${name} out of ${BOX[where(i)]}.`],
  });
  const spotOf = (s: SymbolId) => (Object.keys(t.paintings) as PaintingSpot[]).find(p => t.paintings[p] === s)!;
  const actions: Action[] = [
    { id: 'phone.answer', label: 'Answer the telephone', requires: [], adds: ['know:reservation'],
      hints: ['Someone is trying very hard to reach you.', 'The telephone is on the bedside table, near the luggage rack.', 'Pick up the ringing telephone handset and listen.'] },
    { id: 'reservation.read', label: `Read the reservation under the telephone (${timeText(t.time)})`, requires: [], knows: ['know:reservation'], adds: ['know:time'],
      hints: ['The caller mentioned some paperwork.', 'Something is tucked under the telephone.', 'Pull the reservation card out from under the telephone and read the check-in time.'] },
    { id: 'clock.set', label: `Set the bedside clock to ${timeText(t.time)}`, requires: [], knows: ['know:time'], adds: ['open:drawer'],
      hints: ['One thing in this room has lost track of time.', 'The alarm clock on the other bedside table is blinking. It has HOUR and MIN buttons.', `Use HOUR and MIN to set the alarm clock to ${timeText(t.time)}.`] },
    take('key', 'small brass key'), take('uv', 'ultraviolet flashlight'), take('photo', 'torn-out photograph'),
    take('photo2', 'photograph of a frame', ['know:frame']), take('cassette', 'cassette tape'), take('keycard', 'room keycard'),
    take('message', 'handwritten message', ['know:mirror']),
    { id: 'suitcase.unlock', label: 'Unlock the suitcase with the brass key', requires: ['have:key'], adds: ['open:suitcase'],
      hints: ['That key is far too small for a door.', 'The luggage rack holds something that locks.', 'Hold the brass key to the lock on the suitcase.'] },
    { id: 'mirror.reveal', label: `Shine ultraviolet light on the bathroom mirror (${t.order.join(', ')})`, requires: ['have:uv'], knows: ['know:mirror'], adds: ['know:order'],
      hints: ['Some things only show in the right light.', 'The mirror remembers. Take the ultraviolet flashlight to the bathroom.', 'Turn on the ultraviolet flashlight and sweep it across the bathroom mirror. Note the order of the symbols.'] },
    ...t.order.map((s): Action => ({
      id: `painting.${s}`, label: `Look behind the ${s} painting (${t.numbers[s]})`, requires: [], knows: ['know:order'], adds: [`know:number.${s}`],
      hints: ['You have seen those symbols somewhere else in this suite.', `One of the paintings hangs ${PLACE[spotOf(s)]}. Its frame is hinged.`, `Swing open the ${s} painting ${PLACE[spotOf(s)]} and read the number behind it.`],
    })),
    { id: 'safe.open', label: `Enter ${code} on the safe`, requires: [], knows: ['know:order', ...t.order.map(s => `know:number.${s}`)], adds: ['open:safe'],
      hints: ['Four symbols, four numbers, one order.', 'The wardrobe has a safe with a keypad.', `Enter ${code} on the safe in the wardrobe, then press the check mark.`] },
    { id: 'photo.place', label: 'Put the missing photograph in the empty frame', requires: ['have:photo'], knows: ['know:frame'], adds: ['open:niche'], consumes: ['have:photo'],
      hints: ['A photograph belongs somewhere.', 'There is an empty frame on the wall between the luggage rack and the corridor.', 'Place the torn-out photograph into the empty frame.'] },
    { id: 'tape.play', label: 'Play the cassette', requires: ['open:niche', 'have:cassette'], adds: ['tape:done'], consumes: ['have:cassette'],
      hints: ['Somebody left you a message.', 'The wall below the frame has opened. There is a cassette player inside.', 'Put the cassette into the player and listen to the end.'] },
    { id: 'exit.unlock', label: 'Use the keycard on the entrance door', requires: ['tape:done', 'have:keycard'], adds: ['open:exit'],
      hints: ['Something by the entrance just woke up.', 'The card reader beside the entrance door is lit now.', 'Touch the keycard to the reader beside the entrance door.'] },
    { id: 'exit.leave', label: 'Step out into the hallway', requires: ['open:exit'], adds: ['escaped'],
      hints: ['You can go now. Can you not?', 'The entrance is unlocked.', 'Open the entrance door and walk out.'] },
  ];
  const at: Record<string, string> = { 'phone.answer': 'handset', 'reservation.read': 'reservation', 'clock.set': 'clockHour', 'suitcase.unlock': 'suitcaseLock', 'mirror.reveal': 'mirror', 'safe.open': 'safe5', 'photo.place': 'frame', 'tape.play': 'deck', 'exit.unlock': 'reader', 'exit.leave': 'exit' };
  for (const a of actions) a.at = at[a.id] ?? (a.id.startsWith('take.') ? a.id.slice(5) : a.id);
  const back = [...code].reverse().join('');
  actions.push(
    { id: 'shaft.open', at: 'safe5', label: `Enter the code backwards (${back}) on the safe`, requires: ['open:safe'], knows: ['know:order', ...t.order.map(s => `know:number.${s}`)], adds: ['open:shaft'], secret: true,
      hints: ['The mirror reads it backwards.', 'Ultraviolet light shows a message on the back wall of the wardrobe.', `Close the safe door, then enter ${back}. That is the code read backwards.`] },
    { id: 'shaft.leave', at: 'shaftMark', label: 'Climb down the service shaft', requires: ['open:shaft'], adds: ['escaped'], route: 'service', secret: true,
      hints: ['There is a draught.', 'The back of the wardrobe has opened.', 'Walk into the wardrobe, through the coats.'] });
  return { ...t, format: 1, code, actions, goal: 'escaped' };
}

/** The handcrafted case. */
export const ROOM_614: CaseData = buildRoom614({
  id: 'room614', seed: null, title: 'Room 614',
  time: { hour: 8, minute: 35, pm: true },
  order: ['tree', 'moon', 'bird', 'eye'],
  numbers: { moon: 4, eye: 7, tree: 2, bird: 9 },
  paintings: { southWall: 'moon', desk: 'tree', corridor: 'bird', bathroom: 'eye' },
  contents: { drawer: ['key'], suitcase: ['uv', 'photo', 'message'], safe: ['keycard', 'cassette', 'photo2'] },
  text: { note: 'You have already\nescaped this room\nonce.', message: 'The mirror remembers\nwhat the room forgets.', guest: 'A. N. OTHER' },
});
