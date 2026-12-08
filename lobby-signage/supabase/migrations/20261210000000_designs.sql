-- Lobby TV: more ways to design the screens.
--   * Fonts for headlines and text, slide transitions, a slow zoom on photos.
--   * Side panel styles, heading styles, your own panel and ticker labels.
--   * A third layout, "frame": the slides in a 16:9 window with info on the side and bottom.
--   * Text slide templates (game day, big number, countdown, quote, poster...) with icons,
--     backgrounds (including a photo from the library) and per-slide colors and fonts.
-- Safe to run again.

alter table public.settings
  add column if not exists font_heading     text not null default 'barlow-condensed',
  add column if not exists font_body        text not null default 'barlow',
  add column if not exists heading_caps     boolean not null default true,
  add column if not exists transition       text not null default 'fade',
  add column if not exists transition_speed text not null default 'normal',
  add column if not exists photo_motion     boolean not null default false,
  add column if not exists panel_style      text not null default 'classic',
  add column if not exists heading_style    text not null default 'slash',
  add column if not exists today_label      text not null default 'Today''s Schedule',
  add column if not exists upcoming_label   text not null default 'Coming Up',
  add column if not exists ticker_label     text not null default 'Updates';

alter table public.settings drop constraint if exists settings_font_heading_check;
alter table public.settings add constraint settings_font_heading_check
  check (font_heading in ('barlow-condensed', 'big-shoulders', 'sofia-condensed', 'saira-condensed', 'archivo-black', 'graduate', 'zilla-slab'));
alter table public.settings drop constraint if exists settings_font_body_check;
alter table public.settings add constraint settings_font_body_check
  check (font_body in ('barlow', 'archivo', 'sofia-sans', 'saira', 'source-sans'));
alter table public.settings drop constraint if exists settings_transition_check;
alter table public.settings add constraint settings_transition_check
  check (transition in ('fade', 'push', 'rise', 'zoom', 'sweep', 'cut', 'mix'));
alter table public.settings drop constraint if exists settings_transition_speed_check;
alter table public.settings add constraint settings_transition_speed_check check (transition_speed in ('slow', 'normal', 'fast'));
alter table public.settings drop constraint if exists settings_panel_style_check;
alter table public.settings add constraint settings_panel_style_check
  check (panel_style in ('classic', 'solid', 'gradient', 'dark', 'light'));
alter table public.settings drop constraint if exists settings_heading_style_check;
alter table public.settings add constraint settings_heading_style_check check (heading_style in ('slash', 'underline', 'block', 'plain'));
alter table public.settings drop constraint if exists settings_today_label_check;
alter table public.settings add constraint settings_today_label_check check (length(today_label) <= 40);
alter table public.settings drop constraint if exists settings_upcoming_label_check;
alter table public.settings add constraint settings_upcoming_label_check check (length(upcoming_label) <= 40);
alter table public.settings drop constraint if exists settings_ticker_label_check;
alter table public.settings add constraint settings_ticker_label_check check (length(ticker_label) <= 24);

-- The new "frame" layout, for the usual layout and for single TVs.
alter table public.settings drop constraint if exists settings_layout_check;
alter table public.settings add constraint settings_layout_check check (layout in ('dashboard', 'fullscreen', 'frame'));
alter table public.screens drop constraint if exists screens_layout_check;
alter table public.screens add constraint screens_layout_check check (layout is null or layout in ('dashboard', 'fullscreen', 'frame'));

-- Text slide templates. `design` holds the template's own fields (opponent, number, date...)
-- and its look (icon, background, colors, font). design.bg may name a picture from the library;
-- if that picture is deleted the slide simply falls back to its colors.
alter table public.playlist_items
  add column if not exists template text not null default 'classic',
  add column if not exists design   jsonb not null default '{}'::jsonb;

alter table public.playlist_items drop constraint if exists playlist_items_template_check;
alter table public.playlist_items add constraint playlist_items_template_check
  check (template in ('classic', 'center', 'split', 'game', 'stat', 'countdown', 'quote', 'poster'));
