// Recorded voices: the user's own recordings, never computer speech.
//
// audio/voices/voices.json (written by tools/voices/prepare.mjs) lists the clips by group:
//   sideline: { trash: [...], hype: [...], groan: [...] }   10 to 15 different people each
//   field: [ { any, line, tackle, beat, score }, ... ]      2 or 3 single trash talkers
//   ref: [...], review: [...], chant: [...]
//
// A sideline reaction plays many different people at once: every clip is one person on the bench,
// placed at a real spot on that sideline (left/right from where you look, softer and duller the
// farther away), a split second apart. With only a few recordings, takes are reused a little
// higher or lower so the bench still sounds full. A field voice is one player talking, from where
// he stands; each player on the other team keeps the same voice all game.
// Lines recorded in the Voice Booth (js/ui/voicebooth.js) are kept in this browser and join the
// lists here as 'booth:<id>' entries.
import { listClips } from './voicestore.js';

const BASE = new URL('../../audio/voices/', import.meta.url);
// Recorded voices are switched off for now (the user's call): no clips load, the Voice Booth button
// is hidden, and every bench and player falls back to the wordless crowd sounds. Set to true to
// bring it all back; the code and the booth's saved recordings are untouched.
export const VOICES_ON = false;
const EMPTY = () => ({ sideline: { trash: [], hype: [], groan: [] }, field: [], ref: [], review: [], chant: [] });
const rand = (a, b) => a + Math.random() * (b - a);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export class Voices {
  constructor(app) {
    this.app = app;
    this.base = EMPTY();     // clips that ship with the game (audio/voices/voices.json)
    this.list = EMPTY();     // those plus the Voice Booth's
    this.booth = new Map();  // 'booth:<id>' -> Blob
    this.buffers = new Map(); // file -> AudioBuffer | Promise
    if (!VOICES_ON) { this.ready = Promise.resolve(this.list); return; }
    const json = fetch(new URL('voices.json', BASE)).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (j && typeof j === 'object') this.base = { ...EMPTY(), ...j, sideline: { ...EMPTY().sideline, ...(j.sideline || {}) } };
    }).catch(() => {});
    this.ready = json.then(() => this.loadBooth());
    // new or deleted recordings in the booth
    if (typeof window !== 'undefined') window.addEventListener('voices-changed', () => { this.ready = this.loadBooth().then(() => this.preload()); });
  }

  // rebuild the lists: the game's own clips plus everything recorded in the Voice Booth
  async loadBooth() {
    const clips = await listClips();
    const L = JSON.parse(JSON.stringify(this.base)), keep = new Set();
    for (const c of clips) {
      if (!c || !c.blob) continue;
      const key = 'booth:' + c.id; keep.add(key); this.booth.set(key, c.blob);
      if (c.group === 'sideline' && L.sideline[c.sub]) L.sideline[c.sub].push(key);
      else if (c.group === 'field') {
        const i = Math.max(0, Math.min(2, c.idx | 0));
        while (L.field.length <= i) L.field.push({});
        const f = L.field[i] || (L.field[i] = {}), sub = c.sub || 'any';
        (f[sub] || (f[sub] = [])).push(key);
      } else if (L[c.group]) L[c.group].push(key);
    }
    for (const k of [...this.booth.keys()]) if (!keep.has(k)) { this.booth.delete(k); this.buffers.delete(k); }
    this.list = L;
    return L;
  }

  get recorded() { return this.booth.size; }

  get audio() { return this.app.audio; }

  has(group, sub) {
    const L = this.list;
    if (group === 'sideline') return !!(L.sideline && L.sideline[sub] && L.sideline[sub].length);
    if (group === 'field') return L.field.some((f) => f && ((f[sub] && f[sub].length) || (f.any && f.any.length)));
    return !!(L[group] && L[group].length);
  }

  // decoded clip (cached); null until it has loaded
  buffer(file) {
    const b = this.buffers.get(file);
    if (b && !(b instanceof Promise)) return b;
    if (!b && this.audio.ctx) {
      const blob = this.booth.get(file);
      const bytes = blob ? blob.arrayBuffer() : fetch(new URL(file, BASE)).then((r) => r.arrayBuffer());
      const p = bytes.then((ab) => this.audio.ctx.decodeAudioData(ab))
        .then((buf) => { this.buffers.set(file, buf); return buf; }).catch(() => { this.buffers.delete(file); return null; });
      this.buffers.set(file, p);
    }
    return null;
  }

  // load a group's clips ahead of time (first use would otherwise be silent while they decode)
  preload() {
    const L = this.list, files = [];
    for (const k of Object.keys(L.sideline || {})) files.push(...L.sideline[k]);
    for (const f of L.field || []) for (const k of Object.keys(f || {})) files.push(...f[k]);
    files.push(...(L.ref || []), ...(L.review || []), ...(L.chant || []));
    for (const f of files) this.buffer(f);
  }

  // one voice at a world position (x, z), from the listener's point of view
  // duck: one person talking (a trash talker, the referee): the crowd and the band dip under him
  voice(file, x, z, { gain = 1, rate = 1, when = 0, duck = false } = {}) {
    const a = this.audio, ctx = a.ctx, buf = this.buffer(file);
    if (!ctx || !buf) return false;
    const cam = this.app.camera, e = cam.matrixWorld.elements;
    const hx = e[12], hz = e[14];
    const dx = x - hx, dz = z - hz, d = Math.hypot(dx, dz) || 1;
    // the camera's right-hand direction is the first column of its world matrix
    const rx = e[0], rz = e[2], rl = Math.hypot(rx, rz) || 1;
    const pan = Math.max(-0.95, Math.min(0.95, (dx * rx + dz * rz) / (d * rl)));
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(2200, 16000 - d * 260);
    const g = ctx.createGain(); g.gain.value = gain / (1 + d / 9);
    let node = src.connect(lp).connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(a.voiceBus || a.sfxBus);
    src.start(t);
    if (duck && a.duck) a.duck(buf.duration / rate, when);
    return true;
  }

  // A whole sideline reacts. side: 0 your bench, 1 theirs. mood: trash (answering you), hype,
  // groan, or chirp (two or three of them, from the trash clips). Returns false without
  // recordings (the caller falls back to the wordless crowd sounds).
  sideline(side, mood, level = 1) {
    const files = (this.list.sideline || {})[mood === 'chirp' ? 'trash' : mood] || [];
    if (!files.length || !this.audio.ctx || !this.app.sideline) return false;
    const people = shuffle(this.app.sideline.people.filter((p) => p.side === side && !p.coach));
    if (!people.length) return false;
    const want = mood === 'chirp' ? Math.min(3, files.length) : Math.max(8, Math.min(15, files.length));
    const order = shuffle(files.slice());
    let played = 0;
    for (let i = 0; i < want; i++) {
      const f = order[i % order.length], reuse = i >= order.length;
      const p = people[i % people.length];
      // the first voice lands right away; the rest pile in over a second or so
      const when = i === 0 ? 0 : rand(0.05, mood === 'chirp' ? 1.1 : 1.2);
      // a reused take sounds like somebody else: a little higher or lower
      const rate = reuse ? rand(0.88, 1.12) * (Math.random() < 0.5 ? 0.96 : 1.04) : rand(0.97, 1.03);
      if (this.voice(f, p.x + rand(-0.8, 0.8), p.z + rand(-0.8, 0.8), { gain: level * (i === 0 ? 1.1 : rand(0.6, 1)) * (mood === 'chirp' ? 1 : 0.8), rate, when })) played++;
    }
    return played > 0;
  }

  // One player on the field talks. who: any stable id (each player keeps one of the 2 or 3 field
  // voices all game). moment: line (before the snap), tackle (he just put you down), beat (you
  // just beat him), score; a voice without that moment uses its general lines.
  field(who, moment, x, z, level = 1) {
    const F = (this.list.field || []).filter(Boolean);
    if (!F.length) return false;
    const h = typeof who === 'number' ? who : [...String(who)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7);
    const v = F[Math.abs(h) % F.length];
    // nothing for this moment: his general lines, else anything he says
    let files = (v[moment] && v[moment].length ? v[moment] : v.any) || [];
    if (!files.length) files = Object.values(v).flat();
    if (!files.length) return false;
    return this.voice(files[Math.floor(Math.random() * files.length)], x, z, { gain: 1.4 * level, rate: rand(0.98, 1.02), duck: true });
  }

  // the referee, from where he stands (or right in front of you)
  one(group, x, z, level = 1) {
    const files = this.list[group] || [];
    if (!files.length) return false;
    return this.voice(files[Math.floor(Math.random() * files.length)], x, z, { gain: 1.3 * level, duck: group !== 'chant' });
  }
}
