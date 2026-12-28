// Every snap gets a grade, like a coach going over the film: what you did on that play, for your
// job, whether or not the ball came your way. A play where you did your job and nothing happened
// is a C+; you climb with plays that win the down and drop with the ones that lose it.
//
// gradeSnap(f) takes the facts play.js gathers (Play.gradeFacts) and returns
// { score 0-100, letter 'A+'..'F', why: the reason that mattered most, color }.

const LETTERS = [[97, 'A+'], [93, 'A'], [90, 'A-'], [87, 'B+'], [83, 'B'], [80, 'B-'], [77, 'C+'], [73, 'C'], [70, 'C-'], [67, 'D+'], [63, 'D'], [60, 'D-'], [0, 'F']];
export function letter(score) { for (const [n, l] of LETTERS) if (score >= n) return l; return 'F'; }
export function gradeColor(score) {
  return score >= 90 ? '#38d996' : score >= 80 ? '#9be15d' : score >= 70 ? '#ffd400' : score >= 60 ? '#ff9f43' : '#ff5d5d';
}
// The game's grade from its snaps (the letter buckets Road to Glory uses for coach trust).
export function gameBucket(avg) { return avg >= 94 ? 'A+' : avg >= 87 ? 'A' : avg >= 80 ? 'B' : avg >= 72 ? 'C' : 'D'; }

const BASE = 77;

// The whole game, from the sum of its snap grades and how many there were. A plain average buries
// an 8-catch, 200-yard night under forty quiet snaps, so it's graded like film: quiet snaps keep
// you level, the plays that won or lost downs move you, and a long game counts each one a bit less.
export function filmScore(sum, n) {
  if (!n) return null;
  return Math.max(40, Math.min(100, BASE + (sum - BASE * n) / Math.sqrt(Math.max(4, n))));
}

export function gradeSnap(f) {
  let s = BASE;
  const why = [];
  const add = (d, text) => { s += d; why.push({ d, text }); };
  const g = f.gained || 0;

  if (f.def) defense(f, g, add);
  else if (f.role === 'QB') quarterback(f, g, add);
  else receiverOrBack(f, g, add);

  if (f.penalty) add(-20, f.penalty);
  s = Math.max(35, Math.min(100, Math.round(s)));
  // the reason shown: the biggest swing, good or bad
  why.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  return { score: s, letter: letter(s), why: why.length ? why[0].text : 'Did your job', color: gradeColor(s) };
}

function defense(f, g, add) {
  if (f.ints) add(f.type === 'pick6' ? 30 : 26, f.type === 'pick6' ? 'Pick six!' : 'Interception');
  if (f.sacks) add(24, 'Sack');
  if (f.ff) add(14, 'Forced a fumble');
  if (f.fr) add(10, 'Recovered the fumble');
  if (f.pbu) add(16, 'Broke up the pass');
  if (f.tkl && !f.sacks) {
    if (g < 0) add(20, 'Tackle for a loss');
    else if (g <= 3) add(14, 'Stopped him short');
    else if (g <= 8) add(8, 'Made the tackle');
    else add(4, 'Ran him down');
  }
  if (f.missed) add(-12 * Math.min(2, f.missed), f.wrapShook && f.missed === 1 ? 'He shook your tackle' : f.missed > 1 ? 'Missed tackles' : 'Missed tackle');
  const c = f.cover;
  if (c) {
    // the ball went to the man you had
    if (c.caught) {
      if (c.blitzed) add(c.td ? -24 : -16, c.zone ? 'Left your zone to blitz' : 'Blitzed and left your man open');
      else if (c.td) add(-24, c.zone ? 'Touchdown in your zone' : 'Gave up the touchdown');
      else if (c.sep > 3) add(-16, c.zone ? 'Wide open in your zone' : 'Your man was wide open');
      else if (c.sep > 1.6) add(-9, c.zone ? 'Caught in your zone' : 'Caught on you');
      else add(-2, 'Tight coverage, he made the catch');
    } else if (!f.pbu && !f.ints) add(c.sep < 1.6 ? 9 : 3, c.sep < 1.6 ? 'Blanket coverage' : 'Incomplete on your man');
  } else if (f.thrown && f.manSep != null) {
    // thrown somewhere else: how tight you were on your man when the ball came out
    if (f.manSep < 1.6) add(5, 'Locked down your man');
    else if (f.manSep > 4.5 && !f.blitz) add(-6, 'Your man got loose');
  }
  if (f.pressure && !f.sacks) add(8, 'Got pressure on the QB');
  if (f.shed && !f.sacks && !f.tkl) add(4, 'Beat the block');
  if (f.runPast) add(-10, 'The run got past you');
  // nothing of yours on the play: the down as a whole
  if (!f.tkl && !f.sacks && !f.ints && !f.pbu && !c && !f.missed) {
    if (f.type === 'td') add(-5, 'Touchdown against');
    else if (g >= 15) add(-4, 'Big play against');
    else if (g <= 2 || f.type === 'incomplete') add(1, 'Did your job, the defense held');
  }
}

function quarterback(f, g, add) {
  if (f.type === 'sack') return add(-12, 'Took the sack');
  if (f.ints) return add(-28, 'Threw an interception');
  if (f.comp) {
    add(6 + Math.min(14, g * 0.5), g >= 20 ? 'Big completion' : 'Completed it');
    if (f.type === 'td') add(14, 'Touchdown pass');
    return;
  }
  if (f.att) return add(f.throwaway ? 0 : -5, f.throwaway ? 'Threw it away' : 'Incomplete');
  carry(f, g, add);
}

function carry(f, g, add) {
  if (f.fumbleLost) return add(-30, 'Fumbled it away');
  if (g >= 15) add(22, 'Big run');
  else if (g >= 8) add(14, 'Chunk run');
  else if (g >= 4) add(7, 'Good gain');
  else if (g >= 1) add(0, 'Short gain');
  else add(-9, 'Stuffed');
  if (f.type === 'td') add(14, 'Touchdown');
  if (f.evades) add(4 * Math.min(3, f.evades), f.evades > 1 ? 'Made people miss' : 'Made a man miss');
}

function receiverOrBack(f, g, add) {
  // at the line against press, and at the top of the route
  if (f.release === 'won') add(4, 'Won your release');
  else if (f.release === 'jammed' && f.pass) add(-4, 'Jammed at the line');
  if (f.bit) add(3, 'Made him bite');
  if (f.carried) return carry(f, g, add);
  if (f.targeted) {
    if (f.caught) {
      if (f.fumbleLost) return add(-30, 'Fumbled it away');
      add(10 + Math.min(12, g * 0.45), g >= 20 ? 'Big catch' : 'Made the catch');
      if (f.type === 'td') add(14, 'Touchdown catch');
      if (f.evades) add(4 * Math.min(3, f.evades), 'Made people miss');
    } else if (f.drop) add(-16, 'Dropped it');
    else if (f.int) add(-6, 'Picked off going your way');
    else add(f.sepAtThrow != null && f.sepAtThrow < 1.2 ? -3 : 0, f.sepAtThrow != null && f.sepAtThrow < 1.2 ? 'Covered when it came' : 'Not a catchable ball');
    return;
  }
  if (f.thrown && f.sepAtThrow != null) {
    // the ball went somewhere else: were you open?
    if (f.sepAtThrow >= 3) add(6, 'Got open');
    else if (f.sepAtThrow < 1) add(-4, 'Blanketed');
  } else if (f.runPlay && g >= 8) add(4, 'Blocked for a big run');
  if (f.type === 'td' && !f.targeted) add(3, 'Touchdown drive');
}
