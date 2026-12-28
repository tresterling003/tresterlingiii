// Touch controls for phones and tablets. A floating joystick on the left half runs
// (push it to the rim to sprint); dragging anywhere else looks around; buttons on the
// right hike, throw, jump and make moves; and taps select things in the menus. It all
// feeds the shared Input object, so the game reads touches the way it reads a keyboard.

// Is this a phone or tablet? ?touch=1 / ?touch=0 forces it either way (for testing).
export function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  const q = new URLSearchParams(location.search).get('touch');
  if (q === '1') return true;
  if (q === '0') return false;
  if (/OculusBrowser|Quest|Pacific/i.test(navigator.userAgent || '')) return false;
  const touch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  return touch && !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
}

const CSS = `
#touch { position: fixed; inset: 0; z-index: 6; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; display: none; }
#touch.on { display: block; }
#touch .stick { position: absolute; width: 128px; height: 128px; margin: -64px 0 0 -64px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.4); background: rgba(8,12,20,0.28); pointer-events: none; transition: opacity 0.2s; }
#touch .stick.idle { opacity: 0.45; }
#touch .stick i { position: absolute; left: 50%; top: 50%; width: 56px; height: 56px; margin: -28px 0 0 -28px; border-radius: 50%; background: rgba(255,255,255,0.6); box-shadow: 0 2px 8px rgba(0,0,0,0.4); }
#touch .stick.sprint { border-color: #ff7a3d; box-shadow: 0 0 18px rgba(255,90,31,0.6); }
#touch .stick.sprint i { background: #ff7a3d; }
#touch .stick b { position: absolute; left: 0; right: 0; top: -22px; text-align: center; font: 800 11px system-ui, sans-serif; letter-spacing: 1.5px; color: #ffb38a; opacity: 0; }
#touch .stick.sprint b { opacity: 1; }
#touch .btn { position: absolute; width: 56px; height: 56px; border-radius: 50%; display: flex; align-items: center; justify-content: center; text-align: center; font: 800 11px/1.05 system-ui, sans-serif; letter-spacing: 0.5px; color: #fff; background: rgba(10,14,22,0.55); border: 2px solid rgba(255,255,255,0.5); text-shadow: 0 1px 2px #000; box-shadow: 0 3px 10px rgba(0,0,0,0.35); }
#touch .btn.big { width: 90px; height: 90px; font-size: 16px; letter-spacing: 1px; border: 0; background: linear-gradient(180deg, #ff7a3d, #ff4d0f); box-shadow: 0 6px 20px rgba(255,77,15,0.5); }
#touch .btn.mid { width: 68px; height: 68px; font-size: 13px; }
#touch .btn.down { transform: scale(0.9); background: rgba(255,122,61,0.85); }
#touch .btn.big.down { background: linear-gradient(180deg, #ffa070, #ff6a30); }
#touch .btn.pulse { animation: tpulse 0.35s infinite alternate; background: #e0242c; border-color: #fff; }
@keyframes tpulse { from { transform: scale(1); } to { transform: scale(1.12); } }
#touch .btn.off { display: none; }
#touch .pause { position: absolute; top: calc(10px + env(safe-area-inset-top)); right: calc(12px + env(safe-area-inset-right)); width: 46px; height: 46px; border-radius: 12px; font-size: 16px; }
#touch .tip { position: absolute; left: 50%; top: calc(12px + env(safe-area-inset-top)); transform: translateX(-50%); font: 600 12px system-ui, sans-serif; color: #fff; background: rgba(8,10,16,0.7); padding: 6px 12px; border-radius: 10px; pointer-events: none; transition: opacity 0.6s; white-space: nowrap; }
#touch .tip.gone { opacity: 0; }
`;

// Action buttons. key: virtual key code it presses. pos: [angle deg, radius px] around the
// big button (angle 0 = straight left, 90 = straight up). size: '' | 'mid' | 'big'.
const BUTTONS = [
  { id: 'main', size: 'big' },                                   // HIKE / THROW (context)
  { id: 'jump', key: 'KeyV', label: 'JUMP', size: 'mid', pos: [2, 104] },
  { id: 'juke', key: 'KeyQ', label: 'JUKE', pos: [40, 108] },
  { id: 'spin', key: 'KeyE', label: 'SPIN', pos: [76, 108] },
  { id: 'truck', key: 'KeyF', label: 'TRUCK', pos: [110, 106] },
  { id: 'stiff', key: 'KeyR', label: 'STIFF<br>ARM', pos: [22, 178] },
  { id: 'pitch', key: 'KeyH', label: 'PITCH', pos: [50, 176] },
  { id: 'kneel', key: 'KeyK', label: 'KNEEL', pos: [78, 176] },
  { id: 'fair', key: 'KeyC', label: 'FAIR<br>CATCH', pos: [50, 176] },
  { id: 'hot', key: 'KeyH', label: 'HOT<br>ROUTE', pos: [50, 176] },   // before the snap (shares H with PITCH)
  { id: 'talk', key: 'KeyT', label: 'TALK<br>TRASH', pos: [78, 176] },  // next to the other team's bench
];

