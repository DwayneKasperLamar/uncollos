-- 0029: memes, sold one by one or in packs, paid for with Google Play's own payment (Google's rule for digital things bought in an app).
--   memes            one meme: a public small copy with "uncollos" written faintly across it, and the clean file kept private.
--   meme_packs       a set of memes at one price.
--   meme_pack_items  which memes are in which pack.
--   meme_purchases   one Google Play payment the server checked with Google. purchase_token is unique, so one payment is never used twice.
--   meme_owned       which memes a person may download. A pack gives the memes in it on the day it is bought.
-- Prices are one of five fixed amounts in naira, each a product in Play Console (meme_100 ... meme_1000).
-- Safe to run twice. Undo with 0029_memes.down.sql.

create table if not exists memes (
  id              uuid primary key default gen_random_uuid(),
  title           text not null check (length(btrim(title)) > 0),
  category        text not null default '',
  price           integer not null check (price in (100, 200, 300, 500, 1000)),
  preview_url     text not null,
  file_public_id  text not null,
  file_ext        text not null default 'png',
  ratio_w         integer not null default 1 check (ratio_w > 0),
  ratio_h         integer not null default 1 check (ratio_h > 0),
  is_live         boolean not null default true,
  created_at      timestamptz not null default now()
);
create index if not exists memes_live on memes (is_live, created_at desc);

create table if not exists meme_packs (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(btrim(title)) > 0),
  price       integer not null check (price in (100, 200, 300, 500, 1000)),
  is_live     boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists meme_pack_items (
  pack_id     uuid not null references meme_packs(id) on delete cascade,
  meme_id     uuid not null references memes(id) on delete cascade,
  sort_order  integer not null default 0,
  primary key (pack_id, meme_id)
);

create table if not exists meme_purchases (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null,
  kind            text not null check (kind in ('meme', 'pack')),
  item_id         uuid not null,
  product_id      text not null,
  purchase_token  text not null unique,
  order_id        text,
  price           integer not null,
  store           text not null default 'google_play',
  created_at      timestamptz not null default now()
);
create index if not exists meme_purchases_user on meme_purchases (user_id);

create table if not exists meme_owned (
  user_id      uuid not null,
  meme_id      uuid not null references memes(id) on delete cascade,
  purchase_id  uuid references meme_purchases(id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (user_id, meme_id)
);

alter table memes            enable row level security;
alter table meme_packs       enable row level security;
alter table meme_pack_items  enable row level security;
alter table meme_purchases   enable row level security;
alter table meme_owned       enable row level security;
notify pgrst, 'reload schema';
