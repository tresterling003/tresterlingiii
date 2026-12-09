-- Lobby TV: game day features.
--   * New text slide templates: Scrolling Text and Records Board.
--   * Live score, kept from a phone and shown on every TV.
--   * Automatic weather warnings (a setting; the TVs ask the National Weather Service).
--   * Phone notifications when a TV goes offline or comes back, and for weather warnings.
--   * Calendars that update themselves (game schedules from an iCal link).
-- Safe to run more than once.

alter table public.playlist_items drop constraint if exists playlist_items_template_check;
alter table public.playlist_items add constraint playlist_items_template_check
  check (template in (
    'classic', 'center', 'split', 'game', 'stat', 'countdown', 'quote', 'poster',
    'bigtype', 'spotlight', 'score', 'minimal', 'scroll', 'records'
  ));

-- ---------------------------------------------------------------------------
-- Live score: one scoreboard, updated from a phone during a game. While it is on,
-- every TV shows it (a score box in the corner, or the whole screen).
-- ---------------------------------------------------------------------------
create table if not exists public.scoreboard (
  id          smallint primary key default 1 check (id = 1),
  active      boolean not null default false,
  sport       text not null default 'basketball'
              check (sport in ('basketball', 'football', 'volleyball', 'soccer', 'baseball', 'softball', 'other')),
  home_name   text not null default '' check (length(home_name) <= 24),
  away_name   text not null default '' check (length(away_name) <= 24),
  home_score  integer not null default 0 check (home_score between 0 and 999),
  away_score  integer not null default 0 check (away_score between 0 and 999),
  period      text not null default '' check (length(period) <= 20),
  display     text not null default 'corner' check (display in ('corner', 'full')),
  note        text not null default '' check (length(note) <= 60),
  away_color  text not null default '' check (away_color = '' or away_color ~ '^#[0-9A-Fa-f]{6}$'),
  updated_at  timestamptz not null default now()
);
insert into public.scoreboard (id) values (1) on conflict (id) do nothing;

alter table public.scoreboard enable row level security;
drop policy if exists "Admins manage scoreboard" on public.scoreboard;
create policy "Admins manage scoreboard" on public.scoreboard for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.scoreboard from anon;
grant select, insert, update on public.scoreboard to authenticated;

create or replace function public.scoreboard_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists scoreboard_before_write on public.scoreboard;
create trigger scoreboard_before_write before insert or update on public.scoreboard
  for each row execute function public.scoreboard_before_write();

drop trigger if exists bump_content_version on public.scoreboard;
create trigger bump_content_version after insert or update or delete on public.scoreboard
  for each statement execute function public.bump_content_version();

-- One tap on a score button. Adds in the database, so two people scoring at once never undo each other.
create or replace function public.score_add(p_side text, p_points integer)
returns public.scoreboard
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_row public.scoreboard;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change the score' using errcode = '42501';
  end if;
  if p_side not in ('home', 'away') or p_points is null or p_points not between -10 and 10 then
    raise exception 'Not a valid score change' using errcode = '22023';
  end if;
  update public.scoreboard sb
     set home_score = case when p_side = 'home' then greatest(0, least(999, sb.home_score + p_points)) else sb.home_score end,
         away_score = case when p_side = 'away' then greatest(0, least(999, sb.away_score + p_points)) else sb.away_score end,
         updated_at = now()
   where sb.id = 1
  returning * into v_row;
  return v_row;
end;
$$;
revoke execute on function public.score_add(text, integer) from public, anon;
grant execute on function public.score_add(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Automatic weather warnings from the National Weather Service, for the weather place.
--   off: never   warnings: warnings only (the default)   all: also watches and advisories
-- ---------------------------------------------------------------------------
alter table public.settings add column if not exists weather_alerts text not null default 'warnings';
alter table public.settings drop constraint if exists settings_weather_alerts_check;
alter table public.settings add constraint settings_weather_alerts_check check (weather_alerts in ('off', 'warnings', 'all'));

-- ---------------------------------------------------------------------------
-- Phone notifications (web push): each admin's phones and computers that asked for them.
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint        text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh          text not null check (length(p256dh) between 20 and 200),
  auth_key        text not null check (length(auth_key) between 8 and 100),
  device          text not null default '' check (length(device) <= 80),
  notify_screens  boolean not null default true,
  notify_weather  boolean not null default true,
  created_at      timestamptz not null default now(),
  last_sent_at    timestamptz
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists "Admins see their own devices" on public.push_subscriptions;
create policy "Admins see their own devices" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_admin()));
drop policy if exists "Admins change their own devices" on public.push_subscriptions;
create policy "Admins change their own devices" on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_admin()))
  with check (user_id = (select auth.uid()) and (select public.is_admin()));
