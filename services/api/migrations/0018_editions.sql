-- 0018: limited editions.
--   artworks.edition_size   how many copies of this piece will ever be sold (1 = a single release). Every piece already here starts at 5.
--   artworks.copies_sold    copies sold so far, kept in step by the server.
--   artworks.sold_out       true once copies_sold has reached edition_size; a sold-out piece leaves the shop.
--   categories.edition_default  the edition size a new piece in this album starts with.
--   artwork_copies          one row per copy sold: which copy it is (No. 3 of 10), who bought it, when, and a private code for its QR label.
--                           One copy of a piece per person, and one row per copy number, so neither can ever be doubled.
-- Safe to run twice. Undo with 0018_editions.down.sql.

alter table artworks   add column if not exists edition_size int     not null default 5 check (edition_size >= 1);
alter table artworks   add column if not exists copies_sold  int     not null default 0 check (copies_sold >= 0);
alter table artworks   add column if not exists sold_out     boolean not null default false;
alter table categories add column if not exists edition_default int  not null default 5 check (edition_default >= 1);

create table if not exists artwork_copies (
  id         uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references artworks(id) on delete cascade,
  copy_no    int  not null check (copy_no >= 1),
  order_id   uuid references orders(id) on delete set null,
  user_id    uuid,
  sold_at    timestamptz not null default now(),
  qr_token   text not null unique default replace(gen_random_uuid()::text, '-', ''),
  unique (artwork_id, copy_no)
);
create unique index if not exists artwork_copies_one_per_person on artwork_copies (artwork_id, user_id) where user_id is not null;
create index if not exists artwork_copies_buyer on artwork_copies (user_id);
create index if not exists artwork_copies_order on artwork_copies (order_id);

alter table artwork_copies enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on artwork_copies from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on artwork_copies from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
