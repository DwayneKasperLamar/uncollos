-- 0023: certificates, delivery addresses and notifications.
--   artwork_copies.show_owner / owner_name  whether the owner lets their name show on the copy's certificate (off to begin with).
--   addresses       the places a person saves to deliver to; at most one is the main one.
--   push_tokens     the phones to alert. A token belongs to whoever signed in on that phone last.
--   user_notices    what a person is told inside the app; user_id null means everyone.
--   notice_reads    when a person last opened their list: anything older counts as read.
-- Safe to run twice. Undo with 0023_certificates_addresses_notices.down.sql.

alter table artwork_copies add column if not exists show_owner boolean not null default false;
alter table artwork_copies add column if not exists owner_name text    not null default '';

create table if not exists addresses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null,
  label      text not null,
  name       text not null,
  phone      text not null,
  street     text not null,
  city       text not null,
  state      text not null,
  lat        double precision check (lat between -90 and 90),
  lng        double precision check (lng between -180 and 180),
  is_main    boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists addresses_user on addresses (user_id, created_at);
create unique index if not exists addresses_one_main on addresses (user_id) where is_main;

create table if not exists push_tokens (
  token      text primary key,
  user_id    uuid not null,
  platform   text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on push_tokens (user_id);

create table if not exists user_notices (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid,
  kind       text not null,
  title      text not null,
  body       text not null default '',
  order_id   uuid references orders(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists user_notices_user on user_notices (user_id, created_at desc);

create table if not exists notice_reads (
  user_id uuid primary key,
  read_at timestamptz not null default now()
);

alter table addresses    enable row level security;
alter table push_tokens  enable row level security;
alter table user_notices enable row level security;
alter table notice_reads enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on addresses, push_tokens, user_notices, notice_reads from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on addresses, push_tokens, user_notices, notice_reads from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
