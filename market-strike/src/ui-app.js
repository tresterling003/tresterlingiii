/* ============================================================
   MARKET STRIKE — Application: screens, flow, input, effects
   ============================================================ */
const App = (() => {
  'use strict';
  let S = null;                 // live match state (engine)
  let view = 'title';           // title | setup | quick | teacher | game
  let busy = false;             // animation lock
  let gate = false;             // privacy gate after resuming a saved match
  let modal = null;             // { kind, ... }
  let draft = null;             // setup form
  let pl = null;                // placement working copy
  let qui = { key: null, pick: null, num: '', focused: false, msg: '' };
  let focusTgt = [0, 0], focusOwn = [0, 0];
  let tut = null;               // tutorial progress
  let feedbackReadyAt = 0;
  let lastTick = performance.now(), lastSave = 0, lastBeep = -1;
  let resultsTab = 'summary', reviewSide = 0;
  let teacher = { tab: 'bank', filter: 'all', search: '', show: true };
  let suppressClick = false;
  let restoreFocus = null;

  const TEAM_COLOR = i => i ? 'var(--team1)' : 'var(--team0)';
  const LED_CLASS = i => i ? 'amber' : 'blue';
  const teamName = i => esc(S.teams[i].name);

  /* =========================================================
     RENDER ROOT
     ========================================================= */
  function render() {
    const screen = $('#screen');
    let html = '', layers = [];
    if (modal && !busy) $$('#fx .banner').forEach(b => b.remove());
    if (view === 'title') html = titleHTML();
    else if (view === 'setup') html = setupHTML();
    else if (view === 'quick') html = quickHTML();
    else if (view === 'teacher') html = teacherHTML();
    else if (view === 'game' && S) {
      const ph = S.phase;
      if (ph === 'pass' && S.tutorial) { MS.beginTurn(S); return render(); }
      if (ph === 'placePass') html = privacyHTML('place');
      else if (ph === 'place') html = placementHTML();
      else if (ph === 'pass') html = privacyHTML('turn');
      else if (ph === 'turn') {
        html = consoleHTML();
        const t = S.turn;
        if (t.step === 'queue') layers.push(queueHTML());
        if (t.step === 'question' || t.step === 'feedback') layers.push(terminalHTML(t.q, 'turn'));
      } else if (ph === 'gameover') html = resultsHTML();
      else if (ph === 'sdPass') html = privacyHTML('sd');
      else if (ph === 'sdQuestion' || ph === 'sdFeedback') { html = sdBackdropHTML(); layers.push(terminalHTML(S.sd.q, 'sd')); }
      if (gate && ['place', 'turn', 'sdQuestion', 'sdFeedback'].indexOf(ph) >= 0) layers.push(`<div class="layer">${privacyHTML('gate')}</div>`);
      if (S.paused) layers.push(pauseHTML());
    }
    if (modal) layers.push(modalHTML());
    screen.innerHTML = html;
    const ov = $('#overlay');
    ov.innerHTML = layers.map(l => `<div class="layer" style="position:absolute;inset:0">${l}</div>`).join('');
    ov.classList.toggle('show', layers.length > 0);
    renderCoach();
    Board.fitAll();
    updateClocks(true);
    const log = $('.log'); if (log) log.scrollTop = log.scrollHeight;
    afterRender();
  }

  function afterRender() {
    // focus management for keyboard users
    if (restoreFocus) {
      const el = typeof restoreFocus === 'string' ? $(restoreFocus) : restoreFocus;
      restoreFocus = null;
      if (el) { el.focus({ preventScroll: true }); return; }
    }
    const top = $('#overlay .layer:last-child');
    const scope = top || $('#screen');
    if (!scope) return;
    if (top && top.contains(document.activeElement)) return;
    const auto = scope.querySelector('[data-autofocus]');
    if (auto && !auto.disabled) auto.focus({ preventScroll: true });
    else if (top) { const b = top.querySelector('button:not(:disabled), input'); if (b) b.focus({ preventScroll: true }); }
  }

  function save(force) {
    if (!S || S.tutorial) return;
    if (S.phase === 'gameover') { Store.clearMatch(); return; }
    if (force || performance.now() - lastSave > 300) { Store.saveMatch(S); lastSave = performance.now(); }
  }

  /* =========================================================
     TITLE / MENUS
     ========================================================= */
  function titleHTML() {
    const sv = Store.loadMatch();
    let saveLine = '';
    if (sv) {
      const st = sv.state, d = new Date(sv.savedAt);
      const where = st.phase === 'place' || st.phase === 'placePass' ? 'fleet deployment' : st.phase.indexOf('sd') === 0 ? 'sudden death' : 'round ' + st.round;
      saveLine = `<span class="save-info">${esc(st.teams[0].name)} vs ${esc(st.teams[1].name)} · ${where} · saved ${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>`;
    }
    return `<div class="title-screen">
      <div class="title-plate plate screws">
        <div class="ledbar">
          <div class="grp"><label class="engrave"><span class="led green on"></span>Power</label><label class="engrave"><span class="led amber on pulse"></span>Market Link</label><label class="engrave"><span class="led red ${Sound.muted ? '' : 'on'}"></span>Audio</label></div>
          <div class="engrave">Model MS-1 · Personal Finance Command Unit</div>
        </div>
        <div>
          ${Art.logo('logo')}
          <div class="vfd tagline">TACTICAL REVIEW · SAVINGS ACCOUNTS &amp; THE STOCK MARKET</div>
          <div class="menu" style="margin-top:16px">
            <button class="key amber lg" data-act="newMatch" data-autofocus>New Match<span class="sub">1 vs 1 · 2 vs 2 · 3 vs 3 pass-and-play</span></button>
            ${sv ? `<button class="key green" data-act="resume">Resume Saved Match${saveLine}</button>` : ''}
            <div class="grid2" style="gap:10px">
              <button class="key" data-act="tutorial">Interactive Tutorial<span class="sub">Hands-on training · under 3 minutes</span></button>
              <button class="key" data-act="quick">Quick Start<span class="sub">One-minute instructions</span></button>
              <button class="key" data-act="manual">Field Manual<span class="sub">Complete rules &amp; controls</span></button>
              <button class="key ghost" data-act="teacher">Teacher Tools<span class="sub">Answer key · question bank</span></button>
            </div>
          </div>
        </div>
        <div class="crt title-radar"><div class="ring"></div><div class="beam"></div><i class="blip" style="left:64%;top:30%"></i><i class="blip" style="left:30%;top:62%;animation-delay:-2.1s"></i></div>
      </div>
      ${footControls()}
    </div>`;
  }
  function footControls() {
    return `<div class="foot-controls">
      <button class="key iconbtn ghost" data-act="sound" title="Sound on/off (M)" aria-label="Toggle sound">${Sound.muted ? ICON.mute : ICON.sound}</button>
      <button class="key iconbtn ghost" data-act="fullscreen" title="Fullscreen" aria-label="Toggle fullscreen">${document.fullscreenElement ? ICON.unfull : ICON.full}</button>
    </div>`;
  }

  function quickHTML() {
    return `<div class="page"><div class="page-inner">
      <div class="page-head plate screws"><h1>Quick Start · 60 Seconds</h1><div class="row"><button class="key sm" data-act="home">Main Menu</button></div></div>
      <div class="sec plate">
        <ol class="qs-steps">
          <li><b>SET UP.</b> Choose 1 vs 1, 2 vs 2, or 3 vs 3, pick Quick (about 30 min) or Standard (about 45 min), and type team names. Press <b>LAUNCH MISSION</b>.</li>
          <li><b>DEPLOY.</b> Each team secretly places its financial assets: drag them, tap an asset then a square, or press <b>RANDOM DEPLOY</b>. The other team looks away.</li>
          <li><b>PASS.</b> When the privacy screen appears, hand the Chromebook to the named team. <b>Hold READY</b> to take command.</li>
          <li><b>PICK A STRIKE.</b> Standard = vocabulary (1 attack). Tactical = scenario (attack <i>or</i> radar scan). Double = calculation (2 attacks). A wrong answer ends your turn.</li>
          <li><b>FIRE.</b> Tap squares on <b>Enemy Waters</b>, then press the red <b>FIRE</b> button. Red peg = hit. White peg = miss.</li>
          <li><b>WIN.</b> Destroy every enemy asset, or have the most fleet health when match time runs out. Use Shield, Radar, Repair, and Intel wisely.</li>
        </ol>
        <p class="small-note" style="margin-top:12px">Keyboard: <span class="kbd">1</span><span class="kbd">2</span><span class="kbd">3</span> strike type · <span class="kbd">A</span>–<span class="kbd">D</span> answers · <span class="kbd">Enter</span> lock in · arrows move on the board · <span class="kbd">F</span> fire · <span class="kbd">R</span> rotate · <span class="kbd">P</span> pause · <span class="kbd">M</span> mute</p>
      </div>
      <div class="launch-bar plate"><button class="key" data-act="tutorial">Try the Tutorial</button><button class="key amber lg" data-act="newMatch" data-autofocus>New Match</button></div>
    </div></div>`;
  }

  /* =========================================================
     SETUP
     ========================================================= */
  function defaultDraft() {
    const last = Store.lastSetup();
    const d = {
      mode: 1, preset: 'quick',
      teams: [{ name: '', members: ['', '', ''] }, { name: '', members: ['', '', ''] }],
      settings: { grid: 7, fleet: 'quick', matchMin: 30, timers: Object.assign({}, MS.DEFAULT_TIMERS), events: false, firstTurn: 'coin' },
    };
    if (last) {
      d.mode = last.mode || 1;
      d.teams = last.teams.map(t => ({ name: t.name || '', members: [0, 1, 2].map(i => (t.members && t.members[i]) || '') }));
      if (last.settings) { d.settings = Object.assign(d.settings, last.settings); d.settings.timers = Object.assign({}, MS.DEFAULT_TIMERS, last.settings.timers || {}); d.preset = last.preset || 'custom'; }
    }
    return d;
  }
  function applyPreset(p) {
    draft.preset = p;
    if (MS.PRESETS[p]) Object.assign(draft.settings, MS.PRESETS[p]);
  }
  function setupHTML() {
    const d = draft, st = d.settings, T = st.timers;
    const modeBtn = m => `<button class="key ${d.mode === m ? 'sel amber' : ''}" data-act="setMode" data-v="${m}">${m} vs ${m}</button>`;
    const presetCard = (p, title, lines) => `<button class="key mode-card ${d.preset === p ? 'sel amber' : ''}" data-act="preset" data-v="${p}"><b>${title}</b><span class="sub">${lines}</span></button>`;
    const team = i => {
      const t = d.teams[i];
      let mem = '';
      for (let j = 0; j < d.mode; j++) mem += `<input class="inp" maxlength="18" data-bind="member" data-t="${i}" data-j="${j}" value="${esc(t.members[j])}" placeholder="Student ${j + 1} name (optional)" aria-label="Team ${i + 1} student ${j + 1}">`;
      return `<div class="team-card"><div class="tc-head" style="color:${TEAM_COLOR(i)}"><span class="led ${LED_CLASS(i)} on"></span>${d.mode === 1 ? 'Player' : 'Team'} ${i ? 'Bravo' : 'Alpha'}</div>
        <label class="field-lbl" for="tn${i}">${d.mode === 1 ? 'Player / call sign' : 'Team name'}</label>
        <input class="inp" id="tn${i}" maxlength="22" data-bind="team" data-t="${i}" value="${esc(t.name)}" placeholder="${i ? 'Team Bravo' : 'Team Alpha'}">
        ${d.mode > 1 ? `<div class="members"><span class="field-lbl" style="margin:4px 0 0">Students (they take turns as Commander)</span>${mem}</div>` : ''}
      </div>`;
    };
    const sel = (bind, opts, val) => `<select class="inp" data-bind="${bind}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const num = (k, min, max) => `<input class="inp num-inp" type="number" min="${min}" max="${max}" step="5" data-bind="timer" data-k="${k}" value="${T[k]}" ${T.on ? '' : 'disabled'} aria-label="${k} seconds">`;
    const assets = MS.FLEETS[st.fleet].map(([id, sz]) => MS.ASSETS[id].name + ' (' + sz + ')').join(' · ');
    return `<div class="page"><div class="page-inner">
      <div class="page-head plate screws"><h1>Mission Configuration</h1><div class="row"><span class="hint">Students can set this up on their own.</span><button class="key sm" data-act="home">Main Menu</button></div></div>
      <div class="grid2">
        <div class="sec plate"><h2><span class="led green on"></span>Format</h2><div class="seg-group">${modeBtn(1)}${modeBtn(2)}${modeBtn(3)}</div>
          <p class="small-note" style="margin:10px 0 0">All teams share one Chromebook. A privacy screen appears every time the device changes hands.</p></div>
        <div class="sec plate"><h2><span class="led amber on"></span>Match Type</h2><div class="grid3">
          ${presetCard('quick', 'Quick Match', '7×7 grid · 4 assets · 30 min')}
          ${presetCard('standard', 'Standard Match', '8×8 grid · 5 assets · 45 min')}
          ${presetCard('classic', 'Classic Long', '10×10 grid · 5 assets · 60 min')}
        </div></div>
      </div>
      <div class="sec plate"><h2><span class="led blue on"></span>${d.mode === 1 ? 'Players' : 'Teams'}</h2><div class="grid2">${team(0)}${team(1)}</div></div>
      <div class="sec plate"><h2><span class="led red on"></span>Settings ${d.preset === 'custom' ? '<span class="chip" style="color:var(--amber)">Custom Match</span>' : ''}</h2>
        <div class="grid3">
          <div><span class="field-lbl">Grid size</span>${sel('grid', [[7, '7 × 7 (Quick)'], [8, '8 × 8 (Standard)'], [10, '10 × 10 (Classic)']], st.grid)}</div>
          <div><span class="field-lbl">Fleet</span>${sel('fleet', [['quick', 'Quick fleet · 4 assets, 11 spaces'], ['standard', 'Standard fleet · 5 assets, 17 spaces']], st.fleet)}</div>
          <div><span class="field-lbl">Match time limit</span>${sel('matchMin', [[0, 'No limit'], [10, '10 minutes'], [15, '15 minutes'], [20, '20 minutes'], [25, '25 minutes'], [30, '30 minutes'], [35, '35 minutes'], [40, '40 minutes'], [45, '45 minutes'], [50, '50 minutes'], [60, '60 minutes'], [75, '75 minutes'], [90, '90 minutes']], st.matchMin)}</div>
        </div>
        <p class="small-note" style="margin:8px 0 12px">Fleet: ${esc(assets)}. Asset sizes are game mechanics only; they do not represent real value, risk, or investment strength.</p>
        <div class="row" style="gap:18px;align-items:flex-end">
          <label class="toggle"><input type="checkbox" data-bind="timersOn" ${T.on ? 'checked' : ''}> Timers on</label>
          <label><span class="field-lbl">Vocabulary (s)</span>${num('vocab', 10, 120)}</label>
          <label><span class="field-lbl">Scenario (s)</span>${num('scenario', 15, 180)}</label>
          <label><span class="field-lbl">Calculation (s)</span>${num('calc', 20, 240)}</label>
          <label><span class="field-lbl">Targeting (s)</span>${num('target', 15, 180)}</label>
          <div><span class="field-lbl">First turn</span>${sel('firstTurn', [['coin', 'Coin toss'], ['0', d.mode === 1 ? 'Player Alpha' : 'Team Alpha'], ['1', d.mode === 1 ? 'Player Bravo' : 'Team Bravo']], st.firstTurn)}</div>
          <label class="toggle" title="Fictional headlines with small, balanced effects every 3 rounds"><input type="checkbox" data-bind="events" ${st.events ? 'checked' : ''}> Market Events</label>
        </div>
        <p class="small-note" style="margin:8px 0 0">Market Events are off by default for competitive fairness. They never remove fleet health.</p>
      </div>
      <div class="launch-bar plate screws">
        <div class="est">${st.matchMin ? `Match clock ${st.matchMin}:00 · then the current round finishes` : 'No match time limit'} · ${st.grid}×${st.grid} · ${MS.FLEETS[st.fleet].length} assets</div>
        <button class="key amber lg" data-act="launch" data-autofocus>Launch Mission ▸</button>
      </div>
    </div></div>`;
  }
  function onSetupInput(el) {
    const b = el.dataset.bind, st = draft.settings;
    let rerender = false;
    if (b === 'team') draft.teams[+el.dataset.t].name = el.value;
    else if (b === 'member') draft.teams[+el.dataset.t].members[+el.dataset.j] = el.value;
    else if (b === 'grid') { st.grid = +el.value; draft.preset = 'custom'; rerender = true; }
    else if (b === 'fleet') { st.fleet = el.value; draft.preset = 'custom'; rerender = true; }
    else if (b === 'matchMin') { st.matchMin = +el.value; draft.preset = 'custom'; rerender = true; }
    else if (b === 'timersOn') { st.timers.on = el.checked; draft.preset = draft.preset; rerender = true; }
    else if (b === 'timer') { const v = Math.round(+el.value); if (v > 0) st.timers[el.dataset.k] = Math.max(5, Math.min(300, v)); }
    else if (b === 'firstTurn') st.firstTurn = el.value;
    else if (b === 'events') st.events = el.checked;
    if (rerender) { const id = el.id || null; render(); if (id) { const n = document.getElementById(id); if (n) n.focus(); } }
  }
  function launch() {
    const d = draft;
    const cfg = {
      mode: d.mode,
      teams: d.teams.map((t, i) => ({ name: t.name, members: t.members.slice(0, d.mode).map((m, j) => m || (d.mode === 1 ? (t.name || '') : '')) })),
      settings: Object.assign({}, d.settings, { preset: d.preset, timers: Object.assign({}, d.settings.timers) }),
    };
    if (d.mode === 1) cfg.teams.forEach((t, i) => { t.members = [t.name || (i ? 'Player Bravo' : 'Player Alpha')]; if (!t.name) t.name = i ? 'Player Bravo' : 'Player Alpha'; });
    Store.setLastSetup({ mode: d.mode, teams: d.teams, settings: d.settings, preset: d.preset });
    S = MS.newMatch(cfg);
    view = 'game'; gate = false; pl = null;
    Sound.play('power');
    save(true);
    render();
  }

  /* =========================================================
     PRIVACY SCREENS
     ========================================================= */
  function privacyHTML(kind) {
    let side, h1 = '', body = '', btn = 'Hold to take command', warn = 'Privacy screen', extra = '';
    if (kind === 'place') {
      side = S.placeSide;
      h1 = `<span class="tm" style="color:${TEAM_COLOR(side)}">${teamName(side)}</span>Deploy your fleet`;
      body = `<p>Pass the Chromebook to <b>${teamName(side)}</b>. You will secretly place your financial assets.</p><p class="look">${teamName(1 - side)}: look away from the screen</p>`;
      btn = 'Hold to begin deployment';
    } else if (kind === 'turn') {
      side = S.current;
      const member = S.teams[side].members[S.sides[side].member];
      if (S.coin && !S.coin.shown) {
        extra = `<div class="coin"><div class="disc">${S.coin.method === 'coin' ? '$' : '⇄'}</div><div class="vfd">${S.coin.method === 'coin' ? 'COIN TOSS' : S.coin.method === 'alternate' ? 'REMATCH · FIRST TURN ALTERNATES' : 'FIRST TURN'} — ${teamName(side).toUpperCase()} FIRES FIRST</div></div>`;
      }
      h1 = `<span class="tm" style="color:${TEAM_COLOR(side)}">${teamName(side)}</span>Take command`;
      body = `<p>Round ${S.round}${S.mode > 1 ? ` · Commander on deck: <b>${esc(member)}</b>` : ''}</p><p class="look">${teamName(1 - side)}: look away · do not watch the screen</p>`;
      if (S.finalRound) body += `<p><span class="final-badge">FINAL ROUND · MATCH TIME EXPIRED</span></p>`;
    } else if (kind === 'sd') {
      side = S.sd.side;
      warn = 'Sudden death';
      h1 = `<span class="tm" style="color:${TEAM_COLOR(side)}">${teamName(side)}</span>Financial challenge`;
      body = `<p>Round ${S.sd.round}. Fleet health and accuracy are tied. Each side answers one calculation. If one side is correct and the other is not, that side wins.</p><p class="look">${teamName(1 - side)}: please wait your turn</p>`;
      btn = 'Hold to begin';
      if (S.sd.round > 3) extra = `<button class="key ghost sm" data-act="sdDraw" style="margin-top:12px">Teacher: declare a draw</button>`;
    } else if (kind === 'gate') {
      side = S.phase === 'place' ? S.placeSide : S.phase.indexOf('sd') === 0 ? S.sd.side : S.current;
      warn = 'Match resumed';
      h1 = `<span class="tm" style="color:${TEAM_COLOR(side)}">${teamName(side)}</span>Turn in progress`;
      body = `<p>This saved match was paused in the middle of ${teamName(side)}'s ${S.phase === 'place' ? 'fleet deployment' : 'turn'}.</p><p class="look">Only ${teamName(side)} should view the screen</p>`;
      btn = 'Hold to continue';
    }
    return `<div class="privacy" role="dialog" aria-label="Privacy screen">
      <div class="bgradar"></div><div class="rings"></div>
      <div class="box">
        <div class="vfd warn">◆ ${warn.toUpperCase()} ◆</div>
        ${extra && kind === 'turn' ? extra : ''}
        <h1>${h1}</h1>${body}
        <button class="key amber lg hold" data-hold="${kind}" data-autofocus>${btn}<span class="fillbar"></span></button>
        <div class="small-note" style="margin-top:10px">Press and hold for one second (mouse, touch, Enter, or Space).</div>
        ${kind === 'sd' ? extra : ''}
      </div>
      ${kind !== 'gate' ? `<div class="foot-controls"><button class="key iconbtn ghost" data-act="pause" title="Pause / menu (P)" aria-label="Pause">${ICON.pause}</button>${'' }</div>` : ''}
    </div>`;
  }
  function holdComplete(kind) {
    Sound.play('power');
    if (kind === 'gate') { gate = false; render(); return; }
    if (kind === 'place') { S.phase = 'place'; save(); render(); return; }
    if (kind === 'turn') { MS.beginTurn(S); focusTgt = [0, 0]; save(); playQueueSound(); render(); return; }
    if (kind === 'sd') { MS.sdReady(S); save(); render(); }
  }

  /* hold-to-confirm buttons (prevents accidental reveals) */
  const Hold = (() => {
    let cur = null;
    function start(el) {
      if (cur) return;
      cur = { el, t0: performance.now(), raf: 0 };
      const step = () => {
        if (!cur) return;
        const p = Math.min(1, (performance.now() - cur.t0) / 850);
        cur.el.style.setProperty('--p', p);
        if (p >= 1) { const k = cur.el.dataset.hold; cur = null; holdComplete(k); return; }
        cur.raf = requestAnimationFrame(step);
      };
      Sound.play('click');
      cur.raf = requestAnimationFrame(step);
    }
    function stop() { if (!cur) return; cancelAnimationFrame(cur.raf); cur.el.style.setProperty('--p', 0); cur = null; }
    return { start, stop, get active() { return !!cur; } };
  })();

  /* =========================================================
     PLACEMENT
     ========================================================= */
  function ensurePl() {
    if (!pl || pl.side !== S.placeSide || pl.matchId !== S.id) {
      pl = { matchId: S.id, side: S.placeSide, fleet: MS.clone(S.sides[S.placeSide].fleet), sel: 0, dir: 'h', cursor: [0, 0], drag: null, msg: '' };
    }
    return pl;
  }
  function placementHTML() {
    const p = ensurePl(), n = S.settings.grid, side = p.side;
    const all = p.fleet.every(a => a.placed);
    const items = p.fleet.map((a, i) => `<div class="dock-item ${p.sel === i ? 'sel' : ''} ${a.placed ? 'placed' : ''}" data-dock="${i}" role="button" tabindex="0" aria-label="${MS.ASSETS[a.id].name}, ${a.size} spaces${a.placed ? ', placed at ' + MS.coord(a.r, a.c) : ''}">
        <span class="nm"><span class="kbd">${i + 1}</span> ${MS.ASSETS[a.id].name}</span><span class="sz">${a.size} SP${a.placed ? ' · ' + MS.coord(a.r, a.c) : ''}</span>
        <span class="sil">${Art.asset(a.id, a.size, 'h', 'dock')}</span></div>`).join('');
    const tutNote = S.tutorial ? `<div class="vfd" style="white-space:normal;line-height:1.4;font-size:12px">TRAINING: Deploy your fleet. Drag assets onto the grid, or tap an asset and then a square. Press ROTATE (or R) to turn it. In a hurry? Press RANDOM DEPLOY, then CONFIRM.</div>` : '';
    return `<div class="place-wrap">
      <aside class="dock plate screws">
        <div class="engrave">Fleet deployment${S.tutorial ? ' · training' : ' · ' + (side + 1) + ' of 2'}</div>
        <h1 style="color:${TEAM_COLOR(side)}">${teamName(side)}</h1>
        ${tutNote}
        <p class="small-note dock-help" style="margin:0">Drag an asset onto the grid, or tap an asset then tap a square. Tap a placed asset to pick it up. Assets may touch but not overlap.</p>
        ${items}
        <div class="row" style="gap:6px">
          <button class="key sm" data-act="plRotate" title="Rotate (R)">${ICON.rotate.replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-3px;fill:none;stroke:currentColor;stroke-width:2.4"')} Rotate · ${p.dir === 'h' ? 'Horiz' : 'Vert'}</button>
          <button class="key sm" data-act="plRandom">Random Deploy</button>
          <button class="key sm ghost" data-act="plClear">Clear</button>
        </div>
        <div class="vfd status-line" aria-live="polite">${esc(p.msg || (p.sel !== null && p.sel !== undefined ? 'Selected: ' + MS.ASSETS[p.fleet[p.sel].id].name + ' (' + p.fleet[p.sel].size + ') · ' + (p.dir === 'h' ? 'horizontal' : 'vertical') : 'Select an asset to place.'))}</div>
        <button class="key ${all ? 'amber' : ''} lg wide" data-act="plConfirm" ${all ? 'data-autofocus' : ''} ${all ? '' : 'disabled'}>Confirm Deployment ▸</button>
        <div class="small-note keys-help">Keys: <span class="kbd">1</span>–<span class="kbd">${p.fleet.length}</span> select · arrows move · <span class="kbd">Enter</span> place · <span class="kbd">R</span> rotate · <span class="kbd">Del</span> remove</div>
      </aside>
      <section class="place-main">
        <div class="pnl-title plate" style="padding:8px 12px"><span class="engrave">Your waters · ${n}×${n} · hidden from the enemy</span><span class="engrave">${p.fleet.filter(a => a.placed).length}/${p.fleet.length} deployed</span></div>
        <div class="crt">${Board.placement(p.fleet, n, { sel: p.sel, cursor: p.cursor })}</div>
      </section>
    </div>`;
  }
  function plPlace(idx, r, c, dir) {
    const n = S.settings.grid;
    if (!MS.canPlace(pl.fleet, idx, r, c, dir, n)) { Sound.play('error'); pl.msg = 'Cannot place there: the asset must stay on the grid and cannot overlap another asset.'; return false; }
    Object.assign(pl.fleet[idx], { r, c, dir, placed: true });
    Sound.play('select');
    pl.msg = MS.ASSETS[pl.fleet[idx].id].name + ' deployed at ' + MS.coord(r, c) + '.';
    const next = pl.fleet.findIndex(a => !a.placed);
    pl.sel = next >= 0 ? next : null;
    if (next >= 0) pl.dir = pl.dir; // keep orientation
    return true;
  }
  function plRotate() {
    if (pl.drag) { pl.drag.dir = pl.drag.dir === 'h' ? 'v' : 'h'; updateGhost(); Sound.play('click'); return; }
    if (pl.sel === null || pl.sel === undefined) { pl.dir = pl.dir === 'h' ? 'v' : 'h'; Sound.play('click'); render(); return; }
    const a = pl.fleet[pl.sel], n = S.settings.grid;
    if (!a.placed) { pl.dir = pl.dir === 'h' ? 'v' : 'h'; Sound.play('click'); pl.msg = ''; render(); return; }
    const nd = a.dir === 'h' ? 'v' : 'h';
    for (let back = 0; back < a.size; back++) {
      const r = nd === 'v' ? a.r - back : a.r, c = nd === 'h' ? a.c - back : a.c;
      if (MS.canPlace(pl.fleet, pl.sel, r, c, nd, n)) { Object.assign(a, { r, c, dir: nd }); pl.dir = nd; Sound.play('click'); pl.msg = MS.ASSETS[a.id].name + ' rotated.'; render(); return; }
    }
    Sound.play('error'); pl.msg = 'No room to rotate that asset here. Move it first.'; render();
  }
  function plCellAt(x, y) {
    const f = $('.board[data-board="place"] .field'); if (!f) return null;
    const rect = f.getBoundingClientRect(), n = S.settings.grid, cs = rect.width / n;
    const c = Math.floor((x - rect.left) / cs), r = Math.floor((y - rect.top) / cs);
    if (r < 0 || c < 0 || r >= n || c >= n) return null;
    return [r, c];
  }
  function clearPreview() { $$('.board[data-board="place"] .cell.pv-ok, .board[data-board="place"] .cell.pv-bad').forEach(e => e.classList.remove('pv-ok', 'pv-bad')); }
  function showPreview(idx, r, c, dir) {
    clearPreview();
    const a = pl.fleet[idx], n = S.settings.grid;
    const ok = MS.canPlace(pl.fleet, idx, r, c, dir, n);
    MS.cellsFor(r, c, a.size, dir).forEach(([rr, cc]) => {
      const el = $(`.board[data-board="place"] .cell[data-r="${rr}"][data-c="${cc}"]`);
      if (el) el.classList.add(ok ? 'pv-ok' : 'pv-bad');
    });
  }
  function updateGhost() {
    const d = pl && pl.drag; if (!d || !d.ghost) return;
    const a = pl.fleet[d.idx], cs = d.cell;
    d.ghost.style.width = (d.dir === 'h' ? cs * a.size : cs) + 'px';
    d.ghost.style.height = (d.dir === 'v' ? cs * a.size : cs) + 'px';
    d.ghost.innerHTML = Art.asset(a.id, a.size, d.dir, 'own');
    d.ghost.firstChild.style.cssText = 'width:100%;height:100%';
    const ox = d.dir === 'h' ? (d.grab + 0.5) * cs : 0.5 * cs, oy = d.dir === 'v' ? (d.grab + 0.5) * cs : 0.5 * cs;
    d.ghost.style.left = (d.x - ox) + 'px'; d.ghost.style.top = (d.y - oy) + 'px';
    const rc = plCellAt(d.x, d.y);
    if (rc) { const r = d.dir === 'v' ? rc[0] - d.grab : rc[0], c = d.dir === 'h' ? rc[1] - d.grab : rc[1]; showPreview(d.idx, r, c, d.dir); }
    else clearPreview();
  }
  function plPointerDown(e) {
    if (!S || S.phase !== 'place' || gate || S.paused || modal) return;
    const dock = e.target.closest('.dock-item');
    const cell = e.target.closest('.board[data-board="place"] .cell');
    if (!dock && !cell) return;
    let idx = null, grab = 0;
    if (dock) {
      idx = +dock.dataset.dock;
      const sil = dock.querySelector('.sil svg');
      if (sil) { const rr = sil.getBoundingClientRect(); grab = Math.max(0, Math.min(pl.fleet[idx].size - 1, Math.floor((e.clientX - rr.left) / (rr.width / pl.fleet[idx].size)))); }
    } else {
      const r = +cell.dataset.r, c = +cell.dataset.c;
      const i = pl.fleet.findIndex(a => a.placed && MS.cellsOf(a).some(([rr, cc]) => rr === r && cc === c));
      if (i < 0) return;
      idx = i; const a = pl.fleet[i]; grab = a.dir === 'h' ? c - a.c : r - a.r;
    }
    pl.press = { idx, grab, x0: e.clientX, y0: e.clientY, fromBoard: !!cell, id: e.pointerId };
  }
  function plPointerMove(e) {
    if (!pl || !S || S.phase !== 'place') return;
    if (pl.press && !pl.drag && pl.press.id === e.pointerId) {
      if (Math.hypot(e.clientX - pl.press.x0, e.clientY - pl.press.y0) > 7) {
        const f = $('.board[data-board="place"] .field'); if (!f) return;
        const cs = f.getBoundingClientRect().width / S.settings.grid;
        const a = pl.fleet[pl.press.idx];
        pl.sel = pl.press.idx;
        const ghost = document.createElement('div'); ghost.className = 'drag-ghost'; document.body.appendChild(ghost);
        pl.drag = { idx: pl.press.idx, grab: pl.press.grab, dir: pl.press.fromBoard ? a.dir : pl.dir, cell: cs, ghost, x: e.clientX, y: e.clientY };
        $$(`.board[data-board="place"] .ship[data-asset="${a.id}"]`).forEach(s => s.classList.add('ghost'));
        $$('.dock-item').forEach(el => el.classList.toggle('sel', +el.dataset.dock === pl.sel));
        updateGhost();
      }
    }
    if (pl.drag) { e.preventDefault(); pl.drag.x = e.clientX; pl.drag.y = e.clientY; updateGhost(); return; }
    // hover preview for click-to-place
    if (!pl.press && pl.sel !== null && pl.sel !== undefined && e.pointerType === 'mouse') {
      const cell = e.target.closest && e.target.closest('.board[data-board="place"] .cell');
      if (cell) showPreview(pl.sel, +cell.dataset.r, +cell.dataset.c, pl.fleet[pl.sel].placed ? pl.fleet[pl.sel].dir : pl.dir);
      else clearPreview();
    }
  }
  function plPointerUp(e) {
    if (!pl) return;
    if (pl.drag) {
      const d = pl.drag; d.ghost.remove(); pl.drag = null; pl.press = null;
      suppressClick = true; setTimeout(() => { suppressClick = false; }, 60);
      const rc = plCellAt(e.clientX, e.clientY);
      if (rc) {
        const r = d.dir === 'v' ? rc[0] - d.grab : rc[0], c = d.dir === 'h' ? rc[1] - d.grab : rc[1];
        if (plPlace(d.idx, r, c, d.dir)) pl.dir = d.dir;
      } else { Sound.play('error'); pl.msg = 'Drop the asset on the grid to deploy it.'; }
      render();
      return;
    }
    pl.press = null;
  }
  function plClick(target) {
    if (suppressClick) return true;
    const dock = target.closest('.dock-item');
    if (dock) { const i = +dock.dataset.dock; pl.sel = i; if (pl.fleet[i].placed) pl.dir = pl.fleet[i].dir; pl.msg = ''; Sound.play('click'); render(); restoreFocus = `.dock-item[data-dock="${i}"]`; return true; }
    const cell = target.closest('.board[data-board="place"] .cell');
    if (cell) { plActAt(+cell.dataset.r, +cell.dataset.c); return true; }
    return false;
  }
  function plActAt(r, c) {
    pl.cursor = [r, c];
    const at = pl.fleet.findIndex(a => a.placed && MS.cellsOf(a).some(([rr, cc]) => rr === r && cc === c));
    if (pl.sel !== null && pl.sel !== undefined) {
      const a = pl.fleet[pl.sel];
      const dir = a.placed ? a.dir : pl.dir;
      if (at >= 0 && at !== pl.sel && !MS.canPlace(pl.fleet, pl.sel, r, c, dir, S.settings.grid)) { pl.sel = at; pl.dir = pl.fleet[at].dir; pl.msg = MS.ASSETS[pl.fleet[at].id].name + ' selected. Tap a square to move it, or rotate it.'; Sound.play('click'); }
      else if (at === pl.sel && a.placed) { pl.msg = MS.ASSETS[a.id].name + ' selected. Tap a square to move it, or press ROTATE.'; }
      else plPlace(pl.sel, r, c, dir);
    } else if (at >= 0) { pl.sel = at; pl.dir = pl.fleet[at].dir; Sound.play('click'); pl.msg = MS.ASSETS[pl.fleet[at].id].name + ' selected.'; }
    render();
    restoreFocus = `.board[data-board="place"] .cell[data-r="${r}"][data-c="${c}"]`;
    afterRender();
  }

  /* =========================================================
     BATTLE CONSOLE
     ========================================================= */
  function consoleHTML() {
    const t = S.turn, me = t.side, side = S.sides[me];
    return `<div class="console">${hudHTML(me)}
      <div class="deck">
        <section class="pnl left plate screws">${leftPanelHTML(me, side, t)}</section>
        <section class="pnl center plate screws">${centerPanelHTML(me, t)}</section>
        <section class="pnl right plate screws">${rightPanelHTML(me, side, t)}</section>
      </div></div>`;
  }
  function hudHTML(me) {
    const member = S.teams[me].members[S.sides[me].member];
    return `<header class="hud plate screws">
      ${Art.miniLogo()}
      <div class="turnplate"><span class="led ${LED_CLASS(me)} on pulse"></span>
        <div style="min-width:0"><div class="who" style="color:${TEAM_COLOR(me)}">${teamName(me)}</div>
        <div class="ondeck">${S.tutorial ? 'Training mission' : (S.mode > 1 ? 'Commander on deck: ' + esc(member) + ' · ' : '') + 'vs ' + teamName(1 - me)}</div></div>
        ${S.finalRound ? '<span class="final-badge">FINAL ROUND</span>' : ''}
      </div>
      <div class="clocks">
        <div class="clk"><span class="engrave">Round</span><span class="segwrap amber" id="clkRound"></span></div>
        <div class="clk"><span class="engrave" id="clkMatchLbl">${S.tutorial ? 'Untimed' : S.clock.limit ? 'Match time' : 'Elapsed'}</span><span class="segwrap" id="clkMatch"></span></div>
      </div>
      <div class="ctrls">
        <button class="key iconbtn ghost" data-act="manual" title="Field manual" aria-label="Field manual">${ICON.help}</button>
        ${S.tutorial ? '' : `<button class="key iconbtn ghost" data-act="saveNow" title="Save match" aria-label="Save match">${ICON.save}</button>`}
        <button class="key iconbtn ghost" data-act="sound" title="Sound on/off (M)" aria-label="Toggle sound">${Sound.muted ? ICON.mute : ICON.sound}</button>
        <button class="key iconbtn ghost" data-act="fullscreen" title="Fullscreen" aria-label="Toggle fullscreen">${document.fullscreenElement ? ICON.unfull : ICON.full}</button>
        <button class="key iconbtn amber" data-act="pause" title="Pause / menu (P)" aria-label="Pause">${ICON.pause}</button>
      </div>
    </header>`;
  }
  function leftPanelHTML(me, side, t) {
    const h = MS.health(side);
    const rows = side.fleet.map(a => {
      const segs = a.dmg.map(d => `<i class="${a.sunk ? 'dead' : d ? 'dm' : 'ok'}"></i>`).join('');
      return `<div class="fs-row ${a.sunk ? 'sunk' : ''}"><span>${MS.ASSETS[a.id].short}</span><span class="ledseg" aria-label="${a.dmg.filter(x => !x).length} of ${a.size} intact">${segs}</span></div>`;
    }).join('');
    const ab = side.ab;
    const repairing = t.mode === 'repair';
    const shieldOk = MS.canArmShield(S);
    const radarFree = t.freeScan && ['choose', 'action', 'done'].indexOf(t.step) >= 0 && t.disabled !== 'radar';
    const radarTac = t.step === 'action' && t.radarOK && t.attacks > 0;
    const repairOk = MS.canRepair(S) && ['choose', 'action', 'done'].indexOf(t.step) >= 0;
    const off = k => t.disabled === k ? ' · OFFLINE' : '';
    return `<div class="pnl-title"><span class="engrave">Your fleet</span><span class="engrave" style="color:${TEAM_COLOR(me)}">${ab.shieldArmed ? '◆ SHIELD ARMED' : 'Hidden from enemy'}</span></div>
      <div class="crt own-host">${Board.own(S, me, { repair: repairing, fit: 'w', maxh: 0.36 })}</div>
      <div class="fleet-status vfd green">${rows}
        <div class="fs-total"><span class="engrave">Fleet health</span><span><span class="segwrap green" id="fhealth">${Seg.render(pad2(h.intact))}</span> <span class="engrave">/ ${h.total}</span></span></div>
      </div>
      <div class="engrave" style="padding-left:2px">Special abilities</div>
      <div class="abilities">
        <button class="key ab ${ab.shieldArmed ? 'on-armed' : ''}" data-act="shield" ${shieldOk ? '' : 'disabled'} title="Shield: arm it to absorb the next enemy hit. Free action on your turn.">${icon('shield')}<span class="nm">${ab.shieldArmed ? 'Armed' : 'Shield'}${off('shield')}</span><span class="cnt">${ab.shield}</span></button>
        <button class="key ab ${radarFree ? 'green' : ''}" data-act="radarAb" ${radarFree || radarTac ? '' : 'disabled'} title="Radar Scan: scan a 2×2 area for undamaged enemy segments. Earned with a correct Tactical Strike.">${icon('radar')}<span class="nm">${radarFree ? 'Free scan' : 'Radar'}${off('radar')}</span><span class="cnt">${ab.radar}</span></button>
        <button class="key ab ${repairing ? 'sel' : ''}" data-act="repair" ${repairOk || repairing ? '' : 'disabled'} title="Repair: restore one damaged segment of an asset that is not destroyed. One use per match; earn it from a supply drop.">${icon('repair')}<span class="nm">${repairing ? 'Cancel' : ab.repairUsed ? 'Used' : 'Repair'}${off('repair')}</span><span class="cnt">${ab.repair}</span></button>
        <button class="key ab" data-act="intel" ${ab.intel ? '' : 'disabled'} title="Market Intelligence: view your latest intel report on enemy asset sizes.">${icon('intel')}<span class="nm">Intel</span><span class="cnt">${ab.intel ? 'R' + ab.intel.round : '—'}</span></button>
      </div>`;
  }
  function icon(k) { return ICON[k].replace('<svg', '<svg style="width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"'); }
  function centerPanelHTML(me, t) {
    const opp = S.sides[1 - me], oh = MS.health(opp);
    const chips = opp.fleet.map(a => `<span class="chip ${a.sunk ? 'dead' : ''}">${MS.ASSETS[a.id].short} ${a.size}</span>`).join('');
    return `<div class="pnl-title"><span class="engrave">Enemy waters · targeting display · <span style="color:${TEAM_COLOR(1 - me)}">${teamName(1 - me)}</span></span>
        <span class="enemy-status"><span class="chips">${chips}</span><span class="engrave">Enemy health <span class="hl">${oh.intact}/${oh.total}</span></span></span></div>
      <div class="crt board-host">${Board.target(S, me, { focus: focusTgt })}</div>
      <div class="legend"><span><i class="h"></i>Hit</span><span><i class="m"></i>Miss</span><span><i class="b"></i>Shield blocked</span><span><i class="r"></i>Repaired</span><span><i class="c"></i>Radar contact</span></div>`;
  }
  function statusText(t) {
    const need = t.step === 'action' ? MS.targetsNeeded(S) : 0;
    if (t.mode === 'repair') return 'REPAIR MODE · Tap a flashing damaged segment on YOUR FLEET to restore it.';
    if (t.mode === 'radar-free') return 'FREE RADAR SCAN · Tap Enemy Waters to position the 2×2 scanner, then press SCAN.';
    if (t.step === 'choose') return `${teamName(t.side).toUpperCase()} · SELECT A STRIKE TYPE. A correct answer authorizes the attack.`;
    if (t.step === 'action' && t.mode === 'radar') return 'RADAR SCAN · Tap Enemy Waters to position the 2×2 scanner, then press SCAN. The scan uses your tactical attack.';
    if (t.step === 'action') return `ATTACK AUTHORIZED · Select ${need} target${need > 1 ? 's' : ''} on Enemy Waters (${t.targets.length}/${need}), then press FIRE.`;
    if (t.step === 'done') {
      if (t.mainCorrect === false && !t.results.length) return 'STRIKE DENIED · Your turn is over. Press END TURN to pass the device.';
      return 'TURN COMPLETE · Review the results, use free abilities if needed, then press END TURN.';
    }
    return 'STANDBY';
  }
  function categoryText(t) {
    if (t.q) return MS.CAT_LABEL[MS.qById(t.q.id).cat];
    if (t.lastQ && !t.lastQ.bonus) return MS.CAT_LABEL[MS.qById(t.lastQ.id).cat];
    if (t.type) return MS.TYPES[t.type].cat;
    return 'Not chosen';
  }
  function targetText(t) {
    if ((t.mode === 'radar' || t.mode === 'radar-free') && t.radarSel) return MS.coord(t.radarSel[0], t.radarSel[1]) + '–' + MS.coord(t.radarSel[0] + 1, t.radarSel[1] + 1);
    if (t.targets && t.targets.length) return t.targets.map(([r, c]) => MS.coord(r, c)).join(' · ');
    if (t.step === 'done' && t.results.length) return t.results.map(x => MS.coord(x.r, x.c)).join(' · ');
    return '— —';
  }
  function rightPanelHTML(me, side, t) {
    let cmd = '';
    let fire = { label: 'FIRE', cls: '', enabled: false, act: 'fire' };
    const radarMode = t.mode === 'radar' || t.mode === 'radar-free';
    const allow = S.tutorial && S.tutorial.allow;
    if (t.mode === 'repair') {
      cmd = `<div class="action-info">Repair restores one damaged segment of an asset that has not been destroyed. The repaired square becomes a target for the enemy again. One use per match.</div>
        <button class="key ghost" data-act="cancelMode">Cancel repair</button>`;
      fire = { label: 'REPAIR', cls: 'repair', enabled: false, act: 'none' };
    } else if (t.step === 'choose' && t.mode !== 'radar-free') {
      const btn = (type, n, color) => {
        const T = MS.TYPES[type], sec = S.settings.timers.on && !S.tutorial ? S.settings.timers[T.timer] + 's' : 'untimed';
        const dis = allow && allow.indexOf(type) < 0;
        return `<button class="key strike ${color}" data-act="choose" data-type="${type}" ${dis ? 'disabled' : ''} ${!dis && n === 1 ? 'data-autofocus' : ''}><span class="num">${n}</span><span><span class="lbl">${T.label}</span><span class="sub">${T.cat} question · ${sec}</span></span><span class="rw">${T.reward}</span></button>`;
      };
      cmd = btn('standard', 1, '') + btn('tactical', 2, '') + btn('double', 3, '') +
        (t.freeScan && t.disabled !== 'radar' ? '<div class="action-info"><b>Free radar scan available</b> this round (Strong Earnings Report). Press FREE SCAN in your abilities.</div>' : '');
    } else if (t.step === 'action' || t.mode === 'radar-free') {
      if (t.mode === 'radar-free') {
        cmd = `<div class="action-info">Position the 2×2 scanner on Enemy Waters. <b>CONTACT</b> means at least one undamaged enemy segment is inside the area; it does not reveal which square.</div>
          <button class="key ghost" data-act="cancelMode">Cancel free scan</button>`;
        fire = { label: 'SCAN', cls: 'scan', enabled: !!t.radarSel, act: 'scan' };
      } else {
        if (t.radarOK) cmd += `<div class="mode-switch"><button class="key ${t.mode === 'attack' ? 'sel amber' : ''}" data-act="modeAttack">Attack</button><button class="key ${t.mode === 'radar' ? 'sel green' : ''}" data-act="modeRadar">Radar scan · ${side.ab.radar}</button></div>`;
        if (t.mode === 'radar') {
          cmd += `<div class="action-info">Tap Enemy Waters to place the 2×2 scanner. <b>CONTACT</b> = at least one undamaged enemy segment inside (exact square not revealed). Scanning uses this turn's tactical attack and one radar charge.</div>`;
          fire = { label: 'SCAN', cls: 'scan', enabled: !!t.radarSel, act: 'scan' };
        } else {
          const need = MS.targetsNeeded(S);
          cmd += `<div class="action-info">${t.bonus ? `<b>Includes ${t.bonus} dividend bonus attack.</b> ` : ''}Select <b>${need}</b> different coordinate${need > 1 ? 's' : ''}. Tap a selected square again to clear it.${need > 1 ? ' Each attack resolves on its own; if the first ends the match, the rest are not fired.' : ''}</div>
            ${t.targets.length ? '<button class="key ghost sm" data-act="clearTargets">Clear targets</button>' : ''}`;
          fire = { label: 'FIRE', cls: '', enabled: t.targets.length === need && need > 0, act: 'fire' };
        }
      }
    } else if (t.step === 'done') {
      const res = t.results.map(x => `<span class="chip" style="color:${x.type === 'hit' ? '#ff8a7c' : x.type === 'blocked' ? 'var(--cyan)' : '#e3e8eb'}">${MS.coord(x.r, x.c)} ${x.type === 'blocked' ? 'BLOCKED' : x.type.toUpperCase()}${x.sunk ? ' · DESTROYED' : ''}</span>`).join(' ');
      const scan = t.scanResult ? `<span class="chip" style="color:var(--amber)">RADAR ${MS.coord(t.scanResult.r, t.scanResult.c)}: ${t.scanResult.contact ? 'CONTACT' : 'CLEAR'}</span>` : '';
      cmd = `<div class="action-info">${res || scan ? res + ' ' + scan : (t.mainCorrect === false ? 'No attack this turn.' : 'No shots fired.')}</div>
        <button class="key amber lg" data-act="endTurn" data-autofocus>${S.tutorial ? 'End turn ▸' : 'End turn · pass device ▸'}</button>`;
    }
    const logs = S.log.filter(l => l.vis === 'all' || l.vis === me).slice(-40)
      .map(l => `<div class="le ${l.kind} ${l.vis !== 'all' ? 'private' : ''}"><span class="rd">R${l.round}</span>${esc(l.text)}</div>`).join('');
    return `<div class="vfd status" aria-live="polite">${statusText(t)}</div>
      <div class="readouts">
        <div class="ro"><span class="engrave">Question category</span><div class="vfd">${esc(categoryText(t))}</div></div>
        <div class="ro"><span class="engrave">Target</span><div class="vfd big" id="roTarget">${esc(targetText(t))}</div></div>
        <div class="ro"><span class="engrave">Turn timer</span><span class="segwrap amber" id="clkTurn"></span></div>
      </div>
      <div class="cmd">${cmd}</div>
      <div class="fire-wrap"><button class="fire-btn ${fire.cls} ${fire.enabled ? 'armed' : ''}" data-act="${fire.act}" ${fire.enabled ? '' : 'disabled'} aria-label="${fire.label}" title="${fire.label} (F)"><span class="cap">${fire.label}</span></button></div>
      <div class="engrave" style="padding-left:2px">Battle log ${'<span style="color:var(--amber)">◆ = private to you</span>'}</div>
      <div class="log" style="background:#010c0a;border-radius:8px;box-shadow:inset 0 0 0 1px #000,inset 0 2px 10px rgba(0,0,0,.9)">${logs}</div>`;
  }

  /* =========================================================
     QUEUE MODALS: incoming report, market event, bonus offer, supply drop
     ========================================================= */
  function playQueueSound() {
    const t = S.turn; if (!t || t.step !== 'queue') return;
    const k = t.queue[0].kind;
    if (k === 'event') Sound.play('event'); else if (k === 'milestone') Sound.play('drop'); else if (k === 'inbox') Sound.play('ping'); else Sound.play('select');
  }
  function queueHTML() {
    const t = S.turn, it = t.queue[0], me = t.side;
    let inner = '';
    if (it.kind === 'inbox') {
      const rows = it.items.map(x => `<div class="it ${x.kind}"><span class="led ${x.kind === 'hit' ? 'red' : x.kind === 'blocked' ? 'blue' : x.kind === 'repair' ? 'green' : x.kind === 'radar' ? 'amber' : ''} on"></span>${esc(x.text)}</div>`).join('');
      inner = `<h2><span class="led red on pulse"></span>Incoming report</h2>
        <p>Here is what ${teamName(1 - me)} did during their last turn.</p>
        <div class="inbox-list">${rows}</div>
        <div class="btns"><button class="key amber" data-act="qack" data-autofocus>Acknowledge</button></div>`;
    } else if (it.kind === 'event') {
      const E = MS.EVENTS[it.id];
      inner = `<h2><span class="led amber on pulse"></span>Market event</h2>
        <div class="news vfd"><div class="ticker">◆ BREAKING · MARKET WIRE (FICTIONAL) · RD ${S.round}</div>${esc(E.headline)}</div>
        <p><b style="color:var(--amber);letter-spacing:.1em;text-transform:uppercase">${esc(E.title)}.</b> ${esc(MS.eventEffect({ id: it.id, ability: it.ability }))}</p>
        <p class="small-note">Market events affect both sides equally this round and never damage fleets.</p>
        <div class="btns"><button class="key amber" data-act="qack" data-autofocus>Continue</button></div>`;
    } else if (it.kind === 'offer') {
      const txt = {
        intel: ['Market Intelligence opportunity', 'Answer one bonus question. <b>Correct:</b> receive an intel report listing every enemy asset and how many of its segments are still intact. Coordinates are never revealed. <b>Incorrect:</b> no damage, but bonus answers count toward your accuracy.'],
        dividend: ['Dividend payment challenge', 'Solve a dividend calculation. <b>Correct:</b> earn one extra attack this turn, even if your main question is missed. <b>Incorrect:</b> no penalty except accuracy.'],
        volatility: ['Market volatility challenge', 'Answer a risk question. <b>Correct:</b> earn a Shield token (or a Radar charge if you already hold a Shield). <b>Incorrect:</b> no penalty except accuracy.'],
      }[it.bonus];
      inner = `<h2><span class="led green on pulse"></span>${txt[0]}</h2><p>${txt[1]}</p>
        <div class="btns"><button class="key ghost" data-act="offerNo">Decline</button><button class="key green" data-act="offerYes" data-autofocus>Accept challenge</button></div>`;
    } else if (it.kind === 'milestone') {
      const opts = MS.milestoneOptions(S, me);
      const info = {
        radar: ['Radar charge', '+1 charge for Tactical Strike scans'],
        shield: ['Shield token', 'Blocks the next enemy hit once armed'],
        repair: ['Repair kit', 'Restore one damaged segment (once per match)'],
        intel: ['Intel report', 'Enemy assets and intact segments now'],
      };
      const cards = opts.map(o => `<button class="key drop" data-act="drop" data-v="${o.id}" ${o.ok ? '' : 'disabled'}>${ICON[o.id]}<span>${info[o.id][0]}</span><span class="sub">${info[o.id][1]}</span>${o.why ? `<span class="why">${esc(o.why)}</span>` : ''}</button>`).join('');
      inner = `<h2><span class="led amber on pulse"></span>Supply drop</h2>
        ${S.tutorial ? '<div class="vfd" style="white-space:normal;margin-bottom:8px">TRAINING: Every 3 correct answers earns a supply drop. Pick any available reward.</div>' : ''}
        <p>${S.sides[me].stats.correct} correct answers this match. Choose one reward:</p><div class="drops">${cards}</div>`;
    }
    return `<div class="scrim"></div><div class="modal plate screws ${it.kind === 'milestone' ? 'wide' : 'narrow'}" role="dialog" aria-modal="true"><div class="modal-body">${inner}</div></div>`;
  }

  /* =========================================================
     QUESTION TERMINAL
     ========================================================= */
  function quiKey(q, mode) { return mode + ':' + (S.turnNo || 0) + ':' + q.id + ':' + (q.bonus || '') + ':' + (mode === 'sd' ? S.sd.round + '-' + S.sd.side : ''); }
  function terminalHTML(q, mode) {
    const Q = MS.qById(q.id);
    const k = quiKey(q, mode);
    if (qui.key !== k) qui = { key: k, pick: null, num: '', focused: false, msg: '' };
    const t = S.turn;
    let title, sub = MS.CAT_LABEL[Q.cat];
    if (mode === 'sd') title = 'Sudden death · ' + teamName(S.sd.side);
    else if (q.bonus) title = MS.BONUS[q.bonus].label + ' · bonus';
    else title = MS.TYPES[t.type].label;
    const letters = 'ABCD';
    let body = `<p class="qtext">${esc(Q.q)}</p>`;
    if (Q.table) body += qTableHTML(Q);
    const tutNote = S.tutorial ? tutorialTerminalNote(q) : '';
    let foot = '';
    if (!q.done) {
      if (Q.kind === 'num') {
        const unit = Q.unit === '$' ? 'Answer in dollars · $ and commas optional · round to the cent' : Q.unit === 'shares' ? 'Answer in shares' : 'Answer in ' + (Q.unit || 'numbers');
        const keys = ['7', '8', '9', '⌫', '4', '5', '6', 'C', '1', '2', '3', '−', '0', '.', '$', ','];
        body += `<div class="numentry"><div><label class="vfd readout" for="numIn"><span style="opacity:.7">${Q.unit === '$' ? '$' : '#'}</span><input id="numIn" inputmode="decimal" autocomplete="off" spellcheck="false" maxlength="14" value="${esc(qui.num)}" aria-label="Numeric answer" data-autofocus></label><div class="unit">${unit}</div></div>
          <div class="keypad" role="group" aria-label="Keypad">${keys.map(x => `<button class="key ${x === '⌫' || x === 'C' ? 'ghost' : ''}" data-act="kp" data-k="${x}" tabindex="-1">${x}</button>`).join('')}</div></div>`;
      } else {
        body += `<div class="choices" role="radiogroup">${q.order.map((oi, pos) => `<button class="choice ${qui.pick === oi ? 'picked' : ''}" role="radio" aria-checked="${qui.pick === oi}" data-act="pick" data-i="${oi}" ${pos === 0 && !qui.focused ? 'data-autofocus' : ''}><span class="lt">${letters[pos]}</span><span>${esc(Q.choices[oi])}</span></button>`).join('')}</div>`;
      }
      const can = Q.kind === 'num' ? MS.parseNumber(qui.num) !== null : qui.pick !== null;
      foot = `<div class="term-foot"><span class="msg" id="qmsg">${esc(qui.msg || (Q.kind === 'num' ? 'Type your answer, then LOCK IN. One submission only.' : 'Select an answer, then LOCK IN. One submission only.'))}</span>
        <button class="key amber lg" data-act="lockin" id="lockBtn" ${can ? '' : 'disabled'}>Lock in ▸</button></div>`;
    } else {
      const ok = q.correct;
      let verdict, small = '';
      if (mode === 'sd') { verdict = ok ? 'Correct' : (q.timedOut ? 'Time expired' : 'Incorrect'); }
      else if (q.bonus) { verdict = ok ? 'Correct · bonus earned' : (q.timedOut ? 'Time expired · no bonus' : 'Incorrect · no bonus'); small = ok ? (t.bonusResult || '') : 'No penalty to your fleet. Your turn continues.'; }
      else {
        verdict = ok ? 'Correct · strike authorized' : (q.timedOut ? 'Time expired · strike denied' : 'Incorrect · strike denied');
        if (ok) small = t.type === 'standard' ? 'One attack authorized.' : t.type === 'double' ? 'Two attacks authorized on two different coordinates.' : (t.radarOK ? 'Choose one: a standard attack OR a radar scan.' : 'One attack authorized. (No radar charges available for a scan.)');
        else small = t.bonus ? 'Your dividend bonus attack is still available.' : (S.tutorial ? 'In a real match your turn would end here. In training, you can try again.' : 'Your turn ends. Review the answer below.');
      }
      body = `<div class="verdict ${ok ? 'ok' : 'no'}"><span class="led ${ok ? 'green' : 'red'} on"></span><div>${verdict}${small ? `<small>${esc(small)}</small>` : ''}</div></div>` + body;
      if (Q.kind === 'num') {
        body += `<div class="explain" style="margin-bottom:8px">Your answer: <span class="ans" style="color:${ok ? '#8dffbe' : '#ff8a7c'}">${q.timedOut ? '(no answer)' : esc(q.response)}</span> · Correct answer: <span class="ans">${esc(MS.formatAnswer(Q))}</span></div>`;
      } else {
        body += `<div class="choices">${q.order.map((oi, pos) => `<button class="choice ${oi === 0 ? 'right' : (oi === q.response ? 'wrong' : '')}" disabled><span class="lt">${letters[pos]}</span><span>${esc(Q.choices[oi])}${oi === 0 ? ' ✓' : ''}</span></button>`).join('')}</div>`;
      }
      body += `<div class="explain" style="margin-top:10px">${!ok ? `<div><span class="ans">Correct answer:</span> ${esc(MS.correctText(Q))}</div>` : ''}<div>${esc(Q.exp)}</div>${Q.work ? `<div class="work">${esc(Q.work)}</div>` : ''}</div>`;
      let label = 'Continue ▸', act = 'continue';
      if (mode === 'sd') label = 'Continue ▸';
      else if (q.bonus) label = 'Continue ▸';
      else if (ok) label = 'Proceed to targeting ▸';
      else if (S.tutorial) { label = 'Try again ▸'; act = 'tutRetry'; }
      else if (t.bonus) label = 'Continue to bonus attack ▸';
      else label = 'End turn ▸';
      const ready = performance.now() >= feedbackReadyAt;
      foot = `<div class="term-foot"><span class="msg">${ok ? 'Nice work.' : 'Read the explanation before continuing.'}</span><button class="key ${ok ? 'green' : 'amber'} lg" data-act="${act}" id="contBtn" ${ready ? 'data-autofocus' : 'disabled'}>${label}</button></div>`;
      if (!ready) setTimeout(() => { const b = $('#contBtn'); if (b) { b.disabled = false; b.focus({ preventScroll: true }); } }, Math.max(50, feedbackReadyAt - performance.now()));
    }
    const timed = q.limit > 0 && !q.done;
    return `<div class="scrim"></div>
      <div class="terminal plate screws" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="term-head"><div><div class="t1">${esc(title)}</div><div class="t2">${esc(sub)}${mode !== 'sd' ? ' · ' + teamName(mode === 'sd' ? S.sd.side : t.side) : ''}</div></div>
          ${timed ? `<span class="segwrap amber" id="clkQ"></span>` : `<span class="vfd" style="font-size:11px">${q.done ? 'ANSWER LOCKED' : 'NO TIMER'}</span>`}</div>
        ${timed ? `<div class="qbar" id="qbar"><i style="width:${Math.max(0, 100 * q.remaining / q.limit)}%"></i></div>` : ''}
        ${tutNote}
        <div class="crt term-screen">${body}</div>
        ${foot}
      </div>`;
  }
  function sdBackdropHTML() {
    return `<div class="privacy"><div class="bgradar"></div><div class="rings"></div><div class="box"><div class="vfd warn">◆ SUDDEN DEATH · ROUND ${S.sd.round} ◆</div><h1>${teamName(0)} <span style="color:var(--txt-faint)">vs</span> ${teamName(1)}</h1></div></div>`;
  }
  function currentQ() {
    if (!S) return null;
    if (S.phase === 'turn' && S.turn && (S.turn.step === 'question' || S.turn.step === 'feedback')) return { q: S.turn.q, mode: 'turn' };
    if ((S.phase === 'sdQuestion' || S.phase === 'sdFeedback') && S.sd && S.sd.q) return { q: S.sd.q, mode: 'sd' };
    return null;
  }
  function lockIn() {
    const cq = currentQ(); if (!cq || cq.q.done || busy) return;
    const Q = MS.qById(cq.q.id);
    const resp = Q.kind === 'num' ? qui.num : qui.pick;
    const res = cq.mode === 'sd' ? MS.sdSubmit(S, resp) : MS.submitAnswer(S, resp);
    if (!res) return;
    if (res.invalid) { Sound.play('error'); qui.msg = Q.kind === 'num' ? 'Enter a number (for example 1498.50) before locking in.' : 'Select an answer first.'; const m = $('#qmsg'); if (m) m.textContent = qui.msg; return; }
    Sound.play(res.correct ? 'correct' : 'wrong');
    feedbackReadyAt = performance.now() + (res.correct ? 700 : 1800);
    save(); render();
  }
  function continueAfterFeedback() {
    if (busy || performance.now() < feedbackReadyAt) return;
    if (S.phase === 'sdFeedback') { MS.sdContinue(S); save(); if (S.phase === 'gameover') Sound.play('win'); render(); return; }
    const t = S.turn; if (!t || t.step !== 'feedback') return;
    const wrongMain = !t.q.bonus && !t.q.correct;
    MS.continueFeedback(S);
    if (wrongMain && t.step === 'done' && !S.tutorial) { MS.endTurn(S); Sound.play('click'); }
    else playQueueSound();
    save(); render();
  }

  /* =========================================================
     FIRE / SCAN / ABILITIES with animation
     ========================================================= */
  async function doFire(auto) {
    if (busy || !S || S.phase !== 'turn') return;
    const boardEl = $('.board[data-board="tgt"]');
    const results = auto ? MS.autoTarget(S) : MS.fire(S);
    if (!results) { Sound.play('error'); return; }
    busy = true; save(true);
    try {
      for (const res of results) await animateShot(boardEl, res);
    } catch (e) { /* animation is cosmetic */ }
    busy = false;
    if (S.phase === 'gameover') { banner('Total victory', teamName(S.result.winner).toUpperCase() + ' DESTROYED THE ENEMY FLEET', 'green', 1900); Sound.play('win'); await sleep(1950); $$('#fx .banner').forEach(b => b.remove()); }
    render();
  }
  async function animateShot(boardEl, res) {
    if (!boardEl || !document.body.contains(boardEl)) return;
    const cellEl = boardEl.querySelector(`.cell[data-r="${res.r}"][data-c="${res.c}"]`);
    const field = boardEl.querySelector('.field');
    if (!cellEl || !field) return;
    cellEl.classList.add('locking');
    Sound.play('launch');
    const fr = field.getBoundingClientRect(), cr = cellEl.getBoundingClientRect();
    const shell = document.createElement('div'); shell.className = 'shell'; shell.style.position = 'fixed'; shell.style.left = '0'; shell.style.top = '0';
    document.body.appendChild(shell);
    const x0 = fr.left + fr.width / 2, y0 = fr.bottom + 30, x1 = cr.left + cr.width / 2, y1 = cr.top + cr.height / 2;
    try {
      await shell.animate([{ transform: `translate(${x0}px,${y0}px) scale(1.6)` }, { transform: `translate(${x1}px,${y1}px) scale(.6)` }], { duration: 560, easing: 'cubic-bezier(.35,0,.75,1)' }).finished;
    } catch (e) { await sleep(560); }
    shell.remove();
    cellEl.classList.remove('locking', 'sel');
    $$('.xh,.selno', cellEl).forEach(x => x.remove());
    cellEl.insertAdjacentHTML('beforeend', Board.marker(res.type === 'blocked' ? 'blocked' : res.type) + `<i class="impact ${res.type}"></i>`);
    if (res.type === 'hit') {
      Sound.play('hit');
      cellEl.insertAdjacentHTML('beforeend', '<i class="flash-hit"></i>');
      const host = boardEl.closest('.crt'); if (host) { host.classList.remove('shake'); void host.offsetWidth; host.classList.add('shake'); }
      if (!res.sunk) banner('Direct hit', MS.coord(res.r, res.c), 'red', 900);
    } else if (res.type === 'blocked') {
      Sound.play('blocked');
      banner('Shield blocked', MS.coord(res.r, res.c) + ' ABSORBED · NO DAMAGE · TARGETABLE AGAIN', 'cyan', 1500);
      await sleep(500);
    } else {
      Sound.play('miss');
      banner('Miss', MS.coord(res.r, res.c), '', 800);
    }
    await sleep(750);
    if (res.sunk) {
      Sound.play('sunk');
      // reveal the wreck silhouette on the targeting board
      const opp = S.sides[1 - S.turn.side];
      const a = opp.fleet.find(x => x.id === res.sunk);
      if (a) field.insertAdjacentHTML('afterbegin', Board.shipEl(a, 'wreck', 'wreck'));
      { const hl = MS.health(opp); banner(MS.ASSETS[res.sunk].name + ' destroyed', hl.intact ? 'ENEMY ASSET LIQUIDATED · ENEMY FLEET HEALTH ' + hl.intact + '/' + hl.total : 'ENEMY ASSET LIQUIDATED · LAST ENEMY ASSET DOWN', 'red', 1700); }
      await sleep(1500);
    }
  }
  async function doScan() {
    if (busy || !S || S.phase !== 'turn') return;
    const t = S.turn; if (!t.radarSel) { Sound.play('error'); return; }
    const sel = t.radarSel.slice();
    const boardEl = $('.board[data-board="tgt"]');
    const res = MS.radarScan(S);
    if (!res) { Sound.play('error'); return; }
    busy = true; save(true);
    const field = boardEl && boardEl.querySelector('.field');
    if (field) field.insertAdjacentHTML('beforeend', `<div class="radar-scan-anim" style="grid-row:${sel[0] + 1}/span 2;grid-column:${sel[1] + 1}/span 2"></div>`);
    Sound.play('scan');
    await sleep(500); Sound.play('ping'); await sleep(600);
    Sound.play(res.contact ? 'contact' : 'clear');
    banner(res.contact ? 'Contact' : 'No contact', MS.coord(sel[0], sel[1]) + '–' + MS.coord(sel[0] + 1, sel[1] + 1) + (res.contact ? ' · UNDAMAGED SEGMENT DETECTED' : ' · AREA CLEAR OF UNDAMAGED SEGMENTS'), res.contact ? '' : 'green', 1500);
    await sleep(900);
    busy = false; render();
  }
  function banner(t1, t2, cls, ms) {
    const fx = $('#fx');
    const el = document.createElement('div');
    el.className = 'banner ' + (cls || '');
    el.style.animationDuration = ((ms || 1800) / 1000) + 's';
    el.innerHTML = `<div class="b1">${esc(String(t1).toUpperCase())}</div>${t2 ? `<div class="b2">${esc(t2)}</div>` : ''}`;
    fx.innerHTML = ''; fx.appendChild(el);
    setTimeout(() => el.remove(), (ms || 1800) + 50);
  }
  function toast(msg) { banner(msg, '', 'green', 1600); }

  /* =========================================================
     RESULTS
     ========================================================= */
  function reasonText() {
    const r = S.result, s0 = MS.summary(S, 0), s1 = MS.summary(S, 1);
    const pre = r.early ? 'Match ended early. ' : (r.reason === 'fleet' ? '' : 'Match time expired. ');
    switch (r.reason) {
      case 'fleet': return 'Every enemy asset was destroyed.';
      case 'health': return pre + `Higher remaining fleet health (${s0.health} vs ${s1.health} segments).`;
      case 'accuracy': return pre + `Fleet health tied at ${s0.health}. Higher question accuracy (${s0.answered ? s0.accuracy + '%' : 'n/a'} vs ${s1.answered ? s1.accuracy + '%' : 'n/a'}).`;
      case 'suddenDeath': return pre + 'Fleet health and accuracy were tied. Won the sudden-death financial challenge.';
      case 'draw': return pre + 'Fleet health and accuracy were tied, and the teacher declared a draw after sudden death.';
    }
    return '';
  }
  function resultsHTML() {
    const r = S.result, w = r.winner;
    const s = [MS.summary(S, 0), MS.summary(S, 1)];
    const cls = i => (w === i ? 'win' : '');
    const row = (label, f) => `<tr><td>${label}</td><td class="${cls(0)}">${f(s[0])}</td><td class="${cls(1)}">${f(s[1])}</td></tr>`;
    const per = i => s[i].members.length;
    const cash = (i) => {
      const amt = w === null ? 5 : (w === i ? 10 : 5);
      return `<div class="cc plate"><div class="engrave" style="color:${TEAM_COLOR(i)}">${esc(s[i].name)} ${w === i ? '· winner' : w === null ? '· draw' : '· opponent'}</div>
        <div class="amt">${amt} SC <span style="font-size:14px;color:var(--txt-dim)">per student</span></div>
        <div class="small-note">${per(i)} student${per(i) > 1 ? 's' : ''}: ${esc(s[i].members.join(', '))} · ${amt * per(i)} Sterling Cash total</div></div>`;
    };
    let tab = '';
    if (resultsTab === 'summary') {
      tab = `<div class="sec plate"><table class="stat-table"><thead><tr><th></th><th style="color:${TEAM_COLOR(0)}">${esc(s[0].name)}</th><th style="color:${TEAM_COLOR(1)}">${esc(s[1].name)}</th></tr></thead><tbody>
        ${row('Questions answered', x => x.answered)}
        ${row('Correct answers', x => x.correct)}
        ${row('Accuracy', x => x.answered ? x.accuracy + '%' : '—')}
        ${row('Successful strikes (hits)', x => x.hits + ' <span class="small-note">of ' + x.shots + ' shots</span>')}
        ${row('Enemy assets destroyed', x => x.destroyed)}
        ${row('Remaining fleet health', x => x.health + ' / ' + x.total)}
      </tbody></table></div>
      <div class="engrave" style="padding:4px 2px">Suggested Sterling Cash reward</div>
      <div class="cash">${cash(0)}${cash(1)}</div>`;
    } else if (resultsTab === 'review') {
      tab = reviewHTML();
    } else if (resultsTab === 'boards') {
      tab = `<div class="final-boards">${[0, 1].map(i => `<div class="sec plate"><h2 style="color:${TEAM_COLOR(i)}">${esc(s[i].name)} · final fleet</h2><div class="crt board-host" style="height:min(46vh,380px)">${Board.own(S, i, { fit: 'box' })}</div></div>`).join('')}</div>`;
    }
    return `<div class="results"><div class="res-inner">
      <div class="victory plate screws">
        <div class="k">◆ ${r.reason === 'fleet' ? 'MISSION COMPLETE' : r.early ? 'MATCH ENDED' : 'TIME EXPIRED'} ◆</div>
        <h1>${w === null ? 'Draw' : `<span style="color:${TEAM_COLOR(w)}">${esc(s[w].name)}</span> wins`}</h1>
        <div class="why">${esc(reasonText())}</div>
      </div>
      <div class="row" style="justify-content:space-between">
        <div class="tabs">
          <button class="key sm ${resultsTab === 'summary' ? 'sel amber' : ''}" data-act="rtab" data-v="summary">Summary</button>
          <button class="key sm ${resultsTab === 'review' ? 'sel amber' : ''}" data-act="rtab" data-v="review">Concept review</button>
          <button class="key sm ${resultsTab === 'boards' ? 'sel amber' : ''}" data-act="rtab" data-v="boards">Final fleets</button>
        </div>
        <div class="tabs">
          <button class="key sm" data-act="printResults">Print report</button>
          <button class="key sm" data-act="home">Main menu</button>
          <button class="key sm" data-act="newMatch">New match setup</button>
          ${S.tutorial ? '' : '<button class="key sm amber" data-act="rematch" data-autofocus>Rematch ▸</button>'}
        </div>
      </div>
      ${tab}
    </div></div>`;
  }
  function qTableHTML(Q, style) {
    if (!Q.table) return '';
    return `<table class="qtable"${style ? ` style="${style}"` : ''}><thead><tr>${Q.table.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${Q.table.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function givenText(Q, m) {
    if (m.timedOut) return '(time expired)';
    if (Q.kind === 'num') return String(m.given);
    return Q.choices[m.given] !== undefined ? Q.choices[m.given] : String(m.given);
  }
  function reviewHTML() {
    const side = S.sides[reviewSide];
    const missed = side.stats.missed;
    const byCat = {};
    missed.forEach(m => { const c = MS.qById(m.id).cat; byCat[c] = (byCat[c] || 0) + 1; });
    const topics = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]).map(c => `<span class="chip">${MS.CAT_LABEL[c]} × ${byCat[c]}</span>`).join(' ');
    const items = missed.map(m => {
      const Q = MS.qById(m.id);
      return `<div class="review-item"><div class="rq">${esc(Q.q)}</div>${qTableHTML(Q, 'margin-top:6px')}
        <div class="ra"><span class="bad">${m.bonus === 'suddenDeath' ? 'Sudden death' : m.bonus ? 'Bonus' : 'Answer'}: ${esc(givenText(Q, m))}</span> · <span class="good">Correct: ${esc(MS.correctText(Q))}</span></div>
        <div class="rx">${esc(Q.exp)}${Q.work ? '<br><span style="font-family:var(--f-mono);color:var(--amber)">' + esc(Q.work) + '</span>' : ''}</div></div>`;
    }).join('');
    return `<div class="sec plate"><div class="row" style="justify-content:space-between;margin-bottom:10px">
        <div class="tabs">${[0, 1].map(i => `<button class="key sm ${reviewSide === i ? 'sel amber' : ''}" data-act="rside" data-v="${i}">${teamName(i)} · ${S.sides[i].stats.missed.length} missed</button>`).join('')}</div>
        <div>${topics}</div></div>
      ${items || '<p class="small-note">This side answered every question correctly.</p>'}</div>`;
  }

  /* =========================================================
     PAUSE, MODALS, MANUAL, TEACHER
     ========================================================= */
  function pauseHTML() {
    const battle = ['pass', 'turn'].indexOf(S.phase) >= 0;
    return `<div class="scrim opaque"></div><div class="modal plate screws narrow" role="dialog" aria-modal="true">
      <h2><span class="led amber on pulse"></span>Command paused</h2>
      <p class="small-note">All timers are stopped and the battle display is hidden.</p>
      <div class="menu" style="margin-top:8px">
        <button class="key amber" data-act="resumePause" data-autofocus>Resume</button>
        <button class="key" data-act="manual">Field manual</button>
        ${S.tutorial ? '<button class="key" data-act="exitTutorial">Exit tutorial</button>' : `
        <button class="key" data-act="saveNow">Save match</button>
        <button class="key" data-act="saveExit">Save &amp; exit to main menu</button>
        ${battle ? '<button class="key" data-act="endMatch">End match now · decide winner</button>' : ''}
        <button class="key red" data-act="resetGame">Reset game · discard match</button>`}
      </div>
      <div class="row" style="margin-top:12px;justify-content:center">
        <button class="key sm ghost" data-act="sound">${Sound.muted ? 'Sound: off' : 'Sound: on'}</button>
        <button class="key sm ghost" data-act="fullscreen">Fullscreen</button>
      </div></div>`;
  }
  function modalHTML() {
    const m = modal;
    let inner = '', cls = 'narrow';
    if (m.kind === 'confirm') {
      inner = `<h2>${esc(m.title)}</h2><p>${m.text}</p><div class="btns"><button class="key ghost" data-act="modalClose">Cancel</button><button class="key ${m.danger ? 'red' : 'amber'}" data-act="modalOk" data-autofocus>${esc(m.ok || 'Confirm')}</button></div>`;
    } else if (m.kind === 'manual') { cls = 'wide'; inner = manualHTML(); }
    else if (m.kind === 'intel') {
      const me = S.turn ? S.turn.side : S.current, I = S.sides[me].ab.intel;
      inner = `<h2><span class="led green on"></span>Intel report</h2>
        <p class="small-note">Report from round ${I.round} on ${teamName(1 - me)}'s fleet. Coordinates are never revealed. The enemy may have taken damage or made repairs since.</p>
        <table class="intel-table"><thead><tr><th>Asset</th><th>Size</th><th>Intact segments</th><th>Status</th></tr></thead><tbody>
        ${I.items.map(x => `<tr><td>${MS.ASSETS[x.id].name}</td><td>${x.size}</td><td>${x.sunk ? 0 : x.intact} of ${x.size}</td><td style="color:${x.sunk ? '#ff8a7c' : x.intact < x.size ? 'var(--amber)' : 'var(--grid)'}">${x.sunk ? 'DESTROYED' : x.intact < x.size ? 'DAMAGED' : 'UNDAMAGED'}</td></tr>`).join('')}
        </tbody></table>
        <p class="small-note">Largest remaining asset: ${Math.max(0, ...I.items.filter(x => !x.sunk).map(x => x.size))} spaces.</p>
        <div class="btns"><button class="key amber" data-act="modalClose" data-autofocus>Close</button></div>`;
    } else if (m.kind === 'pin') {
      inner = `<h2>Teacher PIN</h2><p>Enter the teacher PIN to open Teacher Tools.</p><input class="inp" id="pinIn" type="password" inputmode="numeric" maxlength="12" autocomplete="off" data-autofocus>
        <p class="small-note" id="pinMsg"></p><div class="btns"><button class="key ghost" data-act="modalClose">Cancel</button><button class="key amber" data-act="pinOk">Unlock</button></div>`;
    } else if (m.kind === 'tutDone') {
      inner = `<h2><span class="led green on"></span>Training complete</h2>
        <p>You know the essentials: pick a strike, answer, target, and fire. Use Shield, Radar, Repair, and Intel to gain an edge. Financial knowledge wins the war.</p>
        <div class="btns"><button class="key ghost" data-act="home">Main menu</button><button class="key amber" data-act="newMatch" data-autofocus>Set up a real match ▸</button></div>`;
    }
    return `<div class="scrim"></div><div class="modal plate screws ${cls}" role="dialog" aria-modal="true"><div class="modal-body">${inner}</div></div>`;
  }
  function manualHTML() {
    return `<h2>Field manual · rules of engagement</h2><div class="manual">
      <h3>Objective</h3><p>Each side hides a fleet of financial assets on its own grid. Answer review questions correctly to earn attacks on the enemy grid. Destroy every enemy asset to win. Asset sizes are game mechanics only and do not represent real value or risk.</p>
      <h3>Turn sequence</h3><ul>
        <li>Pass the device at the privacy screen and hold READY.</li>
        <li>Choose a strike: <b>Standard</b> (vocabulary · 1 attack), <b>Tactical</b> (financial scenario · 1 attack <i>or</i> 1 radar scan), or <b>Double</b> (calculation · 2 attacks on two different coordinates).</li>
        <li>Answer once. A wrong or timed-out answer ends your turn with no attack; the correct answer and explanation are shown first.</li>
        <li>Select legal coordinates on Enemy Waters and press FIRE. Hits, misses, and destroyed assets are resolved automatically.</li></ul>
      <h3>Special abilities</h3><ul>
        <li><b>Shield</b> (start with 1): arm it during your turn. It absorbs the next enemy hit, then is used up. The blocked square stays targetable, and both sides are told.</li>
        <li><b>Radar Scan</b> (start with 2 charges, max 3): after a correct Tactical Strike, scan a 2×2 area instead of attacking. CONTACT means at least one undamaged enemy segment is inside; the exact square is not revealed.</li>
        <li><b>Double Strike</b>: earned by a correct calculation. The two attacks resolve one at a time; if the first ends the match, the second is not fired.</li>
        <li><b>Repair</b> (once per match, earned): restore one damaged segment of an asset that is not destroyed. The square becomes targetable again. Destroyed assets cannot be repaired.</li>
        <li><b>Market Intelligence</b>: every fourth turn you may accept an optional bonus question. Correct = a report of each enemy asset's size and intact segments, never coordinates.</li>
        <li><b>Supply drop</b>: every 3 correct answers, choose a radar charge, shield token, repair kit, or intel report (limits apply).</li></ul>
      <h3>Market events (optional)</h3><p>When enabled, a fictional headline appears every 3 rounds with a small effect for both sides: a free radar scan, an ability offline for the round, a dividend bonus-attack question, or a volatility challenge. Events never remove fleet health.</p>
      <h3>Timers &amp; winning</h3><ul>
        <li>Question timers: vocabulary 25 s, scenario 45 s, calculation 60 s (configurable or off). Targeting timer: unselected attacks fire at random coordinates when it expires.</li>
        <li>Win instantly by destroying every enemy asset.</li>
        <li>When the match clock expires, the current round finishes so both sides get equal turns. Then: 1) highest remaining fleet health, 2) highest question accuracy (at least one answer required), 3) sudden-death financial challenge.</li></ul>
      <h3>Controls</h3><p>Mouse, touchpad, and touchscreen work everywhere. Keyboard: <span class="kbd">1</span><span class="kbd">2</span><span class="kbd">3</span> strike type · <span class="kbd">A</span>–<span class="kbd">D</span> choose answer · <span class="kbd">Enter</span> lock in / continue · arrows move between squares · <span class="kbd">Enter</span>/<span class="kbd">Space</span> select a square · <span class="kbd">F</span> fire or scan · <span class="kbd">R</span> rotate during deployment · <span class="kbd">P</span>/<span class="kbd">Esc</span> pause · <span class="kbd">M</span> mute.</p>
      <h3>Classroom</h3><p>The match saves automatically after every action. Use Pause → Save &amp; exit, then Resume Saved Match from the main menu next class. Suggested reward: winners 10 Sterling Cash per student, opponents 5 per student.</p>
      </div><div class="btns"><button class="key amber" data-act="modalClose" data-autofocus>Close</button></div>`;
  }

  function teacherHTML() {
    const counts = {};
    QUESTION_BANK.forEach(q => { counts[q.cat] = (counts[q.cat] || 0) + 1; });
    let body = '';
    if (teacher.tab === 'bank' || teacher.tab === 'key') {
      const term = teacher.search.trim().toLowerCase();
      const list = QUESTION_BANK.filter(q => (teacher.filter === 'all' || q.cat === teacher.filter) &&
        (!term || (q.q + ' ' + (q.choices || []).join(' ') + ' ' + q.exp + ' ' + q.id).toLowerCase().indexOf(term) >= 0));
      const items = list.map(q => `<div class="bq"><div class="bh"><span>${q.id}</span><span class="chip">${MS.CAT_LABEL[q.cat]}</span><span class="chip">${q.kind === 'num' ? 'Numeric entry' : q.kind === 'table' ? 'Table · multiple choice' : 'Multiple choice'}</span><span class="chip">${{ standard: 'Standard Strike', tactical: 'Tactical Strike', calc: 'Double Strike' }[MS.POOL_OF[q.cat]]}</span></div>
        <div class="bt">${esc(q.q)}</div>
        ${qTableHTML(q, 'margin-top:6px')}
        ${q.kind === 'num' ? (teacher.show ? `<div class="bw">Answer: ${esc(MS.formatAnswer(q))} (accepts ±${q.tol}${q.absOk ? ', either sign' : ''})</div>` : '') : `<ol type="A">${q.choices.map((c, i) => `<li class="${teacher.show && i === 0 ? 'ok' : ''}">${esc(c)}${teacher.show && i === 0 ? ' ✓' : ''}</li>`).join('')}</ol>`}
        ${teacher.show ? `<div class="bx">${esc(q.exp)}</div>${q.work ? `<div class="bw">${esc(q.work)}</div>` : ''}` : ''}</div>`).join('');
      const f = (k, l) => `<button class="key sm ${teacher.filter === k ? 'sel amber' : ''}" data-act="tfilter" data-v="${k}">${l}${k !== 'all' ? ' · ' + counts[k] : ' · ' + QUESTION_BANK.length}</button>`;
      body = `<div class="sec plate"><div class="bank-tools">${f('all', 'All')}${f('vocab', 'Vocabulary')}${f('stock', 'Stock concepts')}${f('savings', 'Savings scenarios')}${f('gme', 'GameStop & risk')}${f('calc', 'Calculations')}
          <input class="inp" style="max-width:220px" id="bankSearch" placeholder="Search…" value="${esc(teacher.search)}" aria-label="Search questions">
          <label class="toggle"><input type="checkbox" data-act="tshow" ${teacher.show ? 'checked' : ''}> Show answers</label>
          <button class="key sm amber" data-act="printKey">Print answer key</button></div>
        <p class="small-note">${list.length} question${list.length === 1 ? '' : 's'} shown. In the game, answer choices are shuffled every time; the correct choice is marked ✓ here. Standard Strike draws vocabulary and stock-concept questions, Tactical Strike draws savings and GameStop scenarios, and Double Strike draws calculations. Questions do not repeat within a match until that pool is used up.</p></div>
        <div class="bank-list">${items}</div>`;
    } else if (teacher.tab === 'settings') {
      const p = Store.prefs(), sv = Store.loadMatch();
      body = `<div class="sec plate"><h2>Teacher PIN</h2><p class="small-note">Optional. When set, Teacher Tools (which show every answer) require the PIN. Stored only in this Chromebook's browser.</p>
          <div class="row"><input class="inp" style="max-width:200px" id="pinSet" type="password" inputmode="numeric" maxlength="12" placeholder="${p.pin ? 'PIN is set' : 'New PIN'}"><button class="key sm amber" data-act="pinSave">Save PIN</button>${p.pin ? '<button class="key sm ghost" data-act="pinClear">Remove PIN</button>' : ''}</div></div>
        <div class="sec plate"><h2>Saved match</h2><p class="small-note">${sv ? 'A match is saved on this Chromebook: ' + esc(sv.state.teams[0].name) + ' vs ' + esc(sv.state.teams[1].name) + '.' : 'No saved match on this Chromebook.'}</p>${sv ? '<button class="key sm red" data-act="clearSave">Delete saved match</button>' : ''}</div>
        <div class="sec plate"><h2>Question bank</h2><p class="small-note">${QUESTION_BANK.length} original questions: ${Object.keys(counts).map(k => MS.CAT_LABEL[k] + ' ' + counts[k]).join(' · ')}. Calculations ignore fees and taxes unless the question states them, and accept equivalent formats such as $1,498, 1498, or 1498.00.</p></div>
        <div class="sec plate"><h2>Recommended timing</h2><p class="small-note">Quick Match: 7×7, 4 assets, 30-minute clock (about 25–35 minutes with the final round). Standard Match: 8×8, 5 assets, 45-minute clock. Classic: 10×10 for longer sessions. A full class can run several matches at once on separate Chromebooks with no teacher scorekeeping.</p></div>`;
    }
    const tab = (k, l) => `<button class="key sm ${teacher.tab === k ? 'sel amber' : ''}" data-act="ttab" data-v="${k}">${l}</button>`;
    return `<div class="page"><div class="page-inner">
      <div class="page-head plate screws"><h1>Teacher Tools</h1><div class="row">${tab('bank', 'Question bank')}${tab('key', 'Answer key')}${tab('settings', 'Classroom settings')}<button class="key sm" data-act="home">Main menu</button></div></div>
      ${teacher.tab === 'key' ? '<div class="sec plate"><p class="small-note" style="margin:0">The printable answer key lists every question with its correct answer, explanation, and worked solution. Press <b>Print answer key</b> (or choose "Save as PDF" in the print dialog).</p></div>' : ''}
      ${body}</div></div>`;
  }

  function printHTML(kind) {
    const area = $('#printArea');
    const tbl = q => q.table ? `<table><tr>${q.table.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${q.table.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>` : '';
    if (kind === 'key') {
      const cats = ['vocab', 'stock', 'savings', 'gme', 'calc'];
      area.innerHTML = `<h1>MARKET STRIKE · Teacher Answer Key</h1><div>Savings Accounts &amp; Stock Market review · ${QUESTION_BANK.length} questions · printed ${new Date().toLocaleDateString()}</div>` +
        cats.map(c => `<h2>${MS.CAT_LABEL[c]}</h2>` + QUESTION_BANK.filter(q => q.cat === c).map(q => `<div class="pq"><b>${q.id}.</b> ${esc(q.q)}${tbl(q)}
          ${q.kind !== 'num' ? `<div>Choices: ${q.choices.map((x, i) => (i === 0 ? '<b>' : '') + esc(x) + (i === 0 ? ' ✓</b>' : '')).join(' · ')}</div>` : ''}
          <div class="pa">Answer: ${esc(MS.correctText(q))}</div><div class="pe">${esc(q.exp)}${q.work ? '<br>Work: ' + esc(q.work) : ''}</div></div>`).join('')).join('');
    } else {
      const s = [MS.summary(S, 0), MS.summary(S, 1)];
      area.innerHTML = `<h1>MARKET STRIKE · Match Report</h1><div>${new Date().toLocaleString()} · ${S.settings.grid}×${S.settings.grid} · ${esc(reasonText())}</div>
        <h2>Result: ${S.result.winner === null ? 'Draw' : esc(s[S.result.winner].name) + ' wins'}</h2>
        <table><tr><th></th><th>${esc(s[0].name)}</th><th>${esc(s[1].name)}</th></tr>
        ${[['Students', x => esc(x.members.join(', '))], ['Questions answered', x => x.answered], ['Accuracy', x => x.answered ? x.accuracy + '%' : '—'], ['Hits', x => x.hits], ['Assets destroyed', x => x.destroyed], ['Fleet health', x => x.health + '/' + x.total],
          ['Suggested Sterling Cash (per student)', (x, i) => (S.result.winner === null ? 5 : S.result.winner === i ? 10 : 5)]].map(([l, f]) => `<tr><td>${l}</td><td>${f(s[0], 0)}</td><td>${f(s[1], 1)}</td></tr>`).join('')}</table>` +
        [0, 1].map(i => `<h2>Concept review · ${esc(s[i].name)}</h2>` + (S.sides[i].stats.missed.map(m => { const Q = MS.qById(m.id); return `<div class="pq">${esc(Q.q)}${tbl(Q)}<div>Given: ${esc(givenText(Q, m))}</div><div class="pa">Correct: ${esc(MS.correctText(Q))}</div><div class="pe">${esc(Q.exp)}${Q.work ? '<br>' + esc(Q.work) : ''}</div></div>`; }).join('') || '<p>No missed questions.</p>')).join('');
    }
    setTimeout(() => window.print(), 50);
  }

  /* =========================================================
     CLOCKS (updated without re-rendering)
     ========================================================= */
  function setSeg(id, str, cls) {
    const el = document.getElementById(id); if (!el) return;
    if (el.dataset.v !== str) { el.innerHTML = Seg.render(str); el.dataset.v = str; }
    if (cls !== undefined) el.classList.toggle('warn', !!cls);
  }
  function updateClocks(force) {
    if (!S || view !== 'game') return;
    setSeg('clkRound', pad2(S.round));
    if (S.tutorial) setSeg('clkMatch', '--:--');
    else if (S.clock.limit) {
      const rem = S.clock.limit - S.clock.elapsed;
      setSeg('clkMatch', fmtClock(rem), rem <= 60000);
    } else setSeg('clkMatch', fmtClock(S.clock.elapsed));
    const t = S.turn;
    let turnStr = '--';
    let qState = null;
    if (S.phase === 'turn' && t) {
      if (t.step === 'question' && t.q && t.q.limit > 0) turnStr = pad2(Math.ceil(t.q.remaining / 1000));
      else if (t.step === 'action' && t.targetMs > 0) turnStr = pad2(Math.ceil(t.targetMs / 1000));
      if (t.step === 'question' && t.q) qState = t.q;
    }
    if (S.phase === 'sdQuestion' && S.sd.q) qState = S.sd.q;
    setSeg('clkTurn', turnStr, turnStr !== '--' && +turnStr <= 5);
    if (qState && qState.limit > 0 && !qState.done) {
      const sec = Math.ceil(qState.remaining / 1000);
      setSeg('clkQ', pad2(sec), sec <= 5);
      const bar = $('#qbar');
      if (bar) { bar.firstElementChild.style.width = Math.max(0, 100 * qState.remaining / qState.limit) + '%'; bar.classList.toggle('low', sec <= 5); }
      if (sec <= 5 && sec > 0 && sec !== lastBeep) { lastBeep = sec; Sound.play('tick'); }
    }
    if (S.phase === 'turn' && t && t.step === 'action' && t.targetMs > 0) {
      const sec = Math.ceil(t.targetMs / 1000);
      if (sec <= 5 && sec !== lastBeep) { lastBeep = sec; Sound.play('tick'); }
    }
  }
  function loop() {
    const now = performance.now();
    const dt = Math.min(2000, now - lastTick); lastTick = now;
    if (!S || view !== 'game' || gate || modal && modal.kind === 'tutDone') return;
    if (S.phase === 'gameover') return;
    const before = S.phase;
    const evs = MS.tick(S, dt);
    for (const ev of evs) {
      if (ev === 'expired') {
        Sound.play('alarm');
        if (S.phase === 'gameover') banner('Time expired', 'MATCH COMPLETE', 'red', 2200);
        else if (S.phase === 'sdPass') banner('Time expired', 'TIED · SUDDEN DEATH', 'red', 2200);
        else banner('Time expired', 'FINAL ROUND · ' + teamName(1 - S.first).toUpperCase() + ' TAKES THE LAST TURN', 'red', 2600);
        save(true);
        if (S.phase !== before || S.phase === 'turn' || S.phase === 'pass') render();
      } else if (ev === 'qTimeout') {
        MS.submitAnswer(S, null, true); Sound.play('wrong'); feedbackReadyAt = performance.now() + 1800; save(true); render();
      } else if (ev === 'sdTimeout') {
        MS.sdSubmit(S, null, true); Sound.play('wrong'); feedbackReadyAt = performance.now() + 1800; save(true); render();
      } else if (ev === 'targetTimeout') {
        if (!busy) doFire(true);
      }
    }
    updateClocks();
    if (now - lastSave > 5000) save(true);
  }

  /* =========================================================
     TUTORIAL
     ========================================================= */
  function startTutorial() {
    const cfg = {
      mode: 1, tutorial: { allow: ['standard'] },
      teams: [{ name: 'Trainee', members: ['You'] }, { name: 'Training Target', members: ['Drone'] }],
      settings: { grid: 7, fleet: 'quick', matchMin: 0, timers: Object.assign({}, MS.DEFAULT_TIMERS, { on: false }), events: false, firstTurn: '0' },
    };
    S = MS.newMatch(cfg);
    // fixed enemy fleet so the coach can point at a sure hit (C3)
    const enemy = S.sides[1].fleet;
    const pos = { bluechip: [2, 1, 'h'], portfolio: [1, 6, 'v'], cd: [5, 0, 'h'], hysa: [5, 4, 'v'] };
    enemy.forEach(a => { const p = pos[a.id]; Object.assign(a, { r: p[0], c: p[1], dir: p[2], placed: true }); });
    S.phase = 'place'; S.placeSide = 0; pl = null;
    tut = { stage: 0 };
    view = 'game'; gate = false; modal = null;
    Sound.play('power');
    render();
  }
  function tutorialTerminalNote(q) {
    if (q.done) return '';
    const txt = { T1: 'TRAINING: Tap an answer (or press A–D), then press LOCK IN. Each question accepts one submission.', T2: 'TRAINING: Scenario questions test decisions. Pick the best answer and lock it in.', T3: 'TRAINING: Calculation answers are typed. Use the keypad or keyboard: 4 × $25 = ?' }[q.id];
    return txt ? `<div class="vfd" style="white-space:normal;margin:0 4px 8px;font-size:12px">${txt}</div>` : '';
  }
  function coachContent() {
    if (!S || !S.tutorial || view !== 'game' || !tut || S.paused || modal) return null;
    if (S.phase !== 'turn') return null;
    const t = S.turn;
    if (t.step === 'question' || t.step === 'feedback' || t.step === 'queue') return null;
    const st = tut.stage;
    if (st <= 1) return { k: 'Step 1 of 6', h: 'Your command console', p: ['<b>Left:</b> your fleet (only you see it) and your abilities.', '<b>Center:</b> Enemy Waters, where you fire.', '<b>Right:</b> strike selection, timers, the red FIRE button, and the battle log.'], btn: 'Next ▸', act: 'tutNext' };
    if (st === 2) {
      if (t.step === 'choose') return { k: 'Step 2 of 6', h: 'Choose a strike', p: ['Every turn starts with a question. Press <b>STANDARD STRIKE</b> for a vocabulary question worth one attack.'], hl: '[data-act="choose"][data-type="standard"]' };
      if (t.step === 'action') return { k: 'Step 2 of 6', h: 'Target and fire', p: ['Tap a square on Enemy Waters (try <b>C3</b>), then press the red <b>FIRE</b> button.'], hl: t.targets.length ? '.fire-btn' : '.board[data-board="tgt"] .field' };
      if (t.step === 'done') return { k: 'Step 2 of 6', h: 'Read the result', p: ['Red peg = HIT. White peg = MISS. Press <b>END TURN</b>.', 'In a real match a privacy screen appears now so you can pass the Chromebook.'], hl: '[data-act="endTurn"]' };
    }
    if (st === 3) {
      if (t.step === 'choose') return { k: 'Step 3 of 6', h: 'Tactical strike', p: ['Press <b>TACTICAL STRIKE</b>. A correct scenario answer lets you choose an attack <i>or</i> a radar scan.'], hl: '[data-act="choose"][data-type="tactical"]' };
      if (t.step === 'action' && t.mode !== 'radar') return { k: 'Step 3 of 6', h: 'Switch to radar', p: ['Press <b>RADAR SCAN</b> to scout instead of attacking.'], hl: '[data-act="modeRadar"]' };
      if (t.step === 'action') return { k: 'Step 3 of 6', h: 'Place the scanner', p: ['Tap Enemy Waters to place the 2×2 scanner, then press the green <b>SCAN</b> button.', '<b>CONTACT</b> = at least one undamaged enemy segment inside, but not which square.'], hl: t.radarSel ? '.fire-btn' : '.board[data-board="tgt"] .field' };
      if (t.step === 'done') return { k: 'Step 3 of 6', h: 'Radar result', p: ['The scan replaced your attack this turn. Amber box = contact; dashed box = clear. Press <b>END TURN</b>.'], hl: '[data-act="endTurn"]' };
    }
    if (st === 4) {
      if (t.step === 'choose') return { k: 'Step 4 of 6', h: 'Double strike', p: ['Press <b>DOUBLE STRIKE</b>. Calculation questions are harder, but a correct answer earns <b>two</b> attacks.'], hl: '[data-act="choose"][data-type="double"]' };
      if (t.step === 'action') return { k: 'Step 4 of 6', h: 'Two targets', p: ['Select <b>two different</b> squares, then FIRE. Each attack resolves on its own.'], hl: t.targets.length >= 2 ? '.fire-btn' : '.board[data-board="tgt"] .field' };
      if (t.step === 'done') { tut.stage = 5; }
    }
    if (tut.stage === 5) {
      if (S.sides[0].ab.shieldArmed) tut.stage = 6;
      else return { k: 'Step 5 of 6', h: 'Arm your shield', p: ['Abilities are free actions on your turn. Press <b>SHIELD</b> to arm it: it absorbs the next enemy hit. The attacker learns the square was protected and can fire there again later.'], hl: '[data-act="shield"]' };
    }
    if (tut.stage === 6) return { k: 'Step 6 of 6', h: 'You are ready', p: ['<b>Repair</b> fixes one damaged segment (once per match). <b>Intel</b> reveals enemy asset sizes. <b>Supply drops</b> arrive every 3 correct answers.', 'Win by destroying every enemy asset, or by having more fleet health when time runs out.'], btn: 'Finish training ▸', act: 'tutFinish' };
    return null;
  }
  function renderCoach() {
    let el = $('#coach');
    $$('.tut-hl').forEach(x => x.classList.remove('tut-hl'));
    const c = coachContent();
    if (!c) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'coach'; el.className = 'coach top'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.innerHTML = `<div class="ck"><span>◆ TRAINING</span><span>${c.k}</span></div><h3>${c.h}</h3>${c.p.map(x => `<p>${x}</p>`).join('')}
      <div class="btns"><button class="key sm ghost" data-act="exitTutorial">Exit</button>${c.btn ? `<button class="key sm amber" data-act="${c.act}" data-autofocus>${c.btn}</button>` : ''}</div>`;
    if (c.hl) { const h = $(c.hl); if (h) h.classList.add('tut-hl'); }
  }
  function tutorialAfterEndTurn() {
    if (!tut) return;
    if (tut.stage === 2) { tut.stage = 3; S.tutorial.allow = ['tactical']; }
    else if (tut.stage === 3) { tut.stage = 4; S.tutorial.allow = ['double']; }
    else if (tut.stage >= 4) { S.tutorial.allow = ['standard', 'tactical', 'double']; }
  }

  /* =========================================================
     ACTIONS (click delegation)
     ========================================================= */
  function confirm(title, text, ok, onOk, danger) { modal = { kind: 'confirm', title, text, ok, onOk, danger }; render(); }
  function toHome() { view = 'title'; modal = null; gate = false; if (S && S.tutorial) { S = null; tut = null; } render(); }
  function openManual() { modal = { kind: 'manual' }; render(); }

  const actions = {
    newMatch() { if (S && S.tutorial) { S = null; tut = null; } modal = null; draft = defaultDraft(); if (S && S.phase === 'gameover') { draft.mode = S.mode; draft.teams = S.teams.map(t => ({ name: t.name, members: [0, 1, 2].map(i => S.mode > 1 ? (t.members[i] || '') : '') })); draft.settings = MS.clone(S.settings); draft.preset = S.settings.preset || 'custom'; } view = 'setup'; render(); },
    resume() {
      const sv = Store.loadMatch(); if (!sv) { render(); return; }
      S = sv.state; S.paused = false; pl = null; tut = null;
      gate = ['place', 'turn', 'sdQuestion', 'sdFeedback'].indexOf(S.phase) >= 0;
      view = 'game'; Sound.play('power'); render();
    },
    tutorial() { startTutorial(); },
    quick() { view = 'quick'; render(); },
    manual() { openManual(); },
    teacher() {
      const p = Store.prefs();
      if (p.pin) { modal = { kind: 'pin' }; render(); return; }
      confirm('Teacher Tools', 'Teacher Tools display every question <b>with its correct answer</b>. Students should not open this area during review. You can set a teacher PIN in Classroom settings.', 'Open Teacher Tools', () => { view = 'teacher'; teacher.tab = 'bank'; });
    },
    pinOk() { const v = ($('#pinIn') || {}).value || ''; if (v === Store.prefs().pin) { modal = null; view = 'teacher'; render(); } else { Sound.play('error'); const m = $('#pinMsg'); if (m) m.textContent = 'Incorrect PIN.'; } },
    pinSave() { const v = (($('#pinSet') || {}).value || '').trim(); if (!v) { Sound.play('error'); return; } Store.setPrefs({ pin: v }); toast('PIN saved'); render(); },
    pinClear() { Store.setPrefs({ pin: '' }); toast('PIN removed'); render(); },
    clearSave() { confirm('Delete saved match?', 'This permanently removes the saved match from this Chromebook.', 'Delete', () => { Store.clearMatch(); }, true); },
    home() { toHome(); },
    sound() { Sound.toggle(); render(); },
    fullscreen() {
      try {
        const p = document.fullscreenElement ? document.exitFullscreen()
          : (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen).call(document.documentElement);
        if (p && p.catch) p.catch(() => toast('Fullscreen unavailable'));
      } catch (e) { toast('Fullscreen unavailable'); }
    },
    setMode(el) { draft.mode = +el.dataset.v; render(); },
    preset(el) { applyPreset(el.dataset.v); render(); },
    launch() { launch(); },
    plRotate() { plRotate(); },
    plRandom() { MS.randomizeFleet(pl.fleet, S.settings.grid); pl.sel = null; pl.msg = 'Random deployment complete. Adjust any asset, or confirm.'; Sound.play('select'); render(); },
    plClear() { pl.fleet.forEach(a => { a.placed = false; a.r = -1; a.c = -1; }); pl.sel = 0; pl.msg = 'Grid cleared.'; Sound.play('click'); render(); },
    plConfirm() {
      if (!MS.confirmPlacement(S, pl.side, pl.fleet)) { Sound.play('error'); pl.msg = 'Every asset must be placed legally before confirming.'; render(); return; }
      pl = null; Sound.play('power');
      if (S.tutorial) { tut.stage = 1; }
      save(true); render();
    },
    choose(el) {
      if (busy) return;
      if (MS.chooseType(S, el.dataset.type)) { Sound.play('select'); $$('#fx .banner').forEach(b => b.remove()); save(); render(); }
      else Sound.play('error');
    },
    pick(el) { const cq = currentQ(); if (!cq || cq.q.done) return; qui.pick = +el.dataset.i; qui.focused = true; qui.msg = ''; Sound.play('click'); restoreFocus = `.choice[data-i="${el.dataset.i}"]`; render(); },
    kp(el) {
      const k = el.dataset.k, inp = $('#numIn');
      let v = qui.num;
      if (k === '⌫') v = v.slice(0, -1); else if (k === 'C') v = ''; else if (k === '−') v = v.startsWith('-') ? v.slice(1) : '-' + v; else if (v.length < 14) v += k;
      qui.num = v; if (inp) inp.value = v;
      const b = $('#lockBtn'); if (b) b.disabled = MS.parseNumber(v) === null;
      Sound.play('click');
    },
    lockin() { lockIn(); },
    continue() { continueAfterFeedback(); },
    tutRetry() {
      const t = S.turn; if (!t || t.step !== 'feedback') return;
      Object.assign(t.q, { done: false, response: null, correct: null, timedOut: false });
      t.mainDone = false; t.mainCorrect = null; t.attacks = 0; t.pendingMilestone = false; t.step = 'question';
      qui.key = null; render();
    },
    qack() { if (MS.queueAck(S)) { Sound.play('click'); playQueueSound(); save(); render(); } },
    offerYes() { if (MS.offerAccept(S)) { Sound.play('select'); save(); render(); } },
    offerNo() { if (MS.offerDecline(S)) { Sound.play('click'); playQueueSound(); save(); render(); } },
    drop(el) { if (MS.chooseMilestone(S, el.dataset.v)) { Sound.play('repair'); playQueueSound(); save(); render(); } },
    modeAttack() { MS.setMode(S, 'attack'); Sound.play('click'); render(); },
    modeRadar() { if (MS.setMode(S, 'radar')) { Sound.play('scan'); render(); } else Sound.play('error'); },
    radarAb() {
      const t = S.turn; if (!t) return;
      if (t.freeScan && MS.setMode(S, 'radar-free')) { Sound.play('scan'); render(); return; }
      if (t.step === 'action' && t.radarOK && MS.setMode(S, 'radar')) { Sound.play('scan'); render(); return; }
      Sound.play('error');
    },
    cancelMode() { MS.setMode(S, 'attack'); Sound.play('click'); render(); },
    clearTargets() { S.turn.targets = []; Sound.play('click'); render(); },
    fire() { doFire(false); },
    scan() { doScan(); },
    shield() { if (MS.armShield(S)) { Sound.play('shield'); banner('Shield armed', 'NEXT ENEMY HIT WILL BE ABSORBED', 'cyan', 1300); save(); render(); } else Sound.play('error'); },
    repair() {
      const t = S.turn;
      if (t.mode === 'repair') { MS.setMode(S, 'attack'); render(); return; }
      if (MS.setMode(S, 'repair')) { Sound.play('select'); render(); } else Sound.play('error');
    },
    intel() { if (S.sides[S.turn.side].ab.intel) { modal = { kind: 'intel' }; render(); } },
    endTurn() {
      if (busy) return;
      if (MS.endTurn(S)) { Sound.play('click'); if (S.tutorial) tutorialAfterEndTurn(); save(true); if (S.phase === 'gameover') Sound.play('win'); render(); }
    },
    pause() { if (!S) return; S.paused = true; save(true); Sound.play('click'); render(); },
    resumePause() { S.paused = false; lastTick = performance.now(); Sound.play('click'); render(); },
    saveNow() { if (S && !S.tutorial) { save(true); toast('Match saved'); } },
    saveExit() { save(true); S.paused = false; Store.saveMatch(S); S = null; view = 'title'; toast('Match saved · Resume from the main menu'); render(); },
    endMatch() { confirm('End match now?', 'The winner will be decided right now using the time-limit rules: fleet health, then accuracy, then a sudden-death challenge if still tied.', 'End match', () => { S.paused = false; MS.endMatchEarly(S); save(true); if (S.phase === 'gameover') Sound.play('win'); }, true); },
    resetGame() { confirm('Reset game?', 'This discards the current match and its save. Team names are kept for a new setup.', 'Reset', () => { Store.clearMatch(); const keep = S; S = null; draft = defaultDraft(); draft.mode = keep.mode; view = 'setup'; }, true); },
    exitTutorial() { S = null; tut = null; modal = null; view = 'title'; render(); },
    tutNext() { tut.stage = 2; S.tutorial.allow = ['standard']; Sound.play('click'); render(); },
    tutFinish() { Sound.play('win'); modal = { kind: 'tutDone' }; render(); },
    sdDraw() { confirm('Declare a draw?', 'Both sides remain tied after several sudden-death rounds. End the match as a draw?', 'Declare draw', () => { MS.sdDraw(S); save(true); }); },
    rematch() { const cfg = MS.rematchConfig(S); S = MS.newMatch(cfg); pl = null; resultsTab = 'summary'; Sound.play('power'); save(true); render(); },
    rtab(el) { resultsTab = el.dataset.v; render(); },
    rside(el) { reviewSide = +el.dataset.v; render(); },
    printResults() { printHTML('results'); },
    printKey() { printHTML('key'); },
    ttab(el) { teacher.tab = el.dataset.v; render(); },
    tfilter(el) { teacher.filter = el.dataset.v; render(); },
    modalClose() { modal = null; render(); },
    modalOk() { const m = modal; modal = null; if (m && m.onOk) m.onOk(); render(); },
    saveExitNoop() {},
  };

  function onClick(e) {
    Sound.unlock();
    if (S && S.phase === 'place' && view === 'game' && !gate && !S.paused && !modal) {
      if (plClick(e.target)) return;
    }
    const a = e.target.closest('[data-act]');
    if (a && !a.disabled) {
      const fn = actions[a.dataset.act];
      if (a.dataset.act === 'tshow') { teacher.show = a.checked; render(); return; }
      if (fn) { e.preventDefault(); fn(a, e); }
      return;
    }
    const cell = e.target.closest('.cell');
    if (cell && S && view === 'game' && S.phase === 'turn' && !busy && !S.paused && !modal && !gate) {
      const kind = cell.closest('.board').dataset.board;
      const r = +cell.dataset.r, c = +cell.dataset.c, t = S.turn;
      if (kind === 'tgt') {
        focusTgt = [r, c];
        if (t.mode === 'radar' || t.mode === 'radar-free') { MS.setRadarSel(S, r, c); Sound.play('select'); restoreFocus = `.board[data-board="tgt"] .cell[data-r="${r}"][data-c="${c}"]`; render(); return; }
        if (t.step === 'action' && t.mode === 'attack') {
          if (MS.toggleTarget(S, r, c)) Sound.play('select'); else Sound.play('error');
          restoreFocus = `.board[data-board="tgt"] .cell[data-r="${r}"][data-c="${c}"]`; render(); return;
        }
      } else if (kind === 'own' && t.mode === 'repair') {
        if (MS.repairAt(S, r, c)) {
          Sound.play('repair'); save(true); render();
          const el = $(`.board[data-board="own"] .cell[data-r="${r}"][data-c="${c}"]`); if (el) el.classList.add('repaired-flash');
          banner('Repair complete', MS.coord(r, c) + ' RESTORED · TARGETABLE AGAIN BY THE ENEMY', 'green', 1500);
        } else Sound.play('error');
      }
    }
  }

  function onInput(e) {
    const el = e.target;
    if (el.id === 'numIn') { qui.num = el.value; const b = $('#lockBtn'); if (b) b.disabled = MS.parseNumber(el.value) === null; return; }
    if (el.id === 'bankSearch') { teacher.search = el.value; const pos = el.selectionStart; render(); const n = $('#bankSearch'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (el.dataset && el.dataset.bind && view === 'setup' && e.type === 'input' && (el.dataset.bind === 'team' || el.dataset.bind === 'member' || el.dataset.bind === 'timer')) onSetupInput(el);
  }
  function onChange(e) {
    const el = e.target;
    if (el.dataset && el.dataset.bind && view === 'setup') onSetupInput(el);
    if (el.dataset && el.dataset.act === 'tshow') { teacher.show = el.checked; render(); }
  }

  /* =========================================================
     KEYBOARD
     ========================================================= */
  function moveCellFocus(cell, dr, dc) {
    const board = cell.closest('.board'), n = +getComputedStyle(board).getPropertyValue('--n');
    const r = Math.max(0, Math.min(n - 1, +cell.dataset.r + dr)), c = Math.max(0, Math.min(n - 1, +cell.dataset.c + dc));
    const next = board.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
    if (next) {
      $$('.cell', board).forEach(x => x.tabIndex = -1); next.tabIndex = 0; next.focus();
      if (board.dataset.board === 'tgt') {
        focusTgt = [r, c];
        const ro = $('#roTarget'); if (ro && S.turn && S.turn.step === 'action' && !S.turn.targets.length && !S.turn.radarSel) ro.textContent = MS.coord(r, c);
      }
      if (board.dataset.board === 'place' && pl) { pl.cursor = [r, c]; $$('.cell.cursor', board).forEach(x => x.classList.remove('cursor')); next.classList.add('cursor'); if (pl.sel !== null && pl.sel !== undefined) showPreview(pl.sel, r, c, pl.fleet[pl.sel].placed ? pl.fleet[pl.sel].dir : pl.dir); }
    }
  }
  function onKeyDown(e) {
    const tag = e.target.tagName;
    const typing = (tag === 'INPUT' && !['checkbox', 'radio'].includes(e.target.type)) || tag === 'TEXTAREA' || tag === 'SELECT';
    const k = e.key;
    // hold-to-confirm via keyboard
    const holdEl = e.target.closest && e.target.closest('[data-hold]');
    if (holdEl && (k === 'Enter' || k === ' ')) { e.preventDefault(); if (!e.repeat) Hold.start(holdEl); return; }
    if (k === 'Escape') {
      if (modal) { if (modal.kind !== 'tutDone') { modal = null; render(); } return; }
      if (view === 'game' && S && S.phase !== 'gameover' && !gate) { S.paused ? actions.resumePause() : actions.pause(); }
      else if (view !== 'title' && view !== 'game') toHome();
      return;
    }
    if (typing) {
      if (e.target.id === 'numIn' && k === 'Enter') { e.preventDefault(); lockIn(); }
      if (e.target.id === 'pinIn' && k === 'Enter') { e.preventDefault(); actions.pinOk(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (modal) return;
    if (k === 'm' || k === 'M') { actions.sound(); return; }
    if (view !== 'game' || !S || gate) return;
    if (S.paused) { if (k === 'p' || k === 'P') actions.resumePause(); return; }
    if ((k === 'p' || k === 'P') && S.phase !== 'gameover') { actions.pause(); return; }
    const onCell = e.target.classList && e.target.classList.contains('cell');
    const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (onCell && arrows[k]) { e.preventDefault(); moveCellFocus(e.target, ...arrows[k]); return; }

    if (S.phase === 'place' && pl) {
      if (k === 'r' || k === 'R') { e.preventDefault(); plRotate(); return; }
      const num = parseInt(k, 10);
      if (num >= 1 && num <= pl.fleet.length) { pl.sel = num - 1; if (pl.fleet[pl.sel].placed) pl.dir = pl.fleet[pl.sel].dir; Sound.play('click'); render(); restoreFocus = `.board[data-board="place"] .cell[data-r="${pl.cursor[0]}"][data-c="${pl.cursor[1]}"]`; afterRender(); return; }
      if ((k === 'Delete' || k === 'Backspace') && onCell) {
        const r = +e.target.dataset.r, c = +e.target.dataset.c;
        const i = pl.fleet.findIndex(a => a.placed && MS.cellsOf(a).some(([rr, cc]) => rr === r && cc === c));
        if (i >= 0) { Object.assign(pl.fleet[i], { placed: false, r: -1, c: -1 }); pl.sel = i; pl.msg = MS.ASSETS[pl.fleet[i].id].name + ' removed.'; Sound.play('click'); render(); restoreFocus = `.board[data-board="place"] .cell[data-r="${r}"][data-c="${c}"]`; afterRender(); }
        return;
      }
      if (arrows[k]) { e.preventDefault(); const cell = $(`.board[data-board="place"] .cell[data-r="${pl.cursor[0]}"][data-c="${pl.cursor[1]}"]`); if (cell) cell.focus(); return; }
      return;
    }
    if (S.phase === 'turn' || S.phase === 'sdQuestion' || S.phase === 'sdFeedback') {
      const t = S.turn;
      const cq = currentQ();
      if (cq && !cq.q.done && MS.qById(cq.q.id).kind !== 'num') {
        const idx = 'abcd'.indexOf(k.toLowerCase()) >= 0 ? 'abcd'.indexOf(k.toLowerCase()) : ['1', '2', '3', '4'].indexOf(k);
        if (idx >= 0 && idx < cq.q.order.length) { e.preventDefault(); actions.pick({ dataset: { i: String(cq.q.order[idx]) } }); return; }
        if (k === 'Enter' && qui.pick !== null && tag !== 'BUTTON') { e.preventDefault(); lockIn(); return; }
        if (k === 'Enter' && qui.pick !== null && e.target.classList.contains('choice')) { e.preventDefault(); lockIn(); return; }
      }
      if (cq && !cq.q.done && MS.qById(cq.q.id).kind === 'num' && /^[0-9.$,-]$/.test(k)) { const inp = $('#numIn'); if (inp) { inp.focus(); } return; }
      if (cq && cq.q.done && k === 'Enter' && tag !== 'BUTTON') { e.preventDefault(); continueAfterFeedback(); return; }
      if (!t) return;
      if (t.step === 'queue' && k === 'Enter' && tag !== 'BUTTON') { const it = t.queue[0]; if (it.kind === 'inbox' || it.kind === 'event') { e.preventDefault(); actions.qack(); } return; }
      if (t.step === 'choose' && !t.mode && ['1', '2', '3'].indexOf(k) >= 0) { const type = ['standard', 'tactical', 'double'][+k - 1]; actions.choose({ dataset: { type } }); return; }
      if ((k === 'f' || k === 'F') && (t.step === 'action' || t.mode === 'radar-free')) {
        e.preventDefault();
        if (t.mode === 'radar' || t.mode === 'radar-free') doScan(); else doFire(false);
        return;
      }
      if (arrows[k] && (t.step === 'action' || t.mode === 'radar-free')) { e.preventDefault(); const cell = $(`.board[data-board="tgt"] .cell[data-r="${focusTgt[0]}"][data-c="${focusTgt[1]}"]`); if (cell) cell.focus(); }
    }
  }
  function onKeyUp(e) { if (e.key === 'Enter' || e.key === ' ') Hold.stop(); }

  function onPointerDown(e) {
    Sound.unlock();
    const h = e.target.closest('[data-hold]');
    if (h) { e.preventDefault(); Hold.start(h); return; }
    if (S && S.phase === 'place' && view === 'game') plPointerDown(e);
  }
  function onPointerUp(e) { Hold.stop(); if (S && S.phase === 'place' && view === 'game') plPointerUp(e); }
  function onPointerMove(e) { if (S && S.phase === 'place' && view === 'game') plPointerMove(e); }
  function onMouseOver(e) {
    if (!S || view !== 'game' || S.phase !== 'turn') return;
    const cell = e.target.closest && e.target.closest('.board[data-board="tgt"] .cell');
    const ro = $('#roTarget'); if (!ro) return;
    const t = S.turn;
    if ((t.step !== 'action' && t.mode !== 'radar-free') || t.targets.length || t.radarSel) return;
    if (cell) {
      ro.textContent = MS.coord(+cell.dataset.r, +cell.dataset.c);
      if ((t.mode === 'radar' || t.mode === 'radar-free')) {
        const n = S.settings.grid, r = Math.min(n - 2, +cell.dataset.r), c = Math.min(n - 2, +cell.dataset.c);
        let pv = $('.board[data-board="tgt"] .radar-pv.hover');
        if (!pv) { pv = document.createElement('div'); pv.className = 'radar-pv hover'; $('.board[data-board="tgt"] .field').appendChild(pv); }
        pv.style.cssText = `grid-row:${r + 1}/span 2;grid-column:${c + 1}/span 2;opacity:.6`;
      }
    } else ro.textContent = targetText(t);
  }

  function init() {
    document.body.insertAdjacentHTML('afterbegin', Art.DEFS);
    MS.loadBank(QUESTION_BANK, TUTORIAL_QUESTIONS);
    draft = defaultDraft();
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    document.addEventListener('mouseover', onMouseOver);
    document.addEventListener('pointerleave', () => Hold.stop());
    document.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold], .board')) e.preventDefault(); });
    window.addEventListener('resize', () => Board.fitAll());
    document.addEventListener('fullscreenchange', () => { render(); });
    window.addEventListener('beforeunload', () => { if (S && !S.tutorial && view === 'game') Store.saveMatch(S); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && S && !S.tutorial && view === 'game') Store.saveMatch(S); });
    setInterval(loop, 200);
    render();
  }

  // test hook (used by automated QA; harmless in normal play)
  const debug = { get S() { return S; }, get view() { return view; }, get busy() { return busy; }, render, actions };

  return { init, debug };
})();

window.addEventListener('DOMContentLoaded', App.init);
