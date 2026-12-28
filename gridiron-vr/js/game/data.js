// League data: fictional teams, player builds, plays, routes, coverages, difficulty.
// Every team, name and logo here is original to this game.

export const LEAGUE = { name: 'Pro Gridiron League', abbr: 'PGL' };

import { HS_TEAMS, OLD_HS } from './teams-hs.js';

export const TEAMS = [
  { id: 'BLZ', city: 'Bay Area', name: 'Blaze', primary: 0xff5a1f, secondary: 0x22252b, helmet: 0x22252b, pants: 0xe8e8e8, stadium: 'Inferno Field', off: 84, def: 80 },
  { id: 'MON', city: 'Midtown', name: 'Monarchs', primary: 0x5b2a86, secondary: 0xf2b705, helmet: 0xf2b705, pants: 0xf2f2f2, stadium: 'Crown Park', off: 86, def: 83 },
  { id: 'LEV', city: 'Lakeshore', name: 'Leviathans', primary: 0x0f8b8d, secondary: 0x0b1f3a, helmet: 0x0b1f3a, pants: 0x0f8b8d, stadium: 'The Deep', off: 80, def: 85 },
  { id: 'SCO', city: 'Desert', name: 'Scorpions', primary: 0xc9a227, secondary: 0xb3261e, helmet: 0xb3261e, pants: 0xc9a227, stadium: 'Sandpit Stadium', off: 82, def: 82 },
  { id: 'SEN', city: 'Capital', name: 'Sentinels', primary: 0x13294b, secondary: 0xd22030, helmet: 0xc0c5ce, pants: 0xffffff, stadium: 'Liberty Grounds', off: 87, def: 86 },
  { id: 'WLV', city: 'Northern', name: 'Wolves', primary: 0x6c7a89, secondary: 0x9ad3f5, helmet: 0x2e3a46, pants: 0xd9dde2, stadium: 'Timberline Dome', off: 79, def: 84 },
  { id: 'STM', city: 'Gulf Coast', name: 'Storm', primary: 0x0a7d3b, secondary: 0xff8c1a, helmet: 0xffffff, pants: 0x0a7d3b, stadium: 'Tidewater Stadium', off: 83, def: 79 },
  { id: 'YET', city: 'Summit', name: 'Yetis', primary: 0xeaf4ff, secondary: 0x1f6fd1, helmet: 0x1f6fd1, pants: 0xeaf4ff, stadium: 'Glacier Field', off: 78, def: 81 },
  { id: 'FRG', city: 'Iron Valley', name: 'Forge', primary: 0x1b1b1b, secondary: 0xf4a300, helmet: 0x1b1b1b, pants: 0xf4a300, stadium: 'The Foundry', off: 85, def: 87 },
  // the master athlete model's own uniform, exactly: white mesh jersey with maroon and gold
  // trim, grey pants with maroon and gold stripes, gold helmet with a maroon facemask
  { id: 'COU', city: 'Bayou', name: 'Cougars', primary: 0x74222c, secondary: 0xdca028, helmet: 0xe5a000, pants: 0xdedede, stadium: 'Cypress Bowl', off: 81, def: 78,
    uniform: { native: true, jersey: 0xfdfdfd, trim: 0x74222c, trim2: 0xdca028, pants: 0xe4e4e4, socks: 0xf4f4f4, facemask: 0x6e1e28, numFill: 0x74222c, numLine: 0xdca028, helmetStripe: false, visorTint: 0xd6b3f3, wordmark: 'COUGARS' } },
  { id: 'KNT', city: 'Empire', name: 'Knights', primary: 0x101010, secondary: 0xd4af37, helmet: 0xd4af37, pants: 0x101010, stadium: 'Citadel Stadium', off: 88, def: 84 },
  { id: 'RIP', city: 'Pacific', name: 'Riptide', primary: 0x00b3c6, secondary: 0xffffff, helmet: 0x00b3c6, pants: 0xffffff, stadium: 'Breakwater Field', off: 84, def: 77 },
  { id: 'STP', city: 'Prairie', name: 'Stampede', primary: 0x6f4e37, secondary: 0xf6c343, helmet: 0xf6c343, pants: 0x6f4e37, stadium: 'Open Range Park', off: 77, def: 83 },
  { id: 'HAM', city: 'Harbor', name: 'Hammerheads', primary: 0x7d8790, secondary: 0xd7263d, helmet: 0x7d8790, pants: 0x222831, stadium: 'Shipyard Stadium', off: 80, def: 80 },
  { id: 'COB', city: 'Neon City', name: 'Cobras', primary: 0x8bd300, secondary: 0x161616, helmet: 0x161616, pants: 0x8bd300, stadium: 'Voltage Arena', off: 86, def: 76 },
  { id: 'ADM', city: 'Atlantic', name: 'Admirals', primary: 0x0d2c6c, secondary: 0xf5f5f5, helmet: 0xf5f5f5, pants: 0x0d2c6c, stadium: 'Anchor Field', off: 82, def: 85 },
];

// Small-town high schools, where a Road to Glory career starts: the six from the user's team
// cards (teams-hs.js).
export { HS_TEAMS };
export const HS_GAMES = 8;

export function teamById(id) {
  if (OLD_HS[id]) id = OLD_HS[id]; // careers saved before the six schools
  return TEAMS.find((t) => t.id === id) || HS_TEAMS.find((t) => t.id === id) || TEAMS[0];
}
export function teamName(t) { return `${t.city} ${t.name}`; }

