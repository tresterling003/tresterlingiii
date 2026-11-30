-- Multiple accounts: everyone who signs up gets their own profile, program and data.
alter table users add column email text;
alter table users add column profile jsonb not null default '{}'::jsonb;
alter table users add column onboarded boolean not null default false;
alter table users add column role text not null default 'member' check (role in ('owner', 'member'));
create unique index users_email_unique on users (lower(email)) where email is not null;
-- Accounts that existed before this migration are already set up.
update users set onboarded = true, role = 'owner';
