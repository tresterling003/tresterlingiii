// All menu screens, drawn as VR panels.
import { Panel, COLORS, FONT, DISPLAY, LOGO, THEME, roundRect, disp, plate, teamMark, stars, statBoxes, teamCss } from './panel.js';
import { drawLogo } from '../core/logos.js';
import { TEAMS, HS_TEAMS, teamById, teamName, ARCHETYPES, STATS, STAT_MIN, STAT_MAX, STAT_BUDGET, SKIN_TONES, GEAR_COLORS, FIRST_NAMES, LAST_NAMES,
  PLAYS, PLAY_CATS, FORMATIONS, ROUTES, OL_SLOTS, HOT_ROUTES, ROUTE_LABEL, DIFFICULTY, QUARTER_OPTIONS, WEATHER, WEATHER_LABEL, DEF_PLAY, DEF_PLAY_LABEL,
  BRANDS, VISORS, SLEEVE_ARMS, SLEEVE_ARMS_LABEL, WEAR, WEAR_LABEL, TATTOOS, GEAR_COLOR_NAMES,
  HAIR, HAIR_COLORS, BUILDS, HELMET_FINISH, FACEMASKS, EYE_BLACK, MOUTHPIECES, HEADWEAR, HEADWEAR_LABEL, BACK_PLATES, HAND_WARMERS,
  TOWELS, TOWEL_LABEL, ARM_BANDS, ARM_BAND_LABEL, GIRDLES, CLEAT_STYLES, CLEAT_ACCENTS, GLOVE_STYLES } from '../game/data.js';
import { hex, spotText, clamp } from '../core/util.js';
import { RTG_POS, RTG_ATTR_LABEL, RTG_ATTR_HELP, posInfo, overall, xpToNext, nextGame, statLine, DEPTH, TRUST_MAX, depthInfo, classLabel, goalValue, recruitStars, schoolsInterested } from '../game/rtg.js';
import { fmtHeight } from '../game/body.js';

// A gold star, filled when earned.
function goldStar(g, cx, cy, size, on) {
  g.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? size * 0.22 : size * 0.5; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath();
  if (on) { const gr = g.createLinearGradient(0, cy - size / 2, 0, cy + size / 2); gr.addColorStop(0, '#fff3a6'); gr.addColorStop(0.5, '#ffd400'); gr.addColorStop(1, '#d99a00'); g.fillStyle = gr; g.fill(); }
  else { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.45)'; g.stroke(); }
}
function goldStars(g, x, cy, n, size, max) { for (let i = 0; i < max; i++) goldStar(g, x + size / 2 + i * size * 1.15, cy, size, i < n); }

// The made-up apparel makers' marks (the same shapes the player shader draws).
function brandArt(g, id, cx, cy, s, color) {
  g.save(); g.translate(cx, cy); g.scale(s, -s); // shader space: +y up, [-1, 1]
  g.strokeStyle = color; g.fillStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
  const seg = (pts, w) => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  if (id === 1) seg([[-0.78, -0.42], [0, 0.48], [0.78, -0.42]], 0.34);
  else if (id === 2) seg([[0.28, 0.88], [-0.22, 0.04], [0.22, 0.04], [-0.28, -0.88]], 0.26);
  else if (id === 3) { g.lineWidth = 0.24; g.beginPath(); g.arc(0, 0, 0.56, 0, Math.PI * 2); g.stroke(); seg([[-0.92, -0.36], [0.92, 0.36]], 0.16); }
  else if (id === 4) for (let k = 0; k < 3; k++) { const o = k * 0.42 - 0.42; seg([[o - 0.18, -0.72], [o + 0.18, 0.72]], 0.2); }
  else if (id === 5) {
    g.beginPath();
    for (let i = 0; i <= 64; i++) { const t = (i / 64) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t); g.lineTo(Math.sign(c) * c * c * 0.96, Math.sign(sn) * sn * sn * 0.96); }
    g.fill();
  }
  g.restore();
}

const cycle = (arr, cur, d) => arr[(arr.indexOf(cur) + d + arr.length) % arr.length];

export class Screens {
  constructor(app) {
    this.app = app;
    this.panels = {};
    this.cat = 'Quick';
    this.flip = false;
    this.build();
  }

  open(name, data = {}, place = {}) {
    const p = this.panels[name];
    p.data = data;
    this.app.ui.hideAll();
    this.app.ui.show(p, place);
    this.current = name;
    this.app.showShowcase(name === 'showcase');
    if (name === 'creator') this.app.showPreview(true, p);
    else if (name === 'locker') this.app.showPreview(true, p, { profile: data.profile, view: true, dist: 2.5, side: 0.75, flatDist: 3.1, sway: 0.12, ...(data.preview || {}) });
    else this.app.showPreview(false);
  }

