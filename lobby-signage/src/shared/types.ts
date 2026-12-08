export type Layout = 'dashboard' | 'fullscreen';
export type TickerSpeed = 'slow' | 'normal' | 'fast';
export type AlertStyle = 'urgent' | 'info';
export type SlideKind = 'media' | 'schedule' | 'text';
export type MediaKind = 'image' | 'video';
export type Fit = 'contain' | 'cover';
export type ClockPosition = 'panel' | 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
export type ClockSize = 'small' | 'medium' | 'large';
export type ClockArrangement = 'row' | 'stack';
export type ClockShape = 'square' | 'rounded' | 'pill';
export type PanelSide = 'left' | 'right';
export type TempUnit = 'F' | 'C';

export interface Settings {
  id?: number;
  facility_name: string;
  tagline: string;
  logo_path: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  layout: Layout;
  timezone: string;
  default_image_seconds: number;
  ticker_speed: TickerSpeed;
  alert_active: boolean;
  alert_text: string;
  alert_style: AlertStyle;
  alert_started_at: string | null;
  /* Clock, date & weather box */
  clock_show_time: boolean;
  clock_show_date: boolean;
  clock_show_weather: boolean;
  clock_position: ClockPosition;
  clock_size: ClockSize;
  clock_arrangement: ClockArrangement;
  clock_bg_color: string;
  clock_bg_opacity: number;
  clock_text_color: string;
  clock_shape: ClockShape;
  panel_side: PanelSide;
  weather_place: string;
  weather_lat: number | null;
  weather_lon: number | null;
  temp_unit: TempUnit;
  updated_at?: string;
}

export interface Playlist {
  id: string;
  name: string;
  created_at: string;
}

export interface Screen {
  id: string;
  name: string;
  code: string;
  playlist_id: string | null;
  layout: Layout | null;
  show_ticker: boolean;
  reload_requested_at: string | null;
  created_at: string;
}

export interface ScreenStatus {
  screen_id: string;
  last_seen_at: string;
  info: Record<string, unknown>;
}

export interface Media {
  id: string;
  kind: MediaKind;
  storage_path: string;
  thumb_path: string | null;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  blur: string | null;
  created_at: string;
}

export interface PlaylistItem {
  id: string;
  playlist_id: string;
  position: number;
  kind: SlideKind;
  media_id: string | null;
  duration_seconds: number | null;
  enabled: boolean;
  start_date: string | null;
  end_date: string | null;
  title: string;
  body: string;
  fit: Fit;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  sort_order: number;
}

export interface CalendarEvent {
  id: string;
  title: string;
  location: string;
  category_id: string | null;
  event_date: string;
  all_day: boolean;
  start_time: string | null;
  end_time: string | null;
  repeat_weekly: boolean;
  repeat_days: number[];
  repeat_until: string | null;
  skip_dates: string[];
  notes: string;
  created_at?: string;
}

export interface ItineraryItem {
  id: string;
  item_date: string;
  start_time: string | null;
  end_time: string | null;
  title: string;
  location: string;
  created_at?: string;
}

export interface Announcement {
  id: string;
  text: string;
  enabled: boolean;
  position: number;
  start_date: string | null;
  end_date: string | null;
  created_at?: string;
}

/* ---------- What a TV receives from display_payload(code) ---------- */

export interface PayloadMedia {
  id: string;
  kind: MediaKind;
  path: string;
  mime: string;
  width: number | null;
  height: number | null;
  duration: number | null;
  size: number;
  blur: string | null;
}

export interface PayloadItem {
  id: string;
  kind: SlideKind;
  duration: number | null;
  start_date: string | null;
  end_date: string | null;
  title: string;
  body: string;
  fit: Fit;
  media: PayloadMedia | null;
}

/** A calendar event as the TV gets it (category name and color included). */
export interface PayloadEvent {
  id: string;
  title: string;
  location: string;
  event_date: string;
  all_day: boolean;
  start_time: string | null;
  end_time: string | null;
  repeat_weekly: boolean;
  repeat_days: number[];
  repeat_until: string | null;
  skip_dates: string[];
  category: string | null;
  color: string | null;
}

export interface DisplayPayload {
  found: true;
  version: number;
  generated_at: string;
  screen: {
    id: string;
    name: string;
    code: string;
    layout: Layout;
    show_ticker: boolean;
    reload_requested_at: string | null;
  };
  settings: Settings;
  items: PayloadItem[];
  events: PayloadEvent[];
  itinerary: ItineraryItem[];
  announcements: Pick<Announcement, 'id' | 'text' | 'start_date' | 'end_date'>[];
}

export type DisplayPayloadResult = DisplayPayload | { found: false; version?: number };
