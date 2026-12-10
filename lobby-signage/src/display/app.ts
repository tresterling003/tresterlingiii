/*
 * The TV page controller.
 *
 * Start-up:  show the last saved content immediately (works with no internet), then
 *            fetch the latest from Supabase.
 * Updates:   Realtime tells the TV the moment something changes; a tiny check-in every
 *            minute is the fallback (and tells the admin the TV is online).
 * Offline:   keeps looping what it has; files play from the TV's own storage; a small
 *            "Offline" tag appears in the corner after 2 minutes; everything resyncs
 *            when the internet comes back.
 * Upkeep:    reloads itself once a night (3:00-3:30 AM facility time) and after new
 *            app versions, but only when it can safely come back.
 * Power:     outside the TV power hours the screen goes dark, and the Fire TV app (if
 *            this page runs in it) lets the stick sleep, which turns the TV off too.
 */

/** The Fire TV app's bridge (only there when the page runs inside the app). */
interface LobbyTVAppBridge {
  power?(on: boolean, wakeAtMs: string): void;
}
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { clockConfig, effectivePosition, pictureArea } from '../shared/clock';
import { textSlideReady } from '../shared/design';
import { APP_VERSION, SUPABASE_KEY, SUPABASE_URL, publicFileUrl } from '../shared/env';
import { powerState, type PowerState } from '../shared/power';
import { isActiveOn } from '../shared/schedule';
import { browserTimeZone, zonedNow, type ZonedNow } from '../shared/time';
import type { DisplayPayload, DisplayPayloadResult, Layout, PayloadItem, Settings, TransitionSpeed } from '../shared/types';
import { AlertOverlay } from './alert';
import { applyBrand } from './brand';
import { ClockBox } from './clockbox';
import { h, withTimeout } from './dom';
import { MediaCache } from './media-cache';
import { Player, type ShownTransition } from './player';
import { ScoreOverlay } from './scoreboard';
import { Sidebar } from './sidebar';
import { backgroundUrl, hasScheduleContent, mediaUrl, type RenderContext } from './slides';
import { Ticker } from './ticker';
import { WeatherAlerts } from './weather-alerts';
import { WeatherFeed } from './weather-feed';

const PING_EVERY_MS = 60_000;
const SAFETY_REFRESH_MS = 15 * 60_000;
const SHOW_OFFLINE_AFTER_MS = 2 * 60_000;

const storageKey = (code: string) => `lobbytv.payload.${code}`;

const TRANSITION_MS: Record<TransitionSpeed, number> = { slow: 1400, normal: 900, fast: 500 };
const MIXED: ShownTransition[] = ['fade', 'push', 'rise', 'zoom', 'sweep'];

export function layoutOf(value: unknown): Layout {
  return value === 'fullscreen' || value === 'frame' ? value : 'dashboard';
}

export class DisplayApp {
  private readonly stage: HTMLElement;
  private readonly mediaArea: HTMLElement;
  private readonly clockBox = new ClockBox();
  private readonly weather: WeatherFeed;
  private readonly notice: HTMLElement;
  private readonly netStatus: HTMLElement;
  private readonly powerCover: HTMLElement;
  private readonly sidebar = new Sidebar();
  private readonly ticker = new Ticker();
  private readonly alert = new AlertOverlay();
  private readonly score = new ScoreOverlay();
  private readonly wx: WeatherAlerts;
  private readonly cache: MediaCache;
  private readonly player: Player;
  private client: SupabaseClient | null = null;

  private payload: DisplayPayload | null = null;
  private raw: DisplayPayload | null = null;
  /** Admin preview only: unsaved branding changes to show before they are saved. */
  private draft: { settings?: Partial<Settings>; layout?: Layout } | null = null;
  private hasFresh = false;
  private notFound = false;
  private logo: { url: string; src: string; revoke: () => void } | null = null;
  private areaWidth = 1920;
  private areaHeight = 1080;
  private clockOffset = 0;
  private offlineSince: number | null = null;
  private refreshing = false;
  private refreshQueued = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = 15_000;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private seenReloadRequest: string | null | undefined = undefined;
  private readonly startedAt = Date.now();
  private lastMinuteKey = '';
  private reloading = false;
  /** The slideshow waits while the alert or the big scoreboard covers it, or the TV is off. */
  private held = false;
  private power: PowerState = { on: true, reason: 'always', until: null };
  private powerTold = '';