// ---------- Player builds ----------
export const STATS = [
  { key: 'speed', label: 'Speed' },
  { key: 'agility', label: 'Agility' },
  { key: 'strength', label: 'Strength' },
  { key: 'power', label: 'Throw Power' },
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'stamina', label: 'Stamina' },
];
export const STAT_MIN = 50;
export const STAT_MAX = 99;

export const ARCHETYPES = [
  { id: 'pocket', label: 'Pocket Passer', blurb: 'Laser arm, pinpoint ball.', stats: { speed: 72, agility: 70, strength: 74, power: 94, accuracy: 95, stamina: 80 } },
  { id: 'scrambler', label: 'Scrambler', blurb: 'Escape artist. Jukes for days.', stats: { speed: 93, agility: 95, strength: 68, power: 84, accuracy: 82, stamina: 63 } },
  { id: 'dual', label: 'Dual Threat', blurb: 'Beat them with arm or legs.', stats: { speed: 86, agility: 86, strength: 78, power: 88, accuracy: 86, stamina: 61 } },
  { id: 'tank', label: 'Tank', blurb: 'Trucks linebackers, shrugs off sacks.', stats: { speed: 80, agility: 72, strength: 97, power: 90, accuracy: 81, stamina: 65 } },
];
export const STAT_BUDGET = 485; // every archetype sums to 485

export const SKIN_TONES = [0xf1c8a5, 0xd9a47a, 0xb57b52, 0x8a5634, 0x5e3a22, 0x3d2516];
export const GEAR_COLORS = [0xffffff, 0x111111, 0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0xff6d00, 0x8e24aa, 0x00bcd4, 0xd4af37];

// ---------- locker room gear ----------
// Apparel makers are made up for this game, each with its own original mark (drawn in
// gearglsl.js); no real company's name or logo.
export const BRANDS = [
  { name: 'No logo', tag: '' },
  { name: 'APEXA', tag: 'Built for the climb' },
  { name: 'VOLTRIX', tag: 'Speed you can feel' },
  { name: 'ORBYN', tag: 'Engineered motion' },
  { name: 'TALONIX', tag: 'Grip and rip' },
  { name: 'NORVEX', tag: 'Find your north' },
];
export const VISORS = [
  { label: 'Clear', hex: null },
  { label: 'Smoke', hex: 0x0c1016 },
  { label: 'Gold mirror', hex: 0xc8961e },
  { label: 'Ice mirror', hex: 0x6fb6e0 },
  { label: 'Rose mirror', hex: 0xc0587a },
  { label: 'Amber', hex: 0xa8601e },
  { label: 'Dark smoke', hex: 0x040506 },
  { label: 'Iridescent', hex: 0x6a58b8, iri: true },
];
export const GEAR_KEYS = ['sleeves', 'sleeveColor', 'neck', 'tattoo', 'brand', 'visor', 'hair', 'hairColor', 'build', 'helmetFinish', 'facemask',
  'eyeBlack', 'mouth', 'headwear', 'backPlate', 'handWarmer', 'towel', 'towelColor', 'armBands', 'bandColor', 'girdle', 'cleatStyle', 'cleatAccent', 'gloveStyle'];