drop policy if exists "Admins remove their own devices" on public.push_subscriptions;
create policy "Admins remove their own devices" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_admin()));
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant update (notify_screens, notify_weather) on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- Turning notifications on. A phone that was set up under another account moves to this one.
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_device text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can get notifications' using errcode = '42501';
  end if;
  delete from public.push_subscriptions ps where ps.endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_key, device)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_device, ''), 80))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Background checks (every minute): server-only state. No policies, so only the server key
-- can read it (it holds the key that signs notifications).
-- ---------------------------------------------------------------------------
create table if not exists public.background_state (
  id                smallint primary key default 1 check (id = 1),
  last_tick_at      timestamptz,
  last_calendar_at  timestamptz,
  vapid_public_key  text,
  vapid_private_key text,
  weather_sent      jsonb not null default '[]'::jsonb
);
insert into public.background_state (id) values (1) on conflict (id) do nothing;
alter table public.background_state enable row level security;
revoke all on public.background_state from anon, authenticated;
grant all on public.background_state to service_role;

-- What the server last knew about each TV, to notice when one goes offline or comes back.
create table if not exists public.screen_watch (
  screen_id uuid primary key references public.screens (id) on delete cascade,
  online    boolean not null,
  since     timestamptz not null default now(),
  told      boolean not null default false
);
alter table public.screen_watch enable row level security;
revoke all on public.screen_watch from anon, authenticated;
grant all on public.screen_watch to service_role;

-- At most one background check every 50 seconds, however often it is called.
create or replace function public.lobby_tick_claim()
returns jsonb
language sql
volatile
security definer
set search_path = ''
as $$
  update public.background_state bs
     set last_tick_at = now()
   where bs.id = 1
     and (bs.last_tick_at is null or bs.last_tick_at < now() - interval '50 seconds')
  returning jsonb_build_object(
    'calendar_due', bs.last_calendar_at is null or bs.last_calendar_at < now() - interval '55 minutes',
    'timezone', (select st.timezone from public.settings st where st.id = 1)
  );
$$;
revoke execute on function public.lobby_tick_claim() from public, anon, authenticated;
grant execute on function public.lobby_tick_claim() to service_role;

-- Which TVs went offline (no check-in for 5 minutes) or came back. Between 10 PM and 6 AM
-- nobody is woken up: a TV still offline at 6 AM is reported then.
create or replace function public.lobby_screen_check()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_local  time;
  v_quiet  boolean;
  v_online boolean;
  v_out    jsonb := '[]'::jsonb;
  r        record;
begin
  select (now() at time zone st.timezone)::time into v_local from public.settings st where st.id = 1;
  v_quiet := v_local >= time '22:00' or v_local < time '06:00';
  for r in
    select s.id, s.name, ss.last_seen_at, w.online as was_online, w.since, w.told, (w.screen_id is not null) as known
      from public.screens s
      left join public.screen_status ss on ss.screen_id = s.id
      left join public.screen_watch w on w.screen_id = s.id
  loop
    v_online := r.last_seen_at is not null and r.last_seen_at > now() - interval '5 minutes';
    if not r.known then
      -- First look at this TV: just remember it.
      insert into public.screen_watch (screen_id, online, since, told)
      values (r.id, v_online, coalesce(r.last_seen_at, now()), not v_online);
    elsif v_online and not r.was_online then
      -- Back online. If people were told it was offline, tell them it's back (in quiet hours, at 6 AM:
      -- told stays true until then).
      update public.screen_watch set online = true, since = now(), told = r.told and v_quiet where screen_id = r.id;
      if r.told and not v_quiet then
        v_out := v_out || jsonb_build_object('screen', r.name, 'event', 'online', 'since', r.since);
      end if;
    elsif v_online and r.told and not v_quiet then
      update public.screen_watch set told = false where screen_id = r.id;
      v_out := v_out || jsonb_build_object('screen', r.name, 'event', 'online', 'since', r.since);
    elsif not v_online and r.was_online then
      update public.screen_watch set online = false, since = coalesce(r.last_seen_at, now()), told = not v_quiet
       where screen_id = r.id;
      if not v_quiet then
        v_out := v_out || jsonb_build_object('screen', r.name, 'event', 'offline', 'since', coalesce(r.last_seen_at, now()));
      end if;
    elsif not v_online and not r.told and not v_quiet then
      update public.screen_watch set told = true where screen_id = r.id;
      v_out := v_out || jsonb_build_object('screen', r.name, 'event', 'offline', 'since', r.since);
    end if;
  end loop;
  return v_out;
