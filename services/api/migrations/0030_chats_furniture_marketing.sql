-- 0030: chat inside the app, furniture priced in a chat, and the Atelier's Marketing page.
--   web_chats      gains the signed-in person it belongs to (empty for the website chat) and what it is about
--                  (a piece of furniture or art), so staff answer app and website messages from one Messages page.
--   furniture      may have no price (0): the app then says "Asking price" and the price is agreed in a chat.
--                  make_time is how long making takes ("3 to 4 weeks"); every piece is made once ordered.
--   marketing_emails  email drafts and templates staff write in the Atelier.
--   marketing_media   pictures and videos made with AI (fal.ai) for adverts: what was asked and what came back.
-- Safe to run twice. Undo with 0030_chats_furniture_marketing.down.sql.

alter table if exists web_chats add column if not exists user_id uuid;
alter table if exists web_chats add column if not exists subject_kind text not null default '';
alter table if exists web_chats add column if not exists subject_id text not null default '';
alter table if exists web_chats add column if not exists subject_title text not null default '';
alter table if exists web_chats add column if not exists user_unread boolean not null default false;  -- staff answered, the person has not looked
create index if not exists web_chats_user on web_chats (user_id, last_at desc) where user_id is not null;

alter table if exists furniture add column if not exists make_time text not null default '';
do $$
begin
  if exists (select 1 from information_schema.tables where table_name = 'furniture') then
    alter table furniture drop constraint if exists furniture_price_check;
    alter table furniture add constraint furniture_price_check check (price >= 0);
  end if;
end $$;

create table if not exists marketing_emails (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'draft' check (kind in ('draft', 'template')),
  name        text not null default '',
  subject     text not null default '',
  body        text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists marketing_media (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('text-to-video', 'image-to-video', 'video-to-video', 'image-to-image', 'text-to-image')),
  model         text not null,
  prompt        text not null default '',
  input_url     text not null default '',
  status        text not null default 'waiting' check (status in ('waiting', 'working', 'done', 'failed')),
  request_id    text not null default '',
  status_url    text not null default '',
  response_url  text not null default '',
  output_url    text not null default '',
  error         text not null default '',
  created_by    text not null default '',
  created_at    timestamptz not null default now()
);
create index if not exists marketing_media_recent on marketing_media (created_at desc);

alter table marketing_emails enable row level security;
alter table marketing_media enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on marketing_emails, marketing_media from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on marketing_emails, marketing_media from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
