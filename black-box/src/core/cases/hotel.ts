import type { Puzzle } from '../types';

/** Birds in the three pictures of room 613, from left to right. They open the case under the bed. */
export const BIRDS = [4, 1, 7];
/** The laundry ticket. */
export const TICKET = 47;
/** Each valve moves two of the three needles one step, round and round. All needles belong on GREEN. */
export const GAUGES = { start: [1, 0, 0], green: 3, steps: 4, moves: [[0, 1], [1, 2], [0, 2]] };

/** The second half of Room 614: the hotel outside its door. */
export const HOTEL: Puzzle = {
  id: 'hotel', seed: null, title: 'The Vale Hotel', goal: 'escaped',
  actions: [
    { id: 'wardrobe.push', at: 'wardrobe', label: 'Push the wardrobe aside in 611', requires: [], adds: ['open:613'],
      hints: ['One door on this floor is not quite shut.', 'In room 611, the floor beside the wardrobe is scratched. It has been moved before.', 'Push the wardrobe in room 611 sideways. There is a room behind it.'] },
    { id: 'birds.look', at: 'birds', label: `Count the birds: ${BIRDS.join(', ')}`, requires: ['open:613'], adds: ['know:birds'],
      hints: ['Somebody in 613 counted things to stay calm.', 'The notebook in 613 says to count the birds, from left to right. There are three pictures over the bed.', `Look at the three pictures in 613. ${BIRDS.join(', then ')} birds.`] },
    { id: 'case.open', at: 'dial0', label: `Set the case to ${BIRDS.join('')}`, requires: ['open:613'], knows: ['know:birds'], adds: ['open:case'],
      hints: ['He never unpacked.', 'The case on the stand in 613 has three number wheels. He counted something three times.', `Set the wheels of the case in 613 to ${BIRDS.join(', ')}.`] },
    { id: 'take.handle', at: 'handle', label: 'Take the lift handle', requires: ['open:case'], adds: ['have:handle'],
      hints: ['It is not a thing people pack.', 'There is a brass handle in the open case.', 'Take the brass handle out of the case in 613.'] },
    { id: 'take.ticket', at: 'ticket', label: 'Take the laundry ticket', requires: ['open:case'], adds: ['have:ticket'],
      hints: ['He was waiting for something to come back clean.', 'There is a small pink ticket in the open case in 613.', `Take the pink laundry ticket. It is number ${TICKET}.`] },
    { id: 'handle.place', at: 'panel6', label: 'Put the handle on the lift panel', requires: ['have:handle'], adds: ['power:lift'], consumes: ['have:handle'],
      hints: ['Down is better than here.', 'The stairs go to the lobby, but only the lift goes all the way. On the sixth floor it has a square peg where its handle should be.', 'Put the brass handle on the panel beside the lift.'] },
    { id: 'call.talk', at: 'jack.zero', label: 'Answer the blinking line', requires: [], adds: ['know:where'],
      hints: ['Somebody is still on hold.', 'In the little office off the lobby, one light on the switchboard is blinking. It has no name.', 'Take the stairs to the lobby. Go into the little office on the far side, and press the blinking line on the switchboard.'] },
    { id: 'porter.lure', at: 'jack.bar', label: 'Ring the telephone in the Blue Room', requires: [], adds: ['lured'],
      hints: ['The porter stands beside his trolley, and he is very proud of his key.', 'He can never resist a ringing telephone. From the switchboard you can ring any one in the building.', 'Press BLUE ROOM on the switchboard in the little office. He will go to the bar and leave his trolley alone.'] },
    { id: 'take.staffkey', at: 'staffkey', label: 'Take the staff key from the trolley', requires: ['lured'], adds: ['have:staffkey'],
      hints: ['He is on the telephone. He will be a while.', 'His trolley stands in the lobby with a key on a hook.', 'Take the staff key from the hook on the trolley in the lobby.'] },
    { id: 'below.unlock', at: 'liftKey', label: 'Turn the staff key in the lift', requires: ['have:staffkey', 'power:lift'], adds: ['power:below'],
      hints: ['There is one more floor.', 'Inside the lift, under the buttons, there is a keyhole marked STAFF.', 'Use the staff key in the keyhole inside the lift. The bottom button will light up.'] },
    { id: 'bag.open', at: 'bag2', label: `Take down laundry bag ${TICKET}`, requires: ['power:below'], knows: ['have:ticket'], adds: ['open:bag'],
      hints: ['His washing is still here.', 'The bags in the basement laundry have numbers. The pink ticket has one, too.', `Open laundry bag ${TICKET} in the basement.`] },
    { id: 'take.crow', at: 'crow', label: 'Take the crowbar', requires: ['open:bag'], adds: ['have:crow'],
      hints: ['That is not washing.', 'Something heavy was rolled up in his overalls.', `Take the crowbar out of laundry bag ${TICKET}.`] },
    { id: 'steam.off', at: 'valve0', label: 'Bring all three needles to green', requires: ['power:below'], adds: ['steam:off'],
      hints: ['You cannot walk through that.', 'Three valves in the boiler room, three needles. Each valve moves two of them. Going past the end starts that needle again.', 'From the start: turn the left valve once, the middle valve twice, and the right valve once.'] },
    { id: 'planks.off', at: 'planks', label: 'Break the boards off the door marked 0', requires: ['steam:off', 'have:crow'], knows: ['know:where'], adds: ['open:zero'],
      hints: ['He said there was no door any more. Only boards.', 'Behind the steam in the boiler room there is a door that has been nailed over. The crowbar will do it.', 'Use the crowbar on the boards in the boiler room, three times.'] },
    { id: 'finch.free', at: 'booth', label: 'Tell Mister Finch he can hang up', requires: ['open:zero'], adds: ['with:finch'],
      hints: ['He is so close.', 'There is a telephone box in the room behind the boards, and somebody is in it.', 'Open the telephone box.'] },
    { id: 'leave.answered', at: 'frontMark', label: 'Get out with Mister Finch', requires: ['with:finch'], adds: ['escaped'], route: 'answered',
      hints: ['Everybody wants you to stay. You do not have to.', 'Go up to the lobby, by the lift or by the stairs. The front doors are open now.', 'Lobby, then out of the front doors.'] },
    { id: 'flap.open', at: 'flap', label: 'Unlock the front desk', requires: ['have:staffkey'], adds: ['open:desk'],
      hints: ['Nobody leaves without paying.', 'The little gate at the end of the front desk has a lock. The staff key fits.', 'Use the staff key on the gate at the right end of the front desk.'] },
    { id: 'take.bill', at: 'bill', label: 'Take the bill for 614', requires: ['open:desk'], adds: ['have:bill'],
      hints: ['It will be under your number.', 'Behind the front desk, every room has a pigeonhole. 614 has a piece of paper in it.', 'Take the bill from the pigeonhole marked 614.'] },
    { id: 'bill.stamp', at: 'stamp', label: 'Stamp the bill PAID', requires: ['have:bill', 'power:lift'], adds: ['paid'], consumes: ['have:bill'],
      hints: ['A bill is only paper until somebody hits it.', 'There is a big iron stamp on the front desk. It says PAID. But the bill also lists one lift handle, missing from the sixth floor.', 'Put the handle back on the lift panel on the sixth floor. Then put the bill for 614 under the stamp on the front desk.'] },
    { id: 'leave.walked', at: 'frontMark', label: 'Walk out alone', requires: ['paid'], adds: ['escaped'], route: 'walked',
      hints: ['You could just go.', 'The front doors have unlocked themselves.', 'Walk out of the front doors in the lobby.'] },
  ],
};
