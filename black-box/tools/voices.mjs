// Records every voice with Kokoro-82M (Apache-2.0) and prints when each line starts, for the captions.
// Set up once, outside the project: npm i --ignore-scripts kokoro-js, and download config.json, tokenizer.json,
// tokenizer_config.json and onnx/model.onnx of onnx-community/Kokoro-82M-v1.0-ONNX into <dir>/m/<that name>/.
// node tools/voices.mjs <dir> [614 | id prefix such as w. or t.]        Needs ffmpeg. Lines live in src/core/lines.ts.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = resolve(process.argv[2]), out = resolve(import.meta.dirname, '../public/voice'), tmp = mkdtempSync(join(tmpdir(), 'voice-'));
const load = f => import(pathToFileURL(join(dir, 'node_modules', f)).href);
const { KokoroTTS } = await load('kokoro-js/dist/kokoro.js'), { env } = await load('@huggingface/transformers/dist/transformers.node.mjs');
env.localModelPath = join(dir, 'm'); env.allowRemoteModels = false;
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
const phone = 'highpass=f=330,lowpass=f=3300,acompressor=threshold=-22dB:ratio=5,aecho=0.8:0.4:60:0.12';
const tape = 'vibrato=f=0.7:d=0.06,highpass=f=120,lowpass=f=5600,acompressor=threshold=-20dB:ratio=4,aecho=0.8:0.35:35:0.12';
// [seconds of silence before the line, line]
const V = {
  call: { voice: 'bm_george', speed: 0.8, fx: phone, hiss: 0.008, lines: [[0.9, 'Check the reservation.'], [0.9, 'They gave you the wrong night.']] },
  desk: { voice: 'bf_emma', speed: 0.88, fx: phone, hiss: 0.008, lines: [[0.9, 'Front desk.'], [0.6, 'Welcome back.'], [0.9, 'Your room is ready.'], [1.2, 'Room six fourteen.']] },
  tape: { voice: 'am_michael', speed: 0.86, fx: tape, hiss: 0.014, lines: [[1.4, 'If you are hearing this, it worked. Or it did not, and you are me again.'], [0.8, 'I stayed in this room. I got out. And then I woke up in it.'], [0.8, 'The clock. The mirror. The paintings. I left them for you, because I know how you think.'], [0.8, 'The door will take your card now. Go. And listen to me.'], [1.0, 'Whatever you do, do not trust the number on the next door.']] },
};
const FX = { room: 'highpass=f=80,acompressor=threshold=-20dB:ratio=3', pa: 'highpass=f=280,lowpass=f=4200,acompressor=threshold=-24dB:ratio=6,aecho=0.8:0.5:90|170:0.25|0.12', ghost: 'highpass=f=140,lowpass=f=6500,aecho=0.8:0.6:70|140|260:0.35|0.25|0.15,tremolo=f=5:d=0.15' };
const CAST = {
  attendant: ['bm_george', 0.86, FX.room],
  // The attendant again, through a machine that makes him sound larger than he is.
  house: ['bm_george', 0.92, 'asetrate=24000*0.8,aresample=24000,atempo=1.1,highpass=f=70,lowpass=f=5000,acompressor=threshold=-22dB:ratio=5,aecho=0.8:0.5:45|110:0.28|0.16'],
  finch: ['bm_lewis', 1.0, phone], porter: ['am_onyx', 0.7, 'asetrate=24000*0.84,aresample=24000,atempo=1.08,highpass=f=60,lowpass=f=4600,acompressor=threshold=-22dB:ratio=4,aecho=0.8:0.5:60|140:0.25|0.14'],
  deputy: ['am_puck', 0.96, 'lowpass=f=5200,' + FX.room], marshal: ['am_onyx', 0.84, 'lowpass=f=5200,' + FX.room], mira: ['af_heart', 0.92, 'highpass=f=150,chorus=0.7:0.5:18|26:0.25|0.2:0.6|0.8:0.8|1.2,acompressor=threshold=-20dB:ratio=3'],
  wobble: ['am_fenrir', 1.06, 'asetrate=24000*1.1,aresample=24000,vibrato=f=6:d=0.08,highpass=f=180,lowpass=f=6500,acompressor=threshold=-20dB:ratio=4'], control: ['af_nova', 1.02, FX.pa], conductor: ['bm_lewis', 0.84, FX.ghost], matron: ['bf_isabella', 0.72, FX.ghost], doctor: ['bm_daniel', 0.88, FX.pa],
};
const want = process.argv[3] ?? '614', { LINES } = await import('../src/core/lines.ts');
if (want !== '614') { for (const k in V) delete V[k]; for (const [id, [who, text]] of Object.entries(LINES)) if (id.startsWith(want)) { const [voice, speed, fx] = CAST[who]; V[id] = { voice, speed, fx, hiss: fx === FX.pa ? 0.006 : 0.0005, tail: 0.25, lines: [[0.05, text]] }; } }
for (const [name, v] of Object.entries(V)) {
  const rate = 24000, parts = [], at = []; let n = 0;
  for (const [gap, text] of v.lines) {
    const a = (await tts.generate(text, { voice: v.voice, speed: v.speed })).audio; let s = 0, e = a.length; while (s < e && Math.abs(a[s]) < 0.01) s++; while (e > s && Math.abs(a[e - 1]) < 0.01) e--; s = Math.max(0, s - 480); e = Math.min(a.length, e + 1920);
    n += Math.round(gap * rate); at.push([+(n / rate).toFixed(2), +((n + e - s) / rate).toFixed(2), text]); parts.push([n, a.subarray(s, e)]); n += e - s;
  }
  const pcm = new Float32Array(n + Math.round((v.tail ?? 1) * rate)); for (const [o, a] of parts) pcm.set(a, o);
  const raw = join(tmp, name + '.f32'); writeFileSync(raw, Buffer.from(pcm.buffer));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', rate, '-ac', 1, '-i', raw, '-f', 'lavfi', '-i', `anoisesrc=c=pink:a=${v.hiss}:r=${rate}`, '-filter_complex', `[0]${v.fx}[a];[1]highpass=f=200,lowpass=f=5000[b];[a][b]amix=duration=first:normalize=0,loudnorm=I=-17:TP=-2,aresample=32000`, '-ac', 1, '-b:a', '64k', join(out, name + '.mp3')]);
  console.log(name, 'ends', (pcm.length / rate).toFixed(2), JSON.stringify(at));
}
rmSync(tmp, { recursive: true });
