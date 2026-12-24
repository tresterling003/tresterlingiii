import type { Puzzle } from '../types';

/** The word on the telegraph tape, and what opens the strongbox. */
export const WORD = 'CROW';
/** Brand symbols by the number of notches burned beside them: one, two, three. */
export const BRANDS = ['star', 'skull', 'cactus'] as const;
export const MORSE: Record<string, string> = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..' };

export const WESTERN: Puzzle = {
  id: 'western', seed: null, title: 'High Noon', goal: 'escaped',
  actions: [
    { id: 'take.slat', at: 'slat', label: 'Pull the loose slat off the bunk', requires: [], adds: ['have:slat'],
      hints: ['The cell is older than it looks.', 'One slat on the edge of the bunk is loose. It is long enough to reach through the bars.', 'Take the loose wooden slat off the front of the bunk.'] },
    { id: 'keys.drop', at: 'hook', label: 'Knock the key ring off its hook', requires: ['have:slat'], adds: ['keys:down'],
      hints: ['So close.', 'The cell keys hang on a hook just outside the bars. Reach through with something long.', 'Hold the slat, walk to the bars and touch the key ring with it. The keys will fall and slide to you.'] },
    { id: 'take.cellkeys', at: 'cellkeys', label: 'Pick up the cell keys', requires: ['keys:down'], adds: ['have:cellkeys'],
      hints: ['They fell somewhere.', 'The key ring is on the floor by the bars.', 'Pick the key ring up off the floor by the bars.'] },
    { id: 'cell.unlock', at: 'cellLock', label: 'Unlock the cell', requires: ['have:cellkeys'], adds: ['open:cell'],
      hints: ['You have keys.', 'The lock is on the cell door, on the side away from the hinges.', 'Hold the key ring to the lock on the cell door, then push the door open.'] },
    { id: 'take.strip', at: 'strip', label: 'Read the telegraph tape', requires: ['open:cell'], adds: ['have:strip', 'know:word'],
      hints: ['Something was just delivered.', 'The telegraph printed a strip of paper. The chart on the wall above it turns dots and dashes into letters.', `Take the paper strip at the telegraph. Read with the chart it spells ${WORD}.`] },
    { id: 'box.open', at: 'wheel0', label: `Set the strongbox to ${WORD}`, requires: ['open:cell'], knows: ['know:word'], adds: ['open:box'],
      hints: ['A word is a key.', 'The strongbox on the sheriff\'s desk has four letter wheels. The telegraph gives the word.', `Turn the four letter wheels on the strongbox to ${WORD}.`] },
    { id: 'take.crank', at: 'crank', label: 'Take the clock crank', requires: ['open:box'], adds: ['have:crank'],
      hints: ['Did you empty the box?', 'There is a brass crank in the open strongbox. Something in here has stopped and wants winding.', 'Take the brass crank out of the strongbox.'] },
    { id: 'take.page', at: 'page', label: 'Take the page torn from the ledger', requires: ['open:box'], adds: ['have:page'],
      hints: ['Did you empty the box?', 'The page in the strongbox is in the sheriff\'s own hand. A marshal would like to see it.', 'Take the torn ledger page out of the strongbox.'] },
    { id: 'clock.wind', at: 'clockHole', label: 'Wind the grandfather clock', requires: ['have:crank'], adds: ['open:clock'],
      hints: ['Time has stopped.', 'The grandfather clock has a winding hole in its face, and its case is hiding something.', 'Hold the brass crank to the winding hole of the grandfather clock.'] },
    { id: 'take.doorkey', at: 'doorkey', label: 'Take the front door key', requires: ['open:clock'], adds: ['have:doorkey'],
      hints: ['Look inside the clock.', 'A big iron key hangs inside the open clock. It fits the front door.', 'Take the iron key out of the grandfather clock.'] },
    { id: 'take.bag', at: 'bag', label: 'Take the stolen bank bag', requires: ['open:clock'], adds: ['have:bag'],
      hints: ['Look inside the clock.', 'The bank\'s money bag is at the bottom of the clock. So that is where it went.', 'Take the money bag out of the grandfather clock.'] },
    { id: 'rack.open', at: 'brand0', label: 'Set the gun rack lock to the brands', requires: ['open:cell'], adds: ['open:rack'],
      hints: ['Everything here is branded.', 'The gun rack lock shows three brands. The same brands are burned into things around the office with one, two and three notches.', 'Set the gun rack lock, left to right: star (one notch, on the front door), skull (two, on the barrel), cactus (three, on the crate).'] },
    { id: 'take.revolver', at: 'revolver', label: 'Take the revolver', requires: ['open:rack'], adds: ['have:revolver'],
      hints: ['The rack is open.', 'There is a loaded revolver in the open gun rack.', 'Take the revolver out of the gun rack.'] },
    { id: 'bell.shoot', at: 'bell', label: 'Shoot the church bell through the window', requires: ['have:revolver'], adds: ['deputy:gone'],
      hints: ['The deputy needs somewhere else to be.', 'The notice by the window says every deputy runs when the church bell rings. You can see the bell through that window, and a bullet would ring it.', 'Hold the revolver, aim through the front window at the church bell and fire.'] },
    { id: 'door.unlock', at: 'frontLock', label: 'Unlock the front door', requires: ['have:doorkey', 'deputy:gone'], adds: ['open:front'],
      hints: ['Nobody is watching now.', 'The iron key fits the front door, once the deputy is gone.', 'Hold the iron key to the lock on the front door.'] },
    { id: 'leave.outlaw', at: 'front', label: 'Ride out before noon', requires: ['open:front'], adds: ['escaped'], route: 'outlaw',
      hints: ['Go.', 'The front door is open.', 'Open the front door and walk out into the street.'] },
    { id: 'wire.sos', at: 'telegraphKey', label: 'Tap S O S to the marshal', requires: ['open:cell'], adds: ['marshal:here'],
      hints: ['There is one honest man in the territory.', 'The notice by the telegraph says how to call the marshal: three short, three long, three short.', 'Tap the telegraph key: three quick taps, three long holds, three quick taps.'] },
    { id: 'proof.page', at: 'hatch', label: 'Show the marshal the ledger page', requires: ['marshal:here', 'have:page'], adds: ['proof:page'], consumes: ['have:page'],
      hints: ['The marshal wants proof.', 'There is a hatch in the front door. The marshal is waiting on the other side. Show him something in the sheriff\'s own hand.', 'Put the torn ledger page through the hatch in the front door.'] },
    { id: 'proof.bag', at: 'hatch', label: 'Show the marshal the stolen money', requires: ['marshal:here', 'have:bag'], adds: ['proof:bag'], consumes: ['have:bag'],
      hints: ['The marshal wants proof.', 'The marshal at the door hatch wants to see the stolen money.', 'Put the bank bag through the hatch in the front door.'] },
    { id: 'leave.honest', at: 'front', label: 'Walk out with a clean name', requires: ['proof:page', 'proof:bag'], adds: ['escaped'], route: 'honest',
      hints: ['You are a free man, woman or whatever you please.', 'The marshal has opened the front door for you.', 'Walk out of the front door.'] },
  ],
};
