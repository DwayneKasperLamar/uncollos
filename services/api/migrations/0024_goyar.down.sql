-- Undo 0024. Forgets the pick-up place and what Goyar was asked.
drop table if exists order_deliveries;
drop table if exists delivery_settings;
notify pgrst, 'reload schema';
