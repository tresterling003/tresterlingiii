import type { Action, Puzzle } from '../types';

/** Digits that appear when both films are on the light box. */
export const FILM_CODE = '358';
export const NAMES = ['R. ASHBY', 'T. CORLISS', 'L. DRAKE', 'M. VANCE', 'P. OSTER', 'H. QUILL'];
/** The name on your own chart. */
export const YOURS = 3;
/** Medicine by bed: colour and hour. Pressed in order of the clock, evening to midnight. */
export const DOSES: [string, string][] = [['blue', '8 PM'], ['red', '10 PM'], ['white', '6 PM'], ['amber', 'midnight']];
export const DOSE_ORDER = [2, 0, 1, 3];
const film = (n: number, where: string): Action[] => [
  { id: 'take.film' + n, at: 'film' + n, label: `Take X-ray film ${n}`, requires: [], adds: ['have:film' + n],
    hints: ['Somebody took pictures of your insides.', `One of the two X-ray films is ${where}.`, `Take the X-ray film that is ${where}.`] },
  { id: 'hang.film' + n, at: 'clip', label: `Hang film ${n} on the light box`, requires: ['have:film' + n], adds: ['up:film' + n], consumes: ['have:film' + n],
    hints: ['Hold it up to the light.', 'The glowing light box on the wall is for X-ray films. Two of them belong together.', 'Put the X-ray film on the light box.'] },
];

export const WARD: Puzzle = {
  id: 'ward', seed: null, title: 'The Night Ward', goal: 'escaped',
  actions: [
    { id: 'take.torch', at: 'torch', label: 'Take the flashlight', requires: [], adds: ['have:torch'],
      hints: ['You will want a light.', 'There is a flashlight on the little table beside the bed you woke up in.', 'Take the flashlight from the table beside your bed.'] },
    ...film(1, 'on the empty wheelchair'), ...film(2, 'on the nurses\' desk'),
    { id: 'xray.read', at: 'clip', label: `Read ${FILM_CODE} across both films`, requires: ['up:film1', 'up:film2'], adds: ['know:code'], hints: ['', '', 'Hang both films on the light box.'] },
    { id: 'morgue.open', at: 'pad1', label: `Enter ${FILM_CODE} at the cold room door`, requires: [], knows: ['know:code'], adds: ['open:morgue'],
      hints: ['There is one more room.', 'The steel door has a keypad. The two films together show three numbers.', `Type ${FILM_CODE} on the keypad by the steel door.`] },
    { id: 'slab.open', at: 'slab' + YOURS, label: `Open the drawer marked ${NAMES[YOURS]}`, requires: ['open:morgue'], adds: ['open:slab'],
      hints: ['Whose bed did you wake up in?', 'The chart on the end of your own bed has a name on it. One of the cold drawers has the same name.', `Pull open the drawer marked ${NAMES[YOURS]} in the cold room.`] },
    { id: 'take.fuse', at: 'fuse', label: 'Take the fuse', requires: ['open:slab'], adds: ['have:fuse'],
      hints: ['It is empty. Nearly.', 'Something was left in the drawer with your name on it.', 'Take the glass fuse out of the open drawer.'] },
    { id: 'fuse.place', at: 'fusebox', label: 'Put the fuse in the lift', requires: ['have:fuse'], adds: ['power:lift'], consumes: ['have:fuse'],
      hints: ['The lift has no power.', 'The open fuse box beside the lift is missing one fuse.', 'Put the glass fuse into the box beside the lift.'] },
    { id: 'lift.call', at: 'liftButton', label: 'Call the lift', requires: ['power:lift'], adds: ['open:lift'],
      hints: ['Going down.', 'The lift button is lit.', 'Press the lit button beside the lift, and wait for it to come.'] },
    { id: 'leave.lift', at: 'liftMark', label: 'Get in and do not look back', requires: ['open:lift'], adds: ['escaped'], route: 'lift',
      hints: ['Go. Go. Go.', 'The lift is here.', 'Walk into the open lift.'] },
    { id: 'meds.give', at: 'med0', label: 'Give the medicine in order of the clock', requires: [], adds: ['open:cabinet'],
      hints: ['Every patient has a time.', 'Each bed has a chart with a colour and an hour. The medicine cabinet has a button for each colour. Start with the earliest.', 'Press the cabinet buttons in this order: white (6 PM), blue (8 PM), red (10 PM), amber (midnight).'] },
    { id: 'take.card', at: 'card', label: 'Take the night nurse\'s time card', requires: ['open:cabinet'], adds: ['have:card'],
      hints: ['She has been on shift a very long time.', 'There is a time card in the open medicine cabinet. It was punched in and never punched out.', 'Take the time card out of the medicine cabinet.'] },
    { id: 'card.punch', at: 'punch', label: 'Punch her out', requires: ['have:card'], adds: ['rest'], consumes: ['have:card'],
      hints: ['Let her go home.', 'The time clock on the wall still works. Her card was never punched out.', 'Put the time card into the time clock on the wall.'] },
    { id: 'leave.dawn', at: 'wardDoor', label: 'Walk out into the morning', requires: ['rest'], adds: ['escaped'], route: 'dawn',
      hints: ['It is morning.', 'The double doors are unlocked. There is daylight behind them.', 'Open the double doors and walk out.'] },
  ],
};