export const GEAR_COLOR_NAMES = ['White', 'Black', 'Red', 'Blue', 'Yellow', 'Green', 'Orange', 'Purple', 'Teal', 'Gold'];
export const SLEEVE_ARMS = ['none', 'left', 'right', 'both', 'left34', 'right34', 'both34'];
export const SLEEVE_ARMS_LABEL = { none: 'No sleeves', left: 'Left arm', right: 'Right arm', both: 'Both arms', left34: 'Left arm 3/4', right34: 'Right arm 3/4', both34: 'Both arms 3/4' };
export const WEAR = ['black', 'white', 'team', 'alt', 'grey'];
export const WEAR_LABEL = { black: 'Black', white: 'White', team: 'Team colour', alt: 'Alt colour', grey: 'Grey' };
export const NECKS = ['none', 'black', 'white', 'team', 'alt'];
export const NECK_LABEL = { none: 'Bare neck', black: 'Black turtleneck', white: 'White turtleneck', team: 'Team turtleneck', alt: 'Alt turtleneck' };
export const TATTOOS = ['None', 'Tribal band', 'Forearm script', 'Full sleeve'];
// ---------- gear catalog (locker room) ----------
// Hair shows where it comes out from under the helmet. Locs and Long locs share one set of
// strands (Locs are cut shorter).
export const HAIR = [
  { id: 'short', label: 'Short / fade' }, { id: 'locs', label: 'Locs' }, { id: 'longlocs', label: 'Long locs' },
  { id: 'braids', label: 'Braids' }, { id: 'twists', label: 'Twists' }, { id: 'flow', label: 'Flow' },
];
export const HAIR_COLORS = [
  { label: 'Black', hex: 0x120e0c }, { label: 'Dark brown', hex: 0x2a1b12 }, { label: 'Brown', hex: 0x553620 },
  { label: 'Dirty blonde', hex: 0x8f6f45 }, { label: 'Blonde', hex: 0xc4a05f }, { label: 'Ginger', hex: 0x86391a },
  { label: 'Platinum', hex: 0xd9d2c2 }, { label: 'Gold tips', hex: 0x120e0c, tip: 0xd2a02a }, { label: 'Red tips', hex: 0x120e0c, tip: 0xb0241c },
  { label: 'Team tips', hex: 0x120e0c, tip: 'team' },
];
// Builds shape the body on top of height and weight (see body.js BUILD_SHAPE).
export const BUILDS = [
  { id: 'auto', label: 'By position' }, { id: 'lean', label: 'Lean' }, { id: 'athletic', label: 'Athletic' },
  { id: 'muscular', label: 'Muscular' }, { id: 'power', label: 'Power' }, { id: 'heavy', label: 'Heavy' },
];
export const HELMET_FINISH = ['Gloss', 'Matte', 'Chrome', 'Pearl'];
// hex: null = picked to suit the shell, 'team' / 'alt' = the team's colours
export const FACEMASKS = [
  { label: 'Match shell', hex: null }, { label: 'White', hex: 0xeceef0 }, { label: 'Black', hex: 0x16171a }, { label: 'Grey', hex: 0x7a8089 },
  { label: 'Team colour', hex: 'team' }, { label: 'Alt colour', hex: 'alt' }, { label: 'Chrome', hex: 0xdfe3e8, chrome: true }, { label: 'Gold', hex: 0xc69a2e, chrome: true },
];
export const EYE_BLACK = ['None', 'Classic', 'Wide', 'Drip', 'Team stripe'];
export const MOUTHPIECES = [
  { label: 'None' }, { label: 'Clear', hex: 0xdfe6ea }, { label: 'Black', hex: 0x121316 }, { label: 'White', hex: 0xf0f0f0 },
  { label: 'Team colour', hex: 'team' }, { label: 'Fangs', hex: 0x121316 }, { label: 'Gold grill', hex: 0xd2a640 }, { label: 'Chrome', hex: 0xdfe3e8 },
];
export const HEADWEAR = ['none', 'turtle', 'gaiter', 'skull', 'bala'];
export const HEADWEAR_LABEL = { none: 'Nothing', turtle: 'Turtleneck', gaiter: 'Neck gaiter', skull: 'Skull cap', bala: 'Balaclava' };
export const BACK_PLATES = [
  { label: 'None' }, { label: 'Black', hex: 0x141518 }, { label: 'White', hex: 0xeeeeee }, { label: 'Team colour', hex: 'team' },
  { label: 'Chrome', hex: 0xdfe3e8, chrome: true }, { label: 'Gold chrome', hex: 0xd6aa3c, chrome: true }, { label: 'Team stripes', hex: 'team', stripes: true },
];
export const HAND_WARMERS = ['none', 'black', 'white', 'team', 'alt', 'grey'];
export const TOWELS = ['none', 'left', 'right', 'both'];
export const TOWEL_LABEL = { none: 'No towel', left: 'Left hip', right: 'Right hip', both: 'Both hips' };
export const ARM_BANDS = ['none', 'left', 'right', 'both'];
export const ARM_BAND_LABEL = { none: 'No bands', left: 'Left bicep', right: 'Right bicep', both: 'Both biceps' };
export const GIRDLES = ['Standard', 'Padded'];
export const CLEAT_STYLES = ['Classic', 'Two-tone', 'Speed stripe', 'Spatted'];
export const GLOVE_STYLES = ['Team panel', 'Solid', 'Two-tone', 'Lineman'];
// cleat accent: the team's colours, or one of the gear colours (index into GEAR_COLORS)
export const CLEAT_ACCENTS = ['team', 'alt', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const SIDE_BITS = { none: 0, left: 1, right: 2, both: 3 };
// Every team has an apparel deal with one of the makers.
// A team's uniform for HumanoidRenderer.setColors. Teams may define `uniform` with any of:
// jersey, trim, trim2 (second trim colour), pants, socks, helmet, facemask, numFill, numLine,
// helmetStripe (false = plain shell), visorTint, wordmark (chest lettering).
// The visiting team in the game being played: teams with a road uniform wear it.
let ROAD_ID = null;
export function setRoadTeam(id) { ROAD_ID = id || null; }
export function teamKit(team) { return (team.road && team.id === ROAD_ID ? team.road : team.uniform) || {}; }

export function uniformColors(team, side = 0) {
  const U = teamKit(team);
  const o = {
    jersey: U.jersey ?? team.primary, trim: U.trim ?? team.secondary, helmet: U.helmet ?? team.helmet, pants: U.pants ?? team.pants,
    socks: U.socks ?? (side === 0 ? team.secondary : 0xf0f0f0), helmetStripe: U.helmetStripe ?? true,
  };
  for (const k of ['trim2', 'facemask', 'numFill', 'numLine', 'wordmark', 'native']) if (U[k] != null) o[k] = U[k];
  if (team.logo) o.logoTeam = team; // helmet decal (js/core/logos.js)
  return o;
}
// The master model's own gear (its original look): bare hands with finger tape, a white sleeve on
// the right forearm, wristband, tinted visor, black cleats. For now every computer player wears
// it ("paste the one player"); set PASTE_MODEL_LOOK = false for the old mix of gear.
export const PASTE_MODEL_LOOK = true;
export function modelLook(team, skin) {
  return {
    skin, gloves: kit(team).gloves ?? skin, sleeveL: undefined, sleeveR: 0xf4f4f4, sleeveFore: true, sleeve34: false, neck: undefined, tattoo: 0,
    brand: teamBrand(team), visor: kit(team).visor !== false, visorHex: kit(team).visorTint || 0xd6b3f3, cleats: 0x16171a,
  };
}
const kit = (team) => teamKit(team);
export function teamBrand(team) { if (team.brand) return team.brand; let h = 0; for (const ch of team.id) h = (h * 31 + ch.charCodeAt(0)) % 997; return 1 + (h % 5); }
export function wearHex(key, team) {
  return key === 'white' ? 0xf0f0f0 : key === 'team' ? team.primary : key === 'alt' ? team.secondary : key === 'grey' ? 0x8a8f98 : 0x15171c;
}
// A profile's gear as colours for HumanoidRenderer.setColors.
const pickHex = (h, team, dflt) => (h === 'team' ? team.primary : h === 'alt' ? team.secondary : h ?? dflt);
const idx = (list, i) => list[Math.max(0, Math.min(list.length - 1, i | 0))];
export function gearColors(pr, team) {
  const sl = pr.sleeves || 'none', arms = sl.replace('34', ''), sc = wearHex(pr.sleeveColor || 'black', team);
  const v = VISORS[pr.visor | 0] || VISORS[0];
  // headwear: old saves only have a turtleneck colour
  const hw = pr.headwear || (pr.neck && pr.neck !== 'none' ? 'turtle' : 'none');
  const nk = pr.neck && pr.neck !== 'none' ? pr.neck : 'black';
  const hc = idx(HAIR_COLORS, pr.hairColor), fm = idx(FACEMASKS, pr.facemask), mp = idx(MOUTHPIECES, pr.mouth), bp = idx(BACK_PLATES, pr.backPlate);
  const out = {
    sleeveL: arms === 'left' || arms === 'both' ? sc : undefined,
    sleeveR: arms === 'right' || arms === 'both' ? sc : undefined,
    neck: hw !== 'none' ? wearHex(nk, team) : undefined, headwear: Math.max(0, HEADWEAR.indexOf(hw)),
    sleeve34: sl.endsWith('34'),
    tattoo: pr.tattoo | 0, brand: pr.brand | 0, visorHex: v.hex, visor: v.hex != null, visorIri: !!v.iri,
    hair: Math.max(0, HAIR.findIndex((h) => h.id === (pr.hair || 'short'))), hairHex: hc.hex, hairTip: hc.tip ? pickHex(hc.tip, team) : null,
    helmetFinish: pr.helmetFinish | 0, eyeBlack: pr.eyeBlack | 0,
    mouth: pr.mouth | 0, mouthHex: pickHex(mp.hex, team, 0xdfe6ea),
    backPlate: pr.backPlate ? 1 : 0, plateHex: pickHex(bp.hex, team, 0x141518), plateChrome: !!bp.chrome, plateStripes: !!bp.stripes,
    handWarmer: pr.handWarmer && pr.handWarmer !== 'none' ? 1 : 0, warmerHex: wearHex(pr.handWarmer && pr.handWarmer !== 'none' ? pr.handWarmer : 'black', team),
    towel: SIDE_BITS[pr.towel || 'none'] || 0, towelHex: wearHex(pr.towelColor || 'white', team),
    armBands: SIDE_BITS[pr.armBands || 'none'] || 0, bandHex: wearHex(pr.bandColor || 'black', team),
    girdle: pr.girdle | 0, cleatStyle: pr.cleatStyle | 0,
    cleatAccent: typeof pr.cleatAccent === 'string' ? pickHex(pr.cleatAccent, team) : GEAR_COLORS[pr.cleatAccent ?? 2] ?? team.secondary,
    gloveStyle: pr.gloveStyle | 0,
  };
  if (fm.hex != null) { out.facemask = pickHex(fm.hex, team); out.facemaskChrome = !!fm.chrome; }
  return out;
}

// Catalog gear for a computer player: steady for one team, position and depth slot (seed), so
// the same player looks the same from snap to snap.
export function cpuGear(seed, role, team) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const skill = ['QB', 'RB', 'WR', 'CB', 'S', 'TE'].includes(role), big = ['OL', 'DL'].includes(role);
  const hr = r();
  const hair = hr < 0.22 ? 1 : hr < 0.34 ? 2 : hr < 0.48 ? 3 : hr < 0.6 ? 4 : hr < 0.66 ? 5 : 0;
  const hcr = r();
  const hc = hair === 5 ? HAIR_COLORS[1 + Math.floor(r() * 5)] : hcr < 0.07 ? HAIR_COLORS[7] : hcr < 0.1 ? HAIR_COLORS[8] : hcr < 0.84 ? HAIR_COLORS[0] : HAIR_COLORS[1];
  const towelR = r();
  return {
    hair, hairHex: hc.hex, hairTip: hc.tip ? pickHex(hc.tip, team) : null,
    eyeBlack: r() < 0.3 ? 1 + Math.floor(r() * 3) : 0,
    mouth: r() < 0.45 ? [1, 2, 2, 3, 4, 5][Math.floor(r() * 6)] : 0, mouthHex: [0xdfe6ea, 0x121316, 0x121316, 0xf0f0f0, team.primary, 0x121316][Math.floor(r() * 6)],
    towel: skill && towelR < 0.4 ? (towelR < 0.08 ? 3 : towelR < 0.25 ? 1 : 2) : 0, towelHex: r() < 0.7 ? 0xf0f0f0 : team.primary,
    handWarmer: role === 'QB' && r() < 0.35 ? 1 : 0, warmerHex: r() < 0.5 ? 0x15171c : team.primary,
    backPlate: skill && r() < 0.18 ? 1 : 0, plateHex: r() < 0.5 ? 0x141518 : 0xdfe3e8, plateChrome: r() < 0.4,
    armBands: r() < 0.14 ? 1 + Math.floor(r() * 3) : 0, bandHex: r() < 0.6 ? 0x15171c : 0xf0f0f0,
    cleatStyle: big ? (r() < 0.25 ? 3 : 0) : Math.floor(r() * 3), cleatAccent: team.secondary,
    headwear: r() < 0.06 ? 3 : 0,
    gloveStyle: big ? (r() < 0.55 ? 3 : 1) : r() < 0.3 ? 0 : r() < 0.15 ? 2 : 1,
  };
}
export const FIRST_NAMES = ['Trey', 'Marcus', 'Jalen', 'Devin', 'Caleb', 'Malik', 'Tyler', 'Andre', 'Isaiah', 'Cole', 'Xavier', 'Bryce', 'Darius', 'Zion', 'Jace', 'Micah'];
export const LAST_NAMES = ['Sterling', 'Brooks', 'Carter', 'Hayes', 'Rivers', 'Knox', 'Maddox', 'Price', 'Banks', 'Steele', 'Cruz', 'Ellis', 'Vaughn', 'Reed', 'Okafor', 'Lawson'];

