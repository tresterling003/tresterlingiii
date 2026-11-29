-- =============================================================================
-- RaiderRecruit — School lookup and season stats (PROPOSED)
--
-- Coaches an athlete adds with "Add a school" come from the school's official
-- athletics staff page. Every looked-up coach keeps the page it was read from
-- and the date it was checked, so nothing on the list is unsourced. Typed-in
-- coaches have no source and the app labels them "added by hand".
-- =============================================================================

alter table recruiting_contacts
  add column coach_phone        text check (char_length(coach_phone) <= 30),
  add column coach_x_handle     text check (coach_x_handle ~ '^[A-Za-z0-9_]{1,15}$'),
  add column coach_profile_url  text check (coach_profile_url ~ '^https?://' and char_length(coach_profile_url) <= 300),
  add column conference         text check (char_length(conference) <= 80),
  -- The rest of the staff page, so the athlete can switch coaches later.
  add column other_coaches      jsonb not null default '[]'::jsonb
                                check (jsonb_typeof(other_coaches) = 'array' and jsonb_array_length(other_coaches) <= 40),
  add column coach_source_url   text check (coach_source_url ~ '^https://' and char_length(coach_source_url) <= 300),
  add column coach_checked_on   date,
  -- A source always has a checked date, and the other way round.
  add constraint coach_source_dated check ((coach_source_url is null) = (coach_checked_on is null)),
  add constraint coach_email_format check (coach_email is null or coach_email = '' or coach_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[a-z]{2,}$');

-- -----------------------------------------------------------------------------
-- Season stats (position-specific boxes; the app also keeps a one-line summary)
-- -----------------------------------------------------------------------------
create table athlete_season_stats (
  athlete_id      uuid not null references athletes(id) on delete cascade,
  season          smallint not null check (season between 2015 and 2040),
  position_group  text not null check (position_group in ('QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'SPEC', 'ATH')),
  stats           jsonb not null check (jsonb_typeof(stats) = 'object'),
  summary         text check (char_length(summary) <= 300),
  updated_at      timestamptz not null default now(),
  primary key (athlete_id, season)
);
create trigger athlete_season_stats_touch before update on athlete_season_stats for each row execute function touch_updated_at();

alter table athlete_season_stats enable row level security;
-- The athlete owns their stats; the coordinator, an assigned coach and a linked guardian can read them.
create policy season_stats_read   on athlete_season_stats for select using (can_read_athlete(athlete_id));
create policy season_stats_insert on athlete_season_stats for insert with check (owns_athlete(athlete_id));
create policy season_stats_update on athlete_season_stats for update using (owns_athlete(athlete_id)) with check (owns_athlete(athlete_id));
create policy season_stats_delete on athlete_season_stats for delete using (owns_athlete(athlete_id));

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant select, insert, update, delete on athlete_season_stats to authenticated;
  end if;
end $$;
