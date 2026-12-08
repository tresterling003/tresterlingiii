/*
 * Picture sizes in plain words: what size to design at, and whether a given picture
 * will fill the TVs or show smaller with blurred edges.
 */
import { fillsArea, pictureArea, shapeName, type AreaSize } from '../shared/clock';
import type { Layout, Screen, Settings } from '../shared/types';

export const LAYOUT_NAMES: Record<Layout, string> = {
  dashboard: 'with the side panel',
  fullscreen: 'full screen',
  frame: 'in the frame layout',
};

export const LAYOUTS: Layout[] = ['dashboard', 'frame', 'fullscreen'];

/** The design size for a layout (without the scrolling messages; with them a thin sliver is trimmed). */
export function designSize(layout: Layout): AreaSize {
  return pictureArea(layout, false);
}

export function sizeText(size: AreaSize): string {
  return `${size.width} × ${size.height} px`;
}

/** The layouts the TVs actually use (or the usual one when there are no TVs yet). */
export function layoutsInUse(settings: Settings, screens: Screen[]): Layout[] {
  const used = new Set<Layout>(screens.map((s) => s.layout ?? settings.layout));
  if (used.size === 0) used.add(settings.layout);
  return LAYOUTS.filter((l) => used.has(l));
}

/** True when the picture fills this layout's space, with or without the scrolling messages. */
export function fitsLayout(width: number, height: number, layout: Layout): boolean {
  return fillsArea(width, height, pictureArea(layout, false)) || fillsArea(width, height, pictureArea(layout, true));
}

/**
 * A short note when a picture won't fill the TVs, or null when it does.
 * `what` is "picture" or "video".
 */
export function shapeAdvice(width: number | null, height: number | null, layouts: Layout[], what = 'picture'): string | null {
  if (!width || !height) return null;
  const misfits = layouts.filter((l) => !fitsLayout(width, height, l));
  if (misfits.length === 0) return null;
  const layout = misfits[0];
  const area = designSize(layout);
  const tooWide = width / height > area.width / area.height;
  const where = layouts.length > 1 ? `on TVs ${LAYOUT_NAMES[layout]}` : 'on your TVs';
  const edges = tooWide ? 'blurred bars above and below' : 'blurred edges on the sides';
  return (
    `This ${what} is ${shapeName(width, height)}, so ${where} it shows a bit smaller, with ${edges}. ` +
    `To fill the space, make it ${sizeText(area)}, or open the slide and choose "Fill the screen" (${tooWide ? 'the sides' : 'the top and bottom'} get trimmed).`
  );
}

/** One line for the slide editor's "Picture size" choice. */
export function fitHint(width: number | null, height: number | null, layouts: Layout[]): string | null {
  if (!width || !height) return null;
  const misfit = layouts.find((l) => !fitsLayout(width, height, l));
  if (!misfit) return 'This one is the right shape, so it fills the TV either way.';
  const area = designSize(misfit);
  const tooWide = width / height > area.width / area.height;
  return tooWide
    ? `"Show all of it" adds blurred bars above and below. "Fill the screen" trims the left and right edges. A ${sizeText(area)} design fits exactly.`
    : `"Show all of it" adds blurred edges on the sides. "Fill the screen" trims the top and bottom. A ${sizeText(area)} design fits exactly.`;
}
