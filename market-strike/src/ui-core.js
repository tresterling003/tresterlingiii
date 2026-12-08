/* ============================================================
   MARKET STRIKE — UI core: helpers, storage, sound, art, boards
   ============================================================ */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- storage ---------- */
const Store = (() => {
  const K = { save: 'marketStrike.save.v1', prefs: 'marketStrike.prefs.v1', last: 'marketStrike.lastSetup.v1' };
  function get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  return {
    saveMatch(S) { if (!S || S.tutorial) return false; return set(K.save, { savedAt: Date.now(), state: S }); },
    loadMatch() { const d = get(K.save, null); return d && d.state && d.state.v === 1 ? d : null; },
    clearMatch() { try { localStorage.removeItem(K.save); } catch (e) { /* ignore */ } },
    prefs() { return Object.assign({ muted: false, pin: '' }, get(K.prefs, {})); },
    setPrefs(p) { set(K.prefs, Object.assign(this.prefs(), p)); },
    lastSetup() { return get(K.last, null); },
    setLastSetup(d) { set(K.last, d); },
  };
})();

/* ---------- sound: synthesized with Web Audio (no files) ---------- */
const Sound = (() => {
  let ctx = null, master = null, noiseBuf = null;
  let muted = Store.prefs().muted;
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(o) {
    const t0 = ctx.currentTime + (o.delay || 0), dur = o.dur || 0.15;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f || 440, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t0 + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  function noise(o) {
    const t0 = ctx.currentTime + (o.delay || 0), dur = o.dur || 0.4;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f || 1200, t0);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f2), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.3, t0 + (o.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }
  const fx = {
    click() { tone({ f: 1250, type: 'square', dur: 0.025, vol: 0.05 }); },
    select() { tone({ f: 980, f2: 1500, type: 'square', dur: 0.05, vol: 0.06 }); },
    error() { tone({ f: 180, type: 'square', dur: 0.14, vol: 0.09 }); tone({ f: 150, type: 'square', dur: 0.14, vol: 0.08, delay: 0.12 }); },
    ping() { tone({ f: 1480, f2: 1180, dur: 0.7, vol: 0.22 }); tone({ f: 1480, f2: 1180, dur: 0.6, vol: 0.07, delay: 0.24 }); tone({ f: 1480, f2: 1180, dur: 0.5, vol: 0.03, delay: 0.48 }); },
    scan() { tone({ f: 300, f2: 1400, type: 'sine', dur: 0.5, vol: 0.12 }); tone({ f: 600, f2: 2400, type: 'triangle', dur: 0.5, vol: 0.05 }); },
    contact() { [0, 0.16, 0.32].forEach(d => tone({ f: 1760, type: 'square', dur: 0.08, vol: 0.07, delay: d })); },
    clear() { tone({ f: 700, f2: 500, type: 'triangle', dur: 0.3, vol: 0.08 }); },
    launch() { noise({ dur: 0.5, f: 500, f2: 3800, filter: 'bandpass', q: 0.8, vol: 0.35 }); tone({ f: 180, f2: 900, type: 'sawtooth', dur: 0.4, vol: 0.05 }); },
    hit() { noise({ dur: 0.9, f: 2400, f2: 90, vol: 0.85, attack: 0.004 }); tone({ f: 95, f2: 35, dur: 0.7, vol: 0.6 }); tone({ f: 220, f2: 60, type: 'square', dur: 0.25, vol: 0.08 }); },
    miss() { noise({ dur: 0.6, f: 3200, f2: 500, filter: 'bandpass', q: 0.6, vol: 0.32 }); tone({ f: 600, f2: 260, dur: 0.25, vol: 0.05, delay: 0.05 }); },
    blocked() { tone({ f: 1320, type: 'triangle', dur: 0.9, vol: 0.18 }); tone({ f: 1980, type: 'sine', dur: 0.7, vol: 0.09 }); tone({ f: 2640, type: 'sine', dur: 0.5, vol: 0.05 }); noise({ dur: 0.25, f: 4000, filter: 'highpass', vol: 0.12 }); },
    sunk() { [0, 0.22, 0.44].forEach((d, i) => { tone({ f: 660, type: 'square', dur: 0.16, vol: 0.09, delay: d }); tone({ f: 440, type: 'square', dur: 0.06, vol: 0.06, delay: d + 0.12 }); }); noise({ dur: 1.4, f: 400, f2: 60, vol: 0.55, delay: 0.1 }); tone({ f: 70, f2: 30, dur: 1.2, vol: 0.5, delay: 0.1 }); },
    repair() { [440, 554, 659, 880].forEach((f, i) => tone({ f, type: 'square', dur: 0.09, vol: 0.06, delay: i * 0.08 })); },
    shield() { tone({ f: 300, f2: 1200, type: 'triangle', dur: 0.45, vol: 0.12 }); tone({ f: 1200, type: 'sine', dur: 0.5, vol: 0.06, delay: 0.35 }); },
    correct() { tone({ f: 784, type: 'square', dur: 0.09, vol: 0.07 }); tone({ f: 1175, type: 'square', dur: 0.16, vol: 0.07, delay: 0.09 }); },
    wrong() { tone({ f: 170, type: 'sawtooth', dur: 0.42, vol: 0.12 }); tone({ f: 120, type: 'sawtooth', dur: 0.42, vol: 0.08, delay: 0.05 }); },
    tick() { tone({ f: 1900, type: 'square', dur: 0.02, vol: 0.04 }); },
    alarm() { [0, 0.3, 0.6].forEach(d => { tone({ f: 880, type: 'square', dur: 0.14, vol: 0.08, delay: d }); tone({ f: 660, type: 'square', dur: 0.14, vol: 0.08, delay: d + 0.15 }); }); },
    drop() { [523, 659, 784, 1047].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.18, vol: 0.1, delay: i * 0.07 })); },
    event() { tone({ f: 523, type: 'triangle', dur: 0.2, vol: 0.12 }); tone({ f: 659, type: 'triangle', dur: 0.2, vol: 0.12, delay: 0.18 }); tone({ f: 523, type: 'triangle', dur: 0.3, vol: 0.1, delay: 0.36 }); },
    win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone({ f, type: i > 3 ? 'square' : 'triangle', dur: i === 5 ? 0.7 : 0.16, vol: 0.11, delay: i * 0.14 })); },
    power() { tone({ f: 120, f2: 900, type: 'sawtooth', dur: 0.5, vol: 0.06 }); tone({ f: 1800, type: 'square', dur: 0.05, vol: 0.05, delay: 0.5 }); },
  };
  return {
    play(name) { if (muted) return; try { if (!ensure()) return; if (fx[name]) fx[name](); } catch (e) { /* audio is optional */ } },
    unlock() { try { ensure(); } catch (e) { /* ignore */ } },
    toggle() { muted = !muted; Store.setPrefs({ muted }); if (!muted) this.play('select'); return muted; },
    get muted() { return muted; },
  };
})();

