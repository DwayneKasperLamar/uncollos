-- 0024: asking Goyar (the delivery company) for riders.
--   delivery_settings  the one place Goyar collects from (a single row).
--   order_deliveries   for one order: the buyer's map pin, what Goyar calls the delivery, how far it has got, and the two codes.
-- Safe to run twice. Undo with 0024_goyar.down.sql.

create table if not exists delivery_settings (
  id         boolean primary key default true check (id),
  place_name text not null,
  area       text not null,
  contact    text not null default '',
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

create table if not exists order_deliveries (
  order_id      uuid primary key references orders(id) on delete cascade,
  lat           double precision check (lat between -90 and 90),
  lng           double precision check (lng between -180 and 180),
  attempt       int  not null default 0,
  ref           text,
  status        text not null default 'none',
  fee           int,
  pickup_code   text,
  delivery_code text,
  rider         jsonb,
  note          text not null default '',
  updated_at    timestamptz not null default now()
);
create unique index if not exists order_deliveries_ref on order_deliveries (ref) where ref is not null;

alter table delivery_settings enable row level security;
alter table order_deliveries  enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on delivery_settings, order_deliveries from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on delivery_settings, order_deliveries from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
