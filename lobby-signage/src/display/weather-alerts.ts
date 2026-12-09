/*
 * Automatic weather warnings on the TV. Checks the National Weather Service every 3 minutes
 * for the weather place. Warnings get a bar over the pictures; a tornado warning (or anything
 * "Extreme") fills the whole screen until it ends. The urgent alert from the admin still wins.
 * If the internet drops, what the TV already knows stays up until it ends.
 */
import { fetchActiveAlerts } from '../shared/weather';
import { readAlerts, stillActive, untilLabel, type WeatherAlert } from '../shared/weather-alerts';
import type { WeatherAlertMode } from '../shared/types';
import { fitText, h } from './dom';

const CHECK_MS = 3 * 60_000;
const RETRY_MS = 90_000;
const ROTATE_MS = 9_000;

const WARNING_ICON =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2 1 21h22L12 2zm0 4.8L19.5 19h-15L12 6.8zM11 10v4h2v-4h-2zm0 6v2h2v-2h-2z"/></svg>';

export class WeatherAlerts {
  /** The bar over the pictures (warnings, watches). */
  readonly banner: HTMLElement;
  /** The whole-screen warning (tornado warning and the like). */
  readonly takeover: HTMLElement;
  private readonly bannerText = h('div', { class: 'wx-bar-text' });
  private readonly bannerCount = h('div', { class: 'wx-bar-count' });
  private readonly bigEvent = h('div', { class: 'wx-event condensed' });
  private readonly bigAdvice = h('div', { class: 'wx-advice' });
  private readonly bigMeta = h('div', { class: 'wx-meta' });
  private alerts: WeatherAlert[] = [];
  private key = '';
  private timer: ReturnType<typeof setTimeout> | null = null;
  private rotateTimer: ReturnType<typeof setInterval> | null = null;
  private index = 0;
  private drawn = '';
  private timeZone = 'America/Chicago';
  /** True while the whole-screen warning is up. */
  takeoverOn = false;
  /** True while the bar is showing. */
  bannerOn = false;

  constructor(
    private readonly onChange: () => void,
    private readonly now: () => number,
  ) {
    const icon = h('span', { class: 'wx-bar-icon' });
    icon.innerHTML = WARNING_ICON; // fixed markup, no outside text
    this.banner = h('div', { class: 'wx-bar hidden', role: 'status' }, icon, this.bannerText, this.bannerCount);
    const label = h('div', { class: 'wx-label condensed' });
    label.innerHTML = WARNING_ICON;
    label.appendChild(h('span', { text: 'Weather warning' }));
    this.takeover = h(
      'div',
      { class: 'wx-takeover hidden', role: 'alert' },
      h('div', { class: 'hazard top' }),
      label,
      this.bigEvent,
      this.bigAdvice,
      this.bigMeta,
      h('div', { class: 'wx-source', text: 'National Weather Service' }),
      h('div', { class: 'hazard bottom' }),
    );
  }

  /** Call whenever the settings arrive. No place or "off" = nothing to check. */
  configure(lat: number | null, lon: number | null, mode: WeatherAlertMode | undefined, timeZone: string): void {
    this.timeZone = timeZone;
    const m = mode === 'off' || mode === 'all' ? mode : 'warnings';
    const key = lat !== null && lon !== null && m !== 'off' ? `${lat},${lon},${m}` : '';
    if (key === this.key) return;
    this.key = key;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.alerts = [];
    if (key) void this.check();
  }

  private async check(): Promise<void> {
    const key = this.key;
    if (!key) return;
    const [lat, lon, mode] = key.split(',');
    let delay = CHECK_MS;
    try {
      const data = await fetchActiveAlerts(Number(lat), Number(lon));
      if (key !== this.key) return;
      this.alerts = readAlerts(data, mode as WeatherAlertMode, this.now());
      this.onChange();
    } catch (error) {
      console.warn('[lobbytv] could not check for weather warnings; keeping what is known', error);
      delay = RETRY_MS;
    } finally {
      if (key === this.key) this.timer = setTimeout(() => void this.check(), delay);
    }
  }

  /** Draws the bar or the whole-screen warning. Returns true when the whole screen is taken. */
  update(): boolean {
    const now = this.now();
    this.alerts = stillActive(this.alerts, now);
    const big = this.alerts.find((a) => a.level === 'takeover') ?? null;
    const bar = this.alerts.filter((a) => a !== big);
    this.takeoverOn = !!big;
    this.bannerOn = bar.length > 0;

    const key = JSON.stringify([this.alerts, Math.floor(now / 60_000)]);
    if (key !== this.drawn) {
      this.drawn = key;
      this.takeover.classList.toggle('hidden', !big);
      if (big) {
        this.bigEvent.textContent = big.event;
        this.bigAdvice.textContent = big.advice;
        this.bigAdvice.classList.toggle('hidden', !big.advice);
        this.bigMeta.textContent = [untilLabel(big.ends, this.timeZone, now), big.area].filter(Boolean).join(' · ');
        fitText(this.bigEvent, 150, 70, 6);
      }
      this.banner.classList.toggle('hidden', !bar.length);
      if (this.index >= bar.length) this.index = 0;
      this.drawBar(bar);
      if (this.rotateTimer) clearInterval(this.rotateTimer);
      this.rotateTimer = null;
      if (bar.length > 1) {
        this.rotateTimer = setInterval(() => {
          const list = stillActive(this.alerts, this.now()).filter((a) => a.level !== 'takeover');
          if (list.length < 2) return;
          this.index = (this.index + 1) % list.length;
          this.drawBar(list);
        }, ROTATE_MS);
      }
    }
    return this.takeoverOn;
  }

  private drawBar(list: WeatherAlert[]): void {
    const a = list[this.index];
    if (!a) return;
    this.banner.classList.toggle('watch', a.level === 'watch');
    this.bannerText.textContent = '';
    this.bannerText.append(
      h('strong', { class: 'condensed', text: a.event }),
      h('span', { text: [untilLabel(a.ends, this.timeZone, this.now()), a.area].filter(Boolean).join(' · ') }),
    );
    this.bannerCount.textContent = list.length > 1 ? `${this.index + 1}/${list.length}` : '';
    this.bannerText.classList.remove('wx-in');
    void this.bannerText.offsetWidth;
    this.bannerText.classList.add('wx-in');
  }

  describe(): string {
    const top = this.alerts[0];
    return top ? top.event : '';
  }
}
