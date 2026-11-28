-- ARC core schema. Runs with search_path = arc, public.
create extension if not exists pgcrypto;

create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  passcode_hash text not null,
  timezone text not null default 'America/Chicago',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user on sessions(user_id);

create table attempts (
  key text not null,
  at timestamptz not null default now()
);
create index attempts_key_at on attempts(key, at);

-- Server-side config (VAPID keys for web push are generated on first use and stored here).
create table config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Programs are stored whole as portable JSON (see src/program/types.ts).
create table programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null default 'hybrid',
  status text not null default 'draft' check (status in ('active', 'draft', 'archived', 'completed')),
  start_date date,
  definition jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index programs_user on programs(user_id, status);
create unique index programs_one_active on programs(user_id) where status = 'active';

-- User-added exercises. Built-in exercises live in code (src/program/exercises.ts).
create table custom_exercises (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);

-- One row per performed (or skipped) workout.
create table workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  program_id uuid references programs(id) on delete set null,
  workout_key text not null,
  title text not null,
  scheduled_date date not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'skipped')),
  minimum boolean not null default false,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  duration_s integer,
  session_rpe smallint check (session_rpe between 1 and 10),
  notes text check (char_length(notes) <= 2000),
  summary jsonb not null default '{}'::jsonb
);
create index workout_logs_user_date on workout_logs(user_id, scheduled_date);
create unique index workout_logs_one_per_key on workout_logs(user_id, program_id, workout_key) where status <> 'skipped';

create table set_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  log_id uuid not null references workout_logs(id) on delete cascade,
  block_id text not null,
  exercise_id text not null,
  set_index smallint not null,
  weight_lb numeric(6,1),
  reps smallint,
  time_s numeric(8,1),
  distance_m numeric(8,1),
  rpe numeric(3,1),
  avg_hr smallint,
  is_pr boolean not null default false,
  created_at timestamptz not null default now()
);
create index set_logs_user_ex on set_logs(user_id, exercise_id, created_at);
create unique index set_logs_unique on set_logs(log_id, block_id, set_index);

-- Skips, "tomorrow" pushes and moves. Legit reasons don't break the streak.
create table skips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  program_id uuid references programs(id) on delete set null,
  workout_key text not null,
  scheduled_date date not null,
  reason text not null check (reason in ('sick', 'injury', 'emergency', 'recovery', 'tired', 'busy', 'tomorrow', 'other')),
  legit boolean not null,
  excuse text check (char_length(excuse) <= 500),
  moved_to timestamptz,
  created_at timestamptz not null default now()
);
create index skips_user on skips(user_id, scheduled_date);

-- Workouts moved to another date (from "Tomorrow" or rescheduling).
create table moves (
  user_id uuid not null references users(id) on delete cascade,
  program_id uuid not null references programs(id) on delete cascade,
  workout_key text not null,
  new_date date not null,
  new_time text,
  primary key (user_id, program_id, workout_key)
);

-- Body and health metrics: manual entries and Apple Health imports.
create table metrics (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null,
  value numeric(10,2) not null,
  day date not null,
  source text not null default 'manual' check (source in ('manual', 'health', 'test')),
  created_at timestamptz not null default now()
);
create unique index metrics_one_per_day on metrics(user_id, kind, day, source);
create index metrics_user_kind on metrics(user_id, kind, day);

create table health_workouts (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  ext_key text not null,
  activity text not null,
  started_at timestamptz not null,
  duration_s integer not null,
  distance_m numeric(10,1),
  active_kcal numeric(8,1),
  avg_hr smallint,
  created_at timestamptz not null default now(),
  unique (user_id, ext_key)
);

create table checkins (
  user_id uuid not null references users(id) on delete cascade,
  day date not null,
  sleep_h numeric(4,1),
  sleep_quality smallint check (sleep_quality between 1 and 5),
  soreness smallint check (soreness between 1 and 5),
  energy smallint check (energy between 1 and 5),
  stress smallint check (stress between 1 and 5),
  pain text check (char_length(pain) <= 300),
  primary key (user_id, day)
);

create table weekly_checkins (
  user_id uuid not null references users(id) on delete cascade,
  week_start date not null,
  answers jsonb not null,
  report jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, week_start)
);

create table nutrition_days (
  user_id uuid not null references users(id) on delete cascade,
  day date not null,
  water_oz smallint not null default 0 check (water_oz between 0 and 400),
  protein_anchors smallint not null default 0 check (protein_anchors between 0 and 6),
  fruit boolean not null default false,
  no_graze boolean not null default false,
  primary key (user_id, day)
);

create table grocery_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  category text not null default 'Other',
  checked boolean not null default false,
  created_at timestamptz not null default now()
);

create table push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references users(id) on delete cascade,
  keys jsonb not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create table notifications (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  slot text not null,
  kind text not null,
  title text not null,
  body text not null,
  delivered integer not null default 0,
  sent_at timestamptz not null default now(),
  unique (user_id, slot)
);

create table achievements (
  user_id uuid not null references users(id) on delete cascade,
  key text not null,
  earned_at timestamptz not null default now(),
  detail jsonb not null default '{}'::jsonb,
  primary key (user_id, key)
);

-- Coach messages shown in the Coach feed (daily notes, weekly reports, reactions).
create table coach_messages (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  day date not null,
  created_at timestamptz not null default now(),
  unique (user_id, kind, day)
);

-- Token for the Apple Health import Shortcut (hash only).
create table api_tokens (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  label text not null,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
