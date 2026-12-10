-- =============================================================================
-- TV power hours: the TVs turn off at night and back on in the morning by themselves,
-- and every TV can be turned on or off at once from a phone.
--
-- The TV page works out "on or off" itself from these settings (so it keeps to the
-- times with no internet). The Fire TV app lets the stick sleep while the TVs are off,
-- which turns the TV itself off over HDMI-CEC, and wakes it again at the "on" time.
-- An urgent alert or a live score keeps the TVs on.
-- =============================================================================

alter table public.settings add column if not exists tv_hours_on boolean not null default false;
alter table public.settings add column if not exists tv_on_time time not null default '06:30';
alter table public.settings add column if not exists tv_off_time time not null default '22:00';
-- One character per day, Sunday first: '0111110' = Monday to Friday.
alter table public.settings add column if not exists tv_days text not null default '1111111';
-- "Turn all TVs on/off now": wins over the times until tv_override_until (null = until changed).
alter table public.settings add column if not exists tv_power_override text not null default '';
alter table public.settings add column if not exists tv_override_at timestamptz;
alter table public.settings add column if not exists tv_override_until timestamptz;

alter table public.settings drop constraint if exists settings_tv_times_check;
alter table public.settings add constraint settings_tv_times_check check (tv_off_time > tv_on_time);
alter table public.settings drop constraint if exists settings_tv_days_check;
alter table public.settings add constraint settings_tv_days_check check (tv_days ~ '^[01]{7}$' and position('1' in tv_days) > 0);
alter table public.settings drop constraint if exists settings_tv_power_override_check;
alter table public.settings add constraint settings_tv_power_override_check check (tv_power_override in ('', 'on', 'off'));

-- ---------------------------------------------------------------------------
-- When the TVs next turn on by the schedule, after p_at (null if never).
-- ---------------------------------------------------------------------------
create or replace function lobby_private.tv_next_on(p_at timestamptz)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  st      public.settings%rowtype;
  v_local timestamp;
  v_day   date;
begin
  select * into st from public.settings s where s.id = 1;
  v_local := p_at at time zone st.timezone;
  for i in 0..7 loop
    v_day := v_local::date + i;
    if substr(st.tv_days, extract(dow from v_day)::int + 1, 1) = '1' and (i > 0 or v_local::time < st.tv_on_time) then
      return (v_day + st.tv_on_time) at time zone st.timezone;
    end if;
  end loop;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Are the TVs on at p_at? {on, reason, until}. Kept in step with src/shared/power.ts.
--   reason: 'always' (no power hours), 'schedule', 'override' (turned on/off from the website),
--           'alert' (an urgent alert keeps them on), 'score' (a live score keeps them on)
--   until:  when that changes next, if known
-- ---------------------------------------------------------------------------
create or replace function lobby_private.tv_power(p_at timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  st         public.settings%rowtype;
  v_local    timestamp;
  v_override boolean;
  v_on       boolean;
  v_reason   text;
  v_until    timestamptz;
  v_score_at timestamptz;
begin
  select * into st from public.settings s where s.id = 1;
  v_local := p_at at time zone st.timezone;
  v_override := st.tv_power_override in ('on', 'off')
    and (st.tv_override_at is null or st.tv_override_at <= p_at)
    and (st.tv_override_until is null or st.tv_override_until > p_at);

  if v_override then
    v_on := st.tv_power_override = 'on';
    v_reason := 'override';
    v_until := st.tv_override_until;
  elsif st.tv_hours_on then
    v_reason := 'schedule';
    v_on := substr(st.tv_days, extract(dow from v_local)::int + 1, 1) = '1'
      and v_local::time >= st.tv_on_time and v_local::time < st.tv_off_time;
    v_until := case when v_on then (v_local::date + st.tv_off_time) at time zone st.timezone else lobby_private.tv_next_on(p_at) end;
  else
    v_on := true;
    v_reason := 'always';
  end if;

  if not v_on then
    select sb.updated_at into v_score_at from public.scoreboard sb where sb.id = 1 and sb.active;
    if st.alert_active and btrim(st.alert_text) <> '' then
      v_on := true;
      v_reason := 'alert';
      v_until := null;
    elsif not v_override and v_score_at is not null and v_score_at > p_at - interval '4 hours' then
      -- A score nobody has touched for 4 hours goes away by itself (as on the TV).
      v_on := true;
      v_reason := 'score';
      v_until := v_score_at + interval '4 hours';
    end if;
  end if;

  return jsonb_build_object('on', v_on, 'reason', v_reason, 'until', v_until);
end;
$$;
revoke all on function lobby_private.tv_next_on(timestamptz) from public;
revoke all on function lobby_private.tv_power(timestamptz) from public;

-- ---------------------------------------------------------------------------
-- The Fire TV app asks this (through /api/power) while the stick sleeps: is it time to wake up?
-- ---------------------------------------------------------------------------
create or replace function public.display_power(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_version bigint;
begin
  if not exists (select 1 from public.screens s where s.code = p_code) then
    return jsonb_build_object('found', false);
  end if;
  select cv.version into v_version from public.content_version cv where cv.id = 1;
  return lobby_private.tv_power(now()) || jsonb_build_object('found', true, 'version', v_version, 'server_time', now());
end;
$$;
revoke execute on function public.display_power(text) from public;
grant execute on function public.display_power(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- "Turn all TVs off now" / "on now" / "back to the usual times", from the website.
--   off:  until the next usual "on" time (or until turned on, with no power hours)
--   on:   until today's usual "off" time (2 hours if that has passed); with no power hours
--         or during the usual hours this simply goes back to the usual times
-- Returns the settings row.
-- ---------------------------------------------------------------------------
create or replace function public.tv_power_now(p_state text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  st      public.settings%rowtype;
  v_local timestamp;
  v_until timestamptz;
  v_state text := p_state;
begin
  if not public.is_admin() then
    raise exception 'Only admins can turn the TVs on or off.' using errcode = '42501';
  end if;
  if v_state not in ('on', 'off', 'auto') then
    raise exception 'Unknown TV power choice: %', p_state using errcode = '22023';
  end if;

  select * into st from public.settings s where s.id = 1;
  v_local := now() at time zone st.timezone;

  if v_state = 'off' then
    v_until := case when st.tv_hours_on then lobby_private.tv_next_on(now()) end;
  elsif v_state = 'on' then
    if not st.tv_hours_on
       or (substr(st.tv_days, extract(dow from v_local)::int + 1, 1) = '1'
           and v_local::time >= st.tv_on_time and v_local::time < st.tv_off_time) then
      v_state := 'auto';
    elsif v_local::time < st.tv_off_time then
      v_until := (v_local::date + st.tv_off_time) at time zone st.timezone;
    else
      v_until := now() + interval '2 hours';
    end if;
  end if;

  update public.settings
     set tv_power_override = case when v_state = 'auto' then '' else v_state end,
         tv_override_at = case when v_state = 'auto' then null else now() end,
         tv_override_until = case when v_state = 'auto' then null else v_until end
   where id = 1
  returning * into st;
  return to_jsonb(st);
end;
$$;
revoke execute on function public.tv_power_now(text) from public, anon;
grant execute on function public.tv_power_now(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Phone notifications: a TV that is asleep for the night is not "offline". After the TVs
-- turn on, give them 15 minutes to wake up before telling anyone one didn't.
-- ---------------------------------------------------------------------------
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
  v_quiet := v_local >= time '22:00' or v_local < time '06:00'
    or not (lobby_private.tv_power(now()) ->> 'on')::boolean
    or not (lobby_private.tv_power(now() - interval '15 minutes') ->> 'on')::boolean;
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
