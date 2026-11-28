-- =============================================================================
-- RaiderRecruit — foundation schema (PROPOSED, Phase 1)
--
-- Target: PostgreSQL 15+ on Supabase (or any Postgres whose auth layer exposes
-- the signed-in user's id through auth.uid()). Not yet applied to any
-- production database. Validated by `npm run db:check` (PGlite).
--
-- Security model
--   • Every table has row-level security (RLS) enabled. The database itself
--     enforces who can read and write each row; the UI is never trusted.
--   • Helper functions below are SECURITY DEFINER with a fixed search_path so
--     policies can check roles without recursive RLS lookups.
--   • Academic data lives in its own table with a stricter read policy.
--   • Server-side jobs (reminders, email delivery) use the service role, which
--     bypasses RLS and must never be exposed to the browser.
--   • The audit log is append-only.
-- See docs/DATABASE.md for the permission matrix and privacy boundaries.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------
create type app_role as enum ('athlete', 'coordinator', 'assistant_coach', 'parent');
create type onboarding_status as enum ('not_started', 'in_progress', 'complete');
create type measurement_kind as enum ('forty', 'shuttle', 'vertical', 'broad');
create type measurement_source as enum ('self_reported', 'verified');
create type college_division as enum ('FBS', 'FCS', 'D2', 'D3', 'NAIA', 'JUCO');
create type recruiting_status as enum (
  'interested', 'not_contacted', 'contacted', 'awaiting_response', 'follow_up_due',
  'coach_responded', 'active_communication', 'recruiting_interest', 'visit_scheduled',
  'offer_received', 'committed', 'no_longer_pursuing'
);
create type contact_channel as enum ('email', 'social_dm', 'phone', 'text', 'in_person', 'camp', 'questionnaire', 'other');
create type notification_category as enum ('assignment', 'deadline', 'camp', 'follow_up', 'announcement', 'profile', 'system', 'roster');
create type delivery_channel as enum ('in_app', 'email', 'web_push');
create type delivery_status as enum ('queued', 'sent', 'delivered', 'failed', 'skipped');

-- ---------------------------------------------------------------------------
-- Program and people
-- ---------------------------------------------------------------------------
create table programs (
  id            uuid primary key default gen_random_uuid(),
  school_name   text not null,
  program_name  text not null,
  app_name      text not null default 'RaiderRecruit',
  time_zone     text not null default 'America/Chicago',
  branding      jsonb not null default '{}'::jsonb,   -- approved logo path, colors
  created_at    timestamptz not null default now()
);

-- One row per signed-in person. id = the auth provider's user id.
create table profiles (
  id              uuid primary key,
  program_id      uuid not null references programs(id),
  role            app_role not null,
  display_name    text not null check (char_length(display_name) between 1 and 80),
  email           text not null,
  status          text not null default 'active' check (status in ('active', 'disabled')),
  created_at      timestamptz not null default now(),
  last_active_at  timestamptz
);
create index profiles_program_idx on profiles (program_id, role);

create table athletes (
  id                       uuid primary key default gen_random_uuid(),
  profile_id               uuid not null unique references profiles(id) on delete cascade,
  program_id               uuid not null references programs(id),
  first_name               text not null default '' check (char_length(first_name) <= 40),
  last_name                text not null default '' check (char_length(last_name) <= 40),
  grad_year                smallint check (grad_year between 2020 and 2045),
  grade_level              smallint check (grade_level between 9 and 12),
  primary_position         text check (char_length(primary_position) <= 4),
  secondary_position       text check (char_length(secondary_position) <= 4),
  jersey_number            text check (jersey_number ~ '^[0-9]{0,2}$'),
  onboarding_status        onboarding_status not null default 'not_started',
  onboarding_step          smallint not null default 0 check (onboarding_step between 0 and 10),
  onboarding_completed_at  timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index athletes_program_idx on athletes (program_id, grad_year);

create table athlete_athletic (
  athlete_id     uuid primary key references athletes(id) on delete cascade,
  height_in      smallint check (height_in between 48 and 96),
  weight_lb      smallint check (weight_lb between 80 and 400),
  stats          text check (char_length(stats) <= 1200),
  awards         text check (char_length(awards) <= 1200),
  varsity_years  smallint check (varsity_years between 0 and 4),
  other_sports   text check (char_length(other_sports) <= 200),
  updated_at     timestamptz not null default now()
);

-- Measurement history. Athletes add self-reported rows; only a coordinator
-- can mark a row verified. The current value is the latest row per kind.
create table athlete_measurements (
  id           uuid primary key default gen_random_uuid(),
  athlete_id   uuid not null references athletes(id) on delete cascade,
  kind         measurement_kind not null,
  value        numeric(6, 2) not null check (value > 0),
  source       measurement_source not null default 'self_reported',
  measured_on  date,
  verified_by  uuid references profiles(id),
  verified_at  timestamptz,
  created_at   timestamptz not null default now(),
  check ((source = 'verified') = (verified_by is not null and verified_at is not null))
);
create index athlete_measurements_idx on athlete_measurements (athlete_id, kind, created_at desc);

-- PRIVATE: academic records. Readable by the athlete and their coordinator only.
create table athlete_academics (
  athlete_id          uuid primary key references athletes(id) on delete cascade,
  gpa                 numeric(5, 2) check (gpa >= 0),
  gpa_scale           text not null default '4.0' check (gpa_scale in ('4.0', '5.0', '6.0', '100')),
  intended_major      text check (char_length(intended_major) <= 80),
  academic_interests  text check (char_length(academic_interests) <= 400),
  sat                 smallint check (sat between 400 and 1600),
  act                 smallint check (act between 1 and 36),
  eligibility_status  text check (eligibility_status in ('not_started', 'learning', 'registered', 'unsure')),
  updated_at          timestamptz not null default now()
);

create table athlete_recruiting (
  athlete_id               uuid primary key references athletes(id) on delete cascade,
  hudl_url                 text check (hudl_url ~ '^https?://'),
  highlight_url            text check (highlight_url ~ '^https?://'),
  social_x                 text check (social_x ~ '^[A-Za-z0-9_.]{1,30}$'),
  social_instagram         text check (social_instagram ~ '^[A-Za-z0-9_.]{1,30}$'),
  social_other             text check (social_other ~ '^https?://'),
  schools_contacted_note   text check (char_length(schools_contacted_note) <= 1000),
  existing_interest        text check (char_length(existing_interest) <= 1000),
  offers_note              text check (char_length(offers_note) <= 600),
  goals                    text check (char_length(goals) <= 1000),
  preferred_locations      text check (char_length(preferred_locations) <= 300),
  travel_preference        text check (travel_preference in ('close_to_home', 'in_state', 'regional', 'anywhere', 'unsure')),
  preferred_divisions      college_division[] not null default '{}',
  aid_importance           text check (aid_importance in ('essential', 'important', 'somewhat', 'unsure')),
  financial_notes          text check (char_length(financial_notes) <= 600),   -- private
  updated_at               timestamptz not null default now()
);

-- Opt-in visibility for a future public recruiting page. Default: nothing public.
create table athlete_visibility (
  athlete_id  uuid not null references athletes(id) on delete cascade,
  field_key   text not null check (field_key in (
    'name', 'gradYear', 'positions', 'jerseyNumber', 'heightWeight', 'measurements', 'stats',
    'awards', 'hudlUrl', 'highlightUrl', 'socials', 'gpa', 'testScores', 'intendedMajor')),
  is_public   boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (athlete_id, field_key)
);

-- FUTURE (assistant coaches): which athletes a position coach may view.
create table coach_athlete_assignments (
  coach_profile_id  uuid not null references profiles(id) on delete cascade,
  athlete_id        uuid not null references athletes(id) on delete cascade,
  created_by        uuid references profiles(id),
  created_at        timestamptz not null default now(),
  primary key (coach_profile_id, athlete_id)
);

-- FUTURE (parents/guardians): verified links and explicit academic consent.
create table guardian_links (
  guardian_profile_id  uuid not null references profiles(id) on delete cascade,
  athlete_id           uuid not null references athletes(id) on delete cascade,
  relationship         text not null check (char_length(relationship) <= 40),
  verified_at          timestamptz,           -- link only takes effect once verified
  academic_consent     boolean not null default false,
  created_at           timestamptz not null default now(),
  primary key (guardian_profile_id, athlete_id)
);

-- ---------------------------------------------------------------------------
-- College reference data (Phase 5). Every record must carry a source and a
-- last-verified date — no fabricated programs or coach contacts.
-- ---------------------------------------------------------------------------
create table colleges (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  division           college_division not null,
  conference         text,
  city               text,
  state              char(2),
  is_public          boolean,
  website_url        text,
  athletics_url      text,
  questionnaire_url  text,
  source_url         text not null,
  last_verified_on   date not null,
  verified_by        uuid references profiles(id),
  is_active          boolean not null default true,
  created_at         timestamptz not null default now()
);
create unique index colleges_name_state_uq on colleges (lower(name), state);

create table college_staff (
  id                uuid primary key default gen_random_uuid(),
  college_id        uuid not null references colleges(id) on delete cascade,
  full_name         text not null,
  title             text not null,
  email             text,
  phone             text,
  source_url        text not null,
  last_verified_on  date not null,
  created_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Recruiting contact tracker (Phase 3)
-- ---------------------------------------------------------------------------
create table recruiting_contacts (
  id                   uuid primary key default gen_random_uuid(),
  athlete_id           uuid not null references athletes(id) on delete cascade,
  college_id           uuid references colleges(id),
  school_name          text not null check (char_length(school_name) between 1 and 120),
  -- Normalized name prevents duplicate records for the same school.
  school_key           text generated always as (regexp_replace(lower(replace(school_name, '&', 'and')), '[^a-z0-9]', '', 'g')) stored,
  division             college_division,
  college_staff_id     uuid references college_staff(id),
  coach_name           text,
  coach_title          text,
  coach_email          text,
  status               recruiting_status not null default 'interested',
  first_contacted_on   date,
  last_contacted_on    date,
  follow_up_on         date,
  questionnaire_status text not null default 'not_started' check (questionnaire_status in ('not_started', 'submitted', 'not_available')),
  camp_attended        boolean not null default false,
  visit_status         text not null default 'none' check (visit_status in ('none', 'requested', 'scheduled', 'completed')),
  interest_level       text not null default 'none' check (interest_level in ('none', 'low', 'medium', 'high')),
  offer_received       boolean not null default false,
  notes                text check (char_length(notes) <= 4000),
  next_action          text check (char_length(next_action) <= 400),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (athlete_id, school_key)
);
create index recruiting_contacts_follow_up_idx on recruiting_contacts (follow_up_on) where status not in ('committed', 'no_longer_pursuing');

create table contact_interactions (
  id                uuid primary key default gen_random_uuid(),
  contact_id        uuid not null references recruiting_contacts(id) on delete cascade,
  athlete_id        uuid not null references athletes(id) on delete cascade,
  occurred_on       date not null,
  channel           contact_channel not null,
  direction         text not null check (direction in ('outbound', 'inbound')),
  summary           text not null check (char_length(summary) between 1 and 2000),
  email_message_id  uuid,                    -- set when sent through the Email Center (Phase 6)
  logged_by         uuid references profiles(id),
  created_at        timestamptz not null default now()
);
create index contact_interactions_contact_idx on contact_interactions (contact_id, occurred_on desc);

-- ---------------------------------------------------------------------------
-- Roadmap, assignments, announcements (Phases 2 & 4)
-- ---------------------------------------------------------------------------
create table roadmap_tasks (
  id                   uuid primary key default gen_random_uuid(),
  program_id           uuid not null references programs(id),
  grade_level          smallint not null check (grade_level between 9 and 12),
  title                text not null,
  instructions         text,
  resources            jsonb not null default '[]'::jsonb,
  -- Guidance that depends on governing-body rules must cite a source and a date.
  source_url           text,
  source_verified_on   date,
  requires_submission  boolean not null default false,
  requires_approval    boolean not null default false,
  sort_order           integer not null default 0,
  is_active            boolean not null default true,
  updated_by           uuid references profiles(id),
  updated_at           timestamptz not null default now(),
  check ((source_url is null) = (source_verified_on is null))
);

create table assignments (
  id                   uuid primary key default gen_random_uuid(),
  program_id           uuid not null references programs(id),
  roadmap_task_id      uuid references roadmap_tasks(id),
  title                text not null check (char_length(title) between 1 and 140),
  description          text,
  due_on               date,
  audience             jsonb not null,       -- e.g. {"grades":[11]} or {"athleteIds":[…]}
  requires_submission  boolean not null default false,
  requires_approval    boolean not null default false,
  created_by           uuid not null references profiles(id),
  created_at           timestamptz not null default now()
);

create table assignment_recipients (
  assignment_id   uuid not null references assignments(id) on delete cascade,
  athlete_id      uuid not null references athletes(id) on delete cascade,
  status          text not null default 'assigned' check (status in ('assigned', 'submitted', 'approved', 'returned', 'complete')),
  submission_url  text,
  submitted_at    timestamptz,
  reviewed_by     uuid references profiles(id),
  reviewed_at     timestamptz,
  feedback        text,
  primary key (assignment_id, athlete_id)
);

create table announcements (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references programs(id),
  title       text not null check (char_length(title) between 1 and 140),
  body        text not null check (char_length(body) <= 4000),
  link_url    text,
  priority    text not null default 'normal' check (priority in ('normal', 'high')),
  audience    jsonb not null default '{"all":true}'::jsonb,
  publish_at  timestamptz not null default now(),
  created_by  uuid not null references profiles(id),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Notifications (Phase 4). dedupe_key guarantees one notification per event
-- per recipient, so scheduled jobs can safely re-run.
-- ---------------------------------------------------------------------------
create table notifications (
  id               uuid primary key default gen_random_uuid(),
  recipient_id     uuid not null references profiles(id) on delete cascade,
  program_id       uuid not null references programs(id),
  category         notification_category not null,
  title            text not null check (char_length(title) between 1 and 140),
  body             text not null check (char_length(body) <= 1000),
  link_url         text,
  priority         text not null default 'normal' check (priority in ('normal', 'high')),
  source_type      text,                    -- 'assignment', 'contact', 'camp', 'announcement'…
  source_id        uuid,
  dedupe_key       text not null,           -- e.g. 'follow_up:<contact_id>:2026-11-26'
  scheduled_for    timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  read_at          timestamptz,
  acknowledged_at  timestamptz,
  unique (recipient_id, dedupe_key)
);
create index notifications_inbox_idx on notifications (recipient_id, created_at desc);

create table notification_deliveries (
  id                   uuid primary key default gen_random_uuid(),
  notification_id      uuid not null references notifications(id) on delete cascade,
  channel              delivery_channel not null,
  status               delivery_status not null default 'queued',
  attempts             smallint not null default 0,
  next_attempt_at      timestamptz,
  last_error           text,
  provider_message_id  text,
  sent_at              timestamptz,
  delivered_at         timestamptz,
  created_at           timestamptz not null default now(),
  unique (notification_id, channel)
);

create table notification_preferences (
  profile_id     uuid primary key references profiles(id) on delete cascade,
  email_enabled  boolean not null default false,
  push_enabled   boolean not null default false,
  quiet_start    time,
  quiet_end      time,
  time_zone      text not null default 'America/Chicago',
  categories     jsonb not null default '{}'::jsonb,
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Administrative audit log (append-only)
-- ---------------------------------------------------------------------------
create table audit_log (
  id            bigint generated always as identity primary key,
  program_id    uuid references programs(id),
  actor_id      uuid references profiles(id),
  action        text not null,
  target_table  text,
  target_id     uuid,
  detail        jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index audit_log_program_idx on audit_log (program_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger athletes_touch before update on athletes for each row execute function touch_updated_at();
create trigger athlete_athletic_touch before update on athlete_athletic for each row execute function touch_updated_at();
create trigger athlete_academics_touch before update on athlete_academics for each row execute function touch_updated_at();
create trigger athlete_recruiting_touch before update on athlete_recruiting for each row execute function touch_updated_at();
create trigger recruiting_contacts_touch before update on recruiting_contacts for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER: read profiles without RLS recursion)
-- ---------------------------------------------------------------------------
create function current_profile() returns profiles
  language sql stable security definer set search_path = public as $$
  select p.* from profiles p where p.id = auth.uid() and p.status = 'active'
$$;

create function is_coordinator() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'coordinator' and p.status = 'active')
$$;

create function current_program_id() returns uuid
  language sql stable security definer set search_path = public as $$
  select p.program_id from profiles p where p.id = auth.uid() and p.status = 'active'
$$;

create function owns_athlete(a uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from athletes x join profiles p on p.id = x.profile_id
    where x.id = a and x.profile_id = auth.uid() and p.status = 'active'
  )
$$;

create function coordinates_athlete(a uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select is_coordinator() and exists (select 1 from athletes x where x.id = a and x.program_id = current_program_id())
$$;

create function coaches_athlete(a uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from coach_athlete_assignments c join profiles p on p.id = c.coach_profile_id
    where c.athlete_id = a and c.coach_profile_id = auth.uid() and p.role = 'assistant_coach' and p.status = 'active'
  )
$$;

create function guards_athlete(a uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from guardian_links g join profiles p on p.id = g.guardian_profile_id
    where g.athlete_id = a and g.guardian_profile_id = auth.uid() and g.verified_at is not null
      and p.role = 'parent' and p.status = 'active'
  )
$$;

-- General (non-academic) recruiting information.
create function can_read_athlete(a uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select owns_athlete(a) or coordinates_athlete(a) or coaches_athlete(a) or guards_athlete(a)
$$;

-- Private academic information: the athlete and their coordinator only.
-- (A guardian with explicit, recorded consent may be added in the parent phase.)
create function can_read_private(a uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select owns_athlete(a) or coordinates_athlete(a)
$$;

-- Append to the audit log on behalf of the signed-in user.
create function log_audit(p_action text, p_target_table text, p_target_id uuid, p_detail jsonb default '{}'::jsonb)
  returns void language sql volatile security definer set search_path = public as $$
  insert into audit_log (program_id, actor_id, action, target_table, target_id, detail)
  values (current_program_id(), auth.uid(), p_action, p_target_table, p_target_id, coalesce(p_detail, '{}'::jsonb))
$$;

-- Only coordinators may write review fields on an assignment submission.
create function guard_recipient_review() returns trigger language plpgsql as $$
begin
  if not is_coordinator() and (
    new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at
    or new.feedback is distinct from old.feedback) then
    raise exception 'only a coordinator can review submissions' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger recipients_guard before update on assignment_recipients for each row execute function guard_recipient_review();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table programs                  enable row level security;
alter table profiles                  enable row level security;
alter table athletes                  enable row level security;
alter table athlete_athletic          enable row level security;
alter table athlete_measurements      enable row level security;
alter table athlete_academics         enable row level security;
alter table athlete_recruiting        enable row level security;
alter table athlete_visibility        enable row level security;
alter table coach_athlete_assignments enable row level security;
alter table guardian_links            enable row level security;
alter table colleges                  enable row level security;
alter table college_staff             enable row level security;
alter table recruiting_contacts       enable row level security;
alter table contact_interactions      enable row level security;
alter table roadmap_tasks             enable row level security;
alter table assignments               enable row level security;
alter table assignment_recipients     enable row level security;
alter table announcements             enable row level security;
alter table notifications             enable row level security;
alter table notification_deliveries   enable row level security;
alter table notification_preferences  enable row level security;
alter table audit_log                 enable row level security;

-- programs: members read their own program; coordinators may update branding.
create policy programs_read on programs for select using (id = current_program_id());
create policy programs_update on programs for update using (is_coordinator() and id = current_program_id()) with check (id = current_program_id());

-- profiles: read yourself; coordinators read their program. Role/status changes
-- happen only through privileged server code (see column grants below).
create policy profiles_self on profiles for select using (id = auth.uid());
create policy profiles_coordinator on profiles for select using (is_coordinator() and program_id = current_program_id());
create policy profiles_update_self on profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- athletes
create policy athletes_read on athletes for select using (can_read_athlete(id));
create policy athletes_insert_self on athletes for insert with check (
  profile_id = auth.uid() and (current_profile()).role = 'athlete' and program_id = current_program_id());
create policy athletes_update_self on athletes for update using (owns_athlete(id)) with check (owns_athlete(id) and program_id = current_program_id());

-- athlete-owned detail tables: athlete writes; readers per can_read_athlete.
create policy athletic_read on athlete_athletic for select using (can_read_athlete(athlete_id));
create policy athletic_write on athlete_athletic for insert with check (owns_athlete(athlete_id));
create policy athletic_update on athlete_athletic for update using (owns_athlete(athlete_id)) with check (owns_athlete(athlete_id));

create policy recruiting_read on athlete_recruiting for select using (can_read_athlete(athlete_id));
create policy recruiting_write on athlete_recruiting for insert with check (owns_athlete(athlete_id));
create policy recruiting_update on athlete_recruiting for update using (owns_athlete(athlete_id)) with check (owns_athlete(athlete_id));

create policy visibility_read on athlete_visibility for select using (can_read_athlete(athlete_id));
create policy visibility_write on athlete_visibility for insert with check (owns_athlete(athlete_id));
create policy visibility_update on athlete_visibility for update using (owns_athlete(athlete_id)) with check (owns_athlete(athlete_id));

-- academics: PRIVATE
create policy academics_read on athlete_academics for select using (can_read_private(athlete_id));
create policy academics_write on athlete_academics for insert with check (owns_athlete(athlete_id));
create policy academics_update on athlete_academics for update using (owns_athlete(athlete_id)) with check (owns_athlete(athlete_id));

-- measurements: athletes add self-reported values; only coordinators verify.
create policy measurements_read on athlete_measurements for select using (can_read_athlete(athlete_id));
create policy measurements_athlete_insert on athlete_measurements for insert with check (
  owns_athlete(athlete_id) and source = 'self_reported' and verified_by is null and verified_at is null);
create policy measurements_coordinator_insert on athlete_measurements for insert with check (
  coordinates_athlete(athlete_id) and (source = 'self_reported' or verified_by = auth.uid()));
create policy measurements_coordinator_verify on athlete_measurements for update using (coordinates_athlete(athlete_id))
  with check (coordinates_athlete(athlete_id) and (source = 'self_reported' or verified_by = auth.uid()));

-- future relationships: managed by coordinators; visible to the people involved.
create policy coach_links_read on coach_athlete_assignments for select using (coach_profile_id = auth.uid() or coordinates_athlete(athlete_id));
create policy coach_links_manage on coach_athlete_assignments for all using (coordinates_athlete(athlete_id)) with check (coordinates_athlete(athlete_id));
create policy guardian_links_read on guardian_links for select using (guardian_profile_id = auth.uid() or owns_athlete(athlete_id) or coordinates_athlete(athlete_id));
create policy guardian_links_manage on guardian_links for all using (coordinates_athlete(athlete_id)) with check (coordinates_athlete(athlete_id));

-- colleges: any signed-in program member reads; coordinators maintain.
create policy colleges_read on colleges for select using (current_program_id() is not null);
create policy colleges_manage on colleges for all using (is_coordinator()) with check (is_coordinator());
create policy college_staff_read on college_staff for select using (current_program_id() is not null);
create policy college_staff_manage on college_staff for all using (is_coordinator()) with check (is_coordinator());

-- tracker: the athlete owns it; coordinator, assigned coach and guardian read.
create policy contacts_read on recruiting_contacts for select using (can_read_athlete(athlete_id));
create policy contacts_insert on recruiting_contacts for insert with check (owns_athlete(athlete_id));
create policy contacts_update on recruiting_contacts for update using (owns_athlete(athlete_id)) with check (owns_athlete(athlete_id));
create policy contacts_delete on recruiting_contacts for delete using (owns_athlete(athlete_id));

create policy interactions_read on contact_interactions for select using (can_read_athlete(athlete_id));
create policy interactions_insert on contact_interactions for insert with check (
  owns_athlete(athlete_id) and exists (select 1 from recruiting_contacts c where c.id = contact_id and c.athlete_id = contact_interactions.athlete_id));
create policy interactions_update on contact_interactions for update using (owns_athlete(athlete_id)) with check (owns_athlete(athlete_id));
create policy interactions_delete on contact_interactions for delete using (owns_athlete(athlete_id));

-- roadmap & assignments
create policy roadmap_read on roadmap_tasks for select using (program_id = current_program_id());
create policy roadmap_manage on roadmap_tasks for all using (is_coordinator() and program_id = current_program_id()) with check (is_coordinator() and program_id = current_program_id());

create policy assignments_read on assignments for select using (
  (is_coordinator() and program_id = current_program_id())
  or exists (select 1 from assignment_recipients r where r.assignment_id = assignments.id and owns_athlete(r.athlete_id)));
create policy assignments_manage on assignments for all using (is_coordinator() and program_id = current_program_id()) with check (is_coordinator() and program_id = current_program_id());

create policy recipients_read on assignment_recipients for select using (owns_athlete(athlete_id) or coordinates_athlete(athlete_id) or coaches_athlete(athlete_id));
create policy recipients_submit on assignment_recipients for update using (owns_athlete(athlete_id)) with check (owns_athlete(athlete_id) and status in ('assigned', 'submitted'));
create policy recipients_manage on assignment_recipients for all using (coordinates_athlete(athlete_id)) with check (coordinates_athlete(athlete_id));

-- announcements
create policy announcements_read on announcements for select using (program_id = current_program_id() and (publish_at <= now() or is_coordinator()));
create policy announcements_manage on announcements for all using (is_coordinator() and program_id = current_program_id()) with check (is_coordinator() and program_id = current_program_id());

-- notifications: recipients read and mark read; coordinators create for their program.
create policy notifications_read on notifications for select using (recipient_id = auth.uid());
create policy notifications_mark on notifications for update using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy notifications_create on notifications for insert with check (
  is_coordinator() and program_id = current_program_id()
  and exists (select 1 from profiles p where p.id = recipient_id and p.program_id = current_program_id()));

create policy deliveries_read on notification_deliveries for select using (
  is_coordinator() and exists (select 1 from notifications n where n.id = notification_id and n.program_id = current_program_id()));
-- (no write policies: delivery rows are written only by server jobs with the service role)

create policy preferences_own on notification_preferences for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- audit log: coordinators read their program; inserts only via log_audit(); never updated or deleted.
create policy audit_read on audit_log for select using (is_coordinator() and program_id = current_program_id());

-- ---------------------------------------------------------------------------
-- Privileges for the signed-in role (Supabase: "authenticated").
-- Column-level grants stop users from changing fields their policies would
-- otherwise allow on the row (e.g. their own role).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant usage on schema public to authenticated;
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant usage on all sequences in schema public to authenticated;

    revoke insert, update, delete on profiles from authenticated;
    grant update (display_name, last_active_at) on profiles to authenticated;

    revoke update on notifications from authenticated;
    grant update (read_at, acknowledged_at) on notifications to authenticated;

    revoke update on assignment_recipients from authenticated;
    grant update (status, submission_url, submitted_at, reviewed_by, reviewed_at, feedback) on assignment_recipients to authenticated;
    -- (review columns are additionally guarded by the recipients_guard trigger)

    revoke insert, update, delete on audit_log from authenticated;
    revoke insert, update, delete on notification_deliveries from authenticated;
    revoke delete on athletes from authenticated;          -- deletion requests go through a server workflow
    -- Column-level revokes don't override a table-level grant, so re-grant
    -- UPDATE on the editable columns only (program_id / profile_id are fixed).
    revoke update on athletes from authenticated;
    grant update (first_name, last_name, grad_year, grade_level, primary_position, secondary_position,
                  jersey_number, onboarding_status, onboarding_step, onboarding_completed_at) on athletes to authenticated;

    grant execute on function log_audit(text, text, uuid, jsonb) to authenticated;
  end if;
end $$;
