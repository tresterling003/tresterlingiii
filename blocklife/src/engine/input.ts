// Desktop input: keyboard state, pointer-locked mouse look, click/hold actions.

export type Action =
  | 'build'
  | 'break'
  | 'use'
  | 'rotate'
  | 'fly'
  | 'catalog'
  | 'upgrades'
  | 'undo'
  | 'redo'
  | 'pause'
  | 'jump'
  | `slot${number}`
  | 'slotNext'
  | 'slotPrev';

export class Input {
  readonly keys = new Set<string>();
  lookDX = 0;
  lookDY = 0;
  locked = false;
  /** Mouse buttons held (for repeat). */
  holdBuild = false;
  holdBreak = false;
  enabled = true;
  onAction: (a: Action) => void = () => {};
  onLockChange: (locked: boolean) => void = () => {};
  private el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
    window.addEventListener('keydown', this.keydown);
    window.addEventListener('keyup', this.keyup);
    window.addEventListener('blur', this.blur);
    document.addEventListener('pointerlockchange', this.lockchange);
    document.addEventListener('mousemove', this.mousemove);
    el.addEventListener('mousedown', this.mousedown);
    window.addEventListener('mouseup', this.mouseup);
    el.addEventListener('wheel', this.wheel, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  requestLock(): void {
    if (this.locked) return;
    try {
      const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* pointer lock refused (iframe / test): keep playing without it */
    }
  }

  exitLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  get fwd(): number {
    const k = this.keys;
    return (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
  }

  get right(): number {
    const k = this.keys;
    return (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  }

  get jumpHeld(): boolean {
    return this.keys.has('Space');
  }

  get downHeld(): boolean {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  private isTyping(e: Event): boolean {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }

  private keydown = (e: KeyboardEvent) => {
    if (this.isTyping(e)) return;
    if (e.code === 'Escape') {
      this.onAction('pause');
      return;
    }
    if (!this.enabled) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      this.onAction(e.shiftKey ? 'redo' : 'undo');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
      e.preventDefault();
      this.onAction('redo');
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) {
      this.keys.add(e.code);
      return;
    }
    this.keys.add(e.code);
    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      if (n >= 1 && n <= 9) this.onAction(`slot${n - 1}`);
    }
    switch (e.code) {
      case 'KeyE':
        this.onAction('use');
        break;
      case 'KeyR':
        this.onAction('rotate');
        break;
      case 'KeyF':
        this.onAction('fly');
        break;
      case 'KeyB':
        this.onAction('catalog');
        break;
      case 'KeyU':
        this.onAction('upgrades');
        break;
      case 'Space':
        this.onAction('jump');
        break;
    }
  };

  private keyup = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private blur = () => {
    this.keys.clear();
    this.holdBuild = this.holdBreak = false;
  };

  private lockchange = () => {
    this.locked = document.pointerLockElement === this.el;
    if (!this.locked) this.holdBuild = this.holdBreak = false;
    this.onLockChange(this.locked);
  };

  private mousemove = (e: MouseEvent) => {
    if (!this.locked || !this.enabled) return;
    // Some browsers report huge spikes right after locking; clamp them.
    const mx = Math.max(-300, Math.min(300, e.movementX));
    const my = Math.max(-300, Math.min(300, e.movementY));
    this.lookDX += mx;
    this.lookDY += my;
  };

  private mousedown = (e: MouseEvent) => {
    if (!this.enabled) return;
    if (!this.locked) {
      this.requestLock();
      return;
    }
    if (e.button === 0) {
      this.holdBuild = true;
      this.onAction('build');
    } else if (e.button === 2) {
      this.holdBreak = true;
      this.onAction('break');
    } else if (e.button === 1) {
      e.preventDefault();
      this.onAction('use');
    }
  };

  private mouseup = (e: MouseEvent) => {
    if (e.button === 0) this.holdBuild = false;
    if (e.button === 2) this.holdBreak = false;
  };

  private wheel = (e: WheelEvent) => {
    if (!this.enabled) return;
    e.preventDefault();
    if (Math.abs(e.deltaY) < 1) return;
    this.onAction(e.deltaY > 0 ? 'slotNext' : 'slotPrev');
  };
}