  constructor(
    private readonly code: string,
    private readonly preview: boolean,
    stage: HTMLElement,
  ) {
    this.stage = stage;
    this.mediaArea = h('div', { class: 'media-area' });
    this.wx = new WeatherAlerts(() => this.refreshOverlays(), () => this.now());
    this.mediaArea.append(this.clockBox.root, this.wx.banner, this.score.bug, this.score.full);
    this.weather = new WeatherFeed(() => this.updateClocks(), !preview);
    this.notice = h('div', { class: 'notice hidden' });
    this.netStatus = h('div', { class: 'net-status hidden', text: 'Offline – showing saved content' });
    this.powerCover = h('div', { class: 'power-off hidden' });
    stage.append(
      this.mediaArea,
      this.sidebar.root,
      this.sidebar.bar,
      this.ticker.root,
      this.wx.takeover,
      this.alert.root,
      this.notice,
      this.netStatus,
      this.powerCover,
    );

    this.cache = new MediaCache(!preview);
    this.player = new Player(this.mediaArea, {
      context: () => this.renderContext(),
      eligible: (item, ctx) => this.isEligible(item, ctx),
      markBroken: (item) => {
        const url = mediaUrl(item);
        if (url) this.cache.markBroken(url);
      },
      transition: () => this.pickTransition(),
    });
  }

  /* ------------------------------------------------------------------ start */

