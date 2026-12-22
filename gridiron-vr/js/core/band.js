// The marching band in the stands, from real recordings (all CC0 public domain, from
// Freesound; see audio/band/CREDITS.md): drumline cadences between plays, full band songs
// after scores, at halftime and when the other team has the ball, and a brass fanfare for
// touchdowns. Clips are decoded at 22 kHz mono to keep memory low on a Quest.
// Also here: crowd chants (roars and claps in rhythm, no fake voices) and the murmur of
// people talking in the stands.

const BASE = new URL('../../audio/band/', import.meta.url).href;

// loop: bars of a drum loop (len seconds per loop) repeated in time
const CLIPS = {
  cad_loop90: { loop: 10.6667 },
  cad_loop80: { loop: 3.0 },
  cad_line: {}, cad_parade: {}, cad_practice: {}, cad_street: {}, cad_break: {},
  song_brass: {}, song_parade: {}, song_show: {}, song_field: {},
  fanfare: {}, cheer: {},
};
const CADENCES = ['cad_loop90', 'cad_loop80', 'cad_line', 'cad_parade', 'cad_practice', 'cad_street'];
const SONGS = ['song_brass', 'song_parade', 'song_show', 'song_field'];
const pick = (arr, not) => { const c = arr.filter((x) => x !== not); return c[Math.floor(Math.random() * c.length)]; };

export class StadiumMusic {
  constructor(audio) {
    this.a = audio;
    const ctx = this.ctx = audio.ctx;
    // the band sits in one corner of the stands: panned a little and softened
    this.out = ctx.createGain(); this.out.gain.value = 1.35;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    this.out.connect(lp);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = -0.3; lp.connect(pan); pan.connect(audio.musicBus); } else lp.connect(audio.musicBus);
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(2.2, 2.4);
    const wet = ctx.createGain(); wet.gain.value = 0.22;
    lp.connect(this.verb); this.verb.connect(wet); wet.connect(audio.musicBus);
    // crowd chants share the room
    this.crowdOut = ctx.createGain(); this.crowdOut.gain.value = 0.9;
    this.crowdOut.connect(audio.crowdBus);
    const cw = ctx.createGain(); cw.gain.value = 0.3;
    this.crowdOut.connect(this.verb); this.verb.connect(cw); cw.connect(audio.crowdBus);

