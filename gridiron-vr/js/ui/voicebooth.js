// Voice Booth: record the game's voices yourself, right on the start screen (the Quest's and a
// phone's own microphone work). Pick a situation, tap RECORD, yell your line (or several, with a
// short pause between them: each line becomes its own voice), tap STOP. The lines are trimmed,
// evened out and kept in this browser (js/core/voicestore.js); the game plays them from the
// benches, the trash talkers on the field and the referee (js/core/voices.js). Never computer speech.
import { findLines, levelClip, clipShare, mixToMono, resample, encodeWav, makeZip } from '../core/voicedsp.js';
import { listClips, addClip, deleteClip, clipName } from '../core/voicestore.js';

const RATE = 24000;
const TALKER_HINT = [
  'Give him a personality: say a loud, cocky linebacker.',
  'A different guy: say a trash-talking corner, fast and mouthy.',
  'Another one: say a big, slow-talking lineman.',
];
const FIELD_MOMENTS = [
  ['line', 'Before the snap', "He's across from you at the line, trying to get in your head."],
  ['tackle', 'He just tackled you', "He put you on the ground and he's standing over you."],
  ['beat', 'You just beat him', 'You juked him, trucked him or caught one on him, and he\'s salty about it.'],
  ['score', 'His team scored', 'His team just scored, or he stopped you on a big down, and he lets you know.'],
];
// every situation: where its clips go, how many to aim for, and what's happening
const TABS = [
  { name: 'SIDELINES', intro: 'Many people at once: every take is one person on the bench. Change your voice every time (deep, high, raspy, the loud guy, the laughing guy, the quiet guy in the back). 1 to 3 seconds each.', slots: [
    { group: 'sideline', sub: 'trash', want: 15, title: 'Their bench answers you', hint: "You walk up to the other team's bench and run your mouth. The whole bench fires back: laughing at you, clowning your gear, telling you to get lost, reminding you of the score." },
    { group: 'sideline', sub: 'hype', want: 15, title: 'A sideline going crazy', hint: 'Their guy just made a huge play: a long touchdown, a monster hit, a sack, a pick. Pure excitement, guys jumping and yelling.' },
    { group: 'sideline', sub: 'groan', want: 10, title: 'A sideline that just got burned', hint: 'Their own team just got burned: a missed tackle, a fumble, a touchdown against them. Frustrated, shocked, yelling at their own guys.' },
    { group: 'chant', want: 2, split: false, max: 15, title: 'A sideline chant (optional)', hint: 'A whole sideline chanting together for 4 to 6 seconds to pump up its defense or offense. Recorded as one piece.' },
  ] },
  ...[0, 1, 2].map((idx) => ({ name: `TALKER ${idx + 1}`, intro: `Trash talker ${idx + 1} on the field: one voice, one player, coming from where he stands. Every player on the other team keeps his voice all game. ${TALKER_HINT[idx]} 2 or 3 lines for each situation.`, slots:
    FIELD_MOMENTS.map(([sub, title, hint]) => ({ group: 'field', idx, sub, want: 3, title, hint })) })),
  { name: 'REFEREE', intro: 'One voice: the referee, from where he stands.', slots: [
    { group: 'ref', want: 4, title: 'Breaking up trash talk', hint: 'A warning, then throwing the flag for taunting, then breaking up a shoving match after the whistle.' },
    { group: 'review', want: 4, title: 'Booth review (optional)', hint: 'On his microphone after a replay: the call stands, the call is reversed, the runner was down, the receiver was out, it\'s a touchdown.' },
  ] },
];
const same = (c, s) => c.group === s.group && (c.sub || null) === (s.sub || null) && (c.idx || 0) === (s.idx || 0);

