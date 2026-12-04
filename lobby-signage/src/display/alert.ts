/* Urgent alert: covers every screen until it is cleared in the admin. */
import { formatTime, zonedNow } from '../shared/time';
import type { Settings } from '../shared/types';
import { fitText, h } from './dom';

const WARNING_ICON =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2 1 21h22L12 2zm0 4.8L19.5 19h-15L12 6.8zM11 10v4h2v-4h-2zm0 6v2h2v-2h-2z"/></svg>';
const INFO_ICON =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>';

export class AlertOverlay {
  readonly root: HTMLElement;
  private readonly label: HTMLElement;
  private readonly message: HTMLElement;
  private readonly meta: HTMLElement;
  private key = '';
  active = false;

  constructor() {
    this.label = h('div', { class: 'label condensed' });
    this.message = h('div', { class: 'message condensed' });
    this.meta = h('div', { class: 'meta' });
    this.root = h(
      'div',
      { class: 'alert hidden', role: 'alert' },
      h('div', { class: 'hazard top' }),
      this.label,
      this.message,
      this.meta,
      h('div', { class: 'hazard bottom' }),
    );
  }

  /** Returns true when the alert is showing. */
  update(settings: Settings, at: number): boolean {
    const on = !!settings.alert_active && !!settings.alert_text.trim();
    const key = JSON.stringify([on, settings.alert_text, settings.alert_style, settings.alert_started_at, settings.facility_name]);
    if (key !== this.key) {
      this.key = key;
      this.root.classList.toggle('hidden', !on);
      this.root.classList.toggle('info', settings.alert_style === 'info');
      if (on) {
        const urgent = settings.alert_style !== 'info';
        this.label.innerHTML = urgent ? WARNING_ICON : INFO_ICON; // fixed icon markup, no user text
        this.label.appendChild(h('span', { class: urgent ? 'pulse' : '', text: urgent ? 'Alert' : 'Notice' }));
        this.message.textContent = settings.alert_text;
        fitText(this.message, 150, 56, 6);
        let posted = '';
        if (settings.alert_started_at) {
          const z = zonedNow(settings.timezone, Date.parse(settings.alert_started_at));
          posted = ` · Posted ${formatTime(z.minutes)}`;
        }
        this.meta.textContent = `${settings.facility_name}${posted}`;
      }
    }
    void at;
    this.active = on;
    return on;
  }
}
