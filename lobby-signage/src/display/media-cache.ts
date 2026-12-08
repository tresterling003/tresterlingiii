/*
 * Keeps a copy of every picture and video on the TV itself (browser Cache Storage).
 *  - The TV downloads each file once, then plays it from its own storage forever.
 *    That keeps Supabase egress tiny and lets the slideshow keep running with no internet.
 *  - Downloads happen one at a time in the background; a slide only goes into the
 *    rotation once its file is fully saved, so the lobby never sees a half-loaded video.
 *  - Files that are no longer used are deleted after each successful sync.
 */

const CACHE_NAME = 'lobbytv-media-v1';
const RETRY_AFTER_MS = 5 * 60_000;

export interface CacheStats {
  cached: number;
  wanted: number;
  pending: number;
  failed: number;
  usageMB?: number;
  quotaMB?: number;
}

export class MediaCache {
  readonly enabled: boolean;
  private readonly ready = new Set<string>();
  private readonly failedUntil = new Map<string, number>();
  private wanted: string[] = [];
  private queue: string[] = [];
  private pumping = false;
  private onChange: () => void = () => {};
  private storageEstimate: { usage?: number; quota?: number } = {};
  private loaded: Promise<void> | null = null;

  constructor(enabled: boolean) {
    this.enabled = enabled && typeof caches !== 'undefined' && typeof URL.createObjectURL === 'function';
  }

  init(onChange: () => void): Promise<void> {
    this.onChange = onChange;
    if (!this.loaded) this.loaded = this.load();
    return this.loaded;
  }

  private async load(): Promise<void> {
    if (!this.enabled) return;
    try {
      const cache = await caches.open(CACHE_NAME);
      for (const request of await cache.keys()) this.ready.add(request.url);
      const storage = navigator.storage as StorageManager | undefined;
      if (storage && storage.persist) storage.persist().catch(() => undefined);
    } catch (error) {
      console.warn('[lobbytv] media cache unavailable', error);
    }
  }

  /** Is this file saved on the TV (or is caching off, so it plays straight from the internet)? */
  isReady(url: string): boolean {
    return !this.enabled || this.ready.has(url);
  }

  hasFailedRecently(url: string): boolean {
    const until = this.failedUntil.get(url);
    return until !== undefined && until > Date.now();
  }

  markBroken(url: string): void {
    this.failedUntil.set(url, Date.now() + RETRY_AFTER_MS);
  }

  /**
   * Make sure exactly these files are on the TV. `prune` deletes everything else
   * (only done with a fresh list from the server, never with a stale offline copy).
   */
  async sync(urls: string[], prune: boolean): Promise<void> {
    if (!this.enabled) return;
    // Know what is already saved first, or a restart with no internet would try to download it all again.
    if (this.loaded) await this.loaded;
    this.wanted = Array.from(new Set(urls));
    this.queue = this.wanted.filter((url) => !this.ready.has(url));
    if (prune) {
      try {
        const cache = await caches.open(CACHE_NAME);
        const keep = new Set(this.wanted);
        for (const request of await cache.keys()) {
          if (!keep.has(request.url)) {
            await cache.delete(request);
            this.ready.delete(request.url);
          }
        }
      } catch (error) {
        console.warn('[lobbytv] could not tidy the media cache', error);
      }
    }
    void this.pump();
  }

  /** Try failed downloads again (called every few minutes and when the internet comes back). */
  retry(): void {
    if (!this.enabled) return;
    this.failedUntil.clear();
    this.queue = this.wanted.filter((url) => !this.ready.has(url));
    void this.pump();
  }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (this.queue.length > 0) {
        const url = this.queue.shift()!;
        if (this.ready.has(url) || !this.wanted.includes(url)) continue;
        try {
          await this.download(url);
          this.ready.add(url);
          this.failedUntil.delete(url);
          this.onChange();
        } catch (error) {
          console.warn('[lobbytv] download failed', url, error);
          if (!navigator.onLine) {
            this.queue.unshift(url); // not the file's fault; try again when the internet is back
            break;
          }
          this.failedUntil.set(url, Date.now() + RETRY_AFTER_MS);
        }
      }
    } finally {
      this.pumping = false;
      this.refreshEstimate();
    }
  }

  private async download(url: string): Promise<void> {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), 15 * 60_000);
    try {
      const response = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: controller?.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const cache = await caches.open(CACHE_NAME);
      await cache.put(url, response);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * A URL the <img>/<video> can use: a local blob: URL for saved files (caller must
   * release it with URL.revokeObjectURL), or the internet address as a fallback.
   */
  async localUrl(url: string): Promise<{ src: string; revoke: () => void }> {
    if (this.enabled && this.ready.has(url)) {
      try {
        const cache = await caches.open(CACHE_NAME);
        const response = await cache.match(url);
        if (response) {
          const blob = await response.blob();
          if (blob.size > 0) {
            const src = URL.createObjectURL(blob);
            return { src, revoke: () => URL.revokeObjectURL(src) };
          }
        }
        this.ready.delete(url); // entry vanished (storage was cleared); download it again
        this.queue.push(url);
        void this.pump();
      } catch (error) {
        console.warn('[lobbytv] could not read saved file', error);
      }
    }
    return { src: url, revoke: () => undefined };
  }

  private refreshEstimate(): void {
    const storage = navigator.storage as StorageManager | undefined;
    if (!storage || !storage.estimate) return;
    storage
      .estimate()
      .then((estimate) => {
        this.storageEstimate = estimate;
      })
      .catch(() => undefined);
  }

  stats(): CacheStats {
    const now = Date.now();
    const mb = (bytes?: number) => (bytes === undefined ? undefined : Math.round(bytes / 1_000_000));
    return {
      cached: this.wanted.filter((url) => this.ready.has(url)).length,
      wanted: this.wanted.length,
      pending: this.queue.length,
      failed: Array.from(this.failedUntil.values()).filter((t) => t > now).length,
      usageMB: mb(this.storageEstimate.usage),
      quotaMB: mb(this.storageEstimate.quota),
    };
  }
}
