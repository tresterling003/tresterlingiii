// Serves the committed production build from a sub-path, the way GitHub Pages does, and checks menus, hints and pause.
// node tools/smoke.mjs [--shots dir]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { chromium, GL_ARGS } from './pw.mjs';
import { check, finish } from './lib.mjs';
const root = resolve(import.meta.dirname, '../play'), sa = process.argv.indexOf('--shots'), shots = sa > 0 ? process.argv[sa + 1] : null, T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
const srv = createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname.replace('/a/b/play/', '/'), f = resolve(root, '.' + (p === '/' ? '/index.html' : p)); try { if (!f.startsWith(root)) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(5345);
const b = await chromium.launch({ args: GL_ARGS }), p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: shots ? 2 : 1 }), errs = [];
if (!shots) await p.setViewportSize({ width: 480, height: 360 });
p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errs.push(r.status() + ' ' + r.url()); }); p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push(m.text().slice(0, 300)); });
const t0 = Date.now(); await p.goto('http://localhost:5345/a/b/play/'); await p.waitForSelector('#menu:not([hidden]) button', { timeout: 60000 }); console.log(`     ready after ${((Date.now() - t0) / 1000).toFixed(1)} s (software rendering)`);
check(await p.evaluate(() => !window.__game), 'test hooks are absent from the released page'); if (shots) await p.screenshot({ path: shots + '/title.png' });
await p.click('text=Settings'); await p.click('text=/^Brightness/'); check(/125%/.test(await p.innerText('#menu')), 'brightness setting changes'); await p.click('text=/^Captions/'); check(/Captions\s*Off/.test(await p.innerText('#menu')), 'captions setting changes'); if (shots) await p.screenshot({ path: shots + '/settings.png' }); await p.click('text=/^Captions/');
await p.click('text=Back'); check(JSON.parse(await p.evaluate(() => localStorage.getItem('blackbox.settings'))).brightness === 1.25, 'settings are remembered');
await p.click('text=Controls'); check(/teleport/.test(await p.innerText('#menu')), 'controls page'); await p.click('text=Back');
check(/THE BLACK BOX/.test(await p.innerText('#menu')), 'the page opens in the arcade'); await p.click('text=Push the door'); await p.waitForFunction(() => document.querySelector('#menu').hidden, null, { timeout: 20000 }); await p.waitForTimeout(1500);
await p.keyboard.press('KeyH'); await p.waitForFunction(() => document.querySelector('#cap').innerText.length > 8, null, { timeout: 15000 }); console.log('     hint:', (await p.innerText('#cap')).replace(/\s+/g, ' ')); check(true, 'H gives a hint');
await p.keyboard.press('KeyP'); await p.keyboard.press('Escape'); await p.evaluate(() => document.exitPointerLock?.()); await p.waitForTimeout(1500);
check(await p.evaluate(() => !document.querySelector('#menu').hidden && /PAUSED/.test(document.querySelector('#menu').innerText)), 'Escape pauses'); if (shots) await p.screenshot({ path: shots + '/paused.png' });
for (const [q, title] of [['room614', 'ROOM 614'], ['western', 'THE BLACK BOX']]) { await p.goto('http://localhost:5345/a/b/play/?room=' + q); await p.waitForSelector('#menu:not([hidden]) button', { timeout: 60000 }); check((await p.innerText('#menu')).includes(title), q === 'western' ? 'a link to a sleeping room leads to the arcade' : 'a link to an open room works'); if (q === 'room614') { await p.click('text=/^Begin/'); await p.waitForFunction(() => document.querySelector('#menu').hidden, null, { timeout: 20000 }); await p.waitForTimeout(1500); } }
check(/Continue Room 614/.test(await p.innerText('#menu')), 'the arcade offers to continue the room you left');
await p.evaluate(() => localStorage.setItem('blackbox.profile', JSON.stringify({ eggs: {}, records: ['room614', 'western', 'tech', 'funhouse', 'train', 'ward'].map(room => ({ when: '', seconds: 1, hints: 0, ending: 'x', seed: null, room })) })));
for (const r of ['western', 'tech', 'funhouse', 'train', 'ward']) { await p.goto('http://localhost:5345/a/b/play/?room=' + r); await p.waitForSelector('#menu:not([hidden]) button', { timeout: 60000 }); check(/Free play/.test(await p.innerText('#menu')), `${r} loads from the released files`); }
check(!errs.length, 'no errors or missing files' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : '')); await b.close(); srv.close(); finish();
