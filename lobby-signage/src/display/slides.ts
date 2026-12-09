/* Builds what goes on screen for each kind of slide. */
import { fillsArea } from '../shared/clock';
import { readDesign, templateInfo } from '../shared/design';
import { headingFont } from '../shared/fonts';
import { iconMarkup } from '../shared/icons';
import { publicFileUrl } from '../shared/env';
import { daySchedule, rowStatuses, type ScheduleRow } from '../shared/schedule';
import { addDays, formatMonthDay, formatTimeRange, relativeDayLabel, type ZonedNow } from '../shared/time';
import type { DisplayPayload, PayloadItem } from '../shared/types';
import { alpha, brandColors, contrast, fontsReady, LIGHT_BG, mix, textOn } from './brand';
import { fitText, h, withTimeout } from './dom';
import { buildLayers, type BuiltLayers } from './layers';
import { buildTextSlide } from './text-slide';

/** Where slides get their files: the TV's own saved copies (or, in the admin preview, straight from the web). */
export interface FileSource {
  isReady(url: string): boolean;
  localUrl(url: string): Promise<{ src: string; revoke: () => void }>;
}

export interface RenderContext {
  payload: DisplayPayload;
  now: ZonedNow;
  cache: FileSource;
  logoSrc: string | null;
  areaWidth: number;
  areaHeight: number;
}

export interface PreparedSlide {
  key: string;
  el: HTMLElement;
  video: HTMLVideoElement | null;
  /** How long to show it; null = until the video ends. */
  durationMs: number | null;
  /** leadMs: how long the slide transition takes, so text animations begin as it lands. */
  start(leadMs?: number): void;
  dispose(): void;
}

const IDLE_KEY = '__idle__';

export function isIdle(slide: PreparedSlide | null): boolean {
  return !!slide && slide.key === IDLE_KEY;
}

export function mediaUrl(item: PayloadItem): string | null {
  return item.kind === 'media' && item.media ? publicFileUrl(item.media.path) : null;
}

/** A text slide's background picture, when it uses one. */
export function backgroundUrl(item: PayloadItem): string | null {
  if (item.kind !== 'text' || !item.bg || !item.bg.path) return null;
  if (templateInfo(item.template).sidePhoto) return publicFileUrl(item.bg.path);
  return readDesign(item.design, item.template).background === 'photo' ? publicFileUrl(item.bg.path) : null;
}

function loadImage(img: HTMLImageElement, src: string, ms: number): Promise<void> {
  return withTimeout(
    new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('image failed to load'));
      img.src = src;
    }).then(() => (typeof img.decode === 'function' ? img.decode().catch(() => undefined) : undefined)),
    ms,
    'image took too long',
  );
}

function seconds(value: number | null | undefined, fallback: number): number {
  return Math.max(3, Math.min(600, value && value > 0 ? value : fallback)) * 1000;
}

/** "Text on top": drawn over the slide, measured and fitted once its fonts are in. */
async function addLayers(item: PayloadItem, ctx: RenderContext, el: HTMLElement): Promise<BuiltLayers | null> {
  const built = buildLayers(item.design, ctx.payload.settings, ctx.areaWidth, ctx.areaHeight);
  if (!built) return null;
  el.appendChild(built.el);
  await fontsReady(built.families);
  built.fit();
  return built;
}

/** Builds a slide inside `layer` (already in the page, still invisible) and waits until it is ready to show. */
export async function prepareSlide(item: PayloadItem, ctx: RenderContext, layer: HTMLElement): Promise<PreparedSlide> {
  if (item.kind === 'media') return prepareMedia(item, ctx, layer);
  if (item.kind === 'schedule') return prepareSchedule(item, ctx, layer);
  return prepareText(item, ctx, layer);
}

/* --------------------------------------------------------------- pictures & videos */

