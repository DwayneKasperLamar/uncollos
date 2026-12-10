-- Undo 0017. Forgets every admin added in the app (the emails in STAFF_EMAILS keep working).
drop table if exists team_members;
notify pgrst, 'reload schema';
