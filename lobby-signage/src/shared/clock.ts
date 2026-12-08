/*
 * The clock, date & weather box, and the size of the picture area, shared by the TV page
 * and the admin site so both agree.
 */
import type { ClockArrangement, ClockPosition, ClockShape, ClockSize, Layout, PanelSide, Settings, TempUnit } from './types';

/** The TV page is drawn on a fixed 1920x1080 stage. */
export const STAGE_WIDTH = 1920;
export const STAGE_HEIGHT = 1080;
export const SIDEBAR_WIDTH = 528;
export const TICKER_HEIGHT = 72;
/** The frame layout's 16:9 window for the slides. */
export const FRAME_WIDTH = 1536;
export const FRAME_HEIGHT = 864;

export interface ClockConfig {
  showTime: boolean;
  showDate: boolean;
  showWeather: boolean;
  position: ClockPosition;
  size: ClockSize;
  arrangement: ClockArrangement;
  bgColor: string;
  bgOpacity: number;
  textColor: string;
  shape: ClockShape;
  panelSide: PanelSide;
  weatherPlace: string;
  weatherLat: number | null;
  weatherLon: number | null;
  tempUnit: TempUnit;
}

const POSITIONS: ClockPosition[] = ['panel', 'top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'];
const HEX = /^#[0-9a-f]{6}$/i;

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.indexOf(value as T) >= 0 ? (value as T) : fallback;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Reads the box settings, with defaults for anything missing (older saved content, older database). */
export function clockConfig(s: Partial<Settings>): ClockConfig {
  const opacity = num(s.clock_bg_opacity);
  return {
    showTime: s.clock_show_time !== false,
    showDate: s.clock_show_date !== false,
    showWeather: s.clock_show_weather !== false,
    position: oneOf(s.clock_position, POSITIONS, 'panel'),
    size: oneOf(s.clock_size, ['small', 'medium', 'large'] as const, 'medium'),
    arrangement: oneOf(s.clock_arrangement, ['row', 'stack'] as const, 'row'),
    bgColor: typeof s.clock_bg_color === 'string' && HEX.test(s.clock_bg_color) ? s.clock_bg_color : '#000000',
    bgOpacity: opacity === null ? 60 : Math.max(0, Math.min(100, Math.round(opacity))),
    textColor: typeof s.clock_text_color === 'string' && HEX.test(s.clock_text_color) ? s.clock_text_color : '#FFFFFF',
    shape: oneOf(s.clock_shape, ['square', 'rounded', 'pill'] as const, 'rounded'),
    panelSide: oneOf(s.panel_side, ['left', 'right'] as const, 'right'),
    weatherPlace: typeof s.weather_place === 'string' ? s.weather_place : '',
    weatherLat: num(s.weather_lat),
    weatherLon: num(s.weather_lon),
    tempUnit: oneOf(s.temp_unit, ['F', 'C'] as const, 'F'),
  };
}

/** Where the box actually goes on a TV: "panel" only exists in the layouts with a side panel. */
export function effectivePosition(cfg: ClockConfig, layout: Layout): ClockPosition {
  if (cfg.position === 'panel' && layout === 'fullscreen') return 'top-right';
  return cfg.position;
}

export function hasWeatherPlace(cfg: ClockConfig): boolean {
  return cfg.weatherLat !== null && cfg.weatherLon !== null;
}

export function rgba(hex: string, opacityPercent: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(100, opacityPercent)) / 100})`;
}

/* ------------------------------------------------------------ picture sizes */

export interface AreaSize {
  width: number;
  height: number;
}

/** The space pictures get on a TV. */
export function pictureArea(layout: Layout, ticker: boolean): AreaSize {
  if (layout === 'frame') return { width: FRAME_WIDTH, height: FRAME_HEIGHT }; // the bar underneath makes room for the ticker
  return {
    width: layout === 'dashboard' ? STAGE_WIDTH - SIDEBAR_WIDTH : STAGE_WIDTH,
    height: ticker ? STAGE_HEIGHT - TICKER_HEIGHT : STAGE_HEIGHT,
  };
}

/**
 * A picture fills the area edge to edge (trimming a sliver) when its shape is within this much of
 * the area's shape. Wide enough that one design works with and without the scrolling messages.
 */
export const FILL_TOLERANCE = 0.09;

export function fillsArea(width: number, height: number, area: AreaSize): boolean {
  if (!width || !height) return false;
  const ratio = width / height / (area.width / area.height);
  return ratio > 1 - FILL_TOLERANCE && ratio < 1 + FILL_TOLERANCE;
}

/** "16:9", "4:3", "3:2"… or "1.38:1" when there's no simple name. */
export function shapeName(width: number, height: number): string {
  const r = width / height;
  const known: [number, string][] = [
    [16 / 9, '16:9 (wide)'],
    [4 / 3, '4:3'],
    [3 / 2, '3:2'],
    [1, 'square'],
    [3 / 4, '3:4 (tall)'],
    [2 / 3, '2:3 (tall)'],
    [9 / 16, '9:16 (tall, like a phone screen)'],
    [4 / 5, '4:5 (tall)'],
  ];
  for (const [value, name] of known) if (Math.abs(r / value - 1) < 0.03) return name;
  return r >= 1 ? `${(Math.round(r * 100) / 100).toFixed(2)}:1` : `1:${(Math.round((1 / r) * 100) / 100).toFixed(2)}`;
}
