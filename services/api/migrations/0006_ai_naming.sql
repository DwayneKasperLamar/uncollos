-- 0006: three things for naming artworks with AI, all editable from the Atelier.
--   1. artworks.title_by   who last set the title: 'upload' (made from the file name), 'ai', or 'staff' (typed by a person).
--                          AI never overwrites a title a person typed.
--   2. artworks.staff_code a short readable number (shown as UN-000412) for staff to quote. Never shown to customers.
--   3. app_settings        one row per Atelier setting (today: the AI naming model, its rules, how many at a time).
-- Safe to run twice. Undo with 0006_ai_naming.down.sql.
-- Run it in Supabase: SQL Editor > New query > paste > Run.
--
-- The server works with or without these, so the order of deploying and running this does not matter:
-- until it is run, titles are not tracked, there is no code, and AI settings come from Railway Variables only.

alter table artworks add column if not exists title_by text not null default 'upload';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'artworks_title_by_check') then
    alter table artworks add constraint artworks_title_by_check check (title_by in ('upload', 'ai', 'staff'));
  end if;
end $$;

create sequence if not exists artwork_code_seq;
alter table artworks add column if not exists staff_code bigint;
update artworks set staff_code = nextval('artwork_code_seq') where staff_code is null;
alter table artworks alter column staff_code set default nextval('artwork_code_seq');
create unique index if not exists artworks_staff_code_key on artworks (staff_code);

create table if not exists app_settings (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
-- Row security on, no policies: only the server's service key can read or write it, never the phone or a browser.
alter table app_settings enable row level security;
