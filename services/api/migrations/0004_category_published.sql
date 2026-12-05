-- 0004: a category can be published or not. Unpublished: the category and all its pictures leave the app.
-- Staff switch it in the Atelier (Categories page, or per folder when uploading). Nothing is deleted.
-- Safe to run twice. Undo with 0004_category_published.down.sql.
-- Run it in Supabase: SQL Editor > New query > paste > Run.
--
-- The server works with or without this column (a category with no value counts as published),
-- but the Publish switch only saves once this has been run.

alter table categories add column if not exists is_published boolean not null default true;
