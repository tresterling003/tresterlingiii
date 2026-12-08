// Draws the app icons (home screen, browser tab) into public/icons. Run: node scripts/icons.mjs
// Uses the Playwright Chromium that the smoke test uses; the PNGs are committed, so this only
// needs to run again when the icon changes.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(out, { recursive: true });

// 512 x 512 artwork: sky, sun, a little house with a sloped roof on a grass block.
// `inset` scales the picture towards the centre (sky and ground still reach the edges), for maskable
// icons whose edges get cropped.
function svg(inset) {
  const art = `
    <circle cx="398" cy="118" r="52" fill="#ffe27a"/>
    <circle cx="398" cy="118" r="70" fill="#fff6c8" opacity="0.45"/>
    <rect x="-600" y="352" width="1712" height="40" fill="#5cc04a"/>
    <rect x="-600" y="352" width="1712" height="12" fill="#7bd765"/>
    <rect x="-600" y="392" width="1712" height="600" fill="#8a5a36"/>
    <rect x="-600" y="392" width="1712" height="10" fill="#6e4528"/>
    <rect x="40" y="424" width="22" height="18" fill="#a06c42"/><rect x="146" y="414" width="22" height="18" fill="#a06c42"/>
    <rect x="250" y="430" width="22" height="18" fill="#a06c42"/><rect x="352" y="412" width="22" height="18" fill="#a06c42"/>
    <rect x="450" y="428" width="22" height="18" fill="#a06c42"/><rect x="96" y="470" width="22" height="18" fill="#a06c42"/>
    <rect x="300" y="476" width="22" height="18" fill="#a06c42"/>
    <rect x="300" y="132" width="34" height="80" fill="#c4553a"/>
    <rect x="296" y="126" width="42" height="14" fill="#a8432c"/>
    <rect x="132" y="236" width="248" height="118" fill="#f4efe4"/>
    <rect x="132" y="236" width="248" height="16" fill="#ddd6c6"/>
    <polygon points="98,252 226,150 286,150 414,252 392,252 280,166 232,166 120,252" fill="#3e4456"/>
    <polygon points="120,252 232,166 280,166 392,252" fill="#4b5163"/>
    <rect x="226" y="146" width="60" height="10" fill="#5b6275"/>
    <rect x="232" y="278" width="48" height="76" fill="#8a5a35"/>
    <rect x="268" y="314" width="6" height="6" fill="#f2c94c"/>
    <rect x="156" y="270" width="54" height="46" fill="#9fdcff"/>
    <rect x="156" y="270" width="54" height="46" fill="none" stroke="#ffffff" stroke-width="7"/>
    <rect x="180" y="270" width="6" height="46" fill="#ffffff"/>
    <rect x="302" y="270" width="54" height="46" fill="#9fdcff"/>
    <rect x="302" y="270" width="54" height="46" fill="none" stroke="#ffffff" stroke-width="7"/>
    <rect x="326" y="270" width="6" height="46" fill="#ffffff"/>
    <rect x="150" y="316" width="66" height="9" fill="#a8743f"/><rect x="296" y="316" width="66" height="9" fill="#a8743f"/>`;
  const s = 1 - inset * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fc3ff"/><stop offset="1" stop-color="#c9ecff"/></linearGradient></defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <g transform="translate(${256 - 256 * s} ${256 - 256 * s}) scale(${s})">${art}</g>
</svg>`;
}

const browser = await chromium.launch();
const page = await browser.newPage();
const shots = [
  ['icon-512.png', 512, 0.02],
  ['icon-192.png', 192, 0.02],
  ['apple-touch-icon.png', 180, 0.04],
  ['maskable-512.png', 512, 0.11],
  ['favicon-64.png', 64, 0],
];
for (const [name, size, inset] of shots) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0">${svg(inset).replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`,
  );
  await page.screenshot({ path: join(out, name), clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
console.log('icons written to', out);
