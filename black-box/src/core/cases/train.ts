import type { Puzzle } from '../types';

/** Stops still to come, in order, and the number in each one's advert. */
export const STOPS: [string, number][] = [['Harbour', 3], ['Museum', 8], ['Gardens', 5], ['Zoo', 1]];
export const CODE = STOPS.map(s => s[1]).join('');
/** Wires behind the panel, left to right, and the one to cut by the driver's rules. */
export const WIRES = ['red', 'white', 'blue', 'red', 'black'];
export const CUT = 3;
/** Minutes on the clock. */
export const MINUTES = { easy: 15, medium: 10, hard: 7 };

export const TRAIN: Puzzle = {
  id: 'train', seed: null, title: 'Ten Minutes', goal: 'escaped',
  actions: [
    { id: 'call.answer', at: 'intercom', label: 'Answer the intercom', requires: [], adds: ['know:stops'],
      hints: ['Somebody is calling.', 'The intercom beside the driver\'s door is flashing.', 'Press the flashing intercom button beside the driver\'s door.'] },
    { id: 'cab.open', at: 'key1', label: `Enter ${CODE} at the driver's door`, requires: [], knows: ['know:stops'], adds: ['open:cab'],
      hints: ['The driver has a system.', 'The map shows the four stops still to come. Each has an advert in this car with one big number. Use the numbers in the order of the stops.', `Type ${CODE} on the keypad by the driver's door: ${STOPS.map(s => `${s[0]} ${s[1]}`).join(', ')}.`] },
    { id: 'take.pliers', at: 'pliers', label: 'Take the pliers', requires: ['open:cab'], adds: ['have:pliers'],
      hints: ['Every driver keeps tools.', 'There are pliers next to the toolbox in the cab.', 'Take the pliers that lie next to the toolbox in the cab.'] },
    { id: 'wire.cut', at: 'wire' + CUT, label: 'Cut the right wire', requires: ['open:cab', 'have:pliers'], adds: ['brake:armed'],
      hints: ['Read before you cut.', 'The rules are taped up beside the wires. Count the red ones first.', 'There are two red wires, so the rule is: cut the LAST red one. Fourth wire from the left.'] },
    { id: 'take.extinguisher', at: 'extinguisher', label: 'Take the fire extinguisher', requires: [], adds: ['have:extinguisher'],
      hints: ['You need something heavy.', 'A fire extinguisher hangs on the wall of the car. It is also a hammer.', 'Take the fire extinguisher off the wall.'] },
    { id: 'glass.break', at: 'glass', label: 'Break the emergency glass', requires: ['have:extinguisher'], adds: ['open:glass'],
      hints: ['In emergency, do what it says.', 'The brake handle is behind the emergency glass. The little hammer is missing, so bring something heavier.', 'Hit the emergency glass case with the fire extinguisher.'] },
    { id: 'take.handle', at: 'handle', label: 'Take the brake handle', requires: ['open:glass'], adds: ['have:handle'],
      hints: ['It is right there.', 'The brake handle is in the broken glass case.', 'Take the red brake handle out of the broken case.'] },
    { id: 'handle.fit', at: 'brakeSocket', label: 'Fit the brake handle', requires: ['open:cab', 'have:handle'], adds: ['handle:on'], consumes: ['have:handle'],
      hints: ['The driver\'s desk is missing a part.', 'The brake post on the driver\'s desk has no handle.', 'Put the red handle on the brake post in the cab.'] },
    { id: 'brake.pull', at: 'brake', label: 'Pull the brake', requires: ['handle:on', 'brake:armed'], adds: ['stopped'],
      hints: ['Now.', 'The brake has its handle and its power. Pull it.', 'Pull the red brake handle in the cab all the way back.'] },
    { id: 'leave.brake', at: 'doorMark', label: 'Step out onto the platform', requires: ['stopped'], adds: ['escaped'], route: 'brake',
      hints: ['Mind the gap.', 'The train has stopped and its side doors are open.', 'Walk out through the open side doors.'] },
    { id: 'take.wrench', at: 'wrench', label: 'Take the pipe wrench', requires: ['open:cab'], adds: ['have:wrench'],
      hints: ['Every driver keeps tools.', 'There is a pipe wrench beside the toolbox in the cab.', 'Take the pipe wrench from the cab.'] },
    { id: 'rear.open', at: 'rearBolt', label: 'Wrench the bolt off the rear door', requires: ['have:wrench'], adds: ['open:rear'],
      hints: ['There are two ends to a train.', 'The door at the back of the car is held by one big bolt. A wrench would shift it.', 'Use the pipe wrench on the bolt of the rear door, at the other end of the car.'] },
    { id: 'hose.shut', at: 'valve', label: 'Close the air valve', requires: ['open:rear'], adds: ['hose:shut'],
      hints: ['Something is hissing.', 'The red valve wheel by the coupling keeps the air on. Close it before you touch the pin.', 'Turn the red valve wheel outside the rear door until the hissing stops.'] },
    { id: 'pin.pull', at: 'pin', label: 'Pull the coupling pin', requires: ['hose:shut'], adds: ['loose'],
      hints: ['Let go.', 'With the air off, the big coupling pin will lift.', 'Pull the yellow coupling pin up, outside the rear door.'] },
    { id: 'leave.ghost', at: 'doorMark', label: 'Step out at the station that is not on the map', requires: ['loose'], adds: ['escaped'], route: 'ghost',
      hints: ['This is not on the map.', 'The car has rolled to a stop by itself, and the side doors are open.', 'Walk out through the open side doors.'] },
  ],
};
