// The other team is watching you. After a few snaps they notice your habits and take them away:
//   you blitz a lot          -> the back stays in to block, the QB gets it out hot, quick passes and screens
//   you crash downhill early -> play action and shots over your head
//   you're their problem on offense (catching everything / running wild)
//                            -> a safety rolls over the top of you / an extra man in the box
// The match shows a short scouting note before the snap the first times a read kicks in, so you
// know why the game just changed on you.

const WINDOW = 10;

export class Scout {
  constructor() {
    this.def = []; // your recent defensive snaps: { pass, blitz, early }
    this.off = []; // your recent offensive snaps: { targeted, caught, carried, gained }
    this.told = {};
  }

  // after each snap, from the play's grade facts
  note(f) {
    if (!f) return;
    if (f.def) push(this.def, { pass: !!f.pass, blitz: !!f.blitz, early: !!f.early });
    else push(this.off, { targeted: !!f.targeted, caught: !!f.caught, carried: !!f.carried, gained: f.gained || 0, release: f.release || null });
  }

  // How the offense plays you this snap.
  offenseRead() {
    const D = this.def, n = D.length;
    const blitzes = D.filter((x) => x.blitz).length;
    const early = D.filter((x) => x.early && !x.blitz).length;
    return {
      // two straight, or a habit of it
      blitzWatch: (n >= 2 && D[n - 1].blitz && D[n - 2].blitz) || (n >= 4 && blitzes / n >= 0.4),
      attackAggressive: n >= 4 && early / n >= 0.45,
    };
  }

  // How the defense plays you this snap.
  defenseRead() {
    const O = this.off.slice(-6);
    const catches = O.filter((x) => x.caught), runs = O.filter((x) => x.carried);
    const recYds = catches.reduce((s, x) => s + x.gained, 0), rushYds = runs.reduce((s, x) => s + x.gained, 0);
    // press: they jam you more if it works, and play off you if you keep beating it
    const won = O.filter((x) => x.release === 'won').length, jammed = O.filter((x) => x.release === 'jammed').length;
    const pressMore = jammed >= 2 && jammed > won;
    return {
      rollTo: catches.length >= 3 || (catches.length >= 2 && recYds >= 30),
      stackBox: (runs.length >= 3 && rushYds / runs.length >= 5) || rushYds >= 35,
      pressMore,
      pressAdj: pressMore ? 0.3 : won >= 3 && won > jammed * 2 ? -0.2 : 0,
    };
  }

  // A note to show before the snap: the first two times a read kicks in, then now and then.
  // Returns { title, sub } or null.
  noteFor(read, rnd = Math.random) {
    const msgs = {
      blitzWatch: ['THEY SEE YOUR BLITZ COMING', 'Back stays in to block, quick throws'],
      attackAggressive: ['THEY\'RE BAITING YOU', 'You\'ve been flying downhill: watch play action'],
      rollTo: ['THEY\'RE ROLLING COVERAGE TO YOU', 'A safety is over the top: someone else is open'],
      stackBox: ['EIGHT IN THE BOX', 'They\'re selling out to stop you'],
      pressMore: ['THEY\'RE PRESSING YOU', 'Jab one way and go the other, or swim over him'],
    };
    for (const k of Object.keys(msgs)) {
      if (!read[k]) continue;
      const t = this.told[k] = (this.told[k] || 0) + 1;
      if (t <= 2 || rnd() < 0.12) return { key: k, title: msgs[k][0], sub: msgs[k][1] };
    }
    return null;
  }
}

function push(list, x) { list.push(x); if (list.length > WINDOW) list.shift(); }