/* ---------- 7-segment LED digits ---------- */
const Seg = (() => {
  const MAP = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', ' ': '' };
  const H = (cx, cy, L) => `${cx - L / 2},${cy} ${cx - L / 2 + 5},${cy - 5} ${cx + L / 2 - 5},${cy - 5} ${cx + L / 2},${cy} ${cx + L / 2 - 5},${cy + 5} ${cx - L / 2 + 5},${cy + 5}`;
  const V = (cx, cy, L) => `${cx},${cy - L / 2} ${cx + 5},${cy - L / 2 + 5} ${cx + 5},${cy + L / 2 - 5} ${cx},${cy + L / 2} ${cx - 5},${cy + L / 2 - 5} ${cx - 5},${cy - L / 2 + 5}`;
  const P = { a: H(27, 6, 34), b: V(46, 26, 36), c: V(46, 66, 36), d: H(27, 86, 34), e: V(8, 66, 36), f: V(8, 26, 36), g: H(27, 46, 34) };
  function digit(ch) {
    const on = MAP[ch] === undefined ? '' : MAP[ch];
    let s = '<svg viewBox="0 0 58 92" aria-hidden="true"><g transform="translate(5,0) skewX(-6)">';
    for (const k of 'abcdefg') s += `<polygon class="${on.indexOf(k) >= 0 ? 'on' : 'off'}" points="${P[k]}"/>`;
    return s + '</g></svg>';
  }
  function colon(lit) { return `<svg viewBox="0 0 16 92" aria-hidden="true"><circle class="${lit ? 'on' : 'off'}" cx="7" cy="31" r="5"/><circle class="${lit ? 'on' : 'off'}" cx="4" cy="63" r="5"/></svg>`; }
  function render(str) {
    let s = '<span class="seg">';
    for (const ch of String(str)) s += ch === ':' ? colon(true) : digit(ch);
    return s + '</span>';
  }
  return { render };
})();