const CSS = `
#booth { position: fixed; inset: 0; z-index: 30; overflow-y: auto; -webkit-overflow-scrolling: touch; background: #05070c;
  padding: max(18px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left)); }
#booth.hidden { display: none; }
#booth .bcard { max-width: 860px; margin: 0 auto; text-align: left; }
#booth .bhead { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
#booth h3 { font-family: var(--display); font-weight: 700; font-size: 54px; line-height: 0.9; margin: 6px 0 0; letter-spacing: 1px; }
#booth h3 span { color: var(--accent); }
#booth button { min-width: 0; font-size: 22px; padding: 11px 22px 7px; }
#booth .bintro { color: #c8cfdb; font-size: 15px; line-height: 1.45; margin: 10px 0 14px; }
#booth .bintro b { color: var(--gold); }
#booth .btabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
#booth .btabs button { font-size: 20px; padding: 9px 16px 5px; }
#booth .btabs button.on { background: linear-gradient(180deg, #ff8a4d, #ff4d0f 55%, #d63a05); }
#booth .tintro { color: #9aa4b8; font-size: 14px; line-height: 1.4; margin: 4px 0 10px; }
#booth .slot { background: linear-gradient(180deg, rgba(255,255,255,0.07), rgba(255,255,255,0.03)); border-left: 3px solid var(--accent); padding: 12px 14px; margin-bottom: 10px;
  display: grid; grid-template-columns: 1fr auto; gap: 8px 14px; align-items: center; }
#booth .slot.done { border-left-color: #3ccf6a; }
#booth .slot b { font-family: var(--display); font-weight: 600; font-size: 25px; letter-spacing: 0.6px; text-transform: uppercase; }
#booth .slot .prog { margin-left: 10px; color: var(--gold); font-weight: 800; font-size: 14px; letter-spacing: 1px; }
#booth .slot.done .prog { color: #3ccf6a; }
#booth .slot p { margin: 3px 0 0; color: #c8cfdb; font-size: 14px; line-height: 1.4; }
#booth .rec { background: linear-gradient(180deg, #e8343a, #b5121b); }
#booth .rec { min-width: 170px; }
#booth .rec.live { background: #fff; color: #b5121b; animation: none; }
#booth .takes { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; }
#booth .take { display: inline-flex; align-items: center; background: rgba(255,255,255,0.08); font: 600 14px var(--ui); }
#booth .take button { font: 700 14px var(--ui); padding: 7px 10px; clip-path: none; background: transparent; box-shadow: none; letter-spacing: 0; }
#booth .take button.del { color: #ff8080; padding-left: 4px; }
#booth .take button.del.sure { background: #b5121b; color: #fff; }
#booth .meter { grid-column: 1 / -1; height: 8px; background: rgba(255,255,255,0.1); display: none; }
#booth .meter i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #3ccf6a, #ffd400 70%, #ff4d0f); transition: width 0.05s; }
#booth .live-slot .meter { display: block; }
#booth .msg { grid-column: 1 / -1; color: var(--accent2); font-size: 14px; font-weight: 600; min-height: 0; }
#booth .bfoot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin: 16px 0 8px; color: #9aa4b8; font-size: 14px; }
#booth .bnote { color: #6f7a90; font-size: 12.5px; line-height: 1.4; margin-top: 4px; }
@media (max-width: 560px) { #booth .slot { grid-template-columns: 1fr; } #booth h3 { font-size: 42px; } }
#booth .btabs button, #booth .take button, #booth .bdone { width: auto; }
`;

