/*
 * The slideshow engine.
 *  - Two stacked layers: the next slide is built (and preloaded) in the hidden layer,
 *    then fades in over the current one. Only two slides ever exist in the page.
 *  - Pictures show for their set number of seconds; videos play to the end.
 *  - A watchdog skips any video that stalls, errors or runs far past its length,
 *    so one bad file can never freeze the lobby screen.
 *  - Only one video is loaded at a time (Fire TV sticks have few video decoders).
 */
import type { PayloadItem } from '../shared/types';
import { isIdle, mediaUrl, prepareIdle, prepareSlide, type PreparedSlide, type RenderContext } from './slides';

export interface PlayerDeps {
  context(): RenderContext | null;
  eligible(item: PayloadItem, ctx: RenderContext): boolean;
  markBroken(item: PayloadItem): void;
  onShow?(item: PayloadItem | null): void;
  /** How the next slide comes in (picked fresh for every change, so "mix" can vary). */
  transition?(): { name: ShownTransition; ms: number };
}

export type ShownTransition = 'fade' | 'push' | 'rise' | 'zoom' | 'sweep' | 'cut';
const TRANSITIONS: ShownTransition[] = ['fade', 'push', 'rise', 'zoom', 'sweep', 'cut'];
const IDLE_RECHECK_MS = 5_000;

