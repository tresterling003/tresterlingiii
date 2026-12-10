export type Layout = 'dashboard' | 'fullscreen' | 'frame';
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
export type HeadingFont = 'barlow-condensed' | 'big-shoulders' | 'sofia-condensed' | 'saira-condensed' | 'archivo-black' | 'graduate' | 'zilla-slab';
export type BodyFont = 'barlow' | 'archivo' | 'sofia-sans' | 'saira' | 'source-sans';
export type Transition = 'fade' | 'push' | 'rise' | 'zoom' | 'sweep' | 'cut' | 'mix';
export type TransitionSpeed = 'slow' | 'normal' | 'fast';
export type PanelStyle = 'classic' | 'solid' | 'gradient' | 'dark' | 'light';
export type HeadingStyle = 'slash' | 'underline' | 'block' | 'plain';
export type SlideTemplate =
  | 'classic'
  | 'center'
  | 'split'
  | 'game'
  | 'stat'
  | 'countdown'
  | 'quote'
  | 'poster'
  | 'bigtype'
  | 'spotlight'
  | 'score'
  | 'minimal'
  | 'scroll'
  | 'records';
export type SlideBackground = 'team' | 'solid' | 'accent' | 'light' | 'dark' | 'photo';
export type SlidePattern = 'stripes' | 'lines' | 'dots' | 'none';

/**
 * A text slide's own fields and look. Everything is optional: a missing value means
 * "use the template's default" (and the TV checks every value before using it).
 */
export interface SlideDesign {
  /** Small label above the headline ("GAME DAY", "REMINDER"). */
  kicker?: string;
  icon?: string;
  logo?: boolean;
  align?: 'left' | 'center';
  bg?: string; // a media id, for background 'photo'
  background?: SlideBackground;
  bg_color?: string;
  text_color?: string;
  accent_color?: string;
  /** Darkening over a background photo, 0-90 (percent). */
  dim?: number;
  pattern?: SlidePattern;
  font?: HeadingFont | '';
  caps?: boolean;
  /* Game day */
  home?: string;
  away?: string;
  when?: string;
  where?: string;
  /* Big number */
  number?: string;
  /* Countdown: YYYY-MM-DD */
  date?: string;
  /* Final score */
  home_score?: string;
  away_score?: string;
  /* Scrolling text: the words that scroll, which way, and how fast */
  scroll_text?: string;
  scroll_dir?: 'up' | 'across';
  scroll_speed?: 'slow' | 'normal' | 'fast';
  /* Records board / list: 4 column headings and the rows */
  columns?: string[];
  rows?: string[][];
  /** "Text on top": text boxes over the slide, any kind of slide (see shared/layers.ts). */
  layers?: unknown[];
}

export type WeatherAlertMode = 'off' | 'warnings' | 'all';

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
  /** Automatic weather warnings on the TVs. */
  weather_alerts: WeatherAlertMode;
  /* Fonts, motion and styles */
  font_heading: HeadingFont;
  font_body: BodyFont;
  heading_caps: boolean;
  transition: Transition;
  transition_speed: TransitionSpeed;
  photo_motion: boolean;
  panel_style: PanelStyle;
  heading_style: HeadingStyle;
  today_label: string;
  upcoming_label: string;
  ticker_label: string;
  /* TV power hours (see shared/power.ts) */
  tv_hours_on: boolean;
  /** "HH:MM:SS" */
  tv_on_time: string;
  tv_off_time: string;
  /** One character per day, Sunday first: "0111110" = Monday to Friday. */
  tv_days: string;
  /** "Turn all TVs on/off now", until tv_override_until (null = until changed). */
  tv_power_override: '' | 'on' | 'off';
  tv_override_at: string | null;
  tv_override_until: string | null;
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
  template: SlideTemplate;
  design: SlideDesign;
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
  /** Set when the event comes from a calendar that updates itself (read-only here). */
  feed_id?: string | null;
  feed_uid?: string | null;
  created_at?: string;
}

/** A calendar that updates itself (an iCal link). */
export interface CalendarFeed {
  id: string;
  name: string;
  url: string;
  category_id: string | null;
  enabled: boolean;
  last_synced_at: string | null;
  last_error: string;
  event_count: number;
  created_at?: string;
}

/** A phone or computer that gets notifications. */
export interface PushDevice {
  id: string;
  endpoint: string;
  device: string;
  notify_screens: boolean;
  notify_weather: boolean;
  created_at: string;
  last_sent_at: string | null;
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
  /* Text slides (missing on content saved by an older version) */
  template?: SlideTemplate;
  design?: SlideDesign;
  /** The background picture of a text slide, when it has one. */
  bg?: { path: string; width: number | null; height: number | null } | null;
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

export type ScoreSport = 'basketball' | 'football' | 'volleyball' | 'soccer' | 'baseball' | 'softball' | 'other';
export type ScoreDisplay = 'corner' | 'full';

/** The live score the TVs show during a game. */
export interface LiveScore {
  sport: ScoreSport;
  home_name: string;
  away_name: string;
  home_score: number;
  away_score: number;
  period: string;
  display: ScoreDisplay;
  note: string;
  away_color: string;
  updated_at: string;
}

export interface Scoreboard extends LiveScore {
  id: number;
  active: boolean;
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
  /** Only while the live score is on (missing from saved copies made before it existed). */
  score?: LiveScore | null;
}

export type DisplayPayloadResult = DisplayPayload | { found: false; version?: number };
