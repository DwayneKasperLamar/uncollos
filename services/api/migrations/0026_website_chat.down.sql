-- Undo 0026: website chat messages are lost.
drop table if exists web_messages;
drop table if exists web_chats;
alter table if exists push_tokens drop column if exists email;
notify pgrst, 'reload schema';
