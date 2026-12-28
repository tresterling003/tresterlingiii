// Persistent profile, settings and season, stored in localStorage on the headset.
import { defaultProfile, TEAMS, STATS, STAT_MIN, STAT_MAX, STAT_BUDGET } from '../game/data.js';
import { migrateCareer } from '../game/rtg.js';

const KEY = 'gridiron-vr-save-v1';

export function defaultSettings() {
  return {
    turn: 'smooth',        // smooth | smoothFast | snap30 | snap45
    settingsV: 3,
    vignette: 'low',       // off | low | high
    aimAssist: 'medium',   // off | low | medium | high
    routeLines: true,
    landMarker: true,      // ring on the turf where a pass or kick comes down
    yellowLine: true,
    showBody: true,
    helmetView: false,     // helmet cam: the facemask framing your view
    gameDay: true,         // Road to Glory: walk the locker room and tunnel before home games
    seated: false,
    moveDir: 'head',       // head | hand
    armSwing: true,        // VR: pump your arms to run faster (the stick still steers)
    replays: true,         // instant replay after a big play
    toeTap: true,          // slow-motion toe-tap button prompt on sideline catches
    playDefense: 'MLB',    // Play Now: also play defense (MLB | CB1 | FS) or 'off'
    crowdVol: 0.9,
    sfxVol: 0.9,
    musicVol: 0.6,
    quality: 'auto',       // auto | low | medium | high
    difficulty: 'pro',
    quarterMin: 3,
    weather: 'day',       // night | day | snow | rain | sunset
  };
}

export function defaultSeason(teamId) {
  const others = TEAMS.filter((t) => t.id !== teamId).map((t) => t.id);
  // shuffle deterministic-ish
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const schedule = others.slice(0, 10).map((opp, i) => ({ week: i + 1, opp, home: i % 2 === 0, result: null }));
  const standings = {};
  for (const t of TEAMS) standings[t.id] = { w: 0, l: 0, pf: 0, pa: 0 };
  return { team: teamId, week: 0, schedule, standings, playoff: null, champion: false };
}

function sanitizeProfile(p) {
  const d = defaultProfile();
  const out = { ...d, ...p, stats: { ...d.stats, ...(p && p.stats) }, career: { ...d.career, ...(p && p.career) } };
  let sum = 0;
  for (const s of STATS) {
    out.stats[s.key] = Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(out.stats[s.key] || 70)));
    sum += out.stats[s.key];
  }
  if (sum > STAT_BUDGET) out.stats = { ...d.stats };
  out.number = Math.max(0, Math.min(99, out.number | 0));
  return out;
}

export function loadSave() {
  try {
    let raw = localStorage.getItem(KEY);
    if (raw) {
      raw = raw.replace(/"BAN"/g, '"COU"'); // the Bayou Bandits became the Bayou Cougars
      const s = JSON.parse(raw);
      return {
        profile: sanitizeProfile(s.profile),
        settings: migrateSettings({ ...defaultSettings(), ...s.settings }),
        season: s.season || null,
        rtg: migrateCareer(s.rtg),
        records: s.records || { longestPass: 0, longestRun: 0, mostPassYds: 0 },
      };
    }
  } catch (e) { /* corrupted save: start fresh */ }
  return { profile: defaultProfile(), settings: defaultSettings(), season: null, rtg: null, records: { longestPass: 0, longestRun: 0, mostPassYds: 0 } };
}

// Older saves defaulted to snap turning; smooth is the default now, so move them over once.
function migrateSettings(st) {
  if (!(st.settingsV >= 2)) { st.turn = 'smooth'; st.settingsV = 2; }
  if (!(st.settingsV >= 3)) { if (st.weather === 'night') st.weather = 'day'; st.settingsV = 3; } // the open-air day look is the new default
  return st;
}

export function writeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* storage full or blocked */ }
}
