-- =============================================================================
-- RaiderRecruit — Email Center (PROPOSED, Phase 6 foundation)
--
-- Stores prepared recruiting emails, program email rules and coordinator
-- template edits. The database enforces the workflow so it cannot be skipped
-- from a browser:
--   • approval rules: emails that need coordinator approval are forced to
--     'pending_approval' on insert; only coordinators can approve/return;
--   • duplicate prevention: one in-progress email per school per template;
--   • daily limit per athlete;
--   • sending_enabled can only be changed by the service role (district
--     approval), never by a signed-in user.
-- =============================================================================

create type email_status as enum ('pending_approval', 'returned', 'ready', 'sent_manual', 'discarded', 'sent');

create table program_email_settings (
  program_id       uuid primary key references programs(id) on delete cascade,
  approval         text not null default 'introductions' check (approval in ('none', 'introductions', 'all')),
  batch_limit      smallint not null default 10 check (batch_limit between 1 and 25),
  daily_limit      smallint not null default 15 check (daily_limit between 1 and 50),
  follow_up_days   smallint not null default 14 check (follow_up_days between 3 and 45),
  sending_enabled  boolean not null default false,   -- service role only (district approval)
  updated_by       uuid references profiles(id),
  updated_at       timestamptz not null default now(),
  check (daily_limit >= batch_limit)
);

create table email_template_overrides (
  program_id   uuid not null references programs(id) on delete cascade,
  template_id  text not null check (template_id in ('intro', 'follow_up', 'film_update', 'stats_update', 'camp_intro', 'camp_thanks',
                                                    'visit_request', 'academic', 'athletic', 'continued_interest', 'thank_you', 'commitment')),
  subject      text not null check (char_length(subject) between 1 and 200),
  body         text not null check (char_length(body) between 1 and 6000),
  updated_by   uuid not null references profiles(id),
  updated_at   timestamptz not null default now(),
  primary key (program_id, template_id)
);

