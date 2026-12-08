/* Right-hand column of the dashboard layout: logo, clock, today's schedule, coming up. */
import type { ClockConfig } from '../shared/clock';
import { daySchedule, rowStatuses, type ScheduleRow } from '../shared/schedule';
import {
  addDays,
  clockParts,
  formatDateLong,
  formatTimeRange,
  formatWeekdayShort,
  parseISODate,
  type ZonedNow,
} from '../shared/time';
import type { DisplayPayload, Layout, Settings } from '../shared/types';
import { formatTemp, type WeatherReading } from '../shared/weather';
import { weatherIcon } from './clockbox';
import { clear, h } from './dom';

export class Sidebar {
  readonly root: HTMLElement;
  private readonly logo: HTMLImageElement;
  private readonly name: HTMLElement;
  private readonly tagline: HTMLElement;
  private readonly time: HTMLElement;
  private readonly date: HTMLElement;
  private readonly weather: HTMLElement;
  private readonly clock: HTMLElement;
  private clockKey = '';
  private clockShape = 'truetruefalse';
  private readonly today: HTMLElement;
  private readonly upcoming: HTMLElement;
  private readonly todayHeading: HTMLElement;
  private readonly upcomingHeading: HTMLElement;
  private readonly todaySection: HTMLElement;
  private readonly upcomingSection: HTMLElement;
  /** The frame layout's bar under the slides (today's schedule moves there). */
  readonly bar: HTMLElement;
  private layout: Layout = 'dashboard';
  private scheduleKey = '';

  constructor() {
    this.logo = h('img', { class: 'sb-logo hidden', alt: '' });
    this.name = h('div', { class: 'sb-name condensed' });
    this.tagline = h('div', { class: 'sb-tagline' });
    this.time = h('div', { class: 'sb-time condensed' });
    this.date = h('div', { class: 'sb-date condensed' });
    this.weather = h('div', { class: 'sb-weather condensed' });
    this.clock = h('div', { class: 'sb-clock' }, this.time, this.date, this.weather);
    this.today = h('div', { class: 'sb-list' });
    this.upcoming = h('div', { class: 'sb-list' });
    this.todayHeading = h('div', { class: 'sb-heading condensed', text: "Today's Schedule" });
    this.upcomingHeading = h('div', { class: 'sb-heading condensed', text: 'Coming Up' });
    this.todaySection = h('section', { class: 'sb-section today' }, this.todayHeading, this.today);
    this.upcomingSection = h('section', { class: 'sb-section upcoming' }, this.upcomingHeading, this.upcoming);
    this.root = h(
      'aside',
      { class: 'sidebar' },
      h('div', { class: 'sb-brand' }, this.logo, h('div', { class: 'sb-brand-text' }, this.name, this.tagline)),
      this.clock,
      this.todaySection,
      this.upcomingSection,
    );
    this.bar = h('div', { class: 'info-bar' });
  }

  /** In the frame layout today's schedule sits in the bar under the slides; otherwise in the panel. */
  setLayout(layout: Layout): boolean {
    if (layout === this.layout) return false;
    this.layout = layout;
    if (layout === 'frame') this.bar.appendChild(this.todaySection);
    else this.root.insertBefore(this.todaySection, this.upcomingSection);
    this.scheduleKey = ''; // lists need a fresh fit in their new place
    return true;
  }

  setBrand(settings: Settings, logoSrc: string | null): void {
    this.name.textContent = settings.facility_name || 'Welcome';
    this.tagline.textContent = settings.tagline || '';
    this.tagline.classList.toggle('hidden', !settings.tagline);
    this.todayHeading.textContent = label(settings.today_label, "Today's Schedule");
    this.upcomingHeading.textContent = label(settings.upcoming_label, 'Coming Up');
    if (logoSrc) {
      if (this.logo.getAttribute('src') !== logoSrc) this.logo.src = logoSrc;
      this.logo.classList.remove('hidden');
    } else {
      this.logo.removeAttribute('src');
      this.logo.classList.add('hidden');
    }
  }

  /** The clock part of the panel. Hidden when the box was moved onto the pictures (`inPanel` false). */
  /** Returns true when the clock part changed which lines it shows (so the lists below get a different height). */
  updateClock(now: ZonedNow, cfg: ClockConfig, weather: WeatherReading | null, inPanel: boolean): boolean {
    const showWeather = inPanel && cfg.showWeather && !!weather;
    const showTime = inPanel && cfg.showTime;
    const showDate = inPanel && cfg.showDate;
    const key = JSON.stringify([showTime, showDate, now.date, now.minutes, showWeather ? [weather!.tempF, weather!.icon, weather!.text, cfg.tempUnit] : null]);
    if (key === this.clockKey) return false;
    const shape = `${showTime}${showDate}${showWeather}`;
    const resized = shape !== this.clockShape;
    this.clockShape = shape;
    this.clockKey = key;
    this.clock.classList.toggle('hidden', !showTime && !showDate && !showWeather);
    this.time.classList.toggle('hidden', !showTime);
    this.date.classList.toggle('hidden', !showDate);
    this.weather.classList.toggle('hidden', !showWeather);
    const { time, ampm } = clockParts(now.minutes);
    clear(this.time);
    this.time.append(time, h('small', { text: ampm }));
    this.date.textContent = formatDateLong(now.date);
    clear(this.weather);
    if (showWeather) {
      this.weather.append(
        weatherIcon(weather!.icon, 'sb-weather-icon'),
        h('span', { class: 'sb-weather-temp', text: formatTemp(weather!.tempF, cfg.tempUnit) }),
        h('span', { class: 'sb-weather-text', text: weather!.text }),
      );
    }
    return resized;
  }

