// Mobile controls: floating joystick (nipplejs) on the left, drag-to-look on the right,
// big Build / Break / Use / Jump buttons, Fly + Down when flying. Holding Build/Break repeats.
import nipplejs from 'nipplejs';
import type { Action } from './input';
import { ICONS } from '../ui/icons';

export class TouchControls {
  readonly root: HTMLDivElement;
  fwd = 0;
  right = 0;
  lookDX = 0;
  lookDY = 0;
  jumpHeld = false;
  downHeld = false;
  holdBuild = false;
  holdBreak = false;
  onAction: (a: Action) => void = () => {};
  private lookId = -1;
  private lastX = 0;
  private lastY = 0;
  private flyBtn: HTMLButtonElement;
  private downBtn: HTMLButtonElement;
  private rotBtn: HTMLButtonElement;
  private joy: ReturnType<typeof nipplejs.create>;

  constructor(parent: HTMLElement) {
    const root = document.createElement('div');
    root.className = 'touch';
    root.innerHTML = `
      <div class="t-joy"></div>
      <div class="t-look"></div>
      <div class="t-btns">
        <button class="t-btn t-use" data-a="use" aria-label="Use">Use</button>
        <button class="t-btn t-break" data-a="break" aria-label="Break">Break</button>
        <button class="t-btn t-build" data-a="build" aria-label="Build">Build</button>
        <button class="t-btn t-jump" data-a="jump" aria-label="Jump">Jump</button>
        <button class="t-btn t-down" data-a="down" aria-label="Down">Down</button>
        <button class="t-btn t-fly" data-a="fly" aria-label="Fly">Fly</button>
        <button class="t-btn t-rot" data-a="rotate" aria-label="Rotate">${ICONS.rotate}</button>
      </div>`;
    parent.appendChild(root);
    this.root = root;
    this.flyBtn = root.querySelector('.t-fly')!;
    this.downBtn = root.querySelector('.t-down')!;
    this.rotBtn = root.querySelector('.t-rot')!;

    const joyZone = root.querySelector('.t-joy') as HTMLDivElement;
    this.joy = nipplejs.create({
      zone: joyZone,
      mode: 'dynamic',
      size: 120,
      color: { front: 'rgba(255,255,255,0.9)', back: 'rgba(255,255,255,0.28)' },
      fadeTime: 120,
      threshold: 0.05,
    });
    this.joy.on('move', (e) => {
      const d = e.data;
      const f = Math.min(1, d.force);
      // small dead zone, then full range; pushing fully gives full speed
      const k = f < 0.12 ? 0 : Math.min(1, (f - 0.12) / 0.7) / Math.max(0.0001, f);
      this.right = d.vector.x * f * k;
      this.fwd = d.vector.y * f * k;
    });
    this.joy.on('end', () => {
      this.fwd = 0;
      this.right = 0;
    });

    const look = root.querySelector('.t-look') as HTMLDivElement;
    look.addEventListener('pointerdown', (e) => {
      if (this.lookId !== -1) return;
      this.lookId = e.pointerId;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      look.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      this.lookDX += e.clientX - this.lastX;
      this.lookDY += e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      e.preventDefault();
    });
    const endLook = (e: PointerEvent) => {
      if (e.pointerId !== this.lookId) return;
      this.lookId = -1;
    };
    look.addEventListener('pointerup', endLook);
    look.addEventListener('pointercancel', endLook);

    for (const b of root.querySelectorAll<HTMLButtonElement>('.t-btn')) {
      const a = b.dataset.a!;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        b.classList.add('on');
        b.setPointerCapture(e.pointerId);
        if (a === 'jump') {
          this.jumpHeld = true;
          this.onAction('jump');
        } else if (a === 'down') this.downHeld = true;
        else if (a === 'build') {
          this.holdBuild = true;
          this.onAction('build');
        } else if (a === 'break') {
          this.holdBreak = true;
          this.onAction('break');
        } else this.onAction(a as Action);
      };
      const up = (e: PointerEvent) => {
        e.preventDefault();
        b.classList.remove('on');
        if (a === 'jump') this.jumpHeld = false;
        else if (a === 'down') this.downHeld = false;
        else if (a === 'build') this.holdBuild = false;
        else if (a === 'break') this.holdBreak = false;
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  setFlyState(canFly: boolean, flying: boolean): void {
    this.flyBtn.classList.toggle('show', canFly);
    this.flyBtn.classList.toggle('active', flying);
    this.downBtn.classList.toggle('show', flying);
    this.root.classList.toggle('flying', flying);
  }

  /** Rotate button: only while a kit is selected. */
  setRotate(show: boolean): void {
    if (this.rotBtn.classList.contains('show') !== show) this.rotBtn.classList.toggle('show', show);
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
    if (!v) this.reset();
  }

  reset(): void {
    this.fwd = this.right = this.lookDX = this.lookDY = 0;
    this.jumpHeld = this.downHeld = this.holdBuild = this.holdBreak = false;
    this.lookId = -1;
  }

  destroy(): void {
    this.joy.destroy();
    this.root.remove();
  }
}