  async start(): Promise<void> {
    const cached = this.preview ? null : this.loadSaved();
    if (cached) this.apply(cached, false);
    else this.showNotice('connecting');

    await this.cache.init(() => this.onFileSaved());
    if (cached) {
      this.syncFiles(false);
      this.player.poke(); // saved files are known now
    }

    try {
      this.client = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 2 } },
      });
    } catch (error) {
      console.error('[lobbytv] could not start the Supabase client', error);
    }

    await this.refresh();
    this.subscribe();
    if (!this.preview) {
      setTimeout(() => void this.ping(), 3_000);
      this.registerServiceWorker();
      this.keepAwake();
      // Back from sleep (the Fire TV app woke the stick): check the power hours and the content now.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        this.powerTold = '';
        this.refreshOverlays();
        void this.refresh();
      });
    }
    setInterval(() => void this.refresh(), SAFETY_REFRESH_MS);
    this.scheduleMinuteTick();
    setInterval(() => this.cache.retry(), 10 * 60_000);

    window.addEventListener('online', () => {
      void this.refresh();
      this.cache.retry();
    });

    if (this.preview) {
      window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin) return;
        const data = event.data as { type?: string; settings?: Partial<Settings>; layout?: Layout } | null;
        if (!data || data.type !== 'lobbytv:draft') return;
        this.draft = { settings: data.settings, layout: data.layout };
        if (this.raw) this.apply(this.raw, false);
      });
    }
  }

  private lastMixed: ShownTransition | null = null;

  private pickTransition(): { name: ShownTransition; ms: number } {
    const s = this.payload?.settings;
    const speed = s && TRANSITION_MS[s.transition_speed] ? s.transition_speed : 'normal';
    let name = (s?.transition || 'fade') as ShownTransition | 'mix';
    if (name === 'mix') {
      const choices = MIXED.filter((t) => t !== this.lastMixed);
      name = choices[Math.floor(Math.random() * choices.length)];
      this.lastMixed = name;
    }
    // The sweep needs a little longer to look right.
    const ms = TRANSITION_MS[speed] * (name === 'sweep' ? 1.3 : 1);
    return { name, ms };
  }

  private withDraft(payload: DisplayPayload): DisplayPayload {
    if (!this.draft) return payload;
    return {
      ...payload,
      settings: { ...payload.settings, ...(this.draft.settings ?? {}) },
      screen: { ...payload.screen, layout: this.draft.layout ?? payload.screen.layout },
    };
  }

  /* ------------------------------------------------------------- data in */

  private loadSaved(): DisplayPayload | null {
    try {
      const raw = localStorage.getItem(storageKey(this.code));
      const value = raw ? (JSON.parse(raw) as DisplayPayload) : null;
      return value && value.found ? value : null;
    } catch {
      return null;
    }
  }

  private save(payload: DisplayPayload): void {
    try {
      localStorage.setItem(storageKey(this.code), JSON.stringify(payload));
    } catch (error) {
      console.warn('[lobbytv] could not save content for offline use', error);
    }
  }

  /** Fetch everything this screen shows. Safe to call often; calls are merged. */
  async refresh(): Promise<void> {
    if (!this.client) return;
    if (this.refreshing) {
      this.refreshQueued = true;
      return;
    }
    this.refreshing = true;
    try {
      const request = this.client.rpc('display_payload', { p_code: this.code });
      const { data, error } = await withTimeout(Promise.resolve(request), 20_000, 'server did not answer');
      if (error) throw error;
      this.markOnline();
      this.retryDelay = 15_000;
      const result = data as DisplayPayloadResult | null;
      if (!result || result.found === false) {
        this.notFound = true;
        this.showNotice('not-found');
        this.player.pause();
        return;
      }
      if (this.notFound) {
        this.notFound = false;
        this.player.resume();
      }
      this.apply(result, true);
    } catch (error) {
      console.warn('[lobbytv] could not reach the server; keeping what is on screen', error);
      this.markOffline();
      if (!this.payload) this.showNotice('offline');
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => void this.refresh(), this.retryDelay);
      this.retryDelay = Math.min(this.retryDelay * 2, 120_000);
    } finally {
      this.refreshing = false;
      if (this.refreshQueued) {
        this.refreshQueued = false;
        void this.refresh();
      }
    }
  }

  private refreshSoon(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => void this.refresh(), 400);
  }

  /** Realtime: the server announces every change, so the TV updates within a second or two. */
  private subscribe(): void {
    if (!this.client) return;
    try {
      this.client
        .channel(`lobbytv-${this.code}-${Math.random().toString(36).slice(2, 8)}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'content_version' }, (message) => {
          const version = Number((message.new as { version?: number } | undefined)?.version);
          if (!this.payload || version !== Number(this.payload.version)) this.refreshSoon();
        })
        .subscribe((status) => {
          // After a reconnect, catch up on anything missed while disconnected.
          if (status === 'SUBSCRIBED' && this.hasFresh) void this.ping();
        });
    } catch (error) {
      console.warn('[lobbytv] live updates unavailable; using the 1-minute check instead', error);
    }
  }

  /** Check-in: tells the admin this TV is alive, and fetches content if the version changed. */
  private async ping(): Promise<void> {
    if (!this.client) return;
    if (!this.preview) setTimeout(() => void this.ping(), PING_EVERY_MS + Math.round(Math.random() * 5_000));
    try {
      const sentAt = Date.now();
      const request = this.client.rpc('display_ping', { p_code: this.code, p_info: this.report() });
      const { data, error } = await withTimeout(Promise.resolve(request), 15_000, 'check-in timed out');
      if (error) throw error;
      const answer = data as { found: boolean; version?: number; server_time?: string };
      this.markOnline();
      if (answer.server_time) {
        // If the TV's own clock is badly wrong, follow the server's clock instead.
        const offset = Date.parse(answer.server_time) - (sentAt + Date.now()) / 2;
        this.clockOffset = Math.abs(offset) > 90_000 ? offset : 0;
      }
      if (!answer.found || Number(answer.version) !== Number(this.payload?.version)) void this.refresh();
    } catch {
      this.markOffline();
    }
  }

  private report(): Record<string, unknown> {
    const shell = /LobbyTV\/([\d.]+)/.exec(navigator.userAgent);
    const stats = this.cache.stats();
    return {
      app: APP_VERSION,
      shell: shell ? `Fire TV app ${shell[1]}` : 'Web browser',
      screen: `${window.innerWidth}x${window.innerHeight}@${Math.round((window.devicePixelRatio || 1) * 100) / 100}`,
      power: this.power.on ? 'on' : 'off',
      showing: !this.power.on
        ? 'Nothing (TV power hours: off)'
        : this.alert.active
        ? 'Urgent alert'
        : this.wx.takeoverOn
          ? this.wx.describe()
          : this.score.fullOn
            ? 'Live score'
            : this.player.describe(),
      weather_alert: this.wx.describe() || null,
      files: `${stats.cached}/${stats.wanted}`,
      storage_mb: stats.usageMB,
      failed: stats.failed,
      version: this.payload?.version ?? null,
      up_min: Math.round((Date.now() - this.startedAt) / 60_000),
      ua: navigator.userAgent.slice(0, 180),
    };
  }

  /* ------------------------------------------------------------ data out */

  private apply(raw: DisplayPayload, fresh: boolean): void {
    this.raw = raw;
    const payload = this.withDraft(raw);
    this.payload = payload;
    if (fresh) {
      this.hasFresh = true;
      if (!this.preview) this.save(raw);
      this.checkReloadRequest(payload);
    } else if (this.seenReloadRequest === undefined) {
      this.seenReloadRequest = payload.screen.reload_requested_at;
    }

    applyBrand(this.stage, payload.settings);
    this.updateLayout();
    this.updateLogo();
    this.updateMinuteStuff(true);
    this.hideNotice();

    const hold = this.updateOverlays();
    if (hold) this.player.pause();
    this.player.setItems(payload.items);
    if (!hold) this.player.resume();
    this.syncFiles(fresh);
  }

  /** The urgent alert and the live score. Returns true when one of them covers the slides. */
  private updateOverlays(): boolean {
    if (!this.payload) return false;
    const alertOn = this.alert.update(this.payload.settings, this.now());
    const cfg = clockConfig(this.payload.settings);
    const clockAt = effectivePosition(cfg, layoutOf(this.payload.screen.layout));
    const clockAtTop = clockAt !== 'panel' && clockAt.indexOf('top') === 0 && (cfg.showTime || cfg.showDate || cfg.showWeather);
    const scoreFull = this.score.update(this.payload.score, this.now(), clockAtTop);
    const weatherFull = this.wx.update();
    this.stage.classList.toggle('has-wx', this.wx.bannerOn);
    const powerOff = this.updatePower();
    this.held = alertOn || weatherFull || scoreFull || powerOff;
    return this.held;
  }

  /** TV power hours: a dark screen outside the usual times. Returns true while off. */
  private updatePower(): boolean {
    if (!this.payload || this.preview) return false;
    const state = powerState(this.payload.settings, this.payload.score ?? null, this.now());
    this.power = state;
    this.powerCover.classList.toggle('hidden', state.on);
    // The Fire TV app lets the stick sleep while off (the TV goes off with it over HDMI-CEC)
    // and wakes it at the "on" time, by its own clock: so the time is sent in the stick's time.
    const wakeAt = state.on || state.until === null ? 0 : state.until - this.clockOffset;
    const told = `${state.on} ${wakeAt}`;
    const app = (window as Window & { LobbyTVApp?: LobbyTVAppBridge }).LobbyTVApp;
    if (told !== this.powerTold && app && typeof app.power === 'function') {
      this.powerTold = told;
      try {
        app.power(state.on, String(wakeAt));
      } catch (error) {
        console.warn('[lobbytv] could not tell the Fire TV app about the power hours', error);
      }
    }
    return !state.on;
  }

  /** Something changed on its own (a weather warning came or went, a score went stale). */
  private refreshOverlays(): void {
    if (!this.payload) return;
    const wasHeld = this.held;
    const hold = this.updateOverlays();
    if (hold && !wasHeld) this.player.pause();
    else if (!hold && wasHeld && !this.notFound) this.player.resume();
  }

  private updateLayout(): void {
    if (!this.payload) return;
    const z = this.zoned();
    const messages = this.tickerMessages(z);
    const layout = layoutOf(this.payload.screen.layout);
    const showTicker = this.payload.screen.show_ticker && messages.length > 0;
    const s = this.payload.settings;
    const cfg = clockConfig(s);
    this.stage.className = [
      'stage',
      `layout-${layout}`,
      showTicker ? 'has-ticker' : '',
      layout !== 'fullscreen' && cfg.panelSide === 'left' ? 'panel-left' : '',
      `clock-${effectivePosition(cfg, layout)}`,
      `panel-${s.panel_style || 'classic'}`,
      `hs-${s.heading_style || 'slash'}`,
      this.wx.bannerOn ? 'has-wx' : '',
    ]
      .filter(Boolean)
      .join(' ');
    if (this.sidebar.setLayout(layout)) this.sidebar.updateSchedule(this.payload, z, true);
    this.ticker.setLabel(s.ticker_label);
    const area = pictureArea(layout, showTicker);
    this.areaWidth = area.width;
    this.areaHeight = area.height;
    this.weather.configure(cfg.showWeather ? cfg.weatherLat : null, cfg.showWeather ? cfg.weatherLon : null);
    this.wx.configure(cfg.weatherLat, cfg.weatherLon, s.weather_alerts, s.timezone || browserTimeZone());
    this.ticker.update(showTicker ? messages : [], this.payload.settings.ticker_speed || 'normal');
  }

  private tickerMessages(z: ZonedNow): string[] {
    return (this.payload?.announcements ?? []).filter((a) => isActiveOn(a, z.date)).map((a) => a.text);
  }

  private updateLogo(): void {
    const path = this.payload?.settings.logo_path;
    const url = path ? publicFileUrl(path) : null;
    if (!url) {
      this.logo?.revoke();
      this.logo = null;
      this.sidebar.setBrand(this.payload!.settings, null);
      return;
    }
    if (this.logo && this.logo.url === url) {
      this.sidebar.setBrand(this.payload!.settings, this.logo.src);
      return;
    }
    this.sidebar.setBrand(this.payload!.settings, this.cache.isReady(url) ? null : url);
    void this.cache.localUrl(url).then((local) => {
      if (this.payload?.settings.logo_path !== path) {
        local.revoke();
        return;
      }
      this.logo?.revoke();
      this.logo = { url, ...local };
      this.sidebar.setBrand(this.payload!.settings, local.src);
    });
  }

  private syncFiles(prune: boolean): void {
    if (!this.payload) return;
    const urls: string[] = [];
    // Download in playlist order, current slides first.
    for (const item of this.payload.items) {
      const url = mediaUrl(item) ?? backgroundUrl(item);
      if (url) urls.push(url);
    }
    if (this.payload.settings.logo_path) urls.push(publicFileUrl(this.payload.settings.logo_path));
    void this.cache.sync(urls, prune);
  }

  private onFileSaved(): void {
    this.player.poke();
    const logoUrl = this.payload?.settings.logo_path ? publicFileUrl(this.payload.settings.logo_path) : null;
    if (logoUrl && this.logo && this.logo.url === logoUrl && this.logo.src === logoUrl) {
      this.logo = null; // switch the logo over to the saved copy
      this.updateLogo();
    }
  }

  /* -------------------------------------------------------------- slides */

  private renderContext(): RenderContext | null {
    if (!this.payload) return null;
    return {
      payload: this.payload,
      now: this.zoned(),
      cache: this.cache,
      logoSrc: this.logo?.src ?? null,
      areaWidth: this.areaWidth,
      areaHeight: this.areaHeight,
    };
  }

  private isEligible(item: PayloadItem, ctx: RenderContext): boolean {
    if (!isActiveOn(item, ctx.now.date)) return false;
    if (item.kind === 'media') {
      const url = mediaUrl(item);
      return !!url && this.cache.isReady(url) && !this.cache.hasFailedRecently(url);
    }
    if (item.kind === 'schedule') return hasScheduleContent(ctx.payload, ctx.now);
    return textSlideReady(item, ctx.now.date);
  }

  /* ------------------------------------------------------- clock & upkeep */

  private now(): number {
    return Date.now() + this.clockOffset;
  }

  private zoned(): ZonedNow {
    return zonedNow(this.payload?.settings.timezone || browserTimeZone(), this.now());
  }

  private scheduleMinuteTick(): void {
    const now = this.now();
    const delay = 60_000 - (now % 60_000) + 50;
    setTimeout(() => {
      this.updateMinuteStuff(false);
      this.scheduleMinuteTick();
    }, delay);
  }

  private updateMinuteStuff(force: boolean): void {
    if (!this.payload) return;
    const z = this.zoned();
    const key = `${z.date} ${z.minutes}`;
    const dateChanged = this.lastMinuteKey.slice(0, 10) !== z.date;
    if (!force && key === this.lastMinuteKey) return;
    this.lastMinuteKey = key;

    this.updateClocks(z);
    this.sidebar.updateSchedule(this.payload, z, force);
    if (dateChanged && !force) {
      this.updateLayout(); // ticker messages with start/end dates
      this.player.poke();
    }
    this.updateNetStatus();
    if (!force) {
      // A live score nobody has touched for hours, or a weather warning that ended, goes away on its own.
      this.refreshOverlays();
      this.maybeDailyReload(z);
    }
  }

  /** The clock, date & weather: in the side panel or in the box on top of the pictures. */
  private updateClocks(z: ZonedNow = this.zoned()): void {
    if (!this.payload) return;
    const layout = layoutOf(this.payload.screen.layout);
    const cfg = clockConfig(this.payload.settings);
    const position = effectivePosition(cfg, layout);
    const weather = this.weather.current();
    this.clockBox.update(position, cfg, z, weather);
    const resized = this.sidebar.updateClock(z, cfg, weather, layout !== 'fullscreen' && position === 'panel');
    // The schedule lists get more or less room when the clock part of the panel appears, goes or changes.
    if (resized) this.sidebar.updateSchedule(this.payload, z, true);
  }

  private maybeDailyReload(z: ZonedNow): void {
    if (this.preview) return;
    let hash = 0;
    for (const ch of this.code) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
    const minuteOfNight = 180 + (hash % 30); // between 3:00 and 3:29 AM
    if (z.minutes === minuteOfNight && Date.now() - this.startedAt > 60 * 60_000) this.safeReload('nightly refresh');
  }

  private checkReloadRequest(payload: DisplayPayload): void {
    const requested = payload.screen.reload_requested_at;
    if (this.seenReloadRequest === undefined) {
      this.seenReloadRequest = requested;
      return;
    }
    if (requested && requested !== this.seenReloadRequest) {
      this.seenReloadRequest = requested;
      this.safeReload('restart requested from the admin');
    }
  }

  /** Reload only if the page is sure to come back (saved app, or internet available). */
  private safeReload(reason: string): void {
    if (this.preview || this.reloading) return;
    const offlineReady = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
    if (!offlineReady && !navigator.onLine) return;
    this.reloading = true;
    console.info(`[lobbytv] reloading: ${reason}`);
    setTimeout(() => window.location.reload(), 500);
  }

  private markOnline(): void {
    const wasOffline = this.offlineSince !== null;
    this.offlineSince = null;
    if (wasOffline) {
      this.cache.retry();
      this.updateNetStatus();
    }
  }

  private markOffline(): void {
    if (this.offlineSince === null) this.offlineSince = Date.now();
    this.updateNetStatus();
  }

  private updateNetStatus(): void {
    const show = !this.preview && this.offlineSince !== null && Date.now() - this.offlineSince > SHOW_OFFLINE_AFTER_MS;
    this.netStatus.classList.toggle('hidden', !show);
  }

  private registerServiceWorker(): void {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker
      .register('/tv/sw.js', { scope: '/tv/' })
      .then((registration) => {
        setInterval(() => registration.update().catch(() => undefined), 6 * 60 * 60_000);
      })
      .catch((error) => console.warn('[lobbytv] offline support unavailable', error));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // A new version of the TV page was installed: switch to it.
      if (hadController) this.safeReload('new version installed');
    });
  }

  private keepAwake(): void {
    const wakeLock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<unknown> } }).wakeLock;
    if (!wakeLock) return;
    const request = () => wakeLock.request('screen').catch(() => undefined);
    void request();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void request();
    });
  }

  /* -------------------------------------------------------------- notices */

  private showNotice(kind: 'connecting' | 'offline' | 'not-found'): void {
    const name = this.payload?.settings.facility_name;
    const n = this.notice;
    n.textContent = '';
    if (kind === 'not-found') {
      const inApp = /LobbyTV\//.test(navigator.userAgent);
      n.append(
        h('h1', { class: 'condensed', text: 'Almost ready!' }),
        h('p', { text: 'No TV in Lobby TV has this code:' }),
        h('div', { class: 'code condensed', text: this.code }),
        h('p', {
          text: 'On your phone or computer, open Lobby TV, tap "TVs" and look up the code for this TV (or add the TV to get one).',
        }),
        h('p', {
          text: inApp
            ? 'Then hold OK on the remote for 2 seconds and choose "Change TV code".'
            : 'Then put that code at the end of this page’s address.',
        }),
      );
    } else if (kind === 'offline') {
      n.append(
        h('h1', { class: 'condensed', text: 'Waiting for the internet' }),
        h('p', { text: 'This TV will start on its own as soon as it can connect.' }),
        h('div', { class: 'spinner' }),
        h('p', { text: `Screen code ${this.code}` }),
      );
    } else {
      n.append(
        h('h1', { class: 'condensed', text: name || 'Lobby TV' }),
        h('p', { text: 'Getting the latest schedule…' }),
        h('div', { class: 'spinner' }),
      );
    }
    n.classList.remove('hidden');
  }

  private hideNotice(): void {
    if (!this.notFound) this.notice.classList.add('hidden');
  }
}
