// Team logos: the artwork from the user's team cards, cut out as images (assets/logos). Each team
// with logos names them in team.logo:
//   mascot  the mascot logo (midfield, menus, team marks)
//   helmet  the logo as it sits on the helmet (the helmet decal)
// Images load once, at startup (preloadLogos). drawLogo returns false until a team's image is ready,
// so callers keep their old look for teams without logos.

const BASE = 'assets/logos/';
const IMGS = new Map(); // file -> { img, ready, failed, waiting: [callbacks], promise }

function load(file) {
  let e = IMGS.get(file);
  if (e) return e;
  e = { img: new Image(), ready: false, failed: false, waiting: [] };
  e.promise = new Promise((resolve) => {
    e.img.onload = () => { e.ready = true; for (const f of e.waiting) f(e.img); e.waiting = []; resolve(); };
    e.img.onerror = () => { e.failed = true; e.waiting = []; console.warn('logo missing:', file); resolve(); };
  });
  e.img.src = BASE + file;
  IMGS.set(file, e);
  return e;
}

// Start loading every logo of these teams; resolves when all are in (or failed).
export function preloadLogos(teams) {
  const ps = [];
  for (const t of teams) if (t.logo) for (const f of [t.logo.mascot, t.logo.helmet]) if (f) ps.push(load(f).promise);
  return Promise.all(ps);
}

export function hasLogo(team, kind = 'mascot') { return !!(team && team.logo && team.logo[kind]); }

// The loaded image, or null. onReady(img) is called once it loads, if it isn't in yet.
export function logoImage(team, kind = 'mascot', onReady = null) {
  if (!hasLogo(team, kind)) return null;
  const e = load(team.logo[kind]);
  if (e.ready) return e.img;
  if (onReady && !e.failed) e.waiting.push(onReady);
  return null;
}

// Draw a team's logo centred at (cx, cy), fitted in a size x size box. false if it isn't available.
export function drawLogo(g, team, cx, cy, size, kind = 'mascot') {
  const img = logoImage(team, kind);
  if (!img) return false;
  const k = size / Math.max(img.width, img.height);
  g.drawImage(img, cx - (img.width * k) / 2, cy - (img.height * k) / 2, img.width * k, img.height * k);
  return true;
}