create table email_messages (
  id                   uuid primary key default gen_random_uuid(),
  athlete_id           uuid not null references athletes(id) on delete cascade,
  contact_id           uuid not null references recruiting_contacts(id) on delete cascade,
  template_id          text not null,
  batch_id             uuid not null,
  to_name              text not null,
  to_email             text not null,
  school_name          text not null,
  subject              text not null check (char_length(subject) between 1 and 150),
  body                 text not null check (char_length(body) between 1 and 5000),
  status               email_status not null default 'pending_approval',
  reviewed_by          uuid references profiles(id),
  reviewed_at          timestamptz,
  review_note          text check (char_length(review_note) <= 1000),
  sent_at              timestamptz,
  follow_up_on         date,
  provider_message_id  text,             -- set by the approved integration (future)
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index email_messages_athlete_idx on email_messages (athlete_id, created_at desc);
-- Duplicate prevention: one in-progress email per school per template.
create unique index email_messages_inflight_uq on email_messages (contact_id, template_id)
  where status in ('pending_approval', 'returned', 'ready');

create trigger email_messages_touch before update on email_messages for each row execute function touch_updated_at();

-- Workflow guard: approval rules, daily limit, and who may change which fields.
create function email_messages_guard() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  rules program_email_settings;
  prog uuid;
  today_count integer;
  coordinator boolean := is_coordinator();
begin
  select a.program_id into prog from athletes a where a.id = new.athlete_id;
  select * into rules from program_email_settings where program_id = prog;
  if rules is null then
    rules := row(prog, 'introductions', 10, 15, 14, false, null, now())::program_email_settings;
  end if;

  if tg_op = 'INSERT' then
    if not exists (select 1 from recruiting_contacts c where c.id = new.contact_id and c.athlete_id = new.athlete_id) then
      raise exception 'contact does not belong to this athlete' using errcode = '42501';
    end if;
    select count(*) into today_count from email_messages
      where athlete_id = new.athlete_id and status <> 'discarded' and created_at::date = now()::date;
    if today_count >= rules.daily_limit then
      raise exception 'daily email limit reached' using errcode = '42501';
    end if;
    new.reviewed_by := null; new.reviewed_at := null; new.review_note := null; new.sent_at := null; new.provider_message_id := null;
    if rules.approval = 'all' or (rules.approval = 'introductions' and new.template_id = 'intro') then
      new.status := 'pending_approval';
    elsif new.status not in ('pending_approval', 'ready') then
      new.status := 'ready';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.status = 'sent' and auth.uid() is not null then
    raise exception 'only the approved email integration can mark an email sent' using errcode = '42501';
  end if;
  if coordinator then
    -- Coordinators review; they don't rewrite athletes' emails.
    if new.subject is distinct from old.subject or new.body is distinct from old.body then
      raise exception 'coordinators cannot edit athlete emails' using errcode = '42501';
    end if;
    if not (old.status = 'pending_approval' and new.status in ('ready', 'returned')) then
      raise exception 'invalid review transition' using errcode = '42501';
    end if;
    new.reviewed_by := auth.uid(); new.reviewed_at := now();
    return new;
  end if;

  -- Athlete (owner) transitions.
  if new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at
     or new.review_note is distinct from old.review_note then
    raise exception 'only a coordinator can review emails' using errcode = '42501';
  end if;
  if old.status = 'ready' and new.status = 'sent_manual' then
    new.sent_at := now();
    return new;
  end if;
  if new.status = 'discarded' and old.status in ('pending_approval', 'returned', 'ready') then
    return new;
  end if;
  if old.status in ('returned', 'pending_approval', 'ready') and new.status in ('pending_approval', 'ready') then
    if rules.approval = 'all' or (rules.approval = 'introductions' and new.template_id = 'intro') then
      new.status := 'pending_approval';
    end if;
    return new;
  end if;
  raise exception 'invalid status change' using errcode = '42501';
end $$;

create trigger email_messages_guard before insert or update on email_messages for each row execute function email_messages_guard();

alter table program_email_settings   enable row level security;
alter table email_template_overrides enable row level security;
alter table email_messages           enable row level security;

create policy email_settings_read on program_email_settings for select using (program_id = current_program_id());
create policy email_settings_manage on program_email_settings for all
  using (is_coordinator() and program_id = current_program_id()) with check (is_coordinator() and program_id = current_program_id());

create policy templates_read on email_template_overrides for select using (program_id = current_program_id());
create policy templates_manage on email_template_overrides for all
  using (is_coordinator() and program_id = current_program_id())
  with check (is_coordinator() and program_id = current_program_id() and updated_by = auth.uid());

-- Emails: the athlete and their coordinator only (not coaches or parents).
create policy emails_read on email_messages for select using (owns_athlete(athlete_id) or coordinates_athlete(athlete_id));
create policy emails_insert on email_messages for insert with check (owns_athlete(athlete_id));
create policy emails_update_owner on email_messages for update using (owns_athlete(athlete_id)) with check (owns_athlete(athlete_id));
create policy emails_review on email_messages for update using (coordinates_athlete(athlete_id)) with check (coordinates_athlete(athlete_id));

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant select, insert, update on program_email_settings, email_template_overrides, email_messages to authenticated;
    grant delete on email_template_overrides to authenticated;
    -- sending_enabled stays service-role only: re-grant UPDATE/INSERT on the other columns.
    revoke insert, update on program_email_settings from authenticated;
    grant insert (program_id, approval, batch_limit, daily_limit, follow_up_days, updated_by, updated_at),
          update (approval, batch_limit, daily_limit, follow_up_days, updated_by, updated_at) on program_email_settings to authenticated;
    revoke update on email_messages from authenticated;
    grant update (subject, body, status, reviewed_by, reviewed_at, review_note, updated_at) on email_messages to authenticated;
  end if;
end $$;
