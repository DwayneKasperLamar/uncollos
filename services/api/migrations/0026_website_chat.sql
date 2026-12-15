-- 0026: messages left in the chat on uncollos.site.
--   web_chats     one conversation with one visitor. The token is the only key the visitor holds, so it must stay secret.
--   web_messages  what was said, by the visitor or by staff.
-- Safe to run twice. Undo with 0026_website_chat.down.sql.

create table if not exists web_chats (
  id          uuid primary key default gen_random_uuid(),
  token       text not null unique,
  name        text not null default '',
  email       text not null default '',
  unread      boolean not null default true,   -- staff have not opened the newest message
  created_at  timestamptz not null default now(),
  last_at     timestamptz not null default now()
);
create index if not exists web_chats_recent on web_chats (last_at desc);

create table if not exists web_messages (
  id         uuid primary key default gen_random_uuid(),
  chat_id    uuid not null references web_chats(id) on delete cascade,
  from_staff boolean not null default false,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists web_messages_chat on web_messages (chat_id, created_at);

alter table web_chats enable row level security;
alter table web_messages enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on web_chats, web_messages from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on web_chats, web_messages from authenticated;
  end if;
end $$;

-- Which account's email a phone belongs to, so an alert about a new message reaches the team's phones only.
alter table if exists push_tokens add column if not exists email text not null default '';

notify pgrst, 'reload schema';
