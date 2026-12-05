-- 0007: some pictures already contain their frame (a photo of a framed poster). The app must never add a second frame to one.
-- artworks.is_framed says so. Staff set it per folder when uploading, and can change it later in the Library.
-- Existing pictures stay unframed (false): they are bare art that the app frames.
-- Safe to run twice. Undo with 0007_framed_pictures.down.sql.
-- Run it in Supabase: SQL Editor > New query > paste > Run.
--
-- The server works with or without this column (until it is run, every picture counts as unframed and
-- "Already framed" cannot be saved), so the order of deploying and running this does not matter.

alter table artworks add column if not exists is_framed boolean not null default false;