async function prepareMedia(item: PayloadItem, ctx: RenderContext, layer: HTMLElement): Promise<PreparedSlide> {
  const media = item.media!;
  const remote = publicFileUrl(media.path);
  const { src, revoke } = await ctx.cache.localUrl(remote);

  const backdrop = h('div', { class: 'slide-backdrop' });
  if (media.blur && /^data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+$/.test(media.blur)) {
    backdrop.style.backgroundImage = `url("${media.blur}")`;
  }

  // Fill the area edge to edge when asked to, or when the picture is close to the area's shape
  // (then only a thin sliver is trimmed, instead of the picture shrinking with bars around it).
  const cover =
    item.fit === 'cover' || (!!media.width && !!media.height && fillsArea(media.width, media.height, { width: ctx.areaWidth, height: ctx.areaHeight }));
  const className = `slide-media${cover ? ' cover' : ''}`;
  const el = h('div', { class: 'slide' }, backdrop);
  layer.appendChild(el);

  if (media.kind === 'image') {
    const img = h('img', { class: className, alt: '' });
    img.decoding = 'async';
    el.appendChild(img);
    try {
      await loadImage(img, src, 30_000);
    } catch (error) {
      revoke();
      el.remove();
      throw error;
    }
    const durationMs = seconds(item.duration, ctx.payload.settings.default_image_seconds || 10);
    const motion = ctx.payload.settings.photo_motion === true;
    const layers = await addLayers(item, ctx, el);
    return {
      key: item.id,
      el,
      video: null,
      durationMs,
      start(leadMs = 0) {
        layers?.start(durationMs, leadMs);
        if (!motion) return;
        // Slow zoom ("Ken Burns"), toward a different spot each time.
        const spots = ['50% 50%', '30% 35%', '70% 35%', '35% 70%', '65% 65%'];
        img.style.transformOrigin = spots[Math.floor(Math.random() * spots.length)];
        img.style.animation = 'none';
        void img.offsetWidth;
        img.style.animation = `kb-zoom ${durationMs + 1500}ms linear forwards`;
      },
      dispose() {
        layers?.dispose();
        img.removeAttribute('src');
        revoke();
        el.remove();
      },
    };
  }

  const video = h('video', { class: className, muted: true, playsinline: true, 'webkit-playsinline': true });
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.disablePictureInPicture = true;
  el.appendChild(video);
  try {
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        video.oncanplay = () => resolve();
        video.onerror = () => reject(new Error('video cannot be played'));
        video.src = src;
        video.load();
      }),
      45_000,
      'video took too long to load',
    );
  } catch (error) {
    video.removeAttribute('src');
    video.load();
    revoke();
    el.remove();
    throw error;
  }
  video.oncanplay = null;
  const layers = await addLayers(item, ctx, el);
  const videoMs = media.duration && media.duration > 0 ? media.duration * 1000 : 30_000;
  return {
    key: item.id,
    el,
    video,
    durationMs: null,
    start(leadMs = 0) {
      layers?.start(videoMs, leadMs);
      try {
        video.currentTime = 0;
      } catch {
        /* not seekable yet; it starts at 0 anyway */
      }
      const playing = video.play();
      if (playing && typeof playing.catch === 'function') playing.catch(() => undefined);
    },
    dispose() {
      layers?.dispose();
      video.pause();
      video.onerror = null;
      video.removeAttribute('src');
      video.load(); // releases the video decoder right away (important on Fire TV)
      revoke();
      el.remove();
    },
  };
}

/* --------------------------------------------------------------- text slide */

