// Simulation for everything you don't play in first person: opponent drives,
// kicks, and the rest of the league's games in Season mode.
import { randomName } from '../core/names.js';
import { clamp } from '../core/util.js';

function gauss(mean, sd, rng = Math.random) {
  const u = 1 - rng(), v = rng();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function fgChance(distYd, kicker = 85) {
  const k = (kicker - 85) / 200;
  let p;
  if (distYd <= 30) p = 0.97; else if (distYd <= 40) p = 0.9; else if (distYd <= 50) p = 0.78;
  else if (distYd <= 55) p = 0.62; else if (distYd <= 60) p = 0.4; else if (distYd <= 64) p = 0.15; else p = 0.02;
  return clamp(p + k, 0, 0.995);
}

// Simulate one drive. startYard is from the OFFENSE's perspective (0 = own goal line).
// clockLeft: seconds left in the half. Returns a summary.
export function simDrive({ off, def, bonus = 0, startYard, clockLeft, rng = Math.random, names }) {
  let yard = startYard, down = 1, toGo = 10, plays = 0, time = 0;
  const qb = (names && names.qb) || randomName(), wr = (names && names.wr) || randomName(), rb = (names && names.rb) || randomName();
  const lines = [];
  let best = null;
  const edge = (off + bonus - def) / 6; // ~ -2..+2
  const end = (result, extra = {}) => ({ result, plays, yards: Math.round(yard - startYard), timeUsed: time, endYard: clamp(yard, 0, 100), lines, ...extra });
  while (true) {
    if (time >= clockLeft) return end('half');
    plays++;
    const playTime = rng() < 0.35 ? 8 : 36 + rng() * 8; // incompletions stop the clock
    time += playTime;
    // turnover?
    if (rng() < 0.016 - edge * 0.003) {
      const int = rng() < 0.6;
      lines.push(int ? `${qb} pass INTERCEPTED!` : `${rb} FUMBLES! Recovered by the defense.`);
      return end(int ? 'int' : 'fumble');
    }
    const pass = rng() < 0.58;
    let gain;
    if (rng() < 0.075 + edge * 0.01) gain = 15 + rng() * 40; // explosive play
    else if (pass && rng() < 0.33 - edge * 0.02) gain = 0;   // incomplete
    else if (!pass && rng() < 0.08) gain = -(1 + rng() * 4);
    else gain = gauss(pass ? 7 + edge : 4 + edge * 0.7, pass ? 5 : 3.5, rng);
    if (pass && rng() < 0.06) gain = -(5 + rng() * 6); // sack
    gain = Math.round(gain);
    yard += gain;
    if (!best || gain > best.gain) best = { gain, pass };
    if (yard >= 100) {
      lines.push(pass ? `${qb} finds ${wr} for a ${Math.round(gain)}-yard TOUCHDOWN!` : `${rb} breaks free, ${Math.round(gain)} yards to the house!`);
      return end('td', { pat: rng() < 0.95 });
    }
    if (yard <= 0) { lines.push(`${qb} sacked in the end zone. SAFETY!`); return end('safety'); }
    toGo -= gain;
    if (toGo <= 0) { down = 1; toGo = Math.min(10, 100 - yard); }
    else {
      down++;
      if (down === 4) {
        const fgDist = 100 - yard + 17;
        if (fgDist <= 56 && !(toGo <= 1 && yard > 60 && rng() < 0.35)) {
          time += 5; plays++;
          if (best && best.gain >= 15) lines.push(best.pass ? `Big play: ${qb} to ${wr} for ${best.gain} yards.` : `Big play: ${rb} rumbles for ${best.gain} yards.`);
          if (rng() < fgChance(fgDist)) { lines.push(`${fgDist}-yard field goal is GOOD.`); return end('fg', { fgDist }); }
          lines.push(`${fgDist}-yard field goal is NO GOOD!`); return end('missfg', { fgDist });
        }
        if (toGo <= 2 && yard >= 40 && rng() < 0.55) continue; // go for it
        time += 6; plays++;
        lines.push(`${off >= def ? 'Stalled' : 'Defense holds'}. They punt.`);
        return end('punt');
      }
      if (down > 4) { lines.push('Turnover on downs!'); return end('downs'); }
    }
  }
}

// Your punt: net yards and where the opponent starts (from THEIR perspective).
export function simPunt(yourYard, rng = Math.random) {
  const gross = clamp(Math.round(gauss(46, 6, rng)), 28, 68);
  const ret = Math.max(0, Math.round(gauss(7, 6, rng)));
  let land = yourYard + gross;
  if (land >= 100) return { gross, ret: 0, oppStart: 20, touchback: true };
  land = Math.min(99, land);
  const oppStart = clamp(100 - land + ret, 1, 99);
  return { gross, ret, oppStart, touchback: false };
}

// Score for one team in a simulated game.
function teamScore(off, def, rng) {
  const drives = 11;
  let pts = 0;
  for (let i = 0; i < drives; i++) {
    const r = rng();
    const pTD = clamp(0.2 + (off - def) * 0.012, 0.08, 0.42);
    const pFG = 0.16;
    if (r < pTD) pts += rng() < 0.95 ? 7 : 6;
    else if (r < pTD + pFG) pts += 3;
  }
  return pts;
}

export function simGame(a, b, rng = Math.random) {
  let sa = teamScore(a.off, b.def, rng) + 2, sb = teamScore(b.off, a.def, rng);
  if (sa === sb) { if (rng() < 0.5) sa += 3; else sb += 3; }
  return [sa, sb];
}
