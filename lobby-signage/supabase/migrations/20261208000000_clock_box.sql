-- Lobby TV: a clock, date and weather box the front desk can design and move,
-- a choice of side for the dashboard panel, and the weather location.
-- Safe to run again.

alter table public.settings
  -- What the box shows
  add column if not exists clock_show_time    boolean not null default true,
  add column if not exists clock_show_date    boolean not null default true,
  add column if not exists clock_show_weather boolean not null default true,
  -- Where it goes: 'panel' = inside the side panel (dashboard layout; top right in full screen),
  -- or a spot on top of the pictures.
  add column if not exists clock_position     text not null default 'panel',
  -- How it looks
  add column if not exists clock_size         text not null default 'medium',
  add column if not exists clock_arrangement  text not null default 'row',
  add column if not exists clock_bg_color     text not null default '#000000',
  add column if not exists clock_bg_opacity   integer not null default 60,
  add column if not exists clock_text_color   text not null default '#FFFFFF',
  add column if not exists clock_shape        text not null default 'rounded',
  -- Dashboard layout: which side the panel is on
  add column if not exists panel_side         text not null default 'right',
  -- Weather (from the US National Weather Service; free, no key)
  add column if not exists weather_place      text not null default '',
  add column if not exists weather_lat        double precision,
  add column if not exists weather_lon        double precision,
  add column if not exists temp_unit          text not null default 'F';

-- Checks are added by name so that running this again doesn't add copies.
alter table public.settings drop constraint if exists settings_clock_position_check;
alter table public.settings add constraint settings_clock_position_check
  check (clock_position in ('panel', 'top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'));
alter table public.settings drop constraint if exists settings_clock_size_check;
alter table public.settings add constraint settings_clock_size_check check (clock_size in ('small', 'medium', 'large'));
alter table public.settings drop constraint if exists settings_clock_arrangement_check;
alter table public.settings add constraint settings_clock_arrangement_check check (clock_arrangement in ('row', 'stack'));
alter table public.settings drop constraint if exists settings_clock_bg_color_check;
alter table public.settings add constraint settings_clock_bg_color_check check (clock_bg_color ~ '^#[0-9A-Fa-f]{6}$');
alter table public.settings drop constraint if exists settings_clock_bg_opacity_check;
alter table public.settings add constraint settings_clock_bg_opacity_check check (clock_bg_opacity between 0 and 100);
alter table public.settings drop constraint if exists settings_clock_text_color_check;
alter table public.settings add constraint settings_clock_text_color_check check (clock_text_color ~ '^#[0-9A-Fa-f]{6}$');
alter table public.settings drop constraint if exists settings_clock_shape_check;
alter table public.settings add constraint settings_clock_shape_check check (clock_shape in ('square', 'rounded', 'pill'));
alter table public.settings drop constraint if exists settings_panel_side_check;
alter table public.settings add constraint settings_panel_side_check check (panel_side in ('left', 'right'));
alter table public.settings drop constraint if exists settings_weather_place_check;
alter table public.settings add constraint settings_weather_place_check check (length(weather_place) <= 80);
alter table public.settings drop constraint if exists settings_weather_lat_check;
alter table public.settings add constraint settings_weather_lat_check check (weather_lat is null or weather_lat between -90 and 90);
alter table public.settings drop constraint if exists settings_weather_lon_check;
alter table public.settings add constraint settings_weather_lon_check check (weather_lon is null or weather_lon between -180 and 180);
alter table public.settings drop constraint if exists settings_temp_unit_check;
alter table public.settings add constraint settings_temp_unit_check check (temp_unit in ('F', 'C'));