alter table public.playlist_items drop constraint if exists playlist_items_design_check;
alter table public.playlist_items add constraint playlist_items_design_check
  check (jsonb_typeof(design) = 'object' and octet_length(design::text) <= 4000);

-- The TV's data: the same as before, plus each slide's template, design and background picture.
create or replace function public.display_payload(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_screen   public.screens%rowtype;
  v_settings public.settings%rowtype;
  v_version  bigint;
  v_today    date;
begin
  select cv.version into v_version from public.content_version cv where cv.id = 1;

  select * into v_screen from public.screens s where s.code = p_code;
  if not found then
    return jsonb_build_object('found', false, 'version', v_version);
  end if;

  select * into v_settings from public.settings st where st.id = 1;
  v_today := (now() at time zone v_settings.timezone)::date;

  return jsonb_build_object(
    'found', true,
    'version', v_version,
    'generated_at', now(),
    'screen', jsonb_build_object(
      'id', v_screen.id,
      'name', v_screen.name,
      'code', v_screen.code,
      'layout', coalesce(v_screen.layout, v_settings.layout),
      'show_ticker', v_screen.show_ticker,
      'reload_requested_at', v_screen.reload_requested_at
    ),
    'settings', to_jsonb(v_settings) - 'id' - 'updated_at',
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', pi.id,
          'kind', pi.kind,
          'duration', pi.duration_seconds,
          'start_date', pi.start_date,
          'end_date', pi.end_date,
          'title', pi.title,
          'body', pi.body,
          'fit', pi.fit,
          'template', pi.template,
          'design', pi.design,
          'bg', case when bm.id is null or bm.kind <> 'image' then null else jsonb_build_object(
            'path', bm.storage_path,
            'width', bm.width,
            'height', bm.height
          ) end,
          'media', case when m.id is null then null else jsonb_build_object(
            'id', m.id,
            'kind', m.kind,
            'path', m.storage_path,
            'mime', m.mime_type,
            'width', m.width,
            'height', m.height,
            'duration', m.duration_seconds,
            'size', m.size_bytes,
            'blur', m.blur
          ) end
        )
        order by pi.position, pi.created_at
      )
      from public.playlist_items pi
      left join public.media m on m.id = pi.media_id
      left join public.media bm on bm.id::text = pi.design ->> 'bg'
      where pi.playlist_id = v_screen.playlist_id
        and pi.enabled
        and (pi.end_date is null or pi.end_date >= v_today - 1)
        and (pi.kind <> 'media' or m.id is not null)
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', e.id,
          'title', e.title,
          'location', e.location,
          'event_date', e.event_date,
          'all_day', e.all_day,
          'start_time', e.start_time,
          'end_time', e.end_time,
          'repeat_weekly', e.repeat_weekly,
          'repeat_days', e.repeat_days,
          'repeat_until', e.repeat_until,
          'skip_dates', e.skip_dates,
          'category', c.name,
          'color', c.color
        )
        order by e.event_date, e.start_time
      )
      from public.events e
      left join public.categories c on c.id = e.category_id
      where e.event_date <= v_today + 60
        and (
          case when e.repeat_weekly
               then coalesce(e.repeat_until, 'infinity'::date) >= v_today - 1
               else e.event_date >= v_today - 1
          end
        )
    ), '[]'::jsonb),
    'itinerary', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', it.id,
          'item_date', it.item_date,
          'start_time', it.start_time,
          'end_time', it.end_time,
          'title', it.title,
          'location', it.location
        )
        order by it.item_date, it.start_time nulls first, it.created_at
      )
      from public.itinerary_items it
      where it.item_date between v_today - 1 and v_today + 14
    ), '[]'::jsonb),
    'announcements', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'text', a.text,
          'start_date', a.start_date,
          'end_date', a.end_date
        )
        order by a.position, a.created_at
      )
      from public.announcements a
      where a.enabled
        and (a.end_date is null or a.end_date >= v_today - 1)
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.display_payload(text) from public;
grant execute on function public.display_payload(text) to anon, authenticated;
