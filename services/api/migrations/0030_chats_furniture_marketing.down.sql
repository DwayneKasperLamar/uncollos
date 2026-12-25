-- Undo 0030. Furniture without a price must be given one first, or the old rule cannot come back.
drop table if exists marketing_media;
drop table if exists marketing_emails;
do $$
begin
  if exists (select 1 from information_schema.tables where table_name = 'furniture') then
    update furniture set published = false where price = 0;
    update furniture set price = 1 where price = 0;
    alter table furniture drop constraint if exists furniture_price_check;
    alter table furniture add constraint furniture_price_check check (price > 0);
  end if;
end $$;
alter table if exists furniture drop column if exists make_time;
drop index if exists web_chats_user;
alter table if exists web_chats drop column if exists user_unread;
alter table if exists web_chats drop column if exists subject_title;
alter table if exists web_chats drop column if exists subject_id;
alter table if exists web_chats drop column if exists subject_kind;
alter table if exists web_chats drop column if exists user_id;
notify pgrst, 'reload schema';
