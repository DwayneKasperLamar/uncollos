-- 0005: a picture is either a "print" (art that is sold) or an "example" (a mock-up: art on a wall, in a room).
-- Examples are shown in the app under "In a room" and are never on the shelves, never priced, never bought.
-- Staff choose which is which in the Atelier (Library: tick pictures, Mark as example); nothing is guessed.
-- Safe to run twice. Undo with 0005_example_pictures.down.sql.
-- Run it in Supabase: SQL Editor > New query > paste > Run.
--
-- The server works with or without this column (until it is run, every picture counts as a print and
-- Mark as example cannot save), so the order of deploying and running this does not matter.

alter table artworks add column if not exists kind text not null default 'print';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'artworks_kind_check') then
    alter table artworks add constraint artworks_kind_check check (kind in ('print', 'example'));
  end if;
end $$;