  build() {
    const app = this.app;
    const P = (name, o) => (this.panels[name] = new Panel({ name, ...o }));

    // ---------------- TITLE ----------------
    P('title', {
      w: 1.78, h: 1.0, px: 1440, draw: (g, p) => {
        const W = p.pxW, H = p.pxH;
        const pr = app.profile, team = teamById(pr.team);
        // see-through backdrop: the stadium shows between the tiles
        g.fillStyle = 'rgba(8,9,12,0.7)'; g.fillRect(0, 0, W, H);
        // logo
        g.save();
        g.translate(44, 84); g.transform(1, 0, -0.18, 1, 0, 0);
        g.font = `700 92px ${LOGO}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowOffsetY = 4; g.shadowBlur = 8;
        g.fillStyle = '#ffffff'; g.fillText('GRIDIRON', 0, 0);
        const gw = g.measureText('GRIDIRON').width;
        const logoEnd = 44 + gw + 100;
        g.shadowColor = 'transparent';
        g.fillStyle = teamCss(THEME.team, 1.1); g.fillRect(gw + 10, -60, 66, 50);
        g.fillStyle = '#fff'; g.font = `700 54px ${LOGO}`; g.fillText('VR', gw + 18, -18);
        g.restore();
        g.font = `600 20px ${FONT}`; g.fillStyle = '#d5dae3'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        if ('letterSpacing' in g) g.letterSpacing = '6px';
        g.fillText('STADIUM LEGENDS', logoEnd, 76);
        if ('letterSpacing' in g) g.letterSpacing = '0px';
        // player chip, top right
        plate(g, 860, 22, 540, 74, { color: team.primary, fade: true });
        teamMark(g, team, 904, 59, 56);
        p.text(`${pr.first} ${pr.last}`.toUpperCase(), 948, 46, 26, '#fff', 'left', '700');
        const c = pr.career;
        p.text(`#${pr.number} · ${teamName(team)} · Career ${c.wins}-${c.losses}`, 948, 76, 18, 'rgba(255,255,255,0.85)', 'left', '500');
        // the tiles
        const tile = (id, x, y, w, h, label, o) => {
          const hover = p.hover === id;
          g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
          const gr = g.createLinearGradient(x, y, x + w * 0.5, y + h);
          gr.addColorStop(0, teamCss(o.color, hover ? 1.4 : 1.2)); gr.addColorStop(1, teamCss(o.color, hover ? 0.8 : 0.6));
          g.fillStyle = gr; g.fillRect(x, y, w, h);
          if (o.art) o.art(g, x, y, w, h);
          g.fillStyle = 'rgba(255,255,255,0.03)';
          for (let yy = y + 1; yy < y + h; yy += 4) g.fillRect(x, yy, w, 1);
          const bs = g.createLinearGradient(0, y + h * 0.4, 0, y + h); bs.addColorStop(0, 'rgba(0,0,0,0)'); bs.addColorStop(1, 'rgba(0,0,0,0.6)');
          g.fillStyle = bs; g.fillRect(x, y, w, h);
          const gl = g.createLinearGradient(0, y, 0, y + h * 0.35); gl.addColorStop(0, 'rgba(255,255,255,0.14)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gl; g.fillRect(x, y, w, h * 0.35);
          g.restore();
          if (o.tag) {
            g.font = `800 17px ${FONT}`;
            const tw = g.measureText(o.tag).width + 46;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + tw, y); g.lineTo(x + tw - 18, y + 28); g.lineTo(x, y + 28); g.closePath();
            g.fillStyle = '#f5d21c'; g.fill();
            g.fillStyle = '#1a1a1a'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(o.tag, x + 14, y + 21);
          }
          const size = o.size || 40;
          g.font = `700 ${size}px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
          g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowOffsetY = 2; g.shadowBlur = 4;
          g.fillText(label, x + 22, y + h - 22);
          if (o.sub) { g.font = `600 19px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillText(o.sub, x + 24, y + h - 30 - size * 0.72); }
          g.shadowColor = 'transparent'; g.shadowOffsetY = 0; g.shadowBlur = 0;
          if (hover) { g.lineWidth = 7; g.strokeStyle = '#ffffff'; g.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7); }
          p.buttons.push({ id, x, y, w, h, onClick: o.onClick });
        };
        const rtg = app.save.rtg, S = app.save.season;
        tile('play', 40, 110, 600, 200, 'PLAY NOW', { color: team.primary, size: 46, sub: 'Exhibition game', art: monogramArt(team), onClick: () => this.open('exhibition') });
        tile('rtg', 650, 110, 750, 200, 'ROAD TO GLORY', { color: 0x9a1230, size: 46, tag: rtg ? 'CONTINUE' : 'NEW', sub: rtg ? `${posInfo(rtg.pos).label} · ${rtg.stage === 'college' ? `${teamById(rtg.profile.team).name} · ${depthInfo(rtg).label}` : 'High school senior'} · Level ${rtg.level}` : 'From small-town high school to college star', art: badgeArt(['ROAD TO', 'GLORY'], 1), onClick: () => this.open(rtg ? 'rtg' : 'rtgNew') });
        tile('season', 40, 320, 440, 180, 'SEASON', { color: 0x6a4420, tag: S ? null : 'NEW', sub: S ? seasonLine(S) : '10 games + playoffs', art: badgeArt(['SEASON'], 3), onClick: () => this.open('season') });
        tile('practice', 490, 320, 440, 180, 'PRACTICE', { color: 0x1f6a3a, sub: 'Any play, no clock', art: clipboardArt, onClick: () => app.startPractice() });
        tile('targets', 940, 320, 460, 180, 'TARGET RANGE', { color: 0x8e1a2a, sub: 'Learn to throw', art: targetArt, onClick: () => app.startTargets() });
        tile('creator', 40, 510, 600, 170, 'MY PLAYER', { color: 0x1a447c, sub: 'Create & customize', art: jerseyArt(pr.number), onClick: () => this.open('creator') });
        tile('settings', 650, 510, 360, 170, 'SETTINGS', { color: 0x215a9e, art: gearArt, onClick: () => this.open('settings', { back: 'title' }) });
        tile('howto', 1020, 510, 380, 170, 'HOW TO PLAY', { color: 0x1a4a86, art: headsetArt, onClick: () => this.open('howto') });
        const prompts = app.input.xr ? [['A', 'Select'], ['Y', 'Pause'], ['Y', 'Hold: recenter']] : app.input.touchMode ? [['TAP', 'Select']] : [['CLICK', 'Select'], ['ESC', 'Pause']];
        p.footer(prompts);
        p.text('An original game. Every team, player and league is fictional.', W - 40, H - 38, 17, COLORS.dim, 'right', '500');
      },
    });

    // ---------------- ROAD TO GLORY ----------------
    P('rtgNew', {
      w: 1.8, h: 1.3, px: 1440, draw: (g, p) => {
        const d = (p.data.cfg ||= { pos: 'WR', team: HS_TEAMS[Math.floor(Math.random() * HS_TEAMS.length)].id });
        if (!teamById(d.team).hs) d.team = HS_TEAMS[0].id;
        const pr = app.profile;
        p.bg('ROAD TO GLORY', `New career for ${pr.first} ${pr.last}: a senior at a small-town high school. Play the season, ace the camp, earn offers.`);
        p.section('Position', 50, 156, 1340, 38);
        RTG_POS.forEach((P2, i) => {
          const x = 50 + (i % 3) * 450, y = 206 + Math.floor(i / 3) * 116;
          p.button('pos' + P2.id, x, y, 440, 104, P2.label.toUpperCase(), { sub: P2.blurb, selected: d.pos === P2.id, display: true, size: 38, onClick: () => { d.pos = P2.id; } });
        });
        p.text(posInfo(d.pos).role === 'DEF' ? 'On defense you play their drives on the field; your offense is simulated.' : d.pos === 'QB' ? 'You run the offense; the opponent\'s drives are simulated.' : 'A computer QB runs the offense; you only play your own snaps.', 720, 456, 23, COLORS.accent2, 'center', '600');
        p.section('Your high school', 50, 480, 1340, 38);
        // carousel: the school in the middle, its neighbours either side
        const ids = HS_TEAMS.map((t) => t.id), i0 = Math.max(0, ids.indexOf(d.team));
        const at = (k) => teamById(ids[(i0 + k + ids.length) % ids.length]);
        schoolCard(p, at(-1), 190, 566, 300, 300, false, () => { d.team = at(-1).id; }, 'prevTeam');
        schoolCard(p, at(1), 950, 566, 300, 300, false, () => { d.team = at(1).id; }, 'nextTeam');
        schoolCard(p, at(0), 535, 534, 370, 364, true);
        p.button('t-', 70, 660, 100, 110, '«', { size: 64, onClick: () => { d.team = at(-1).id; } });
        p.button('t+', 1270, 660, 100, 110, '»', { size: 64, onClick: () => { d.team = at(1).id; } });
        p.button('back', 50, 920, 300, 96, 'BACK', { onClick: () => this.open(app.save.rtg ? 'rtg' : 'title') });
        p.button('go', 900, 912, 490, 110, 'BEGIN ROAD TO GLORY', { selected: true, display: true, size: 40, onClick: () => { app.newRtgCareer(d.pos, d.team); this.open('rtg'); } });
      },
    });
    P('rtg', {
      w: 1.8, h: 1.3, px: 1440, draw: (g, p) => {
        const r = app.save.rtg;
        if (!r) { p.bg('ROAD TO GLORY', ''); return; }
        const pr = r.profile, team = teamById(pr.team), P2 = posInfo(r.pos);
        const hs = r.stage !== 'college', dep = depthInfo(r);
        p.bg('ROAD TO GLORY', hs ? `Senior season · ${teamName(team)} · ${r.record.w}-${r.record.l}` : `${classLabel(r)} year · ${teamName(team)} · ${dep.label} · ${r.record.w}-${r.record.l}`);
        // player card: position badge, name, info cells and overall
        plate(g, 50, 158, 1340, 176, { color: team.primary, fade: true });
        plate(g, 74, 180, 96, 112, { light: true });
        p.text(r.pos, 122, 214, 34, '#14161b', 'center', '700');
        p.text(String(pr.number), 122, 262, 40, '#14161b', 'center', '700');
        p.text(pr.first.toUpperCase(), 194, 214, 30, 'rgba(255,255,255,0.85)', 'left', '500');
        p.text(pr.last.toUpperCase(), 192, 262, 52, '#fff', 'left', '800');
        const cls = classLabel(r);
        const ht = pr.heightCm ? `${Math.floor(pr.heightCm / 2.54 / 12)}'${Math.round(pr.heightCm / 2.54 % 12)}"` : '';
        teamMark(g, team, 650, 246, 104);
        const cell = (x, y, w, t) => { plate(g, x, y, w, 52); p.text(t, x + 16, y + 26, 24, '#fff', 'left', '600'); };
        cell(716, 186, 270, cls); cell(992, 186, 230, P2.label);
        cell(716, 244, 270, ht ? `${ht} · #${pr.number}` : `#${pr.number}`); cell(992, 244, 230, hs ? team.city : `LV ${r.level} · ${r.xp}/${xpToNext(r.level)}`);
        plate(g, 1236, 180, 132, 132, { light: true });
        p.text('OVR', 1302, 206, 24, '#3a3f49', 'center', '700');
        p.text(String(overall(r)), 1302, 266, 66, '#14161b', 'center', '700');
        // level and XP, like a progress ladder
        // high school: the level ladder. College: the depth chart and the coach's trust.
        const need = hs ? xpToNext(r.level) : TRUST_MAX, have = hs ? r.xp : r.trust;
        const top = !hs && r.depth >= DEPTH.length - 1;
        plate(g, 50, 348, 1340, 40);
        p.text(hs ? 'YOUR LEVEL' : 'YOUR ROLE', 80, 368, 22, '#fff', 'left', '700'); p.text(hs ? 'XP' : 'COACH TRUST', 720, 368, 22, '#fff', 'center', '700'); p.text(hs ? 'NEXT LEVEL' : 'NEXT ROLE', 1360, 368, 22, '#fff', 'right', '700');
        const chev = (x, w, label, blue) => {
          g.beginPath(); g.moveTo(x, 396); g.lineTo(x + w - 30, 396); g.lineTo(x + w, 446); g.lineTo(x + w - 30, 496); g.lineTo(x, 496); g.closePath();
          const gr = g.createLinearGradient(0, 396, 0, 496);
          if (blue) { gr.addColorStop(0, '#3d6fc4'); gr.addColorStop(1, '#173d80'); } else { gr.addColorStop(0, '#3a3e47'); gr.addColorStop(1, '#1d2026'); }
          g.fillStyle = gr; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke();
          let sz = 34; g.font = `700 ${sz}px ${FONT}`;
          while (sz > 18 && g.measureText(label).width > w - 50) { sz--; g.font = `700 ${sz}px ${FONT}`; }
          p.text(label, x + (w - 30) / 2 + 6, 446, sz, '#fff', 'center', '700');
        };
        chev(50, 320, hs ? `LEVEL ${r.level}` : dep.label.toUpperCase(), false);
        chev(1090, 300, hs ? `LEVEL ${r.level + 1}` : top ? 'MAXED' : DEPTH[r.depth + 1].label.toUpperCase(), true);
        g.fillStyle = '#0c0e12'; g.fillRect(396, 420, 670, 52);
        const bar = g.createLinearGradient(0, 420, 0, 472); bar.addColorStop(0, '#4f86e0'); bar.addColorStop(1, '#1a4796');
        g.fillStyle = bar; g.fillRect(396, 420, 670 * Math.min(1, have / need), 52);
        g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.3)'; g.strokeRect(397, 421, 668, 50);
        p.text(`${have} / ${need}`, 731, 446, 26, '#fff', 'center', '700');
        // next game
        const ng = nextGame(r);
        if (ng) {
          const ot = teamById(ng.opp);
          p.section(`Week ${ng.week} of ${r.schedule.length} · ${ng.home ? team.stadium : ot.stadium}${hs ? '' : ' · ' + dep.blurb}`, 50, 520, 1340, 38);
          teamCard(p, ng.home ? ot : team, 50, 574, 410, 104, { label: 'AWAY' });
          p.text(ng.home ? 'VS' : '@', 500, 626, 44, '#fff', 'center', '800');
          teamCard(p, ng.home ? team : ot, 540, 574, 410, 104, { label: 'HOME', flip: true });
          const inQ = !hs && dep.enterQ > 1 ? (dep.enterQ >= 4 ? 'You go in for the 4th quarter' : 'You go in for the second half') : null;
          p.button('play', 980, 574, 410, 104, `PLAY WEEK ${ng.week}`, { sub: inQ || (P2.role === 'DEF' ? 'You play their drives on defense' : P2.id === 'QB' ? 'You run the offense' : 'Computer QB · you play your snaps'), selected: true, display: true, size: 40, onClick: () => app.playRtgGame() });
        } else if (r.stage === 'hs' || r.stage === 'camp') {
          p.section('Senior season complete', 50, 520, 1340, 38);
          p.wrap(`Final record ${r.record.w}-${r.record.l}. College scouts are holding a showcase camp: run the 40-yard dash and the shuttle${r.pos === 'QB' ? ', then a throwing test' : ''}. Your times and your season decide your offers.`, 60, 590, 880, 25, '#fff', 1.3);
          p.button('camp', 980, 574, 410, 104, 'SHOWCASE CAMP', { sub: 'Earn your college offers', selected: true, display: true, size: 38, onClick: () => app.startCamp() });
        } else if (r.stage === 'offers') {
          p.section('Offers are in', 50, 520, 1340, 38);
          p.text(`${r.offers.length} schools want you. Camp score ${r.camp.score} · ${r.camp.stars}-star prospect`, 60, 626, 28, '#fff', 'left', '600');
          p.button('offers', 980, 574, 410, 104, 'VIEW OFFERS', { sub: 'Pick your school', selected: true, display: true, size: 40, onClick: () => this.open('rtgOffers') });
        } else {
          p.section('Season complete', 50, 520, 1340, 38);
          p.text(`Final record ${r.record.w}-${r.record.l} · +2 training points next season`, 60, 626, 28, '#fff', 'left', '600');
          p.button('next', 980, 574, 410, 104, `START SEASON ${r.season + 1}`, { selected: true, display: true, size: 36, onClick: () => { app.nextRtgSeason(); } });
        }
        // stats as a striped table
        const rows = [];
        if (r.last) {
          const lt = teamById(r.last.opp);
          rows.push([`LAST GAME · ${r.last.won ? 'W' : r.last.tie ? 'T' : 'L'} ${r.last.score.user}-${r.last.score.opp} vs ${lt.name}`, `Grade ${r.last.grade} · +${r.last.xp} XP · ${statLine(r.pos, r.last.stats)}`]);
        }
        rows.push([hs ? 'SENIOR SEASON' : `${classLabel(r).toUpperCase()} SEASON`, statLine(r.pos, r.seasonTotals)]);
        rows.push(['CAREER', `${r.totals.games} games · ${statLine(r.pos, r.totals)}`]);
        // high school: your recruiting rating, built from the game-goal stars you've earned
        const rec = hs && r.stage === 'hs' ? r.recruit || { stars: 0, max: 0 } : null;
        if (rec) rows.unshift(['RECRUITING', '']);
        const rh = rows.length > 3 ? 49 : 62;
        rows.forEach(([a, b], i) => {
          const y = 702 + i * rh;
          g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)'; g.fillRect(50, y, 1340, rh - 5);
          p.text(a, 70, y + (rh - 5) / 2, 21, a === 'RECRUITING' ? '#ffd400' : COLORS.dim, 'left', '700');
          if (a === 'RECRUITING') {
            const rs = recruitStars(r);
            goldStars(g, 560, y + (rh - 5) / 2, rs, 30, 5);
            p.text(`${rs}-STAR PROSPECT · ${rec.stars} of ${rec.max} goal stars · ${schoolsInterested(r)} schools watching`, 760, y + (rh - 5) / 2, 23, '#fff', 'left', '600');
          } else p.text(b, 560, y + (rh - 5) / 2, 24, '#fff', 'left', '600');
        });
        p.button('up', 50, 900, 330, 100, r.points > 0 ? `UPGRADES (${r.points})` : 'UPGRADES', { selected: r.points > 0, size: 34, onClick: () => this.open('rtgUp') });
        p.button('look', 400, 900, 330, 100, 'LOCKER ROOM', { sub: 'Hair, helmet, gloves, cleats & more', size: 30, onClick: () => this.open('locker', { profile: r.profile, onDone: () => this.open('rtg'), onCopy: () => app.copyLookToRtg() }, { leftHalf: true }) });
        p.button('new', 750, 900, 300, 100, 'NEW CAREER', { size: 28, onClick: () => this.open('rtgNew', { cfg: { pos: r.pos, team: pr.team } }) });
        p.button('back', 1070, 900, 320, 100, 'MAIN MENU', { size: 30, onClick: () => this.open('title') });
      },
    });
    // ---------------- LOCKER ROOM: your gear, with your player standing beside the menu ----------------
    P('locker', {
      w: 1.25, h: 1.15, px: 1000, draw: (g, p) => {
        const d = p.data, pr = d.profile;
        if (!pr) return;
        const team = teamById(pr.team);
        p.bg('LOCKER ROOM', `${pr.first} ${pr.last} · #${pr.number} · ${teamName(team)}`);
        const ch = () => app.updatePreview();
        const X1 = 40, X2 = 520, W = 440, H = 56;
        const swatch = (x, y, hexv) => { g.fillStyle = hex(hexv); roundRect(g, x, y, 30, 30, 7); g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.5)'; g.stroke(); };
        // steppers over a list (by index or by value)
        const stepI = (key, list, k) => { pr[key] = (((pr[key] | 0) + k) % list.length + list.length) % list.length; ch(); };
        const stepV = (key, list, dflt, k) => { pr[key] = cycle(list, pr[key] ?? dflt, k); ch(); };
        const wearL = (v) => WEAR_LABEL[v] || 'Black';
        const tabs = [['head', 'HEAD'], ['body', 'BODY'], ['arms', 'ARMS'], ['feet', 'FEET'], ['brand', 'APPAREL']];
        const tab = d.tab || 'head';
        tabs.forEach(([id, label], i) => p.button('tab-' + id, 40 + i * 186, 150, 176, 58, label, { selected: tab === id, size: 26, onClick: () => { d.tab = id; } }));
        // rows of two steppers
        const rows = [];
        const row = (id, label, value, onStep, sw) => rows.push({ id, label, value, onStep, sw });
        if (tab === 'head') {
          row('finish', 'Helmet finish', HELMET_FINISH[pr.helmetFinish | 0], (k) => stepI('helmetFinish', HELMET_FINISH, k));
          row('mask', 'Facemask', FACEMASKS[pr.facemask | 0].label, (k) => stepI('facemask', FACEMASKS, k));
          row('visor', 'Visor', (VISORS[pr.visor | 0] || VISORS[0]).label, (k) => stepI('visor', VISORS, k));
          row('eyeBlack', 'Eye black', EYE_BLACK[pr.eyeBlack | 0], (k) => stepI('eyeBlack', EYE_BLACK, k));
          row('mouth', 'Mouthpiece', MOUTHPIECES[pr.mouth | 0].label, (k) => stepI('mouth', MOUTHPIECES, k));
          row('hair', 'Hair', (HAIR.find((h) => h.id === pr.hair) || HAIR[0]).label, (k) => { pr.hair = cycle(HAIR.map((h) => h.id), pr.hair || 'short', k); ch(); });
          row('hairC', 'Hair colour', HAIR_COLORS[pr.hairColor | 0].label, (k) => stepI('hairColor', HAIR_COLORS, k), ((c) => (c.tip === 'team' ? team.primary : c.tip ?? c.hex))(HAIR_COLORS[pr.hairColor | 0]));
          const hw = pr.headwear || (pr.neck && pr.neck !== 'none' ? 'turtle' : 'none');
          row('headwear', 'Under the helmet', HEADWEAR_LABEL[hw], (k) => { pr.headwear = cycle(HEADWEAR, hw, k); ch(); });
          row('neck', 'Headwear colour', wearL(pr.neck), (k) => { pr.neck = cycle(WEAR, pr.neck && pr.neck !== 'none' ? pr.neck : 'black', k); if (hw === 'none') pr.headwear = 'skull'; ch(); });
        } else if (tab === 'body') {
          row('build', 'Build', (BUILDS.find((b) => b.id === pr.build) || BUILDS[0]).label, (k) => { pr.build = cycle(BUILDS.map((b) => b.id), pr.build || 'auto', k); ch(); });
          row('skin', 'Skin tone', `Tone ${(pr.skin | 0) + 1}`, (k) => stepI('skin', SKIN_TONES, k), SKIN_TONES[pr.skin | 0]);
          row('plate', 'Back plate', BACK_PLATES[pr.backPlate | 0].label, (k) => stepI('backPlate', BACK_PLATES, k));
          row('girdle', 'Girdle', GIRDLES[pr.girdle | 0], (k) => stepI('girdle', GIRDLES, k));
          row('towel', 'Towel', TOWEL_LABEL[pr.towel || 'none'], (k) => stepV('towel', TOWELS, 'none', k));
          row('towelC', 'Towel colour', wearL(pr.towelColor || 'white'), (k) => { stepV('towelColor', WEAR, 'white', k); if (!pr.towel || pr.towel === 'none') pr.towel = 'left'; ch(); });
          row('tattoo', 'Tattoos (bare arms)', TATTOOS[pr.tattoo | 0], (k) => stepI('tattoo', TATTOOS, k));
        } else if (tab === 'arms') {
          row('sleeves', 'Arm sleeves', SLEEVE_ARMS_LABEL[pr.sleeves || 'none'], (k) => stepV('sleeves', SLEEVE_ARMS, 'none', k));
          row('sleeveC', 'Sleeve colour', wearL(pr.sleeveColor || 'black'), (k) => { stepV('sleeveColor', WEAR, 'black', k); if (!pr.sleeves || pr.sleeves === 'none') pr.sleeves = 'right'; ch(); });
          row('gloves', 'Gloves', GEAR_COLOR_NAMES[pr.gloves | 0], (k) => stepI('gloves', GEAR_COLORS, k), GEAR_COLORS[pr.gloves | 0]);
          row('gloveS', 'Glove style', GLOVE_STYLES[pr.gloveStyle | 0], (k) => stepI('gloveStyle', GLOVE_STYLES, k));
          row('warmer', 'Hand warmer', pr.handWarmer && pr.handWarmer !== 'none' ? wearL(pr.handWarmer) : 'None', (k) => stepV('handWarmer', HAND_WARMERS, 'none', k));
          row('bands', 'Bicep bands', ARM_BAND_LABEL[pr.armBands || 'none'], (k) => stepV('armBands', ARM_BANDS, 'none', k));
          row('bandC', 'Band colour', wearL(pr.bandColor || 'black'), (k) => { stepV('bandColor', WEAR, 'black', k); if (!pr.armBands || pr.armBands === 'none') pr.armBands = 'left'; ch(); });
        } else if (tab === 'feet') {
          row('cleats', 'Cleats', GEAR_COLOR_NAMES[pr.cleats | 0], (k) => stepI('cleats', GEAR_COLORS, k), GEAR_COLORS[pr.cleats | 0]);
          row('cleatS', 'Cleat style', CLEAT_STYLES[pr.cleatStyle | 0], (k) => stepI('cleatStyle', CLEAT_STYLES, k));
          const ac = pr.cleatAccent ?? 2;
          row('accent', 'Cleat accent', ac === 'team' ? 'Team colour' : ac === 'alt' ? 'Alt colour' : GEAR_COLOR_NAMES[ac | 0],
            (k) => { pr.cleatAccent = cycle(CLEAT_ACCENTS, ac, k); ch(); }, ac === 'team' ? team.primary : ac === 'alt' ? team.secondary : GEAR_COLORS[ac | 0]);
        }
        rows.forEach((r, i) => {
          const x = i % 2 ? X2 : X1, y = 272 + Math.floor(i / 2) * 98;
          p.stepper(r.id, x, y, W, H, r.label, r.value, r.onStep);
          if (r.sw != null) swatch(x + W - H - 44, y + 13, r.sw);
        });
        if (tab === 'feet') p.wrap('Accents show on the two-tone, speed stripe and spatted styles.', X1, 520, 900, 22, COLORS.dim);
        if (tab === 'brand') {
          // apparel: pick a maker; its mark goes on your chest and the back of your gloves
          p.section('Apparel', X1, 246, 920, 34);
          BRANDS.forEach((B, i) => {
            const x = X1 + i * 155, y = 300, on = (pr.brand | 0) === i;
            p.button('brand' + i, x, y, 145, 128, '', { selected: on, onClick: () => { pr.brand = i; ch(); } });
            if (i) brandArt(g, i, x + 72, y + 50, 30, on ? '#14161b' : '#ffffff');
            else p.text('\u2014', x + 72, y + 50, 40, on ? '#14161b' : '#ffffff', 'center', '700');
            p.text(B.name, x + 72, y + 106, i ? 21 : 18, on ? '#14161b' : '#ffffff', 'center', '800');
          });
          const B = BRANDS[pr.brand | 0];
          p.text(B && B.tag ? `${B.name}: ${B.tag}` : 'No maker\u2019s mark', X1, 470, 22, COLORS.dim, 'left', '600');
        }
        // turn and zoom the preview, copy, done
        p.button('turnL', X1, 818, 92, 76, '\u27f2', { size: 38, onClick: () => app.turnPreview(-1) });
        p.button('turnR', X1 + 100, 818, 92, 76, '\u27f3', { size: 38, onClick: () => app.turnPreview(1) });
        const zl = app.preview.zoom | 0;
        p.button('zoom', X1 + 200, 818, 130, 76, 'ZOOM', { size: 24, sub: ['Full', 'Closer', 'Close-up'][zl], onClick: () => app.zoomPreview() });
        if (d.onCopy) p.button('copy', 386, 818, 220, 76, 'COPY MY PLAYER', { size: 19, sub: 'Name, number & gear', onClick: () => { d.onCopy(); ch(); } });
        p.button('done', 620, 808, 340, 92, 'DONE', { selected: true, display: true, size: 44, onClick: () => { app.persist(); if (d.onDone) d.onDone(); } });
        app.updatePreview();
      },
    });

    // The week's goals, before kickoff
    P('rtgGoals', {
      w: 1.6, h: 1.0, px: 1280, draw: (g, p) => {
        const r = app.save.rtg, d = p.data, wk = d.game;
        if (!r || !wk) return;
        const team = teamById(r.profile.team), ot = teamById(wk.opp), hs = r.stage !== 'college';
        p.bg(`WEEK ${wk.week} · GAME GOALS`, `${posInfo(r.pos).label} · ${wk.home ? `${ot.name} at ${team.name}` : `${team.name} at ${ot.name}`}`);
        teamCard(p, wk.home ? ot : team, 40, 156, 520, 100, { label: 'AWAY' });
        p.text(wk.home ? 'VS' : '@', 640, 206, 44, '#fff', 'center', '800');
        teamCard(p, wk.home ? team : ot, 720, 156, 520, 100, { label: 'HOME', flip: true });
        (wk.goals || []).forEach((G, i) => {
          const y = 284 + i * 92;
          plate(g, 40, y, 1200, 80);
          g.fillStyle = '#ffd400'; g.fillRect(40, y, 8, 80);
          goldStar(g, 96, y + 40, 50, false);
          p.text(String(i + 1), 96, y + 42, 22, '#ffd400', 'center', '800');
          p.text(G.text.toUpperCase(), 150, y + 40, 32, '#fff', 'left', '700');
          p.text(G.final ? 'AT THE FINAL WHISTLE' : 'DURING THE GAME', 1110, y + 40, 18, COLORS.dim, 'right', '700');
          p.text('+1 \u2605', 1216, y + 40, 26, '#ffd400', 'right', '800');
        });
        p.wrap(hs ? 'Every goal you hit is a recruiting star. Stars raise your prospect rating, and the showcase camp turns them into better offers.'
          : 'Every goal you hit earns +70 coach trust and +50 XP. Trust moves you up the depth chart.', 40, 584, 680, 23, COLORS.dim, 1.35);
        p.button('back', 40, 676, 300, 100, 'BACK', { onClick: () => this.open('rtg') });
        p.button('go', 760, 656, 480, 120, 'KICKOFF', { selected: true, display: true, size: 60, onClick: () => d.onKickoff() });
      },
    });
    P('rtgOffers', {
      w: 1.8, h: 1.3, px: 1440, draw: (g, p) => {
        const r = app.save.rtg;
        if (!r || !r.offers || !r.offers.length) { p.bg('COLLEGE OFFERS', 'No offers right now'); p.button('back', 50, 920, 300, 96, 'BACK', { onClick: () => this.open('rtg') }); return; }
        const d = p.data;
        d.i = Math.max(0, Math.min(r.offers.length - 1, d.i || 0));
        const n = r.offers.length, at = (k) => r.offers[(d.i + k + n) % n];
        p.bg('COLLEGE OFFERS', `${n} schools want you at ${posInfo(r.pos).label.toUpperCase()}! Choose the school you'll sign with.`);
        // camp summary
        plate(g, 50, 156, 1340, 64);
        stars(g, 74, 172, r.camp.stars, 30, 5);
        p.text(`${r.camp.stars}-STAR PROSPECT`, 290, 188, 26, '#fff', 'left', '700');
        p.text(`40: ${r.camp.forty.toFixed(2)}s · SHUTTLE: ${r.camp.shuttle.toFixed(2)}s${r.camp.acc != null ? ` · THROWS ${Math.round(r.camp.acc * 6)}/6` : ''} · CAMP SCORE ${r.camp.score}`, 1366, 188, 23, COLORS.dim, 'right', '600');
        const offerCard = (o, x, y, w, h, focus, onClick, id) => {
          schoolCard(p, teamById(o.team), x, y, w, h, focus, onClick, id);
          const dep = DEPTH[o.depth], col = o.depth >= 2 ? '#1f9d55' : o.depth === 1 ? '#2a62c9' : '#5b616b';
          g.fillStyle = col; g.fillRect(x + w - 130, y + 8, 122, 34);
          p.text(dep.id === 'S' ? 'STARTER' : dep.id === '2' ? '2ND STR' : '3RD STR', x + w - 69, y + 25, 19, '#fff', 'center', '700');
        };
        if (n > 1) {
          offerCard(at(-1), 190, 300, 300, 300, false, () => { d.i = (d.i - 1 + n) % n; }, 'prevOffer');
          offerCard(at(1), 950, 300, 300, 300, false, () => { d.i = (d.i + 1) % n; }, 'nextOffer');
          p.button('o-', 70, 394, 100, 110, '«', { size: 64, onClick: () => { d.i = (d.i - 1 + n) % n; } });
          p.button('o+', 1270, 394, 100, 110, '»', { size: 64, onClick: () => { d.i = (d.i + 1) % n; } });
        }
        const cur = at(0), ct = teamById(cur.team), cd = DEPTH[cur.depth];
        offerCard(cur, 535, 268, 370, 364, true);
        p.text(`Offer ${d.i + 1} of ${n}`, 720, 660, 22, COLORS.dim, 'center', '700');
        plate(g, 240, 690, 960, 110, { color: ct.primary, fade: true });
        p.text(`${cd.label.toUpperCase()} AT ${ct.name.toUpperCase()}`, 270, 728, 32, '#fff', 'left', '800');
        p.text(cd.blurb, 270, 772, 22, 'rgba(255,255,255,0.9)', 'left', '600');
        p.button('back', 50, 920, 300, 96, 'BACK', { onClick: () => this.open('rtg') });
        p.button('sign', 820, 912, 570, 110, `SIGN WITH ${ct.name.toUpperCase()}`, { selected: true, display: true, size: 40, onClick: () => { app.signRtgOffer(d.i); this.open('rtg'); } });
      },
    });
    P('campDone', {
      w: 1.6, h: 1.0, px: 1280, draw: (g, p) => {
        const c = p.data.camp;
        if (!c) return;
        p.bg('CAMP RESULTS', 'The scouts have seen enough. Offers are coming in.');
        const rows = [['40-YARD DASH', `${c.forty.toFixed(2)} sec`], ['SHUTTLE', `${c.shuttle.toFixed(2)} sec`]];
        if (c.acc != null) rows.push(['THROWING TEST', `${Math.round(c.acc * 6)} of 6 rings`]);
        rows.push(['DRILLS', `${c.drills} / 100`], ['SENIOR SEASON', `${c.season} / 100`]);
        if (c.goals) rows.push(['GAME GOALS', `${c.goals.stars} of ${c.goals.max} \u2605`]);
        p.section('Your camp', 40, 160, 760, 36);
        const sp = rows.length > 5 ? 54 : 60;
        rows.forEach(([k, v], i) => {
          const y = 202 + i * sp;
          g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)'; g.fillRect(40, y, 760, sp - 4);
          p.text(k, 64, y + (sp - 4) / 2, 23, k === 'GAME GOALS' ? '#ffd400' : COLORS.dim, 'left', '700');
          p.text(v, 776, y + (sp - 4) / 2, 28, '#fff', 'right', '700');
        });
        plate(g, 840, 160, 400, 330, { light: true });
        p.text('CAMP SCORE', 1040, 196, 24, '#3a3f49', 'center', '700');
        p.text(String(c.score), 1040, 300, 120, '#14161b', 'center', '800');
        g.fillStyle = '#14161b'; g.fillRect(870, 380, 340, 90);
        stars(g, 905, 402, c.stars, 40, 5);
        p.text(`${c.stars}-STAR PROSPECT`, 1040, 520, 26, '#fff', 'center', '700');
        p.wrap('Next: pick your school. Smaller programs may start you right away; the big ones sign you as a backup who comes in late and earns the job with coach trust.', 40, 560, 680, 23, COLORS.dim, 1.35);
        p.button('go', 760, 610, 480, 110, 'SEE YOUR OFFERS', { selected: true, display: true, size: 44, onClick: () => p.data.onContinue() });
      },
    });
    P('rtgUp', {
      w: 1.6, h: 1.3, px: 1280, draw: (g, p) => {
        const r = app.save.rtg;
        if (!r) return;
        const st = r.profile.stats, P2 = posInfo(r.pos);
        p.bg('UPGRADES', `${P2.label} · OVR ${overall(r)} · ${r.points} point${r.points === 1 ? '' : 's'} to spend (+2 each)`);
        P2.attrs.forEach((k, i) => {
          const y = 190 + i * 112, v = st[k] || 50;
          p.text(RTG_ATTR_LABEL[k], 60, y + 26, 32, '#fff', 'left', '800');
          p.text(RTG_ATTR_HELP[k], 60, y + 62, 22, COLORS.dim, 'left', '500');
          roundRect(g, 470, y + 20, 520, 24, 12); g.fillStyle = '#1e2433'; g.fill();
          roundRect(g, 470, y + 20, 520 * (v - 40) / 59, 24, 12); g.fillStyle = v >= 90 ? COLORS.good : v >= 78 ? '#ffd400' : COLORS.accent; g.fill();
          p.text(String(v), 1060, y + 42, 40, '#fff', 'right', '400', DISPLAY);
          p.button('u' + k, 1090, y, 130, 80, '+2', { size: 36, disabled: r.points < 1 || v >= 99, onClick: () => app.rtgUpgrade(k) });
        });
        p.text('Earn XP every game: yards, touchdowns, catches, tackles, sacks, picks and wins.', 60, 885, 24, COLORS.accent2, 'left', '700');
        p.button('back', 60, 915, 360, 100, 'DONE', { selected: true, display: true, weight: 400, size: 46, onClick: () => this.open('rtg') });
      },
    });
    P('defcall', {
      w: 1.8, h: 1.0, px: 1440, draw: (g, p) => {
        const d = p.data;
        p.bg('CALL THE DEFENSE', d.situation || '');
        const C = [
          ['cover3', 'COVER 3', 'Three deep, four under. Safe and sound.'],
          ['cover2', 'COVER 2', 'Two deep halves. Squeeze the short game.'],
          ['cover1', 'COVER 1 MAN', 'Man on every receiver, one safety deep.'],
          ['cover4', 'QUARTERS', 'Four deep. Take away the big play.'],
          ['blitz', 'ZERO BLITZ', 'Send everyone. Get home or get burned.'],
        ];
        C.forEach(([id, label, sub], i) => {
          const x = 50 + (i % 3) * 450, y = 180 + Math.floor(i / 3) * 220;
          p.button('c' + id, x, y, 430, 200, label, { sub, display: true, weight: 400, size: 50, selected: i === 0, onClick: () => d.onPick(id) });
        });
        p.button('auto', 950, 400, 430, 200, 'COACH\'S CALL', { sub: 'Let the coordinator decide', display: true, weight: 400, size: 46, onClick: () => d.onPick(app.match ? app.match.pickCoverage() : 'cover3') });
        p.text(d.pos === 'CB' ? 'You line up at corner: cover the receiver in front of you.' : d.pos === 'S' ? 'You line up at free safety: read the QB and break on the ball.' : 'You line up at middle linebacker: fill the run, cover the middle, blitz.', 50, 690, 26, COLORS.accent2, 'left', '700');
        p.text('Run into the ball carrier to tackle. Grip = wrap up · X = dive · head down at full speed = big hit.', 50, 740, 22, COLORS.dim, 'left', '500');
        p.text('B or a hard hand swipe swats the pass down. Off a block: X swim, B spin, right stick bull rush.', 50, 772, 22, COLORS.dim, 'left', '500');
      },
    });

    // ---------------- EXHIBITION SETUP ----------------
    P('exhibition', {
      w: 1.6, h: 1.0, px: 1280, draw: (g, p) => {
        const d = (p.data.cfg ||= { user: app.profile.team, opp: TEAMS.find((t) => t.id !== app.profile.team).id, home: true });
        const s = app.settings;
        p.bg('PLAY NOW', 'Pick the matchup');
        const ut = teamById(d.user), ot = teamById(d.opp);
        const ids = TEAMS.map((t) => t.id);
        const step = (key, k) => { d[key] = cycle(ids, d[key], k); if (d.user === d.opp) d[key] = cycle(ids, d[key], k); };
        teamCard(p, ut, 40, 160, 550, 112, { label: d.home ? 'HOME' : 'AWAY' });
        teamCard(p, ot, 690, 160, 550, 112, { label: d.home ? 'AWAY' : 'HOME', flip: true });
        g.save(); g.translate(640, 234); g.transform(1, 0, -0.15, 1, 0, 0);
        g.font = `800 64px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
        g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 8; g.fillText('VS', 0, 0); g.restore();
        const rateRow = (team, x, key) => {
          p.button(key + '-', x, 286, 70, 76, '«', { size: 44, onClick: () => step(key, -1) });
          stars(g, x + 86, 300, teamStars(team), 24);
          statBoxes(g, x + 86, 318, 380, 46, [['OVR', teamOvr(team)], ['OFF', team.off], ['DEF', team.def]]);
          p.button(key + '+', x + 480, 286, 70, 76, '»', { size: 44, onClick: () => step(key, 1) });
        };
        rateRow(ut, 40, 'user'); rateRow(ot, 690, 'opp');
        p.stepper('home', 40, 430, 380, 64, 'Stadium', d.home ? `HOME · ${ut.stadium}` : `AWAY · ${ot.stadium}`, () => { d.home = !d.home; });
        p.stepper('diff', 450, 430, 380, 64, 'Difficulty', DIFFICULTY[s.difficulty].label, (k) => { s.difficulty = cycle(Object.keys(DIFFICULTY), s.difficulty, k); app.persist(); });
        p.stepper('qtr', 860, 430, 380, 64, 'Quarter length', `${s.quarterMin} MIN`, (k) => { s.quarterMin = cycle(QUARTER_OPTIONS, s.quarterMin, k); app.persist(); });
        p.stepper('wx', 40, 548, 285, 64, 'Weather', WEATHER_LABEL[s.weather], (k) => { s.weather = cycle(WEATHER, s.weather, k); app.persist(); });
        const dp = DEF_PLAY.includes(s.playDefense) ? s.playDefense : 'off';
        p.stepper('def', 345, 548, 285, 64, 'Sides of the ball', DEF_PLAY_LABEL[dp], (k) => { s.playDefense = cycle(DEF_PLAY, dp, k); app.persist(); });
        p.button('back', 40, 660, 300, 96, 'BACK', { onClick: () => this.open('title') });
        p.button('go', 660, 548, 580, 208, 'KICKOFF', { selected: true, display: true, size: 76, onClick: () => app.startGame({ mode: 'exhibition', user: d.user, opp: d.opp, userHome: d.home }) });
      },
    });

    // ---------------- BODY TYPES (the eight-athlete showcase) ----------------
    P('showcase', {
      w: 1.3, h: 0.36, px: 1300, draw: (g, p) => {
        p.bg('BODY TYPES', 'One master athlete model, shaped by height, weight and position.');
        p.button('back', 40, 220, 260, 90, 'BACK', { onClick: () => this.open('creator') });
        p.text('Every player on the field is this same model, sized and filled out per player.', 330, 262, 24, COLORS.dim, 'left', '600');
        p.text('Model: "American Football Player" by blakeallen25 · CC BY 4.0 · modified · body: MakeHuman (CC0)', 330, 300, 20, COLORS.dim, 'left', '500');
      },
    });

    // ---------------- CREATE PLAYER ----------------
    P('creator', {
      w: 1.8, h: 1.25, px: 1440, draw: (g, p) => {
        const pr = app.profile;
        p.bg('MY PLAYER', 'Build your quarterback. Saved on this headset.');
        // Identity column
        const X = 50;
        p.stepper('first', X, 200, 400, 62, 'First name', pr.first, (k) => { pr.first = cycle(FIRST_NAMES, pr.first, k); });
        p.stepper('last', X, 310, 400, 62, 'Last name', pr.last, (k) => { pr.last = cycle(LAST_NAMES, pr.last, k); });
        p.button('rand', X, 384, 190, 54, 'RANDOM', { onClick: () => { pr.first = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)]; pr.last = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)]; pr.number = Math.floor(Math.random() * 20) + 1; } });
        p.button('hand', X + 210, 384, 190, 54, pr.hand === 'left' ? 'LEFTY' : 'RIGHTY', { onClick: () => { pr.hand = pr.hand === 'left' ? 'right' : 'left'; } });
        p.stepper('num', X, 500, 400, 62, 'Jersey number', `#${pr.number}`, (k) => { pr.number = (pr.number + k + 100) % 100; });
        p.stepper('team', X, 610, 400, 62, 'Team', teamById(pr.team).name, (k) => { pr.team = cycle(TEAMS.map((t) => t.id), pr.team, k); });
        // 5'5" to 6'10", 150 to 400 lb: the body scales and fills out to match
        p.stepper('ht', X, 720, 195, 62, 'Height', fmtHeight(Math.round(pr.heightCm / 2.54)), (k) => { pr.heightCm = clamp(Math.round((Math.round(pr.heightCm / 2.54) + k) * 2.54), 165, 208); app.updatePreview(); });
        p.stepper('wt', X + 205, 720, 195, 62, 'Weight', `${pr.weightLb || 215} lb`, (k) => { pr.weightLb = clamp((pr.weightLb || 215) + k * 5, 150, 400); app.updatePreview(); });
        // Look column
        const X2 = 490;
        p.stepper('skin', X2, 200, 380, 62, 'Skin tone', '', (k) => { pr.skin = (pr.skin + k + SKIN_TONES.length) % SKIN_TONES.length; });
        g.fillStyle = hex(SKIN_TONES[pr.skin]); g.beginPath(); g.arc(X2 + 190, 231, 20, 0, Math.PI * 2); g.fill();
        p.stepper('gloves', X2, 310, 380, 62, 'Gloves', '', (k) => { pr.gloves = (pr.gloves + k + GEAR_COLORS.length) % GEAR_COLORS.length; });
        g.fillStyle = hex(GEAR_COLORS[pr.gloves]); roundRect(g, X2 + 160, 321, 60, 40, 8); g.fill();
        p.stepper('cleats', X2, 420, 380, 62, 'Cleats', '', (k) => { pr.cleats = (pr.cleats + k + GEAR_COLORS.length) % GEAR_COLORS.length; });
        g.fillStyle = hex(GEAR_COLORS[pr.cleats]); roundRect(g, X2 + 160, 431, 60, 40, 8); g.fill();
        p.stepper('arch', X2, 530, 380, 62, 'Archetype (resets stats)', (ARCHETYPES.find((a) => a.id === pr.archetype) || ARCHETYPES[0]).label, (k) => {
          pr.archetype = cycle(ARCHETYPES.map((a) => a.id), pr.archetype, k);
          pr.stats = { ...ARCHETYPES.find((a) => a.id === pr.archetype).stats };
        });
        p.wrap((ARCHETYPES.find((a) => a.id === pr.archetype) || ARCHETYPES[0]).blurb, X2, 606, 380, 24, COLORS.accent2);
        p.button('models', X, 800, 400, 54, 'BODY TYPES', { sub: '', size: 24, onClick: () => this.open('showcase', {}, { y: app.input.xr ? -0.55 : -0.3, dist: app.input.xr ? 1.3 : undefined }) });
        p.button('locker', X2, 736, 380, 90, 'LOCKER ROOM', { sub: 'Hair, helmet, gloves, cleats & more', size: 32, onClick: () => this.open('locker', { profile: pr, onDone: () => { app.applyProfile(); this.open('creator'); } }, { leftHalf: true }) });
        // Stats column
        const X3 = 910;
        const used = STATS.reduce((s, st) => s + pr.stats[st.key], 0);
        const left = STAT_BUDGET - used;
        p.text('ATTRIBUTES', X3, 186, 26, COLORS.dim, 'left', '800');
        p.text(`${left} pts left`, X3 + 480, 186, 26, left > 0 ? COLORS.good : COLORS.dim, 'right', '800');
        STATS.forEach((st, i) => {
          const y = 220 + i * 86;
          const v = pr.stats[st.key];
          p.text(st.label, X3, y + 18, 24, '#fff', 'left', '700');
          p.text(String(v), X3 + 480, y + 18, 28, '#fff', 'right', '900');
          roundRect(g, X3, y + 40, 360, 18, 9); g.fillStyle = '#1e2433'; g.fill();
          roundRect(g, X3, y + 40, 360 * (v - STAT_MIN) / (STAT_MAX - STAT_MIN), 18, 9); g.fillStyle = v >= 90 ? COLORS.good : v >= 75 ? '#ffd400' : COLORS.accent; g.fill();
          p.button('s-' + st.key, X3 + 372, y + 30, 50, 44, '–', { onClick: () => { if (pr.stats[st.key] > STAT_MIN) pr.stats[st.key]--; }, size: 30 });
          p.button('s+' + st.key, X3 + 430, y + 30, 50, 44, '+', { onClick: () => { const u = STATS.reduce((s2, s3) => s2 + pr.stats[s3.key], 0); if (pr.stats[st.key] < STAT_MAX && u < STAT_BUDGET) pr.stats[st.key]++; }, size: 30 });
        });
        p.button('back', X, 860, 400, 110, 'SAVE & BACK', { selected: true, display: true, weight: 400, size: 46, onClick: () => { app.persist(); app.applyProfile(); this.open('title'); } });
        p.text('Your player stands beside this menu. Speed = top sprint, Agility = jukes & spins,', X2, 900, 22, COLORS.dim, 'left', '500');
        p.text('Strength = trucks, stiff arms & breaking sacks, Stamina = how long you can sprint.', X2, 934, 22, COLORS.dim, 'left', '500');
        app.updatePreview();
      },
    });

    // ---------------- SETTINGS ----------------
    P('settings', {
      w: 1.7, h: 1.17, px: 1360, draw: (g, p) => {
        const s = app.settings;
        p.bg('SETTINGS', 'Comfort, controls, audio, graphics');
        const on = (b) => (b ? 'ON' : 'OFF');
        const rows = [
          ['turn', 'Turning', { smooth: 'SMOOTH', smoothFast: 'SMOOTH FAST', snap30: 'SNAP 30°', snap45: 'SNAP 45°' }[s.turn] || 'SMOOTH', (k) => { s.turn = cycle(['smooth', 'smoothFast', 'snap30', 'snap45'], s.turn, k); }],
          ['vig', 'Comfort vignette', s.vignette.toUpperCase(), (k) => { s.vignette = cycle(['off', 'low', 'high'], s.vignette, k); }],
          ['move', 'Move direction', s.moveDir === 'head' ? 'WHERE I LOOK' : 'LEFT HAND', () => { s.moveDir = s.moveDir === 'head' ? 'hand' : 'head'; }],
          ['armswing', 'Pump arms to run', on(s.armSwing !== false), () => { s.armSwing = s.armSwing === false; }],
          ['aim', 'Throw aim assist', s.aimAssist.toUpperCase(), (k) => { s.aimAssist = cycle(['off', 'low', 'medium', 'high'], s.aimAssist, k); }],
          ['seat', 'Seated play', on(s.seated), () => { s.seated = !s.seated; }],
          ['body', 'Show my body', on(s.showBody), () => { s.showBody = !s.showBody; }],
          ['routes', 'Route lines', on(s.routeLines), () => { s.routeLines = !s.routeLines; }],
          ['marker', 'Ball locator', on(s.landMarker !== false), () => { s.landMarker = s.landMarker === false; }],
          ['yellow', 'First-down line', on(s.yellowLine), () => { s.yellowLine = !s.yellowLine; }],
          ['crowd', 'Crowd volume', `${Math.round(s.crowdVol * 100)}%`, (k) => { s.crowdVol = clamp(Math.round((s.crowdVol + k * 0.1) * 10) / 10, 0, 1); }],
          ['sfx', 'Effects volume', `${Math.round(s.sfxVol * 100)}%`, (k) => { s.sfxVol = clamp(Math.round((s.sfxVol + k * 0.1) * 10) / 10, 0, 1); }],
          ['music', 'Music volume', `${Math.round(s.musicVol * 100)}%`, (k) => { s.musicVol = clamp(Math.round((s.musicVol + k * 0.1) * 10) / 10, 0, 1); }],
          ['q', 'Graphics (next game)', s.quality.toUpperCase(), (k) => { s.quality = cycle(['auto', 'low', 'medium', 'high'], s.quality, k); }],
          ['replay', 'Instant replays', on(s.replays !== false), () => { s.replays = s.replays === false; }],
          ['toetap', 'Toe-tap slow-mo', on(s.toeTap !== false), () => { s.toeTap = s.toeTap === false; }],
          ['gameday', 'Game day walk (RTG)', on(s.gameDay !== false), () => { s.gameDay = s.gameDay === false; }],
          ['helmet', 'Helmet cam', on(!!s.helmetView), () => { s.helmetView = !s.helmetView; }],
        ];
        rows.forEach(([id, label, val, fn], i) => {
          const col = i % 4, row = Math.floor(i / 4);
          p.stepper(id, 50 + col * 320, 210 + row * 150, 300, 62, label, val, (k) => { fn(k); app.applySettings(); });
        });
        p.button('back', 910, 810 + 0, 400, 110, 'DONE', { selected: true, display: true, weight: 400, size: 46, onClick: () => { app.persist(); if (p.data.back === 'pause') this.open('pause'); else this.open('title'); } });
      },
    });

    // ---------------- HOW TO PLAY ----------------
    P('howto', {
      w: 1.7, h: 1.17, px: 1360, draw: (g, p) => {
        p.bg('HOW TO PLAY', 'You are the quarterback. Everything is first person.');
        const col = (x, title, lines) => {
          p.text(title, x, 190, 30, COLORS.accent, 'left', '900');
          let y = 222;
          for (const l of lines) y = p.wrap(l, x, y, 600, 24, '#dfe5ef', 1.3) + 6;
        };
        if (app.input.touchMode) {
          col(50, 'QUARTERBACK', [
            'Pick a play from the play board, then tap HIKE.',
            'Hold THROW to power up, slide your thumb to aim at a receiver, and let go. The longer you hold, the harder you throw. Aim assist (Settings) helps it find your man.',
            'Run plays: stay in the pocket and the running back takes the handoff. On Read Option, tap PITCH to give it to him, or keep it and run.',
            'Cross the line of scrimmage and you become a runner: you cannot throw forward anymore.',
            'Wrapped up by a rusher? Tap BREAK FREE! as fast as you can. You can still throw while wrapped.',
          ]);
          col(700, 'RUNNING MOVES', [
            'Left thumb: touch anywhere on the left side to run. The further you push, the faster you go; push to the rim to sprint (watch stamina on the scoreboard).',
            'Right thumb: drag anywhere on the right side to look around.',
            'JUKE cuts toward the side you push the stick.  SPIN, TRUCK and STIFF ARM break tackles. JUMP hurdles a diving tackle.',
            'Running a route: a press corner jams you at the snap. JUKE one way then run the other, or tap SWIM. Run straight, then cut hard: he bites.',
            'Returns: tap FAIR CATCH before a punt comes down. Caught it deep? Hold KNEEL in the end zone for a touchback.',
            'The II button (top right) pauses. Turn your phone sideways for the best view.',
          ]);
          p.button('back', 910, 810, 400, 100, 'GOT IT', { selected: true, display: true, weight: 400, size: 44, onClick: () => this.open(p.data.back || 'title') });
          return;
        }
        col(50, 'QUARTERBACK', [
          'Pick a play from the play board. Before the snap, press X for a hot route (change any receiver\'s route). Press A to hike.',
          'The ball flies into your throwing hand. Hold GRIP, swing like a real throw, and let go. Aim assist (Settings) helps it find your receiver.',
          'Run plays: hold the ball out toward your running back as they run past to hand it off. On Read Option you choose: give or keep.',
          'Cross the line of scrimmage and you become a runner: you cannot throw forward anymore.',
          'Wrapped up? SHAKE both controllers hard (or mash buttons) for a chance to break free: strong players win more, and every tackle you break on a play makes the next one harder. A big hit at full speed puts you down, no shaking out of it. You can still throw while wrapped.',
        ]);
        col(700, 'RUNNING MOVES', [
          'Left stick runs (tilt a little to walk). Pump your arms like a real runner: the faster you swing them, the faster you go, up to a full sprint. Or hold the left trigger to sprint (watch stamina on your wrist).',
          'JUKE: press X, or really sidestep with your body.  SPIN: press B, or spin around for real.',
          'TRUCK: click the right stick, or duck your head while sprinting into a defender.',
          'STIFF ARM: punch your free hand at a tackler.  JUMP / HURDLE: flick the right stick up.',
          'Playing receiver or back? Press A to CALL FOR THE BALL. If you are open, the QB throws it to you. A yellow ring on the turf shows where the ball comes down.',
          'ROUTES: a press corner jams you at the snap. Beat him: lean or jab (X) one way, then go the other, or swing an arm up and over his hands (swim). Run your stem straight and fast, then cut hard with the stick; flick it the other way first and he bites.',
          'Kick returns: catch the ball with your hands. Raise a hand over your head to call a fair catch on punts.',
          'Tap Y (left controller) to pause. HOLD Y to recenter: forward becomes wherever you are looking. Check your WRIST for the score, clock, down and stamina.',
          'Between plays B talks trash: at their bench, or after the whistle in the face of the guy you beat. After a score B celebrates. Do it near an official and you may get a flag.',
        ]);
        p.button('back', 910, 810, 400, 100, 'GOT IT', { selected: true, display: true, weight: 400, size: 44, onClick: () => this.open(p.data.back || 'title') });
      },
    });

    // ---------------- SEASON ----------------
    P('season', {
      w: 1.7, h: 1.22, px: 1360, draw: (g, p) => {
        const save = app.save;
        let S = save.season;
        p.bg('SEASON', S ? `${teamName(teamById(S.team))} · ${S.schedule.length} games + playoffs` : 'Start a season with your team');
        if (!S) {
          p.wrap('Play a 10-game season with your player. Every other game in the league is simulated week by week. Finish in the top 4 to reach the playoffs, then win the Gridiron Bowl.', 50, 200, 1200, 30, '#dfe5ef');
          p.button('new', 50, 420, 600, 160, 'START SEASON', { selected: true, display: true, weight: 400, size: 60, sub: `as the ${teamName(teamById(app.profile.team))}`, onClick: () => { app.newSeason(); } });
          p.button('back', 50, 900, 300, 100, 'BACK', { onClick: () => this.open('title') });
          return;
        }
        const me = S.standings[S.team], myTeam = teamById(S.team);
        teamCard(p, myTeam, 50, 156, 620, 104, { label: `RECORD ${me.w}-${me.l} · ${me.pf} PF · ${me.pa} PA` });
        // schedule: striped rows, the current week highlighted with a white frame
        p.section('Schedule', 50, 274, 620, 36);
        S.schedule.forEach((gm, i) => {
          const y = 314 + i * 44;
          const t = teamById(gm.opp);
          const cur = i === S.week;
          g.fillStyle = cur ? 'rgba(255,255,255,0.2)' : i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)'; g.fillRect(50, y, 620, 42);
          if (cur) { g.lineWidth = 3; g.strokeStyle = '#fff'; g.strokeRect(51.5, y + 1.5, 617, 39); }
          p.text(`WK ${gm.week}`, 64, y + 21, 20, COLORS.dim, 'left', '700');
          teamMark(g, t, 162, y + 21, 34);
          p.text(`${gm.home ? 'vs' : '@'} ${teamName(t)}`, 188, y + 21, 23, '#fff', 'left', '600');
          if (gm.result) {
            const w = gm.result.us > gm.result.them;
            p.text(`${w ? 'W' : gm.result.us === gm.result.them ? 'T' : 'L'} ${gm.result.us}-${gm.result.them}`, 656, y + 21, 23, w ? COLORS.good : COLORS.bad, 'right', '700');
          }
        });
        // standings table
        const table = Object.entries(S.standings).sort((a, b) => (b[1].w - a[1].w) || ((b[1].pf - b[1].pa) - (a[1].pf - a[1].pa))).slice(0, 8);
        p.section('Standings', 700, 156, 610, 36);
        p.text('W-L', 1180, 174, 20, '#fff', 'center', '700'); p.text('DIFF', 1270, 174, 20, '#fff', 'center', '700');
        table.forEach(([id, r], i) => {
          const y = 196 + i * 50;
          const mine = id === S.team, t = teamById(id);
          g.fillStyle = mine ? teamCss(t.primary, 0.8, 0.85) : i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)'; g.fillRect(700, y, 610, 46);
          if (mine) { g.lineWidth = 3; g.strokeStyle = '#fff'; g.strokeRect(701.5, y + 1.5, 607, 43); }
          g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(700, y, 46, 46);
          p.text(String(i + 1), 723, y + 23, 22, '#fff', 'center', '700');
          teamMark(g, t, 776, y + 23, 38);
          p.text(`${t.city} ${t.name}`, 806, y + 23, 22, '#fff', 'left', mine ? '700' : '600');
          p.text(`${r.w}-${r.l}`, 1180, y + 23, 23, '#fff', 'center', '700');
          const diff = r.pf - r.pa;
          p.text(`${diff > 0 ? '+' : ''}${diff}`, 1270, y + 23, 22, diff >= 0 ? COLORS.good : COLORS.bad, 'center', '700');
        });
        const next = nextSeasonGame(S);
        if (next) {
          p.button('playwk', 700, 620, 610, 150, next.label, { selected: true, display: true, size: 46, sub: next.sub, onClick: () => app.playSeasonGame() });
          p.button('sim', 700, 790, 295, 90, 'SIM GAME', { onClick: () => app.simSeasonGame() });
        } else {
          p.text(S.champion ? 'GRIDIRON BOWL CHAMPIONS!' : 'SEASON OVER', 1005, 690, 44, S.champion ? '#ffd400' : '#fff', 'center', '800', DISPLAY);
        }
        p.button('newS', 1015, 790, 295, 90, 'NEW SEASON', { onClick: () => app.newSeason() });
        p.button('back', 50, 790, 300, 90, 'BACK', { onClick: () => this.open('title') });
        p.footer(app.input.xr ? [['A', 'Select'], ['Y', 'Pause']] : app.input.touchMode ? [['TAP', 'Select']] : [['CLICK', 'Select']]);
      },
    });

    // ---------------- PLAY CALL ----------------
    P('playcall', {
      w: 2.0, h: 1.15, px: 1600, draw: (g, p) => {
        const d = p.data;
        p.bg(d.twoPoint ? 'TWO-POINT TRY' : 'CALL YOUR PLAY', d.situation || '');
        const cats = PLAY_CATS.filter((c) => !(d.twoPoint && c === 'Special'));
        if (d.fourth && !p._fourthSet) { this.cat = 'Special'; p._fourthSet = true; }
        if (!cats.includes(this.cat)) this.cat = cats[0];
        cats.forEach((c, i) => p.button('cat' + c, 40, 170 + i * 92, 250, 80, c.toUpperCase(), { selected: this.cat === c, size: 28, onClick: () => { this.cat = c; this.page = 0; } }));
        p.button('flip', 40, 740, 250, 80, this.flip ? 'FLIPPED ⇄' : 'FLIP ⇄', { selected: this.flip, size: 28, onClick: () => { this.flip = !this.flip; } });
        const all = PLAYS.filter((pl) => pl.cat === this.cat);
        const PER = 8, pages = Math.max(1, Math.ceil(all.length / PER));
        this.page = Math.min(this.page || 0, pages - 1);
        const list = all.slice(this.page * PER, this.page * PER + PER);
        if (pages > 1) {
          p.button('pgPrev', 1010, 834, 130, 66, '◀', { size: 30, onClick: () => { this.page = (this.page + pages - 1) % pages; } });
          p.text(`PAGE ${this.page + 1} / ${pages} · ${all.length} PLAYS`, 1295, 867, 24, '#fff', 'center', '700');
          p.button('pgNext', 1450, 834, 130, 66, '▶', { size: 30, onClick: () => { this.page = (this.page + 1) % pages; } });
        }
        list.forEach((pl, i) => {
          const col = i % 4, row = Math.floor(i / 4);
          const x = 320 + col * 320, y = 160 + row * 334, w = 300, h = 318;
          let sub = FORMATIONS[pl.form].label;
          if (pl.type === 'fg') sub = `${d.fgDist} yards · ${Math.round(app.fgChance(d.fgDist) * 100)}% chance`;
          if (pl.type === 'punt') sub = 'Flip the field';
          p.button('play' + pl.id, x, y, w, h, '', {
            onClick: () => d.onPick && d.onPick(pl, this.flip),
            selected: d.last === pl.id,
            draw: (gg, bx, by, bw, bh) => {
              gg.fillStyle = '#fff'; gg.textAlign = 'left'; gg.textBaseline = 'middle';
              let fs = 28; gg.font = `800 ${fs}px ${FONT}`;
              while (fs > 18 && gg.measureText(pl.name.toUpperCase()).width > bw - 32) { fs--; gg.font = `800 ${fs}px ${FONT}`; }
              gg.fillText(pl.name.toUpperCase(), bx + 16, by + 32);
              gg.font = `500 20px ${FONT}`; gg.fillStyle = d.last === pl.id ? '#fff' : COLORS.dim;
              gg.fillText(sub, bx + 16, by + 62);
              drawPlayDiagram(gg, pl, bx + 12, by + 82, bw - 24, bh - 94, this.flip);
            },
          });
        });
        if (d.practice) p.button('pause', 40, 840, 250, 80, 'OPTIONS', { size: 26, onClick: () => app.pause() });
        p.text(d.fourth ? '4th down: go for it, punt, or kick it.' : 'Point and pull the trigger to call it · hot routes before the snap', 320, 867, 21, COLORS.dim, 'left', '500');
      },
    });

    // ---------------- HOT ROUTE (before the snap) ----------------
    P('hot', {
      w: 1.6, h: 1.0, px: 1280, draw: (g, p) => {
        const d = p.data, play = d.play;
        const T = d.targets || [];
        if (!T.includes(this.hotSel)) this.hotSel = T[0] || null;
        const sel = this.hotSel;
        p.bg('HOT ROUTE', play.userQB ? `${play.play.name} · pick a receiver, then a new route` : `${play.play.name} · pick your new route`);
        // the play as it stands now, with the selected player's route bold
        const pl = { ...play.play, routes: { ...play.play.routes, ...(play.hot || {}) } };
        drawPlayDiagram(g, pl, 40, 160, 520, 340, play.mir < 0, sel ? sel.slot : null);
        const slots = Object.keys(FORMATIONS[play.play.form].skill);
        T.forEach((a, i) => {
          const col = i % 2, row = Math.floor(i / 2);
          const c = DIAG_COLORS[slots.indexOf(a.slot) % DIAG_COLORS.length] || '#fff';
          p.button('rcv' + a.slot, 40 + col * 265, 520 + row * 84, 255, 74, a.isUser ? 'YOU' : `${a.slot} · #${a.number}`, {
            selected: a === sel, sub: (ROUTE_LABEL[a.routeName] || a.routeName).toUpperCase(),
            onClick: () => { this.hotSel = a; },
            draw: (gg, bx, by, bw, bh) => { gg.fillStyle = c; gg.beginPath(); gg.arc(bx + 26, by + bh / 2, 9, 0, Math.PI * 2); gg.fill(); },
          });
        });
        // which way "out" is for the selected player, so the icons point the right way
        const out = sel ? (Math.abs(sel.pos.x - play.ballX) < 1 ? play.mir : Math.sign(sel.pos.x - play.ballX)) : 1;
        HOT_ROUTES.forEach((name, i) => {
          const col = i % 4, row = Math.floor(i / 4);
          const on = !!sel && sel.routeName === name;
          p.button('rt' + name, 600 + col * 162, 160 + row * 104, 152, 96, '', {
            selected: on, disabled: !sel,
            onClick: () => { if (sel) d.onPick(sel, name); },
            draw: (gg, bx, by, bw, bh) => {
              drawRouteIcon(gg, name, bx + 10, by + 8, bw - 20, bh - 40, out, on ? '#14161b' : '#ffd400');
              gg.fillStyle = on ? '#14161b' : '#fff'; gg.font = `700 20px ${FONT}`; gg.textAlign = 'center'; gg.textBaseline = 'middle';
              gg.fillText((ROUTE_LABEL[name] || name).toUpperCase(), bx + bw / 2, by + bh - 17);
            },
          });
        });
        p.button('reset', 600, 704, 300, 76, 'RESET', { size: 30, onClick: () => d.onReset && d.onReset() });
        p.button('done', 940, 704, 300, 76, 'DONE', { selected: true, size: 34, onClick: () => d.onClose && d.onClose() });
      },
    });

    // ---------------- COIN TOSS ----------------
    P('coin', {
      w: 1.6, h: 1.0, px: 1280, draw: (g, p) => {
        const d = p.data;
        if (!d.user) {
          p.bg('COIN TOSS', 'Call it in the air!');
          p.button('heads', 120, 300, 480, 240, 'HEADS', { display: true, size: 80, onClick: () => d.onCall('heads') });
          p.button('tails', 680, 300, 480, 240, 'TAILS', { display: true, size: 80, onClick: () => d.onCall('tails') });
          return;
        }
        // game preview: the matchup, how the teams compare, then call the toss
        const away = d.home ? d.opp : d.user, home = d.home ? d.user : d.opp;
        p.bg('GAME PREVIEW', `${teamName(away)} at ${teamName(home)} · ${home.stadium}${d.weather ? ' · ' + d.weather : ''}`);
        teamCard(p, away, 40, 160, 470, 104, { label: 'AWAY' });
        teamCard(p, home, 770, 160, 470, 104, { label: 'HOME', flip: true });
        g.save(); g.translate(640, 230); g.transform(1, 0, -0.15, 1, 0, 0);
        g.font = `800 60px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.fillText('VS', 0, 0); g.restore();
        p.section('Rankings', 40, 288, 1200, 40);
        p.text(away.id, 840, 308, 22, '#fff', 'center', '700'); p.text(home.id, 1100, 308, 22, '#fff', 'center', '700');
        const rows = [
          ['OVERALL RATING', teamOvr(away), teamOvr(home), grade], ['OFFENSE RATING', away.off, home.off, grade], ['DEFENSE RATING', away.def, home.def, grade],
          ['TEAM OVERALL', teamOvr(away), teamOvr(home), String], ['STAR RATING', teamStars(away), teamStars(home), (v) => `${v} / 6`],
        ];
        rows.forEach(([label, a, b2, fmt], i) => {
          const y = 334 + i * 52;
          g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)'; g.fillRect(40, y, 1200, 48);
          p.text(label, 70, y + 24, 23, '#e9ecf1', 'left', '600');
          const cell = (v, x, better) => {
            if (better) { g.fillStyle = '#e8343a'; g.beginPath(); g.moveTo(x - 70, y + 14); g.lineTo(x - 54, y + 24); g.lineTo(x - 70, y + 34); g.closePath(); g.fill(); }
            p.text(fmt(v), x, y + 24, 25, '#fff', 'center', '700');
          };
          cell(a, 840, a > b2); cell(b2, 1100, b2 > a);
        });
        p.text('CALL THE TOSS', 640, 632, 24, COLORS.dim, 'center', '700');
        p.button('heads', 300, 656, 330, 104, 'HEADS', { display: true, size: 52, onClick: () => d.onCall('heads') });
        p.button('tails', 650, 656, 330, 104, 'TAILS', { display: true, size: 52, onClick: () => d.onCall('tails') });
      },
    });
    P('coinResult', {
      w: 1.3, h: 0.7, px: 1040, draw: (g, p) => {
        const d = p.data;
        p.bg(d.flip === 'heads' ? "IT'S HEADS" : "IT'S TAILS", d.won ? 'You won the toss!' : 'They won the toss and deferred. You receive.');
        if (d.won) {
          p.button('rec', 60, 220, 440, 240, 'RECEIVE', { display: true, weight: 400, size: 70, sub: 'Return the opening kick', onClick: () => d.onChoose('receive') });
          p.button('def', 540, 220, 440, 240, 'DEFER', { display: true, weight: 400, size: 70, sub: 'Get the ball in the 2nd half', onClick: () => d.onChoose('defer') });
        } else p.button('ok', 300, 240, 440, 200, "LET'S GO", { selected: true, display: true, weight: 400, size: 70, onClick: () => d.onChoose('receive') });
      },
    });

    // ---------------- PAT ----------------
    P('pat', {
      w: 1.3, h: 0.7, px: 1040, draw: (g, p) => {
        p.bg('TOUCHDOWN!', 'Kick it or go for two?');
        p.button('kick', 60, 220, 440, 240, 'KICK PAT', { display: true, weight: 400, size: 70, sub: '1 point · 96% automatic', onClick: () => p.data.onKick() });
        p.button('two', 540, 220, 440, 240, 'GO FOR 2', { display: true, weight: 400, size: 70, sub: 'One play from the 2', onClick: () => p.data.onTwo() });
      },
    });

    // ---------------- OPPONENT DRIVE ----------------
    P('oppDrive', {
      w: 1.5, h: 0.95, px: 1200, draw: (g, p) => {
        const d = p.data, r = d.res;
        const RES = d.mine
          ? { td: 'TOUCHDOWN!', fg: 'FIELD GOAL', punt: 'PUNT', int: 'INTERCEPTED', fumble: 'FUMBLE', downs: 'TURNOVER ON DOWNS', missfg: 'MISSED FIELD GOAL', safety: 'SAFETY', half: 'END OF HALF' }
          : { td: 'TOUCHDOWN', fg: 'FIELD GOAL', punt: 'PUNT', int: 'INTERCEPTED!', fumble: 'FUMBLE RECOVERED!', downs: 'STOPPED ON DOWNS!', missfg: 'MISSED FIELD GOAL', safety: 'SAFETY!', half: 'END OF HALF' };
        p.bg(`${d.team.name.toUpperCase()} BALL`, d.bench || (d.mine ? `Your offense, from the ${spotText(d.start)} · catch your breath on the sideline` : `Started at their ${spotText(d.start).replace('OWN ', '')} · your defense is on the field`));
        const good = d.mine ? ['td', 'fg'].includes(r.result) : ['int', 'fumble', 'downs', 'missfg', 'safety', 'punt'].includes(r.result);
        // result plate: team colour fading out, the result big, the drive summary on the right
        plate(g, 50, 160, 1100, 120, { color: d.team.primary, fade: true });
        g.fillStyle = good ? COLORS.good : COLORS.bad; g.fillRect(50, 160, 10, 120);
        teamMark(g, d.team, 120, 220, 92);
        p.text(RES[r.result] || r.result.toUpperCase(), 186, 222, 58, '#fff', 'left', '800', DISPLAY);
        p.text(`${r.plays} plays · ${Math.max(0, r.yards)} yds · ${Math.floor(r.timeUsed / 60)}:${String(Math.floor(r.timeUsed % 60)).padStart(2, '0')}`, 1120, 222, 26, '#fff', 'right', '700');
        p.section('Drive summary', 50, 300, 1100, 36);
        r.lines.slice(-4).forEach((l, i) => {
          const y = 342 + i * 52;
          g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)'; g.fillRect(50, y, 1100, 48);
          p.text(l, 72, y + 24, 25, '#e9ecf1', 'left', '600');
        });
        // on the bench: a button that sims straight to the quarter you go in
        const sw = d.onSkip ? 340 : 680;
        plate(g, 50, 618, sw, 110);
        p.text(d.scoreLine(), 50 + sw / 2, 673, d.onSkip ? 28 : 34, '#fff', 'center', '700');
        if (d.onSkip) p.button('skip', 410, 618, 320, 110, 'SKIP TO MY SNAPS', { size: 30, display: true, sub: 'Sim to when you go in', onClick: () => d.onSkip() });
        p.button('go', 760, 618, 390, 110, 'CONTINUE', { selected: true, display: true, size: 48, onClick: () => d.onContinue() });
      },
    });

    // ---------------- HALFTIME ----------------
    P('halftime', {
      w: 1.5, h: 0.95, px: 1200, draw: (g, p) => {
        const d = p.data;
        p.bg('HALFTIME', `${teamName(d.user)} ${d.score.user} · ${teamName(d.opp)} ${d.score.opp}`);
        scoreHeader(p, d.user, d.opp, d.score, 158);
        statBlock(p, d.stats, 40, 282);
        p.button('go', 760, 618, 400, 110, '2ND HALF', { selected: true, display: true, size: 48, onClick: () => d.onContinue() });
      },
    });

    // ---------------- GAME OVER ----------------
    P('gameover', {
      w: 1.6, h: 1.0, px: 1280, draw: (g, p) => {
        const d = p.data;
        p.bg(d.won ? 'VICTORY!' : d.tie ? 'TIE GAME' : 'FINAL', d.won ? 'Great win. The crowd is going home happy.' : d.tie ? 'Nobody blinked.' : 'Shake it off and get the next one.');
        scoreHeader(p, d.user, d.opp, d.score, 158);
        if (d.rtg) {
          const L = d.rtg;
          // grade box, XP and level, then the stat line
          plate(g, 40, 290, 240, 240, { light: true });
          p.text(L.film != null ? 'FILM GRADE' : 'GAME GRADE', 160, 322, 22, '#3a3f49', 'center', '700');
          if (L.film != null) p.text(`${L.snaps} snaps graded`, 160, 505, 18, '#3a3f49', 'center', '600');
          p.text(L.grade, 160, 430, 130, L.grade.startsWith('A') ? '#13894f' : L.grade === 'B' ? '#a07800' : '#c2410c', 'center', '800');
          plate(g, 300, 290, 940, 110, { color: THEME.team, fade: true });
          p.text(`+${L.xp} XP`, 330, 345, 60, '#fff', 'left', '800');
          if (L.levels) p.text(`LEVEL UP! +${L.levels * 3} upgrade points`, 1210, 345, 30, '#ffd400', 'right', '700');
          p.section(d.rtgPos, 300, 420, 940, 36);
          g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(300, 460, 940, 70);
          p.text(statLine(d.rtgPosId, L.stats), 320, 495, 30, '#fff', 'left', '600');
          // the week's goals: a star for each one you hit
          const goals = L.goals || [];
          goals.forEach((G, i) => {
            const x = 40 + i * 403, y = 546;
            g.fillStyle = G.done ? 'rgba(255,212,0,0.16)' : 'rgba(255,255,255,0.06)'; g.fillRect(x, y, 394, 82);
            g.fillStyle = G.done ? '#ffd400' : 'rgba(255,255,255,0.25)'; g.fillRect(x, y, 6, 82);
            goldStar(g, x + 42, y + 41, 44, G.done);
            p.wrap(G.text, x + 76, y + 26, 300, 21, G.done ? '#fff' : 'rgba(255,255,255,0.6)', 1.2);
          });
          const by = goals.length ? 646 : 590, bh = goals.length ? 112 : 120;
          if (L.trust) {
            // college: coach trust earned, and a promotion up the depth chart
            plate(g, 40, by, 760, bh, { color: L.promoted ? '#1f9d55' : '#2a62c9', fade: true });
            p.text(`COACH TRUST +${L.trust}`, 70, by + 38, 34, '#fff', 'left', '800');
            p.text(L.promoted ? `PROMOTED: you're now ${L.promoted.toUpperCase()}!` : L.gstars ? `${L.gstars} goal star${L.gstars > 1 ? 's' : ''}: +${L.gstars * 70} trust, +${L.gstars * 50} XP` : L.share < 1 ? 'Keep stacking games to climb the depth chart' : 'The coaches like what they see', 70, by + 84, 24, L.promoted ? '#ffd400' : 'rgba(255,255,255,0.9)', 'left', '700');
          } else if (L.recruit) {
            // high school: the goal stars are your recruiting rating
            plate(g, 40, by, 760, bh, { color: '#7a5a00', fade: true });
            p.text(`+${L.gstars} RECRUITING STAR${L.gstars === 1 ? '' : 'S'}`, 70, by + 36, 32, '#ffd400', 'left', '800');
            goldStars(g, 70, by + 82, L.recruit, 32, 5);
            p.text(`${L.recruit}-STAR PROSPECT`, 280, by + 82, 26, '#fff', 'left', '700');
          }
          p.button('cont', 840, by, 400, bh, 'CONTINUE', { selected: true, display: true, size: 48, onClick: () => d.onContinue() });
          return;
        }
        statBlock(p, d.stats, 40, 290);
        if (d.grade) p.text(`GAME GRADE  ${d.grade.letter}  ·  ${d.grade.n} snaps`, 1240, 308, 24, '#ffd400', 'right', '800');
        if (d.seasonNote) p.text(d.seasonNote, 40, 655, 28, COLORS.accent2, 'left', '700');
        p.button('cont', 840, 618, 400, 80, d.season ? 'SEASON' : 'MAIN MENU', { selected: true, display: true, size: 40, onClick: () => d.onContinue() });
        if (!d.season) p.button('again', 420, 618, 400, 80, 'REMATCH', { onClick: () => d.onRematch() });
      },
    });

    // ---------------- PAUSE ----------------
    P('pause', {
      w: 1.3, h: 0.9, px: 1040, draw: (g, p) => {
        const m = app.match;
        p.bg('PAUSED', m ? (m.practice ? 'Practice' : `${m.userTeam.id} ${m.score.user} - ${m.oppTeam.id} ${m.score.opp}`) : app.camp ? 'Showcase camp: quitting now means running the drills again later' : '');
        p.button('resume', 50, 170, 450, 110, 'RESUME', { selected: true, display: true, weight: 400, size: 50, onClick: () => app.resume() });
        p.button('settings', 540, 170, 450, 110, 'SETTINGS', { size: 34, onClick: () => this.open('settings', { back: 'pause' }) });
        if (app.input.xr) {
          p.button('howto', 50, 300, 300, 90, 'HOW TO PLAY', { size: 28, onClick: () => this.open('howto', { back: 'pause' }) });
          p.button('recenter', 370, 300, 300, 90, 'RECENTER VIEW', { size: 28, onClick: () => app.recenterView() });
          p.button('quit', 690, 300, 300, 90, 'QUIT TO MENU', { size: 28, onClick: () => app.quitToMenu() });
        } else {
          p.button('howto', 50, 300, 450, 90, 'HOW TO PLAY', { size: 30, onClick: () => this.open('howto', { back: 'pause' }) });
          p.button('quit', 540, 300, 450, 90, 'QUIT TO MENU', { size: 30, onClick: () => app.quitToMenu() });
        }
        if (m && m.practice) {
          p.text('Practice spot', 50, 430, 24, COLORS.dim, 'left', '700');
          [['Own 25', 25], ['Midfield', 50], ['Red zone', 80], ['Goal line', 97]].forEach(([l, y], i) => p.button('spot' + y, 50 + i * 238, 460, 220, 80, l, { selected: m.practiceSpot === y, size: 26, onClick: () => { app.resume(); m.setPracticeSpot(y); } }));
          p.text('Defense', 50, 580, 24, COLORS.dim, 'left', '700');
          [['Random', 'random'], ['Cover 1', 'cover1'], ['Cover 2', 'cover2'], ['Cover 3', 'cover3'], ['Blitz', 'blitz']].forEach(([l, c], i) => p.button('cov' + c, 50 + i * 190, 610, 176, 76, l, { selected: m.practiceCov === c, size: 24, onClick: () => { m.practiceCov = c; } }));
        } else if (app.targets) {
          p.button('restartT', 50, 430, 450, 90, 'RESTART RANGE', { size: 30, onClick: () => { app.resume(); app.targets.reset(); } });
        } else if (m) {
          // the score, as two team cards
          const ut = m.userTeam, ot = m.oppTeam;
          p.section(`${m.quarter > 4 ? 'Overtime' : ordinalQ(m.quarter)} · ${formatClockS(m.clock)}`, 50, 420, 940, 38);
          teamCard(p, ut, 50, 472, 380, 96, { label: 'YOU' });
          teamCard(p, ot, 610, 472, 380, 96, { label: 'OPPONENT', flip: true });
          plate(g, 440, 472, 160, 96, { light: true });
          p.text(`${m.score.user} - ${m.score.opp}`, 520, 520, 46, '#14161b', 'center', '700');
          if (m.goals) {
            m.goals.forEach((G, i) => {
              const x = 50 + i * 316, y = 578;
              g.fillStyle = G.done ? 'rgba(255,212,0,0.16)' : 'rgba(255,255,255,0.07)'; g.fillRect(x, y, 304, 64);
              goldStar(g, x + 30, y + 32, 34, G.done);
              const prog = G.stat ? ` (${Math.min(G.n, Math.round(goalValue(G, m.rstats)))}/${G.n})` : '';
              p.wrap(G.text + prog, x + 56, y + 20, 240, 18, G.done ? '#fff' : 'rgba(255,255,255,0.75)', 1.15);
            });
          }
        }
        if (!(m && m.practice)) p.footer(app.input.xr ? [['A', 'Select'], ['Y', 'Resume'], ['Y', 'Hold: recenter']] : app.input.touchMode ? [['TAP', 'Select']] : [['CLICK', 'Select'], ['ESC', 'Resume']]);
      },
    });

    // ---------------- TARGET PRACTICE RESULT ----------------
    P('targetDone', {
      w: 1.3, h: 0.75, px: 1040, draw: (g, p) => {
        const d = p.data;
        p.bg('ROUND OVER', `Level ${d.level}`);
        p.text(`${d.score} POINTS`, 60, 240, 90, '#fff', 'left', '400', DISPLAY);
        p.text(`${d.hits}/${d.throws} rings · Best ${d.best}`, 64, 320, 32, COLORS.accent2, 'left', '700');
        p.button('again', 60, 420, 300, 110, 'AGAIN', { selected: true, display: true, weight: 400, size: 46, onClick: () => d.onAgain() });
        p.button('next', 380, 420, 300, 110, 'NEXT LEVEL', { size: 30, onClick: () => d.onNext() });
        p.button('menu', 700, 420, 280, 110, 'MENU', { size: 30, onClick: () => d.onMenu() });
      },
    });
  }
}

