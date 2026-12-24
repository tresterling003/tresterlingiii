import type { Action, Puzzle } from '../types';

export const PRESSES = 7;
/** Notes of the organ pipes in the order the music box plays them. */
export const TUNE = [0, 2, 4, 3, 1];
export const COLORS = ['red', 'yellow', 'green', 'blue', 'purple'];
/** What each thing weighs, in laughs, and what the scale wants. Only one set of three makes the total. */
export const WEIGHTS: Record<string, number> = { elephant: 6, cake: 5, bananas: 1, plunger: 2, cat: 8 };
export const TARGET = 12;
const ticket = (n: number, from: string): Action[] => [
  { id: 'take.t' + n, at: 't' + n, label: `Take the ticket from ${from}`, requires: ['won:' + n], adds: ['have:t' + n],
    hints: ['You won something.', `There is a prize ticket waiting at ${from}.`, `Take the ticket from ${from}.`] },
  { id: 'pay.t' + n, at: 'slot', label: `Feed ticket ${n} to the turnstile`, requires: ['have:t' + n], adds: ['paid:' + n], consumes: ['have:t' + n],
    hints: ['Tickets are for spending.', 'The turnstile in front of the gift shop eats three tickets.', 'Put the ticket in the slot of the turnstile.'] },
];

export const FUNHOUSE: Puzzle = {
  id: 'funhouse', seed: null, title: 'The Laughing Floor', goal: 'escaped',
  actions: [
    { id: 'button.seven', at: 'red', label: `Press the forbidden button exactly ${PRESSES} times`, requires: [], adds: ['won:1'],
      hints: ['Read the sign again. Slowly.', 'The sign says not to press the red button MORE than seven times. It says nothing about seven.', 'Press the big red button exactly seven times, then take your hands off and wait.'] },
    ...ticket(1, 'the red button'),
    { id: 'toss.three', at: 'mouth', label: 'Throw three balls into the big mouth', requires: [], adds: ['won:2'],
      hints: ['He is always hungry.', 'The giant mouth on the wall wants feeding. The balls are in the bucket in front of it.', 'Throw three balls from the bucket into the giant open mouth. Click or press F to throw, or really throw in VR.'] },
    ...ticket(2, 'the big mouth'),
    { id: 'tune.play', at: 'pipe0', label: 'Repeat the music box tune on the pipes', requires: [], adds: ['won:3'],
      hints: ['Wind it up and listen.', 'Press the music box and watch which pipes light up. Then play the same five notes.', `Play the pipes in this order: ${TUNE.map(i => COLORS[i]).join(', ')}.`] },
    ...ticket(3, 'the organ'),
    { id: 'gate.open', at: 'slot', label: 'The turnstile opens', requires: ['paid:1', 'paid:2', 'paid:3'], adds: ['open:gate'], hints: ['', '', 'Feed three tickets to the turnstile.'] },
    { id: 'leave.shop', at: 'gateMark', label: 'Exit through the gift shop', requires: ['open:gate'], adds: ['escaped'], route: 'shop',
      hints: ['You paid. Go.', 'The turnstile is open.', 'Walk through the turnstile into the gift shop.'] },
    { id: 'scale.balance', at: 'scale', label: `Put exactly ${TARGET} laughs on the scale`, requires: [], adds: ['won:4'],
      hints: ['How much does a joke weigh?', `Everything with a price tag has a weight in laughs. The scale wants exactly ${TARGET}, using three things.`, 'Put the elephant (6), the cake (5) and the bananas (1) on the scale. Nothing else.'] },
    { id: 'take.nose', at: 'nose', label: 'Take the red nose', requires: ['won:4'], adds: ['have:nose'],
      hints: ['The scale paid out.', 'A little door beside the scale has opened. There is a red nose inside.', 'Take the red nose from beside the scale.'] },
    { id: 'nose.place', at: 'face', label: 'Give Mister Wobble his nose back', requires: ['have:nose'], adds: ['nose:on'], consumes: ['have:nose'],
      hints: ['Somebody is missing something in the middle of his face.', 'Mister Wobble has a hole where his nose should be.', 'Put the red nose on Mister Wobble\'s face.'] },
    { id: 'take.cake', at: 'cake', label: 'Pick up the cake', requires: [], adds: ['have:cake'],
      hints: ['What is the oldest joke in the world?', 'There is a perfectly good cream cake in this room.', 'Pick up the cake.'] },
    { id: 'pie.throw', at: 'face', label: 'Cake him', requires: ['nose:on', 'have:cake'], adds: ['open:slide'], consumes: ['have:cake'],
      hints: ['He said nobody has ever made him laugh.', 'Mister Wobble has his nose on. You have a cake. Do the obvious thing.', 'Throw the cake in Mister Wobble\'s face.'] },
    { id: 'leave.slide', at: 'slideMark', label: 'Take the slide', requires: ['open:slide'], adds: ['escaped'], route: 'slide',
      hints: ['Wheeee.', 'The curtain behind Mister Wobble is open. There is a slide.', 'Step into the slide behind the curtain.'] },
  ],
};
