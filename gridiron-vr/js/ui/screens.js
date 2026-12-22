// All menu screens, drawn as VR panels.
import { Panel, COLORS, FONT, DISPLAY, roundRect } from './panel.js';
import { TEAMS, teamById, teamName, ARCHETYPES, STATS, STAT_MIN, STAT_MAX, STAT_BUDGET, SKIN_TONES, GEAR_COLORS, FIRST_NAMES, LAST_NAMES,
  PLAYS, PLAY_CATS, FORMATIONS, ROUTES, OL_SLOTS, DIFFICULTY, QUARTER_OPTIONS, WEATHER, WEATHER_LABEL } from '../game/data.js';
import { hex, spotText, clamp } from '../core/util.js';
import { RTG_POS, RTG_ATTR_LABEL, RTG_ATTR_HELP, RTG_GAMES, posInfo, overall, xpToNext, nextGame, statLine, seasonDone } from '../game/rtg.js';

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
    if (name === 'creator') this.app.showPreview(true, p); else this.app.showPreview(false);
  }

  build() {
    const app = this.app;
    const P = (name, o) => (this.panels[name] = new Panel({ name, ...o }));

    // ---------------- TITLE ----------------
    P('title', {
      w: 1.6, h: 1.0, px: 1280, draw: (g, p) => {
        p.bg();
        const pr = app.profile, team = teamById(pr.team);
        g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        let ts = 112; g.font = `${ts}px ${DISPLAY}`;
        while (g.measureText('GRIDIRON VR').width > 670 && ts > 60) { ts -= 4; g.font = `${ts}px ${DISPLAY}`; }
        g.fillText('GRIDIRON VR', 56, 140);
        g.fillStyle = COLORS.accent; g.fillRect(60, 160, 420, 8);
        p.text('STADIUM LEGENDS', 60, 196, 30, COLORS.accent2, 'left', '800');
        // player card
        roundRect(g, 760, 52, 470, 150, 24); g.fillStyle = hex(team.primary); g.fill();
        p.text(String(pr.number), 800, 128, 92, 'rgba(255,255,255,0.35)', 'left', '900', DISPLAY);
        p.text(`${pr.first} ${pr.last}`.toUpperCase(), 905, 100, 38, '#fff', 'left', '900', DISPLAY);
        p.text(`${teamName(team)} · ${(ARCHETYPES.find((a) => a.id === pr.archetype) || ARCHETYPES[2]).label}`, 907, 146, 22, '#fff', 'left', '600');
        const c = pr.career;
        p.text(`Career: ${c.wins}-${c.losses} · ${c.passYds} pass yds · ${c.passTD + c.rushTD} TD`, 907, 178, 20, 'rgba(255,255,255,0.85)', 'left', '500');
        const B = (id, x, y, w, h, label, sub, fn, o = {}) => p.button(id, x, y, w, h, label, { sub, onClick: fn, display: true, weight: 400, size: 46, ...o });
        B('play', 60, 250, 360, 150, 'PLAY NOW', 'Exhibition game', () => this.open('exhibition'), { selected: true, size: 54 });
        B('rtg', 450, 250, 380, 150, 'ROAD TO GLORY', app.save.rtg ? `${posInfo(app.save.rtg.pos).label} · Season ${app.save.rtg.season} · Lv ${app.save.rtg.level}` : 'Your career at any position', () => this.open(app.save.rtg ? 'rtg' : 'rtgNew'), { size: 44 });
        B('season', 860, 250, 360, 150, 'SEASON', app.save.season ? seasonLine(app.save.season) : '10 games + playoffs', () => this.open('season'), { size: 46 });
        B('practice', 60, 430, 360, 120, 'PRACTICE', 'Any play, no clock', () => app.startPractice());
        B('targets', 450, 430, 380, 120, 'TARGET RANGE', 'Learn to throw', () => app.startTargets());
        B('creator', 860, 430, 360, 120, 'MY PLAYER', 'Create & customize', () => this.open('creator'));
        B('settings', 60, 580, 560, 100, 'SETTINGS', '', () => this.open('settings', { back: 'title' }), { size: 40 });
        B('howto', 660, 580, 560, 100, 'HOW TO PLAY', '', () => this.open('howto'), { size: 40 });
        p.text('An original game. All teams, players and the league are fictional.', 640, 736, 20, COLORS.dim, 'center', '500');
      },
    });

    // ---------------- ROAD TO GLORY ----------------
    P('rtgNew', {
      w: 1.8, h: 1.3, px: 1440, draw: (g, p) => {
        const d = (p.data.cfg ||= { pos: 'WR', team: app.profile.team });
        const pr = app.profile;
        p.bg('ROAD TO GLORY', `New career for ${pr.first} ${pr.last} · pick a position and a team`);
        RTG_POS.forEach((P2, i) => {
          const x = 50 + (i % 3) * 450, y = 180 + Math.floor(i / 3) * 210;
          p.button('pos' + P2.id, x, y, 430, 190, P2.label.toUpperCase(), { sub: P2.blurb, selected: d.pos === P2.id, display: true, weight: 400, size: 44, onClick: () => { d.pos = P2.id; } });
        });
        p.text(posInfo(d.pos).role === 'DEF' ? 'On defense you play their drives on the field; your offense is simulated.' : d.pos === 'QB' ? 'You run the offense; the opponent\'s drives are simulated.' : 'A computer QB runs the offense; you only play your own snaps.', 50, 625, 24, COLORS.accent2, 'left', '700');
        p.stepper('team', 50, 705, 520, 64, 'Drafted by', teamName(teamById(d.team)), (k) => { d.team = cycle(TEAMS.map((t) => t.id), d.team, k); });
        p.text('Your name, number and look come from MY PLAYER.', 620, 745, 22, COLORS.dim, 'left', '500');
        p.button('back', 50, 880, 300, 100, 'BACK', { onClick: () => this.open(app.save.rtg ? 'rtg' : 'title') });
        p.button('go', 900, 820, 490, 160, 'START CAREER', { selected: true, display: true, weight: 400, size: 58, onClick: () => { app.newRtgCareer(d.pos, d.team); this.open('rtg'); } });
      },
    });
    P('rtg', {
      w: 1.8, h: 1.3, px: 1440, draw: (g, p) => {
        const r = app.save.rtg;
        if (!r) { p.bg('ROAD TO GLORY', ''); return; }
        const pr = r.profile, team = teamById(pr.team), P2 = posInfo(r.pos);
        p.bg('ROAD TO GLORY', `Season ${r.season} · ${teamName(team)} · ${r.record.w}-${r.record.l}`);
        // player card
        roundRect(g, 50, 170, 640, 300, 26); g.fillStyle = hex(team.primary); g.fill();
        g.fillStyle = hex(team.secondary); g.fillRect(50, 440, 640, 30);
        p.text(String(pr.number), 80, 300, 130, 'rgba(255,255,255,0.3)', 'left', '900', DISPLAY);
        p.text(`${pr.first} ${pr.last}`.toUpperCase(), 250, 240, 50, '#fff', 'left', '400', DISPLAY);
        p.text(`${P2.label} · ${team.name}`, 252, 285, 26, '#fff', 'left', '700');
        p.text('OVR', 560, 330, 24, 'rgba(255,255,255,0.8)', 'center', '800');
        p.text(String(overall(r)), 560, 410, 86, '#fff', 'center', '400', DISPLAY);
        p.text(`LEVEL ${r.level}`, 80, 370, 30, '#fff', 'left', '800');
        roundRect(g, 80, 388, 400, 20, 10); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill();
        roundRect(g, 80, 388, 400 * Math.min(1, r.xp / xpToNext(r.level)), 20, 10); g.fillStyle = '#ffd400'; g.fill();
        p.text(`${r.xp} / ${xpToNext(r.level)} XP`, 80, 432, 20, '#fff', 'left', '600');
        // next game
        const ng = nextGame(r);
        if (ng) {
          const ot = teamById(ng.opp);
          p.text(`WEEK ${ng.week} OF ${RTG_GAMES}`, 730, 200, 24, COLORS.dim, 'left', '800');
          p.text(`${ng.home ? 'vs' : '@'} ${teamName(ot)}`.toUpperCase(), 730, 250, 40, '#fff', 'left', '400', DISPLAY);
          p.text(`${ot.stadium && !ng.home ? ot.stadium : team.stadium}`, 730, 288, 22, COLORS.dim, 'left', '600');
          p.button('play', 730, 310, 660, 160, `PLAY WEEK ${ng.week}`, { sub: P2.role === 'DEF' ? 'You play their drives on defense' : P2.id === 'QB' ? 'You run the offense' : 'Computer QB · you play your snaps', selected: true, display: true, weight: 400, size: 56, onClick: () => app.playRtgGame() });
        } else {
          p.text('SEASON COMPLETE', 730, 230, 44, COLORS.good, 'left', '400', DISPLAY);
          p.text(`Final record ${r.record.w}-${r.record.l} · +2 training points next season`, 730, 275, 24, '#fff', 'left', '600');
          p.button('next', 730, 310, 660, 160, `START SEASON ${r.season + 1}`, { selected: true, display: true, weight: 400, size: 52, onClick: () => { app.nextRtgSeason(); } });
        }
        // last game & totals
        let y = 530;
        if (r.last) {
          const lt = teamById(r.last.opp);
          p.text(`LAST GAME · ${r.last.won ? 'W' : r.last.tie ? 'T' : 'L'} ${r.last.score.user}-${r.last.score.opp} vs ${lt.name}`, 50, y, 24, COLORS.dim, 'left', '800');
          p.text(`Grade ${r.last.grade} · +${r.last.xp} XP · ${statLine(r.pos, r.last.stats)}`, 50, y + 40, 28, '#fff', 'left', '700');
          y += 100;
        }
        p.text(`SEASON ${r.season}`, 50, y, 24, COLORS.dim, 'left', '800');
        p.text(statLine(r.pos, r.seasonTotals), 50, y + 40, 28, '#fff', 'left', '700');
        p.text('CAREER', 50, y + 90, 24, COLORS.dim, 'left', '800');
        p.text(`${r.totals.games} games · ${statLine(r.pos, r.totals)}`, 50, y + 130, 28, '#fff', 'left', '700');
        p.button('up', 50, 900, 330, 100, r.points > 0 ? `UPGRADES (${r.points})` : 'UPGRADES', { selected: r.points > 0, size: 34, onClick: () => this.open('rtgUp') });
        p.button('look', 400, 900, 330, 100, 'COPY MY LOOK', { sub: 'Name, number & gear from My Player', size: 26, onClick: () => app.copyLookToRtg() });
        p.button('new', 750, 900, 300, 100, 'NEW CAREER', { size: 28, onClick: () => this.open('rtgNew', { cfg: { pos: r.pos, team: pr.team } }) });
        p.button('back', 1070, 900, 320, 100, 'MAIN MENU', { size: 30, onClick: () => this.open('title') });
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
        p.text('Tackle the ball carrier by running into him (grip for a surer tackle). Swim (juke) or spin to shed blockers.', 50, 740, 22, COLORS.dim, 'left', '500');
      },
    });

    // ---------------- EXHIBITION SETUP ----------------
    P('exhibition', {
      w: 1.6, h: 1.0, px: 1280, draw: (g, p) => {
        const d = (p.data.cfg ||= { user: app.profile.team, opp: TEAMS.find((t) => t.id !== app.profile.team).id, home: true });
        const s = app.settings;
        p.bg('PLAY NOW', 'Set up your game');
        const ut = teamById(d.user), ot = teamById(d.opp);
        const card = (x, team, label) => {
          roundRect(g, x, 170, 540, 170, 24); g.fillStyle = hex(team.primary); g.fill();
          g.fillStyle = hex(team.secondary); g.fillRect(x, 318, 540, 22);
          p.text(label, x + 24, 200, 22, 'rgba(255,255,255,0.85)', 'left', '700');
          p.text(team.city.toUpperCase(), x + 24, 240, 30, '#fff', 'left', '700');
          p.text(team.name.toUpperCase(), x + 24, 286, 56, '#fff', 'left', '400', DISPLAY);
          p.text(`OFF ${team.off} · DEF ${team.def}`, x + 516, 200, 20, '#fff', 'right', '700');
        };
        card(60, ut, 'YOUR TEAM'); card(680, ot, 'OPPONENT');
        p.button('u-', 60, 352, 260, 56, '◀ PREV', { onClick: () => { d.user = cycle(TEAMS.map((t) => t.id), d.user, -1); if (d.user === d.opp) d.user = cycle(TEAMS.map((t) => t.id), d.user, -1); } });
        p.button('u+', 340, 352, 260, 56, 'NEXT ▶', { onClick: () => { d.user = cycle(TEAMS.map((t) => t.id), d.user, 1); if (d.user === d.opp) d.user = cycle(TEAMS.map((t) => t.id), d.user, 1); } });
        p.button('o-', 680, 352, 260, 56, '◀ PREV', { onClick: () => { d.opp = cycle(TEAMS.map((t) => t.id), d.opp, -1); if (d.user === d.opp) d.opp = cycle(TEAMS.map((t) => t.id), d.opp, -1); } });
        p.button('o+', 960, 352, 260, 56, 'NEXT ▶', { onClick: () => { d.opp = cycle(TEAMS.map((t) => t.id), d.opp, 1); if (d.user === d.opp) d.opp = cycle(TEAMS.map((t) => t.id), d.opp, 1); } });
        p.stepper('home', 60, 470, 360, 64, 'Stadium', d.home ? 'HOME' : 'AWAY', () => { d.home = !d.home; });
        p.stepper('diff', 460, 470, 360, 64, 'Difficulty', DIFFICULTY[s.difficulty].label, (k) => { s.difficulty = cycle(Object.keys(DIFFICULTY), s.difficulty, k); app.persist(); });
        p.stepper('qtr', 860, 470, 360, 64, 'Quarter length', `${s.quarterMin} MIN`, (k) => { s.quarterMin = cycle(QUARTER_OPTIONS, s.quarterMin, k); app.persist(); });
        p.stepper('wx', 60, 590, 560, 64, 'Weather', WEATHER_LABEL[s.weather], (k) => { s.weather = cycle(WEATHER, s.weather, k); app.persist(); });
        p.button('back', 60, 690, 300, 90, 'BACK', { onClick: () => this.open('title') });
        p.button('go', 660, 590, 560, 190, 'KICKOFF!', { selected: true, display: true, weight: 400, size: 80, onClick: () => app.startGame({ mode: 'exhibition', user: d.user, opp: d.opp, userHome: d.home }) });
      },
    });

    // ---------------- CREATE PLAYER ----------------
    P('creator', {
      w: 1.8, h: 1.2, px: 1440, draw: (g, p) => {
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
        p.stepper('ht', X, 720, 400, 62, 'Height', `${Math.floor(pr.heightCm / 30.48)}'${Math.round((pr.heightCm / 2.54) % 12)}"`, (k) => { pr.heightCm = clamp(pr.heightCm + k * 3, 173, 203); });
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
      w: 1.7, h: 1.1, px: 1360, draw: (g, p) => {
        const s = app.settings;
        p.bg('SETTINGS', 'Comfort, controls, audio, graphics');
        const on = (b) => (b ? 'ON' : 'OFF');
        const rows = [
          ['turn', 'Turning', { snap30: 'SNAP 30°', snap45: 'SNAP 45°', smooth: 'SMOOTH' }[s.turn], (k) => { s.turn = cycle(['snap30', 'snap45', 'smooth'], s.turn, k); }],
          ['vig', 'Comfort vignette', s.vignette.toUpperCase(), (k) => { s.vignette = cycle(['off', 'low', 'high'], s.vignette, k); }],
          ['move', 'Move direction', s.moveDir === 'head' ? 'WHERE I LOOK' : 'LEFT HAND', () => { s.moveDir = s.moveDir === 'head' ? 'hand' : 'head'; }],
          ['aim', 'Throw aim assist', s.aimAssist.toUpperCase(), (k) => { s.aimAssist = cycle(['off', 'low', 'medium', 'high'], s.aimAssist, k); }],
          ['seat', 'Seated play', on(s.seated), () => { s.seated = !s.seated; }],
          ['body', 'Show my body', on(s.showBody), () => { s.showBody = !s.showBody; }],
          ['routes', 'Route lines', on(s.routeLines), () => { s.routeLines = !s.routeLines; }],
          ['yellow', 'First-down line', on(s.yellowLine), () => { s.yellowLine = !s.yellowLine; }],
          ['crowd', 'Crowd volume', `${Math.round(s.crowdVol * 100)}%`, (k) => { s.crowdVol = clamp(Math.round((s.crowdVol + k * 0.1) * 10) / 10, 0, 1); }],
          ['sfx', 'Effects volume', `${Math.round(s.sfxVol * 100)}%`, (k) => { s.sfxVol = clamp(Math.round((s.sfxVol + k * 0.1) * 10) / 10, 0, 1); }],
          ['music', 'Music volume', `${Math.round(s.musicVol * 100)}%`, (k) => { s.musicVol = clamp(Math.round((s.musicVol + k * 0.1) * 10) / 10, 0, 1); }],
          ['ann', 'PA announcer', on(s.announcer), () => { s.announcer = !s.announcer; }],
          ['q', 'Graphics (next game)', s.quality.toUpperCase(), (k) => { s.quality = cycle(['auto', 'low', 'medium', 'high'], s.quality, k); }],
        ];
        rows.forEach(([id, label, val, fn], i) => {
          const col = i % 3, row = Math.floor(i / 3);
          p.stepper(id, 50 + col * 430, 210 + row * 150, 400, 62, label, val, (k) => { fn(k); app.applySettings(); });
        });
        p.button('back', 910, 810 + 0, 400, 110, 'DONE', { selected: true, display: true, weight: 400, size: 46, onClick: () => { app.persist(); if (p.data.back === 'pause') this.open('pause'); else this.open('title'); } });
      },
    });

    // ---------------- HOW TO PLAY ----------------
    P('howto', {
      w: 1.7, h: 1.1, px: 1360, draw: (g, p) => {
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
            'Left thumb: touch anywhere on the left side to run. Push the stick to the rim to sprint (watch stamina on the scoreboard).',
            'Right thumb: drag anywhere on the right side to look around.',
            'JUKE cuts toward the side you push the stick.  SPIN, TRUCK and STIFF ARM break tackles. JUMP hurdles a diving tackle.',
            'Returns: tap FAIR CATCH before a punt comes down. Caught it deep? Hold KNEEL in the end zone for a touchback.',
            'The II button (top right) pauses. Turn your phone sideways for the best view.',
          ]);
          p.button('back', 910, 920, 400, 100, 'GOT IT', { selected: true, display: true, weight: 400, size: 44, onClick: () => this.open(p.data.back || 'title') });
          return;
        }
        col(50, 'QUARTERBACK', [
          'Pick a play from the play board. Press A to hike.',
          'The ball flies into your throwing hand. Hold GRIP, swing like a real throw, and let go. Aim assist (Settings) helps it find your receiver.',
          'Run plays: hold the ball out toward your running back as he runs past to hand it off. On Read Option you choose: give or keep.',
          'Cross the line of scrimmage and you become a runner: you cannot throw forward anymore.',
          'Wrapped up by a rusher? SHAKE both controllers hard (or mash buttons) to break the sack. You can still throw while wrapped.',
        ]);
        col(700, 'RUNNING MOVES', [
          'Left stick runs. Click the stick or hold the left trigger to sprint (watch stamina on your wrist).',
          'JUKE: press X, or really sidestep with your body.  SPIN: press B, or spin around for real.',
          'TRUCK: click the right stick, or duck your head while sprinting into a defender.',
          'STIFF ARM: punch your free hand at a tackler.  HURDLE: press A to jump over a diving tackle.',
          'Kick returns: catch the ball with your hands. Raise a hand over your head to call a fair catch on punts.',
          'Tap Y (left controller) to pause. HOLD Y to recenter: forward becomes wherever you are looking. Check your WRIST for the score, clock, down and stamina.',
        ]);
        p.button('back', 910, 920, 400, 100, 'GOT IT', { selected: true, display: true, weight: 400, size: 44, onClick: () => this.open(p.data.back || 'title') });
      },
    });

    // ---------------- SEASON ----------------
    P('season', {
      w: 1.7, h: 1.1, px: 1360, draw: (g, p) => {
        const save = app.save;
        let S = save.season;
        p.bg('SEASON', S ? `${teamName(teamById(S.team))} · ${S.schedule.length} games + playoffs` : 'Start a season with your team');
        if (!S) {
          p.wrap('Play a 10-game season with your player. Every other game in the league is simulated week by week. Finish in the top 4 to reach the playoffs, then win the Gridiron Bowl.', 50, 200, 1200, 30, '#dfe5ef');
          p.button('new', 50, 420, 600, 160, 'START SEASON', { selected: true, display: true, weight: 400, size: 60, sub: `as the ${teamName(teamById(app.profile.team))}`, onClick: () => { app.newSeason(); } });
          p.button('back', 50, 900, 300, 100, 'BACK', { onClick: () => this.open('title') });
          return;
        }
        const me = S.standings[S.team];
        p.text(`RECORD ${me.w}-${me.l}`, 50, 200, 48, '#fff', 'left', '400', DISPLAY);
        p.text(`Points ${me.pf} for · ${me.pa} against`, 50, 244, 24, COLORS.dim, 'left', '600');
        // schedule list
        S.schedule.forEach((gm, i) => {
          const y = 280 + i * 44;
          const t = teamById(gm.opp);
          const cur = i === S.week;
          if (cur) { roundRect(g, 44, y - 4, 620, 40, 10); g.fillStyle = COLORS.cardHi; g.fill(); }
          p.text(`WK ${gm.week}`, 56, y + 16, 22, COLORS.dim, 'left', '700');
          p.text(`${gm.home ? 'vs' : '@'} ${teamName(t)}`, 150, y + 16, 24, '#fff', 'left', '700');
          if (gm.result) {
            const w = gm.result.us > gm.result.them;
            p.text(`${w ? 'W' : gm.result.us === gm.result.them ? 'T' : 'L'} ${gm.result.us}-${gm.result.them}`, 650, y + 16, 24, w ? COLORS.good : COLORS.bad, 'right', '800');
          }
        });
        // standings
        const table = Object.entries(S.standings).sort((a, b) => (b[1].w - a[1].w) || ((b[1].pf - b[1].pa) - (a[1].pf - a[1].pa))).slice(0, 8);
        p.text('STANDINGS', 720, 200, 26, COLORS.dim, 'left', '800');
        table.forEach(([id, r], i) => {
          const y = 240 + i * 46;
          const mine = id === S.team;
          roundRect(g, 714, y - 6, 590, 40, 10); g.fillStyle = mine ? 'rgba(255,90,31,0.35)' : COLORS.card; g.fill();
          p.text(`${i + 1}. ${teamById(id).city} ${teamById(id).name}`, 730, y + 14, 23, '#fff', 'left', mine ? '900' : '600');
          p.text(`${r.w}-${r.l}`, 1290, y + 14, 23, '#fff', 'right', '800');
        });
        const next = nextSeasonGame(S);
        if (next) {
          p.button('playwk', 720, 640, 580, 140, next.label, { selected: true, display: true, weight: 400, size: 46, sub: next.sub, onClick: () => app.playSeasonGame() });
          p.button('sim', 720, 800, 280, 90, 'SIM GAME', { onClick: () => app.simSeasonGame() });
        } else {
          p.text(S.champion ? 'GRIDIRON BOWL CHAMPIONS!' : 'Season over', 1010, 700, 44, S.champion ? '#ffd400' : '#fff', 'center', '400', DISPLAY);
        }
        p.button('newS', 1020, 800, 280, 90, 'NEW SEASON', { onClick: () => app.newSeason() });
        p.button('back', 50, 900, 300, 100, 'BACK', { onClick: () => this.open('title') });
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
        cats.forEach((c, i) => p.button('cat' + c, 40, 170 + i * 92, 250, 80, c.toUpperCase(), { selected: this.cat === c, size: 28, onClick: () => { this.cat = c; } }));
        p.button('flip', 40, 740, 250, 80, this.flip ? 'FLIPPED ⇄' : 'FLIP ⇄', { selected: this.flip, size: 28, onClick: () => { this.flip = !this.flip; } });
        const list = PLAYS.filter((pl) => pl.cat === this.cat);
        list.forEach((pl, i) => {
          const col = i % 3, row = Math.floor(i / 3);
          const x = 320 + col * 420, y = 170 + row * 330, w = 400, h = 310;
          let sub = FORMATIONS[pl.form].label;
          if (pl.type === 'fg') sub = `${d.fgDist} yards · ${Math.round(app.fgChance(d.fgDist) * 100)}% chance`;
          if (pl.type === 'punt') sub = 'Flip the field';
          p.button('play' + pl.id, x, y, w, h, '', {
            onClick: () => d.onPick && d.onPick(pl, this.flip),
            selected: d.last === pl.id,
            draw: (gg, bx, by, bw, bh) => {
              gg.fillStyle = '#fff'; gg.font = `800 30px ${FONT}`; gg.textAlign = 'left'; gg.textBaseline = 'middle';
              gg.fillText(pl.name.toUpperCase(), bx + 20, by + 34);
              gg.font = `500 21px ${FONT}`; gg.fillStyle = d.last === pl.id ? '#fff' : COLORS.dim;
              gg.fillText(sub, bx + 20, by + 66);
              drawPlayDiagram(gg, pl, bx + 16, by + 88, bw - 32, bh - 104, this.flip);
            },
          });
        });
        if (d.practice) p.button('pause', 40, 840, 250, 80, 'OPTIONS', { size: 26, onClick: () => app.pause() });
        p.text(d.fourth ? '4th down: go for it, punt, or kick it.' : 'Point and pull the trigger to call it.', 1580, 1080, 22, COLORS.dim, 'right', '500');
      },
    });

    // ---------------- COIN TOSS ----------------
    P('coin', {
      w: 1.3, h: 0.7, px: 1040, draw: (g, p) => {
        p.bg('COIN TOSS', 'Call it in the air!');
        p.button('heads', 60, 220, 440, 240, 'HEADS', { display: true, weight: 400, size: 80, onClick: () => p.data.onCall('heads') });
        p.button('tails', 540, 220, 440, 240, 'TAILS', { display: true, weight: 400, size: 80, onClick: () => p.data.onCall('tails') });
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
        p.bg(`${d.team.name.toUpperCase()} BALL`, d.mine ? `Your offense, from the ${spotText(d.start)} · catch your breath on the sideline` : `Started at their ${spotText(d.start).replace('OWN ', '')} · your defense is on the field`);
        const good = d.mine ? ['td', 'fg'].includes(r.result) : ['int', 'fumble', 'downs', 'missfg', 'safety', 'punt'].includes(r.result);
        roundRect(g, 50, 170, 1100, 120, 20); g.fillStyle = good ? 'rgba(56,217,150,0.2)' : 'rgba(255,93,93,0.18)'; g.fill();
        p.text(RES[r.result] || r.result.toUpperCase(), 80, 230, 64, good ? COLORS.good : COLORS.bad, 'left', '400', DISPLAY);
        p.text(`${r.plays} plays · ${Math.max(0, r.yards)} yds · ${Math.floor(r.timeUsed / 60)}:${String(Math.floor(r.timeUsed % 60)).padStart(2, '0')}`, 1120, 230, 26, '#fff', 'right', '700');
        let y = 320;
        for (const l of r.lines.slice(-4)) { p.text('• ' + l, 70, y, 26, '#dfe5ef', 'left', '500'); y += 44; }
        p.text(d.scoreLine(), 70, 560, 36, '#fff', 'left', '400', DISPLAY);
        p.button('go', 760, 600, 390, 120, 'CONTINUE', { selected: true, display: true, weight: 400, size: 50, onClick: () => d.onContinue() });
      },
    });

    // ---------------- HALFTIME ----------------
    P('halftime', {
      w: 1.5, h: 0.95, px: 1200, draw: (g, p) => {
        const d = p.data;
        p.bg('HALFTIME', `${d.user.name} ${d.score.user} · ${d.opp.name} ${d.score.opp}`);
        statBlock(p, d.stats, 60, 200);
        p.button('go', 760, 600, 390, 120, '2ND HALF', { selected: true, display: true, weight: 400, size: 50, onClick: () => d.onContinue() });
      },
    });

    // ---------------- GAME OVER ----------------
    P('gameover', {
      w: 1.6, h: 1.0, px: 1280, draw: (g, p) => {
        const d = p.data;
        p.bg(d.won ? 'VICTORY!' : d.tie ? 'TIE GAME' : 'FINAL', `${teamName(d.user)} ${d.score.user}  ·  ${teamName(d.opp)} ${d.score.opp}`);
        if (d.rtg) {
          const L = d.rtg;
          p.text('GAME GRADE', 60, 210, 26, COLORS.dim, 'left', '800');
          p.text(L.grade, 60, 330, 120, L.grade.startsWith('A') ? COLORS.good : L.grade === 'B' ? '#ffd400' : COLORS.accent2, 'left', '400', DISPLAY);
          p.text(`+${L.xp} XP`, 300, 300, 56, '#fff', 'left', '400', DISPLAY);
          if (L.levels) p.text(`LEVEL UP! +${L.levels * 3} upgrade points`, 300, 345, 30, COLORS.good, 'left', '800');
          p.text(d.rtgPos, 60, 430, 26, COLORS.dim, 'left', '800');
          p.text(statLine(d.rtgPosId, L.stats), 60, 475, 32, '#fff', 'left', '700');
          p.button('cont', 820, 600, 400, 130, 'CONTINUE', { selected: true, display: true, weight: 400, size: 52, onClick: () => d.onContinue() });
          return;
        }
        statBlock(p, d.stats, 60, 200);
        if (d.seasonNote) p.text(d.seasonNote, 60, 640, 30, COLORS.accent2, 'left', '800');
        p.button('cont', 820, 560, 400, 110, d.season ? 'SEASON' : 'MAIN MENU', { selected: true, display: true, weight: 400, size: 48, onClick: () => d.onContinue() });
        if (!d.season) p.button('again', 820, 690, 400, 90, 'REMATCH', { onClick: () => d.onRematch() });
      },
    });

    // ---------------- PAUSE ----------------
    P('pause', {
      w: 1.3, h: 0.9, px: 1040, draw: (g, p) => {
        const m = app.match;
        p.bg('PAUSED', m ? (m.practice ? 'Practice' : `${m.userTeam.id} ${m.score.user} - ${m.oppTeam.id} ${m.score.opp}`) : '');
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
        }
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
  rows.forEach(([k, v], i) => {
    p.text(k, x, y + i * 72, 24, COLORS.dim, 'left', '800');
    p.text(v, x + 200, y + i * 72, 30, '#fff', 'left', '700');
  });
}

// Mini play diagram for the play board
function drawPlayDiagram(g, pl, x, y, w, h, flip) {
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
    g.fillStyle = '#fff'; g.font = `900 44px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(pl.type === 'fg' ? '3 PTS' : 'PUNT', x + w / 2, y + h / 2 - 10);
    g.restore(); return;
  }
  const F = FORMATIONS[pl.form];
  // OL
  g.fillStyle = '#c9d1de';
  for (const s of OL_SLOTS) { const [px, py] = P(s.x, s.d); g.beginPath(); g.arc(px, py, 6, 0, Math.PI * 2); g.fill(); }
  // QB
  { const [px, py] = P(F.qb.x, F.qb.d); g.fillStyle = '#ffd400'; g.beginPath(); g.arc(px, py, 7, 0, Math.PI * 2); g.fill(); }
  const colors = ['#ffd400', '#3ddcff', '#ff5ad1', '#7dff6a', '#ff8a3d'];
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
    g.strokeStyle = col; g.lineWidth = 3.5; g.beginPath(); g.moveTo(px, py);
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