export function defaultProfile() {
  return {
    first: 'Trey',
    last: 'Sterling',
    number: 3,
    archetype: 'dual',
    stats: { ...ARCHETYPES[2].stats },
    team: 'BLZ',
    skin: 2,
    gloves: 0,
    cleats: 1,
    visor: 1,           // index into VISORS
    sleeves: 'none', sleeveColor: 'black', neck: 'none', tattoo: 0, brand: 1,
    hair: 'short', hairColor: 0, build: 'auto', helmetFinish: 0, facemask: 0, eyeBlack: 0, mouth: 0, headwear: 'none',
    backPlate: 0, handWarmer: 'none', towel: 'none', towelColor: 'white', armBands: 'none', bandColor: 'black', girdle: 0,
    cleatStyle: 0, cleatAccent: 'team', gloveStyle: 0,
    hand: 'right',
    heightCm: 188,
    weightLb: 215,
    career: { games: 0, wins: 0, losses: 0, att: 0, comp: 0, passYds: 0, passTD: 0, ints: 0, rushYds: 0, rushTD: 0, sacks: 0, jukes: 0, spins: 0, trucks: 0, stiffArms: 0, brokenSacks: 0 },
  };
}

// ---------- Routes ----------
// Waypoints are [x, d] in yards: x = lateral offset from receiver start (+ = toward sideline
// on his side, 'out'), d = depth downfield from line of scrimmage. settle=true: stop and
// face the QB at the last point (curls, hitches, screens).
export const ROUTES = {
  go: { pts: [[0.5, 6], [0.8, 45]] },
  seam: { pts: [[-0.5, 8], [-1, 45]] },
  slant: { pts: [[0, 2], [-6, 8], [-15, 17]] },
  out: { pts: [[0, 8], [9, 8.5], [20, 9]] },
  dig: { pts: [[0, 10], [-16, 10.5], [-30, 11]] },
  post: { pts: [[0, 11], [-8, 22], [-14, 36]] },
  corner: { pts: [[0, 10], [8, 20], [12, 28]] },
  curl: { pts: [[0, 11], [-1, 9.5]], settle: true },
  hitch: { pts: [[0, 6], [0, 5]], settle: true },
  comeback: { pts: [[0, 15], [2.5, 12]], settle: true },
  flat: { pts: [[2, 1], [8, 3], [14, 4]] },
  wheel: { pts: [[4, 0.5], [8, 4], [8.5, 35]] },
  drag: { pts: [[0, 2], [-18, 5], [-34, 6]] },
  cross: { pts: [[0, 6], [-22, 15], [-36, 17]] },
  screen: { pts: [[3, -2], [4, -2.5]], settle: true, screen: true },
  check: { pts: [[1.5, 0], [4, 4]], settle: true },
  angle: { pts: [[2, 1], [-3, 5], [-7, 9]] },
  fade: { pts: [[2, 5], [3.5, 20], [4, 45]] },
  stick: { pts: [[0, 5], [1.5, 6]], settle: true },
  sit: { pts: [[0, 7], [0, 6]], settle: true },
  qout: { pts: [[0, 5], [8, 5.5], [18, 6]] },
  in: { pts: [[0, 6], [-10, 6.5], [-26, 7]] },
  sluggo: { pts: [[0, 2], [-3, 5], [-3.5, 15], [-3.5, 45]] },
  postcorner: { pts: [[0, 10], [-3, 15], [7, 25], [10, 32]] },
  bubble: { pts: [[3, -1.5], [8, -1], [14, 1], [16, 6]] },
  swing: { pts: [[4, -1.5], [9, -0.5], [13, 3], [14, 12]] },
  deepout: { pts: [[0, 15], [8, 15.5], [18, 16]] },
  block: { pts: [], block: true },
};
// Routes you can hot-route to before the snap (and their menu labels)
export const HOT_ROUTES = ['go', 'fade', 'slant', 'qout', 'out', 'in', 'dig', 'curl', 'hitch', 'stick', 'comeback', 'post', 'corner', 'drag', 'flat', 'wheel', 'block'];
export const ROUTE_LABEL = {
  go: 'Go', seam: 'Seam', slant: 'Slant', out: 'Out', dig: 'Dig', post: 'Post', corner: 'Corner', curl: 'Curl', hitch: 'Hitch',
  comeback: 'Comeback', flat: 'Flat', wheel: 'Wheel', drag: 'Drag', cross: 'Cross', screen: 'Screen', check: 'Check & Release',
  angle: 'Angle', fade: 'Fade', stick: 'Stick', sit: 'Sit', qout: 'Quick Out', in: 'In', sluggo: 'Slant & Go', postcorner: 'Post Corner',
  bubble: 'Bubble', swing: 'Swing', deepout: 'Deep Out', block: 'Block', runpath: 'Run', 
};