export class TouchControls {
  constructor(app) {
    this.app = app;
    this.input = app.input;
    this.input.touchMode = true;
    document.body.classList.add('touch');
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const root = this.root = document.createElement('div');
    root.id = 'touch';
    document.body.appendChild(root);
    // joystick
    this.stick = document.createElement('div');
    this.stick.className = 'stick idle';
    this.stick.innerHTML = '<b>SPRINT</b><i></i>';
    this.knob = this.stick.querySelector('i');
    root.appendChild(this.stick);
    // buttons
    this.btns = {};
    for (const b of BUTTONS) {
      const el = document.createElement('div');
      el.className = `btn ${b.size || ''} off`;
      el.innerHTML = b.label || '';
      el.dataset.id = b.id;
      root.appendChild(el);
      this.btns[b.id] = { ...b, el, visible: false, label: b.label || '' };
    }
    this.pauseEl = document.createElement('div');
    this.pauseEl.className = 'btn pause off';
    this.pauseEl.textContent = 'II';
    this.pauseEl.dataset.id = 'pause';
    root.appendChild(this.pauseEl);
    this.tipEl = document.createElement('div');
    this.tipEl.className = 'tip gone';
    root.appendChild(this.tipEl);

    this.ptrs = new Map(); // pointerId -> { kind, x0, y0, x, y, ... }
    this.stickPtr = null;
    this.mainMode = '';    // '' | 'hike' | 'throw'
    this.layout();
    addEventListener('resize', () => this.layout());

    const opt = { passive: false };
    root.addEventListener('pointerdown', (e) => this.down(e), opt);
    root.addEventListener('pointermove', (e) => this.moveEv(e), opt);
    root.addEventListener('pointerup', (e) => this.up(e), opt);
    root.addEventListener('pointercancel', (e) => this.up(e, true), opt);
    // stop the browser from scrolling, zooming or long-press menus
    const stop = (e) => { if (e.cancelable) e.preventDefault(); };
    root.addEventListener('touchstart', stop, opt);
    root.addEventListener('touchmove', stop, opt);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  show(on) { this.root.classList.toggle('on', on); }

  // Place the buttons in an arc around the big button, bottom right; the idle stick bottom left.
  layout() {
    const W = innerWidth, H = innerHeight;
    const small = Math.min(W, H) < 420;
    const s = small ? 0.86 : 1;
    const big = 90 * s;
    const cx = W - 22 - big / 2, cy = H - 26 - big / 2;
    this.mainC = { x: cx, y: cy };
    const place = (el, x, y, size) => { el.style.left = `${x - size / 2}px`; el.style.top = `${y - size / 2}px`; el.style.width = el.style.height = `${size}px`; };
    for (const b of Object.values(this.btns)) {
      const size = (b.size === 'big' ? 90 : b.size === 'mid' ? 68 : 56) * s;
      if (!b.pos) { place(b.el, cx, cy, size); continue; }
      const a = b.pos[0] * Math.PI / 180, r = b.pos[1] * s;
      place(b.el, cx - Math.cos(a) * r, cy - Math.sin(a) * r, size);
    }
    this.stickHome = { x: 40 + 64 * s, y: H - 40 - 64 * s };
    if (!this.stickPtr) this.placeStick(this.stickHome.x, this.stickHome.y, 0, 0);
  }

  placeStick(x, y, kx, ky) {
    this.stick.style.left = `${x}px`; this.stick.style.top = `${y}px`;
    this.knob.style.transform = `translate(${kx}px, ${ky}px)`;
  }

  tip(text, secs = 4) {
    this.tipEl.textContent = text;
    this.tipEl.classList.remove('gone');
    clearTimeout(this.tipT);
    this.tipT = setTimeout(() => this.tipEl.classList.add('gone'), secs * 1000);
  }

  // Normalised device coordinates of a screen point (for tapping the 3D menus).
  ndc(x, y) { return { x: (x / innerWidth) * 2 - 1, y: -(y / innerHeight) * 2 + 1 }; }

  menuOpen() { const a = this.app; return a.ui.any || !a.started; }

  down(e) {
    e.preventDefault();
    const inp = this.input;
    const id = e.target && e.target.dataset ? e.target.dataset.id : null;
    const p = { kind: 'look', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now() };
    try { this.root.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
    if (this.menuOpen()) {
      // menus: the finger is the mouse pointer; a tap clicks
      p.kind = 'menu';
      const n = this.ndc(e.clientX, e.clientY);
      inp.mouse.x = n.x; inp.mouse.y = n.y;
    } else if (id === 'pause') {
      p.kind = 'button'; p.key = 'KeyP'; inp.press('KeyP');
      this.pauseEl.classList.add('down'); p.el = this.pauseEl;
    } else if (id && this.btns[id]) {
      const b = this.btns[id];
      p.el = b.el; b.el.classList.add('down');
      if (id === 'main' && this.mainMode === 'throw') {
        // hold to power up, drag to aim, let go to throw
        p.kind = 'throw'; inp.mouseDown();
      } else {
        p.kind = 'button'; p.key = id === 'main' ? 'Space' : b.key;
        inp.press(p.key);
      }
    } else if (e.clientX < innerWidth * 0.45 && !this.stickPtr) {
      p.kind = 'stick';
      this.stickPtr = e.pointerId;
      p.cx = e.clientX; p.cy = e.clientY;
      this.stick.classList.remove('idle');
      this.placeStick(p.cx, p.cy, 0, 0);
      inp.move.active = true; inp.move.x = 0; inp.move.y = 0;
    }
    this.ptrs.set(e.pointerId, p);
  }

  moveEv(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    const inp = this.input;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (p.kind === 'menu') {
      const n = this.ndc(e.clientX, e.clientY);
      inp.mouse.x = n.x; inp.mouse.y = n.y;
    } else if (p.kind === 'stick') {
      const R = 52;
      let kx = e.clientX - p.cx, ky = e.clientY - p.cy;
      const d = Math.hypot(kx, ky);
      // the stick follows a thumb that slides past the rim
      if (d > R * 1.6) { const k = (d - R * 1.6) / d; p.cx += kx * k; p.cy += ky * k; kx = e.clientX - p.cx; ky = e.clientY - p.cy; }
      const dd = Math.hypot(kx, ky), lim = Math.min(1, R / Math.max(dd, 1e-3));
      inp.move.x = Math.max(-1, Math.min(1, kx / R));
      inp.move.y = Math.max(-1, Math.min(1, ky / R));
      inp.move.sprint = dd > R * 1.05;
      this.stick.classList.toggle('sprint', inp.move.sprint);
      this.placeStick(p.cx, p.cy, kx * lim, ky * lim);
    } else if (p.kind === 'look' || p.kind === 'throw') {
      // a full screen-width drag turns you half way round; aiming a throw is finer
      const k = (Math.PI / innerWidth) / 0.0022 * (p.kind === 'throw' ? 0.55 : 1);
      inp.mouse.dx += dx * k; inp.mouse.dy += dy * k;
    }
  }

  up(e, cancel = false) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    this.ptrs.delete(e.pointerId);
    const inp = this.input;
    if (p.el) p.el.classList.remove('down');
    if (p.kind === 'menu') {
      const moved = Math.hypot(e.clientX - p.x0, e.clientY - p.y0);
      if (!cancel && moved < 24) {
        const n = this.ndc(e.clientX, e.clientY);
        inp.mouse.x = n.x; inp.mouse.y = n.y; inp.mouse.clicked = true;
      }
    } else if (p.kind === 'button') {
      inp.release(p.key);
    } else if (p.kind === 'throw') {
      inp.mouseUp();
    } else if (p.kind === 'stick') {
      this.stickPtr = null;
      inp.move.active = false; inp.move.x = 0; inp.move.y = 0; inp.move.sprint = false;
      this.stick.classList.remove('sprint');
      this.stick.classList.add('idle');
      this.placeStick(this.stickHome.x, this.stickHome.y, 0, 0);
    }
  }

  // Drop every touch (a menu opened, the app lost focus).
  releaseAll() {
    const inp = this.input;
    for (const [id, p] of this.ptrs) this.up({ pointerId: id, clientX: p.x, clientY: p.y, preventDefault() {} }, true);
    inp.move.active = false; inp.move.x = inp.move.y = 0; inp.move.sprint = false;
    if (inp.mouse.left) inp.mouseUp();
  }

  setBtn(id, on, label) {
    const b = this.btns[id];
    if (label !== undefined && label !== b.label) { b.label = label; b.el.innerHTML = label; }
    if (on !== b.visible) { b.visible = on; b.el.classList.toggle('off', !on); }
  }

  // Show the buttons that make sense right now.
  update() {
    const app = this.app, u = app.user, m = app.match;
    const range = app.targets || (app.camp && app.camp.tr); // target range, or the camp's throwing test
    const menu = this.menuOpen();
    if (menu !== this.wasMenu) {
      this.wasMenu = menu;
      if (menu) this.releaseAll();
      this.stick.style.display = menu ? 'none' : '';
      this.pauseEl.classList.toggle('off', menu);
    }
    const play = m && m.play;
    const presnap = !!(m && m.state === 'presnap' && play && play.phase === 'presnap');
    const live = !menu && (!!range || !!(play && play.phase === 'live' && (m.state === 'live' || m.state === 'kickret')));
    const wrapped = !!u.wrap;
    const ball = u.hasBall;
    // a receiver or back without the ball: the big button calls for it
    const canCall = !!(live && m && m.state === 'live' && play.kind === 'scrimmage' && !play.userQB && !play.userDef && !ball && !play.passThrown);
    // game day (locker room and tunnel): the big button does the thing in front of you, JUMP skips
    const gd = app.gameday;
    if (gd) {
      this.mainMode = menu || !gd.touchMain ? '' : 'gd';
      this.setBtn('main', !!this.mainMode, gd.touchMain || '');
      this.setBtn('jump', !menu, 'SKIP');
      this.setBtn('hot', !menu && !!gd.touchGear, 'GEAR');
      for (const id of ['juke', 'spin', 'truck', 'stiff', 'fair', 'kneel', 'pitch', 'talk']) this.setBtn(id, false);
      return;
    }
    this.mainMode = menu ? '' : presnap ? 'hike' : (ball && (live || range)) ? 'throw' : canCall ? 'call' : '';
    this.setBtn('main', !!this.mainMode, this.mainMode === 'hike' ? 'HIKE' : this.mainMode === 'call' ? 'CALL FOR<br>BALL' : 'THROW');
    // toe-tap moment: one of the move buttons is the one to hit
    const q = m && m.qte;
    if (q && q.done == null && !menu) {
      for (const id of ['main', 'jump', 'juke', 'spin', 'truck', 'stiff', 'fair', 'kneel', 'pitch', 'hot', 'talk']) this.setBtn(id, false);
      for (const o of q.opts) { this.setBtn(o.btn, true, o === q.pick ? 'TAP!' : '\u2715'); this.btns[o.btn].el.classList.toggle('pulse', o === q.pick); }
      return;
    }
    for (const id of ['juke', 'spin', 'truck', 'stiff']) this.btns[id].el.classList.remove('pulse');
    const running = live && !range;
    this.setBtn('jump', running || wrapped, wrapped ? 'BREAK<br>FREE!' : 'JUMP');
    this.btns.jump.el.classList.toggle('pulse', wrapped);
    // on defense the move buttons become dive / swat / big hit / wrap up (swim / spin / bull off a block)
    const def = !!(running && play && play.kind === 'scrimmage' && !ball && (play.userDef || (play.carrier && play.carrier !== 'user' && play.carrier.side === 1)));
    const blocked = def && !!(play.userAth && play.userAth.engaged);
    this.setBtn('juke', running && !wrapped, blocked ? 'SWIM' : def ? 'DIVE' : 'JUKE');
    this.setBtn('spin', running && !wrapped, blocked ? 'SPIN' : def ? 'SWAT' : 'SPIN');
    this.setBtn('truck', running && !wrapped, blocked ? 'BULL' : def ? 'BIG<br>HIT' : 'TRUCK');
    // a press corner on you at the snap: the stiff-arm button swims over him
    const swim = !!(running && !ball && !def && u.routeRunner && u.releaseNear);
    this.setBtn('stiff', running && !wrapped && (ball || swim || (def && !blocked)), def ? 'WRAP<br>UP' : swim ? 'SWIM' : 'STIFF<br>ARM');
    this.btns.stiff.el.classList.toggle('pulse', swim);
    const isReturn = !!(play && play.kind !== 'scrimmage');
    // fair catch before the punt comes down; kneel for a touchback once you catch a kick
    this.setBtn('fair', running && isReturn && play.kind === 'puntReturn' && !ball);
    this.setBtn('kneel', running && isReturn && ball);
    // pitch to the back on run plays until you hand it off or cross the line
    const runPlay = !!(play && !isReturn && play.play && (play.play.type === 'run' || play.play.type === 'option') && !play.handedOff && !play.passThrown);
    this.setBtn('pitch', running && ball && runPlay);
    this.setBtn('hot', !menu && presnap && m.canHotRoute());
    this.setBtn('talk', !menu && !!(this.app.trash && this.app.trash.near));
    // aim marker while you hold the ball
    const ch = document.getElementById('crosshair');
    if (ch) ch.style.display = (!menu && ball && (live || range)) ? 'block' : 'none';
  }
}
