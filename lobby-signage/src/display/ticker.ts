/* Scrolling announcements along the bottom. One GPU-friendly CSS animation; only rebuilt when the text changes. */
import type { TickerSpeed } from '../shared/types';
import { clear, h } from './dom';

const PIXELS_PER_SECOND: Record<TickerSpeed, number> = { slow: 70, normal: 110, fast: 160 };

export class Ticker {
  readonly root: HTMLElement;
  private readonly track: HTMLElement;
  private readonly viewport: HTMLElement;
  private key = '';
  private readonly label: HTMLElement;

  constructor() {
    this.track = h('div', { class: 'ticker-track' });
    this.viewport = h('div', { class: 'ticker-viewport' }, this.track);
    this.root = h(
      'div',
      { class: 'ticker' },
      this.viewport,
      h('div', { class: 'ticker-label condensed' }, (this.label = h('span', { text: 'Updates' }))),
    );
  }

  setLabel(text: string | undefined): void {
    const value = (text || '').trim() || 'Updates';
    if (this.label.textContent !== value) this.label.textContent = value;
  }

  update(messages: string[], speed: TickerSpeed): void {
    const key = JSON.stringify([messages, speed]);
    if (key === this.key) return;
    this.key = key;
    clear(this.track);
    if (messages.length === 0) return;

    const label = this.root.querySelector('.ticker-label') as HTMLElement;
    const start = label.offsetWidth + 20;
    const group = () => {
      const row = h('div', { style: 'display:flex;align-items:center' });
      for (const message of messages) row.append(h('span', { text: message }), h('i'));
      return row;
    };

    // Repeat the messages until one copy is at least as wide as the screen, then add a
    // second identical copy: sliding by exactly one copy's width loops seamlessly.
    const half = h('div', { style: `display:flex;align-items:center;padding-left:${start}px` }, group());
    this.track.appendChild(half);
    let guard = 0;
    while (half.offsetWidth < 1920 && guard++ < 20) half.appendChild(group());
    this.track.appendChild(half.cloneNode(true));

    const distance = half.offsetWidth;
    this.track.style.animationDuration = `${Math.max(8, distance / PIXELS_PER_SECOND[speed])}s`;
    // restart the animation from the beginning
    this.track.style.animationName = 'none';
    void this.track.offsetWidth;
    this.track.style.animationName = '';
  }
}