// ---------- Formations ----------
// Slots: x = yards right of the ball (+ = right), d = yards from line of scrimmage (- = backfield).
// d is where the player's FEET are: a lineman's helmet sits ~0.9 m ahead of his feet in a
// three-point stance, so the centre's helmet stays behind the ball and the guards' and
// tackles' helmets line up at his waist, all on their own side of the neutral zone.
export const OL_SLOTS = [
  { id: 'LT', x: -2.75, d: -1.5 }, { id: 'LG', x: -1.38, d: -1.35 }, { id: 'C', x: 0, d: -0.82 },
  { id: 'RG', x: 1.38, d: -1.35 }, { id: 'RT', x: 2.75, d: -1.5 },
];
export const FORMATIONS = {
  spread: { label: 'Gun Spread', qb: { x: 0, d: -5 }, skill: { RB: { x: 1.6, d: -5.2 }, X: { x: -18, d: -0.75 }, H: { x: -10, d: -1.3 }, S: { x: 10, d: -1.3 }, Z: { x: 18, d: -1.3 } } },
  trips: { label: 'Gun Trips', qb: { x: 0, d: -5 }, skill: { RB: { x: -1.6, d: -5.2 }, X: { x: -18, d: -0.75 }, Y: { x: 4.3, d: -1.55 }, S: { x: 11, d: -1.3 }, Z: { x: 18, d: -0.75 } } },
  pistol: { label: 'Pistol', qb: { x: 0, d: -4 }, skill: { RB: { x: 0, d: -7 }, X: { x: -17, d: -0.75 }, Y: { x: 4.3, d: -1.55 }, S: { x: 10, d: -1.3 }, Z: { x: 17, d: -0.75 } } },
  heavy: { label: 'Pistol Heavy', qb: { x: 0, d: -4 }, skill: { RB: { x: 0, d: -7 }, X: { x: -15, d: -0.75 }, Y: { x: 4.3, d: -1.55 }, Y2: { x: -4.3, d: -1.55 }, Z: { x: 15, d: -0.75 } } },
  iform: { label: 'I-Form Pro', qb: { x: 0, d: -2 }, skill: { FB: { x: 0, d: -4.6 }, RB: { x: 0, d: -7 }, X: { x: -17, d: -0.75 }, Y: { x: 4.3, d: -1.55 }, Z: { x: 15, d: -1.3 } } },
  single: { label: 'Singleback', qb: { x: 0, d: -2 }, skill: { RB: { x: 0, d: -6.2 }, X: { x: -17, d: -0.75 }, H: { x: -9, d: -1.3 }, Y: { x: 4.3, d: -1.55 }, Z: { x: 16, d: -1.3 } } },
  empty: { label: 'Gun Empty', qb: { x: 0, d: -5 }, skill: { X: { x: -18, d: -0.75 }, H: { x: -10, d: -1.3 }, Y: { x: -4.3, d: -1.55 }, S: { x: 10, d: -1.3 }, Z: { x: 18, d: -0.75 } } },
  bunch: { label: 'Gun Bunch', qb: { x: 0, d: -5 }, skill: { RB: { x: -1.6, d: -5.2 }, X: { x: -18, d: -0.75 }, H: { x: 9, d: -1.9 }, Z: { x: 10.5, d: -0.75 }, S: { x: 12, d: -1.9 } } },
};