async function prepareText(item: PayloadItem, ctx: RenderContext, layer: HTMLElement): Promise<PreparedSlide> {
  // A background picture: shown when it is saved on the TV (or loads quickly); otherwise the slide uses its colors.
  let photo: HTMLImageElement | null = null;
  let revoke = () => undefined as void;
  const bgUrl = backgroundUrl(item);
  if (bgUrl && ctx.cache.isReady(bgUrl)) {
    try {
      const local = await ctx.cache.localUrl(bgUrl);
      revoke = local.revoke;
      const img = h('img', { alt: '' });
      img.decoding = 'async';
      await loadImage(img, local.src, 15_000);
      photo = img;
    } catch {
      revoke();
      revoke = () => undefined;
      photo = null;
    }
  }
  const built = buildTextSlide(item, {
    settings: ctx.payload.settings,
    today: ctx.now.date,
    logoSrc: ctx.logoSrc,
    photo,
    areaWidth: ctx.areaWidth,
    areaHeight: ctx.areaHeight,
  });
  layer.appendChild(built.el);
  await fontsReady([built.headFamily, headingFont(ctx.payload.settings.font_heading).family]);
  built.fit();
  const el = built.el;
  const layers = await addLayers(item, ctx, el);
  const durationMs = seconds(item.duration, 10);
  return {
    key: item.id,
    el,
    video: null,
    durationMs,
    start(leadMs = 0) {
      built.start(leadMs);
      layers?.start(durationMs, leadMs);
    },
    dispose() {
      built.dispose();
      layers?.dispose();
      if (photo) photo.removeAttribute('src');
      revoke();
      el.remove();
    },
  };
}

/* --------------------------------------------------------------- idle slide */

/** Shown when nothing else is ready (empty playlist, or the first files still downloading). */
export function prepareIdle(ctx: RenderContext, layer: HTMLElement): PreparedSlide {
  const s = ctx.payload.settings;
  const el = h(
    'div',
    { class: 'slide idle-slide' },
    ctx.logoSrc ? h('img', { src: ctx.logoSrc, alt: '' }) : null,
    h('h1', { class: 'condensed', text: s.facility_name || 'Welcome' }),
    h('p', { text: s.tagline || 'Welcome!' }),
    h('div', { class: 'bar' }),
  );
  layer.appendChild(el);
  const title = el.querySelector('h1') as HTMLElement;
  title.style.maxWidth = '90%';
  title.style.maxHeight = '240px';
  title.style.overflow = 'hidden';
  fitText(title, 104, 56, 6);
  return simpleSlide(IDLE_KEY, el, 30_000);
}

function simpleSlide(key: string, el: HTMLElement, durationMs: number): PreparedSlide {
  return { key, el, video: null, durationMs, start() {}, dispose: () => el.remove() };
}

/* --------------------------------------------------------------- schedule slide */

interface DayBlock {
  date: string;
  rows: ScheduleRow[];
  statuses: string[];
}

function weekBlocks(payload: DisplayPayload, now: ZonedNow): DayBlock[] {
  const blocks: DayBlock[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(now.date, i);
    const rows = daySchedule(payload.events, payload.itinerary, date);
    const statuses = i === 0 ? rowStatuses(rows, now.minutes) : rows.map(() => 'upcoming');
    const keep = rows.map((_, index) => statuses[index] !== 'past');
    const block = {
      date,
      rows: rows.filter((_, index) => keep[index]),
      statuses: statuses.filter((_, index) => keep[index]),
    };
    if (block.rows.length > 0) blocks.push(block);
  }
  return blocks;
}

/** Skip the schedule slide when there is nothing on the calendar this week. */
export function hasScheduleContent(payload: DisplayPayload, now: ZonedNow): boolean {
  return weekBlocks(payload, now).length > 0;
}

