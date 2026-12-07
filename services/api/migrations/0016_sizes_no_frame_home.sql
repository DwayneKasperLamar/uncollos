-- 0016: one size list for every piece, "no frame" prices, any size, plain art, and a Home that staff arrange.
--   size_options     a row with no shape (ratio_w is null) is offered on EVERY piece, turned to suit it. 16 x 20 is the default.
--                    The older rows, one list per shape, stay where they are and are no longer used.
--   size_prices      "plain" marks the price of a print with no frame.
--   size_settings    one row: whether people may type their own size, and what a square foot costs then.
--   artworks.plain_* the art with no frame around it (for pieces whose main picture is a framed photo).
--   home_blocks      the blocks of the app's Home, in order. A block that is not switched on is not shown.
-- No price is made up: 16 x 20 takes over the price the default sizes have now, and every other size, "no frame" and
-- "your own size" stay not for sale until priced in the Atelier. Safe to run twice. Undo with 0016_sizes_no_frame_home.down.sql.

alter table size_options alter column ratio_w drop not null;
alter table size_options alter column ratio_h drop not null;
create unique index if not exists size_options_all_inches  on size_options (width_in, height_in) where ratio_w is null;
create unique index if not exists size_options_all_default on size_options ((true)) where is_default and ratio_w is null;

alter table size_prices add column if not exists plain boolean not null default false;
alter table size_prices drop constraint if exists size_prices_plain_has_no_frame;
alter table size_prices add constraint size_prices_plain_has_no_frame check (not (plain and framed));
drop index if exists size_prices_start;
drop index if exists size_prices_cat;
drop index if exists size_prices_art;
create unique index if not exists size_prices_start_list on size_prices (size_id, framed, plain) where category_id is null and artwork_id is null;
create unique index if not exists size_prices_cat_list   on size_prices (size_id, framed, plain, category_id) where category_id is not null;
create unique index if not exists size_prices_art_list   on size_prices (size_id, framed, plain, artwork_id) where artwork_id is not null;

insert into size_options (ratio_w, ratio_h, width_in, height_in, is_default, position)
  select null::int, null::int, v.w, v.h, v.d, v.p
  from (values (12, 16, false, 0), (16, 20, true, 1), (18, 24, false, 2), (24, 36, false, 3), (24, 48, false, 4)) as v(w, h, d, p)
  where not exists (select 1 from size_options where ratio_w is null);

-- The starting price of 16 x 20: what most of the old default sizes cost now (35,000 if nothing was set).
insert into size_prices (size_id, framed, amount)
  select s.id, f.framed, coalesce((
           select p.amount from size_prices p join size_options o on o.id = p.size_id
           where o.ratio_w is not null and o.is_default and p.framed = f.framed and not p.plain and p.category_id is null and p.artwork_id is null
           group by p.amount order by count(*) desc, p.amount limit 1), 35000)
  from size_options s cross join (values (false), (true)) as f(framed)
  where s.ratio_w is null and s.is_default
    and not exists (select 1 from size_prices p where p.size_id = s.id and p.framed = f.framed and not p.plain and p.category_id is null and p.artwork_id is null);

-- A category's or a picture's own price for its default size moves to 16 x 20 as well.
insert into size_prices (size_id, framed, category_id, amount)
  select n.id, p.framed, p.category_id, max(p.amount)
  from size_prices p
  join size_options o on o.id = p.size_id and o.ratio_w is not null and o.is_default
  join size_options n on n.ratio_w is null and n.is_default
  where p.category_id is not null and not p.plain
    and not exists (select 1 from size_prices x where x.size_id = n.id and x.framed = p.framed and not x.plain and x.category_id = p.category_id)
  group by n.id, p.framed, p.category_id;
insert into size_prices (size_id, framed, artwork_id, amount)
  select n.id, p.framed, p.artwork_id, max(p.amount)
  from size_prices p
  join size_options o on o.id = p.size_id and o.ratio_w is not null and o.is_default
  join size_options n on n.ratio_w is null and n.is_default
  where p.artwork_id is not null and not p.plain
    and not exists (select 1 from size_prices x where x.size_id = n.id and x.framed = p.framed and not x.plain and x.artwork_id = p.artwork_id)
  group by n.id, p.framed, p.artwork_id;
insert into frame_style_prices (style_key, size_id, amount)
  select f.style_key, n.id, max(f.amount)
  from frame_style_prices f
  join size_options o on o.id = f.size_id and o.ratio_w is not null and o.is_default
  join size_options n on n.ratio_w is null and n.is_default
  group by f.style_key, n.id
on conflict do nothing;

create table if not exists size_settings (
  id              boolean primary key default true check (id),
  custom_on       boolean not null default false,
  framed_per_sqft int check (framed_per_sqft > 0),
  plain_per_sqft  int check (plain_per_sqft > 0),
  smallest_price  int check (smallest_price >= 0),
  min_side_in     numeric(5, 1) not null default 6 check (min_side_in > 0),
  max_side_in     numeric(5, 1) not null default 96 check (max_side_in > 0)
);
insert into size_settings (id) values (true) on conflict do nothing;

alter table artworks add column if not exists plain_url           text;
alter table artworks add column if not exists plain_public_id     text;
alter table artworks add column if not exists plain_original_path text;
alter table artworks add column if not exists plain_width_px      int;
alter table artworks add column if not exists plain_height_px     int;

create table if not exists home_blocks (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('banner', 'film', 'products', 'albums', 'events', 'words', 'all')),
  position        int not null default 0,
  published       boolean not null default false,
  settings        jsonb not null default '{}'::jsonb,
  image_url       text,
  image_public_id text,
  image_width_px  int,
  image_height_px int,
  created_at      timestamptz not null default now()
);
-- "All art, never ends" is the one block that is always there and always last.
create unique index if not exists home_blocks_one_all on home_blocks (kind) where kind = 'all';
insert into home_blocks (kind, published, position)
  select 'all', true, 1000000 where not exists (select 1 from home_blocks where kind = 'all');

alter table size_settings enable row level security;
alter table home_blocks   enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on size_settings, home_blocks from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on size_settings, home_blocks from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
