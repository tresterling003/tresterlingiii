// Offline light baker. Loads the game in headless Chromium to get its exact geometry, then traces
// direct light and two diffuse bounces with tools/bake.c (needs a C compiler). Writes public/bake/<room>.bin (gzipped).
// node tools/bake.mjs [room] [--quick]
import { chromium, GL_ARGS } from './pw.mjs';
import { createServer } from 'vite';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const G = 4;

await main();

async function main() {
  const t0 = Date.now(), quick = process.argv.includes('--quick'), room = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'room614', port = 5100 + [...room].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 89, 0);
  const server = await createServer({ root, server: { port }, logLevel: 'error' }); await server.listen();
  const b = await chromium.launch({ args: GL_ARGS });
  const page = await b.newPage(); page.on('pageerror', e => { console.error('page:', e.message); process.exit(1); });
  await page.goto(`http://localhost:${port}/?export=1&room=${room}`);
  await page.waitForFunction(() => window.__bakeExport || /Could not/.test(document.querySelector('#load')?.innerText ?? ''), null, { timeout: 60000 }); if (!(await page.evaluate(() => !!window.__bakeExport))) { console.error('room did not open'); process.exit(1); }
  // JSON of a few MB is fine here and keeps the page side trivial.
  const d = JSON.parse(await page.evaluate(() => JSON.stringify(window.__bakeExport())));
  await b.close(); await server.close();
  const { w, h } = d.atlas, nAtlas = w * h, probes = probeGrid(d.probes), total = d.verts + nAtlas + probes.count * 6;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), use = new Uint8Array(total);
  pos.set(d.vp); nor.set(d.vn); use.fill(1, 0, d.verts);
  for (const t of d.tiles) for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) {
    const k = d.verts + (t.y + j) * w + t.x + i, a = Math.min(Math.max(i / (t.w - 1), 0.004), 0.996) * t.du, c = Math.min(Math.max(j / (t.h - 1), 0.004), 0.996) * t.dv;
    for (let q = 0; q < 3; q++) { pos[k * 3 + q] = t.o[q] + t.u[q] * a + t.v[q] * c; nor[k * 3 + q] = t.n[q]; }
    use[k] = 1;
  }
  probes.each((i, p) => { for (let a = 0; a < 6; a++) { const k = d.verts + nAtlas + i * 6 + a; pos.set(p, k * 3); nor[k * 3 + (a >> 1)] = a & 1 ? -1 : 1; use[k] = 2; } });
  const dir = mkdtempSync(join(tmpdir(), 'bbbake-')), kinds = { shade: 0, down: 1, bulb: 2, area: 3 };
  const lights = d.lights.flatMap(l => [l.group, l.region === 'hall' ? 1 : 0, kinds[l.kind], l.power, ...l.pos, ...(l.u ?? [0, 0, 0]), ...(l.v ?? [0, 0, 0])]);
  const parts = [new Int32Array([d.alb.length, total, d.verts, w, d.lights.length, quick ? 48 : 192, d.split ? 1 : 0]), new Float32Array(d.tri), new Float32Array(d.alb), new Float32Array(d.src), pos, nor, new Float32Array(lights), use];
  writeFileSync(join(dir, 'in.bin'), Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength))));
  console.log(`triangles ${d.alb.length}, vertices ${d.verts}, texels ${d.tiles.reduce((s, t) => s + t.w * t.h, 0)}, probes ${probes.count}, lights ${d.lights.length}, exported ${secs()}`);
  execFileSync(process.env.CC ?? 'cc', ['-O3', '-march=native', '-ffast-math', '-fopenmp', resolve(import.meta.dirname, 'bake.c'), '-lm', '-o', join(dir, 'bake')], { stdio: 'inherit' });
  execFileSync(join(dir, 'bake'), [join(dir, 'in.bin'), join(dir, 'out.bin')], { stdio: 'inherit' });
  const raw = readFileSync(join(dir, 'out.bin')), ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const E = new Float32Array(ab, 0, total * G); use.set(new Uint8Array(ab, total * G * 4, total));
  rmSync(dir, { recursive: true });
  console.log('traced', secs());

  // Buried points (use = 3) take the average of valid neighbours.
  const fix = (k, near) => { let s = 0; const a = [0, 0, 0, 0]; for (const q of near) if (use[q] === 1 || use[q] === 2) { s++; for (let g = 0; g < G; g++) a[g] += E[q * G + g]; } if (s) { for (let g = 0; g < G; g++) E[k * G + g] = a[g] / s; return true; } return false; };
  for (const t of d.tiles) {
    const at = (i, j) => d.verts + (t.y + j) * w + t.x + i;
    for (let pass = 0; pass < 6; pass++) { const ok = []; for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) if (use[at(i, j)] === 3) { const nb = []; for (const [a, b2] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const x = i + a, y = j + b2; if (x >= 0 && y >= 0 && x < t.w && y < t.h) nb.push(at(x, y)); } if (fix(at(i, j), nb)) ok.push(at(i, j)); } ok.forEach(k => { use[k] = 1; }); }
    // light smoothing, then a one texel gutter
    const tmp = new Float32Array(t.w * t.h * G);
    for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) for (let g = 0; g < G; g++) { let s = 0, ww = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const a = i + x, c = j + y; if (a < 0 || c < 0 || a >= t.w || c >= t.h) continue; const wt = (x ? 1 : 2) * (y ? 1 : 2); s += wt * E[at(a, c) * G + g]; ww += wt; } tmp[(j * t.w + i) * G + g] = s / ww; }
    for (let j = -1; j <= t.h; j++) for (let i = -1; i <= t.w; i++) { const x = Math.min(Math.max(i, 0), t.w - 1), y = Math.min(Math.max(j, 0), t.h - 1), k = d.verts + (t.y + j) * w + t.x + i; for (let g = 0; g < G; g++) E[k * G + g] = tmp[(y * t.w + x) * G + g]; }
  }
  // probes inside solid objects copy from the nearest open probe
  const pb = d.verts + nAtlas, bad = [];
  probes.each((i, p) => { if (use[pb + i * 6] === 3) bad.push([i, p]); });
  for (const [i, p] of bad) { let best = 1e9, bi = -1; probes.each((j, q) => { if (use[pb + j * 6] === 3) return; const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (dd < best) { best = dd; bi = j; } }); if (bi >= 0) for (let k = 0; k < 6 * G; k++) E[(pb + i * 6) * G + k] = E[(pb + bi * 6) * G + k]; }

  const sorted = Float32Array.from({ length: 200000 }, (_, i) => E[Math.floor(i / 200000 * E.length)]).sort(), scale = Math.max(1, sorted[Math.floor(sorted.length * 0.9985)]);
  const enc = v => Math.min(255, Math.round(Math.sqrt(Math.max(0, v) / scale) * 255));
  const out = new ArrayBuffer(64 + (d.verts + nAtlas) * G + probes.count * 6 * G), u8 = new Uint8Array(out);
  new Uint32Array(out, 0, 8).set([0x614b, d.verts, w, h, probes.n[0], probes.n[1], probes.n[2], d.signature]);
  new Float32Array(out, 32, 8).set([scale, ...probes.min, ...probes.size, 0]);
  for (let i = 0; i < (d.verts + nAtlas) * G; i++) u8[64 + i] = enc(E[i]);
  let o = 64 + (d.verts + nAtlas) * G;
  for (let a = 0; a < 6; a++) for (let z = 0; z < probes.n[2]; z++) for (let y = 0; y < probes.n[1]; y++) for (let x = 0; x < probes.n[0]; x++) { const i = (z * probes.n[1] + y) * probes.n[0] + x; for (let g = 0; g < G; g++) u8[o++] = enc(E[(pb + i * 6 + a) * G + g]); }
  mkdirSync(resolve(root, 'public/bake'), { recursive: true });
  const gz = gzipSync(u8, { level: 9 }); writeFileSync(resolve(root, 'public/bake', room + '.bin'), gz);
  console.log(`scale ${scale.toFixed(2)}, ${(gz.length / 1024).toFixed(0)} KB, ${secs()}`);
  function secs() { return ((Date.now() - t0) / 1000).toFixed(1) + 's'; }
}

function probeGrid({ min, max, n }) {
  const size = max.map((m, i) => m - min[i]);
  return { min, size, n, count: n[0] * n[1] * n[2], each(f) { let i = 0; for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) f(i++, [min[0] + size[0] * x / (n[0] - 1), min[1] + size[1] * y / (n[1] - 1), min[2] + size[2] * z / (n[2] - 1)]); } };
}

