-- Undo 0014. This throws away every order: only for a database with no real orders.
drop table if exists order_payments;
drop table if exists order_items;
drop table if exists orders;
drop sequence if exists order_number_seq;
notify pgrst, 'reload schema';
