-- Undo 0007: forget which pictures were already framed. They will all be framed by the app again.
alter table artworks drop column if exists is_framed;
