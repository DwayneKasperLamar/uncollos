-- 0001: the catalogue. What art exists, what sizes it can be made in, and the rules for pricing it.
-- Safe to run twice (every statement checks first). Undo with 0001_catalogue.down.sql.
-- Run it in Supabase: SQL Editor > New query > paste > Run.
--
-- Security: row security is switched ON with no policies, and the public roles are cut off. The phone
-- never talks to these tables. Only the Uncollos server does, using the secret service key.

create table if not exists categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(btrim(name)) > 0),
  sort_order  int  not null default 0,          -- lower shows first
  created_at  timestamptz not null default now()
);

create table if not exists artworks (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (length(btrim(title)) > 0),
  category_id   uuid not null references categories (id),
  tags          text[] not null default '{}',
  -- Shape of the picture as a smallest-terms ratio: 3 and 4 for a 3:4 portrait. Sizes come from this.
  ratio_w       int not null check (ratio_w > 0),
  ratio_h       int not null check (ratio_h > 0),
  check (gcd(ratio_w, ratio_h) = 1),
  -- The real picture is a file; image_url points at it. `art` is only for the sample pieces, a recipe
  -- for a picture the phone draws itself. One of the two must exist, so no artwork can be invisible.
  image_url     text,
  art           jsonb,
  check (image_url is not null or art is not null),
  creator_name  text not null default '[Creator name]',
  status        text not null default 'draft' check (status in ('draft', 'live')),   -- only 'live' is shown
  sort_order    int  not null default 0,        -- lower shows first, then newest
  is_sample     boolean not null default false, -- sample pieces can be wiped in one go before launch
  search_text   text not null default '',       -- kept up to date by the trigger below
  created_at    timestamptz not null default now()
);

-- Words a buyer can find the piece by: its title and tags (the category is searched through its own table).
create or replace function artworks_set_search_text() returns trigger
language plpgsql as $$
begin
  new.search_text := lower(new.title || ' ' || array_to_string(new.tags, ' '));
  return new;
end $$;

drop trigger if exists artworks_search_text on artworks;
create trigger artworks_search_text before insert or update on artworks
  for each row execute function artworks_set_search_text();

create index if not exists artworks_shelf_idx on artworks (status, sort_order, created_at desc);
create index if not exists artworks_category_idx on artworks (category_id);
create index if not exists artworks_tags_idx on artworks using gin (tags);

-- The sizes a picture of a given shape can be printed in, smallest first (position 0, 1, 2).
create table if not exists print_sizes (
  ratio_w    int not null check (ratio_w > 0),
  ratio_h    int not null check (ratio_h > 0),
  position   int not null check (position >= 0),
  width_cm   int not null check (width_cm > 0),
  height_cm  int not null check (height_cm > 0),
  primary key (ratio_w, ratio_h, position),
  -- A size that does not match its own shape would stretch the picture, so it cannot be saved.
  check (width_cm * ratio_h = height_cm * ratio_w)
);

create table if not exists frame_styles (
  key              text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  label            text not null,
  width_cm         numeric(4, 1) not null check (width_cm > 0),       -- the moulding's face width
  price_per_metre  numeric(12, 2) not null check (price_per_metre >= 0), -- naira
  sort_order       int not null default 0,
  active           boolean not null default true
);

create table if not exists frame_colours (
  key               text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  label             text not null,
  hex               text not null check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  price_multiplier  numeric(5, 2) not null default 1 check (price_multiplier > 0),
  sort_order        int not null default 0,
  active            boolean not null default true
);

-- One row only (the check makes a second row impossible): the per-area rates and the mat width.
create table if not exists price_settings (
  id               boolean primary key default true check (id),
  print_per_m2     numeric(12, 2) not null check (print_per_m2 >= 0),   -- naira per square metre
  mat_per_m2       numeric(12, 2) not null check (mat_per_m2 >= 0),
  glass_per_m2     numeric(12, 2) not null check (glass_per_m2 >= 0),
  depth3d_per_m2   numeric(12, 2) not null check (depth3d_per_m2 >= 0),
  mat_cm           numeric(4, 1) not null check (mat_cm >= 0),          -- mat border on each side
  rabbet_cm        numeric(4, 1) not null default 1 check (rabbet_cm >= 0), -- how much smaller the frame opening is than the glass, in total
  ready_in_days    int check (ready_in_days > 0)                        -- empty until the workshop says
);

alter table categories      enable row level security;
alter table artworks        enable row level security;
alter table print_sizes     enable row level security;
alter table frame_styles    enable row level security;
alter table frame_colours   enable row level security;
alter table price_settings  enable row level security;

-- Supabase hands its public roles access to new tables by default. Take it back (a no-op on plain Postgres).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on categories, artworks, print_sizes, frame_styles, frame_colours, price_settings from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on categories, artworks, print_sizes, frame_styles, frame_colours, price_settings from authenticated;
  end if;
end $$;
