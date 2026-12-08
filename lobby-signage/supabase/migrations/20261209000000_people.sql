-- People: admins invite others by link, see who has joined, and remove access.
--
-- An invite link (/#/join/<code>) lets the person choose a password and sign straight in,
-- with no confirmation email. The same link for someone who already has an account sets a
-- new password (a "forgot password" link). Only a hash of the code is stored; links last
-- 7 days and work once. The password is set by the /api/join function with the server key.

create schema if not exists lobby_private;
revoke all on schema lobby_private from public;

create table if not exists lobby_private.invites (
  code_hash  text primary key,
  email      text not null check (email = lower(email) and position('@' in email) > 1),
  created_by text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at    timestamptz
);
create index if not exists invites_email_idx on lobby_private.invites (email);

create or replace function lobby_private.hash_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(p_code, ''), 'UTF8')), 'hex');
$$;

-- Admin: add a person (or make a fresh link for someone already on the list). Returns the code.
create or replace function public.create_invite(p_email text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_code  text;
begin
  if not public.is_admin() then
    raise exception 'Only Lobby TV admins can invite people' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    raise exception 'That does not look like an email address' using errcode = '22023';
  end if;

  insert into public.admin_emails (email) values (v_email) on conflict (email) do nothing;

  -- Only the newest link works.
  delete from lobby_private.invites where email = v_email and used_at is null;
  delete from lobby_private.invites where expires_at < now() - interval '30 days';

  v_code := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_code := substr(v_code, 1, 40);
  insert into lobby_private.invites (code_hash, email, created_by)
  values (lobby_private.hash_code(v_code), v_email, lower(coalesce(auth.jwt() ->> 'email', '')));
  return v_code;
end;
$$;

-- Admin: everyone with access, whether they have joined yet, and any open link.
create or replace function public.admin_people()
returns table (
  email            text,
  added_at         timestamptz,
  joined           boolean,
  last_sign_in_at  timestamptz,
  invite_expires_at timestamptz,
  is_you           boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only Lobby TV admins can see this list' using errcode = '42501';
  end if;
  return query
    select a.email,
           a.created_at,
           u.id is not null,
           u.last_sign_in_at,
           i.expires_at,
           a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
      from public.admin_emails a
      left join lateral (
        select x.id, x.last_sign_in_at
          from auth.users x
         where lower(x.email) = a.email
         order by x.created_at
         limit 1
      ) u on true
      left join lateral (
        select max(v.expires_at) as expires_at
          from lobby_private.invites v
         where v.email = a.email and v.used_at is null and v.expires_at > now()
      ) i on true
     order by a.created_at, a.email;
end;
$$;

-- Admin: take someone's access away (not your own, and never the last person).
create or replace function public.remove_person(p_email text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not public.is_admin() then
    raise exception 'Only Lobby TV admins can remove people' using errcode = '42501';
  end if;
  if v_email = lower(coalesce(auth.jwt() ->> 'email', '')) then
    raise exception 'You cannot remove yourself' using errcode = '22023';
  end if;
  if (select count(*) from public.admin_emails) <= 1 then
    raise exception 'Lobby TV needs at least one person' using errcode = '22023';
  end if;
  delete from lobby_private.invites where email = v_email and used_at is null;
  delete from public.admin_emails where email = v_email;
end;
$$;

-- Anyone holding a link: who it is for, and whether it still works (shown on the join page).
create or replace function public.invite_info(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object(
              'email', i.email,
              'status', case
                          when i.used_at is not null then 'used'
                          when i.expires_at <= now() then 'expired'
                          when not exists (select 1 from public.admin_emails a where a.email = i.email) then 'removed'
                          else 'ok'
                        end,
              'has_account', exists (select 1 from auth.users u where lower(u.email) = i.email))
       from lobby_private.invites i
      where i.code_hash = lobby_private.hash_code(p_code)),
    jsonb_build_object('status', 'invalid'));
$$;

-- Server only (/api/join): a working link's email and existing account, if any.
create or replace function public.invite_for_join(p_code text)
returns table (email text, user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select i.email,
         (select u.id from auth.users u where lower(u.email) = i.email order by u.created_at limit 1)
    from lobby_private.invites i
    join public.admin_emails a on a.email = i.email
   where i.code_hash = lobby_private.hash_code(p_code)
     and i.used_at is null
     and i.expires_at > now();
$$;

-- Server only (/api/join): the link has been used.
create or replace function public.invite_used(p_code text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update lobby_private.invites set used_at = now()
   where code_hash = lobby_private.hash_code(p_code) and used_at is null;
$$;

revoke all on function lobby_private.hash_code(text) from public;
revoke execute on function public.create_invite(text) from public, anon, authenticated;
revoke execute on function public.admin_people() from public, anon, authenticated;
revoke execute on function public.remove_person(text) from public, anon, authenticated;
revoke execute on function public.invite_info(text) from public, anon, authenticated;
revoke execute on function public.invite_for_join(text) from public, anon, authenticated;
revoke execute on function public.invite_used(text) from public, anon, authenticated;
grant execute on function public.create_invite(text) to authenticated;
grant execute on function public.admin_people() to authenticated;
grant execute on function public.remove_person(text) to authenticated;
grant execute on function public.invite_info(text) to anon, authenticated;
grant execute on function public.invite_for_join(text) to service_role;
grant execute on function public.invite_used(text) to service_role;