async function prepareSchedule(item: PayloadItem, ctx: RenderContext, layer: HTMLElement): Promise<PreparedSlide> {
  const { payload, now } = ctx;
  const blocks = weekBlocks(payload, now);
  const body = h('div', { class: 'sch-body' });
  body.style.columnCount = String(ctx.areaWidth >= 1700 ? 3 : 2);

  for (const block of blocks) {
    const day = h(
      'div',
      { class: `sch-day${block.date === now.date ? ' is-today' : ''}` },
      h(
        'div',
        { class: 'sch-day-label condensed' },
        relativeDayLabel(block.date, now.date),
        h('span', { text: formatMonthDay(block.date) }),
      ),
    );
    block.rows.forEach((row, index) => {
      const bar = h('div', { class: 'bar' });
      if (row.color) bar.style.background = row.color;
      day.appendChild(
        h(
          'div',
          { class: `sch-item${block.statuses[index] === 'now' ? ' now' : ''}` },
          bar,
          h('div', { class: 'time condensed', text: row.allDay ? 'All day' : formatTimeRange(row.start, row.end) }),
          h(
            'div',
            { class: 'main' },
            h('div', { class: 'title', text: row.title }),
            row.location || row.category
              ? h('div', { class: 'where', text: [row.location, row.category].filter(Boolean).join(' · ') })
              : null,
          ),
        ),
      );
    });
    body.appendChild(day);
  }
  if (blocks.length === 0) body.appendChild(h('div', { class: 'sch-empty', text: 'Nothing scheduled this week.' }));

  const last = addDays(now.date, 6);
  const d = readDesign(item.design, 'classic');
  const headIcon = d.icon ? h('span', { class: 'sch-icon' }) : null;
  if (headIcon) headIcon.innerHTML = iconMarkup(d.icon);
  const el = h(
    'div',
    { class: `slide schedule-slide sch-${d.background}` },
    h(
      'div',
      { class: 'sch-header' },
      headIcon,
      h('h1', { class: 'condensed', text: item.title || 'This Week' }),
      h('div', { class: 'range condensed', text: `${formatMonthDay(now.date)} – ${formatMonthDay(last)}` }),
    ),
    body,
  );
  applyScheduleLook(el, d, ctx);
  layer.appendChild(el);
  await fontsReady([d.font ? headingFont(d.font).family : headingFont(payload.settings.font_heading).family]);

  // Too much to fit? Drop items from the end of the week rather than shrinking the text.
  let guard = 0;
  while (body.scrollWidth > body.clientWidth + 4 && guard++ < 200) {
    const lastDay = body.lastElementChild;
    if (!lastDay) break;
    const items = lastDay.querySelectorAll('.sch-item');
    if (items.length > 1) items[items.length - 1].remove();
    else lastDay.remove();
  }
  const layers = await addLayers(item, ctx, el);
  const durationMs = seconds(item.duration, 15);
  return {
    key: item.id,
    el,
    video: null,
    durationMs,
    start(leadMs = 0) {
      layers?.start(durationMs, leadMs);
    },
    dispose() {
      layers?.dispose();
      el.remove();
    },
  };
}

/** The schedule slide's background choice: team colors (the original), dark, light or a color of your own. */
function applyScheduleLook(el: HTMLElement, d: ReturnType<typeof readDesign>, ctx: RenderContext): void {
  const c = brandColors(ctx.payload.settings);
  let bg = c.primaryDark;
  let head = c.primary;
  let text = '#ffffff';
  let hi = c.accent;
  if (d.background === 'dark') {
    bg = '#0b0c10';
    head = '#17191f';
  } else if (d.background === 'light') {
    bg = LIGHT_BG;
    text = c.primaryDark;
    hi = c.hiOnLight;
  } else if (d.background === 'solid' && d.bgColor) {
    bg = d.bgColor;
    head = mix(bg, '#000000', 0.28);
    text = textOn(bg);
  }
  if (d.textColor) text = d.textColor;
  if (d.accentColor) hi = d.accentColor;
  const headText = textOn(head);
  const vars: Record<string, string> = {
    '--sch-bg': bg,
    '--sch-head': head,
    '--sch-head-text': headText,
    '--sch-text': text,
    '--sch-muted': alpha(text, 0.7),
    '--sch-line': alpha(text, 0.18),
    '--sch-stripe': alpha(text, 0.025),
    '--sch-hi': contrast(hi, bg) >= 2.2 ? hi : text,
    '--sch-head-hi': contrast(c.accent, head) >= 2.2 ? c.accent : headText,
    '--sch-edge': d.accentColor || c.accent,
  };
  if (d.font) vars['--font-head'] = headingFont(d.font).family;
  if (d.caps !== null) vars['--head-case'] = d.caps ? 'uppercase' : 'none';
  for (const [name, value] of Object.entries(vars)) el.style.setProperty(name, value);
}
