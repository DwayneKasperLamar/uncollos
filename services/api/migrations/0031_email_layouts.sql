-- 0031: email layouts. An email (or template) written in the Atelier picks one of the fixed layouts (a letter, an announcement
-- with a picture and a button, new art, an offer, an event) and can carry one picture and one button.
-- Safe to run twice. Undo with 0031_email_layouts.down.sql.

alter table if exists marketing_emails add column if not exists layout text not null default 'letter';
alter table if exists marketing_emails add column if not exists image_url text not null default '';
alter table if exists marketing_emails add column if not exists button_text text not null default '';
alter table if exists marketing_emails add column if not exists button_url text not null default '';