    this.buffers = {};
    this.loading = {};
    this.perf = null;
    this.chant = null;
    this.buildBabble();
    // fetch the clips in the background, the drumline first
    this.preload([...CADENCES, 'cad_break', 'fanfare', ...SONGS, 'cheer']);
  }

  impulse(seconds, decay) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * Math.min(1, i / (ctx.sampleRate * 0.02));
    }
    return buf;
  }

  // ---------- loading ----------
  async preload(names) {
    for (const n of names) { try { await this.load(n); } catch (e) { /* stays silent if a clip can't load */ } }
  }

  load(name) {
    if (this.buffers[name]) return Promise.resolve(this.buffers[name]);
    if (this.loading[name]) return this.loading[name];
    this.loading[name] = (async () => {
      const res = await fetch(BASE + name + '.mp3');
      if (!res.ok) throw new Error('clip ' + name);
      const data = await res.arrayBuffer();
      const spare = data.slice(0); // decoding detaches the buffer it's given
      let buf;
      try {
        const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const off = new Off(1, 1, 22050);
        buf = await new Promise((ok, bad) => { const p = off.decodeAudioData(data, ok, bad); if (p && p.catch) p.catch(bad); });
      } catch (e) {
        buf = await new Promise((ok, bad) => { const p = this.ctx.decodeAudioData(spare, ok, bad); if (p && p.catch) p.catch(bad); });
      }
      // where the first hit is, so drum loops stay on the beat
      const d = buf.getChannelData(0);
      let peak = 0; for (let i = 0; i < d.length; i += 4) peak = Math.max(peak, Math.abs(d[i]));
      let on = 0; for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * 0.12) { on = i; break; }
      buf.onset = Math.max(0, on / buf.sampleRate - 0.008);
      this.buffers[name] = buf;
      return buf;
    })();
    return this.loading[name];
  }

  // ---------- the band ----------
  get playing() { return !!this.perf; }

  // kind: 'cadence' (drumline until stopped), 'stand' (a song, then the drumline), 'fight'
  // (fanfare into a song), 'charge' (a short drum break). once: stop after the first piece.
  play(kind = 'cadence', { once = false, vol = 1 } = {}) {
    if (this.a.vol.music <= 0) return;
    if (this.perf && this.perf.kind === kind) return;
    this.stop(0.3);
    const g = this.ctx.createGain(); g.gain.value = vol; g.connect(this.out);
    let queue;
    if (kind === 'fight') queue = ['fanfare', pick(SONGS)];
    else if (kind === 'stand') queue = [pick(SONGS)];
    else if (kind === 'charge') queue = ['cad_break'];
    else queue = [pick(CADENCES)];
    this.perf = { kind, g, once, queue, src: null, endAt: 0, last: null };
  }

  stop(fade = 0.5) {
    const p = this.perf;
    if (!p) return;
    this.perf = null;
    const t = this.ctx.currentTime;
    p.g.gain.cancelScheduledValues(t);
    p.g.gain.setValueAtTime(p.g.gain.value, t);
    p.g.gain.linearRampToValueAtTime(0, t + fade);
    const src = p.src;
    setTimeout(() => { try { if (src) src.stop(); p.g.disconnect(); } catch (e) { /* gone */ } }, (fade + 0.1) * 1000);
  }

  // start the next clip once the last one is nearly done
  next(p) {
    const t = this.ctx.currentTime;
    if (!p.queue.length) {
      if (p.once) { this.perf = null; setTimeout(() => { try { p.g.disconnect(); } catch (e) { /* gone */ } }, 3000); return; }
      // keep the drumline going between plays; after a song, back to the drums
      p.queue.push(pick(CADENCES, p.last));
    }
    const name = p.queue[0];
    const buf = this.buffers[name];
    if (!buf) { this.load(name).catch(() => p.queue.shift()); return; } // try again next frame
    p.queue.shift();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(p.g);
    const start = Math.max(t + 0.05, p.endAt);
    const spec = CLIPS[name] || {};
    let dur;
    if (spec.loop) {
      // repeat the loop for roughly 12 to 24 seconds
      const reps = Math.max(2, Math.round((12 + Math.random() * 12) / spec.loop));
      src.loop = true; src.loopStart = buf.onset; src.loopEnd = Math.min(buf.duration, buf.onset + spec.loop);
      dur = reps * spec.loop;
      src.start(start, buf.onset);
      src.stop(start + dur + 0.02);
    } else {
      dur = buf.duration - buf.onset;
      src.start(start, buf.onset);
    }
    p.src = src; p.last = name;
    // a short breath between pieces, none inside a song pairing
    p.endAt = start + dur + (p.queue.length ? 0.1 : 0.6 + Math.random() * 1.6);
  }

  update(dt) {
    const p = this.perf;
    if (p && this.ctx.currentTime > p.endAt - 0.3) this.next(p);
    this.updateBabble(dt);
  }

  // big moments: a recorded crowd cheer on top of the synthesized crowd
  cheer(vol = 0.6) {
    const buf = this.buffers.cheer;
    if (!buf || this.a.vol.crowd <= 0) return;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(g); g.connect(this.crowdOut);
    src.start(this.ctx.currentTime + 0.05);
  }

  // ---------- crowd chants: roars and claps in rhythm ----------
  roar(t, dur, vol, dest) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.a.pink;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 750 + Math.random() * 250; bp.Q.value = 0.8;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.06);
    g.gain.setTargetAtTime(vol * 0.7, t + 0.08, dur * 0.5); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 4); src.stop(t + dur + 0.05);
  }

  clap(when, dest) {
    const ctx = this.ctx;
    for (let k = 0; k < 6; k++) {
      const src = ctx.createBufferSource(); src.buffer = this.a.white;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100 + Math.random() * 900; f.Q.value = 1.2;
      const g = ctx.createGain();
      const t = when + Math.random() * 0.03;
      g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.45, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(f); f.connect(g); g.connect(dest);
      src.start(t, Math.random() * 3); src.stop(t + 0.12);
    }
  }

  // 'defense': roar-ROAR, clap, clap. 'letsgo': roar-ROAR, clap clap clap. Repeated, building.
  startChant(kind = 'defense', reps = 4, vol = 0.5) {
    if (!this.ctx || this.chanting || this.a.vol.crowd <= 0) return;
    const ctx = this.ctx, beat = 60 / 104;
    const cg = ctx.createGain(); cg.gain.value = 1; cg.connect(this.crowdOut);
    let t = ctx.currentTime + 0.1;
    for (let r = 0; r < reps; r++) {
      const v = vol * (0.7 + 0.3 * Math.min(1, r / 2));
      this.roar(t, beat * 0.4, v * 0.8, cg);
      this.roar(t + beat, beat * 0.55, v, cg);
      if (kind === 'defense') { this.clap(t + beat * 2, cg); this.clap(t + beat * 3, cg); }
      else { this.clap(t + beat * 2, cg); this.clap(t + beat * 2.5, cg); this.clap(t + beat * 3, cg); }
      t += beat * 4;
    }
    this.chant = { kind, until: t, g: cg };
  }

  stopChant(fade = 0.3) {
    const c = this.chant;
    if (!c) return;
    this.chant = null;
    const t = this.ctx.currentTime;
    c.g.gain.cancelScheduledValues(t); c.g.gain.setValueAtTime(c.g.gain.value, t); c.g.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { try { c.g.disconnect(); } catch (e) { /* gone */ } }, (fade + 0.3) * 1000);
  }
  get chanting() { return !!this.chant && this.ctx.currentTime < this.chant.until; }

  // ---------- people talking in the stands ----------
  buildBabble() {
    const ctx = this.ctx, a = this.a;
    this.babble = [];
    this.babbleLevel = 0.3;
    for (let i = 0; i < 5; i++) {
      const src = ctx.createBufferSource(); src.buffer = a.pink; src.loop = true;
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 5; f1.frequency.value = 500;
      const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 7; f2.frequency.value = 1500;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f1); src.connect(f2); f1.connect(g); f2.connect(g);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = (i / 4) * 1.6 - 0.8; g.connect(pan); pan.connect(this.crowdOut); } else g.connect(this.crowdOut);
      src.start(0, Math.random() * 5);
      this.babble.push({ f1, f2, g, t: Math.random() * 0.2 });
    }
  }

  // 0..1: how much talking there is (more between plays, less when the crowd is roaring)
  setChatter(level) { this.babbleLevel = level; }
  // field chatter used synthetic speech; it's gone, these stay so callers needn't change
  setFieldChatter() {}

  updateBabble(dt) {
    const t = this.ctx.currentTime;
    for (const b of this.babble) {
      b.t -= dt;
      if (b.t > 0) continue;
      b.t = 0.09 + Math.random() * 0.16;
      const vow = [[300, 2200], [550, 1800], [700, 1200], [450, 850], [400, 1900], [650, 1000]][Math.floor(Math.random() * 6)];
      b.f1.frequency.setTargetAtTime(vow[0] * (0.9 + Math.random() * 0.25), t, 0.03);
      b.f2.frequency.setTargetAtTime(vow[1] * (0.9 + Math.random() * 0.2), t, 0.03);
      const on = Math.random() < 0.8 ? 1 : 0.2;
      b.g.gain.setTargetAtTime(this.babbleLevel * 0.22 * on * (0.6 + Math.random() * 0.6), t, 0.03);
    }
  }
}
