// Records the three voices with Kokoro-82M (Apache-2.0) and prints when each line starts, for the captions.
// Set up once, outside the project: npm i --ignore-scripts kokoro-js, and download config.json, tokenizer.json,
// tokenizer_config.json and onnx/model.onnx of onnx-community/Kokoro-82M-v1.0-ONNX into <dir>/m/<that name>/.
// node tools/voices.mjs <dir>        Needs ffmpeg.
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
for (const [name, v] of Object.entries(V)) {
  const rate = 24000, parts = [], at = []; let n = 0;
  for (const [gap, text] of v.lines) {
    const a = (await tts.generate(text, { voice: v.voice, speed: v.speed })).audio; let s = 0, e = a.length; while (s < e && Math.abs(a[s]) < 0.01) s++; while (e > s && Math.abs(a[e - 1]) < 0.01) e--; s = Math.max(0, s - 480); e = Math.min(a.length, e + 1920);
    n += Math.round(gap * rate); at.push([+(n / rate).toFixed(2), +((n + e - s) / rate).toFixed(2), text]); parts.push([n, a.subarray(s, e)]); n += e - s;
  }
  const pcm = new Float32Array(n + rate); for (const [o, a] of parts) pcm.set(a, o);
  const raw = join(tmp, name + '.f32'); writeFileSync(raw, Buffer.from(pcm.buffer));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', rate, '-ac', 1, '-i', raw, '-f', 'lavfi', '-i', `anoisesrc=c=pink:a=${v.hiss}:r=${rate}`, '-filter_complex', `[0]${v.fx}[a];[1]highpass=f=200,lowpass=f=5000[b];[a][b]amix=duration=first:normalize=0,loudnorm=I=-17:TP=-2,aresample=32000`, '-ac', 1, '-b:a', '64k', join(out, name + '.mp3')]);
  console.log(name, 'ends', (pcm.length / rate).toFixed(2), JSON.stringify(at));
}
rmSync(tmp, { recursive: true });
