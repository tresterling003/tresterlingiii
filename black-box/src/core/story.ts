/** What the player can find out about themselves inside the hotel. Listed in the pause menu once found. */
export const FACTS = {
  two: 'There were two of you. You opened an arcade together, and you called it The Black Box.',
  rooms: 'You drew these rooms. Room 614 has your initials in the corner.',
  gone: 'Your partner went missing eleven years ago. He was last seen testing a machine.',
  left: 'On the night it happened you locked the door and went home. One machine was still on.',
  testing: 'You both signed in here, to test the room. Only you signed out.',
  porter: 'The night porter was your idea. Page four: harmless, annoying.',
  voice: 'Somebody in here has told everybody, every night, that you would come back for him.',
} as const;
export type Fact = keyof typeof FACTS;
export const ALL_FACTS = Object.keys(FACTS) as Fact[];
/** The stairwell. Each floor has its own copy, all the same, so that nobody can tell when they go from one to the next.
 *  A copy only ever shows one storey for real: walk far enough down and you are put back up one, a storey lower. */
export const LEVELS = ['6', '5', '4', '3', '2', 'L', 'B'] as const;
export const STAIR = { w: 2.25, d: 4.75, main: 1.2, mid: 3.63, a: 1.05, b: 1.2, rise: 1.6, door: [0.73, 1.67] };
/** Height of the stairs at a spot, measured from the near left corner. The left flight goes up and the right one goes down. */
export function stairHeight(x: number, z: number) { const t = Math.min(1, Math.max(0, (z - STAIR.main) / (STAIR.mid - STAIR.main))) * STAIR.rise; return x < STAIR.w / 2 ? t : 0 - t; }
/** Which floor of the building (0 sixth, 1 lobby, 2 basement) a level is walked in. The ones between are on the sixth floor's copy. */
export const copyOf = (level: number) => (level < 5 ? 0 : level - 4);
