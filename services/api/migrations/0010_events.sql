-- 0010: events and their ticket types.
--   events         what is happening (title, venue, when, a few lines, a cover colour). Dwayne adds them in the Atelier (Events).
--                  A new event starts as a draft: the app only shows events that are switched on.
--   event_tickets  the kinds of ticket for one event (e.g. General, VIP): price in naira, how many exist, how many are sold.
--                  Buying is not built yet: "sold" stays 0 until payment works.
-- Safe to run twice. Undo with 0010_events.down.sql. Run it in Supabase: SQL Editor > New query > paste > Run.

create table if not exists events (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(btrim(title)) > 0),
  venue        text not null default '',
  city         text not null default 'Port Harcourt',
  starts_at    timestamptz not null,
  about        text not null default '',
  cover_colour text not null default '#7A4858' check (cover_colour ~ '^#[0-9A-Fa-f]{6}$'),
  published    boolean not null default false,
  created_at   timestamptz not null default now()
);

create table if not exists event_tickets (
  id        uuid primary key default gen_random_uuid(),
  event_id  uuid not null references events(id) on delete cascade,
  name      text not null check (length(btrim(name)) > 0),
  price     int  not null default 0 check (price >= 0),        -- naira
  quantity  int  not null default 0 check (quantity >= 0),     -- how many exist
  sold      int  not null default 0 check (sold >= 0),
  position  int  not null default 0
);
create index if not exists event_tickets_event on event_tickets (event_id);

alter table events enable row level security;
alter table event_tickets enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on events from anon;
    revoke all on event_tickets from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on events from authenticated;
    revoke all on event_tickets from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