// ---------- Playbook ----------
// type: pass | pa (play action) | run (handoff) | qbrun | option | punt | fg
export const PLAYS = [
  { id: 'verts', name: 'Four Verticals', cat: 'Deep', type: 'pass', form: 'spread', routes: { X: 'go', H: 'seam', S: 'seam', Z: 'go', RB: 'check' } },
  { id: 'slants', name: 'Slant Flood', cat: 'Quick', type: 'pass', form: 'spread', routes: { X: 'slant', H: 'flat', S: 'drag', Z: 'slant', RB: 'block' } },
  { id: 'mesh', name: 'Mesh Wheel', cat: 'Quick', type: 'pass', form: 'trips', routes: { X: 'drag', Y: 'drag', S: 'corner', Z: 'hitch', RB: 'wheel' } },
  { id: 'smash', name: 'Smash', cat: 'Medium', type: 'pass', form: 'spread', routes: { X: 'hitch', H: 'corner', S: 'corner', Z: 'hitch', RB: 'check' } },
  { id: 'curlflat', name: 'Curl Flat', cat: 'Medium', type: 'pass', form: 'trips', routes: { X: 'curl', Y: 'seam', S: 'flat', Z: 'curl', RB: 'block' } },
  { id: 'dagger', name: 'Dagger', cat: 'Medium', type: 'pass', form: 'trips', routes: { X: 'post', Y: 'block', S: 'seam', Z: 'dig', RB: 'check' } },
  { id: 'outs', name: 'Double Outs', cat: 'Quick', type: 'pass', form: 'spread', routes: { X: 'out', H: 'hitch', S: 'hitch', Z: 'out', RB: 'check' } },
  { id: 'ycross', name: 'Y-Cross', cat: 'Deep', type: 'pass', form: 'pistol', routes: { X: 'go', Y: 'cross', S: 'drag', Z: 'comeback', RB: 'block' } },
  { id: 'papost', name: 'PA Deep Post', cat: 'Play Action', type: 'pa', form: 'pistol', routes: { X: 'post', Y: 'flat', S: 'dig', Z: 'go', RB: 'block' } },
  { id: 'paboot', name: 'PA Boot Corner', cat: 'Play Action', type: 'pa', form: 'heavy', routes: { X: 'drag', Y: 'corner', Y2: 'flat', Z: 'go', RB: 'block' } },
  { id: 'screen', name: 'HB Screen', cat: 'Quick', type: 'pass', form: 'spread', routes: { X: 'go', H: 'go', S: 'go', Z: 'go', RB: 'screen' }, screen: true },
  { id: 'hail', name: 'Hail Mary', cat: 'Deep', type: 'pass', form: 'spread', routes: { X: 'go', H: 'post', S: 'post', Z: 'go', RB: 'block' } },
  { id: 'dive', name: 'HB Dive', cat: 'Run', type: 'run', form: 'pistol', run: { path: [[0.8, 0], [0.8, 4], [0.5, 40]] }, routes: { X: 'block', Y: 'block', S: 'block', Z: 'block' } },
  { id: 'stretch', name: 'Outside Zone', cat: 'Run', type: 'run', form: 'heavy', run: { path: [[4, -0.5], [8, 1], [9, 6], [9, 40]] }, routes: { X: 'block', Y: 'block', Y2: 'block', Z: 'block' } },
  { id: 'counter', name: 'HB Counter', cat: 'Run', type: 'run', form: 'pistol', run: { path: [[1, -0.5], [-3, 1], [-3.5, 5], [-3, 40]] }, routes: { X: 'block', Y: 'block', S: 'block', Z: 'block' } },
  { id: 'draw', name: 'QB Draw', cat: 'Run', type: 'qbrun', form: 'spread', routes: { X: 'go', H: 'go', S: 'go', Z: 'go', RB: 'block' } },
  { id: 'option', name: 'Read Option', cat: 'Run', type: 'option', form: 'pistol', run: { path: [[1.5, -1], [1.5, 3], [1, 40]] }, routes: { X: 'block', Y: 'block', S: 'block', Z: 'block' } },
  { id: 'sneak', name: 'QB Sneak', cat: 'Run', type: 'qbrun', form: 'heavy', sneak: true, routes: { X: 'block', Y: 'block', Y2: 'block', Z: 'block', RB: 'block' } },
  // --- more of the book ---
  { id: 'stick', name: 'Stick', cat: 'Quick', type: 'pass', form: 'trips', routes: { X: 'fade', Y: 'stick', S: 'flat', Z: 'go', RB: 'check' } },
  { id: 'bubble', name: 'Bubble Screen', cat: 'Quick', type: 'pass', form: 'trips', routes: { X: 'go', Y: 'block', S: 'bubble', Z: 'block', RB: 'block' } },
  { id: 'qouts', name: 'Quick Outs', cat: 'Quick', type: 'pass', form: 'spread', routes: { X: 'qout', H: 'stick', S: 'stick', Z: 'qout', RB: 'check' } },
  { id: 'eslants', name: 'Empty Slants', cat: 'Quick', type: 'pass', form: 'empty', routes: { X: 'slant', H: 'stick', Y: 'seam', S: 'stick', Z: 'slant' } },
  { id: 'spacing', name: 'Spacing', cat: 'Quick', type: 'pass', form: 'bunch', routes: { X: 'hitch', H: 'flat', Z: 'sit', S: 'qout', RB: 'swing' } },
  { id: 'flood', name: 'Flood', cat: 'Medium', type: 'pass', form: 'trips', routes: { X: 'dig', Y: 'out', S: 'flat', Z: 'go', RB: 'check' } },
  { id: 'levels', name: 'Levels', cat: 'Medium', type: 'pass', form: 'spread', routes: { X: 'dig', H: 'in', S: 'seam', Z: 'hitch', RB: 'check' } },
  { id: 'drive', name: 'Drive', cat: 'Medium', type: 'pass', form: 'single', routes: { X: 'go', H: 'drag', Y: 'dig', Z: 'curl', RB: 'check' } },
  { id: 'texas', name: 'HB Texas', cat: 'Medium', type: 'pass', form: 'iform', routes: { X: 'dig', Y: 'seam', Z: 'go', FB: 'flat', RB: 'angle' } },
  { id: 'bcorner', name: 'Bunch Corner', cat: 'Medium', type: 'pass', form: 'bunch', routes: { X: 'dig', H: 'flat', Z: 'corner', S: 'drag', RB: 'check' } },
  { id: 'deepout', name: 'Deep Outs', cat: 'Medium', type: 'pass', form: 'single', routes: { X: 'deepout', H: 'drag', Y: 'seam', Z: 'deepout', RB: 'block' } },
  { id: 'sluggo', name: 'Slant & Go', cat: 'Deep', type: 'pass', form: 'spread', routes: { X: 'sluggo', H: 'drag', S: 'seam', Z: 'sluggo', RB: 'block' } },
  { id: 'postcorner', name: 'Post Corner', cat: 'Deep', type: 'pass', form: 'iform', routes: { X: 'post', Y: 'drag', Z: 'postcorner', FB: 'flat', RB: 'block' } },
  { id: 'everts', name: 'Empty Verticals', cat: 'Deep', type: 'pass', form: 'empty', routes: { X: 'go', H: 'seam', Y: 'drag', S: 'seam', Z: 'go' } },
  { id: 'bwheel', name: 'Bunch Wheel', cat: 'Deep', type: 'pass', form: 'bunch', routes: { X: 'post', H: 'wheel', Z: 'go', S: 'in', RB: 'block' } },
  { id: 'pacross', name: 'PA Crossers', cat: 'Play Action', type: 'pa', form: 'iform', routes: { X: 'cross', Y: 'drag', Z: 'go', FB: 'flat', RB: 'block' } },
  { id: 'paslant', name: 'PA Slants', cat: 'Play Action', type: 'pa', form: 'single', routes: { X: 'slant', H: 'drag', Y: 'seam', Z: 'slant', RB: 'block' } },
  { id: 'pafade', name: 'PA Fade', cat: 'Play Action', type: 'pa', form: 'iform', routes: { X: 'fade', Y: 'corner', Z: 'post', FB: 'flat', RB: 'block' } },
  { id: 'pashot', name: 'PA Deep Shot', cat: 'Play Action', type: 'pa', form: 'single', routes: { X: 'go', H: 'post', Y: 'deepout', Z: 'go', RB: 'block' } },
  { id: 'power', name: 'HB Power', cat: 'Run', type: 'run', form: 'iform', run: { path: [[1, -0.5], [2.6, 1], [3, 5], [3, 40]] }, routes: { X: 'block', Y: 'block', Z: 'block', FB: 'block' } },
  { id: 'toss', name: 'HB Toss', cat: 'Run', type: 'run', form: 'iform', run: { path: [[5, -1.5], [10, 0], [11, 6], [11, 40]] }, routes: { X: 'block', Y: 'block', Z: 'block', FB: 'block' } },
  { id: 'iso', name: 'HB Iso', cat: 'Run', type: 'run', form: 'iform', run: { path: [[0.4, -0.5], [0.7, 4], [0.5, 40]] }, routes: { X: 'block', Y: 'block', Z: 'block', FB: 'block' } },
  { id: 'izone', name: 'Inside Zone', cat: 'Run', type: 'run', form: 'single', run: { path: [[1.5, -0.5], [2, 4], [1, 40]] }, routes: { X: 'block', H: 'block', Y: 'block', Z: 'block' } },
  { id: 'trap', name: 'HB Trap', cat: 'Run', type: 'run', form: 'single', run: { path: [[-0.5, -0.5], [-1, 4], [-1, 40]] }, routes: { X: 'block', H: 'block', Y: 'block', Z: 'block' } },
  { id: 'edraw', name: 'Empty QB Draw', cat: 'Run', type: 'qbrun', form: 'empty', routes: { X: 'go', H: 'go', Y: 'block', S: 'go', Z: 'go' } },
  { id: 'punt', name: 'Punt', cat: 'Special', type: 'punt', form: 'spread', routes: {} },
  { id: 'fg', name: 'Field Goal', cat: 'Special', type: 'fg', form: 'spread', routes: {} },
];
export const PLAY_CATS = ['Quick', 'Medium', 'Deep', 'Play Action', 'Run', 'Special'];