  /** Re-draws both lists (cheap; called once a minute and whenever content changes). */
  updateSchedule(payload: DisplayPayload, now: ZonedNow, force = false): void {
    const key = `${payload.version}|${now.date}|${now.minutes}`;
    if (!force && key === this.scheduleKey) return;
    this.scheduleKey = key;
    this.renderToday(payload, now);
    this.renderUpcoming(payload, now);
  }

  private renderToday(payload: DisplayPayload, now: ZonedNow): void {
    clear(this.today);
    const rows = daySchedule(payload.events, payload.itinerary, now.date);
    const statuses = rowStatuses(rows, now.minutes);
    const visible = rows.map((row, i) => ({ row, status: statuses[i] })).filter((r) => r.status !== 'past');
    if (visible.length === 0) {
      this.today.appendChild(
        h('div', { class: 'sb-empty', text: rows.length > 0 ? "That's a wrap for today. See you tomorrow!" : 'No events scheduled today.' }),
      );
      return;
    }
    for (const { row, status } of visible) this.today.appendChild(todayRow(row, status));
    trimToFit(this.today);
  }

  private renderUpcoming(payload: DisplayPayload, now: ZonedNow): void {
    clear(this.upcoming);
    let count = 0;
    for (let i = 1; i <= 7; i++) {
      const date = addDays(now.date, i);
      for (const row of daySchedule(payload.events, payload.itinerary, date)) {
        this.upcoming.appendChild(upcomingRow(row, date));
        count++;
      }
      if (count > 14) break;
    }
    if (count === 0) {
      this.upcoming.appendChild(h('div', { class: 'sb-empty', text: 'Nothing on the calendar this week.' }));
      return;
    }
    trimToFit(this.upcoming);
  }
}

function label(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function todayRow(row: ScheduleRow, status: string): HTMLElement {
  const time = row.allDay
    ? h('div', { class: 'sb-row-time condensed', text: 'ALL DAY' })
    : (() => {
        const { time: t, ampm } = clockParts(row.start!);
        return h('div', { class: 'sb-row-time condensed' }, t, h('small', { text: ampm }));
      })();
  const title = h('div', { class: 'sb-row-title' });
  if (status === 'now') title.appendChild(h('span', { class: 'sb-badge condensed', text: 'NOW' }));
  title.appendChild(document.createTextNode(row.title));
  const sub = [row.location, !row.allDay && row.end !== null ? `until ${formatTimeRange(row.end, null)}` : ''].filter(Boolean).join(' · ');
  return h(
    'div',
    { class: `sb-row ${status}` },
    time,
    h('div', { class: 'sb-row-main' }, title, sub ? h('div', { class: 'sb-row-sub', text: sub }) : null),
  );
}

function upcomingRow(row: ScheduleRow, date: string): HTMLElement {
  const dot = h('div', { class: 'sb-dot' });
  if (row.color) dot.style.background = row.color;
  const when = row.allDay ? 'All day' : formatTimeRange(row.start, row.end);
  return h(
    'div',
    { class: 'sb-row' },
    h(
      'div',
      { class: 'sb-day condensed' },
      h('b', { text: formatWeekdayShort(date).toUpperCase() }),
      h('span', { text: String(parseISODate(date).getUTCDate()) }),
    ),
    dot,
    h(
      'div',
      { class: 'sb-row-main' },
      h('div', { class: 'sb-row-title', text: row.title }),
      h('div', { class: 'sb-row-sub', text: [when, row.location].filter(Boolean).join(' · ') }),
    ),
  );
}

/** Removes rows from the bottom until the list fits, then says how many were hidden. */
function trimToFit(list: HTMLElement): void {
  if (list.scrollHeight <= list.clientHeight + 1) return;
  let hidden = 0;
  const rows = () => list.querySelectorAll('.sb-row');
  while (list.scrollHeight > list.clientHeight + 1 && rows().length > 1) {
    const all = rows();
    all[all.length - 1].remove();
    hidden++;
    const more = list.querySelector('.sb-more') ?? list.appendChild(h('div', { class: 'sb-more' }));
    more.textContent = `+ ${hidden} more`;
  }
}
