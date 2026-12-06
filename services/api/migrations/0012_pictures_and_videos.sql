-- 0012: several pictures per piece, and videos.
--   artwork_pictures  extra pictures of the SAME piece (a side, a corner, a detail, in a room ...). The artwork's own picture stays the
--                     main one: it is the only one in the shop grid, search and Saved. These are only seen on the product page.
--   videos            films of our frames (up to 2 minutes). A film is a tile in the app's grid like the art; it may belong to one piece.
--                     The file itself lives in Cloudinary: we keep its address, its length and its size.
-- Safe to run twice. Undo with 0012_pictures_and_videos.down.sql.

create table if not exists artwork_pictures (
  id         uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references artworks(id) on delete cascade,
  label      text not null default 'Other' check (label in ('Front','Side','Corner','Back','Detail','In a room','Other')),
  position   int  not null default 0,
  image_url  text not null,
  public_id  text,
  width_px   int check (width_px > 0),
  height_px  int check (height_px > 0),
  created_at timestamptz not null default now()
);
create index if not exists artwork_pictures_artwork on artwork_pictures (artwork_id, position);

create table if not exists videos (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (length(btrim(title)) > 0),
  about            text not null default '',
  artwork_id       uuid references artworks(id) on delete set null,
  video_url        text not null,
  public_id        text not null,
  duration_seconds numeric(7,2) not null check (duration_seconds > 0 and duration_seconds <= 121),
  width_px         int not null check (width_px > 0),
  height_px        int not null check (height_px > 0),
  bytes            bigint check (bytes > 0),
  published        boolean not null default false,
  created_at       timestamptz not null default now()
);
create index if not exists videos_published on videos (published, created_at desc);

alter table artwork_pictures enable row level security;
alter table videos enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on artwork_pictures from anon;
    revoke all on videos from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on artwork_pictures from authenticated;
    revoke all on videos from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
