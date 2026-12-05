-- 0008: the price list. Dwayne sets every price in the Atelier; nothing is worked out from a formula any more.
--   size_options        the sizes (in inches) each picture shape is sold in, with one default per shape.
--   size_prices         the price of a size: the starting price (no category, no picture), a category's own price for it,
--                       or one picture's own price. Framed pictures and unframed pictures have separate price lists.
--   frame_style_prices  extra naira for a frame style at a size (unframed pictures only).
--   frame_colour_prices extra naira for a frame colour (unframed pictures only).
-- 3D view has no price: every artwork has it.
-- Starting point: the default size of every shape costs N35,000 (both lists). Every other size stays empty = not for sale
-- until it is priced in the Atelier. Safe to run twice; rerunning never overwrites a price you changed.
-- Undo with 0008_price_list.down.sql. Run it in Supabase: SQL Editor > New query > paste > Run.

create table if not exists size_options (
  id          uuid primary key default gen_random_uuid(),
  ratio_w     int not null check (ratio_w > 0),
  ratio_h     int not null check (ratio_h > 0),
  width_in    numeric(5, 1) not null check (width_in > 0),
  height_in   numeric(5, 1) not null check (height_in > 0),
  is_default  boolean not null default false,
  published   boolean not null default true,
  position    int not null default 0,
  unique (ratio_w, ratio_h, width_in, height_in),
  -- A size that does not match its own shape would stretch the picture, so it cannot be saved.
  check (width_in * ratio_h = height_in * ratio_w)
);
create unique index if not exists size_options_one_default on size_options (ratio_w, ratio_h) where is_default;

create table if not exists size_prices (
  id           uuid primary key default gen_random_uuid(),
  size_id      uuid not null references size_options (id) on delete cascade,
  framed       boolean not null,
  category_id  uuid references categories (id) on delete cascade,
  artwork_id   uuid references artworks (id) on delete cascade,
  amount       int not null check (amount >= 0),     -- naira
  check (category_id is null or artwork_id is null)
);
create unique index if not exists size_prices_start on size_prices (size_id, framed) where category_id is null and artwork_id is null;
create unique index if not exists size_prices_cat   on size_prices (size_id, framed, category_id) where category_id is not null;
create unique index if not exists size_prices_art   on size_prices (size_id, framed, artwork_id) where artwork_id is not null;

create table if not exists frame_style_prices (
  style_key  text not null references frame_styles (key) on delete cascade,
  size_id    uuid not null references size_options (id) on delete cascade,
  amount     int not null check (amount >= 0),
  primary key (style_key, size_id)
);
create table if not exists frame_colour_prices (
  colour_key text primary key references frame_colours (key) on delete cascade,
  amount     int not null check (amount >= 0)
);

alter table size_options         enable row level security;
alter table size_prices          enable row level security;
alter table frame_style_prices   enable row level security;
alter table frame_colour_prices  enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on size_options, size_prices, frame_style_prices, frame_colour_prices from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on size_options, size_prices, frame_style_prices, frame_colour_prices from authenticated;
  end if;
end $$;
-- The server inserts artworks with a code from this sequence (migration 0006); make sure its role may use it.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage, select on sequence artwork_code_seq to service_role;
  end if;
exception when undefined_table or undefined_object then null;  -- 0006 not run: nothing to grant
end $$;

-- The usual sizes: five per shape, the third is the default.
insert into size_options (ratio_w, ratio_h, width_in, height_in, is_default, position) values
  (4, 5,  8, 10, false, 0), (4, 5, 12, 15, false, 1), (4, 5, 16, 20, true, 2), (4, 5, 20, 25, false, 3), (4, 5, 24, 30, false, 4),
  (2, 3,  8, 12, false, 0), (2, 3, 12, 18, false, 1), (2, 3, 16, 24, true, 2), (2, 3, 20, 30, false, 3), (2, 3, 24, 36, false, 4),
  (3, 4,  9, 12, false, 0), (3, 4, 12, 16, false, 1), (3, 4, 18, 24, true, 2), (3, 4, 24, 32, false, 3), (3, 4, 30, 40, false, 4),
  (1, 1,  8,  8, false, 0), (1, 1, 12, 12, false, 1), (1, 1, 16, 16, true, 2), (1, 1, 20, 20, false, 3), (1, 1, 24, 24, false, 4),
  (5, 4, 10,  8, false, 0), (5, 4, 15, 12, false, 1), (5, 4, 20, 16, true, 2), (5, 4, 25, 20, false, 3), (5, 4, 30, 24, false, 4),
  (3, 2, 12,  8, false, 0), (3, 2, 18, 12, false, 1), (3, 2, 24, 16, true, 2), (3, 2, 30, 20, false, 3), (3, 2, 36, 24, false, 4),
  (4, 3, 12,  9, false, 0), (4, 3, 16, 12, false, 1), (4, 3, 24, 18, true, 2), (4, 3, 32, 24, false, 3), (4, 3, 40, 30, false, 4)
on conflict do nothing;

-- Starting price N35,000 for each shape's default size, in both lists.
insert into size_prices (size_id, framed, amount)
  select s.id, f.framed, 35000 from size_options s cross join (values (false), (true)) as f(framed)
  where s.is_default
    and not exists (select 1 from size_prices p where p.size_id = s.id and p.framed = f.framed and p.category_id is null and p.artwork_id is null);