function fmtClock(ms) {
  ms = Math.max(0, ms);
  const tot = Math.ceil(ms / 1000), m = Math.floor(tot / 60), s = tot % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function pad2(n) { n = Math.max(0, Math.min(99, n)); return (n < 10 ? '0' : '') + n; }

/* ---------- icons ---------- */
const ICON = {
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
  unfull: '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6V14M12 17.5v.5"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/></svg>',
  radar: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/></svg>',
  repair: '<svg viewBox="0 0 24 24"><path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15 12l-3-3z"/></svg>',
  intel: '<svg viewBox="0 0 24 24"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/></svg>',
  rotate: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/></svg>',
};

/* ---------- original asset silhouettes (top-down hulls with financial insignia) ---------- */
const Art = (() => {
  function hullPath(L) {
    return `M10,50 C10,29 22,23 44,23 L${L - 96},23 C${L - 50},23 ${L - 16},37 ${L - 5},50 C${L - 16},63 ${L - 50},77 ${L - 96},77 L44,77 C22,77 10,71 10,50 Z`;
  }
  function deckPath(L) {
    return `M24,50 C24,37 33,32 48,32 L${L - 100},32 C${L - 62},32 ${L - 33},41 ${L - 24},50 C${L - 33},59 ${L - 62},68 ${L - 100},68 L48,68 C33,68 24,63 24,50 Z`;
  }
  function arcPt(cx, cy, r, deg) { const a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
  function wedge(cx, cy, r, a0, a1, fill) {
    const [x0, y0] = arcPt(cx, cy, r, a0), [x1, y1] = arcPt(cx, cy, r, a1);
    return `<path d="M${cx},${cy} L${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)},${y1.toFixed(1)} Z" fill="${fill}"/>`;
  }
  function emblem(id, cx, wreck) {
    const W = wreck;
    const c = (normal, alt) => W ? alt : normal;
    switch (id) {
      case 'bluechip':
        return `<circle cx="${cx}" cy="50" r="19" fill="${c('#1d66c9', '#4a0d08')}" stroke="${c('#b9dcff', '#ff6a5c')}" stroke-width="2.5"/>
          <circle cx="${cx}" cy="50" r="14.5" fill="none" stroke="${c('#eef6ff', '#ff8a7c')}" stroke-width="5" stroke-dasharray="6.5 4.9"/>
          <circle cx="${cx}" cy="50" r="7.5" fill="${c('#a8d4ff', '#ff6a5c')}"/>`;
      case 'portfolio':
        if (W) return `<circle cx="${cx}" cy="50" r="18" fill="#4a0d08" stroke="#ff6a5c" stroke-width="2.5"/>${wedge(cx, 50, 18, 0, 140, '#ff6a5c')}`;
        return `${wedge(cx, 50, 18, 0, 140, '#22d3a6')}${wedge(cx, 50, 18, 140, 250, '#ffb53b')}${wedge(cx, 50, 18, 250, 360, '#4cb9ff')}
          <circle cx="${cx}" cy="50" r="18" fill="none" stroke="#e9f2f4" stroke-width="2"/>`;
      case 'cd':
        return `<path d="M${cx - 8},47 v-8 a8,8 0 0 1 16,0 v8" fill="none" stroke="${c('#ffe2a3', '#ff8a7c')}" stroke-width="4.5"/>
          <rect x="${cx - 13}" y="45" width="26" height="20" rx="3" fill="${c('#ffb53b', '#5a1009')}" stroke="${c('#5a3602', '#ff6a5c')}" stroke-width="2"/>
          <circle cx="${cx}" cy="53" r="3" fill="${c('#3a2302', '#ff6a5c')}"/><rect x="${cx - 1.4}" y="54" width="2.8" height="6" fill="${c('#3a2302', '#ff6a5c')}"/>`;
      case 'hysa':
        return `<polyline points="${cx - 20},63 ${cx - 7},50 ${cx + 2},57 ${cx + 15},41" fill="none" stroke="${c('#4dff8c', '#ff6a5c')}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
          <polygon points="${cx + 21},35 ${cx + 19},48 ${cx + 9},39" fill="${c('#4dff8c', '#ff6a5c')}"/>`;
      case 'penny':
        return `<circle cx="${cx}" cy="50" r="16" fill="${c('#c27238', '#4a0d08')}" stroke="${c('#ffd0a1', '#ff6a5c')}" stroke-width="2.5"/>
          <path d="M${cx + 6},44 A7.5,7.5 0 1 0 ${cx + 6},56" fill="none" stroke="${c('#4a2410', '#ff8a7c')}" stroke-width="3.2" stroke-linecap="round"/>
          <line x1="${cx - 1}" y1="38" x2="${cx - 1}" y2="62" stroke="${c('#4a2410', '#ff8a7c')}" stroke-width="2.4"/>`;
    }
    return '';
  }
  /* Returns an SVG string. dir 'h' or 'v'. variant: own | wreck | dock */
  function asset(id, size, dir, variant) {
    const L = size * 100, W = variant === 'wreck';
    const hullFill = W ? 'rgba(120,14,8,.55)' : 'url(#msHull)';
    const hullStroke = W ? '#ff4b37' : '#111518';
    const deckFill = W ? 'rgba(60,6,3,.6)' : 'url(#msDeck)';
    const cx = size === 2 ? 82 : Math.round(L * 0.4);
    let extras = '';
    if (!W) {
      // superstructure and deck details
      if (size >= 3) {
        const x = Math.round(L * 0.66);
        extras += `<rect x="${x}" y="40" width="${Math.min(46, L * 0.14)}" height="20" rx="3" fill="#7c868d" stroke="#2a3035" stroke-width="2"/>
          <rect x="${x + 6}" y="45" width="10" height="10" rx="2" fill="#2a3035"/>`;
      } else {
        extras += `<rect x="118" y="42" width="24" height="16" rx="3" fill="#7c868d" stroke="#2a3035" stroke-width="2"/>`;
      }
      if (id === 'bluechip') for (let x = 60; x < L * 0.4 - 26; x += 22) extras += `<rect x="${x}" y="48.5" width="12" height="3" fill="#cfd8dc" opacity=".55"/>`;
      if (id === 'bluechip') for (let x = Math.round(L * 0.4) + 28; x < L * 0.66 - 8; x += 22) extras += `<rect x="${x}" y="48.5" width="12" height="3" fill="#cfd8dc" opacity=".55"/>`;
      extras += `<rect x="15" y="45" width="8" height="10" rx="2" fill="#2a3035"/>`;
    }
    const body = `<path d="${hullPath(L)}" fill="${hullFill}" stroke="${hullStroke}" stroke-width="${W ? 3.5 : 3}"/>
      <path d="${deckPath(L)}" fill="${deckFill}" stroke="${W ? 'rgba(255,90,70,.5)' : 'rgba(0,0,0,.35)'}" stroke-width="1.5"/>
      ${extras}${emblem(id, cx, W)}`;
    if (dir === 'v') {
      return `<svg viewBox="0 0 100 ${L}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g transform="translate(100,0) rotate(90)">${body}</g></svg>`;
    }
    return `<svg viewBox="0 0 ${L} 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${body}</svg>`;
  }
  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="msHull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#aab3b9"/><stop offset=".45" stop-color="#737d84"/><stop offset="1" stop-color="#3d454b"/></linearGradient>
    <linearGradient id="msDeck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#626c73"/><stop offset="1" stop-color="#454e55"/></linearGradient>
    <linearGradient id="msChrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".48" stop-color="#cfd7dc"/><stop offset=".52" stop-color="#8d979d"/><stop offset="1" stop-color="#e3e8eb"/></linearGradient>
    <linearGradient id="msRed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8c7f"/><stop offset=".5" stop-color="#ff3b2f"/><stop offset="1" stop-color="#9c1209"/></linearGradient>
    <filter id="msGlow" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs></svg>`;

  function logo(cls) {
    return `<svg class="${cls || 'logo'}" viewBox="0 0 640 150" role="img" aria-label="Market Strike">
      <g transform="translate(74,75)">
        <circle r="62" fill="#031614" stroke="#22e6b8" stroke-width="3"/>
        <circle r="42" fill="none" stroke="#22e6b8" stroke-opacity=".45" stroke-width="2"/>
        <circle r="22" fill="none" stroke="#22e6b8" stroke-opacity=".45" stroke-width="2"/>
        <path d="M-62 0H62M0 -62V62" stroke="#22e6b8" stroke-opacity=".35" stroke-width="1.5"/>
        <path d="M0 0 L44 -44 A62 62 0 0 0 0 -62Z" fill="#22e6b8" fill-opacity=".18"/>
        <polyline points="-44,30 -22,10 -6,20 16,-8 36,-30" fill="none" stroke="#ffb53b" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" filter="url(#msGlow)"/>
        <polygon points="46,-42 42,-18 24,-34" fill="#ffb53b"/>
        <circle cx="16" cy="-8" r="6" fill="#ff3b2f" filter="url(#msGlow)"/>
      </g>
      <text x="152" y="68" font-family="Bahnschrift,'Arial Narrow','Roboto Condensed',Arial,sans-serif" font-weight="800" font-size="62" letter-spacing="4" textLength="470" lengthAdjust="spacingAndGlyphs" fill="url(#msChrome)" stroke="#0b0d0e" stroke-width="2.5" paint-order="stroke">MARKET</text>
      <text x="152" y="134" font-family="Bahnschrift,'Arial Narrow','Roboto Condensed',Arial,sans-serif" font-weight="800" font-size="62" letter-spacing="4" textLength="470" lengthAdjust="spacingAndGlyphs" fill="url(#msRed)" stroke="#1a0503" stroke-width="2.5" paint-order="stroke" filter="url(#msGlow)">STRIKE</text>
      <rect x="152" y="80" width="470" height="3" fill="#22e6b8" opacity=".7"/>
    </svg>`;
  }
  function miniLogo() {
    return `<svg class="mini-logo" viewBox="0 0 250 40" role="img" aria-label="Market Strike">
      <circle cx="20" cy="20" r="17" fill="#031614" stroke="#22e6b8" stroke-width="2"/>
      <polyline points="8,27 15,19 20,23 30,11" fill="none" stroke="#ffb53b" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="20" cy="23" r="2.6" fill="#ff3b2f"/>
      <text x="44" y="29" font-family="Bahnschrift,'Arial Narrow','Roboto Condensed',Arial,sans-serif" font-weight="800" font-size="24" textLength="196" lengthAdjust="spacingAndGlyphs" fill="#e6ecef">MARKET <tspan fill="#ff4b37">STRIKE</tspan></text>
    </svg>`;
  }
  const blockedMark = '<svg viewBox="0 0 40 40"><polygon points="20,3 35,11.5 35,28.5 20,37 5,28.5 5,11.5" fill="rgba(98,228,255,.12)" stroke="#62e4ff" stroke-width="3"/><polygon points="20,11 27.5,15.5 27.5,24.5 20,29 12.5,24.5 12.5,15.5" fill="none" stroke="#62e4ff" stroke-width="2" opacity=".7"/></svg>';
  const repairedMark = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="rgba(77,255,140,.08)" stroke="#4dff8c" stroke-width="3" stroke-dasharray="5 4"/><path d="M20 13v14M13 20h14" stroke="#4dff8c" stroke-width="3"/></svg>';
  return { asset, DEFS, logo, miniLogo, blockedMark, repairedMark };
})();

/* ---------- board rendering ---------- */
const Board = (() => {
  function frame(n, cls, attrs, inner) {
    let cols = '', rows = '';
    for (let i = 0; i < n; i++) { cols += `<span>${String.fromCharCode(65 + i)}</span>`; rows += `<span>${i + 1}</span>`; }
    return `<div class="board ${cls}" style="--n:${n}" ${attrs || ''}><div class="cols" aria-hidden="true">${cols}</div><div class="rows" aria-hidden="true">${rows}</div><div class="field">${inner}</div></div>`;
  }
  function place(r, c, h, w) { return `grid-row:${r + 1}/span ${h || 1};grid-column:${c + 1}/span ${w || 1}`; }
  function shipEl(a, variant, extraCls) {
    const h = a.dir === 'v' ? a.size : 1, w = a.dir === 'h' ? a.size : 1;
    return `<div class="ship ${extraCls || ''}" data-asset="${a.id}" style="${place(a.r, a.c, h, w)}">${Art.asset(a.id, a.size, a.dir, variant)}</div>`;
  }
  function cell(n, r, c, cls, inner, label, focusable) {
    const co = MS.coord(r, c);
    return `<button type="button" class="cell ${cls}${c === n - 1 ? ' c-last' : ''}${r === n - 1 ? ' r-last' : ''}" data-r="${r}" data-c="${c}" style="${place(r, c)}" tabindex="${focusable ? 0 : -1}" aria-label="${esc(label || co)}"><span class="co">${co}</span>${inner || ''}</button>`;
  }
  function marker(m) {
    if (m === 'hit') return '<i class="peg hit"></i>';
    if (m === 'miss') return '<i class="peg miss"></i>';
    if (m === 'blocked') return `<span class="mk">${Art.blockedMark}</span>`;
    if (m === 'repaired') return `<span class="mk">${Art.repairedMark}</span>`;
    return '';
  }
  const MARK_LABEL = { hit: 'hit', miss: 'miss', blocked: 'shield blocked, can be targeted again', repaired: 'repaired, can be targeted again' };

  /* own fleet board */
  function own(S, sideIdx, opts) {
    opts = opts || {};
    const n = S.settings.grid, side = S.sides[sideIdx];
    let inner = '';
    side.fleet.forEach(a => {
      if (!a.placed) return;
      inner += shipEl(a, 'own', (a.sunk ? 'sunk-own' : '') + (side.ab.shieldArmed && !a.sunk ? ' armed-shield' : ''));
    });
    const rep = opts.repair ? MS.repairableCells(S, sideIdx).map(([r, c]) => MS.key(r, c)) : [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const k = MS.key(r, c), m = side.marks[k];
      const has = MS.assetAt(side, r, c);
      const lbl = MS.coord(r, c) + (has ? ', ' + MS.ASSETS[has.asset.id].name + (has.asset.dmg[has.seg] ? ' damaged' : '') : ', open water') + (m && m !== 'hit' ? ', ' + MARK_LABEL[m] : '');
      const cls = rep.indexOf(k) >= 0 ? 'repairable' : '';
      inner += cell(n, r, c, cls, marker(m), lbl, opts.repair ? rep[0] === k : (r === 0 && c === 0));
    }
    return frame(n, 'own ' + (opts.small ? 'small' : '') + (opts.repair ? '' : ' locked'), `data-board="own" data-fit="${opts.fit || 'w'}" data-maxh="${opts.maxh || 0.4}"`, inner);
  }

  /* targeting board: what the active side knows about enemy waters */
  function target(S, sideIdx, opts) {
    opts = opts || {};
    const n = S.settings.grid, opp = S.sides[1 - sideIdx], me = S.sides[sideIdx];
    const t = S.turn;
    let inner = '';
    opp.fleet.forEach(a => { if (a.sunk || opts.reveal) inner += shipEl(a, a.sunk ? 'wreck' : 'own', a.sunk ? 'wreck' : 'ghost'); });
    // latest radar scans (most recent first wins visually)
    me.scans.slice(-12).forEach(sc => {
      inner += `<div class="radar-mark ${sc.contact ? 'contact' : 'clear'}" style="${place(sc.r, sc.c, 2, 2)}" title="Radar round ${sc.round}: ${sc.contact ? 'contact' : 'no contact'}">${sc.contact ? 'CONTACT' : 'CLEAR'}</div>`;
    });
    if (t && (t.mode === 'radar' || t.mode === 'radar-free') && t.radarSel) inner += `<div class="radar-pv" style="${place(t.radarSel[0], t.radarSel[1], 2, 2)}"></div>`;
    const attack = t && t.step === 'action' && t.mode === 'attack' && !opts.locked;
    const radar = t && (t.mode === 'radar' || t.mode === 'radar-free') && !opts.locked;
    const sel = (t && t.targets) || [];
    let focusSet = false;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const m = opp.marks[MS.key(r, c)];
      const legal = !m || m === 'blocked' || m === 'repaired';
      const si = sel.findIndex(([a, b]) => a === r && b === c);
      let cls = (attack && legal) || radar ? 'legal' : '';
      let mk = marker(m);
      if (si >= 0) { cls += ' sel'; mk += `<i class="xh"></i>${sel.length > 1 || MS.targetsNeeded(S) > 1 ? `<b class="selno">${si + 1}</b>` : ''}`; }
      const lbl = MS.coord(r, c) + ', ' + (m ? MARK_LABEL[m] : 'unexplored') + (si >= 0 ? ', selected target' : '');
      const f = !focusSet && (opts.focus ? (opts.focus[0] === r && opts.focus[1] === c) : (r === 0 && c === 0));
      if (f) focusSet = true;
      inner += cell(n, r, c, cls, mk, lbl, f);
    }
    const locked = !(attack || radar);
    return frame(n, 'tgt ' + (opts.small ? 'small ' : '') + (opts.sweep === false ? '' : 'sweep ') + (locked ? 'locked' : ''), `data-board="tgt" data-fit="${opts.fit || 'box'}" data-maxh="${opts.maxh || 1}"`, inner);
  }

  /* placement board */
  function placement(fleet, n, opts) {
    opts = opts || {};
    let inner = '';
    fleet.forEach((a, i) => { if (a.placed && i !== opts.lifted) inner += shipEl(a, 'own', i === opts.sel ? 'selected-asset' : ''); });
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const cur = opts.cursor && opts.cursor[0] === r && opts.cursor[1] === c;
      inner += cell(n, r, c, cur ? 'cursor' : '', '', MS.coord(r, c), cur || (!opts.cursor && r === 0 && c === 0));
    }
    return frame(n, 'place', `data-board="place" data-fit="box" data-maxh="1"`, inner);
  }

  /* fit every board into its host */
  function fitAll() {
    $$('.board[data-fit]').forEach(b => {
      const host = b.parentElement;
      if (!host) return;
      const cs = getComputedStyle(host);
      const n = Number(getComputedStyle(b).getPropertyValue('--n')) || 8;
      let w = host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      let h = host.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const mode = b.dataset.fit;
      if (mode === 'w') h = Math.max(120, window.innerHeight * Number(b.dataset.maxh || 0.4));
      const total = Math.max(120, Math.min(w, h) - 4);
      let cell = Math.floor(total / (n + 0.55));
      cell = Math.max(14, Math.min(mode === 'w' ? 40 : 76, cell));
      const lab = Math.max(14, Math.min(26, Math.floor(cell * 0.55)));
      b.style.setProperty('--cell', cell + 'px');
      b.style.setProperty('--lab', lab + 'px');
      b.classList.toggle('small', cell < 30);
    });
  }

  function cellRect(boardEl, r, c) {
    const el = boardEl.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
    return el ? el.getBoundingClientRect() : null;
  }

  return { own, target, placement, fitAll, cellRect, marker, shipEl, frame };
})();
