-- 0017: the team.
--   team_members  people staff have added in the app: an admin (daily work) or a super admin (everything, including prices,
--                 deleting and the team). The emails in STAFF_EMAILS (Railway) are always super admins and cannot be removed here.
-- Safe to run twice. Undo with 0017_team.down.sql.

create table if not exists team_members (
  id         uuid primary key default gen_random_uuid(),
  email      text not null check (email = lower(btrim(email)) and position('@' in email) > 1),
  role       text not null check (role in ('admin', 'super_admin')),
  added_by   text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists team_members_email on team_members (email);

alter table team_members enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on team_members from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on team_members from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