function seasonLine(S) {
  const me = S.standings[S.team];
  return `${teamById(S.team).name} ${me.w}-${me.l} · ${S.week < S.schedule.length ? `Week ${S.week + 1}` : S.champion ? 'Champions!' : 'Playoffs'}`;
}

export function nextSeasonGame(S) {
  if (S.week < S.schedule.length) {
    const gm = S.schedule[S.week];
    return { label: `PLAY WEEK ${gm.week}`, sub: `${gm.home ? 'vs' : '@'} ${teamName(teamById(gm.opp))}`, opp: gm.opp, home: gm.home };
  }
  if (S.playoff && S.playoff.round !== 'done' && S.playoff.opp) {
    return { label: S.playoff.round === 'final' ? 'GRIDIRON BOWL' : 'PLAYOFF SEMIFINAL', sub: `vs ${teamName(teamById(S.playoff.opp))}`, opp: S.playoff.opp, home: true };
  }
  return null;
}

function statBlock(p, s, x, y) {
  const rows = [
    ['PASSING', `${s.comp}/${s.att} · ${Math.round(s.passYds)} yds · ${s.passTD} TD · ${s.ints} INT`],
    ['RUSHING', `${Math.round(s.rushYds)} yds · ${s.rushTD} TD`],
    ['SACKED', `${s.sacks} times · broke free ${s.brokenSacks || 0}`],
    ['MOVES', `${s.jukes || 0} jukes · ${s.spins || 0} spins · ${s.trucks || 0} trucks · ${s.stiffArms || 0} stiff arms`],
    ['LONGEST', `pass ${s.longPass || 0} · run ${s.longRun || 0}`],
  ];
  const w = p.pxW - 2 * x;
  p.section('Your stats', x, y, w, 36);
  rows.forEach(([k, v], i) => {
    const ry = y + 42 + i * 54;
    p.g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)'; p.g.fillRect(x, ry, w, 50);
    p.text(k, x + 20, ry + 25, 21, COLORS.dim, 'left', '700');
    p.text(v, x + 220, ry + 25, 26, '#fff', 'left', '600');
  });
  return y + 42 + rows.length * 54;
}