export function setupVoiceBooth(openButton) {
  if (!openButton) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'booth'; root.className = 'hidden';
  root.innerHTML = `<div class="bcard">
    <div class="bhead"><h3>VOICE <span>BOOTH</span></h3><button class="primary bdone">DONE</button></div>
    <div class="bintro">Everything the players yell in the game is <b>you</b>. Pick a situation, tap <b>RECORD</b> and yell it like you're on the sideline, then tap <b>STOP</b>.
      Say one line, or several with a short pause between them: each line becomes its own voice. Your own words: each one is a situation, not a script.</div>
    <div class="btabs"></div><div class="tintro"></div><div class="bslots"></div>
    <div class="bfoot"><span class="btotal"></span><button class="bdl">DOWNLOAD MY VOICES</button></div>
    <div class="bnote">Your recordings stay in this browser on this device, so record on the device you play on (the Quest has a microphone built in).
      A quiet room is best; if a take crackles, step back a little. DOWNLOAD MY VOICES saves them all as one .zip file.</div>
  </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);

  let tab = 0, clips = [], ctx = null, rec = null, player = null;
  const notify = () => window.dispatchEvent(new Event('voices-changed'));
  const audio = () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!ctx && AC) ctx = new AC();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  async function refresh() { clips = await listClips(); render(); }

  function render() {
    const tabs = $('.btabs'); tabs.innerHTML = '';
    TABS.forEach((t, i) => {
      const n = clips.filter((c) => t.slots.some((s) => same(c, s))).length;
      const b = document.createElement('button'); b.textContent = n ? `${t.name} · ${n}` : t.name; if (i === tab) b.className = 'on';
      b.onclick = () => { if (rec) return; tab = i; render(); };
      tabs.appendChild(b);
    });
    $('.tintro').textContent = TABS[tab].intro;
    const box = $('.bslots'); box.innerHTML = '';
    for (const s of TABS[tab].slots) {
      const mine = clips.filter((c) => same(c, s));
      const el = document.createElement('div'); el.className = 'slot' + (mine.length >= s.want ? ' done' : '');
      el.innerHTML = `<div><b></b><span class="prog">${mine.length} / ${s.want}</span><p></p></div><button class="rec">● RECORD</button>
        <div class="meter"><i></i></div><div class="msg"></div><div class="takes"></div>`;
      el.querySelector('b').textContent = s.title; el.querySelector('p').textContent = s.hint;
      const takes = el.querySelector('.takes');
      mine.forEach((c, i) => {
        const t = document.createElement('span'); t.className = 'take';
        const play = document.createElement('button'); play.textContent = `▶ ${i + 1}`; play.title = 'Play';
        play.onclick = () => playClip(c);
        const del = document.createElement('button'); del.className = 'del'; del.textContent = '✕'; del.title = 'Delete';
        del.onclick = async () => {
          if (!del.classList.contains('sure')) { del.classList.add('sure'); del.textContent = 'DELETE?'; setTimeout(() => { del.classList.remove('sure'); del.textContent = '✕'; }, 2500); return; }
          await deleteClip(c.id); notify(); refresh();
        };
        t.append(play, del); takes.appendChild(t);
      });
      const btn = el.querySelector('.rec');
      btn.onclick = () => (rec ? stop() : start(s, el));
      box.appendChild(el);
    }
    const total = clips.length;
    $('.btotal').textContent = total ? `${total} voice line${total === 1 ? '' : 's'} recorded` : 'Nothing recorded yet: the benches are just a wordless roar until you do.';
    $('.bdl').disabled = !total;
  }

  async function playClip(c) {
    const a = audio(); if (!a) return;
    try {
      const buf = await a.decodeAudioData(await c.blob.arrayBuffer());
      if (player) try { player.stop(); } catch { /* already stopped */ }
      player = a.createBufferSource(); player.buffer = buf; player.connect(a.destination); player.start();
    } catch { /* unreadable clip */ }
  }

  async function start(slot, el) {
    const msg = el.querySelector('.msg'), btn = el.querySelector('.rec');
    msg.textContent = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg.textContent = window.isSecureContext ? "This browser can't record. Try the Meta Quest Browser, Chrome or Safari." : 'Recording needs the https:// address of the game.';
      return;
    }
    const a = audio();
    if (!a) { msg.textContent = "This browser can't record sound."; return; }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false, channelCount: 1 } });
    } catch {
      msg.textContent = 'The game needs your microphone to record. Allow it when the browser asks (or in the site settings) and tap RECORD again.';
      return;
    }
    // raw samples straight from the mic (no codecs to decode afterwards)
    const src = a.createMediaStreamSource(stream), proc = a.createScriptProcessor(4096, 1, 1), mute = a.createGain();
    mute.gain.value = 0;
    const chunks = [], bar = el.querySelector('.meter i'), max = slot.max || 30, t0 = performance.now();
    let shown = -1;
    proc.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0); chunks.push(Float32Array.from(d));
      let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * d[i];
      bar.style.width = Math.min(100, Math.sqrt(s / (d.length / 4)) * 400) + '%';
      const t = (performance.now() - t0) / 1000, sec = Math.floor(t);
      if (sec !== shown) { shown = sec; btn.textContent = `■ STOP · ${sec}s`; }
      if (t > max) stop();
    };
    src.connect(proc); proc.connect(mute); mute.connect(a.destination);
    rec = { slot, el, stream, src, proc, mute, chunks, rate: a.sampleRate };
    el.classList.add('live-slot'); btn.classList.add('live'); btn.textContent = '■ STOP';
    root.querySelectorAll('.rec').forEach((b) => { if (b !== btn) b.disabled = true; });
  }

  async function stop() {
    if (!rec) return;
    const r = rec; rec = null;
    try { r.src.disconnect(); r.proc.disconnect(); r.mute.disconnect(); } catch { /* gone */ }
    r.stream.getTracks().forEach((t) => t.stop());
    const msg = r.el.querySelector('.msg'), btn = r.el.querySelector('.rec');
    btn.textContent = 'SAVING…'; btn.disabled = true;
    const n = r.chunks.reduce((s, c) => s + c.length, 0), x = new Float32Array(n);
    let o = 0; for (const c of r.chunks) { x.set(c, o); o += c.length; }
    const res = await saveTake(x, r.rate, r.slot);
    notify();
    await refresh();
    const live = [...root.querySelectorAll('.slot')][TABS[tab].slots.indexOf(r.slot)];
    if (live) live.querySelector('.msg').textContent = res;
    else msg.textContent = res;
  }

  async function saveTake(x, rate, slot) {
    const mono = mixToMono([x]);
    const lines = findLines(mono, rate, { split: slot.split !== false });
    if (!lines.length) return "Didn't hear anything. Get a little closer and yell it.";
    let crackle = false, saved = 0;
    for (const [a, b] of lines.slice(0, 20)) {
      let y = mono.subarray(a, b);
      if (clipShare(y) > 0.002) crackle = true;
      y = resample(levelClip(y, rate), rate, RATE);
      await addClip({ group: slot.group, sub: slot.sub || null, idx: slot.idx || 0, blob: new Blob([encodeWav(y, RATE)], { type: 'audio/wav' }), dur: y.length / RATE });
      saved++;
    }
    return `Saved ${saved} line${saved === 1 ? '' : 's'}.` + (crackle ? ' Some of it crackled: step back from the mic a little.' : '') +
      (slot.group === 'sideline' ? ' Change your voice for the next one.' : '');
  }

  async function download() {
    const all = await listClips();
    const order = (c) => ['sideline', 'field', 'ref', 'review', 'chant'].indexOf(c.group) * 1000 + (c.idx || 0) * 100 + ['trash', 'hype', 'groan', 'line', 'tackle', 'beat', 'score', 'any'].indexOf(c.sub || 'any') * 10;
    all.sort((a, b) => order(a) - order(b) || a.made - b.made);
    const count = new Map(), files = [];
    for (const c of all) {
      const key = clipName(c, 0); count.set(key, (count.get(key) || 0) + 1);
      files.push({ name: clipName(c, count.get(key)), data: new Uint8Array(await c.blob.arrayBuffer()) });
    }
    const url = URL.createObjectURL(new Blob([makeZip(files)], { type: 'application/zip' }));
    const link = document.createElement('a'); link.href = url; link.download = 'my-gridiron-voices.zip';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  openButton.addEventListener('click', () => { root.classList.remove('hidden'); refresh(); });
  $('.bdone').onclick = async () => { if (rec) await stop(); if (player) try { player.stop(); } catch { /* stopped */ } root.classList.add('hidden'); };
  $('.bdl').onclick = () => download();
}
