import { Rng } from './rng';
import type { Citizen, Look } from './types';

const SKIN = ['#f6d3b8', '#eabf9a', '#d9a577', '#bf8558', '#9a6540', '#744a2e', '#563521'];
const HAIR = ['#241a16', '#3b2618', '#5e3b22', '#8a5a2e', '#c08a45', '#a8472a', '#8d8d92', '#dcd8d0'];
const TOPS = ['#d9583b', '#e8a33d', '#3f7f8c', '#6b8f4e', '#8b5a8c', '#c9c2b2', '#34507a', '#b8405e', '#e0c25a', '#4d9b87'];
const BOTTOMS = ['#34405a', '#4a3f35', '#6d6a5c', '#27333a', '#7a5a45', '#8c8f7a'];

export interface Person {
  first: string; last: string; age: number; occupation: string; home: number;
  /** Lot name of the workplace, a named place, or null. */
  work: string | null; shift: [number, number] | null; workdays: number[];
  sleep: [number, number]; outgoing: number; active: number; hairStyle: number;
}
const WEEK5 = [0, 1, 2, 3, 4], WEEK6 = [0, 1, 2, 3, 4, 5];

/** Thirteen founding residents. `home` indexes the houses in LOTS order. */
export const FOUNDERS: Person[] = [
  { first: 'Maren', last: 'Oakes', age: 41, occupation: 'Café owner', home: 0, work: 'The Copper Kettle', shift: [7, 15], workdays: WEEK6, sleep: [22, 6], outgoing: 0.9, active: 0.5, hairStyle: 1 },
  { first: 'Tobias', last: 'Oakes', age: 44, occupation: 'Woodcutter', home: 0, work: 'North Woods', shift: [8, 16], workdays: WEEK5, sleep: [22, 6.5], outgoing: 0.4, active: 0.9, hairStyle: 0 },
  { first: 'Imani', last: 'Reyes', age: 29, occupation: 'Barista', home: 1, work: 'The Copper Kettle', shift: [9.5, 18], workdays: [0, 2, 3, 4, 5], sleep: [23.5, 7.5], outgoing: 0.8, active: 0.6, hairStyle: 3 },
  { first: 'Jun', last: 'Halloran', age: 33, occupation: 'Painter', home: 1, work: null, shift: null, workdays: [], sleep: [1, 9], outgoing: 0.5, active: 0.4, hairStyle: 2 },
  { first: 'Edda', last: 'Fern', age: 58, occupation: 'Grocer', home: 2, work: 'Fern & Barrow Grocers', shift: [8, 16], workdays: WEEK6, sleep: [21.5, 5.5], outgoing: 0.6, active: 0.3, hairStyle: 4 },
  { first: 'Silas', last: 'Fern', age: 61, occupation: 'Gardener', home: 2, work: 'Lantern Green', shift: [7.5, 13], workdays: WEEK5, sleep: [21.5, 6], outgoing: 0.3, active: 0.7, hairStyle: 0 },
  { first: 'Priya', last: 'Barrow', age: 36, occupation: 'Shopkeeper', home: 3, work: 'Fern & Barrow Grocers', shift: [11, 20], workdays: [1, 2, 3, 4, 5], sleep: [23, 7.5], outgoing: 0.7, active: 0.5, hairStyle: 1 },
  { first: 'Callum', last: 'Barrow', age: 38, occupation: 'Fisher', home: 3, work: 'Harbour Pier', shift: [5.5, 12], workdays: WEEK6, sleep: [21, 4.75], outgoing: 0.5, active: 0.8, hairStyle: 0 },
  { first: 'Noor', last: 'Vance', age: 26, occupation: 'Boatwright', home: 4, work: 'The Boathouse', shift: [9, 17], workdays: WEEK5, sleep: [23, 7], outgoing: 0.6, active: 0.8, hairStyle: 3 },
  { first: 'Otto', last: 'Lindqvist', age: 67, occupation: 'Lighthouse keeper', home: 5, work: 'Gull Point Light', shift: [17, 23], workdays: [0, 1, 2, 3, 4, 5, 6], sleep: [0.5, 8], outgoing: 0.2, active: 0.4, hairStyle: 0 },
  { first: 'Rosa', last: 'Lindqvist', age: 64, occupation: 'Retired teacher', home: 5, work: null, shift: null, workdays: [], sleep: [22, 6.5], outgoing: 0.9, active: 0.5, hairStyle: 4 },
  { first: 'Dev', last: 'Marlowe', age: 31, occupation: 'Boatwright', home: 6, work: 'The Boathouse', shift: [9, 17], workdays: WEEK5, sleep: [23.5, 7.5], outgoing: 0.7, active: 0.9, hairStyle: 2 },
  { first: 'Wren', last: 'Adeyemi', age: 24, occupation: 'Courier', home: 7, work: 'Harbour Pier', shift: [10, 16], workdays: [0, 1, 3, 4, 5], sleep: [0, 8], outgoing: 0.8, active: 1, hairStyle: 5 },
];

export function makeLook(rng: Rng, hairStyle: number, age: number): Look {
  return {
    skin: rng.pick(SKIN), hair: age > 57 ? HAIR[6 + rng.int(2)]! : HAIR[rng.int(6)]!, hairStyle,
    top: rng.pick(TOPS), bottom: rng.pick(BOTTOMS), shoes: rng.chance(0.5) ? '#3a2c25' : '#e9e2d4',
    height: rng.range(1.56, 1.88), build: rng.range(0.86, 1.18), hat: rng.chance(0.25),
  };
}
export function makeCitizen(p: Person, look: Look, homeId: string, workId: string | null): Citizen {
  return {
    age: p.age, occupation: p.occupation, homeId, workId, shift: p.shift, workdays: p.workdays, sleep: p.sleep,
    traits: { outgoing: p.outgoing, active: p.active }, needs: { food: 0.8, company: 0.6 }, look,
    activity: { type: 'rest', label: 'At home', placeId: homeId, until: 0 },
    path: [], insideId: homeId, goal: null, relations: {}, memories: [],
  };
}
