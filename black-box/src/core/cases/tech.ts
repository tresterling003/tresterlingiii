import type { Action, Puzzle } from '../types';

/** Which port each patch lead belongs in, as drawn on the whiteboard. */
export const PORTS: Record<'red' | 'yellow' | 'blue', number> = { red: 3, yellow: 0, blue: 4 };
/** Pictures on the captcha wall, and whether each one is alive. */
export const CAPTCHA: [string, boolean][] = [['kettle', false], ['cat', true], ['cloud', false], ['tree', true], ['robot', false], ['bird', true], ['star', false], ['car', false], ['person', true]];
/** Uplink wave to match: [height, speed], each on a dial of 0 to 6. */
export const WAVE: [number, number] = [5, 2];
const WHERE = { red: 'on the desk', yellow: 'on the floor by the server racks', blue: 'in the desk drawer' };
const NAME = ['hexagon', 'circle', 'square', 'triangle', 'cross'];
const lead = (c: 'red' | 'yellow' | 'blue'): Action[] => [
  { id: 'take.' + c, at: c, label: `Take the ${c} patch lead`, requires: [], adds: ['have:' + c],
    hints: ['It is very dark in here.', `The power panel is missing its patch leads. The ${c} one is ${WHERE[c]}.`, `Take the ${c} patch lead. It is ${WHERE[c]}.`] },
  { id: 'plug.' + c, at: 'port' + PORTS[c], label: `Plug the ${c} lead into the ${NAME[PORTS[c]]} port`, requires: ['have:' + c], adds: ['in:' + c], consumes: ['have:' + c],
    hints: ['The panel has five ports and you have three leads.', `The whiteboard shows which shape each colour goes to. Look for ${c}.`, `Plug the ${c} lead into the port marked with a ${NAME[PORTS[c]]}.`] },
];

export const TECH: Puzzle = {
  id: 'tech', seed: null, title: 'Hello, World', goal: 'escaped',
  actions: [
    ...lead('red'), ...lead('yellow'), ...lead('blue'),
    { id: 'power.on', at: 'port0', label: 'Power comes back', requires: ['in:red', 'in:yellow', 'in:blue'], adds: ['power:on'], hints: ['', '', 'Plug in all three leads.'] },
    { id: 'captcha.pass', at: 'tile4', label: 'Prove you are human', requires: ['power:on'], adds: ['open:locker'],
      hints: ['She only wants to know what you are.', 'The wall screen wants every picture of something alive. Nothing else.', 'On the wall screen choose the cat, the tree, the bird and the person, then press CONFIRM.'] },
    { id: 'take.mirror', at: 'mirror', label: 'Take the mirror from the locker', requires: ['open:locker'], adds: ['have:mirror'],
      hints: ['Something opened.', 'The steel locker is open now. There is a mirror inside.', 'Take the round mirror out of the locker.'] },
    { id: 'mirror.place', at: 'stand2', label: 'Put the mirror on the empty stand', requires: ['have:mirror'], adds: ['mirrors:ready'], consumes: ['have:mirror'],
      hints: ['One stand is empty.', 'Two of the three laser stands have mirrors. The third is empty.', 'Put the mirror on the empty stand.'] },
    { id: 'laser.align', at: 'turn0', label: 'Steer the laser into the core door sensor', requires: ['power:on', 'mirrors:ready'], adds: ['open:core', 'mira:whole'],
      hints: ['Follow the light.', 'Turn the three mirrors so the beam goes stand to stand and ends on the round sensor beside the glass door.', 'Follow the beam: turn the first mirror until the beam hits the second, turn the second until it hits the third, then turn the third until it hits the sensor by the glass door.'] },
    ...[0, 1, 2].map((i): Action => ({ id: 'core.' + i, at: 'core' + i, label: `Pull memory core ${i + 1}`, requires: ['open:core'], adds: ['pulled:' + i], consumes: ['mira:whole'],
      hints: ['There is an off switch. It is made of three parts.', 'Behind the glass door, MIRA\'s mind sits in three glowing cores. Pulling all three turns her off, and the locks with her.', 'Pull each of the three glowing cores out of the column behind the glass door.'] })),
    { id: 'shut.down', at: 'core0', label: 'MIRA goes dark', requires: ['pulled:0', 'pulled:1', 'pulled:2'], adds: ['open:dark'], hints: ['', '', 'Pull all three cores.'] },
    { id: 'leave.dark', at: 'exit', label: 'Leave in the dark', requires: ['open:dark'], adds: ['escaped'], route: 'dark',
      hints: ['It is quiet now.', 'The locks failed with her. The exit is open.', 'Open the exit door and walk out.'] },
    { id: 'take.badge', at: 'badge', label: 'Take the badge off the cleaning robot', requires: ['power:on'], adds: ['have:badge'],
      hints: ['Something small is working the night shift too.', 'The cleaning robot is carrying somebody\'s badge around the lab.', 'Take the badge off the back of the little cleaning robot.'] },
    { id: 'badge.use', at: 'uplink', label: 'Badge into the uplink console', requires: ['open:core', 'have:badge'], adds: ['uplink:on'],
      hints: ['There is another way to let her go.', 'The uplink console behind the glass door wants a staff badge.', 'Touch the badge to the reader on the uplink console, behind the glass door.'] },
    { id: 'wave.match', at: 'waveHeight', label: 'Tune the uplink to the satellite', requires: ['uplink:on'], adds: ['uplink:ready'],
      hints: ['Two waves. Make them one.', 'Two dials shape the yellow wave: one its height, the other its speed. Lay it exactly over the blue one.', `Set HEIGHT to ${WAVE[0]} and SPEED to ${WAVE[1]} on the uplink console.`] },
    { id: 'upload', at: 'send', label: 'Send MIRA to the satellite', requires: ['uplink:ready', 'mira:whole'], adds: ['mira:free'],
      hints: ['She is waiting.', 'The uplink is tuned. The SEND button is lit.', 'Press SEND on the uplink console.'] },
    { id: 'leave.free', at: 'exit', label: 'Leave with the lights on', requires: ['mira:free'], adds: ['escaped'], route: 'free',
      hints: ['She kept her word.', 'MIRA has opened the exit for you.', 'Open the exit door and walk out.'] },
  ],
};
