-- Undo 0010: removes events and their tickets (this deletes every event you added).
drop table if exists event_tickets;
drop table if exists events;
notify pgrst, 'reload schema';
