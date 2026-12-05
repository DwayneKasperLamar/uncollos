-- 0003: where product photos live, and the print sizes for landscape pictures.
-- Safe to run twice. Undo with 0003_photo_storage.down.sql. Needs 0001 first.
-- Run it in Supabase: SQL Editor > New query > paste > Run.

-- Two stores for photos (Supabase Storage "buckets"):
--   artworks           public. The size the app shows (long side up to 1600 px). Anyone with the link can see it,
--                      which is the point: it is the shop window.
--   artwork-originals  private. The untouched upload, kept for printing. Only the server can read it.
-- (The guard lets this file also run on a plain Postgres that has no storage feature, for checking.)
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('artworks', 'artworks', true, 5242880, array['image/jpeg']),
      ('artwork-originals', 'artwork-originals', false, 20971520, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;

-- What the server learned from the upload. The pixel size tells staff how big the piece can be printed sharply.
alter table artworks add column if not exists original_path text;   -- where the private original is, in artwork-originals
alter table artworks add column if not exists width_px int check (width_px > 0);
alter table artworks add column if not exists height_px int check (height_px > 0);

-- Landscape twins of the portrait sizes (3:2 of 2:3, and 5:4 of 4:5), same centimetres turned on their side.
insert into print_sizes (ratio_w, ratio_h, position, width_cm, height_cm) values
  (3, 2, 0, 45, 30), (3, 2, 1, 60, 40), (3, 2, 2, 90, 60),
  (5, 4, 0, 50, 40), (5, 4, 1, 75, 60), (5, 4, 2, 100, 80)
on conflict do nothing;
