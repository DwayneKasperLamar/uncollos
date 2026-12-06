-- 0015: furniture.
--   furniture           one piece for sale: price in naira, size in inches (width, depth, height), its colours, and either a stock
--                       count or "made to order". The app shows only pieces that are switched on and have a picture.
--   furniture_pictures  up to six pictures; the first is the main one.
-- Safe to run twice. Undo with 0015_furniture.down.sql.

create table if not exists furniture (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(btrim(name)) > 0),
  category      text not null default 'Other',
  price         int  not null check (price > 0),
  width_in      numeric(6,1) not null check (width_in > 0),
  depth_in      numeric(6,1) not null check (depth_in > 0),
  height_in     numeric(6,1) not null check (height_in > 0),
  colours       jsonb not null default '[]'::jsonb,        -- [{"name": "Oak", "hex": "#8A6544"}]
  about         text not null default '',
  made_to_order boolean not null default false,
  stock         int  not null default 0 check (stock >= 0),
  published     boolean not null default false,
  created_at    timestamptz not null default now()
);

create table if not exists furniture_pictures (
  id           uuid primary key default gen_random_uuid(),
  furniture_id uuid not null references furniture(id) on delete cascade,
  position     int  not null default 0,
  image_url    text not null,
  public_id    text,
  width_px     int check (width_px > 0),
  height_px    int check (height_px > 0),
  created_at   timestamptz not null default now()
);
create index if not exists furniture_pictures_piece on furniture_pictures (furniture_id, position);

alter table furniture enable row level security;
alter table furniture_pictures enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on furniture, furniture_pictures from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on furniture, furniture_pictures from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
