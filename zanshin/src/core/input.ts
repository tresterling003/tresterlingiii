/**
 * Unified input: keyboard + mouse, Gamepad API (standard mapping) and the on-screen
 * touch controls all write into the same set of abstract actions.
 */
export type Action =
  | 'jump' | 'light' | 'heavy' | 'dodge' | 'block' | 'interact'
  | 'j1' | 'j2' | 'j3' | 'j4' | 'ult' | 'lock' | 'throw' | 'heal'
  | 'cycleL' | 'cycleR' | 'camReset'
  | 'pause' | 'map' | 'inventory' | 'skills' | 'quests' | 'character'
  | 'uiUp' | 'uiDown' | 'uiLeft' | 'uiRight' | 'uiOk' | 'uiBack' | 'uiTabL' | 'uiTabR';

export type Device = 'kbm' | 'pad' | 'touch';

const KEYMAP: Record<string, Action[]> = {
  Space: ['jump', 'uiOk'],
  Enter: ['uiOk', 'interact'],
  NumpadEnter: ['uiOk'],
  ShiftLeft: ['dodge'],
  ShiftRight: ['dodge'],
  KeyQ: ['block', 'uiTabL'],
  ControlLeft: ['block'],
  KeyE: ['interact', 'uiTabR'],
  Digit1: ['j1'],
  Digit2: ['j2'],
  Digit3: ['j3'],
  Digit4: ['j4'],
  KeyR: ['ult'],
  Tab: ['lock'],
  KeyF: ['throw'],
  KeyH: ['heal'],
  KeyZ: ['cycleL'],
  KeyX: ['cycleR'],
  KeyV: ['camReset'],
  Escape: ['pause', 'uiBack'],
  KeyP: ['pause'],
  Backspace: ['uiBack'],
  KeyM: ['map'],
  KeyI: ['inventory'],
  KeyB: ['inventory'],
  KeyK: ['skills'],
  KeyJ: ['quests'],
  KeyC: ['character'],
  ArrowUp: ['uiUp'],
  ArrowDown: ['uiDown'],
  ArrowLeft: ['uiLeft'],
  ArrowRight: ['uiRight'],
  KeyW: ['uiUp'],
  KeyS: ['uiDown'],
  KeyA: ['uiLeft'],
  KeyD: ['uiRight'],
  PageUp: ['uiTabL'],
  PageDown: ['uiTabR'],
};

const UI_DIRS: Action[] = ['uiUp', 'uiDown', 'uiLeft', 'uiRight'];

export interface PadState {
  connected: boolean;
  id: string;
}

export class Input {
  /** Movement vector, x = right, y = forward, length <= 1. */
  readonly move = { x: 0, y: 0 };
  /** Camera look delta for this frame in radians. */
  readonly look = { x: 0, y: 0 };
  device: Device = 'kbm';
  readonly pad: PadState = { connected: false, id: '' };
  sensitivity = 1;
  invertY = false;
  rumbleEnabled = true;
  /** Set by the game: true while gameplay (not a menu) has focus; enables pointer lock. */
  gameplayActive = false;
  /** Set by the touch stick when pushed to full tilt (sprint without holding dodge). */
  autoSprint = false;

  private kbActions = new Map<Action, number>(); // action -> number of keys holding it
  private keys = new Set<string>();
  private mouseActions = new Set<Action>();
  private padActions = new Set<Action>();
  private touchActions = new Set<Action>();
  private now = new Set<Action>();
  private prev = new Set<Action>();
  private synthetic = new Set<Action>();
  private consumed = new Set<Action>();
  private heldFor = new Map<Action, number>();
  private touchMove = { x: 0, y: 0 };
  private padMove = { x: 0, y: 0 };
  private pendingLook = { x: 0, y: 0 };
  private dragLook = false;
  private uiRepeat = new Map<Action, number>();
  private padIndex = -1;
  private canvas: HTMLElement;

