// What the giant end-zone video boards show.
import { hex, shade, formatClock, ordinal, spotText } from '../core/util.js';

const DISPLAY = 'Impact, "Arial Black", "Arial Narrow", sans-serif';
const FONT = 'system-ui, Arial, sans-serif';

export function drawBoard(cv, s, time) {
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  g.fillStyle = '#05070b'; g.fillRect(0, 0, W, H);
  const home = s.home, away = s.away;
  // --- score bar ---
  const bar = 138;
  const half = (x, team, score, hasBall, label) => {
    const grad = g.createLinearGradient(x, 0, x, bar);
    grad.addColorStop(0, hex(team.primary)); grad.addColorStop(1, hex(shade(team.primary, 0.55)));
    g.fillStyle = grad; g.fillRect(x, 0, W * 0.38, bar);
    g.fillStyle = hex(team.secondary); g.fillRect(x, bar - 10, W * 0.38, 10);
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.textAlign = 'left';
    let fs = 52; g.font = `${fs}px ${DISPLAY}`;
    const maxW = W * 0.38 - 24 - 150; // leave room for the score
    while (g.measureText(team.name.toUpperCase()).width > maxW && fs > 26) { fs -= 3; g.font = `${fs}px ${DISPLAY}`; }
    g.fillText(team.name.toUpperCase(), x + 24, 50);
    g.font = `600 22px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.8)';
    g.fillText(label, x + 26, 98);
    g.font = `96px ${DISPLAY}`; g.textAlign = 'right'; g.fillStyle = '#fff';
    g.fillText(String(score), x + W * 0.38 - 22, 70);
    if (hasBall) { g.fillStyle = '#ffd400'; g.beginPath(); g.ellipse(x + W * 0.38 - 140, 70, 16, 10, 0, 0, Math.PI * 2); g.fill(); }
  };
  half(0, home, s.homeScore, s.poss === 'home', s.homeLabel || 'HOME');
  half(W * 0.62, away, s.awayScore, s.poss === 'away', s.awayLabel || 'AWAY');
  g.fillStyle = '#0c0f16'; g.fillRect(W * 0.38, 0, W * 0.24, bar);
  g.fillStyle = '#ffd400'; g.font = `44px ${DISPLAY}`; g.textAlign = 'center';
  g.fillText(s.quarterLabel || `${ordinal(s.quarter || 1)} QTR`, W / 2, 40);
  g.fillStyle = '#fff'; g.font = `72px ${DISPLAY}`;
  g.fillText(s.clockText || formatClock(s.clock || 0), W / 2, 98);

  // --- middle ---
  const midY = bar + 10, midH = H - bar - 70;
  if (s.message && s.message.text) {
    const flash = Math.floor(time * 6) % 2 === 0;
    g.fillStyle = flash ? (s.message.color || '#ff5a1f') : '#111';
    g.fillRect(0, midY, W, midH);
    g.fillStyle = flash ? '#fff' : (s.message.color || '#ff5a1f');
    let size = 150;
    g.font = `${size}px ${DISPLAY}`;
    while (g.measureText(s.message.text).width > W - 60 && size > 50) { size -= 8; g.font = `${size}px ${DISPLAY}`; }
    g.textAlign = 'center';
    g.fillText(s.message.text, W / 2, midY + midH / 2 - (s.message.sub ? 22 : 0));
    if (s.message.sub) { g.font = `600 40px ${FONT}`; g.fillText(s.message.sub, W / 2, midY + midH - 40); }
  } else if (s.player) {
    const p = s.player;
    g.fillStyle = hex(shade(home.primary, 0.35)); g.fillRect(0, midY, W, midH);
    g.fillStyle = hex(home.primary);
    g.font = `200px ${DISPLAY}`; g.textAlign = 'left';
    g.fillText(String(p.number), 40, midY + midH / 2 + 10);
    g.fillStyle = '#fff'; g.font = `70px ${DISPLAY}`;
    g.fillText(`${p.first} ${p.last}`.toUpperCase(), 300, midY + 60);
    g.font = `600 30px ${FONT}`; g.fillStyle = '#ffd9c7';
    g.fillText(s.playerLine || 'QUARTERBACK', 302, midY + 120);
    g.fillStyle = '#fff'; g.font = `600 34px ${FONT}`;
    g.fillText(s.statLine || '', 302, midY + 180);
  } else if (s.down) {
    g.fillStyle = '#0b0e15'; g.fillRect(0, midY, W, midH);
    g.textAlign = 'center'; g.fillStyle = '#fff';
    g.font = `120px ${DISPLAY}`;
    g.fillText(s.downText, W / 2, midY + 90);
    g.font = `600 40px ${FONT}`; g.fillStyle = '#9fb3d1';
    g.fillText(`BALL ON ${spotText(s.yardLine)}   ·   ${s.possName || ''}`, W / 2, midY + 180);
  } else {
    g.fillStyle = '#0b0e15'; g.fillRect(0, midY, W, midH);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `110px ${DISPLAY}`;
    g.fillText(s.idleText || 'GRIDIRON VR', W / 2, midY + midH / 2 - 10);
    g.font = `600 34px ${FONT}`; g.fillStyle = '#ffb38a';
    g.fillText(s.idleSub || 'STADIUM LEGENDS', W / 2, midY + midH / 2 + 70);
  }
  // decibel meter for MAKE SOME NOISE
  if (s.noise) {
    const n = 0.5 + 0.5 * Math.sin(time * 9) * Math.sin(time * 2.3);
    for (let i = 0; i < 20; i++) {
      g.fillStyle = i / 20 < n ? (i > 15 ? '#ff3b30' : i > 10 ? '#ffd400' : '#38d996') : '#1b2130';
      g.fillRect(W - 70, midY + midH - 18 - i * (midH / 21), 46, midH / 24);
    }
  }
  // --- ticker ---
  g.fillStyle = '#10141d'; g.fillRect(0, H - 60, W, 60);
  g.fillStyle = hex(home.primary); g.fillRect(0, H - 60, 12, 60);
  g.fillStyle = '#e8ecf3'; g.font = `600 30px ${FONT}`; g.textAlign = 'left';
  const tick = s.ticker || `ATTENDANCE: ${(s.attendance || 100000).toLocaleString('en-US')}  ·  ${home.stadium.toUpperCase()}  ·  PRO GRIDIRON LEAGUE`;
  const tw = g.measureText(tick).width + 120;
  const off = (time * 90) % tw;
  g.fillText(tick, 30 - off, H - 29);
  g.fillText(tick, 30 - off + tw, H - 29);
  // LED scanlines
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
}
