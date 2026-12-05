-- Undo 0005: every picture is a print again (the column and its values are removed).
alter table artworks drop constraint if exists artworks_kind_check;
alter table artworks drop column if exists kind;
