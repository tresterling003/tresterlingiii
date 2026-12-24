import type { Tool } from '../input/tools';

const p = (d: string, extra = '') => `<path d="${d}" ${extra}/>`;
const FILL = 'fill="currentColor" stroke="none"';
/** Original line icons on a 24 grid, shared by the page and the in-headset palette. */
export const ICONS: Record<Tool | 'bag' | 'step' | 'coin' | 'pause' | 'play' | 'fast' | 'faster' | 'undo' | 'morning' | 'people' | 'menu' | 'home' | 'close' | 'sound' | 'mute' | 'headset' | 'room' | 'save' | 'plus' | 'help', string> = {
  look: p('M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z') + '<circle cx="12" cy="12" r="2.8"/>',
  pull: p('M12 13V3M8.6 6.2 12 2.8l3.4 3.4M2.5 20.5c4 0 5-7 9.5-7s5.5 7 9.5 7'),
  raise: p('M2.5 19.5 9 8l4 6.5 2.5-3.5 6 8.5Z') + p('M17.5 3v5M15 5.5h5'),
  dig: p('M2.5 8.5h4.5c2 0 2 8.5 5 8.5s3-8.5 5-8.5h4.5') + p('M9.3 13.5c1.8-1.2 3.6 1.2 5.4 0'),
  smooth: p('M2.5 9c3.2-4 6.3-4 9.5 0s6.3 4 9.5 0M2.5 16c3.2-2 6.3-2 9.5 0s6.3 2 9.5 0'),
  flatten: p('M2.5 17.5h19M6 13.5h12M12 3v7M9 7.3l3 3 3-3'),
  paint: p('M14 4.5 19.5 10 11 18.5c-1.5 1.5-4 2.2-7.5 2 .2-3.5.5-6 2-7.5Z') + p('m12 6.5 5.5 5.5'),
  plant: p('M12 21v-8M12 13c0-4.5-3-7-8-7 0 5 3 7 8 7ZM12 10.5C12 6.5 15 4 20 4c0 4.5-3 6.5-8 6.5Z'),
  stone: p('M3 18.5 5.5 11l5-3.5L16 9.5l5 9Z') + p('M10.5 7.5 12 13l9 5.5M5.5 11l6.5 2'),
  clear: p('M4 7h16M9.5 7V4h5v3M6 7l1 13.5h10L18 7M10 11v6M14 11v6'),
  land: p('M2.5 18.5h19M5 18.5c1-5 4-7.500 7-7.500s6 2.500 7 7.500M12 8V2.500M9.300 5.200h5.400'),
  build: p('M3.500 11.500 12 4l8.500 7.500M6 10v10h12V10M10 20v-5.500h4V20'),
  road: p('M8 3 3.500 21M16 3l4.500 18M12 4.500v3M12 11v3M12 17.500v3'),
  remove: '<circle cx="12" cy="12" r="9"/>' + p('M7.500 12h9'),
  person: '<circle cx="12" cy="6.500" r="3.500"/>' + p('M5 21c0-5 3-7.500 7-7.500s7 2.500 7 7.500'),
  animal: p('M4 9.500c-.5-3 .5-5 1.500-5.500l2.500 3h5l2.500-3c1 .5 2 2.500 1.500 5.500 0 5-2.500 8.500-6.500 8.500S4 14.500 4 9.500ZM8 11v.1M13 11v.1M9.300 14.300l1.200.9 1.200-.9M17.500 13c2.500.5 3.500 2.500 3 5'),
  weather: p('M7 18.500a4 4 0 0 1-.3-8 5.500 5.500 0 0 1 10.600-.5 4.300 4.300 0 0 1-.3 8.500ZM17 5.500l1.500-1.500M13 3.500V2M20 9h1.500'),
  bag: p('M5 8.500h14l1 12H4ZM8.500 8.500V7a3.500 3.500 0 0 1 7 0v1.500'),
  step: p('M13 3h6v18h-6M3 12h11M10 8l4 4-4 4'),
  coin: '<circle cx="12" cy="12" r="8.500"/>' + p('M12 7v10M14.500 9.200c-1-1-5-1.200-5 .8s5 1.500 5 3.700-4 2-5 .8'),
  pause: `<rect x="6.5" y="5" width="3.8" height="14" rx="1" ${FILL}/><rect x="13.7" y="5" width="3.8" height="14" rx="1" ${FILL}/>`,
  play: p('M8 5v14l11-7Z', FILL),
  fast: p('M4 5.5v13l8.5-6.5ZM12.5 5.5v13L21 12Z', FILL),
  faster: p('M2 6.5v11L8.5 12ZM8.7 6.5v11l6.5-5.5ZM15.4 6.5v11L22 12Z', FILL),
  undo: p('M8.5 5 4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11H9'),
  morning: p('M2.5 19h19M6.5 15.5a5.5 5.5 0 0 1 11 0M12 3v4M4.5 7.5l2 2M19.5 7.5l-2 2'),
  people: '<circle cx="9" cy="8" r="3.5"/>' + p('M2.5 20c0-4 3-6.5 6.5-6.5s6.5 2.5 6.5 6.5M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14c2.2.9 3.5 3 3.5 6'),
  menu: p('M4 7h16M4 12h16M4 17h16'),
  home: '<ellipse cx="12" cy="10" rx="9.5" ry="3.5"/>' + p('M3 11.5c1 4 5.5 5.5 9 9.5 3.5-4 8-5.5 9-9.5'),
  close: p('M6 6l12 12M18 6 6 18'),
  sound: p('M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11'),
  mute: p('M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM16 9.5l5 5M21 9.5l-5 5'),
  headset: p('M4 8.5h16a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-4.2L13.5 15h-3l-2.3 2.5H4A1.5 1.5 0 0 1 2.5 16v-6A1.5 1.5 0 0 1 4 8.5Z'),
  room: p('M3 20V9l9-5.5L21 9v11M7 20v-5.5h10V20'),
  save: p('M5 4h11l3.5 3.5V20H5ZM8.5 4v5h6V4M8.5 20v-6h7v6'),
  plus: p('M12 5v14M5 12h14'),
  help: '<circle cx="12" cy="12" r="9"/>' + p('M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 16.8v.1'),
};
export const svg = (name: keyof typeof ICONS, color = 'currentColor') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" color="${color}" aria-hidden="true">${ICONS[name]}</svg>`;
