-- Undo 0023. Forgets saved addresses, phones to alert, in-app notices and certificate name choices.
drop table if exists notice_reads;
drop table if exists user_notices;
drop table if exists push_tokens;
drop table if exists addresses;
alter table artwork_copies drop column if exists owner_name;
alter table artwork_copies drop column if exists show_owner;
notify pgrst, 'reload schema';
