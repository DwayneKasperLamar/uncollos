-- Undo 0006. Titles stay as they are; only the tracking, the codes and the settings table go.
drop table if exists app_settings;
drop index if exists artworks_staff_code_key;
alter table artworks drop column if exists staff_code;
drop sequence if exists artwork_code_seq;
alter table artworks drop constraint if exists artworks_title_by_check;
alter table artworks drop column if exists title_by;
