// The six high schools of a Road to Glory career, from the user's team cards (01 to 06 of 24).
// Every name, town nickname, mascot and tradition here belongs to this game. The apparel makers
// are the game's own (APEXA, VOLTRIX, TALONIX: data.js BRANDS), never real brands.
//
// Per team:
//   primary / secondary / tertiary  the card's three colours
//   helmet, pants                   fallbacks for older code
//   uniform (home) and road         uniforms (see uniformColors in data.js)
//   logo                            the card's logos, cut out of the card: mascot (midfield, menus) and
//                                   helmet (the helmet decal); files in assets/logos (js/core/logos.js)
//   mascot, town, venue             who, where, the field
//   traditions                      entry, 3rd down, touchdown (played during home games)
//   players                         the impact players on the card (they wear these numbers)
//   playbook                        offense and defense styles: plays and coverages they lean on
//
// brand: index in BRANDS (1 APEXA, 2 VOLTRIX, 4 TALONIX)

const WHITE = 0xf6f6f3;

export const HS_TEAMS = [
  {
    id: 'CBC', city: 'Copper Bend', name: 'Cougars', town: 'Waxahachie', state: 'TX', hs: true,
    primary: 0x781e2d, secondary: 0xe8a82b, tertiary: 0xbfc1c4, helmet: 0xd9a730, pants: 0xbfc1c4,
    stadium: 'Bend Field', off: 72, def: 69, brand: 2,
    // home: maroon; road: the master model's own white mesh jersey with maroon and gold
    uniform: { jersey: 0x781e2d, trim: 0xe8a82b, trim2: 0xf4f4f4, pants: 0xc4c6c9, socks: 0x781e2d, helmet: 0xd9a730, facemask: 0x6e1e28,
      numFill: 0xf6f6f3, numLine: 0xe8a82b, helmetStripe: false, visorTint: 0xd6b3f3, gloves: 0xf2f2f2 },
    road: { native: true, jersey: 0xfdfdfd, trim: 0x781e2d, trim2: 0xe8a82b, pants: 0xdedede, socks: 0xf4f4f4, helmet: 0xd9a730, facemask: 0x6e1e28,
      numFill: 0x781e2d, numLine: 0xe8a82b, helmetStripe: false, visorTint: 0xd6b3f3, wordmark: 'COUGARS', gloves: 0xf2f2f2 },
    logo: { mascot: 'CBC-mascot.webp', helmet: 'CBC-helmet.webp' },
    mascot: { name: 'Scout', what: 'cougar' },
    venue: { seats: 2400, note: 'natural grass' },
    traditions: { entry: 'Seniors slap the dented gate', third: 'Two stomps on the bleachers', td: 'Pickup headlights flash' },
    players: [
      { num: 1, pos: 'QB', first: 'Jace', last: 'Mercer', trait: 'Bootlegs' },
      { num: 21, pos: 'RB', first: 'Eli', last: 'Moss', trait: 'Jump cuts' },
      { num: 4, pos: 'CB', first: 'Ty', last: 'Bell', trait: 'Mirror press' },
    ],
    playbook: { off: 'Pistol Counter', plays: ['counter', 'dive', 'option', 'papost', 'ycross', 'counter'], def: '4-2-5 Quarters', cov: { cover4: 2.2, cover2: 0.8 } },
  },
  {
    id: 'RRO', city: 'Rockwall Ridge', name: 'Outlaws', town: 'Rockwall', state: 'TX', hs: true,
    primary: 0x101c32, secondary: 0xb56840, tertiary: 0xf3e7ce, helmet: 0x101c32, pants: 0x101c32,
    stadium: 'Ridge Field', off: 68, def: 73, brand: 1,
    uniform: { jersey: 0x101c32, trim: 0xb56840, trim2: 0xf3e7ce, pants: 0x101c32, socks: 0x101c32, helmet: 0x101c32, facemask: 0xb56840,
      numFill: 0xf3e7ce, numLine: 0xb56840, helmetStripe: true, wordmark: 'OUTLAWS', visor: false, gloves: 0xf2f2f2 },
    road: { jersey: WHITE, trim: 0x101c32, trim2: 0xb56840, pants: 0xf2f2f0, socks: 0xf4f4f4, helmet: 0x101c32, facemask: 0xb56840,
      numFill: 0x101c32, numLine: 0xb56840, helmetStripe: true, wordmark: 'OUTLAWS', visor: false, gloves: 0xf2f2f2 },
    logo: { mascot: 'RRO-mascot.webp', helmet: 'RRO-helmet.webp' },
    mascot: { name: 'Bandit', what: 'the masked cowboy' },
    venue: { seats: 1850, feature: 'lake', note: 'small metal bleachers, distant lake' },
    traditions: { entry: 'Captains push open the saloon gates', third: 'Stomp boot heels twice', td: 'Fans wave copper bandanas' },
    players: [
      { num: 32, pos: 'FB', first: 'Luis', last: 'Vega', trait: 'Traps' },
      { num: 8, pos: 'TE', first: 'Beau', last: 'Kent', trait: 'Seals' },
      { num: 52, pos: 'LB', first: 'Omar', last: 'Tate', trait: 'Gap fills' },
    ],
    playbook: { off: 'Wing T', plays: ['trap', 'power', 'toss', 'paboot', 'stretch', 'iso'], def: '5-3 Slant', cov: { blitz: 1.8, cover1: 1.4, cover4: 0.5 } },
  },
  {
    id: 'CSK', city: 'Creekside', name: 'Skimmers', town: 'San Marcos', state: 'TX', hs: true,
    primary: 0x005658, secondary: 0xefff79, tertiary: 0x83daca, helmet: 0xf4f6f5, pants: 0x005658,
    stadium: 'Minnow Bank', off: 71, def: 66, brand: 4,
    uniform: { jersey: 0x005658, trim: 0xefff79, trim2: 0x83daca, pants: 0x005658, socks: 0x005658, helmet: 0xf4f6f5, facemask: 0x005658,
      numFill: 0xf6f6f3, numLine: 0xd8ec4a, helmetStripe: false, wordmark: 'CREEKSIDE', visor: false, gloves: 0x005658 },
    road: { jersey: WHITE, trim: 0x005658, trim2: 0xefff79, pants: 0x005658, socks: 0xf4f4f4, helmet: 0xf4f6f5, facemask: 0x005658,
      numFill: 0x005658, numLine: 0xd8ec4a, helmetStripe: false, wordmark: 'CREEKSIDE', visor: false, gloves: 0x005658 },
    logo: { mascot: 'CSK-mascot.webp', helmet: 'CSK-helmet.webp' },
    mascot: { name: 'Skip', what: 'the pond bird' },
    venue: { seats: 1250, rows: 6, feature: 'pond', note: 'reed pond, six rows of plank seats' },
    traditions: { entry: 'The band walks the creek footbridge', third: 'Chant SKIM LOW', td: 'Kids lift hand-painted fish signs' },
    players: [
      { num: 11, pos: 'WR', first: 'Asa', last: 'Boyd', trait: 'Jet motion' },
      { num: 2, pos: 'QB', first: 'Nico', last: 'Tran', trait: 'Sprint outs' },
      { num: 9, pos: 'S', first: 'Leon', last: 'Pace', trait: 'Range' },
    ],
    playbook: { off: 'Jet Sweep', plays: ['toss', 'stretch', 'bubble', 'screen', 'paboot', 'toss'], def: '3-3 Stack', cov: { cover3: 1.8, blitz: 1.2 } },
  },
  {
    id: 'WMD', city: 'West Mesa', name: 'Dust Devils', town: 'Amarillo', state: 'TX', hs: true,
    primary: 0x54265a, secondary: 0xf59769, tertiary: 0xdbc5ab, helmet: 0xdbc5ab, pants: 0xf59769,
    stadium: 'Chalk Pit', off: 74, def: 65, brand: 2,
    uniform: { jersey: 0x54265a, trim: 0xf59769, trim2: 0xdbc5ab, pants: 0xf59769, socks: 0x54265a, helmet: 0xdbc5ab, facemask: 0x54265a,
      numFill: 0xf6f6f3, numLine: 0xf59769, helmetStripe: false, wordmark: 'WEST MESA', visorTint: 0xb67ad8, gloves: 0xf2f2f2 },
    road: { jersey: WHITE, trim: 0x54265a, trim2: 0xf59769, pants: 0x54265a, socks: 0xf4f4f4, helmet: 0xdbc5ab, facemask: 0x54265a,
      numFill: 0x54265a, numLine: 0xf59769, helmetStripe: false, wordmark: 'WEST MESA', visorTint: 0xb67ad8, gloves: 0xf2f2f2 },
    logo: { mascot: 'WMD-mascot.webp', helmet: 'WMD-helmet.webp' },
    mascot: { name: 'Gus', what: 'the twister' },
    venue: { seats: 3100, feature: 'chalk', note: 'limestone cut' },
    traditions: { entry: 'Players burst through a split bedsheet', third: 'Point down in spirals', td: 'Fans spin peach bandanas' },
    players: [
      { num: 7, pos: 'QB', first: 'Ben', last: 'Ives', trait: 'Fades' },
      { num: 13, pos: 'WR', first: 'Dre', last: 'Snow', trait: 'Toe taps' },
      { num: 55, pos: 'DE', first: 'Clay', last: 'Knox', trait: 'Rip moves' },
    ],
    playbook: { off: 'Air Raid', plays: ['verts', 'mesh', 'slants', 'smash', 'everts', 'eslants', 'levels', 'stick'], def: '4-3 Under', cov: { cover3: 1.6, cover1: 1.2 } },
  },
  {
    id: 'ETG', city: 'East Travis', name: 'Grackles', town: 'Austin', state: 'TX', hs: true,
    primary: 0x172039, secondary: 0x8c95ff, tertiary: 0x76e2bb, helmet: 0x172039, pants: 0xf2f2f2,
    stadium: 'Rooftop Field', off: 66, def: 70, brand: 1,
    uniform: { jersey: 0x172039, trim: 0x8c95ff, trim2: 0x76e2bb, pants: 0xf2f2f0, socks: 0x172039, helmet: 0x172039, facemask: 0x8c95ff,
      numFill: 0xf6f6f3, numLine: 0x8c95ff, helmetStripe: false, wordmark: 'EAST TRAVIS', visor: false, gloves: 0x1c2648 },
    road: { jersey: WHITE, trim: 0x172039, trim2: 0x8c95ff, pants: 0x172039, socks: 0xf4f4f4, helmet: 0x172039, facemask: 0x8c95ff,
      numFill: 0x172039, numLine: 0x8c95ff, helmetStripe: false, wordmark: 'EAST TRAVIS', visor: false, gloves: 0x1c2648 },
    logo: { mascot: 'ETG-mascot.webp', helmet: 'ETG-helmet.webp' },
    mascot: { name: 'Penny', what: 'the grackle' },
    venue: { seats: 950, feature: 'awning', note: 'farm fence, tin awning over midfield' },
    traditions: { entry: 'Students perch on the low wall', third: 'Clap three quick beats', td: 'Families drum on the awning posts' },
    players: [
      { num: 5, pos: 'RB', first: 'Micah', last: 'Reed', trait: 'Direct snaps' },
      { num: 64, pos: 'G', first: 'Wes', last: 'Pike', trait: 'Pulls' },
      { num: 20, pos: 'CB', first: 'Ian', last: 'Cruz', trait: 'Trail coverage' },
    ],
    playbook: { off: 'Single Wing', plays: ['power', 'iso', 'counter', 'trap', 'draw', 'power'], def: '6-2 Front', cov: { cover1: 1.8, blitz: 1.4, cover4: 0.4 } },
  },
  {
    id: 'MCS', city: 'Mill Creek', name: 'Shuttles', town: 'Greenville', state: 'SC', hs: true,
    primary: 0x8c243f, secondary: 0x75dbf0, tertiary: 0xf3d9b5, helmet: 0x75dbf0, pants: 0x8c243f,
    stadium: 'Mill Green', off: 70, def: 70, brand: 4,
    uniform: { jersey: 0x8c243f, trim: 0x75dbf0, trim2: 0xf3d9b5, pants: 0x8c243f, socks: 0x8c243f, helmet: 0x75dbf0, facemask: 0x8c243f,
      numFill: 0xf6f6f3, numLine: 0x75dbf0, helmetStripe: false, wordmark: 'MILL CREEK', visor: false, gloves: 0xf2f2f2 },
    road: { jersey: WHITE, trim: 0x8c243f, trim2: 0x75dbf0, pants: 0x8c243f, socks: 0xf4f4f4, helmet: 0x75dbf0, facemask: 0x8c243f,
      numFill: 0x8c243f, numLine: 0x75dbf0, helmetStripe: false, wordmark: 'MILL CREEK', visor: false, gloves: 0xf2f2f2 },
    logo: { mascot: 'MCS-mascot.webp', helmet: 'MCS-helmet.webp' },
    mascot: { name: 'Bobbin', what: 'the mill mouse' },
    venue: { seats: 2200, feature: 'mill', note: 'brick mill wall, rented visitor stands' },
    traditions: { entry: 'Class flags join into a quilt', third: 'Pull scarves taut', td: 'The cheer squad unrolls another yard of fabric' },
    players: [
      { num: 3, pos: 'QB', first: 'Kai', last: 'Dean', trait: 'Option reads' },
      { num: 22, pos: 'RB', first: 'Sol', last: 'Diaz', trait: 'Pitch runs' },
      { num: 44, pos: 'LB', first: 'Zay', last: 'West', trait: 'Pursuit' },
    ],
    playbook: { off: 'Veer', plays: ['option', 'dive', 'counter', 'izone', 'option'], def: '4-4 Split', cov: { cover3: 1.5, cover1: 1.3 } },
  },
];

// The high schools that came before these six (saved careers may still name them)
export const OLD_HS = { MLB: 'CBC', CDR: 'RRO', PNH: 'CSK', RDC: 'WMD', WLB: 'ETG', STG: 'MCS', CPF: 'CBC', ELK: 'RRO', DRF: 'WMD', QRH: 'CSK', BRP: 'MCS', SYJ: 'ETG' };
