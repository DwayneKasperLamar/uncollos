-- 0011: what the server learns from each upload (the three lines of 0003 that were never run on the live database).
--   original_path  where the private original is kept
--   width_px / height_px  the pixel size, so the Atelier can say how big a picture can be printed sharply
-- Safe to run twice. Undo with 0011_picture_size_columns.down.sql.
alter table artworks add column if not exists original_path text;
alter table artworks add column if not exists width_px int check (width_px > 0);
alter table artworks add column if not exists height_px int check (height_px > 0);
notify pgrst, 'reload schema';