  constructor(canvas: HTMLElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.clearAll());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => this.onMouse(e, true));
    window.addEventListener('mouseup', (e) => this.onMouse(e, false));
    // Browsers sometimes report a huge bogus delta right after pointer lock starts: skip those.
    let skipMoves = 0;
    document.addEventListener('pointerlockchange', () => (skipMoves = 2));
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.canvas || this.dragLook) {
        if (skipMoves > 0) {
          skipMoves--;
          return;
        }
        if (Math.abs(e.movementX) > 350 || Math.abs(e.movementY) > 350) return;
        const s = 0.0024 * this.sensitivity;
        this.pendingLook.x += e.movementX * s;
        this.pendingLook.y += e.movementY * s * (this.invertY ? -1 : 1);
      }
    });
    window.addEventListener('wheel', (e) => {
      this.wheel += Math.sign(e.deltaY);
    }, { passive: true });
    window.addEventListener('gamepadconnected', (e) => {
      this.padIndex = (e as GamepadEvent).gamepad.index;
      this.pad.connected = true;
      this.pad.id = (e as GamepadEvent).gamepad.id;
      this.device = 'pad';
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.padIndex = -1;
      this.pad.connected = false;
      this.padActions.clear();
    });
    if (matchMedia('(pointer: coarse)').matches) this.device = 'touch';
  }

  /** Accumulated mouse-wheel steps since last frame (+ = zoom out). */
  wheel = 0;

  private onKey(e: KeyboardEvent, down: boolean) {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      if (e.code !== 'Escape' && e.code !== 'Enter') return;
    }
    if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (down) {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.device = 'kbm';
    } else {
      this.keys.delete(e.code);
    }
    const acts = KEYMAP[e.code];
    if (!acts) return;
    for (const a of acts) {
      const n = this.kbActions.get(a) ?? 0;
      this.kbActions.set(a, Math.max(0, n + (down ? 1 : -1)));
      // latch the press so a tap shorter than one frame still registers
      if (down) this.synthetic.add(a);
    }
  }

  private onMouse(e: MouseEvent, down: boolean) {
    if (down) this.device = 'kbm';
    const map: Record<number, Action> = { 0: 'light', 2: 'heavy', 1: 'lock' };
    const a = map[e.button];
    if (!down) {
      this.dragLook = false;
      if (a) this.mouseActions.delete(a);
      return;
    }
    if (e.target !== this.canvas) return;
    if (this.gameplayActive && document.pointerLockElement !== this.canvas) {
      // First click captures the mouse (when the browser allows it); otherwise fall back to drag-to-look.
      try {
        const p = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (p && typeof p.catch === 'function') p.catch(() => (this.dragLook = true));
      } catch {
        this.dragLook = true;
      }
      if (e.button === 2) this.dragLook = true;
      return;
    }
    if (a) {
      this.mouseActions.add(a);
      this.synthetic.add(a);
    }
  }

  releasePointer() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  get pointerLocked() {
    return document.pointerLockElement === this.canvas;
  }

  // ---- touch API (used by ui/touch.ts) ----
  setTouchMove(x: number, y: number) {
    this.touchMove.x = x;
    this.touchMove.y = y;
    if (x || y) this.device = 'touch';
  }
  addTouchLook(dx: number, dy: number) {
    const s = 0.0055 * this.sensitivity;
    this.pendingLook.x += dx * s;
    this.pendingLook.y += dy * s * (this.invertY ? -1 : 1);
    this.device = 'touch';
  }
  setTouch(a: Action, on: boolean) {
    if (on) {
      if (!this.touchActions.has(a)) this.synthetic.add(a);
      this.touchActions.add(a);
      this.device = 'touch';
    } else this.touchActions.delete(a);
  }
  /** Fire a one-frame press (used by on-screen menu buttons). */
  tap(a: Action) {
    this.synthetic.add(a);
  }

  private clearAll() {
    this.kbActions.clear();
    this.keys.clear();
    this.mouseActions.clear();
    this.touchActions.clear();
    this.dragLook = false;
  }

  private pollPad(dt: number) {
    this.padActions.clear();
    this.padMove.x = this.padMove.y = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp: Gamepad | null = null;
    if (this.padIndex >= 0) gp = pads[this.padIndex] ?? null;
    if (!gp) {
      for (const p of pads) if (p && p.connected) { gp = p; this.padIndex = p.index; break; }
    }
    if (!gp) {
      this.pad.connected = false;
      return;
    }
    this.pad.connected = true;
    this.pad.id = gp.id;
    const b = (i: number) => {
      const btn = gp!.buttons[i];
      return !!btn && (btn.pressed || btn.value > 0.5);
    };
    const ax = (i: number) => gp!.axes[i] ?? 0;
    const dz = (x: number, y: number, d = 0.2) => {
      const m = Math.hypot(x, y);
      if (m < d) return [0, 0];
      const k = Math.min(1, (m - d) / (1 - d)) / m;
      return [x * k, y * k];
    };
    const [lx, ly] = dz(ax(0), ax(1));
    const [rx, ry] = dz(ax(2), ax(3), 0.15);
    let any = lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0;
    this.padMove.x = lx;
    this.padMove.y = -ly;
    const rate = 3.0 * this.sensitivity * dt;
    // Response curve: precise near centre, fast at the edge.
    this.pendingLook.x += Math.sign(rx) * rx * rx * rate * 1.25;
    this.pendingLook.y += Math.sign(ry) * ry * ry * rate * (this.invertY ? -1 : 1);

    const add = (a: Action) => {
      this.padActions.add(a);
      any = true;
    };
    const rb = b(5);
    if (rb) {
      // Jutsu modifier: hold RB + face button (DCUO-style loadout).
      if (b(2)) add('j1');
      if (b(3)) add('j2');
      if (b(1)) add('j3');
      if (b(0)) add('j4');
      if (b(4)) add('ult');
      this.padActions.add('uiTabR');
    } else {
      if (b(0)) add('jump');
      if (b(2)) add('light');
      if (b(3)) add('heavy');
      if (b(1)) add('dodge');
      if (b(4)) { add('block'); add('uiTabL'); }
    }
    if (b(0)) add('uiOk');
    if (b(1)) add('uiBack');
    if (b(7)) add('throw');
    if (b(6)) add('lock');
    if (b(11)) add('camReset');
    if (b(12)) { add('interact'); add('uiUp'); }
    if (b(13)) { add('heal'); add('uiDown'); }
    if (b(14)) { add('cycleL'); add('uiLeft'); }
    if (b(15)) { add('cycleR'); add('uiRight'); }
    if (b(9)) add('pause');
    if (b(8)) add('map');
    if (ly < -0.6) this.padActions.add('uiUp');
    if (ly > 0.6) this.padActions.add('uiDown');
    if (lx < -0.6) this.padActions.add('uiLeft');
    if (lx > 0.6) this.padActions.add('uiRight');
    if (any) this.device = 'pad';
  }

  /** Call once per frame before game logic. */
  update(dt: number) {
    this.pollPad(dt);
    const tmp = this.prev;
    this.prev = this.now;
    this.now = tmp;
    this.now.clear();
    for (const [a, n] of this.kbActions) if (n > 0) this.now.add(a);
    for (const a of this.mouseActions) this.now.add(a);
    for (const a of this.padActions) this.now.add(a);
    for (const a of this.touchActions) this.now.add(a);
    this.consumed.clear();

    for (const a of this.now) this.heldFor.set(a, (this.heldFor.get(a) ?? 0) + dt);
    for (const a of [...this.heldFor.keys()]) if (!this.now.has(a)) this.heldFor.delete(a);

    // movement: keyboard
    let kx = 0, ky = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    let mx = kx + this.padMove.x + this.touchMove.x;
    let my = ky + this.padMove.y + this.touchMove.y;
    const m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; }
    this.move.x = mx;
    this.move.y = my;

    this.look.x = this.pendingLook.x;
    this.look.y = this.pendingLook.y;
    this.pendingLook.x = this.pendingLook.y = 0;

    // UI direction auto-repeat
    for (const d of UI_DIRS) {
      if (this.now.has(d)) {
        const t = (this.uiRepeat.get(d) ?? -1) + dt;
        this.uiRepeat.set(d, t);
        if (t > 0.38) {
          this.synthetic.add(d);
          this.uiRepeat.set(d, 0.38 - 0.11);
        }
      } else this.uiRepeat.delete(d);
    }
    this.frameSynthetic = this.synthetic;
    this.synthetic = new Set();
  }
  private frameSynthetic = new Set<Action>();

  held(a: Action): boolean {
    return this.now.has(a);
  }
  holdTime(a: Action): number {
    return this.heldFor.get(a) ?? 0;
  }
  pressed(a: Action): boolean {
    if (this.consumed.has(a)) return false;
    return (this.now.has(a) && !this.prev.has(a)) || this.frameSynthetic.has(a);
  }
  released(a: Action): boolean {
    return !this.now.has(a) && this.prev.has(a);
  }
  consume(a: Action) {
    this.consumed.add(a);
  }
  /** Swallow every press this frame (used when a menu opens/closes). */
  consumeAll() {
    for (const a of this.now) this.consumed.add(a);
    for (const a of this.frameSynthetic) this.consumed.add(a);
  }

  rumble(strength: number, ms: number) {
    if (!this.rumbleEnabled) return;
    if (this.device === 'pad' && this.padIndex >= 0) {
      const gp = navigator.getGamepads?.()[this.padIndex] as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } }) | null;
      gp?.vibrationActuator?.playEffect?.('dual-rumble', {
        duration: ms,
        strongMagnitude: Math.min(1, strength),
        weakMagnitude: Math.min(1, strength * 0.7),
      })?.catch?.(() => {});
    } else if (this.device === 'touch' && 'vibrate' in navigator && strength > 0.45) {
      try { navigator.vibrate(Math.min(60, ms)); } catch { /* not supported */ }
    }
  }
}