// Final or halftime score: both teams' cards with the score between them.
function scoreHeader(p, user, opp, score, y, mid) {
  const W = p.pxW, cw = (W - 100 - 220) / 2;
  teamCard(p, user, 40, y, cw, 104, { label: 'YOU' });
  teamCard(p, opp, W - 40 - cw, y, cw, 104, { label: 'OPPONENT', flip: true });
  plate(p.g, 40 + cw + 10, y, 200, 104, { light: true });
  p.text(`${score.user} - ${score.opp}`, W / 2, y + 50, 52, '#14161b', 'center', '700');
  if (mid) p.text(mid, W / 2, y + 128, 22, COLORS.dim, 'center', '700');
}

// Mini play diagram for the play board
const DIAG_COLORS = ['#ffd400', '#3ddcff', '#ff5ad1', '#7dff6a', '#ff8a3d'];

// A route's shape in a small box (hot route menu). out: +1 if "out" is to the right.
function drawRouteIcon(g, name, x, y, w, h, out, color) {
  const R = ROUTES[name];
  g.save();
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
  if (!R || R.block) {
    const cx = x + w / 2, cy = y + h * 0.7;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, cy - h * 0.35); g.moveTo(cx - 16, cy - h * 0.35); g.lineTo(cx + 16, cy - h * 0.35); g.stroke();
    g.restore(); return;
  }
  const pts = [[0, 0], ...R.pts.map(([xo, d]) => [xo, Math.min(d, 24)])];
  let x0 = 0, x1 = 0, d0 = 0, d1 = 1;
  for (const [px, pd] of pts) { x0 = Math.min(x0, px); x1 = Math.max(x1, px); d0 = Math.min(d0, pd); d1 = Math.max(d1, pd); }
  const k = Math.min(w / Math.max(8, x1 - x0), h / Math.max(6, d1 - d0));
  const cx = x + w / 2 - ((x0 + x1) / 2) * k * out, by = y + h - (0 - d0) * k - (h - (d1 - d0) * k) / 2;
  const P = ([px, pd]) => [cx + px * k * out, by - pd * k];
  g.beginPath();
  pts.forEach((q, i) => { const [sx, sy] = P(q); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
  g.stroke();
  const [lx, ly] = P(pts[pts.length - 1]);
  g.beginPath(); g.arc(lx, ly, 5, 0, Math.PI * 2); g.fill();
  const [sx, sy] = P(pts[0]); g.beginPath(); g.arc(sx, sy, 5, 0, Math.PI * 2); g.fill();
  g.restore();
}

function drawPlayDiagram(g, pl, x, y, w, h, flip, hilite = null) {
  g.save();
  roundRect(g, x, y, w, h, 12); g.fillStyle = '#20482a'; g.fill();
  g.beginPath(); roundRect(g, x, y, w, h, 12); g.clip();
  const mir = flip ? -1 : 1;
  const sx = w / 44, sy = h / 30; // 44 yds wide, 30 yds tall (from -8 to +22)
  const P = (xy, d) => [x + w / 2 + xy * mir * sx, y + h - (d + 8) * sy];
  // LOS
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2;
  const los = P(0, 0)[1]; g.beginPath(); g.moveTo(x, los); g.lineTo(x + w, los); g.stroke();
  if (pl.type === 'punt' || pl.type === 'fg') {
    g.fillStyle = '#fff'; g.font = disp(44, 900); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(pl.type === 'fg' ? '3 PTS' : 'PUNT', x + w / 2, y + h / 2 - 10);
    g.restore(); return;
  }
  const F = FORMATIONS[pl.form];
  // OL
  g.fillStyle = '#c9d1de';
  for (const s of OL_SLOTS) { const [px, py] = P(s.x, s.d); g.beginPath(); g.arc(px, py, 6, 0, Math.PI * 2); g.fill(); }
  // QB
  { const [px, py] = P(F.qb.x, F.qb.d); g.fillStyle = '#ffd400'; g.beginPath(); g.arc(px, py, 7, 0, Math.PI * 2); g.fill(); }
  const colors = DIAG_COLORS;
  let ci = 0;
  for (const [slot, spot] of Object.entries(F.skill)) {
    const [px, py] = P(spot.x, spot.d);
    const col = colors[ci++ % colors.length];
    g.fillStyle = col; g.beginPath(); g.arc(px, py, 7, 0, Math.PI * 2); g.fill();
    let rname = pl.routes[slot];
    if ((pl.type === 'run' || pl.type === 'option') && slot === 'RB') {
      g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.moveTo(px, py);
      for (const [rx, rd] of pl.run.path) { const q = P(rx, Math.min(rd, 20)); g.lineTo(q[0], q[1]); }
      g.stroke(); continue;
    }
    if (pl.type === 'qbrun') rname = rname || 'block';
    const R = ROUTES[rname];
    if (!R || R.block) { g.strokeStyle = '#9aa4b8'; g.lineWidth = 3; g.beginPath(); g.moveTo(px - 6, py - 10); g.lineTo(px + 6, py - 10); g.stroke(); continue; }
    let out = Math.sign(spot.x) || 1;
    g.strokeStyle = col; g.lineWidth = hilite ? (hilite === slot ? 7 : 2.5) : 3.5; g.beginPath(); g.moveTo(px, py);
    let last = [px, py];
    for (const [xo, d] of R.pts) { const q = P(spot.x + xo * out, Math.min(d, 21)); g.lineTo(q[0], q[1]); last = q; }
    g.stroke();
    g.beginPath(); g.arc(last[0], last[1], 4, 0, Math.PI * 2); g.fill();
  }
  if (pl.type === 'qbrun') {
    const [px, py] = P(F.qb.x, F.qb.d); const q = P(0, 14);
    g.strokeStyle = '#ffd400'; g.lineWidth = 4; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(px, py); g.lineTo(q[0], q[1]); g.stroke(); g.setLineDash([]);
  }
  g.restore();
}

// ---- art for the title tiles (all drawn here; no outside logos) ----
const ART = 'rgba(255,255,255,0.2)';
function monogramArt(team) {
  return (g, x, y, w, h) => {
    g.save();
    g.font = `700 ${Math.round(h * 1.45)}px ${LOGO}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.translate(x + w - 170, y + h * 1.08); g.transform(1, 0, -0.12, 1, 0, 0);
    g.lineWidth = 10; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.strokeText(team.name[0], 0, 0);
    g.fillStyle = teamCss(team.primary, 1.35); g.fillText(team.name[0], 0, 0);
    g.restore();
  };
}
function shieldPath(g, cx, cy, s) {
  g.beginPath();
  g.moveTo(cx - s * 0.8, cy - s * 0.9); g.quadraticCurveTo(cx, cy - s * 0.7, cx + s * 0.8, cy - s * 0.9);
  g.lineTo(cx + s * 0.8, cy + s * 0.1); g.quadraticCurveTo(cx + s * 0.75, cy + s * 0.75, cx, cy + s); g.quadraticCurveTo(cx - s * 0.75, cy + s * 0.75, cx - s * 0.8, cy + s * 0.1); g.closePath();
}
function badgeArt(lines, nStars) {
  return (g, x, y, w, h) => {
    const s = h * 0.5, cx = x + w - s * 1.05, cy = y + h * 0.5;
    shieldPath(g, cx, cy, s); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fill();
    g.lineWidth = s * 0.08; g.strokeStyle = ART; g.stroke();
    shieldPath(g, cx, cy, s * 0.84); g.lineWidth = s * 0.03; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.32)'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    lines.forEach((t, i) => {
      const big = i === lines.length - 1;
      g.font = `700 ${Math.round(s * (big ? (t.length > 6 ? 0.36 : 0.42) : 0.22))}px ${FONT}`;
      g.fillText(t, cx, cy - s * 0.1 + (lines.length > 1 ? (i - 0.5) * s * 0.36 : s * 0.08));
    });
    for (let i = 0; i < nStars; i++) {
      const sx = cx + (i - (nStars - 1) / 2) * s * 0.36, sy = cy + s * 0.48, r = s * 0.13;
      g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } g.closePath(); g.fill();
    }
  };
}
function clipboardArt(g, x, y, w, h) {
  const bw = h * 0.62, bh = h * 0.8, bx = x + w - bw - 40, by = y + h * 0.12;
  g.strokeStyle = ART; g.fillStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 6;
  g.fillRect(bx, by, bw, bh); g.strokeRect(bx, by, bw, bh);
  g.fillStyle = ART; g.fillRect(bx + bw * 0.3, by - 10, bw * 0.4, 22);
  g.lineWidth = 5; g.lineCap = 'round';
  const X = (cx, cy, r) => { g.beginPath(); g.moveTo(cx - r, cy - r); g.lineTo(cx + r, cy + r); g.moveTo(cx + r, cy - r); g.lineTo(cx - r, cy + r); g.stroke(); };
  const O = (cx, cy, r) => { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); };
  O(bx + bw * 0.28, by + bh * 0.7, 9); O(bx + bw * 0.5, by + bh * 0.72, 9); O(bx + bw * 0.72, by + bh * 0.7, 9);
  X(bx + bw * 0.3, by + bh * 0.3, 8); X(bx + bw * 0.7, by + bh * 0.34, 8);
  g.beginPath(); g.moveTo(bx + bw * 0.5, by + bh * 0.6); g.quadraticCurveTo(bx + bw * 0.55, by + bh * 0.35, bx + bw * 0.82, by + bh * 0.22); g.stroke();
}
function targetArt(g, x, y, w, h) {
  const cx = x + w - h * 0.55, cy = y + h * 0.5;
  g.lineWidth = 9; g.strokeStyle = ART;
  for (const r of [0.42, 0.29, 0.16]) { g.beginPath(); g.arc(cx, cy, h * r, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = ART; g.beginPath(); g.arc(cx, cy, h * 0.06, 0, Math.PI * 2); g.fill();
}
function jerseyArt(number) {
  return (g, x, y, w, h) => {
    const s = h * 0.46, cx = x + w - s * 1.3, cy = y + h * 0.52;
    g.beginPath();
    g.moveTo(cx - s * 0.35, cy - s); g.quadraticCurveTo(cx, cy - s * 0.78, cx + s * 0.35, cy - s);
    g.lineTo(cx + s * 1.0, cy - s * 0.72); g.lineTo(cx + s * 0.85, cy - s * 0.2); g.lineTo(cx + s * 0.6, cy - s * 0.3);
    g.lineTo(cx + s * 0.6, cy + s); g.lineTo(cx - s * 0.6, cy + s); g.lineTo(cx - s * 0.6, cy - s * 0.3);
    g.lineTo(cx - s * 0.85, cy - s * 0.2); g.lineTo(cx - s * 1.0, cy - s * 0.72); g.closePath();
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fill(); g.lineWidth = 6; g.strokeStyle = ART; g.stroke();
    g.font = `700 ${Math.round(s * 0.95)}px ${LOGO}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(255,255,255,0.3)';
    g.fillText(String(number), cx, cy + s * 0.6);
  };
}
function gearPath(g, cx, cy, r, teeth) {
  g.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2, a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2, rr = i % 2 ? r * 0.8 : r;
    g.lineTo(cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr); g.lineTo(cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr);
  }
  g.closePath();
  g.moveTo(cx + r * 0.38, cy); g.arc(cx, cy, r * 0.38, 0, Math.PI * 2, true);
}
function gearArt(g, x, y, w, h) {
  g.fillStyle = ART;
  gearPath(g, x + w - h * 0.42, y + h * 0.42, h * 0.34, 9); g.fill('evenodd');
  gearPath(g, x + w - h * 0.95, y + h * 0.72, h * 0.22, 8); g.fill('evenodd');
}
function headsetArt(g, x, y, w, h) {
  const cx = x + w - h * 0.62, cy = y + h * 0.48, hw = h * 0.5, hh = h * 0.3;
  g.fillStyle = ART; roundRect(g, cx - hw, cy - hh, hw * 2, hh * 2, hh * 0.5); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath(); g.arc(cx - hw * 0.45, cy + hh * 0.05, hh * 0.5, 0, Math.PI * 2); g.arc(cx + hw * 0.45, cy + hh * 0.05, hh * 0.5, 0, Math.PI * 2); g.fill();
  g.lineWidth = 8; g.strokeStyle = ART; g.beginPath(); g.moveTo(cx - hw, cy - hh * 0.3); g.quadraticCurveTo(cx, cy - hh * 2.4, cx + hw, cy - hh * 0.3); g.stroke();
}

