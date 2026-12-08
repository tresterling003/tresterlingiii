/*
 * The clock, date & weather box that sits on top of the pictures (full-screen layout, or the
 * dashboard layout when it's moved out of the side panel). The front desk picks what it shows,
 * where it goes and how it looks on the Look & Logo page.
 */
import { rgba, type ClockConfig } from '../shared/clock';
import { clockParts, formatDateLong, formatDateShort, type ZonedNow } from '../shared/time';
import type { ClockPosition } from '../shared/types';
import { formatTemp, type WeatherIcon, type WeatherReading } from '../shared/weather';
import { clear, h } from './dom';

/* Simple line icons (24x24, drawn in the text color). Static strings, never user text. */
const SUN = '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>';
const MOON = '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>';
const CLOUD = '<path d="M7 18.5h10.2a4.3 4.3 0 0 0 .5-8.6A6 6 0 0 0 6.2 11 3.8 3.8 0 0 0 7 18.5z"/>';
const ICONS: Record<WeatherIcon, string> = {
  sun: SUN,
  moon: MOON,
  'partly-day':
    '<path d="M9 3.2v1.6M3.2 9h1.6M5 5l1.1 1.1M13 5l-1.1 1.1"/><path d="M5.6 11.6A3.6 3.6 0 0 1 12.4 7.6"/><path d="M8.5 20h9.3a3.7 3.7 0 0 0 .4-7.4 5.2 5.2 0 0 0-9.9 1A3.3 3.3 0 0 0 8.5 20z"/>',
  'partly-night':
    '<path d="M12.2 7.4A5 5 0 0 1 5.6 3.2a5 5 0 1 0 6.6 6.6"/><path d="M8.5 20h9.3a3.7 3.7 0 0 0 .4-7.4 5.2 5.2 0 0 0-9.9 1A3.3 3.3 0 0 0 8.5 20z"/>',
  cloud: CLOUD,
  rain: '<path d="M7 15.5h10.2a4.3 4.3 0 0 0 .5-8.6A6 6 0 0 0 6.2 8 3.8 3.8 0 0 0 7 15.5z"/><path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/>',
  storm: '<path d="M7 15h10.2a4.3 4.3 0 0 0 .5-8.6A6 6 0 0 0 6.2 7.5 3.8 3.8 0 0 0 7 15z"/><path d="M12.5 15.5l-2 3.5h3l-2 3.2"/>',
  snow: '<path d="M7 15h10.2a4.3 4.3 0 0 0 .5-8.6A6 6 0 0 0 6.2 7.5 3.8 3.8 0 0 0 7 15z"/><path d="M8 18.5h.01M12 18.5h.01M16 18.5h.01M10 21h.01M14 21h.01"/>',
  fog: '<path d="M7 12.5h10.2a4.3 4.3 0 0 0 .5-8.6A6 6 0 0 0 6.2 5 3.8 3.8 0 0 0 7 12.5z"/><path d="M4 16h16M6 19.5h12"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>',
};

export function weatherIcon(icon: WeatherIcon, className: string): HTMLElement {
  const span = h('span', { class: className });
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[icon]}</svg>`;
  return span;
}

export class ClockBox {
  readonly root: HTMLElement;
  private readonly time: HTMLElement;
  private readonly date: HTMLElement;
  private readonly weather: HTMLElement;
  private drawn = '';

  constructor() {
    this.time = h('div', { class: 'cb-item cb-time' });
    this.date = h('div', { class: 'cb-item cb-date' });
    this.weather = h('div', { class: 'cb-item cb-weather' });
    this.root = h('div', { class: 'clock-box condensed hidden' }, this.time, this.date, this.weather);
  }

  /**
   * Shows the box at `position` (or hides it with null) and fills it in.
   * Cheap to call every minute: it only touches the page when something changed.
   */
  update(position: ClockPosition | null, cfg: ClockConfig, now: ZonedNow, weather: WeatherReading | null): void {
    const showWeather = cfg.showWeather && !!weather;
    const visible = position !== null && position !== 'panel' && (cfg.showTime || cfg.showDate || showWeather);
    const key = JSON.stringify([visible, position, cfg, now.date, now.minutes, showWeather ? [weather!.tempF, weather!.icon, weather!.text] : null]);
    if (key === this.drawn) return;
    this.drawn = key;
    this.root.classList.toggle('hidden', !visible);
    if (!visible) return;

    const solid = cfg.bgOpacity > 0;
    this.root.className = [
      'clock-box condensed',
      `at-${position}`,
      `size-${cfg.size}`,
      `arr-${cfg.arrangement}`,
      `shape-${cfg.shape}`,
      solid ? '' : 'no-bg',
    ]
      .filter(Boolean)
      .join(' ');
    this.root.style.backgroundColor = solid ? rgba(cfg.bgColor, cfg.bgOpacity) : 'transparent';
    this.root.style.color = cfg.textColor;

    this.time.classList.toggle('hidden', !cfg.showTime);
    if (cfg.showTime) {
      const { time, ampm } = clockParts(now.minutes);
      clear(this.time);
      this.time.append(time, h('small', { text: ampm }));
    }

    this.date.classList.toggle('hidden', !cfg.showDate);
    if (cfg.showDate) this.date.textContent = cfg.arrangement === 'stack' ? formatDateLong(now.date) : formatDateShort(now.date);

    this.weather.classList.toggle('hidden', !showWeather);
    clear(this.weather);
    if (showWeather) {
      this.weather.append(weatherIcon(weather!.icon, 'cb-icon'), h('span', { class: 'cb-temp', text: formatTemp(weather!.tempF, cfg.tempUnit) }));
      if (cfg.arrangement === 'stack' && weather!.text) this.weather.appendChild(h('span', { class: 'cb-text', text: weather!.text }));
    }
  }
}