export class Player {
  private readonly layers: HTMLElement[];
  private front = 0;
  private current: PreparedSlide | null = null;
  private currentId: string | null = null;
  private currentIndex = -1;
  private prepared: { id: string; slide: PreparedSlide; layer: number } | null = null;
  private preloading: Promise<void> | null = null;
  private items: PayloadItem[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private paused = false;
  private busy = false;
  private again = false;
  private generation = 0;
  private showToken = 0;
  private readonly area: HTMLElement;
  private readonly sweep: HTMLElement;

  constructor(
    area: HTMLElement,
    private readonly deps: PlayerDeps,
  ) {
    this.area = area;
    this.layers = [0, 1].map(() => {
      const layer = document.createElement('div');
      layer.className = 'slide-layer still';
      area.appendChild(layer);
      return layer;
    });
    // The "team sweep" transition: a band of team colors that wipes across between slides.
    this.sweep = document.createElement('div');
    this.sweep.className = 'tr-sweep-band';
    area.appendChild(this.sweep);
  }

  get showingId(): string | null {
    return this.currentId;
  }

  setItems(items: PayloadItem[]): void {
    this.items = items;
    this.generation++;
    this.discardPrepared();
    const ctx = this.deps.context();
    if (!ctx || this.paused) return;
    const stillValid =
      this.currentId !== null && items.some((item) => item.id === this.currentId && this.deps.eligible(item, ctx));
    if (!this.current || isIdle(this.current) || !stillValid) void this.advance();
  }

  /** Something new became ready (e.g. a download finished): leave the idle screen if possible. */
  poke(): void {
    if (!this.current || isIdle(this.current)) void this.advance();
  }

  pause(): void {
    this.paused = true;
    this.generation++;
    this.clearTimers();
    this.discardPrepared();
    if (this.current?.video) this.current.video.pause();
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    void this.advance();
  }

  /** Move to the next slide now. */
  async advance(): Promise<void> {
    if (this.paused) return;
    if (this.busy) {
      this.again = true; // run once more when the current change finishes
      return;
    }
    this.busy = true;
    this.again = false;
    this.clearTimers();
    try {
      if (this.preloading) await this.preloading;
      const generation = ++this.generation;
      const ctx = this.deps.context();
      if (!ctx) return;
      const next = this.pickNext(ctx);

      if (!next) {
        if (isIdle(this.current)) this.timer = setTimeout(() => void this.advance(), IDLE_RECHECK_MS);
        else this.show(prepareIdle(ctx, this.layers[1 - this.front]), 1 - this.front, null, -1);
        return;
      }

      if (this.current && next.item.id === this.currentId) {
        // Only one slide to show: keep it up (and replay it if it is a video).
        if (this.current.video) {
          this.current.start();
          this.armVideo(this.current, next.item);
        } else {
          this.armTimer(this.current.durationMs ?? 10_000);
        }
        return;
      }

      let slide: PreparedSlide;
      let layer: number;
      if (this.prepared && this.prepared.id === next.item.id) {
        ({ slide, layer } = this.prepared);
        this.prepared = null;
      } else {
        this.discardPrepared();
        layer = 1 - this.front;
        try {
          slide = await prepareSlide(next.item, ctx, this.layers[layer]);
        } catch (error) {
          console.warn('[lobbytv] skipping slide that would not load', next.item.id, error);
          this.deps.markBroken(next.item);
          this.timer = setTimeout(() => void this.advance(), 1_000);
          return;
        }
        if (generation !== this.generation || this.paused) {
          slide.dispose();
          this.again = !this.paused;
          return;
        }
      }
      this.show(slide, layer, next.item, next.index);
    } finally {
      this.busy = false;
      if (this.again && !this.paused) {
        this.again = false;
        this.clearTimers();
        this.timer = setTimeout(() => void this.advance(), 0);
      }
    }
  }

  private pickNext(ctx: RenderContext): { item: PayloadItem; index: number } | null {
    const count = this.items.length;
    if (count === 0) return null;
    let from = this.currentId ? this.items.findIndex((item) => item.id === this.currentId) : -1;
    if (from < 0) from = this.currentIndex >= 0 ? Math.min(this.currentIndex, count) - 1 : -1;
    for (let step = 1; step <= count; step++) {
      const index = (((from + step) % count) + count) % count;
      const item = this.items[index];
      if (this.deps.eligible(item, ctx)) return { item, index };
    }
    return null;
  }

  private show(slide: PreparedSlide, layer: number, item: PayloadItem | null, index: number): void {
    const incoming = this.layers[layer];
    const outgoing = this.layers[this.front];
    const old = this.current;
    const token = ++this.showToken;
    this.again = false; // this change already uses the newest playlist

    const first = !old;
    const chosen = first ? { name: 'fade' as ShownTransition, ms: 600 } : (this.deps.transition?.() ?? { name: 'fade' as ShownTransition, ms: 900 });
    const name = TRANSITIONS.indexOf(chosen.name) >= 0 ? chosen.name : 'fade';
    const ms = name === 'cut' ? 0 : Math.max(200, Math.min(3000, chosen.ms));
    for (const t of TRANSITIONS) this.area.classList.remove(`tr-${t}`);
    this.area.classList.add(`tr-${name}`);
    this.area.style.setProperty('--tr-ms', `${ms}ms`);
    this.area.style.setProperty('--tr-half', `${Math.round(ms / 2)}ms`);

    // Put the new slide at its starting point (no animation), then let it move in.
    incoming.className = 'slide-layer incoming still';
    void incoming.offsetWidth;
    slide.start(Math.round(ms * 0.55));
    incoming.classList.remove('still');
    incoming.classList.add('visible');
    if (outgoing !== incoming) outgoing.classList.add('leaving');
    if (name === 'sweep') {
      this.sweep.classList.remove('go');
      void this.sweep.offsetWidth;
      this.sweep.classList.add('go');
    }

    this.front = layer;
    this.current = slide;
    this.currentId = item ? item.id : null;
    if (index >= 0) this.currentIndex = index;
    this.deps.onShow?.(item);

    setTimeout(() => {
      if (old && old !== slide && old !== this.current && old !== this.prepared?.slide) old.dispose();
      if (token !== this.showToken) return; // another change already started; it set the layers up
      if (outgoing !== incoming) outgoing.className = 'slide-layer still';
      incoming.className = 'slide-layer current visible';
      this.sweep.classList.remove('go');
      void this.preloadNext();
    }, ms + 60);

    if (slide.video && item) this.armVideo(slide, item);
    else this.armTimer(slide.durationMs ?? 10_000);
  }

  private armTimer(ms: number): void {
    this.timer = setTimeout(() => void this.advance(), ms);
  }

  private armVideo(slide: PreparedSlide, item: PayloadItem): void {
    const video = slide.video!;
    const expected = (item.media?.duration ?? 0) > 0 ? item.media!.duration! : 600;
    const hardCapMs = (expected + 20) * 1000;
    let lastTime = -1;
    let stalledMs = 0;
    let elapsedMs = 0;
    let progressed = false;

    video.onended = () => void this.advance();
    video.onerror = () => {
      this.deps.markBroken(item);
      void this.advance();
    };
    this.watchdog = setInterval(() => {
      if (this.paused) return;
      elapsedMs += 2000;
      if (video.ended || elapsedMs > hardCapMs) {
        void this.advance();
        return;
      }
      if (video.currentTime !== lastTime) {
        if (lastTime >= 0) progressed = true;
        lastTime = video.currentTime;
        stalledMs = 0;
        return;
      }
      stalledMs += 2000;
      if (video.paused) {
        const playing = video.play();
        if (playing && typeof playing.catch === 'function') playing.catch(() => undefined);
      }
      if (stalledMs >= 12_000) {
        if (!progressed) this.deps.markBroken(item);
        void this.advance();
      }
    }, 2000);
  }

  private async preloadNext(): Promise<void> {
    if (this.paused || this.prepared || this.preloading || this.busy) return;
    const ctx = this.deps.context();
    if (!ctx) return;
    const next = this.pickNext(ctx);
    if (!next || next.item.id === this.currentId) return;
    const nextIsVideo = next.item.kind === 'media' && next.item.media?.kind === 'video';
    if (nextIsVideo && this.current?.video) return; // load it when the current video ends instead
    const layer = 1 - this.front;
    const generation = this.generation;
    this.preloading = (async () => {
      try {
        const slide = await prepareSlide(next.item, ctx, this.layers[layer]);
        if (generation !== this.generation || this.paused || layer === this.front) slide.dispose();
        else this.prepared = { id: next.item.id, slide, layer };
      } catch (error) {
        console.warn('[lobbytv] preload failed', next.item.id, error);
        this.deps.markBroken(next.item);
      } finally {
        this.preloading = null;
      }
    })();
    await this.preloading;
  }

  private discardPrepared(): void {
    if (this.prepared) {
      this.prepared.slide.dispose();
      this.prepared = null;
    }
  }

  private clearTimers(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.watchdog) clearInterval(this.watchdog);
    this.timer = null;
    this.watchdog = null;
    if (this.current?.video) {
      this.current.video.onended = null;
      this.current.video.onerror = null;
    }
  }

  /** For the TV's check-in report: what's on screen right now. */
  describe(): string {
    const item = this.items.find((i) => i.id === this.currentId);
    if (!item) return this.current ? 'Welcome screen' : 'Starting';
    if (item.kind === 'media') return item.media?.kind === 'video' ? 'Video' : 'Picture';
    if (item.kind === 'schedule') return 'Schedule slide';
    return `Text: ${item.title}`.slice(0, 60);
  }
}

export { mediaUrl };
