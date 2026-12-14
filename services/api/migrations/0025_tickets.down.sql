-- Undo 0025: ticket purchases are lost.
drop table if exists tickets;
drop table if exists ticket_payments;
drop table if exists ticket_orders;
notify pgrst, 'reload schema';
