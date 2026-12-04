-- =============================================================================
-- Lobby TV: database schema
-- Paste this whole file into Supabase -> SQL Editor -> Run (once).
-- Safe to re-run: it only creates what is missing.
--
-- Who can do what
--   * Admins (emails listed in public.admin_emails, signed in): read + write everything.
--   * TVs (anonymous, no login): cannot read any table directly. They call two
--     locked-down functions with their 6-digit screen code:
--       display_payload(code) -> everything that screen needs to show
--       display_ping(code)    -> "I'm alive" check-in, returns the content version
--   * Media files are in a public storage bucket (anyone with the exact link can
--     view, like any website image); only admins can upload, replace or delete.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Admin allow-list
-- ---------------------------------------------------------------------------
create table if not exists public.admin_emails (
  email      text primary key check (email = lower(email) and position('@' in email) > 1),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_emails a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------------------------------------------------------------------------
-- Settings (exactly one row): branding, layout, time zone, urgent alert
-- ---------------------------------------------------------------------------
create table if not exists public.settings (
  id                    smallint primary key default 1 check (id = 1),
  facility_name         text not null default 'Our Sports Center' check (length(facility_name) <= 80),
  tagline               text not null default '' check (length(tagline) <= 120),
  logo_path             text,
  primary_color         text not null default '#0B1F3A' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color       text not null default '#1D4E89' check (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color          text not null default '#FFB81C' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  layout                text not null default 'dashboard' check (layout in ('dashboard', 'fullscreen')),
  timezone              text not null default 'America/New_York',
  default_image_seconds integer not null default 10 check (default_image_seconds between 3 and 300),
  ticker_speed          text not null default 'normal' check (ticker_speed in ('slow', 'normal', 'fast')),
  alert_active          boolean not null default false,
  alert_text            text not null default '' check (length(alert_text) <= 200),
  alert_style           text not null default 'urgent' check (alert_style in ('urgent', 'info')),
  alert_started_at      timestamptz,
  updated_at            timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

create or replace function public.settings_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Rejects unknown time zone names with a clear error.
  perform now() at time zone new.timezone;
  new.updated_at := now();
  if new.alert_active and (tg_op = 'INSERT' or not old.alert_active) then
    new.alert_started_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists settings_before_write on public.settings;
create trigger settings_before_write
  before insert or update on public.settings
  for each row execute function public.settings_before_write();

-- ---------------------------------------------------------------------------
-- Playlists and screens
-- ---------------------------------------------------------------------------
create table if not exists public.playlists (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create or replace function public.new_screen_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  candidate text;
begin
  loop
    candidate := (100000 + floor(random() * 900000))::integer::text;
    exit when not exists (select 1 from public.screens s where s.code = candidate);
  end loop;
  return candidate;
end;
$$;

create table if not exists public.screens (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (length(btrim(name)) between 1 and 60),
  code                text not null unique,
  playlist_id         uuid references public.playlists (id) on delete set null,
  layout              text check (layout in ('dashboard', 'fullscreen')), -- null = use the default from settings
  show_ticker         boolean not null default true,
  reload_requested_at timestamptz,
  created_at          timestamptz not null default now(),
  constraint screens_code_format check (code ~ '^[1-9][0-9]{5}$')
);

-- The column default refers to public.screens, so it is attached after the table exists.
alter table public.screens alter column code set default public.new_screen_code();

-- Heartbeats live in their own table so that a TV checking in every minute
-- does not count as a "content change" for the other TVs.
create table if not exists public.screen_status (
  screen_id    uuid primary key references public.screens (id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  info         jsonb not null default '{}'::jsonb
);

-- ---------------------------------------------------------------------------
-- Media library
-- ---------------------------------------------------------------------------
create table if not exists public.media (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null check (kind in ('image', 'video')),
  storage_path     text not null unique,
  thumb_path       text,
  file_name        text not null default '' check (length(file_name) <= 200),
  mime_type        text not null,
  size_bytes       bigint not null default 0 check (size_bytes >= 0),
  width            integer,
  height           integer,
  duration_seconds numeric(8, 2),
  blur             text check (blur is null or length(blur) <= 12000), -- tiny blurred preview (data: URL) used behind letterboxed media
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Playlist slides
-- ---------------------------------------------------------------------------
create table if not exists public.playlist_items (
  id               uuid primary key default gen_random_uuid(),
  playlist_id      uuid not null references public.playlists (id) on delete cascade,
  position         integer not null default 0,
  kind             text not null check (kind in ('media', 'schedule', 'text')),
  media_id         uuid references public.media (id) on delete cascade,
  duration_seconds integer check (duration_seconds is null or duration_seconds between 3 and 600),
  enabled          boolean not null default true,
  start_date       date,
  end_date         date,
  title            text not null default '' check (length(title) <= 120),
  body             text not null default '' check (length(body) <= 400),
  fit              text not null default 'contain' check (fit in ('contain', 'cover')),
  created_at       timestamptz not null default now(),
  constraint playlist_items_media_needed check (kind <> 'media' or media_id is not null),
  constraint playlist_items_dates check (start_date is null or end_date is null or end_date >= start_date)
);

create index if not exists playlist_items_playlist_position on public.playlist_items (playlist_id, position);
create index if not exists playlist_items_media on public.playlist_items (media_id);

-- ---------------------------------------------------------------------------
-- Calendar
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 40),
  color      text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (length(btrim(title)) between 1 and 120),
  location       text not null default '' check (length(location) <= 80),
  category_id    uuid references public.categories (id) on delete set null,
  event_date     date not null,               -- the date, or the first date of a weekly series
  all_day        boolean not null default false,
  start_time     time,
  end_time       time,
  repeat_weekly  boolean not null default false,
  repeat_days    smallint[] not null default '{}', -- 0 = Sunday ... 6 = Saturday
  repeat_until   date,                        -- null = keeps repeating
  skip_dates     date[] not null default '{}', -- single days removed from a weekly series
  notes          text not null default '' check (length(notes) <= 400),
  created_at     timestamptz not null default now(),
  constraint events_time_needed check (all_day or start_time is not null),
  constraint events_repeat_until check (repeat_until is null or repeat_until >= event_date),
  constraint events_repeat_days check (repeat_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[])
);

create index if not exists events_date on public.events (event_date);

-- ---------------------------------------------------------------------------
-- Today's itinerary (quick daily schedule)
-- ---------------------------------------------------------------------------
create table if not exists public.itinerary_items (
  id         uuid primary key default gen_random_uuid(),
  item_date  date not null,
  start_time time,
  end_time   time,
  title      text not null check (length(btrim(title)) between 1 and 120),
  location   text not null default '' check (length(location) <= 80),
  created_at timestamptz not null default now()
);

create index if not exists itinerary_items_date on public.itinerary_items (item_date);

-- ---------------------------------------------------------------------------
-- Ticker announcements
-- ---------------------------------------------------------------------------
create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  text       text not null check (length(btrim(text)) between 1 and 280),
  enabled    boolean not null default true,
  position   integer not null default 0,
  start_date date,
  end_date   date,
  created_at timestamptz not null default now(),
  constraint announcements_dates check (start_date is null or end_date is null or end_date >= start_date)
);

-- ---------------------------------------------------------------------------
-- Content version: one number that goes up whenever anything the TVs show
-- changes. TVs listen for it over Realtime and also check it every minute.
-- ---------------------------------------------------------------------------
create table if not exists public.content_version (
  id         smallint primary key default 1 check (id = 1),
  version    bigint not null default 1,
  changed_at timestamptz not null default now()
);

insert into public.content_version (id) values (1) on conflict (id) do nothing;

create or replace function public.bump_content_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.content_version
     set version = version + 1,
         changed_at = now()
   where id = 1;
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'settings', 'playlists', 'screens', 'media', 'playlist_items',
    'categories', 'events', 'itinerary_items', 'announcements'
  ]
  loop
    execute format('drop trigger if exists bump_content_version on public.%I', t);
    execute format(
      'create trigger bump_content_version after insert or update or delete on public.%I
         for each statement execute function public.bump_content_version()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'settings', 'playlists', 'screens', 'screen_status', 'media', 'playlist_items',
    'categories', 'events', 'itinerary_items', 'announcements'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Admins manage %s" on public.%I', t, t);
    execute format(
      'create policy "Admins manage %s" on public.%I for all to authenticated
         using ((select public.is_admin())) with check ((select public.is_admin()))', t, t);
    -- Explicit grants, so this works whether or not the project exposes new tables automatically.
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

-- Admins can see the allow-list (to show "who can sign in"); it is changed with SQL only.
alter table public.admin_emails enable row level security;
drop policy if exists "Admins read admin list" on public.admin_emails;
create policy "Admins read admin list" on public.admin_emails for select to authenticated
  using ((select public.is_admin()));
revoke all on public.admin_emails from anon;
revoke insert, update, delete on public.admin_emails from authenticated;
grant select on public.admin_emails to authenticated;

-- Everyone may read the content version number (it is just a counter).
alter table public.content_version enable row level security;
drop policy if exists "Anyone reads content version" on public.content_version;
create policy "Anyone reads content version" on public.content_version for select to anon, authenticated
  using (true);
revoke all on public.content_version from anon, authenticated;
grant select on public.content_version to anon, authenticated;

-- Realtime: broadcast changes of the content version to the TVs.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'content_version'
     )
  then
    alter publication supabase_realtime add table public.content_version;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions the TVs call (no login needed; they only know their screen code)
-- ---------------------------------------------------------------------------
create or replace function public.display_ping(p_code text, p_info jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_screen_id uuid;
  v_version   bigint;
  v_info      jsonb := coalesce(p_info, '{}'::jsonb);
begin
  select s.id into v_screen_id from public.screens s where s.code = p_code;
  if v_screen_id is null then
    return jsonb_build_object('found', false);
  end if;

  if jsonb_typeof(v_info) <> 'object' or pg_column_size(v_info) > 4000 then
    v_info := '{}'::jsonb;
  end if;

  insert into public.screen_status as ss (screen_id, last_seen_at, info)
  values (v_screen_id, now(), v_info)
  on conflict (screen_id) do update
    set last_seen_at = excluded.last_seen_at,
        info = excluded.info;

  select cv.version into v_version from public.content_version cv where cv.id = 1;
  return jsonb_build_object('found', true, 'version', v_version, 'server_time', now());
end;
$$;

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

-- Admin helpers: save a new order in one step (row-level security still applies).
create or replace function public.reorder_playlist_items(p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.playlist_items pi
     set position = t.ord - 1
    from unnest(p_ids) with ordinality as t(id, ord)
   where pi.id = t.id;
$$;

create or replace function public.reorder_announcements(p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.announcements a
     set position = t.ord - 1
    from unnest(p_ids) with ordinality as t(id, ord)
   where a.id = t.id;
$$;

-- Function permissions: TVs may only call the two display functions.
revoke execute on function public.display_ping(text, jsonb) from public;
revoke execute on function public.display_payload(text) from public;
revoke execute on function public.is_admin() from public;
revoke execute on function public.bump_content_version() from public;
revoke execute on function public.new_screen_code() from public;
revoke execute on function public.settings_before_write() from public;
grant execute on function public.display_ping(text, jsonb) to anon, authenticated;
grant execute on function public.display_payload(text) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.new_screen_code() to authenticated;
revoke execute on function public.reorder_playlist_items(uuid[]) from public;
revoke execute on function public.reorder_announcements(uuid[]) from public;
grant execute on function public.reorder_playlist_items(uuid[]) to authenticated;
grant execute on function public.reorder_announcements(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: one public bucket for images, videos, thumbnails and the logo
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media', 'media', true, 50000000,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins read media files" on storage.objects;
drop policy if exists "Admins upload media files" on storage.objects;
drop policy if exists "Admins change media files" on storage.objects;
drop policy if exists "Admins delete media files" on storage.objects;

create policy "Admins read media files" on storage.objects for select to authenticated
  using (bucket_id = 'media' and (select public.is_admin()));
create policy "Admins upload media files" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (select public.is_admin()));
create policy "Admins change media files" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (select public.is_admin()))
  with check (bucket_id = 'media' and (select public.is_admin()));
create policy "Admins delete media files" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Starter content (only added the first time)
-- ---------------------------------------------------------------------------
do $$
declare
  v_playlist uuid;
begin
  if not exists (select 1 from public.playlists) then
    insert into public.playlists (name) values ('Main Playlist') returning id into v_playlist;

    insert into public.playlist_items (playlist_id, position, kind, title, body, duration_seconds)
    values
      (v_playlist, 0, 'text', 'Welcome!', 'Glad you are here. Check the schedule for today''s games and practices.', 10),
      (v_playlist, 1, 'schedule', '', '', 15);
  end if;

  if not exists (select 1 from public.categories) then
    insert into public.categories (name, color, sort_order) values
      ('Game',          '#D62828', 1),
      ('Practice',      '#2A9D8F', 2),
      ('Tournament',    '#F2A900', 3),
      ('Camp / Clinic', '#7B2CBF', 4),
      ('Meeting',       '#457B9D', 5),
      ('Special Event', '#E76F51', 6),
      ('Facility',      '#6C757D', 7);
  end if;
end;
$$;