// ---------- Defense ----------
export const COVERAGES = ['cover1', 'cover2', 'cover3', 'blitz', 'cover4'];
export const COVERAGE_LABEL = { cover1: 'Cover 1 Man', cover2: 'Cover 2', cover3: 'Cover 3', blitz: 'Zero Blitz', cover4: 'Quarters' };

export const DIFFICULTY = {
  rookie: { label: 'Rookie', defSpeed: 0.84, react: 0.45, shed: 4.6, intMul: 0.35, catchMul: 1.08, tackleMul: 0.75, sim: -10 },
  pro: { label: 'Pro', defSpeed: 0.92, react: 0.3, shed: 3.7, intMul: 0.7, catchMul: 1.0, tackleMul: 0.9, sim: -5 },
  allpro: { label: 'All-Pro', defSpeed: 0.98, react: 0.2, shed: 3.1, intMul: 1.0, catchMul: 0.95, tackleMul: 1.0, sim: -1 },
  legend: { label: 'Legend', defSpeed: 1.04, react: 0.12, shed: 2.6, intMul: 1.3, catchMul: 0.9, tackleMul: 1.12, sim: 4 },
};

export const QUARTER_OPTIONS = [2, 3, 5, 8]; // real minutes per 15:00 quarter
export const WEATHER = ['night', 'day', 'snow', 'rain', 'sunset'];
// Play Now: who you play when they have the ball ('off' = their drives are simulated)
export const DEF_SLOTS = ['MLB', 'CB1', 'FS'];
export const DEF_PLAY = ['off', 'MLB', 'CB1', 'FS'];
export const DEF_PLAY_LABEL = { off: 'OFFENSE ONLY', MLB: 'BOTH · LINEBACKER', CB1: 'BOTH · CORNERBACK', FS: 'BOTH · SAFETY' };
export const WEATHER_LABEL = { night: 'Night Game', day: 'Day Game', snow: 'Snow Game', rain: 'Rain Game', sunset: 'Sunset' };