end;
$$;
revoke execute on function public.lobby_screen_check() from public, anon, authenticated;
grant execute on function public.lobby_screen_check() to service_role;

-- ---------------------------------------------------------------------------
-- Calendars that update themselves: game schedules from an online calendar (iCal / .ics link).
-- The events they bring in are kept in step with the calendar every hour.
-- ---------------------------------------------------------------------------
create table if not exists public.calendar_feeds (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(btrim(name)) between 1 and 60),
  url             text not null check (url ~* '^(https?|webcal)://' and length(url) <= 1000),
  category_id     uuid references public.categories (id) on delete set null,
  enabled         boolean not null default true,
  last_synced_at  timestamptz,
  last_error      text not null default '' check (length(last_error) <= 300),
  event_count     integer not null default 0,
  created_at      timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
drop policy if exists "Admins manage calendar_feeds" on public.calendar_feeds;
create policy "Admins manage calendar_feeds" on public.calendar_feeds for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.calendar_feeds from anon;
grant select, insert, update, delete on public.calendar_feeds to authenticated;
grant all on public.calendar_feeds to service_role;

alter table public.events add column if not exists feed_id uuid references public.calendar_feeds (id) on delete cascade;
alter table public.events add column if not exists feed_uid text;
alter table public.events drop constraint if exists events_feed_uid_length;
alter table public.events add constraint events_feed_uid_length check (feed_uid is null or length(feed_uid) <= 400);
create unique index if not exists events_feed_uid on public.events (feed_id, feed_uid) where feed_id is not null;

-- Replaces a calendar's events with what it holds now (or records why it couldn't be read).
create or replace function public.lobby_feed_replace(p_feed uuid, p_events jsonb, p_error text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count    integer := 0;
  v_category uuid;
begin
  select f.category_id into v_category from public.calendar_feeds f where f.id = p_feed;
  if not found then
    return 0;
  end if;
  if p_error is not null then
    update public.calendar_feeds set last_error = left(p_error, 300), last_synced_at = now() where id = p_feed;
    return 0;
  end if;

  delete from public.events e
   where e.feed_id = p_feed
     and e.feed_uid not in (select x ->> 'uid' from jsonb_array_elements(p_events) x);

  insert into public.events (feed_id, feed_uid, title, location, notes, category_id, event_date, all_day, start_time, end_time)
  select p_feed,
         left(x ->> 'uid', 400),
         left(coalesce(nullif(btrim(x ->> 'title'), ''), 'Event'), 120),
         left(coalesce(x ->> 'location', ''), 80),
         left(coalesce(x ->> 'notes', ''), 400),
         v_category,
         (x ->> 'date')::date,
         coalesce((x ->> 'all_day')::boolean, false) or nullif(x ->> 'start', '') is null,
         nullif(x ->> 'start', '')::time,
         nullif(x ->> 'end', '')::time
    from jsonb_array_elements(p_events) x
  on conflict (feed_id, feed_uid) where feed_id is not null do update
     set title = excluded.title,
         location = excluded.location,
         notes = excluded.notes,
         category_id = excluded.category_id,
         event_date = excluded.event_date,
         all_day = excluded.all_day,
         start_time = excluded.start_time,
         end_time = excluded.end_time
   where (public.events.title, public.events.location, public.events.notes, public.events.category_id,
          public.events.event_date, public.events.all_day, public.events.start_time, public.events.end_time)
         is distinct from
         (excluded.title, excluded.location, excluded.notes, excluded.category_id,
          excluded.event_date, excluded.all_day, excluded.start_time, excluded.end_time);

  select count(*) into v_count from public.events e where e.feed_id = p_feed;
  update public.calendar_feeds set last_error = '', last_synced_at = now(), event_count = v_count where id = p_feed;
  return v_count;
end;
$$;
revoke execute on function public.lobby_feed_replace(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.lobby_feed_replace(uuid, jsonb, text) to service_role;

-- ---------------------------------------------------------------------------
-- The TV's data: as before, plus the live score while it is on.
-- ---------------------------------------------------------------------------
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
    'score', (
      select jsonb_build_object(
        'sport', sb.sport,
        'home_name', sb.home_name,
        'away_name', sb.away_name,
        'home_score', sb.home_score,
        'away_score', sb.away_score,
        'period', sb.period,
        'display', sb.display,
        'note', sb.note,
        'away_color', sb.away_color,
        'updated_at', sb.updated_at
      )
      from public.scoreboard sb
      where sb.id = 1 and sb.active
    ),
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