// ---- team cards, as on a console matchup screen ----
// Letter grade for a 0-99 rating, as on a preview screen.
function grade(v) { return v >= 90 ? 'A+' : v >= 87 ? 'A' : v >= 84 ? 'A-' : v >= 81 ? 'B+' : v >= 78 ? 'B' : v >= 75 ? 'B-' : v >= 72 ? 'C+' : 'C'; }
function ordinalQ(q) { return ['1st', '2nd', '3rd', '4th'][q - 1] + ' quarter'; }
function formatClockS(t) { const s = Math.max(0, Math.ceil(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
export function teamOvr(t) { return Math.round((t.off + t.def) / 2); }
export function teamStars(t) { return Math.max(0.5, Math.min(6, Math.round((teamOvr(t) - 67) / 4.5 * 2) / 2)); }
// A team-colour plate fading to dark, with a white frame, the team's mark at the outer end,
// a small line (record, rank or HOME/AWAY) and the team name. flip puts the mark on the right.
function teamCard(p, team, x, y, w, h, o = {}) {
  const g = p.g;
  plate(g, x, y, w, h, { color: team.primary, fade: true, flip: o.flip });
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  const ms = h * 0.78, mx = o.flip ? x + w - h / 2 - 6 : x + h / 2 + 6;
  teamMark(g, team, mx, y + h / 2, ms);
  const tx = o.flip ? x + w - h - 14 : x + h + 14, al = o.flip ? 'right' : 'left';
  if (o.rank) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(o.flip ? x + w - 40 : x, y, 40, 30); p.text(String(o.rank), o.flip ? x + w - 20 : x + 20, y + 15, 20, '#fff', 'center', '700'); }
  p.text(o.label || team.city.toUpperCase(), tx, y + h * 0.3, Math.round(h * 0.19), 'rgba(255,255,255,0.88)', al, '600');
  let size = Math.round(h * 0.4);
  g.font = `700 ${size}px ${FONT}`;
  while (size > 18 && g.measureText(team.name.toUpperCase()).width > w - h - 40) { size--; g.font = `700 ${size}px ${FONT}`; }
  p.text(team.name.toUpperCase(), tx, y + h * 0.66, size, '#fff', al, '700');
}

// A team on a selection carousel: mark on a team-colour panel, city on a white plate, name on
// a dark one, stars, then OVR / OFF / DEF. Side cards are dimmed and pick that team when clicked.
function schoolCard(p, team, x, y, w, h, focus, onClick, id) {
  const g = p.g;
  const top = h * 0.44;
  g.save(); g.beginPath(); g.rect(x, y, w, top); g.clip();
  const gr = g.createLinearGradient(0, y, 0, y + top);
  gr.addColorStop(0, teamCss(team.primary, 1.25)); gr.addColorStop(1, teamCss(team.primary, 0.65));
  g.fillStyle = gr; g.fillRect(x, y, w, top);
  g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1;
  g.beginPath(); for (let k = 0; k < w; k += 14) { g.moveTo(x + k + 0.5, y); g.lineTo(x + k + 0.5, y + top); } for (let k = 0; k < top; k += 14) { g.moveTo(x, y + k + 0.5); g.lineTo(x + w, y + k + 0.5); } g.stroke();
  g.restore();
  // schools with their own logo show it big; the rest get the shield
  if (!drawLogo(g, team, x + w / 2, y + top / 2, top * 0.94)) teamMark(g, team, x + w / 2, y + top / 2, top * 0.78);
  const ph = h * 0.12;
  plate(g, x + 6, y + top + 4, w - 12, ph, { light: true });
  p.text(team.city.toUpperCase(), x + w / 2, y + top + 4 + ph / 2, Math.round(ph * 0.55), '#14161b', 'center', '700');
  plate(g, x + 6, y + top + 8 + ph, w - 12, ph * 0.9);
  p.text(team.name.toUpperCase(), x + w / 2, y + top + 8 + ph * 1.45, Math.round(ph * 0.5), '#d8dde6', 'center', '600');
  const nameBottom = y + top + 8 + ph * 1.9, boxTop = y + h - h * 0.19 - 8;
  const ss = Math.round(Math.min(h * 0.07, (boxTop - nameBottom) * 0.7));
  stars(g, x + w / 2 - ss * 3.45, (nameBottom + boxTop) / 2, teamStars(team), ss);
  statBoxes(g, x + 10, boxTop, w - 20, h * 0.19, [['OVR', teamOvr(team)], ['OFF', team.off], ['DEF', team.def]]);
  g.lineWidth = focus ? 5 : 2; g.strokeStyle = focus ? '#ffffff' : 'rgba(255,255,255,0.25)'; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  if (!focus) {
    const hover = p.hover === id;
    g.fillStyle = hover ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.5)'; g.fillRect(x, y, w, h);
    if (onClick) p.buttons.push({ id, x, y, w, h, onClick });
  }
}

