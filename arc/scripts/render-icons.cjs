/** Renders the ARC app icons. */
const { chromium } = require('playwright');
const fs = require('fs');
function cat(cx, w, h, base, steps = 240) {
  let lo = 1, hi = 9000;
  for (let i = 0; i < 90; i++) { const a = (lo + hi) / 2; (a * (Math.cosh(w / a) - 1) > h) ? lo = a : hi = a; }
  const a = (lo + hi) / 2, pts = [];
  for (let i = 0; i <= steps; i++) { const x = -w + (2 * w * i) / steps; pts.push([cx + x, base - h + a * (Math.cosh(x / a) - 1)]); }
  return pts;
}
function offset(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty);
    let nx = -ty / L, ny = tx / L;
    if (ny < 0) { nx = -nx; ny = -ny; }
    return [p[0] + nx * d, p[1] + ny * d];
  });
}
const P = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
const band = (c, d1, d2) => `${P(offset(c, d1))} ${P(offset(c, d2).reverse()).replace(/^M/, 'L')} Z`;
const region = (c, d, base) => { const e = offset(c, d); return `${P(e)} L ${e.at(-1)[0].toFixed(1)},${base} L ${e[0][0].toFixed(1)},${base} Z`; };

/** ARC mark: a double-lane catenary arch with a lower arch as the A's crossbar (track lanes). */
function mark(ink, bg, id = 'm') {
  const BASE = 860, T = 72, G = 26, T2 = 42;
  const main = cat(512, 380, 600, BASE + 60);
  const cross = cat(512, 440, 285, BASE + 60);
  return `<defs>
    <clipPath id="${id}b"><rect x="0" y="0" width="1024" height="${BASE}"/></clipPath>
    <clipPath id="${id}o"><path d="${region(main, T - 1, BASE)}"/></clipPath>
  </defs>
  <g clip-path="url(#${id}b)">
    <path fill="${ink}" d="${band(main, 0, T)}"/>
    <path fill="${ink}" d="${band(main, T + G, T + G + T2)}"/>
    <g clip-path="url(#${id}o)">
      <path fill="${bg}" d="${band(cross, -T / 2 - G, T / 2 + G + T2 + G)}"/>
      <path fill="${ink}" d="${band(cross, -T / 2, T / 2)}"/>
      <path fill="${ink}" d="${band(cross, T / 2 + G, T / 2 + G + T2)}"/>
    </g>
  </g>`;
}
// mark spans y = 320..860 → center 590
const icon = (bgFill, bgDefs, ink, knock, s = 0.9, size = 1024) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${bgDefs}<rect width="1024" height="1024" fill="${bgFill}"/><g transform="translate(512 ${512 + 6}) scale(${s}) translate(-512 -590)">${mark(ink, knock)}</g></svg>`;
const darkDefs = `<defs><radialGradient id="bg" cx="50%" cy="16%" r="100%"><stop offset="0" stop-color="#1C1F15"/><stop offset=".6" stop-color="#0B0C0A"/><stop offset="1" stop-color="#050506"/></radialGradient></defs>`;
const VOLT = (s, size) => icon('#D4FF3A', '', '#0A0A0B', '#D4FF3A', s, size);
const DARK = (s, size) => icon('url(#bg)', darkDefs, '#D4FF3A', '#0B0C0A', s, size);
module.exports = { mark, icon, VOLT, DARK };
// Usage: node arc/scripts/render-icons.cjs arc/public/icons
if (require.main === module) (async () => {
  const out = process.argv[2] || "public/icons";
  const b = await chromium.launch(); const p = await b.newPage();
  const jobs = [["icon-512.png", 512, 0.9], ["icon-192.png", 192, 0.9], ["apple-touch-icon.png", 180, 0.9], ["icon-maskable-512.png", 512, 0.72]];
  for (const [name, size, s] of jobs) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0">${VOLT(s, size)}</body></html>`);
    await p.screenshot({ path: `${out}/${name}` });
  }
  // Notification badge: white mark on black; converted to alpha afterwards.
  await p.setViewportSize({ width: 96, height: 96 });
  await p.setContent(`<html><body style="margin:0">${icon("#000", "", "#fff", "#000", 1, 96)}</body></html>`);
  await p.screenshot({ path: `${out}/badge-72.png` });
  await b.close();
})();
