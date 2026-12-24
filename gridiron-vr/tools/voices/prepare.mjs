#!/usr/bin/env node
// Turns the user's voice recordings into game clips and writes audio/voices/voices.json.
//
//   node tools/voices/prepare.mjs <folder with recordings>   add / replace clips, then index
//   node tools/voices/prepare.mjs                            only rebuild voices.json
//
// Every recording is trimmed (silence at both ends), evened out in loudness and saved as a mono
// MP3 (plays in the Quest browser and on phones). A memo with several lines, a pause of a second or
// more between them, is cut into one clip per line. Needs ffmpeg. The file name says where a clip
// goes (see audio/voices/SCRIPT.md); spaces and capitals are fine ("Sideline Trash.m4a"):
//   sideline_trash_*  sideline_hype_*  sideline_groan_*     a sideline (10 to 15 people each)
//   field1_*  field2_*  field3_*                            the single trash talkers on the field;
//        add _line_, _tackle_, _beat_ or _score_ for when they say it (else: any time)
//   ref_*  review_*  chant_*
//   opp_*                                                   the other team, everywhere they talk:
//        their bench and their players on the field (before the snap, after a tackle, ...)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findLines } from '../../js/core/voicedsp.js';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../audio/voices');
const AUDIO = /\.(m4a|mp3|wav|aac|ogg|opus|flac|caf|amr|3gp|webm|mp4|mov)$/i;
const slug = (s) => s.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function group(name) {
  const n = slug(name);
  let m = n.match(/^sideline_(trash|hype|groan)(_|$)/);
  if (m) return { kind: 'sideline', sub: m[1] };
  m = n.match(/^field_?([1-3])(_|$)/);
  if (m) { const mm = n.match(/_(line|tackle|beat|score)(_|$)/); return { kind: 'field', idx: +m[1] - 1, sub: mm ? mm[1] : 'any' }; }
  if (/^opp(onents?)?(_|$)/.test(n)) return { kind: 'opp' };
  m = n.match(/^(ref|review|chant)(_|$)/);
  if (m) return { kind: m[1] };
  return null;
}

// the lines in a memo: [start, end] in seconds, cut at pauses of about a second or more. The same
// finder as the in-game Voice Booth (js/core/voicedsp.js): a pause is measured against the room's
// own background noise, so a noisy phone memo still splits where you stopped talking.
function lines(file) {
  const raw = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-ac', '1', '-ar', '24000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 4));
  return findLines(x, 24000, { minGap: 0.9, pad: 0.06 }).map(([a, b]) => [a / 24000, b / 24000]);
}

function convert(input, out, from = null, to = null) {
  const cut = from === null ? [] : ['-ss', Math.max(0, from - 0.08).toFixed(3), '-to', (to + 0.15).toFixed(3)];
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...cut, '-i', input,
    '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,afade=t=in:d=0.02,areverse,afade=t=in:d=0.008,loudnorm=I=-16:TP=-1.5:LRA=11',
    '-ac', '1', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '96k', out]);
}

const src = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
if (src) {
  const files = fs.readdirSync(src).filter((f) => AUDIO.test(f));
  let ok = 0;
  for (const f of files) {
    if (!group(f)) { console.log('skipped (name does not say where it goes):', f); continue; }
    const input = path.join(src, f), parts = lines(input);
    if (parts.length <= 1) { convert(input, path.join(OUT, slug(f) + '.mp3')); ok++; continue; }
    parts.forEach(([a, b], i) => { convert(input, path.join(OUT, `${slug(f)}_${String(i + 1).padStart(2, '0')}.mp3`), a, b); ok++; });
    console.log(`${f}: ${parts.length} lines`);
  }
  console.log(`${ok} clips from ${files.length} recordings`);
}

const index = { sideline: { trash: [], hype: [], groan: [] }, field: [], ref: [], review: [], chant: [] };
for (const f of fs.readdirSync(OUT).filter((x) => x.endsWith('.mp3')).sort()) {
  const g = group(f);
  if (!g) continue;
  if (g.kind === 'opp') { index.sideline.trash.push(f); (index.field[0] || (index.field[0] = { any: [], line: [], tackle: [], beat: [], score: [] })).any.push(f); }
  else if (g.kind === 'sideline') index.sideline[g.sub].push(f);
  else if (g.kind === 'field') { const v = index.field[g.idx] || (index.field[g.idx] = { any: [], line: [], tackle: [], beat: [], score: [] }); v[g.sub].push(f); }
  else index[g.kind].push(f);
}
index.field = index.field.filter(Boolean);
fs.writeFileSync(path.join(OUT, 'voices.json'), JSON.stringify(index, null, 2) + '\n');
console.log('voices.json:', `sideline trash ${index.sideline.trash.length}, hype ${index.sideline.hype.length}, groan ${index.sideline.groan.length};`,
  `field voices ${index.field.length};`, `ref ${index.ref.length}, review ${index.review.length}, chant ${index.chant.length}`);
