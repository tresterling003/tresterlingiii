/*
 * /tv/?slide=1 : the admin's live preview of one slide while it is being edited.
 * The admin page sends the slide (and the look settings) with postMessage; nothing is
 * saved and nothing is fetched except pictures. Only messages from this site are used.
 */
import { pictureArea } from '../shared/clock';
import { publicFileUrl } from '../shared/env';
import { zonedNow } from '../shared/time';
import type { DisplayPayload, Layout, PayloadEvent, PayloadItem, Settings } from '../shared/types';
import { applyBrand } from './brand';
import { h } from './dom';
import { prepareSlide, type FileSource, type PreparedSlide } from './slides';

interface SlideMessage {
  type: 'lobbytv:slide';
  settings: Settings;
  item: PayloadItem;
  layout?: Layout;
  events?: PayloadEvent[];
  itinerary?: DisplayPayload['itinerary'];
}

const direct: FileSource = {
  isReady: () => true,
  localUrl: async (url: string) => ({ src: url, revoke: () => undefined }),
};

export function startSlidePreview(stage: HTMLElement): void {
  let current: PreparedSlide | null = null;
  let token = 0;
  let pending: SlideMessage | null = null;
  let busy = false;
  const layers = [h('div', { class: 'slide-layer still' }), h('div', { class: 'slide-layer still' })];
  let front = 0;
  stage.append(layers[0], layers[1]);

  const fit = (width: number, height: number) => {
    stage.style.width = `${width}px`;
    stage.style.height = `${height}px`;
    const scale = Math.min(window.innerWidth / width, window.innerHeight / height);
    stage.style.transform = `translate(${(window.innerWidth - width * scale) / 2}px, ${(window.innerHeight - height * scale) / 2}px) scale(${scale})`;
  };

  const render = async (msg: SlideMessage) => {
    const my = ++token;
    const layout: Layout = msg.layout === 'fullscreen' || msg.layout === 'frame' ? msg.layout : 'dashboard';
    const area = pictureArea(layout, false);
    fit(area.width, area.height);
    stage.className = `stage layout-${layout}`;
    applyBrand(stage, msg.settings);
    const payload: DisplayPayload = {
      found: true,
      version: 0,
      generated_at: new Date().toISOString(),
      screen: { id: 'preview', name: 'Preview', code: '000000', layout, show_ticker: false, reload_requested_at: null },
      settings: msg.settings,
      items: [msg.item],
      events: msg.events ?? [],
      itinerary: msg.itinerary ?? [],
      announcements: [],
    };
    const back = 1 - front;
    try {
      const slide = await prepareSlide(
        msg.item,
        {
          payload,
          now: zonedNow(msg.settings.timezone || 'America/Chicago'),
          cache: direct,
          logoSrc: msg.settings.logo_path ? publicFileUrl(msg.settings.logo_path) : null,
          areaWidth: area.width,
          areaHeight: area.height,
        },
        layers[back],
      );
      if (my !== token) {
        slide.dispose();
        return;
      }
      layers[back].className = 'slide-layer current visible still';
      layers[front].className = 'slide-layer still';
      current?.dispose();
      current = slide;
      slide.start();
      front = back;
    } catch (error) {
      console.warn('[lobbytv] preview could not draw the slide', error);
    }
  };

  const pump = async () => {
    if (busy) return;
    busy = true;
    while (pending) {
      const next = pending;
      pending = null;
      await render(next);
    }
    busy = false;
  };

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data as SlideMessage | null;
    if (!data || data.type !== 'lobbytv:slide' || !data.item || !data.settings) return;
    pending = data;
    void pump();
  });
  window.addEventListener('resize', () => {
    const w = parseFloat(stage.style.width) || 1920;
    const ht = parseFloat(stage.style.height) || 1080;
    fit(w, ht);
  });
  if (window.parent !== window) window.parent.postMessage({ type: 'lobbytv:slide-ready' }, window.location.origin);
}
