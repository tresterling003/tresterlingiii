-- Local development only (supabase db reset). Not used in the hosted project.
insert into public.admin_emails (email) values
  ('secretary@example.com'),
  ('owner@example.com')
on conflict do nothing;
