-- 0020: what a partner store must tell us, where it is, what it sells, and how it is told things.
--   stores.goods / photo_url / paperwork_url   what kind of goods it sells, a photo of the outside of the shop, optional paperwork
--   stores.lat / lng                           where the shop is (the store taps "use my location" while standing at it)
--   store_album_sales.reference / paid_at      an album paid for with Paystack: the payment's reference and when it arrived
--   store_notices                              things a store is told: a customer is on the way, an album arrived, an application was decided
--   store_products                             furniture and other goods a partner lists to sell, with its own prices
-- Safe to run twice. Undo with 0020_store_details.down.sql.

alter table stores add column if not exists goods         text not null default '';
alter table stores add column if not exists photo_url     text;
alter table stores add column if not exists paperwork_url text;
alter table stores add column if not exists lat double precision check (lat is null or (lat between -90 and 90));
alter table stores add column if not exists lng double precision check (lng is null or (lng between -180 and 180));

alter table store_album_sales add column if not exists reference text unique;
alter table store_album_sales add column if not exists paid_at   timestamptz;

create table if not exists store_notices (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null references stores(id) on delete cascade,
  kind       text not null,
  title      text not null,
  body       text not null default '',
  dedupe     text,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists store_notices_store on store_notices (store_id, created_at desc);
create index if not exists store_notices_dedupe on store_notices (dedupe, created_at desc) where dedupe is not null;

create table if not exists store_products (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references stores(id) on delete cascade,
  name        text not null check (length(btrim(name)) > 0),
  description text not null default '',
  price       int  not null check (price >= 0),
  photo_url   text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists store_products_store on store_products (store_id);

alter table store_notices enable row level security;
alter table store_products enable row level security;
do $$
declare t text;
begin
  foreach t in array array['store_notices', 'store_products'] loop
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on %I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on %I from authenticated', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
